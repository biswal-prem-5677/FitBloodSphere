const NUTRIENTS = ['calories', 'protein', 'carbs', 'fat', 'fiber'];

function toFiniteNumber(value) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function parseMealIngredients(value) {
  if (!value || typeof value !== 'string') return [];
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item, index) => ({
      id: String(item.id ?? `ingredient-${index}`),
      foodId: String(item.foodId ?? 'custom'),
      name: String(item.name ?? '').trim(),
      grams: toFiniteNumber(item.grams) ?? 0,
      per100: Object.fromEntries(NUTRIENTS.map((key) => [
        key,
        toFiniteNumber(item.per100?.[key]) ?? 0,
      ])),
      source: String(item.source ?? 'User-entered'),
      sourceRecord: String(item.sourceRecord ?? ''),
    })).filter((item) => item.name);
  } catch {
    return [];
  }
}

export function validateMealIngredients(ingredients) {
  if (!Array.isArray(ingredients) || !ingredients.length) return 'Add at least one ingredient.';
  for (const [index, item] of ingredients.entries()) {
    if (!String(item.name ?? '').trim()) return `Add a name for ingredient ${index + 1}.`;
    const grams = toFiniteNumber(item.grams);
    if (grams === null || grams <= 0 || grams > 5000) {
      return `Enter a quantity between 0 and 5,000 g for ${item.name}.`;
    }
    for (const key of NUTRIENTS) {
      const number = toFiniteNumber(item.per100?.[key]);
      if (number === null || number < 0 || number > 1000) {
        return `Check the ${key} per 100 g value for ${item.name}.`;
      }
    }
    if (item.per100.protein > 100 || item.per100.carbs > 100 || item.per100.fat > 100 || item.per100.fiber > 100) {
      return `Macro values for ${item.name} cannot exceed 100 g per 100 g.`;
    }
  }
  return null;
}

export function calculateMealNutrition(ingredients = []) {
  const totals = ingredients.reduce((result, item) => {
    const factor = Math.max(0, Number(item.grams) || 0) / 100;
    NUTRIENTS.forEach((key) => {
      result[key] += (Number(item.per100?.[key]) || 0) * factor;
    });
    return result;
  }, { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });

  return Object.fromEntries(NUTRIENTS.map((key) => [
    key,
    Math.round(totals[key] * 10) / 10,
  ]));
}

export function serializeMealIngredients(ingredients = []) {
  return JSON.stringify(ingredients.map((item) => ({
    id: String(item.id ?? ''),
    foodId: String(item.foodId ?? 'custom'),
    name: String(item.name ?? '').trim(),
    grams: Number(item.grams),
    per100: Object.fromEntries(NUTRIENTS.map((key) => [
      key,
      Number(item.per100?.[key] ?? 0),
    ])),
    source: String(item.source ?? 'User-entered'),
    sourceRecord: String(item.sourceRecord ?? ''),
  })));
}

export function getIngredientLineNutrition(item) {
  return calculateMealNutrition([item]);
}
