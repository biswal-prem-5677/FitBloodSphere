import { FOOD_CATALOG } from '../data/foodCatalog.js';
import { calculateMealNutrition, validateMealIngredients } from './nutritionMath.js';

const foodById = new Map(FOOD_CATALOG.map((food) => [food.id, food]));

export function buildRecipeIngredients(recipe) {
  if (!recipe || !Array.isArray(recipe.ingredients)) return [];
  return recipe.ingredients.map((entry) => {
    const food = foodById.get(entry.foodId);
    if (!food) {
      throw new Error(`Recipe "${recipe.name}" references an unknown food: ${entry.foodId}.`);
    }
    return {
      id: `${recipe.id}-${food.id}`,
      foodId: food.id,
      name: food.name,
      grams: Number(entry.grams),
      per100: { ...food.per100 },
      source: food.source,
      sourceRecord: food.sourceRecord,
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
