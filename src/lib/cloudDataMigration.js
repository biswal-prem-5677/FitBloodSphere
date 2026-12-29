import { parseMealIngredients } from './nutritionMath.js';
import { parseWorkoutLog } from './trainingLog.js';
import { validatePersonalRecipe } from './savedRecipes.js';

const MEAL_TYPES = new Set(['Breakfast', 'Lunch', 'Dinner', 'Snack']);
const FOCI = new Set(['Strength', 'Cardio', 'Mobility', 'Full body', 'Recovery']);
const STATUSES = new Set(['Planned', 'Completed', 'Skipped']);
const NUTRIENTS = ['calories', 'protein', 'carbs', 'fat', 'fiber'];
export const ACCOUNT_BACKUP_FORMAT = 'fitbloodsphere-account-backup';
export const ACCOUNT_BACKUP_VERSION = 1;
const MAX_IMPORT_RECORDS_PER_SECTION = 500;

function cleanText(value, fallback = '') {
  return String(value ?? fallback).trim();
}

function requiredDate(value, label) {
  const date = cleanText(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`${label} must be a valid YYYY-MM-DD date.`);
  }
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error(`${label} must be a real calendar date.`);
  }
  return date;
}

function nonNegative(value, label, fallback = 0) {
  if (value === '' || value === null || value === undefined) return fallback;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) throw new Error(`${label} must be a non-negative number.`);
  return number;
}

function positiveNumber(value, label) {
  const number = nonNegative(value, label);
  if (number <= 0) throw new Error(`${label} must be greater than zero.`);
  return number;
}

function optionalPositive(value, label) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw new Error(`${label} must be greater than zero.`);
  return number;
}

function optionalBodyFat(value) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 100) {
    throw new Error('Body fat must be between 0 and 100 percent.');
  }
  return number;
}

function legacyId(record) {
  const value = record?.legacyId_c ?? record?.legacyId ?? record?.Id ?? record?.id;
  return value == null || value === '' ? null : String(value);
}

function sourceRecordId(record) {
  const value = record?.cloudId ?? record?.source_id ?? record?.sourceId ?? record?.Id;
  if (value == null || value === '') return null;
  const id = String(value);
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
    ? id
    : null;
}

function parseLegacyWorkoutExercises(value) {
  if (typeof value === 'string' && value.trimStart().startsWith('[')) {
    try {
      const parsed = JSON.parse(value);
      if (!Array.isArray(parsed)) throw new Error('Workout exercise log must be a JSON array.');
    } catch (error) {
      throw new Error(`Workout exercise log contains invalid JSON: ${error.message}`);
    }
  }
  return parseWorkoutLog(value);
}

function mapWorkoutExercise(exercise, exerciseIndex) {
  const name = cleanText(exercise.name);
  if (!name) throw new Error(`Exercise ${exerciseIndex + 1} has no name.`);
  const sets = (exercise.sets ?? []).map((set, setIndex) => {
    const repsValue = Number(set.reps);
    if (!Number.isInteger(repsValue) || repsValue < 0) {
      throw new Error(`Set ${setIndex + 1} of ${name} has invalid reps.`);
    }
    const weight = nonNegative(set.weight, `Load for ${name}`);
    const rpe = set.rpe === '' || set.rpe === null || set.rpe === undefined ? null : Number(set.rpe);
    if (rpe !== null && (!Number.isFinite(rpe) || rpe < 1 || rpe > 10)) {
      throw new Error(`RPE for ${name} must be between 1 and 10.`);
    }
    return { position: setIndex + 1, reps: repsValue, weight_kg: weight, rpe };
  });
  return { position: exerciseIndex + 1, name, sets };
}

export function mapLegacyWorkoutToCloud(record) {
  if (!record || typeof record !== 'object') throw new Error('Workout record is missing.');
  const name = cleanText(record.Name ?? record.name);
  if (!name) throw new Error('Workout name is required.');
  const focus = cleanText(record.focus_c, 'Strength') || 'Strength';
  const status = cleanText(record.status_c, 'Completed') || 'Completed';
  if (!FOCI.has(focus)) throw new Error(`Unsupported workout focus: ${focus}`);
  if (!STATUSES.has(status)) throw new Error(`Unsupported workout status: ${status}`);
  const duration = record.duration_c == null || record.duration_c === ''
    ? null
    : Number(record.duration_c);
  if (duration !== null && (!Number.isInteger(duration) || duration < 1 || duration > 600)) {
    throw new Error('Workout duration must be a whole number from 1 to 600 minutes.');
  }
  const exercises = parseLegacyWorkoutExercises(record.exerciseLog_c)
    .map(mapWorkoutExercise);
  return {
    session: {
      legacy_id: legacyId(record),
      source_id: sourceRecordId(record),
      name,
      workout_date: requiredDate(record.date_c, 'Workout date'),
      duration_minutes: duration,
      focus,
      status,
      notes: cleanText(record.notes_c),
    },
    exercises,
  };
}

export function mapLegacyNutritionToCloud(record) {
  if (!record || typeof record !== 'object') throw new Error('Nutrition record is missing.');
  const name = cleanText(record.Name ?? record.name);
  if (!name) throw new Error('Meal name is required.');
  const mealType = cleanText(record.mealType_c, 'Snack') || 'Snack';
  if (!MEAL_TYPES.has(mealType)) throw new Error(`Unsupported meal type: ${mealType}`);
  let ingredients = [];
  if (record.ingredients_c) {
    try {
      const parsed = typeof record.ingredients_c === 'string'
        ? JSON.parse(record.ingredients_c)
        : record.ingredients_c;
      if (!Array.isArray(parsed)) throw new Error('Ingredient snapshot must be a JSON array.');
    } catch (error) {
      throw new Error(`Ingredient snapshot contains invalid JSON: ${error.message}`);
    }
    ingredients = parseMealIngredients(
      typeof record.ingredients_c === 'string'
        ? record.ingredients_c
        : JSON.stringify(record.ingredients_c)
    );
    if (ingredients.length === 0) throw new Error('Ingredient snapshot has no usable ingredient rows.');
  }
  return {
    entry: {
      legacy_id: legacyId(record),
      source_id: sourceRecordId(record),
      name,
      log_date: requiredDate(record.logDate_c, 'Meal date'),
      meal_type: mealType,
      calories_kcal: nonNegative(record.calories_c, 'Calories'),
      protein_g: nonNegative(record.protein_c, 'Protein'),
      carbs_g: nonNegative(record.carbs_c, 'Carbohydrates'),
      fat_g: nonNegative(record.fats_c, 'Fat'),
      fiber_g: record.fiber_c == null || record.fiber_c === ''
        ? null
        : nonNegative(record.fiber_c, 'Fibre'),
    },
    ingredients: ingredients.map((item, index) => ({
      position: index + 1,
      food_id: item.foodId || 'custom',
      food_name: item.name,
      grams: positiveNumber(item.grams, `Grams for ${item.name}`),
      nutrients_per_100g: Object.fromEntries(NUTRIENTS.map((key) => [
        key,
        nonNegative(item.per100?.[key], `${key} per 100 g for ${item.name}`),
      ])),
      source: cleanText(item.source, 'User-entered') || 'User-entered',
      source_record: cleanText(item.sourceRecord),
    })),
  };
}

export function mapLegacyProgressToCloud(record) {
  if (!record || typeof record !== 'object') throw new Error('Progress record is missing.');
  const weight = optionalPositive(record.weightKg_c, 'Weight');
  const bodyFat = optionalBodyFat(record.bodyFat_c);
  if (weight === null && bodyFat === null) throw new Error('A progress record needs weight or body-fat data.');
  return {
    legacy_id: legacyId(record),
    source_id: sourceRecordId(record),
    name: cleanText(record.Name ?? record.name, 'Progress check-in') || 'Progress check-in',
    entry_date: requiredDate(record.entryDate_c, 'Progress date'),
    weight_kg: weight,
    body_fat_pct: bodyFat,
    notes: cleanText(record.notes_c),
  };
}

export function mapPersonalRecipeToCloud(recipe) {
  const validationError = validatePersonalRecipe(recipe);
  if (validationError) throw new Error(validationError);
  const id = legacyId(recipe);
  if (!id) throw new Error('Every personal recipe requires a stable ID for import.');
  return {
    recipe: {
      legacy_id: id,
      source_id: sourceRecordId(recipe),
      name: cleanText(recipe.name),
      region: cleanText(recipe.region, 'My recipes') || 'My recipes',
      meal_type: recipe.mealType,
      category: cleanText(recipe.category, 'My recipes') || 'My recipes',
      description: cleanText(recipe.description),
      prep_time_label: cleanText(recipe.prepTimeLabel, 'Not specified') || 'Not specified',
      method: cleanText(recipe.method, 'Personal recipe') || 'Personal recipe',
      default_servings: Number(recipe.defaultServings),
      estimate_notes: cleanText(recipe.estimateNotes),
    },
    ingredients: recipe.ingredients.map((item, index) => ({
      position: index + 1,
      food_id: cleanText(item.foodId, 'custom') || 'custom',
      food_name: cleanText(item.name),
      grams: nonNegative(item.grams, `Grams for ${item.name}`),
      nutrients_per_100g: Object.fromEntries(NUTRIENTS.map((key) => [
        key,
        nonNegative(item.per100?.[key], `${key} per 100 g for ${item.name}`),
      ])),
      source: cleanText(item.source, 'User-entered') || 'User-entered',
      source_record: cleanText(item.sourceRecord),
    })),
    steps: recipe.steps.map((instruction, index) => ({
      position: index + 1,
      instruction: cleanText(instruction),
    })),
  };
}

export function parseAccountBackup(input) {
  let backup;
  try {
    backup = typeof input === 'string' ? JSON.parse(input) : input;
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (!backup || typeof backup !== 'object' || Array.isArray(backup)) {
    throw new Error('The backup file must contain a JSON object.');
  }
  if (backup.format !== ACCOUNT_BACKUP_FORMAT) {
    throw new Error('This file is not a FitBloodSphere account backup.');
  }
  if (backup.version !== ACCOUNT_BACKUP_VERSION) {
    throw new Error('This backup version is not supported by this app.');
  }

  const sections = ['workouts', 'nutritionEntries', 'progressEntries', 'personalRecipes'];
  const parsed = {
    format: ACCOUNT_BACKUP_FORMAT,
    version: ACCOUNT_BACKUP_VERSION,
    exportedAt: cleanText(backup.exportedAt),
    sourceAccountId: cleanText(backup.sourceAccountId),
  };
  for (const section of sections) {
    const value = backup[section] ?? [];
    if (!Array.isArray(value)) throw new Error(`Backup section "${section}" must be an array.`);
    if (value.length > MAX_IMPORT_RECORDS_PER_SECTION) {
      throw new Error(`Backup section "${section}" exceeds ${MAX_IMPORT_RECORDS_PER_SECTION} records. Split the backup into smaller files.`);
    }
    parsed[section] = value;
  }
  return parsed;
}

export function prepareCloudMigration({
  workouts = [],
  nutritionEntries = [],
  progressEntries = [],
  personalRecipes = [],
} = {}) {
  const prepared = {
    workouts: [],
    nutritionEntries: [],
    progressEntries: [],
    personalRecipes: [],
    errors: [],
  };
  const groups = [
    ['workouts', workouts, mapLegacyWorkoutToCloud],
    ['nutritionEntries', nutritionEntries, mapLegacyNutritionToCloud],
    ['progressEntries', progressEntries, mapLegacyProgressToCloud],
    ['personalRecipes', personalRecipes, mapPersonalRecipeToCloud],
  ];
  for (const [type, rows, mapper] of groups) {
    if (!Array.isArray(rows)) {
      prepared.errors.push({ type, index: null, legacyId: null, message: 'Expected an array of records.' });
      continue;
    }
    if (rows.length > MAX_IMPORT_RECORDS_PER_SECTION) {
      prepared.errors.push({
        type,
        index: null,
        legacyId: null,
        message: `At most ${MAX_IMPORT_RECORDS_PER_SECTION} records can be imported per section.`,
      });
      continue;
    }
    const seenIds = new Set();
    rows.forEach((row, index) => {
      const id = legacyId(row);
      try {
        if (!id || !id.trim()) throw new Error('A stable record ID is required for safe, repeatable import.');
        if (seenIds.has(id)) throw new Error(`Duplicate legacy ID "${id}" appears more than once in this section.`);
        const mapped = mapper(row);
        seenIds.add(id);
        prepared[type].push(mapped);
      } catch (error) {
        prepared.errors.push({
          type,
          index,
          legacyId: id,
          message: error instanceof Error ? error.message : 'Unknown migration error.',
        });
      }
    });
  }
  return prepared;
}
