import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deletePersonalRecipe,
  getSavedRecipeStorageKey,
  loadPersonalRecipes,
  savePersonalRecipe,
  validatePersonalRecipe,
} from './savedRecipes.js';

function createStorage() {
  const values = new Map();
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };
}

function recipe(overrides = {}) {
  return {
    id: 'personal-rice-bowl',
    isPersonal: true,
    name: 'My rice bowl',
    region: 'My recipes',
    mealType: 'Lunch',
    category: 'Rice bowls',
    description: 'My weekday meal',
    prepTimeLabel: '15 min',
    method: 'Assemble',
    defaultServings: 2,
    ingredients: [{
      foodId: 'rice-white-cooked',
      name: 'White rice, cooked',
      grams: 150,
      per100: { calories: 130, protein: 2.69, carbs: 28.17, fat: 0.28, fiber: 0.4 },
      source: 'USDA FoodData Central · SR Legacy',
      sourceRecord: 'NDB 20045',
    }],
    steps: ['Cook the rice.', 'Add the toppings.'],
    estimateNotes: 'Add oil separately.',
    ...overrides,
  };
}

test('saves and reloads a personal recipe using a versioned browser-storage envelope', () => {
  const storage = createStorage();
  const saved = savePersonalRecipe(storage, recipe());

  assert.equal(saved.length, 1);
  assert.equal(saved[0].id, 'personal-rice-bowl');
  assert.equal(saved[0].isPersonal, true);
  assert.equal(loadPersonalRecipes(storage)[0].ingredients[0].sourceRecord, 'NDB 20045');
  assert.equal(JSON.parse(storage.getItem(getSavedRecipeStorageKey())).version, 1);
});

test('updates an existing recipe instead of creating duplicate IDs', () => {
  const storage = createStorage();
  savePersonalRecipe(storage, recipe());
  const updated = savePersonalRecipe(storage, recipe({ name: 'Updated rice bowl' }));

  assert.equal(updated.length, 1);
  assert.equal(updated[0].name, 'Updated rice bowl');
});

test('deletes a saved recipe by ID', () => {
  const storage = createStorage();
  savePersonalRecipe(storage, recipe());
  savePersonalRecipe(storage, recipe({ id: 'personal-dal', name: 'My dal' }));

  const remaining = deletePersonalRecipe(storage, 'personal-rice-bowl');
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, 'personal-dal');
});

test('validates required name, meal type, servings and ingredients', () => {
  assert.match(validatePersonalRecipe(recipe({ name: '  ' })), /name/i);
  assert.match(validatePersonalRecipe(recipe({ mealType: 'Midnight' })), /meal type/i);
  assert.match(validatePersonalRecipe(recipe({ defaultServings: 0 })), /servings/i);
  assert.match(validatePersonalRecipe(recipe({ ingredients: [] })), /ingredient/i);
  assert.equal(validatePersonalRecipe(recipe()), null);
});

test('ignores invalid or unsupported saved-storage data safely', () => {
  const storage = createStorage();
  assert.deepEqual(loadPersonalRecipes(storage), []);
  storage.setItem(getSavedRecipeStorageKey(), '{broken json');
  assert.deepEqual(loadPersonalRecipes(storage), []);
  storage.setItem(getSavedRecipeStorageKey(), JSON.stringify({ version: 2, recipes: [recipe()] }));
  assert.deepEqual(loadPersonalRecipes(storage), []);
});

test('reports unavailable storage and quota errors without losing the caller state', () => {
  assert.throws(() => savePersonalRecipe(null, recipe()), /storage is unavailable/i);
  const quotaStorage = {
    getItem: () => null,
    setItem: () => {
      const error = new Error('full');
      error.name = 'QuotaExceededError';
      throw error;
    },
  };
  assert.throws(() => savePersonalRecipe(quotaStorage, recipe()), /storage is full/i);
});
