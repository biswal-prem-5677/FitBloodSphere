import { useState } from 'react';
import { Link } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { calculateMealNutrition, serializeMealIngredients, validateMealIngredients } from '@/lib/nutritionMath';
import MealBuilder from '@/components/MealBuilder';
import ApperIcon from '@/components/ApperIcon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

export const route = { path: '/nutrition', layout: 'owner', access: 'authenticated' };
export const nav = { icon: 'Apple', label: 'Nutrition', section: 'Track', order: 40 };
const FIELDS = ['Name', 'logDate_c', 'mealType_c', 'calories_c', 'protein_c', 'carbs_c', 'fats_c', 'fiber_c', 'ingredients_c'];

const INDIAN_MEAL_PRESETS = [
  { name: 'Idli (2) + sambar (1 bowl)', meal: 'Breakfast', calories: 280, protein: 10, carbs: 52, fats: 4, fiber: 5 },
  { name: 'Masala dosa (1 medium)', meal: 'Breakfast', calories: 380, protein: 8, carbs: 54, fats: 14, fiber: 3 },
  { name: 'Vegetable poha (1 bowl)', meal: 'Breakfast', calories: 250, protein: 6, carbs: 42, fats: 7, fiber: 4 },
  { name: 'Dal + rice (1 cup each)', meal: 'Lunch', calories: 420, protein: 15, carbs: 70, fats: 8, fiber: 8 },
  { name: 'Roti (2) + mixed veg (1 cup)', meal: 'Lunch', calories: 360, protein: 9, carbs: 58, fats: 10, fiber: 7 },
  { name: 'Chana masala + rice (1 cup each)', meal: 'Lunch', calories: 480, protein: 17, carbs: 78, fats: 10, fiber: 10 },
  { name: 'Paneer bhurji (1 serving) + roti (2)', meal: 'Dinner', calories: 500, protein: 25, carbs: 52, fats: 19, fiber: 5 },
  { name: 'Vegetable khichdi (1.5 cups)', meal: 'Dinner', calories: 350, protein: 12, carbs: 58, fats: 8, fiber: 6 },
  { name: 'Curd rice (1 bowl)', meal: 'Dinner', calories: 320, protein: 9, carbs: 54, fats: 7, fiber: 1 },
  { name: 'Banana + almonds (1 serving)', meal: 'Snack', calories: 210, protein: 5, carbs: 24, fats: 12, fiber: 4 },
];

export default function Nutrition() {
  const [mode, setMode] = useState('ingredients');
  const [ingredients, setIngredients] = useState([]);
  const [form, setForm] = useState({
    Name: '',
    logDate_c: new Date().toISOString().slice(0, 10),
    mealType_c: 'Breakfast',
    calories_c: '',
    protein_c: '',
    carbs_c: '',
    fats_c: '',
    fiber_c: '',
  });
  const [saving, setSaving] = useState(false);
  const { data, loading, error, run } = useFetch(() => sdk.table('nutrition_logs_c').select(FIELDS).orderByDesc('logDate_c').limit(50).fetch().then((result) => {
    if (!result.success) throw new Error(result.message);
    return result.data;
  }), []);
  const rows = data ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const todayRows = rows.filter((item) => item.logDate_c === today);
  const totals = todayRows.reduce((acc, item) => ({
    calories: acc.calories + Number(item.calories_c || 0),
    protein: acc.protein + Number(item.protein_c || 0),
    carbs: acc.carbs + Number(item.carbs_c || 0),
    fat: acc.fat + Number(item.fats_c || 0),
    fiber: acc.fiber + (item.fiber_c == null ? 0 : Number(item.fiber_c)),
    fiberCount: acc.fiberCount + (item.fiber_c == null ? 0 : 1),
  }), { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, fiberCount: 0 });
  const ingredientTotals = calculateMealNutrition(ingredients);

  function applyPreset(preset) {
    setForm((current) => ({
      ...current,
      Name: preset.name,
      mealType_c: preset.meal,
      calories_c: String(preset.calories),
      protein_c: String(preset.protein),
      carbs_c: String(preset.carbs),
      fats_c: String(preset.fats),
      fiber_c: String(preset.fiber),
    }));
  }

  async function addMeal(event) {
    event.preventDefault();
    const usingIngredients = mode === 'ingredients';
    const validationError = usingIngredients ? validateMealIngredients(ingredients) : null;
    if (validationError) return toast.error(validationError);
    const requiredFields = ['calories_c', 'protein_c', 'carbs_c', 'fats_c'];
    const manualInvalid = !usingIngredients && (
      requiredFields.some((key) => form[key] === '' || !Number.isFinite(Number(form[key])) || Number(form[key]) < 0)
      || (form.fiber_c !== '' && (!Number.isFinite(Number(form.fiber_c)) || Number(form.fiber_c) < 0))
    );
    if (manualInvalid) return toast.error('Enter valid non-negative nutrition values.');

    const calculated = usingIngredients ? ingredientTotals : {
      calories: Number(form.calories_c),
      protein: Number(form.protein_c),
      carbs: Number(form.carbs_c),
      fat: Number(form.fats_c),
      fiber: form.fiber_c === '' ? null : Number(form.fiber_c),
    };
    const autoName = ingredients.map((item) => item.name).join(' + ');
    const mealName = form.Name.trim() || (usingIngredients ? autoName : '');
    if (!mealName) return toast.error('Enter a meal description.');

    setSaving(true);
    try {
      const result = await sdk.table('nutrition_logs_c').create({
        Name: mealName,
        logDate_c: form.logDate_c,
        mealType_c: form.mealType_c,
        calories_c: calculated.calories,
        protein_c: calculated.protein,
        carbs_c: calculated.carbs,
        fats_c: calculated.fat,
        fiber_c: calculated.fiber,
        ingredients_c: usingIngredients ? serializeMealIngredients(ingredients) : '',
      });
      if (!result.data?.length) {
        toast.error(result.messages?.[0] ?? 'Meal could not be saved.');
        return;
      }
      toast.success(usingIngredients ? 'Meal saved with calculated ingredient totals.' : 'Manual nutrition entry saved.');
      setForm((old) => ({ ...old, Name: '', calories_c: '', protein_c: '', carbs_c: '', fats_c: '', fiber_c: '' }));
      setIngredients([]);
      run();
    } catch (err) {
      toast.error(err.message || 'Meal could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Fuel & recovery</p>
        <h1 className="mt-1 font-heading text-3xl font-bold">Nutrition journal</h1>
        <p className="mt-2 text-sm text-muted-foreground">Compose meals from weighed ingredients or record a nutrition label manually.</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ['Calories', totals.calories, 'kcal'],
          ['Protein', totals.protein, 'g'],
          ['Carbs', totals.carbs, 'g'],
          ['Fat', totals.fat, 'g'],
          ['Fibre', totals.fiberCount ? Math.round(totals.fiber * 10) / 10 : '—', 'g'],
        ].map(([label, value, unit]) => (
          <div key={label} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{label} today</p>
            <p className="mt-2 font-heading text-2xl font-bold tabular-nums">{value} <span className="text-sm font-medium text-muted-foreground">{unit}</span></p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <form onSubmit={addMeal} className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <div>
            <h2 className="font-heading text-xl font-semibold">Add a meal</h2>
            <p className="mt-1 text-xs text-muted-foreground">Ingredient mode calculates the meal from grams and reference values. Manual mode is useful for packaged foods with a nutrition label.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant={mode === 'ingredients' ? 'default' : 'outline'} onClick={() => setMode('ingredients')}>Build from ingredients</Button>
            <Button type="button" size="sm" variant={mode === 'manual' ? 'default' : 'outline'} onClick={() => setMode('manual')}>Manual entry</Button>
          </div>
          <Field label="Meal description (optional when using ingredients)">
            <Input value={form.Name} onChange={(event) => setForm({ ...form, Name: event.target.value })} placeholder="e.g. Homemade dal rice bowl" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date"><Input required type="date" value={form.logDate_c} onChange={(event) => setForm({ ...form, logDate_c: event.target.value })} /></Field>
            <Field label="Meal type">
              <Select value={form.mealType_c} onValueChange={(value) => setForm({ ...form, mealType_c: value })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{['Breakfast', 'Lunch', 'Dinner', 'Snack'].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </div>

          {mode === 'ingredients' ? (
            <MealBuilder ingredients={ingredients} onChange={setIngredients} />
          ) : (
            <div className="space-y-4">
              <div>
                <Label>Indian meal quick-add — illustrative estimates</Label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {INDIAN_MEAL_PRESETS.map((preset) => (
                    <Button key={preset.name} type="button" size="sm" variant="outline" onClick={() => applyPreset(preset)}>{preset.name}</Button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  ['calories_c', 'Calories (kcal)', true],
                  ['protein_c', 'Protein (g)', true],
                  ['carbs_c', 'Carbs (g)', true],
                  ['fats_c', 'Fat (g)', true],
                  ['fiber_c', 'Fibre (g)', false],
                ].map(([key, label, required]) => (
                  <Field key={key} label={label}><Input required={required} min="0" step="0.1" type="number" value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></Field>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Preset values vary by portion, oil and recipe. Adjust them to match what you actually ate.</p>
            </div>
          )}
          <Button type="submit" disabled={saving} className="w-full">{saving ? 'Saving...' : 'Add meal to journal'}</Button>
        </form>

        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-heading text-xl font-semibold">Recent meals</h2>
            <span className="text-xs text-muted-foreground">{rows.length} entries</span>
          </div>
          {loading ? (
            <div className="space-y-3"><div className="h-14 animate-pulse rounded bg-muted" /><div className="h-14 animate-pulse rounded bg-muted" /></div>
          ) : error ? (
            <p className="text-sm text-destructive">{error.message}<Button variant="ghost" size="sm" onClick={run}>Retry</Button></p>
          ) : rows.length ? (
            <div className="divide-y divide-border">
              {rows.map((item) => (
                <Link key={item.Id} to={`/nutrition/${item.Id}`} className="flex items-center gap-3 py-3 hover:text-primary">
                  <span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary"><ApperIcon name="Utensils" size={17} /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{item.Name}</span><span className="text-xs text-muted-foreground">{item.logDate_c} · {item.mealType_c}</span></span>
                  <span className="text-sm font-medium tabular-nums">{item.calories_c} kcal</span>
                  <ApperIcon name="ChevronRight" size={16} className="text-muted-foreground" />
                </Link>
              ))}
            </div>
          ) : <p className="py-8 text-center text-sm text-muted-foreground">No meals logged yet.</p>}
        </section>
      </div>
      <p className="text-xs text-muted-foreground">Nutrition values are reference estimates. Individual requirements vary; this journal is not a medical or dietary prescription.</p>
    </div>
  );
}

function Field({ label, children }) {
  return <div className="space-y-2"><Label>{label}</Label>{children}</div>;
}
