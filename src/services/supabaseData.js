import { supabase } from './supabaseClient.js';
import { parseWorkoutLog, serializeWorkoutLog } from '../lib/trainingLog.js';
import { parseMealIngredients, serializeMealIngredients } from '../lib/nutritionMath.js';
import { mapPersonalRecipeToCloud } from '../lib/cloudDataMigration.js';
import { mapCloudRecipeToPersonal } from '../lib/recipeSync.js';
import { ACCOUNT_BACKUP_FORMAT, ACCOUNT_BACKUP_VERSION } from '../lib/cloudDataMigration.js';

const TABLE_CONFIG = {
  workouts_c: {
    table: 'workout_sessions',
    columns: {
      Id: 'id', Name: 'name', date_c: 'workout_date', duration_c: 'duration_minutes',
      focus_c: 'focus', status_c: 'status', notes_c: 'notes',
      CreatedOn: 'created_at', ModifiedOn: 'updated_at',
    },
  },
  nutrition_logs_c: {
    table: 'nutrition_entries',
    columns: {
      Id: 'id', Name: 'name', logDate_c: 'log_date', mealType_c: 'meal_type',
      calories_c: 'calories_kcal', protein_c: 'protein_g', carbs_c: 'carbs_g',
      fats_c: 'fat_g', fiber_c: 'fiber_g', CreatedOn: 'created_at', ModifiedOn: 'updated_at',
    },
  },
  progress_entries_c: {
    table: 'progress_entries',
    columns: {
      Id: 'id', Name: 'name', entryDate_c: 'entry_date', weightKg_c: 'weight_kg',
      bodyFat_c: 'body_fat_pct', notes_c: 'notes', CreatedOn: 'created_at', ModifiedOn: 'updated_at',
    },
  },
};

const failure = (error) => ({
  success: false,
  data: [],
  aggregators: [],
  messages: [error?.message ?? String(error ?? 'Database request failed.')],
  message: error?.message ?? String(error ?? 'Database request failed.'),
});

function columnFor(tableName, field) {
  return TABLE_CONFIG[tableName]?.columns[field] ?? field;
}

function parseLegacyIngredients(value) {
  if (!value) return [];
  const parsed = parseMealIngredients(typeof value === 'string' ? value : JSON.stringify(value));
  return parsed.map((item) => ({
    ...item,
    per100: {
      calories: Number(item.per100?.calories ?? 0),
      protein: Number(item.per100?.protein ?? 0),
      carbs: Number(item.per100?.carbs ?? 0),
      fat: Number(item.per100?.fat ?? 0),
      fiber: Number(item.per100?.fiber ?? 0),
    },
  }));
}

function mapWorkoutRecord(row, exercises = []) {
  const exerciseLog = exercises.map((exercise) => ({
    name: exercise.name,
    sets: (exercise.sets ?? []).map((set) => ({
      reps: Number(set.reps),
      weight: Number(set.weight_kg),
      rpe: set.rpe == null ? null : Number(set.rpe),
    })),
  }));

  return {
    Id: row.id,
    legacyId_c: row.legacy_id ?? null,
    Name: row.name,
    date_c: row.workout_date,
    duration_c: row.duration_minutes,
    focus_c: row.focus,
    status_c: row.status,
    exerciseLog_c: serializeWorkoutLog(exerciseLog),
    notes_c: row.notes ?? '',
    CreatedOn: row.created_at,
    ModifiedOn: row.updated_at,
    Owner: row.user_id ? { Id: row.user_id } : undefined,
  };
}

function mapNutritionRecord(row, ingredients = []) {
  const mappedIngredients = ingredients.map((item) => ({
    id: item.id,
    foodId: item.food_id,
    name: item.food_name,
    grams: Number(item.grams),
    per100: item.nutrients_per_100g ?? {},
    source: item.source,
    sourceRecord: item.source_record,
  }));

  return {
    Id: row.id,
    legacyId_c: row.legacy_id ?? null,
    Name: row.name,
    logDate_c: row.log_date,
    mealType_c: row.meal_type,
    calories_c: Number(row.calories_kcal),
    protein_c: Number(row.protein_g),
    carbs_c: Number(row.carbs_g),
    fats_c: Number(row.fat_g),
    fiber_c: row.fiber_g == null ? null : Number(row.fiber_g),
    ingredients_c: serializeMealIngredients(mappedIngredients),
    CreatedOn: row.created_at,
    ModifiedOn: row.updated_at,
    Owner: row.user_id ? { Id: row.user_id } : undefined,
  };
}

function mapProgressRecord(row) {
  return {
    Id: row.id,
    legacyId_c: row.legacy_id ?? null,
    Name: row.name,
    entryDate_c: row.entry_date,
    weightKg_c: row.weight_kg == null ? null : Number(row.weight_kg),
    bodyFat_c: row.body_fat_pct == null ? null : Number(row.body_fat_pct),
    notes_c: row.notes ?? '',
    CreatedOn: row.created_at,
    ModifiedOn: row.updated_at,
    Owner: row.user_id ? { Id: row.user_id } : undefined,
  };
}

function workoutPayload(record) {
  const exercises = parseWorkoutLog(record.exerciseLog_c ?? '').map((exercise) => ({
    name: exercise.name,
    sets: (exercise.sets ?? []).map((set) => ({
      reps: Number(set.reps),
      weight_kg: Number(set.weight),
      rpe: set.rpe === '' || set.rpe == null ? null : Number(set.rpe),
    })),
  }));

  return {
    session: {
      name: String(record.Name ?? '').trim(),
      workout_date: record.date_c,
      duration_minutes: record.duration_c === '' || record.duration_c == null ? null : Number(record.duration_c),
      focus: record.focus_c || 'Strength',
      status: record.status_c || 'Completed',
      notes: record.notes_c ?? '',
    },
    exercises,
  };
}

function nutritionPayload(record) {
  const ingredients = parseLegacyIngredients(record.ingredients_c);
  return {
    entry: {
      name: String(record.Name ?? '').trim(),
      log_date: record.logDate_c,
      meal_type: record.mealType_c,
      calories_kcal: Number(record.calories_c ?? 0),
      protein_g: Number(record.protein_c ?? 0),
      carbs_g: Number(record.carbs_c ?? 0),
      fat_g: Number(record.fats_c ?? 0),
      fiber_g: record.fiber_c == null || record.fiber_c === '' ? null : Number(record.fiber_c),
    },
    ingredients: ingredients.map((item, index) => ({
      position: index + 1,
      food_id: item.foodId || 'custom',
      food_name: item.name,
      grams: Number(item.grams),
      nutrients_per_100g: item.per100,
      source: item.source || 'User-entered',
      source_record: item.sourceRecord || '',
    })),
  };
}

function progressPayload(record) {
  return {
    name: String(record.Name ?? 'Progress check-in').trim() || 'Progress check-in',
    entry_date: record.entryDate_c,
    weight_kg: record.weightKg_c === '' || record.weightKg_c == null ? null : Number(record.weightKg_c),
    body_fat_pct: record.bodyFat_c === '' || record.bodyFat_c == null ? null : Number(record.bodyFat_c),
    notes: record.notes_c ?? '',
  };
}

class SupabaseTableQuery {
  constructor(tableName) {
    this.tableName = tableName;
    this.selectedFields = '*';
    this.filters = [];
    this.order = null;
    this.maxRows = null;
    this.offset = 0;
    this.countConfig = null;
  }

  select(fields) {
    this.selectedFields = fields ?? '*';
    return this;
  }

  orderByDesc(field) {
    this.order = { field, ascending: false };
    return this;
  }

  limit(value) {
    this.maxRows = Math.max(0, Number(value) || 0);
    return this;
  }

  page(pageNumber, pageSize) {
    const size = Math.max(1, Number(pageSize) || 20);
    const page = Math.max(1, Number(pageNumber) || 1);
    this.maxRows = size;
    this.offset = (page - 1) * size;
    return this;
  }

  eq(field, value) {
    this.filters.push({ field, operator: 'eq', value });
    return this;
  }

  ilike(field, value) {
    const query = String(value ?? '');
    this.filters.push({ field, operator: 'ilike', value: query.includes('%') ? query : '%' + query + '%' });
    return this;
  }

  where(condition) {
    if (!condition || typeof condition !== 'object') return this;
    const field = condition.field ?? condition.column;
    const value = condition.value;
    const operator = String(condition.operator ?? condition.op ?? 'eq').toLowerCase();
    if (!field) return this;
    if (operator === 'contains' || operator === 'ilike') return this.ilike(field, value);
    if (operator === 'eq' || operator === '=' || operator === 'equals') return this.eq(field, value);
    return this;
  }

  aggregate(config) {
    this.countConfig = Array.isArray(config) ? config : [];
    return this;
  }

  async fetch() {
    if (!supabase) return failure('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.');
    const config = TABLE_CONFIG[this.tableName];
    if (!config) return failure('This data table is not connected to the FitBloodSphere database: ' + this.tableName);

    try {
      let query = supabase.from(config.table).select(
        this.countConfig ? 'id' : '*',
        this.countConfig ? { count: 'exact', head: true } : undefined,
      );

      for (const filter of this.filters) {
        const column = columnFor(this.tableName, filter.field);
        if (filter.operator === 'ilike') query = query.ilike(column, filter.value);
        else query = query.eq(column, filter.value);
      }

      if (this.order) query = query.order(columnFor(this.tableName, this.order.field), { ascending: this.order.ascending });
      if (this.maxRows != null) {
        if (this.offset > 0) query = query.range(this.offset, this.offset + this.maxRows - 1);
        else query = query.limit(this.maxRows);
      }

      const { data, error, count } = await query;
      if (error) return failure(error);
      if (this.countConfig) {
        return {
          success: true,
          data: [],
          aggregators: this.countConfig.map((item) => ({
            id: item.id,
            data: { count: count ?? 0 },
            count: count ?? 0,
          })),
          messages: [],
        };
      }

      if (this.tableName === 'workouts_c') {
        const records = await loadWorkoutRecords(data ?? []);
        return { success: true, data: records, aggregators: [], messages: [] };
      }
      if (this.tableName === 'nutrition_logs_c') {
        const records = await loadNutritionRecords(data ?? []);
        return { success: true, data: records, aggregators: [], messages: [] };
      }
      return { success: true, data: (data ?? []).map(mapProgressRecord), aggregators: [], messages: [] };
    } catch (error) {
      return failure(error);
    }
  }

  async get(id) {
    const previousFilters = this.filters;
    this.filters = [...previousFilters, { field: 'Id', operator: 'eq', value: id }];
    const result = await this.fetch();
    this.filters = previousFilters;
    return {
      ...result,
      data: result.success ? (result.data?.[0] ?? null) : null,
    };
  }

  async create(record) {
    if (!supabase) return failure('Supabase is not configured.');
    try {
      if (this.tableName === 'workouts_c') {
        return await saveWorkoutRecord(record, null);
      }
      if (this.tableName === 'nutrition_logs_c') {
        return await saveNutritionRecord(record, null);
      }
      if (this.tableName === 'progress_entries_c') {
        const { data, error } = await supabase.from('progress_entries').insert(progressPayload(record)).select('*').single();
        if (error) return failure(error);
        return { success: true, data: [mapProgressRecord(data)], messages: [] };
      }
      return failure('Create is not supported for this data table.');
    } catch (error) {
      return failure(error);
    }
  }

  async update(record) {
    if (!supabase) return failure('Supabase is not configured.');
    const id = record?.Id;
    if (!id) return failure('The record ID is missing.');
    try {
      if (this.tableName === 'workouts_c') return await saveWorkoutRecord(record, id);
      if (this.tableName === 'nutrition_logs_c') return await saveNutritionRecord(record, id);
      if (this.tableName === 'progress_entries_c') {
        const { data, error } = await supabase.from('progress_entries').update(progressPayload(record)).eq('id', id).select('*').maybeSingle();
        if (error) return failure(error);
        return { success: true, data: data ? [mapProgressRecord(data)] : [], messages: [] };
      }
      return failure('Update is not supported for this data table.');
    } catch (error) {
      return failure(error);
    }
  }

  async remove(id) {
    if (!supabase) return failure('Supabase is not configured.');
    const table = TABLE_CONFIG[this.tableName]?.table;
    if (!table) return failure('Delete is not supported for this data table.');
    try {
      const { data, error } = await supabase.from(table).delete().eq('id', id).select('id');
      if (error) return failure(error);
      return { success: true, data: (data ?? []).map((row) => ({ Id: row.id })), messages: [] };
    } catch (error) {
      return failure(error);
    }
  }
}

async function loadWorkoutRecords(rows) {
  if (!rows.length) return [];
  const workoutIds = rows.map((row) => row.id);
  const { data: exerciseRows, error: exerciseError } = await supabase
    .from('workout_exercises').select('*').in('workout_id', workoutIds).order('position');
  if (exerciseError) throw exerciseError;
  const exercises = exerciseRows ?? [];
  const exerciseIds = exercises.map((row) => row.id);
  let sets = [];
  if (exerciseIds.length) {
    const { data, error } = await supabase.from('workout_sets').select('*').in('exercise_id', exerciseIds).order('position');
    if (error) throw error;
    sets = data ?? [];
  }
  const setsByExercise = new Map();
  for (const set of sets) {
    const list = setsByExercise.get(set.exercise_id) ?? [];
    list.push(set);
    setsByExercise.set(set.exercise_id, list);
  }
  const exercisesByWorkout = new Map();
  for (const exercise of exercises) {
    const list = exercisesByWorkout.get(exercise.workout_id) ?? [];
    list.push({ ...exercise, sets: setsByExercise.get(exercise.id) ?? [] });
    exercisesByWorkout.set(exercise.workout_id, list);
  }
  return rows.map((row) => mapWorkoutRecord(row, exercisesByWorkout.get(row.id) ?? []));
}

async function loadNutritionRecords(rows) {
  if (!rows.length) return [];
  const entryIds = rows.map((row) => row.id);
  const { data: ingredients, error } = await supabase
    .from('nutrition_entry_ingredients').select('*').in('entry_id', entryIds).order('position');
  if (error) throw error;
  const ingredientsByEntry = new Map();
  for (const item of ingredients ?? []) {
    const list = ingredientsByEntry.get(item.entry_id) ?? [];
    list.push(item);
    ingredientsByEntry.set(item.entry_id, list);
  }
  return rows.map((row) => mapNutritionRecord(row, ingredientsByEntry.get(row.id) ?? []));
}

async function saveWorkoutRecord(record, id) {
  const payload = workoutPayload(record);
  const { data, error } = await supabase.rpc('save_workout_session', {
    p_id: id,
    p_session: payload.session,
    p_exercises: payload.exercises,
  });
  if (error) return failure(error);
  const saved = await new SupabaseTableQuery('workouts_c').get(data);
  return saved.success && saved.data
    ? { success: true, data: [saved.data], messages: [] }
    : failure(saved.messages?.[0] ?? 'Workout saved but could not be reloaded.');
}

async function saveNutritionRecord(record, id) {
  const payload = nutritionPayload(record);
  const { data, error } = await supabase.rpc('save_nutrition_entry', {
    p_id: id,
    p_entry: payload.entry,
    p_ingredients: payload.ingredients,
  });
  if (error) return failure(error);
  const saved = await new SupabaseTableQuery('nutrition_logs_c').get(data);
  return saved.success && saved.data
    ? { success: true, data: [saved.data], messages: [] }
    : failure(saved.messages?.[0] ?? 'Meal saved but could not be reloaded.');
}

async function loadSavedRecipesFromCloud() {
  if (!supabase) return failure('Supabase is not configured.');
  try {
    const recipes = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabase
        .from('saved_recipes')
        .select('*')
        .order('updated_at', { ascending: false })
        .range(offset, offset + 499);
      if (error) return failure(error);
      recipes.push(...(data ?? []));
      if ((data ?? []).length < 500) break;
    }
    if (!recipes.length) return { success: true, data: [], messages: [] };

    const recipeIds = recipes.map((recipe) => recipe.id);
    const [ingredientResult, stepResult] = await Promise.all([
      supabase.from('recipe_ingredients').select('*').in('recipe_id', recipeIds).order('position'),
      supabase.from('recipe_steps').select('*').in('recipe_id', recipeIds).order('position'),
    ]);
    if (ingredientResult.error) return failure(ingredientResult.error);
    if (stepResult.error) return failure(stepResult.error);

    const ingredientsByRecipe = new Map();
    for (const ingredient of ingredientResult.data ?? []) {
      const list = ingredientsByRecipe.get(ingredient.recipe_id) ?? [];
      list.push(ingredient);
      ingredientsByRecipe.set(ingredient.recipe_id, list);
    }
    const stepsByRecipe = new Map();
    for (const step of stepResult.data ?? []) {
      const list = stepsByRecipe.get(step.recipe_id) ?? [];
      list.push(step);
      stepsByRecipe.set(step.recipe_id, list);
    }

    return {
      success: true,
      data: recipes.map((recipe) => mapCloudRecipeToPersonal(
        recipe,
        ingredientsByRecipe.get(recipe.id) ?? [],
        stepsByRecipe.get(recipe.id) ?? [],
      )),
      messages: [],
    };
  } catch (error) {
    return failure(error);
  }
}

async function saveSavedRecipeRecord(recipe) {
  if (!supabase) return failure('Supabase is not configured.');
  try {
    const payload = mapPersonalRecipeToCloud(recipe);
    const { data, error } = await supabase.rpc('save_saved_recipe', {
      p_id: recipe.cloudId || null,
      p_legacy_id: recipe.legacyId || String(recipe.id),
      p_recipe: payload.recipe,
      p_ingredients: payload.ingredients,
      p_steps: payload.steps,
    });
    if (error) return failure(error);

    const recipeId = typeof data === 'string' ? data : data?.id;
    if (!recipeId) return failure('The database did not return the saved recipe ID.');

    const refreshed = await loadSavedRecipesFromCloud();
    if (!refreshed.success) return refreshed;
    const saved = refreshed.data.find((item) => item.cloudId === String(recipeId));
    if (!saved) return failure('The recipe was saved but could not be verified after reloading.');
    return {
      success: true,
      data: saved,
      inserted: Boolean(data?.inserted),
      messages: [],
    };
  } catch (error) {
    return failure(error);
  }
}

async function deleteSavedRecipeRecord(cloudId) {
  if (!supabase) return failure('Supabase is not configured.');
  if (!cloudId) return failure('The cloud recipe ID is missing.');
  try {
    const { data, error } = await supabase
      .from('saved_recipes').delete().eq('id', cloudId).select('id');
    if (error) return failure(error);
    if (!data?.length) return failure('Recipe not found or not owned by this account.');
    return { success: true, data: data[0].id, messages: [] };
  } catch (error) {
    return failure(error);
  }
}

export const savedRecipeRepository = {
  list: loadSavedRecipesFromCloud,
  save: saveSavedRecipeRecord,
  remove: deleteSavedRecipeRecord,
};

async function fetchAllAccountRows(tableName) {
  const records = [];
  for (let page = 1; ; page += 1) {
    const result = await new SupabaseTableQuery(tableName).page(page, 500).fetch();
    if (!result.success) return result;
    records.push(...(result.data ?? []));
    if ((result.data ?? []).length < 500) break;
  }
  return { success: true, data: records, messages: [] };
}

async function exportAccountData() {
  if (!supabase) return failure('Supabase is not configured.');
  try {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return failure(userError ?? new Error('Sign in to export your account data.'));

    const [workouts, nutritionEntries, progressEntries, personalRecipes] = await Promise.all([
      fetchAllAccountRows('workouts_c'),
      fetchAllAccountRows('nutrition_logs_c'),
      fetchAllAccountRows('progress_entries_c'),
      loadSavedRecipesFromCloud(),
    ]);
    for (const result of [workouts, nutritionEntries, progressEntries, personalRecipes]) {
      if (!result.success) return result;
    }

    const stripOwner = (record) => {
      const { Owner, ...portable } = record;
      return portable;
    };
    return {
      success: true,
      messages: [],
      data: {
        format: ACCOUNT_BACKUP_FORMAT,
        version: ACCOUNT_BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        sourceAccountId: userData.user.id,
        workouts: workouts.data.map(stripOwner),
        nutritionEntries: nutritionEntries.data.map(stripOwner),
        progressEntries: progressEntries.data.map(stripOwner),
        personalRecipes: personalRecipes.data,
      },
    };
  } catch (error) {
    return failure(error);
  }
}

async function importAccountData(prepared) {
  if (!supabase) return failure('Supabase is not configured.');
  if (!prepared || typeof prepared !== 'object') return failure('Prepared backup data is missing.');
  if (prepared.errors?.length) return failure('Resolve every validation error before importing this backup.');
  const sections = ['workouts', 'nutritionEntries', 'progressEntries', 'personalRecipes'];
  if (sections.some((key) => !Array.isArray(prepared[key]))) {
    return failure('Prepared backup sections are incomplete.');
  }
  try {
    const { data, error } = await supabase.rpc('import_legacy_account_data', {
      p_workouts: prepared.workouts,
      p_nutrition_entries: prepared.nutritionEntries,
      p_progress_entries: prepared.progressEntries,
      p_personal_recipes: prepared.personalRecipes,
    });
    if (error) return failure(error);
    return { success: true, data, messages: [] };
  } catch (error) {
    return failure(error);
  }
}

export const accountDataRepository = {
  export: exportAccountData,
  import: importAccountData,
};


export function createSupabaseTable(tableName) {
  return new SupabaseTableQuery(tableName);
}

export const supabaseDataMappers = {
  mapProgressRecord,
  mapWorkoutRecord,
  mapNutritionRecord,
  workoutPayload,
  nutritionPayload,
};
