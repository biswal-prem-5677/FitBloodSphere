import { useMemo, useState } from 'react';
import { sdk } from '@/services/sdk';
import { RECIPE_CATALOG, RECIPE_DATA_NOTE } from '@/data/recipeCatalog';
import { buildRecipeIngredients } from '@/lib/recipeMath';
import { calculateMealNutrition, serializeMealIngredients, validateMealIngredients } from '@/lib/nutritionMath';
import MealBuilder from '@/components/MealBuilder';
import ApperIcon from '@/components/ApperIcon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

export const route = { path: '/recipes', layout: 'owner', access: 'authenticated' };
export const nav = { icon: 'CookingPot', label: 'Recipes & meal prep', section: 'Track', order: 45 };

const CATEGORIES = ['All', ...new Set(RECIPE_CATALOG.map((recipe) => recipe.category))];
const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

export default function Recipes() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [selectedRecipeId, setSelectedRecipeId] = useState(RECIPE_CATALOG[0]?.id ?? '');
  const [servingsToPrepare, setServingsToPrepare] = useState('2');
  const [mealType, setMealType] = useState(RECIPE_CATALOG[0]?.mealType ?? 'Lunch');
  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [draftIngredients, setDraftIngredients] = useState(() => (
    RECIPE_CATALOG[0] ? buildRecipeIngredients(RECIPE_CATALOG[0]) : []
  ));
  const [saving, setSaving] = useState(false);

  const recipes = useMemo(() => RECIPE_CATALOG.filter((recipe) => {
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || [
      recipe.name,
      recipe.region,
      recipe.category,
      recipe.description,
      ...recipe.ingredients.map((item) => item.foodId),
    ].some((value) => value.toLowerCase().includes(query));
    return matchesSearch && (category === 'All' || recipe.category === category);
  }), [search, category]);

  const selectedRecipe = RECIPE_CATALOG.find((recipe) => recipe.id === selectedRecipeId) ?? null;
  const servingCount = Number(servingsToPrepare);
  const validServingCount = Number.isInteger(servingCount) && servingCount >= 1 && servingCount <= 20;
  const ingredientError = validateMealIngredients(draftIngredients);
  const perServingTotals = calculateMealNutrition(draftIngredients);
  const batchIngredients = draftIngredients.map((item) => ({
    ...item,
    grams: Math.round(Number(item.grams) * (validServingCount ? servingCount : 1) * 10) / 10,
  }));
  const batchTotals = calculateMealNutrition(batchIngredients);

  function selectRecipe(recipe) {
    setSelectedRecipeId(recipe.id);
    setMealType(recipe.mealType);
    setServingsToPrepare(String(recipe.defaultServings));
    setDraftIngredients(buildRecipeIngredients(recipe));
  }

  async function logOneServing() {
    if (!selectedRecipe) return toast.error('Choose a recipe first.');
    if (ingredientError) return toast.error(ingredientError);
    if (!validServingCount) return toast.error('Choose between 1 and 20 servings to prepare.');
    if (!MEAL_TYPES.includes(mealType)) return toast.error('Choose a valid meal type.');
    if (!logDate) return toast.error('Choose the date for this meal.');

    setSaving(true);
    try {
      const result = await sdk.table('nutrition_logs_c').create({
        Name: selectedRecipe.name,
        logDate_c: logDate,
        mealType_c: mealType,
        calories_c: perServingTotals.calories,
        protein_c: perServingTotals.protein,
        carbs_c: perServingTotals.carbs,
        fats_c: perServingTotals.fat,
        fiber_c: perServingTotals.fiber,
        ingredients_c: serializeMealIngredients(draftIngredients),
      });
      if (!result.data?.length) {
        toast.error(result.messages?.[0] ?? 'Recipe serving could not be logged.');
        return;
      }
      toast.success('One serving added to your nutrition journal.');
    } catch (error) {
      toast.error(error.message || 'Recipe serving could not be logged.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Cook, portion and track</p>
        <h1 className="mt-1 font-heading text-3xl font-bold">Recipes & meal prep</h1>
        <p className="mt-2 text-sm text-muted-foreground">Start with an editable Indian-inspired recipe, adjust ingredients to your kitchen, scale the batch and log one measured serving.</p>
      </header>

      <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search pakhala, dal, oats, chana..." aria-label="Search recipes" />
          <div className="flex flex-wrap gap-1">
            {CATEGORIES.map((item) => (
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
              className={`rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selectedRecipeId === recipe.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><ApperIcon name="CookingPot" size={18} /></span>
                <span className="rounded-full bg-muted px-2 py-1 text-[11px] text-muted-foreground">{recipe.region}</span>
              </div>
              <h2 className="mt-3 font-heading text-base font-semibold">{recipe.name}</h2>
              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{recipe.description}</p>
              <p className="mt-3 text-xs text-muted-foreground">{recipe.prepMinutes} min · {recipe.method}</p>
            </button>
          ))}
          {!recipes.length && <p className="col-span-full rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">No recipe matches this search. Try another food or category.</p>}
        </div>
      </section>

      {selectedRecipe && (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="min-w-0 space-y-5 rounded-2xl border border-border bg-card p-5 md:p-6">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{selectedRecipe.region}</span>
                <span className="text-xs text-muted-foreground">{selectedRecipe.method}</span>
              </div>
              <h2 className="mt-3 font-heading text-2xl font-bold">{selectedRecipe.name}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{selectedRecipe.description}</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Servings to prepare">
                <Input
                  type="number"
                  min="1"
                  max="20"
                  step="1"
                  value={servingsToPrepare}
                  onChange={(event) => setServingsToPrepare(event.target.value)}
                  aria-invalid={!validServingCount}
                />
              </Field>
              <Field label="Log this serving as">
                <Select value={mealType} onValueChange={setMealType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{MEAL_TYPES.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            </div>
            {!validServingCount && <p className="text-xs text-destructive">Enter a whole number from 1 to 20.</p>}

            <div>
              <h3 className="mb-3 font-heading text-lg font-semibold">Ingredients for one serving</h3>
              <MealBuilder ingredients={draftIngredients} onChange={setDraftIngredients} />
            </div>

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
              <p className="text-xs text-muted-foreground">Batch quantities multiply the edited one-serving ingredient amounts. Water and cooking yield are not used to inflate or reduce nutrient totals.</p>
            </div>

            <div className="space-y-3">
              <h3 className="font-heading text-lg font-semibold">Preparation</h3>
              <ol className="space-y-2">
                {selectedRecipe.steps.map((step, index) => (
                  <li key={step} className="flex gap-3 text-sm">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">{index + 1}</span>
                    <span className="pt-0.5">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <aside className="space-y-4 xl:sticky xl:top-5">
            <div className="rounded-2xl border border-border bg-card p-5">
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">Nutrition estimate</p>
              <h3 className="mt-1 font-heading text-lg font-semibold">One serving</h3>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Metric label="Energy" value={perServingTotals.calories} unit="kcal" />
                <Metric label="Protein" value={perServingTotals.protein} unit="g" />
                <Metric label="Carbs" value={perServingTotals.carbs} unit="g" />
                <Metric label="Fat" value={perServingTotals.fat} unit="g" />
                <Metric label="Fibre" value={perServingTotals.fiber} unit="g" />
              </div>
              <div className="mt-4 rounded-xl bg-muted/60 p-3">
                <p className="text-xs font-semibold">Entire prepared batch</p>
                <p className="mt-1 font-heading text-xl font-bold tabular-nums">{batchTotals.calories} kcal</p>
                <p className="text-xs text-muted-foreground">P {batchTotals.protein} g · C {batchTotals.carbs} g · F {batchTotals.fat} g</p>
              </div>
              <Field label="Meal date">
                <Input type="date" value={logDate} onChange={(event) => setLogDate(event.target.value)} />
              </Field>
              <Button className="mt-4 w-full" disabled={saving || Boolean(ingredientError) || !validServingCount} onClick={logOneServing}>
                {saving ? 'Saving...' : 'Log one serving'}
              </Button>
              <p className="mt-2 text-xs text-muted-foreground">This adds one serving to your nutrition journal, not the entire meal-prep batch.</p>
            </div>

            <div className="rounded-2xl border border-border p-4">
              <h3 className="text-sm font-semibold">Recipe estimate notes</h3>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{selectedRecipe.estimateNotes}</p>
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
