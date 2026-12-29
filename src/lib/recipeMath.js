import { FOOD_CATALOG } from '../data/foodCatalog.js';
import { calculateMealNutrition, validateMealIngredients } from './nutritionMath.js';

const foodById = new Map(FOOD_CATALOG.map((food) => [food.id, food]));

function round1(value) {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

export function buildRecipeIngredients(recipe) {
  if (!recipe || !Array.isArray(recipe.ingredients)) return [];
  return recipe.ingredients.map((entry, index) => {
    const food = foodById.get(entry.foodId);
    if (!food && !entry.per100) {
      throw new Error(`Recipe "${recipe.name}" references an unknown food: ${entry.foodId}.`);
    }
    return {
      id: `${recipe.id}-${entry.foodId}-${index}`,
      foodId: String(entry.foodId ?? 'custom'),
      name: String(food?.name ?? entry.name ?? '').trim(),
      grams: Number(entry.grams),
      per100: { ...(food?.per100 ?? entry.per100) },
      source: food?.source ?? String(entry.source ?? 'User-entered'),
      sourceRecord: food?.sourceRecord ?? String(entry.sourceRecord ?? ''),
    };
  });
}

export function calculateRecipe(recipe, servingsToPrepare = recipe?.defaultServings ?? 1) {
  const servings = Number(servingsToPrepare);
  if (!Number.isInteger(servings) || servings < 1 || servings > 20) {
    throw new Error('Choose between 1 and 20 servings.');
  }

  const perServingIngredients = buildRecipeIngredients(recipe);
  const validationError = validateMealIngredients(perServingIngredients);
  if (validationError) throw new Error(validationError);

  const batchIngredients = perServingIngredients.map((item) => ({
    ...item,
    grams: Math.round(item.grams * servings * 10) / 10,
  }));
  const perServingTotals = calculateMealNutrition(perServingIngredients);
  const batchTotals = calculateMealNutrition(batchIngredients);

  return {
    servings,
    perServingIngredients,
    batchIngredients,
    perServingTotals,
    batchTotals,
  };
}

export function validateRecipeCatalog(recipes) {
  if (!Array.isArray(recipes) || !recipes.length) return 'Recipe catalogue is empty.';
  const ids = new Set();
  for (const recipe of recipes) {
    if (!recipe.id || ids.has(recipe.id)) return 'Recipes must have unique, non-empty IDs.';
    ids.add(recipe.id);
    if (!String(recipe.name ?? '').trim()) return `Recipe ${recipe.id} needs a name.`;
    if (!Number.isInteger(recipe.defaultServings) || recipe.defaultServings < 1 || recipe.defaultServings > 20) {
      return `Recipe "${recipe.name}" has an invalid default serving count.`;
    }
    try {
      const ingredients = buildRecipeIngredients(recipe);
      const ingredientError = validateMealIngredients(ingredients);
      if (ingredientError) return `Recipe "${recipe.name}": ${ingredientError}`;
    } catch (error) {
      return error.message;
    }
  }
  return null;
}

export function calculateCookedYieldNutrition(batchIngredients, cookedYieldGrams, portionGrams) {
  const ingredientError = validateMealIngredients(batchIngredients);
  if (ingredientError) throw new Error(ingredientError);

  const cookedYield = Number(cookedYieldGrams);
  const portion = Number(portionGrams);
  if (!Number.isFinite(cookedYield) || cookedYield <= 0 || cookedYield > 100000) {
    throw new Error('Enter the measured cooked batch weight in grams (1–100,000 g).');
  }
  if (!Number.isFinite(portion) || portion <= 0 || portion > cookedYield) {
    throw new Error('The portion must be greater than 0 g and no larger than the cooked batch.');
  }

  const batchTotals = calculateMealNutrition(batchIngredients);
  const per100g = Object.fromEntries(Object.entries(batchTotals).map(([key, value]) => [
    key,
    round1((value * 100) / cookedYield),
  ]));
  const portionTotals = Object.fromEntries(Object.entries(batchTotals).map(([key, value]) => [
    key,
    round1((value * portion) / cookedYield),
  ]));

  return {
    cookedYieldGrams: cookedYield,
    portionGrams: portion,
    batchTotals,
    per100g,
    portionTotals,
    estimatedPortionsInBatch: round1(cookedYield / portion),
    assumptions: [
      'All calculated ingredient nutrients are assumed to remain in the cooked batch.',
      'Nutrients are assumed to be evenly distributed throughout the final cooked weight.',
      'Water changes final weight but does not add calories or macronutrients.',
      'Drained liquid, discarded cooking fat, nutrient degradation and ingredient-specific retention are not modelled.',
    ],
  };
}
