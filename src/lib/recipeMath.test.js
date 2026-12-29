import test from 'node:test';
import assert from 'node:assert/strict';
import { RECIPE_CATALOG, RECIPE_DATA_NOTE } from '../data/recipeCatalog.js';
import {
  buildRecipeIngredients,
  calculateRecipe,
  calculateCookedYieldNutrition,
  validateRecipeCatalog,
} from './recipeMath.js';

test('all starter recipes resolve to catalogue foods and have valid serving sizes', () => {
  assert.equal(validateRecipeCatalog(RECIPE_CATALOG), null);
  assert.equal(RECIPE_CATALOG.length, 7);
});

test('recipe totals are calculated from a single serving ingredient snapshot', () => {
  const recipe = RECIPE_CATALOG.find((item) => item.id === 'banana-oats-dahi');
  const result = calculateRecipe(recipe, 1);
  assert.equal(result.servings, 1);
  assert.equal(result.perServingIngredients.length, 4);
  assert.equal(result.batchTotals.calories, result.perServingTotals.calories);
  assert.ok(result.perServingTotals.protein > 0);
});

test('batch quantities and totals scale with requested servings', () => {
  const recipe = RECIPE_CATALOG.find((item) => item.id === 'dal-chawal-bowl');
  const one = calculateRecipe(recipe, 1);
  const four = calculateRecipe(recipe, 4);

  assert.equal(four.batchIngredients[0].grams, one.batchIngredients[0].grams * 4);
  assert.equal(four.batchTotals.calories, one.batchTotals.calories * 4);
  assert.deepEqual(four.perServingTotals, one.perServingTotals);
});

test('recipe ingredients preserve each underlying food source and record ID', () => {
  const recipe = RECIPE_CATALOG.find((item) => item.id === 'chana-rice-tomato-bowl');
  const ingredients = buildRecipeIngredients(recipe);
  const chickpeas = ingredients.find((item) => item.foodId === 'chickpeas-raw');

  assert.equal(chickpeas.source, 'USDA FoodData Central · SR Legacy');
  assert.equal(chickpeas.sourceRecord, 'NDB 16056');
  assert.equal(recipe.ingredients.find((item) => item.foodId === 'chickpeas-raw').grams, 30);
  assert.match(recipe.estimateNotes, /dry starting weight/i);
});

test('rejects invalid serving counts and unknown food references', () => {
  const recipe = RECIPE_CATALOG[0];
  assert.throws(() => calculateRecipe(recipe, 0), /1 and 20 servings/i);
  assert.throws(() => calculateRecipe(recipe, 21), /1 and 20 servings/i);
  assert.throws(() => buildRecipeIngredients({
    ...recipe,
    ingredients: [{ foodId: 'not-in-catalogue', grams: 100 }],
  }), /unknown food/i);
});

test('catalogue discloses that starter recipes are editable estimates', () => {
  assert.match(RECIPE_DATA_NOTE, /editable starting templates/i);
  assert.match(RECIPE_DATA_NOTE, /oil, ghee/i);
});

test('calculates nutrition density from the measured cooked batch weight', () => {
  const rice = buildRecipeIngredients(RECIPE_CATALOG[0]);
  const batch = rice.map((item) => ({ ...item, grams: item.grams * 2 }));
  const result = calculateCookedYieldNutrition(batch, 600, 150);

  assert.equal(result.cookedYieldGrams, 600);
  assert.equal(result.portionGrams, 150);
  assert.equal(result.per100g.calories, Math.round((result.batchTotals.calories / 6) * 10) / 10);
  assert.equal(result.portionTotals.calories, Math.round((result.batchTotals.calories / 4) * 10) / 10);
  assert.equal(result.estimatedPortionsInBatch, 4);
  assert.equal(result.assumptions.length, 4);
});

test('rejects zero yield, invalid portion weights and portions larger than the batch', () => {
  const ingredients = buildRecipeIngredients(RECIPE_CATALOG[0]);
  assert.throws(() => calculateCookedYieldNutrition(ingredients, 0, 50), /cooked batch weight/i);
  assert.throws(() => calculateCookedYieldNutrition(ingredients, 500, 0), /portion must be greater/i);
  assert.throws(() => calculateCookedYieldNutrition(ingredients, 500, 501), /portion must be greater/i);
});

test('supports saved custom ingredient nutrition snapshots without requiring a catalogue ID', () => {
  const personalRecipe = {
    id: 'my-dal',
    name: 'My dal',
    ingredients: [{
      foodId: 'custom',
      name: 'Homemade dal mix',
      grams: 120,
      per100: { calories: 140, protein: 8, carbs: 18, fat: 3, fiber: 5 },
      source: 'User-entered recipe estimate',
      sourceRecord: '',
    }],
  };
  const [ingredient] = buildRecipeIngredients(personalRecipe);
  assert.equal(ingredient.name, 'Homemade dal mix');
  assert.equal(ingredient.grams, 120);
  assert.equal(ingredient.per100.calories, 140);
  assert.equal(ingredient.source, 'User-entered recipe estimate');
});
