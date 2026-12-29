import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMealNutrition,
  parseMealIngredients,
  serializeMealIngredients,
  validateMealIngredients,
} from './nutritionMath.js';

const cookedRice = {
  id: 'rice-1',
  foodId: 'rice-white-cooked',
  name: 'White rice, cooked',
  grams: 150,
  per100: { calories: 130, protein: 2.69, carbs: 28.17, fat: 0.28, fiber: 0.4 },
  source: 'USDA FoodData Central · SR Legacy',
  sourceRecord: 'NDB 20045',
};

test('scales every nutrient from per-100g values to the selected gram quantity', () => {
  const totals = calculateMealNutrition([cookedRice]);
  assert.deepEqual(totals, {
    calories: 195,
    protein: 4,
    carbs: 42.3,
    fat: 0.4,
    fiber: 0.6,
  });
});

test('adds multiple ingredient rows into a meal total', () => {
  const banana = {
    id: 'banana-1',
    name: 'Banana, raw',
    grams: 100,
    per100: { calories: 98, protein: 0.74, carbs: 23, fat: 0.29, fiber: 1.7 },
  };
  const totals = calculateMealNutrition([cookedRice, banana]);
  assert.equal(totals.calories, 293);
  assert.equal(totals.protein, 4.8);
  assert.equal(totals.carbs, 65.3);
  assert.equal(totals.fiber, 2.3);
});

test('rejects empty meals, zero quantities and negative macro values', () => {
  assert.match(validateMealIngredients([]), /at least one ingredient/i);
  assert.match(validateMealIngredients([{ ...cookedRice, grams: 0 }]), /quantity/i);
  assert.match(validateMealIngredients([{
    ...cookedRice,
    per100: { ...cookedRice.per100, fat: -1 },
  }]), /fat/i);
});

test('serializes and parses an ingredient snapshot without losing its source record', () => {
  const encoded = serializeMealIngredients([cookedRice]);
  const decoded = parseMealIngredients(encoded);
  assert.equal(decoded.length, 1);
  assert.equal(decoded[0].grams, 150);
  assert.equal(decoded[0].sourceRecord, 'NDB 20045');
  assert.equal(decoded[0].per100.calories, 130);
});

test('handles absent and malformed saved ingredient data without throwing', () => {
  assert.deepEqual(parseMealIngredients(''), []);
  assert.deepEqual(parseMealIngredients('{broken'), []);
  assert.deepEqual(parseMealIngredients(JSON.stringify({ ingredients: [] })), []);
});
