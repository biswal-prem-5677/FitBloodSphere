const NUTRIENTS = ['calories', 'protein', 'carbs', 'fat', 'fiber'];

export function mapCloudRecipeToPersonal(row, ingredients = [], steps = []) {
  const legacyId = row.legacy_id == null ? null : String(row.legacy_id);
  return {
    id: legacyId || String(row.id),
    cloudId: String(row.id),
    legacyId,
    isPersonal: true,
    name: String(row.name ?? ''),
    region: String(row.region ?? 'My recipes'),
    mealType: row.meal_type,
    category: String(row.category ?? 'My recipes'),
    description: String(row.description ?? ''),
    prepTimeLabel: String(row.prep_time_label ?? 'Not specified'),
    method: String(row.method ?? 'Personal recipe'),
    defaultServings: Number(row.default_servings ?? 1),
    ingredients: ingredients.map((item) => ({
      foodId: String(item.food_id ?? 'custom'),
      name: String(item.food_name ?? ''),
      grams: Number(item.grams),
      per100: Object.fromEntries(NUTRIENTS.map((key) => [key, Number(item.nutrients_per_100g?.[key] ?? 0)])),
      source: String(item.source ?? 'User-entered'),
      sourceRecord: String(item.source_record ?? ''),
    })),
    steps: steps.map((item) => String(item.instruction ?? '')).filter(Boolean),
    estimateNotes: String(row.estimate_notes ?? ''),
    updatedAt: row.updated_at ?? row.created_at ?? null,
  };
}

function canonicalRecipe(recipe) {
  return {
    name: String(recipe.name ?? '').trim(),
    region: String(recipe.region ?? 'My recipes').trim(),
    mealType: recipe.mealType,
    category: String(recipe.category ?? 'My recipes').trim(),
    description: String(recipe.description ?? '').trim(),
    prepTimeLabel: String(recipe.prepTimeLabel ?? 'Not specified'),
    method: String(recipe.method ?? 'Personal recipe'),
    defaultServings: Number(recipe.defaultServings),
    estimateNotes: String(recipe.estimateNotes ?? ''),
    ingredients: (recipe.ingredients ?? []).map((item) => ({
      foodId: String(item.foodId ?? 'custom'),
      name: String(item.name ?? '').trim(),
      grams: Number(item.grams),
      per100: Object.fromEntries(NUTRIENTS.map((key) => [key, Number(item.per100?.[key] ?? 0)])),
      source: String(item.source ?? 'User-entered'),
      sourceRecord: String(item.sourceRecord ?? ''),
    })),
    steps: (recipe.steps ?? []).map((step) => String(step).trim()).filter(Boolean),
  };
}

export function arePersonalRecipesEquivalent(left, right) {
  return JSON.stringify(canonicalRecipe(left)) === JSON.stringify(canonicalRecipe(right));
}

/**
 * Local recipe IDs are stable legacy IDs. Matching IDs are compared by content:
 * equal recipes are already synced; changed copies are reported as conflicts and
 * are never imported over the cloud version automatically.
 */
export function planPersonalRecipeImport(localRecipes = [], cloudRecipes = []) {
  const cloudByLegacyId = new Map(
    cloudRecipes
      .filter((recipe) => recipe.legacyId != null && String(recipe.legacyId).length > 0)
      .map((recipe) => [String(recipe.legacyId), recipe]),
  );
  const plan = { importable: [], alreadySynced: [], conflicts: [] };

  for (const local of localRecipes) {
    const localId = String(local?.id ?? '');
    if (!localId) {
      plan.conflicts.push({ local, cloud: null, reason: 'The browser recipe has no stable ID.' });
      continue;
    }
    const cloud = cloudByLegacyId.get(localId);
    if (!cloud) {
      plan.importable.push(local);
    } else if (arePersonalRecipesEquivalent(local, cloud)) {
      plan.alreadySynced.push({ local, cloud });
    } else {
      plan.conflicts.push({
        local,
        cloud,
        reason: 'The browser and cloud copies share an ID but contain different recipe data. Neither copy was changed.',
      });
    }
  }

  return plan;
}

export function mergePersonalRecipeCollections(localRecipes = [], cloudRecipes = []) {
  const merged = new Map();
  for (const recipe of localRecipes) merged.set(String(recipe.id), recipe);
  // Cloud is authoritative for the same stable legacy ID. Browser copies remain
  // stored separately and are never removed by this presentation merge.
  for (const recipe of cloudRecipes) merged.set(String(recipe.id), recipe);
  return [...merged.values()];
}
