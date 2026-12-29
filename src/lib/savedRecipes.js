import { validateMealIngredients } from './nutritionMath.js';

const STORAGE_KEY = 'fitbloodsphere.saved-recipes.v1';
const MEAL_TYPES = new Set(['Breakfast', 'Lunch', 'Dinner', 'Snack']);
const MAX_NAME_LENGTH = 100;

export function getSavedRecipeStorageKey() {
  return STORAGE_KEY;
}

export function validatePersonalRecipe(recipe) {
  if (!recipe || typeof recipe !== 'object') return 'Recipe data is missing.';
  const name = String(recipe.name ?? '').trim();
  if (!name) return 'Give your recipe a name.';
  if (name.length > MAX_NAME_LENGTH) return `Recipe names must be ${MAX_NAME_LENGTH} characters or fewer.`;
  if (!MEAL_TYPES.has(recipe.mealType)) return 'Choose a valid meal type.';
  if (!Number.isInteger(Number(recipe.defaultServings)) || Number(recipe.defaultServings) < 1 || Number(recipe.defaultServings) > 20) {
    return 'Default servings must be a whole number from 1 to 20.';
  }
  if (!Array.isArray(recipe.ingredients)) return 'Add recipe ingredients.';
  const ingredientError = validateMealIngredients(recipe.ingredients);
  if (ingredientError) return ingredientError;
  if (!Array.isArray(recipe.steps) || recipe.steps.length > 30) return 'Recipe instructions must contain no more than 30 steps.';
  if (recipe.steps.some((step) => typeof step !== 'string' || step.trim().length > 500)) {
    return 'Each preparation step must be 500 characters or fewer.';
  }
  return null;
}

function normalizePersonalRecipe(recipe) {
  return {
    id: String(recipe.id),
    ...(recipe.cloudId ? { cloudId: String(recipe.cloudId) } : {}),
    ...(recipe.legacyId ? { legacyId: String(recipe.legacyId) } : {}),
    name: String(recipe.name).trim(),
    isPersonal: true,
    region: String(recipe.region ?? 'My recipes').trim() || 'My recipes',
    mealType: recipe.mealType,
    category: String(recipe.category ?? 'My recipes').trim() || 'My recipes',
    description: String(recipe.description ?? '').trim(),
    prepTimeLabel: String(recipe.prepTimeLabel ?? 'Not specified'),
    method: String(recipe.method ?? 'Personal recipe'),
    defaultServings: Number(recipe.defaultServings),
    ingredients: recipe.ingredients.map((item) => ({
      foodId: String(item.foodId ?? 'custom'),
      name: String(item.name ?? '').trim(),
      grams: Number(item.grams),
      per100: {
        calories: Number(item.per100?.calories),
        protein: Number(item.per100?.protein),
        carbs: Number(item.per100?.carbs),
        fat: Number(item.per100?.fat),
        fiber: Number(item.per100?.fiber),
      },
      source: String(item.source ?? 'User-entered'),
      sourceRecord: String(item.sourceRecord ?? ''),
    })),
    steps: recipe.steps.map((step) => String(step).trim()).filter(Boolean),
    estimateNotes: String(recipe.estimateNotes ?? ''),
    updatedAt: new Date().toISOString(),
  };
}

export function loadPersonalRecipes(storage) {
  if (!storage || typeof storage.getItem !== 'function') return [];
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (parsed?.version !== 1 || !Array.isArray(parsed.recipes)) return [];
    return parsed.recipes.filter((recipe) => (
      recipe?.isPersonal === true
      && !validatePersonalRecipe(recipe)
      && typeof recipe.id === 'string'
      && recipe.id.length > 0
    ));
  } catch {
    return [];
  }
}

export function savePersonalRecipe(storage, recipe) {
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
    throw new Error('Local recipe storage is unavailable in this browser.');
  }
  const error = validatePersonalRecipe(recipe);
  if (error) throw new Error(error);
  const id = String(recipe.id ?? '').trim();
  if (!id) throw new Error('Recipe ID is missing.');
  if (recipe.isPersonal !== true) throw new Error('Only personal recipe copies can be saved here.');

  const current = loadPersonalRecipes(storage);
  const normalized = normalizePersonalRecipe({ ...recipe, id });
  const index = current.findIndex((item) => item.id === id);
  if (index >= 0) current[index] = normalized;
  else current.unshift(normalized);

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, recipes: current }));
  } catch (error) {
    throw new Error(error?.name === 'QuotaExceededError'
      ? 'Browser storage is full. Remove unused saved recipes or clear browser storage.'
      : 'Could not save this recipe in browser storage.');
  }
  return current;
}

export function deletePersonalRecipe(storage, recipeId) {
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
    throw new Error('Local recipe storage is unavailable in this browser.');
  }
  const remaining = loadPersonalRecipes(storage).filter((recipe) => recipe.id !== String(recipeId));
  storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, recipes: remaining }));
  return remaining;
}
