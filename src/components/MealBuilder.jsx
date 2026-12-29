import { useMemo, useState } from 'react';
import { FOOD_CATALOG, FOOD_DATA_NOTE } from '@/data/foodCatalog';
import { calculateMealNutrition, getIngredientLineNutrition, validateMealIngredients } from '@/lib/nutritionMath';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';

const EMPTY_CUSTOM = {
  name: '',
  calories: '0',
  protein: '0',
  carbs: '0',
  fat: '0',
  fiber: '0',
};

export default function MealBuilder({ ingredients, onChange }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [customOpen, setCustomOpen] = useState(false);
  const [custom, setCustom] = useState(EMPTY_CUSTOM);

  const categories = ['All', ...new Set(FOOD_CATALOG.map((food) => food.category))];
  const filteredFoods = useMemo(() => FOOD_CATALOG.filter((food) => {
    const matchesCategory = category === 'All' || food.category === category;
    const query = search.trim().toLowerCase();
    const matchesSearch = !query
      || [food.name, ...food.localNames].some((value) => value.toLowerCase().includes(query));
    return matchesCategory && matchesSearch;
  }), [category, search]);

  const totals = calculateMealNutrition(ingredients);

  function addFood(food) {
    onChange([...ingredients, {
      id: `${food.id}-${Date.now()}`,
      foodId: food.id,
      name: food.name,
      grams: 100,
      per100: { ...food.per100 },
      source: food.source,
      sourceRecord: food.sourceRecord,
    }]);
  }

  function updateGrams(index, grams) {
    onChange(ingredients.map((item, current) => current === index
      ? { ...item, grams }
      : item));
  }

  function removeIngredient(index) {
    onChange(ingredients.filter((_, current) => current !== index));
  }

  function addCustomFood(event) {
    event.preventDefault();
    const name = custom.name.trim();
    if (!name) return;
    const per100 = {
      calories: Number(custom.calories),
      protein: Number(custom.protein),
      carbs: Number(custom.carbs),
      fat: Number(custom.fat),
      fiber: Number(custom.fiber),
    };
    const candidate = {
      id: `custom-${Date.now()}`,
      foodId: 'custom',
      name,
      grams: 100,
      per100,
      source: 'User-entered from package label or personal recipe data',
      sourceRecord: '',
    };
    const validationError = validateMealIngredients([candidate]);
    if (validationError) {
      toast.error(validationError);
      return;
    }
    onChange([...ingredients, candidate]);
    setCustom(EMPTY_CUSTOM);
    setCustomOpen(false);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Label>Build this meal from ingredients</Label>
          <p className="mt-1 text-xs text-muted-foreground">Choose foods, then enter the edible quantity in grams. Values scale from each food's per-100 g reference.</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setCustomOpen((open) => !open)}>
          {customOpen ? 'Close custom food' : 'Add custom food'}
        </Button>
      </div>

      {customOpen && (
        <form onSubmit={addCustomFood} className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
          <div>
            <h3 className="font-semibold">Custom ingredient</h3>
            <p className="mt-1 text-xs text-muted-foreground">Enter label or recipe values per 100 g. This entry is saved with this meal, not added to the shared catalogue.</p>
          </div>
          <Field label="Food name">
            <Input required value={custom.name} onChange={(event) => setCustom((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Homemade paneer" />
          </Field>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ['calories', 'Calories (kcal)'],
              ['protein', 'Protein (g)'],
              ['carbs', 'Carbs (g)'],
              ['fat', 'Fat (g)'],
              ['fiber', 'Fibre (g)'],
            ].map(([key, label]) => (
              <Field key={key} label={label}>
                <Input required type="number" min="0" step="0.1" value={custom[key]} onChange={(event) => setCustom((current) => ({ ...current, [key]: event.target.value }))} />
              </Field>
            ))}
          </div>
          <Button type="submit" size="sm">Add custom ingredient</Button>
        </form>
      )}

      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row">
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search rice, atta, moong, dahi..." aria-label="Search foods" />
          <div className="flex flex-wrap gap-1">
            {categories.map((item) => (
              <Button key={item} type="button" size="sm" variant={category === item ? 'default' : 'outline'} onClick={() => setCategory(item)}>{item}</Button>
            ))}
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {filteredFoods.map((food) => (
            <div key={food.id} className="flex items-center gap-3 rounded-xl border border-border p-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{food.name}</p>
                <p className="text-xs text-muted-foreground">{food.portionHint}</p>
                <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                  {food.per100.calories} kcal · P {food.per100.protein} g · C {food.per100.carbs} g · F {food.per100.fat} g / 100 g
                </p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => addFood(food)}>Add</Button>
            </div>
          ))}
          {!filteredFoods.length && (
            <p className="col-span-full rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
              No catalogue match. Add a custom food using its per-100 g nutrition label.
            </p>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold">Meal ingredients</h3>
          <span className="text-xs text-muted-foreground">{ingredients.length} items</span>
        </div>
        {ingredients.length ? ingredients.map((item, index) => {
          const line = getIngredientLineNutrition(item);
          return (
            <div key={item.id ?? `${item.foodId}-${index}`} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-[minmax(0,1fr)_112px_auto] sm:items-center">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{item.name}</p>
                <p className="text-xs text-muted-foreground">{item.sourceRecord ? `${item.source} · ${item.sourceRecord}` : item.source}</p>
                <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                  {line.calories} kcal · P {line.protein} g · C {line.carbs} g · F {line.fat} g
                </p>
              </div>
              <Field label="Quantity (g)">
                <Input aria-label={`${item.name} quantity in grams`} type="number" min="1" max="5000" step="1" value={item.grams} onChange={(event) => updateGrams(index, event.target.value)} />
              </Field>
              <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={() => removeIngredient(index)}>Remove</Button>
            </div>
          );
        }) : (
          <div className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
            Add ingredients from the catalogue or create a custom ingredient.
          </div>
        )}
      </div>

      <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">Calculated meal total</h3>
          <span className="text-xs text-muted-foreground">Based on entered gram weights</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Metric label="Energy" value={totals.calories} unit="kcal" />
          <Metric label="Protein" value={totals.protein} unit="g" />
          <Metric label="Carbs" value={totals.carbs} unit="g" />
          <Metric label="Fat" value={totals.fat} unit="g" />
          <Metric label="Fibre" value={totals.fiber} unit="g" />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{FOOD_DATA_NOTE} Weights should reflect the food state shown (for example, cooked rice vs dry rice). Oil, sauces, salt and recipe changes must be entered separately. Values are estimates, not medical or dietary advice.</p>
    </div>
  );
}

function Field({ label, children }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;
}

function Metric({ label, value, unit }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-heading text-xl font-semibold tabular-nums">{value} <span className="text-xs font-medium text-muted-foreground">{unit}</span></p>
    </div>
  );
}
