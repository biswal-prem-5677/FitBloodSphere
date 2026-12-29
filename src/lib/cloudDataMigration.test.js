import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapLegacyWorkoutToCloud,
  mapLegacyNutritionToCloud,
  mapLegacyProgressToCloud,
  mapPersonalRecipeToCloud,
  prepareCloudMigration,
  parseAccountBackup,
  ACCOUNT_BACKUP_FORMAT,
  ACCOUNT_BACKUP_VERSION,
} from './cloudDataMigration.js';

test('maps structured set-level workout logs without losing RPE', () => {
  const result = mapLegacyWorkoutToCloud({
    Id: 'legacy-workout-1',
    Name: 'Upper body',
    date_c: '2026-12-29',
    duration_c: 55,
    focus_c: 'Strength',
    status_c: 'Completed',
    notes_c: 'Controlled reps',
    exerciseLog_c: JSON.stringify([
      { name: 'Bench press', sets: [{ reps: 8, weight: 40, rpe: 8 }, { reps: 6, weight: 45, rpe: null }] },
    ]),
  });
  assert.equal(result.session.legacy_id, 'legacy-workout-1');
  assert.equal(result.session.workout_date, '2026-12-29');
  assert.equal(result.exercises[0].sets[0].weight_kg, 40);
  assert.equal(result.exercises[0].sets[0].rpe, 8);
  assert.equal(result.exercises[0].sets[1].rpe, null);
});

test('keeps the source database UUID separate from a stable legacy ID for repeat backup imports', () => {
  const sourceId = '20000000-0000-4000-8000-000000000001';
  const result = mapLegacyWorkoutToCloud({
    Id: sourceId,
    legacyId_c: 'original-workout-key',
    Name: 'Workout from a backup',
    date_c: '2026-12-29',
    exerciseLog_c: '',
  });
  assert.equal(result.session.legacy_id, 'original-workout-key');
  assert.equal(result.session.source_id, sourceId);

  const nativeRecord = mapLegacyWorkoutToCloud({
    Id: sourceId,
    legacyId_c: null,
    Name: 'Native workout',
    date_c: '2026-12-29',
    exerciseLog_c: '',
  });
  assert.equal(nativeRecord.session.legacy_id, sourceId);
  assert.equal(nativeRecord.session.source_id, sourceId);
});

test('converts older pipe-separated workout logs to normalized sets', () => {
  const result = mapLegacyWorkoutToCloud({
    Name: 'Legacy session',
    date_c: '2026-12-28',
    duration_c: 30,
    exerciseLog_c: 'Goblet squat | 3 | 10 | 16',
  });
  assert.equal(result.exercises[0].name, 'Goblet squat');
  assert.deepEqual(result.exercises[0].sets.map((set) => set.weight_kg), [16, 16, 16]);
});

test('rejects invalid workout dates and unsupported status values', () => {
  assert.throws(() => mapLegacyWorkoutToCloud({ Name: 'Bad date', date_c: '2026-02-30' }), /real calendar date/);
  assert.throws(() => mapLegacyWorkoutToCloud({ Name: 'Bad status', date_c: '2026-12-29', status_c: 'Archived' }), /Unsupported workout status/);
});

test('maps nutrition totals and preserves ingredient nutrient provenance', () => {
  const result = mapLegacyNutritionToCloud({
    Id: 'meal-1',
    Name: 'Oats and banana',
    logDate_c: '2026-12-29',
    mealType_c: 'Breakfast',
    calories_c: 420,
    protein_c: 24,
    carbs_c: 58,
    fats_c: 11,
    fiber_c: 7,
    ingredients_c: JSON.stringify([{
      foodId: 'banana',
      name: 'Banana',
      grams: 100,
      per100: { calories: 89, protein: 1.1, carbs: 22.8, fat: 0.3, fiber: 2.6 },
      source: 'USDA FoodData Central',
      sourceRecord: 'NDB 09040',
    }]),
  });
  assert.equal(result.entry.legacy_id, 'meal-1');
  assert.equal(result.ingredients[0].food_name, 'Banana');
  assert.equal(result.ingredients[0].nutrients_per_100g.calories, 89);
  assert.equal(result.ingredients[0].source_record, 'NDB 09040');
  assert.throws(() => mapLegacyNutritionToCloud({
    Name: 'Invalid zero-gram food',
    logDate_c: '2026-12-29',
    mealType_c: 'Breakfast',
    ingredients_c: JSON.stringify([{ name: 'Rice', grams: 0, per100: { calories: 1 } }]),
  }), /greater than zero/);
});

test('maps progress entries without inventing missing measurements', () => {
  const result = mapLegacyProgressToCloud({
    Id: 'progress-1',
    Name: 'Weekly check-in',
    entryDate_c: '2026-12-29',
    weightKg_c: 72.4,
    bodyFat_c: null,
  });
  assert.equal(result.weight_kg, 72.4);
  assert.equal(result.body_fat_pct, null);
  assert.throws(() => mapLegacyProgressToCloud({ entryDate_c: '2026-12-29' }), /needs weight or body-fat/);
});

test('maps a personal recipe and retains ingredient and instruction snapshots', () => {
  const result = mapPersonalRecipeToCloud({
    id: 'browser-recipe-7',
    isPersonal: true,
    name: 'Dal rice bowl',
    region: 'Home',
    mealType: 'Lunch',
    category: 'My recipes',
    description: 'A simple bowl',
    prepTimeLabel: '25 min',
    method: 'Cook and combine',
    defaultServings: 2,
    ingredients: [{
      foodId: 'rice',
      name: 'Cooked rice',
      grams: 200,
      per100: { calories: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: 0.4 },
      source: 'USDA FoodData Central',
      sourceRecord: 'NDB 20444',
    }],
    steps: ['Cook the rice.', 'Serve with dal.'],
    estimateNotes: 'Illustrative values',
  });
  assert.equal(result.recipe.legacy_id, 'browser-recipe-7');
  assert.equal(result.ingredients[0].source_record, 'NDB 20444');
  assert.equal(result.steps[1].instruction, 'Serve with dal.');
});

test('migration preparation isolates bad rows and returns a reviewable error list', () => {
  const result = prepareCloudMigration({
    workouts: [
      { Id: 'workout-good', Name: 'Good', date_c: '2026-12-29', exerciseLog_c: '' },
      { Id: 'workout-bad', Name: '', date_c: '2026-12-29' },
    ],
    progressEntries: [{ entryDate_c: '2026-12-29' }],
  });
  assert.equal(result.workouts.length, 1);
  assert.equal(result.errors.length, 2);
  assert.deepEqual(result.errors.map((item) => item.type), ['workouts', 'progressEntries']);
});

test('requires stable IDs and rejects duplicates within one import section', () => {
  const result = prepareCloudMigration({
    workouts: [
      { Id: 'same-id', Name: 'First', date_c: '2026-12-29', exerciseLog_c: '' },
      { Id: 'same-id', Name: 'Second', date_c: '2026-12-29', exerciseLog_c: '' },
      { Name: 'No ID', date_c: '2026-12-29', exerciseLog_c: '' },
    ],
  });
  assert.equal(result.workouts.length, 1);
  assert.equal(result.errors.length, 2);
  assert.match(result.errors[0].message, /Duplicate legacy ID/);
  assert.match(result.errors[1].message, /stable record ID/);
});

test('parses a versioned FitBloodSphere account backup and defaults optional sections', () => {
  const parsed = parseAccountBackup({
    format: ACCOUNT_BACKUP_FORMAT,
    version: ACCOUNT_BACKUP_VERSION,
    exportedAt: '2026-12-29T10:00:00Z',
    sourceAccountId: 'source-user-id',
    workouts: [{ Id: 'workout-1' }],
  });
  assert.equal(parsed.workouts.length, 1);
  assert.deepEqual(parsed.nutritionEntries, []);
  assert.deepEqual(parsed.progressEntries, []);
  assert.deepEqual(parsed.personalRecipes, []);
  assert.equal(parsed.sourceAccountId, 'source-user-id');
});

test('rejects unknown backup format, unsupported versions and malformed sections', () => {
  assert.throws(() => parseAccountBackup('{broken'), /valid JSON/);
  assert.throws(() => parseAccountBackup({ format: 'other', version: 1 }), /not a FitBloodSphere/);
  assert.throws(() => parseAccountBackup({ format: ACCOUNT_BACKUP_FORMAT, version: 999 }), /not supported/);
  assert.throws(() => parseAccountBackup({
    format: ACCOUNT_BACKUP_FORMAT,
    version: ACCOUNT_BACKUP_VERSION,
    workouts: {},
  }), /must be an array/);
});

test('rejects account backup sections beyond the safe import batch limit', () => {
  assert.throws(() => parseAccountBackup({
    format: ACCOUNT_BACKUP_FORMAT,
    version: ACCOUNT_BACKUP_VERSION,
    workouts: Array.from({ length: 501 }, (_, i) => ({ Id: String(i) })),
  }), /exceeds 500 records/);
});
