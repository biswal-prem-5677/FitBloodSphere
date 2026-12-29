import { useEffect, useMemo, useState } from 'react';
import { sdk } from '@/services/sdk';
import { RECIPE_CATALOG, RECIPE_DATA_NOTE } from '@/data/recipeCatalog';
import { buildRecipeIngredients, calculateCookedYieldNutrition } from '@/lib/recipeMath';
import { calculateMealNutrition, serializeMealIngredients, validateMealIngredients } from '@/lib/nutritionMath';
import {
  deletePersonalRecipe,
  loadPersonalRecipes,
  savePersonalRecipe,
} from '@/lib/savedRecipes';
import MealBuilder from '@/components/MealBuilder';
import ApperIcon from '@/components/ApperIcon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

export const route = { path: '/recipes', layout: 'owner', access: 'authenticated' };
export const nav = { icon: 'CookingPot', label: 'Recipes & meal prep', section: 'Track', order: 45 };

const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

export default function Recipes() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [personalRecipes, setPersonalRecipes] = useState([]);
  const [storageReady, setStorageReady] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [selectedRecipeId, setSelectedRecipeId] = useState(RECIPE_CATALOG[0]?.id ?? '');
  const [activeDraft, setActiveDraft] = useState(null);
  const [recipeName, setRecipeName] = useState(RECIPE_CATALOG[0]?.name ?? '');
  const [recipeDescription, setRecipeDescription] = useState(RECIPE_CATALOG[0]?.description ?? '');
  const [recipeSteps, setRecipeSteps] = useState((RECIPE_CATALOG[0]?.steps ?? []).join('\n'));
  const [servingsToPrepare, setServingsToPrepare] = useState(String(RECIPE_CATALOG[0]?.defaultServings ?? 1));
  const [mealType, setMealType] = useState(RECIPE_CATALOG[0]?.mealType ?? 'Lunch');
  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [cookedYieldGrams, setCookedYieldGrams] = useState('');
  const [portionGrams, setPortionGrams] = useState('');
  const [draftIngredients, setDraftIngredients] = useState(() => (
    RECIPE_CATALOG[0] ? buildRecipeIngredients(RECIPE_CATALOG[0]) : []
  ));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    try {
      setPersonalRecipes(loadPersonalRecipes(window.localStorage));
      setStorageAvailable(true);
    } catch {
      setStorageAvailable(false);
    } finally {
      setStorageReady(true);
    }
  }, []);

  const allRecipes = useMemo(() => [...RECIPE_CATALOG, ...personalRecipes], [personalRecipes]);
  const categories = useMemo(() => ['All', ...new Set(allRecipes.map((recipe) => recipe.category))], [allRecipes]);
  const recipes = useMemo(() => allRecipes.filter((recipe) => {
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || [
      recipe.name,
      recipe.region,
      recipe.category,
      recipe.description,
      ...recipe.ingredients.map((item) => item.name ?? item.foodId),
    ].some((value) => String(value).toLowerCase().includes(query));
    return matchesSearch && (category === 'All' || recipe.category === category);
  }), [allRecipes, search, category]);

  const selectedRecipe = activeDraft ?? allRecipes.find((recipe) => recipe.id === selectedRecipeId) ?? null;
  const servingCount = Number(servingsToPrepare);
  const validServingCount = Number.isInteger(servingCount) && servingCount >= 1 && servingCount <= 20;
  const ingredientError = validateMealIngredients(draftIngredients);
  const perServingTotals = calculateMealNutrition(draftIngredients);
  const batchIngredients = draftIngredients.map((item) => ({
    ...item,
    grams: Math.round(Number(item.grams) * (validServingCount ? servingCount : 1) * 10) / 10,
  }));
  const batchTotals = calculateMealNutrition(batchIngredients);
  const cookedYieldNumber = Number(cookedYieldGrams);
  const recommendedPortionGrams = validServingCount && Number.isFinite(cookedYieldNumber) && cookedYieldNumber > 0
    ? Math.round((cookedYieldNumber / servingCount) * 10) / 10
    : '';
  const effectivePortionGrams = portionGrams === '' ? recommendedPortionGrams : Number(portionGrams);
  let cookedYieldResult = null;
  let cookedYieldError = '';
  if (cookedYieldGrams !== '' && effectivePortionGrams !== '') {
    try {
      cookedYieldResult = calculateCookedYieldNutrition(batchIngredients, cookedYieldGrams, effectivePortionGrams);
    } catch (error) {
      cookedYieldError = error.message;
    }
  }

  function selectRecipe(recipe) {
    setActiveDraft(null);
    setSelectedRecipeId(recipe.id);
    setRecipeName(recipe.name);
    setRecipeDescription(recipe.description ?? '');
    setRecipeSteps((recipe.steps ?? []).join('\n'));
    setMealType(recipe.mealType);
    setServingsToPrepare(String(recipe.defaultServings));
    setDraftIngredients(buildRecipeIngredients(recipe));
    setCookedYieldGrams('');
    setPortionGrams('');
  }

  function startNewRecipe() {
    const id = `personal-${Date.now()}`;
    const draft = {
      id,
      isPersonal: true,
      name: '',
      region: 'My recipes',
      mealType: 'Breakfast',
      category: 'My recipes',
      description: '',
      prepTimeLabel: 'Not specified',
      method: 'Personal recipe',
      defaultServings: 1,
      ingredients: [],
      steps: [],
      estimateNotes: 'Enter all ingredients, cooking fats and additions. Nutrition remains an estimate based on the supplied ingredient values.',
    };
    setActiveDraft(draft);
    setSelectedRecipeId(id);
    setRecipeName('');
    setRecipeDescription('');
    setRecipeSteps('');
    setMealType('Breakfast');
    setServingsToPrepare('1');
    setDraftIngredients([]);
    setCookedYieldGrams('');
    setPortionGrams('');
  }

  function saveRecipe() {
    if (!storageAvailable) return toast.error('Browser storage is unavailable. Your recipe cannot be saved on this device.');
    if (ingredientError) return toast.error(ingredientError);
    if (!recipeName.trim()) return toast.error('Give your recipe a name.');
    if (!validServingCount) return toast.error('Choose a default serving count from 1 to 20.');
    const id = selectedRecipe?.isPersonal ? selectedRecipe.id : `personal-${Date.now()}`;
    const personalRecipe = {
      id,
      isPersonal: true,
      name: recipeName.trim(),
      region: selectedRecipe?.region ?? 'My recipes',
      mealType,
      category: selectedRecipe?.isPersonal ? (selectedRecipe.category ?? 'My recipes') : (selectedRecipe?.category ?? 'My recipes'),
      description: recipeDescription.trim(),
      prepTimeLabel: selectedRecipe?.prepTimeLabel ?? 'Not specified',
      method: selectedRecipe?.method ?? 'Personal recipe',
      defaultServings: servingCount,
      ingredients: draftIngredients.map((item) => ({
        foodId: item.foodId,
        name: item.name,
        grams: Number(item.grams),
        per100: { ...item.per100 },
        source: item.source,
        sourceRecord: item.sourceRecord,
      })),
      steps: recipeSteps.split(/\r?\n/).map((step) => step.trim()).filter(Boolean),
      estimateNotes: selectedRecipe?.estimateNotes ?? 'User-defined recipe. Enter all ingredients, including oils and additions.',
    };

    try {
      const updated = savePersonalRecipe(window.localStorage, personalRecipe);
      setPersonalRecipes(updated);
      setActiveDraft(null);
      setSelectedRecipeId(id);
      toast.success(selectedRecipe?.isPersonal ? 'Personal recipe updated.' : 'Recipe saved to My Recipes.');
    } catch (error) {
      toast.error(error.message || 'Recipe could not be saved.');
    }
  }

  function removePersonalRecipe() {
    if (!selectedRecipe?.isPersonal || !storageAvailable) return;
    try {
      const updated = deletePersonalRecipe(window.localStorage, selectedRecipe.id);
      setPersonalRecipes(updated);
      setActiveDraft(null);
      const fallback = RECIPE_CATALOG[0];
      if (fallback) selectRecipe(fallback);
      else {
        setSelectedRecipeId('');
        setDraftIngredients([]);
      }
      toast.success('Personal recipe deleted from this browser.');
    } catch (error) {
      toast.error(error.message || 'Recipe could not be deleted.');
    }
  }

  async function createNutritionEntry({ totals, ingredients, name }) {
    if (!selectedRecipe) return toast.error('Choose a recipe first.');
    const snapshotError = validateMealIngredients(ingredients);
    if (snapshotError) return toast.error(snapshotError);
    if (!validServingCount) return toast.error('Choose between 1 and 20 servings to prepare.');
    if (!MEAL_TYPES.includes(mealType)) return toast.error('Choose a valid meal type.');
    if (!logDate) return toast.error('Choose the date for this meal.');

    setSaving(true);
    try {
      const result = await sdk.table('nutrition_logs_c').create({
        Name: name,
        logDate_c: logDate,
        mealType_c: mealType,
        calories_c: totals.calories,
        protein_c: totals.protein,
        carbs_c: totals.carbs,
        fats_c: totals.fat,
        fiber_c: totals.fiber,
        ingredients_c: serializeMealIngredients(ingredients),
      });
      if (!result.data?.length) {
        toast.error(result.messages?.[0] ?? 'Recipe serving could not be logged.');
        return;
      }
      toast.success('Recipe portion added to your nutrition journal.');
    } catch (error) {
      toast.error(error.message || 'Recipe serving could not be logged.');
    } finally {
      setSaving(false);
    }
  }

  function logOneStandardServing() {
    return createNutritionEntry({
      totals: perServingTotals,
      ingredients: draftIngredients,
      name: recipeName.trim() || selectedRecipe?.name || 'Homemade recipe',
    });
  }

  function logMeasuredPortion() {
    if (!cookedYieldResult) return toast.error(cookedYieldError || 'Enter the cooked batch and portion weights first.');
    const fraction = cookedYieldResult.portionGrams / cookedYieldResult.cookedYieldGrams;
    const portionIngredients = batchIngredients.map((item) => ({
      ...item,
      id: `${item.id}-portion`,
      grams: item.grams * fraction,
    }));
    return createNutritionEntry({
      totals: cookedYieldResult.portionTotals,
      ingredients: portionIngredients,
      name: `${recipeName.trim() || selectedRecipe?.name || 'Homemade recipe'} · ${cookedYieldResult.portionGrams} g portion`,
    });
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Cook, portion and track</p>
          <h1 className="mt-1 font-heading text-3xl font-bold">Recipes & meal prep</h1>
          <p className="mt-2 text-sm text-muted-foreground">Build household recipes, save them for repeat use, weigh the cooked batch and log the portion you actually ate.</p>
        </div>
        <Button onClick={startNewRecipe}><ApperIcon name="Plus" size={16} /> New personal recipe</Button>
      </header>

      <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search pakhala, dal, oats, chana..." aria-label="Search recipes" />
          <div className="flex flex-wrap gap-1">
            {categories.map((item) => (
              <Button key={item} type="button" size="sm" variant={category === item ? 'default' : 'outline'} onClick={() => setCategory(item)}>{item}</Button>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {recipes.map((recipe) => (
            <button
              key={recipe.id}
              type="button"
              onClick={() => selectRecipe(recipe)}
              aria-pressed={selectedRecipeId === recipe.id}
              className={`rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selectedRecipeId === recipe.id && !activeDraft ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><ApperIcon name="CookingPot" size={18} /></span>
                <span className="rounded-full bg-muted px-2 py-1 text-[11px] text-muted-foreground">{recipe.isPersonal ? 'My recipe' : recipe.region}</span>
              </div>
              <h2 className="mt-3 font-heading text-base font-semibold">{recipe.name}</h2>
              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{recipe.description}</p>
              <p className="mt-3 text-xs text-muted-foreground">{recipe.prepTimeLabel} · {recipe.method}</p>
            </button>
          ))}
          {!recipes.length && <p className="col-span-full rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">No recipe matches this search. Try another food or category.</p>}
        </div>
      </section>

      {selectedRecipe && (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <section className="min-w-0 space-y-5 rounded-2xl border border-border bg-card p-5 md:p-6">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{selectedRecipe.isPersonal ? 'My recipe' : selectedRecipe.region}</span>
                <span className="text-xs text-muted-foreground">{selectedRecipe.method}</span>
              </div>
              <h2 className="mt-3 font-heading text-2xl font-bold">{selectedRecipe.isPersonal ? 'Your recipe details' : selectedRecipe.name}</h2>
              <p className="mt-2 text-sm text-muted-foreground">Save a copy, edit a saved recipe, or start with a blank ingredient list. Your ingredient amounts represent one serving.</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Recipe name">
                <Input maxLength={100} value={recipeName} onChange={(event) => setRecipeName(event.target.value)} placeholder="e.g. Family dal and rice" />
              </Field>
              <Field label="Meal type">
                <Select value={mealType} onValueChange={setMealType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{MEAL_TYPES.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            </div>
            <Field label="Description (optional)">
              <Input value={recipeDescription} onChange={(event) => setRecipeDescription(event.target.value)} placeholder="A short note about your recipe" />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Servings to prepare">
                <Input type="number" min="1" max="20" step="1" value={servingsToPrepare} onChange={(event) => setServingsToPrepare(event.target.value)} aria-invalid={!validServingCount} />
              </Field>
              <Field label="Log date">
                <Input type="date" value={logDate} onChange={(event) => setLogDate(event.target.value)} />
              </Field>
            </div>
            {!validServingCount && <p className="text-xs text-destructive">Enter a whole number from 1 to 20.</p>}

            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-heading text-lg font-semibold">Ingredients for one serving</h3>
                <span className="text-xs text-muted-foreground">{draftIngredients.length} ingredients</span>
              </div>
              <MealBuilder ingredients={draftIngredients} onChange={setDraftIngredients} />
            </div>

            <Field label="Preparation steps (one step per line)">
              <Textarea rows={4} maxLength={4000} value={recipeSteps} onChange={(event) => setRecipeSteps(event.target.value)} placeholder={'1. Prepare the ingredients.\n2. Cook until ready.\n3. Weigh the final batch.'} />
            </Field>

            <div className="flex flex-wrap gap-2">
              <Button disabled={!storageReady || !storageAvailable || Boolean(ingredientError) || !recipeName.trim() || !validServingCount} onClick={saveRecipe}>
                <ApperIcon name="Save" size={16} /> {selectedRecipe.isPersonal ? 'Update saved recipe' : 'Save as my recipe'}
              </Button>
              {selectedRecipe.isPersonal && (
                <Button variant="outline" className="text-destructive" onClick={removePersonalRecipe}>
                  <ApperIcon name="Trash2" size={16} /> Delete saved recipe
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {storageAvailable
                ? 'Personal recipes are currently saved in this browser only. They do not sync to another device or account until FitBloodSphere has a connected user database.'
                : 'This browser has disabled local storage, so personal recipes cannot be saved here.'}
            </p>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-heading text-lg font-semibold">Batch quantities</h3>
                <span className="text-xs text-muted-foreground">{validServingCount ? servingCount : '—'} servings</span>
              </div>
              <div className="divide-y divide-border rounded-xl border border-border px-3">
                {batchIngredients.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span>{item.name}</span>
                    <span className="font-semibold tabular-nums">{item.grams.toLocaleString()} g</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">These are scaled ingredient quantities before cooking. The final cooked batch may weigh more or less after water is absorbed or lost.</p>
            </div>

            <div className="space-y-3">
              <h3 className="font-heading text-lg font-semibold">Preparation guidance</h3>
              <ol className="space-y-2">
                {recipeSteps.split(/\r?\n/).map((step) => step.trim()).filter(Boolean).map((step, index) => (
                  <li key={`${index}-${step}`} className="flex gap-3 text-sm">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">{index + 1}</span>
                    <span className="pt-0.5">{step}</span>
                  </li>
                ))}
                {!recipeSteps.trim() && <li className="text-sm text-muted-foreground">Add preparation steps for this recipe.</li>}
              </ol>
            </div>
          </section>

          <aside className="space-y-4 xl:sticky xl:top-5">
            <div className="rounded-2xl border border-border bg-card p-5">
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">Ingredient estimate</p>
              <h3 className="mt-1 font-heading text-lg font-semibold">Per serving before cooking</h3>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Metric label="Energy" value={perServingTotals.calories} unit="kcal" />
                <Metric label="Protein" value={perServingTotals.protein} unit="g" />
                <Metric label="Carbs" value={perServingTotals.carbs} unit="g" />
                <Metric label="Fat" value={perServingTotals.fat} unit="g" />
                <Metric label="Fibre" value={perServingTotals.fiber} unit="g" />
              </div>
              <div className="mt-4 rounded-xl bg-muted/60 p-3">
                <p className="text-xs font-semibold">Entire ingredient batch</p>
                <p className="mt-1 font-heading text-xl font-bold tabular-nums">{batchTotals.calories} kcal</p>
                <p className="text-xs text-muted-foreground">P {batchTotals.protein} g · C {batchTotals.carbs} g · F {batchTotals.fat} g</p>
              </div>
              <Button className="mt-4 w-full" disabled={saving || Boolean(ingredientError) || !validServingCount} onClick={logOneStandardServing}>
                {saving ? 'Saving...' : 'Log one standard serving'}
              </Button>
              <p className="mt-2 text-xs text-muted-foreground">Uses the ingredient quantities listed for one serving. Use the measured option below when you have weighed the cooked batch and plated portion.</p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5">
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">Cooking yield</p>
              <h3 className="mt-1 font-heading text-lg font-semibold">Weigh after cooking</h3>
              <p className="mt-1 text-xs text-muted-foreground">Water changes the final weight but does not add nutrition. Measure the complete cooked batch after removing the pot or serving vessel weight.</p>
              <div className="mt-4 space-y-3">
                <Field label="Final cooked batch weight (g)">
                  <Input type="number" min="1" max="100000" step="1" value={cookedYieldGrams} onChange={(event) => { setCookedYieldGrams(event.target.value); setPortionGrams(''); }} placeholder="e.g. 850" />
                </Field>
                <Field label="Your plated portion (g)">
                  <Input type="number" min="1" max="100000" step="1" value={portionGrams === '' ? recommendedPortionGrams : portionGrams} onChange={(event) => setPortionGrams(event.target.value)} placeholder="e.g. 220" />
                </Field>
              </div>
              {cookedYieldError && <p className="mt-3 text-xs text-destructive">{cookedYieldError}</p>}
              {cookedYieldResult && (
                <>
                  <div className="mt-4 rounded-xl bg-primary/5 p-3">
                    <p className="text-xs font-semibold">Calculated per 100 g cooked</p>
                    <p className="mt-1 font-heading text-2xl font-bold tabular-nums">{cookedYieldResult.per100g.calories} kcal</p>
                    <p className="text-xs text-muted-foreground">P {cookedYieldResult.per100g.protein} g · C {cookedYieldResult.per100g.carbs} g · F {cookedYieldResult.per100g.fat} g</p>
                  </div>
                  <div className="mt-3 rounded-xl border border-border p-3">
                    <p className="text-xs font-semibold">Your measured portion · {cookedYieldResult.portionGrams} g</p>
                    <p className="mt-1 font-heading text-xl font-bold tabular-nums">{cookedYieldResult.portionTotals.calories} kcal</p>
                    <p className="text-xs text-muted-foreground">P {cookedYieldResult.portionTotals.protein} g · C {cookedYieldResult.portionTotals.carbs} g · F {cookedYieldResult.portionTotals.fat} g</p>
                    <p className="mt-2 text-xs text-muted-foreground">Approximately {cookedYieldResult.estimatedPortionsInBatch} portions of this size in the batch.</p>
                  </div>
                  <Button className="mt-3 w-full" variant="outline" disabled={saving || Boolean(ingredientError)} onClick={logMeasuredPortion}>
                    {saving ? 'Saving...' : 'Log measured portion'}
                  </Button>
                </>
              )}
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Estimate assumes the tracked nutrients remain in the batch and are evenly distributed. Drained liquids, discarded fats, cooking-related nutrient changes and ingredient-specific retention are not modelled. Add oil, ghee and sauces as ingredients before calculating.</p>
            </div>

            <div className="rounded-2xl border border-border p-4">
              <h3 className="text-sm font-semibold">Recipe data notes</h3>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{selectedRecipe.estimateNotes || 'This is a personal recipe. Its accuracy depends on the ingredients and nutrition values entered.'}</p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{RECIPE_DATA_NOTE}</p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function Field({ label, children }) {
  return <div className="space-y-2"><Label>{label}</Label>{children}</div>;
}

function Metric({ label, value, unit }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-heading text-xl font-semibold tabular-nums">{value} <span className="text-xs font-medium text-muted-foreground">{unit}</span></p>
    </div>
  );
}
