import test from 'node:test';
import assert from 'node:assert/strict';
import { supabaseDataMappers } from './supabaseData.js';

test('maps normalized progress rows into the existing progress screen shape', () => {
  const mapped = supabaseDataMappers.mapProgressRecord({
    id: 'entry-1',
    name: 'Weekly check-in',
    entry_date: '2026-12-29',
    weight_kg: '72.4',
    body_fat_pct: '18.5',
    notes: 'Steady week',
    created_at: '2026-12-29T08:00:00Z',
  });
  assert.equal(mapped.Id, 'entry-1');
  assert.equal(mapped.entryDate_c, '2026-12-29');
  assert.equal(mapped.weightKg_c, 72.4);
  assert.equal(mapped.bodyFat_c, 18.5);
});

test('maps a normalized workout and its sets into the structured legacy view model', () => {
  const mapped = supabaseDataMappers.mapWorkoutRecord({
    id: 'workout-1',
    name: 'Upper body',
    workout_date: '2026-12-29',
    duration_minutes: 50,
    focus: 'Strength',
    status: 'Completed',
    notes: 'Good form',
  }, [{
    name: 'Bench press',
    sets: [
      { reps: 8, weight_kg: '40', rpe: '8' },
      { reps: 6, weight_kg: '45', rpe: null },
    ],
  }]);
  const decoded = JSON.parse(mapped.exerciseLog_c);
  assert.equal(mapped.Id, 'workout-1');
  assert.equal(decoded[0].name, 'Bench press');
  assert.equal(decoded[0].sets[0].weight, 40);
  assert.equal(decoded[0].sets[0].rpe, 8);
  assert.equal(decoded[0].sets[1].rpe, null);
});

test('maps nutrition records with ingredient provenance snapshots', () => {
  const mapped = supabaseDataMappers.mapNutritionRecord({
    id: 'meal-1',
    name: 'Oats and banana',
    log_date: '2026-12-29',
    meal_type: 'Breakfast',
    calories_kcal: '420',
    protein_g: '24',
    carbs_g: '58',
    fat_g: '11',
    fiber_g: '7',
  }, [{
    id: 'ingredient-1',
    food_id: 'banana',
    food_name: 'Banana',
    grams: '100',
    nutrients_per_100g: { calories: 89, protein: 1.1, carbs: 22.8, fat: 0.3, fiber: 2.6 },
    source: 'USDA FoodData Central',
    source_record: 'NDB 09040',
  }]);
  const ingredients = JSON.parse(mapped.ingredients_c);
  assert.equal(mapped.calories_c, 420);
  assert.equal(ingredients[0].name, 'Banana');
  assert.equal(ingredients[0].sourceRecord, 'NDB 09040');
  assert.equal(ingredients[0].per100.calories, 89);
});

test('prepares a workout write payload with normalized per-set values', () => {
  const payload = supabaseDataMappers.workoutPayload({
    Name: 'Push day',
    date_c: '2026-12-29',
    duration_c: 45,
    focus_c: 'Strength',
    status_c: 'Completed',
    exerciseLog_c: JSON.stringify([{ name: 'Push-up', sets: [{ reps: 10, weight: 0, rpe: 7 }] }]),
  });
  assert.equal(payload.session.name, 'Push day');
  assert.equal(payload.exercises[0].sets[0].reps, 10);
  assert.equal(payload.exercises[0].sets[0].rpe, 7);
});

test('prepares nutrition payload values and ingredient snapshots for an atomic write', () => {
  const payload = supabaseDataMappers.nutritionPayload({
    Name: 'Rice bowl',
    logDate_c: '2026-12-29',
    mealType_c: 'Lunch',
    calories_c: 500,
    protein_c: 20,
    carbs_c: 70,
    fats_c: 12,
    fiber_c: 8,
    ingredients_c: JSON.stringify([{
      foodId: 'rice',
      name: 'Cooked rice',
      grams: 150,
      per100: { calories: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: 0.4 },
      source: 'USDA',
      sourceRecord: 'NDB 20444',
    }]),
  });
  assert.equal(payload.entry.meal_type, 'Lunch');
  assert.equal(payload.ingredients[0].food_name, 'Cooked rice');
  assert.equal(payload.ingredients[0].nutrients_per_100g.calories, 130);
});
