import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arePersonalRecipesEquivalent,
  mapCloudRecipeToPersonal,
  mergePersonalRecipeCollections,
  planPersonalRecipeImport,
} from './recipeSync.js';

const localRecipe = (overrides = {}) => ({
  id: 'browser-recipe-1',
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
  ...overrides,
});

const cloudRows = (recipe = localRecipe()) => ({
  row: {
    id: 'cloud-uuid-1',
    legacy_id: recipe.id,
    name: recipe.name,
    region: recipe.region,
    meal_type: recipe.mealType,
    category: recipe.category,
    description: recipe.description,
    prep_time_label: recipe.prepTimeLabel,
    method: recipe.method,
    default_servings: recipe.defaultServings,
    estimate_notes: recipe.estimateNotes,
    created_at: '2026-12-29T00:00:00Z',
    updated_at: '2026-12-29T00:00:00Z',
  },
  ingredients: recipe.ingredients.map((item, index) => ({
    id: `ingredient-${index}`,
    food_id: item.foodId,
    food_name: item.name,
    grams: String(item.grams),
    nutrients_per_100g: Object.fromEntries(Object.entries(item.per100).map(([key, value]) => [key, String(value)])),
    source: item.source,
    source_record: item.sourceRecord,
  })),
  steps: recipe.steps.map((instruction, index) => ({ position: index + 1, instruction })),
});

test('maps normalized cloud recipe records and preserves ingredient provenance', () => {
  const rows = cloudRows();
  const mapped = mapCloudRecipeToPersonal(rows.row, rows.ingredients, rows.steps);
  assert.equal(mapped.id, 'browser-recipe-1');
  assert.equal(mapped.cloudId, 'cloud-uuid-1');
  assert.equal(mapped.ingredients[0].sourceRecord, 'NDB 20444');
  assert.equal(mapped.ingredients[0].per100.calories, 130);
  assert.deepEqual(mapped.steps, ['Cook the rice.', 'Serve with dal.']);
});

test('classifies an identical cloud copy as already synchronized', () => {
  const local = localRecipe();
  const rows = cloudRows(local);
  const cloud = mapCloudRecipeToPersonal(rows.row, rows.ingredients, rows.steps);
  const plan = planPersonalRecipeImport([local], [cloud]);
  assert.equal(plan.importable.length, 0);
  assert.equal(plan.alreadySynced.length, 1);
  assert.equal(plan.conflicts.length, 0);
  assert.equal(arePersonalRecipesEquivalent(local, cloud), true);
});

test('does not overwrite a cloud recipe when a browser copy has changed', () => {
  const local = localRecipe();
  const cloudOriginal = localRecipe({ description: 'Cloud copy still unchanged' });
  const rows = cloudRows(cloudOriginal);
  const cloud = mapCloudRecipeToPersonal(rows.row, rows.ingredients, rows.steps);
  const changedLocal = { ...local, description: 'Newer browser-only edit' };
  const plan = planPersonalRecipeImport([changedLocal], [cloud]);
  assert.equal(plan.importable.length, 0);
  assert.equal(plan.alreadySynced.length, 0);
  assert.equal(plan.conflicts.length, 1);
  assert.match(plan.conflicts[0].reason, /different recipe data/);
});

test('keeps separate browser recipes importable even if their names match', () => {
  const first = localRecipe();
  const second = localRecipe({ id: 'browser-recipe-2' });
  const rows = cloudRows(first);
  const cloud = mapCloudRecipeToPersonal(rows.row, rows.ingredients, rows.steps);
  const plan = planPersonalRecipeImport([first, second], [cloud]);
  assert.deepEqual(plan.importable.map((item) => item.id), ['browser-recipe-2']);
  assert.equal(plan.alreadySynced.length, 1);
});

test('merges cloud recipes into the screen list without deleting browser-only backups', () => {
  const local = localRecipe();
  const rows = cloudRows(local);
  const cloud = mapCloudRecipeToPersonal(rows.row, rows.ingredients, rows.steps);
  const localOnly = localRecipe({ id: 'browser-recipe-2', name: 'Other recipe' });
  const merged = mergePersonalRecipeCollections([local, localOnly], [cloud]);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((item) => item.id === local.id).cloudId, 'cloud-uuid-1');
  assert.equal(merged.find((item) => item.id === localOnly.id).name, 'Other recipe');
});
