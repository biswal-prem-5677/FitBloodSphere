import { useState } from 'react';
import { Link } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import ApperIcon from '@/components/ApperIcon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

export const route = { path: '/nutrition', layout: 'owner', access: 'authenticated' };
export const nav = { icon: 'Apple', label: 'Nutrition', section: 'Track', order: 40 };
const FIELDS = ['Name', 'logDate_c', 'mealType_c', 'calories_c', 'protein_c', 'carbs_c', 'fats_c'];

const INDIAN_MEAL_PRESETS = [
  { name: 'Idli (2) + sambar (1 bowl)', meal: 'Breakfast', calories: 280, protein: 10, carbs: 52, fats: 4 },
  { name: 'Masala dosa (1 medium)', meal: 'Breakfast', calories: 380, protein: 8, carbs: 54, fats: 14 },
  { name: 'Vegetable poha (1 bowl)', meal: 'Breakfast', calories: 250, protein: 6, carbs: 42, fats: 7 },
  { name: 'Dal + rice (1 cup each)', meal: 'Lunch', calories: 420, protein: 15, carbs: 70, fats: 8 },
  { name: 'Roti (2) + mixed veg (1 cup)', meal: 'Lunch', calories: 360, protein: 9, carbs: 58, fats: 10 },
  { name: 'Chana masala + rice (1 cup each)', meal: 'Lunch', calories: 480, protein: 17, carbs: 78, fats: 10 },
  { name: 'Paneer bhurji (1 serving) + roti (2)', meal: 'Dinner', calories: 500, protein: 25, carbs: 52, fats: 19 },
  { name: 'Vegetable khichdi (1.5 cups)', meal: 'Dinner', calories: 350, protein: 12, carbs: 58, fats: 8 },
  { name: 'Curd rice (1 bowl)', meal: 'Dinner', calories: 320, protein: 9, carbs: 54, fats: 7 },
  { name: 'Banana + almonds (1 serving)', meal: 'Snack', calories: 210, protein: 5, carbs: 24, fats: 12 },
];

export default function Nutrition() {
  const [form, setForm] = useState({
    Name: '',
    logDate_c: new Date().toISOString().slice(0, 10),
    mealType_c: 'Breakfast',
    calories_c: '',
    protein_c: '',
    carbs_c: '',
    fats_c: '',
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
    fats: acc.fats + Number(item.fats_c || 0),
  }), { calories: 0, protein: 0, carbs: 0, fats: 0 });

  function applyPreset(preset) {
    setForm((current) => ({
      ...current,
      Name: preset.name,
      mealType_c: preset.meal,
      calories_c: String(preset.calories),
      protein_c: String(preset.protein),
      carbs_c: String(preset.carbs),
      fats_c: String(preset.fats),
    }));
  }

  async function addMeal(event) {
    event.preventDefault();
    const numericFields = ['calories_c', 'protein_c', 'carbs_c', 'fats_c'];
    const hasInvalidValue = numericFields.some((key) => form[key] !== '' && (!Number.isFinite(Number(form[key])) || Number(form[key]) < 0));
    if (!form.Name.trim()) return toast.error('Enter a meal description.');
    if (hasInvalidValue) return toast.error('Nutrition values must be valid non-negative numbers.');
    setSaving(true);
    try {
      const result = await sdk.table('nutrition_logs_c').create({
        ...form,
        Name: form.Name.trim(),
        calories_c: Number(form.calories_c || 0),
        protein_c: Number(form.protein_c || 0),
        carbs_c: Number(form.carbs_c || 0),
        fats_c: Number(form.fats_c || 0),
      });
      if (!result.data?.length) {
        toast.error(result.messages?.[0] ?? 'Meal could not be saved.');
        return;
      }
      toast.success('Meal added.');
      setForm((old) => ({ ...old, Name: '', calories_c: '', protein_c: '', carbs_c: '', fats_c: '' }));
      run();
    } catch (err) {
      toast.error(err.message || 'Meal could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Fuel & recovery</p>
        <h1 className="mt-1 font-heading text-3xl font-bold">Nutrition journal</h1>
        <p className="mt-2 text-sm text-muted-foreground">Record meals and review your estimated daily intake.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Calories', totals.calories, 'kcal'],
          ['Protein', totals.protein, 'g'],
          ['Carbs', totals.carbs, 'g'],
          ['Fats', totals.fats, 'g'],
        ].map(([label, value, unit]) => (
          <div key={label} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{label} today</p>
            <p className="mt-2 font-heading text-2xl font-bold">{value} <span className="text-sm font-medium text-muted-foreground">{unit}</span></p>
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <form onSubmit={addMeal} className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <div>
            <h2 className="font-heading text-xl font-semibold">Add a meal</h2>
            <p className="mt-1 text-xs text-muted-foreground">Quick-fill a typical serving, then adjust the values to match your portion and recipe.</p>
          </div>
          <div className="space-y-2">
            <Label>Indian meal quick-add</Label>
            <div className="flex flex-wrap gap-2">
              {INDIAN_MEAL_PRESETS.map((preset) => (
                <Button key={preset.name} type="button" size="sm" variant="outline" onClick={() => applyPreset(preset)}>{preset.name}</Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">These are rough illustrative estimates, not verified food-database values. Oil, recipe, ingredients and serving size change the actual numbers.</p>
          </div>
          <Field label="Meal description"><Input required value={form.Name} onChange={(event) => setForm({ ...form, Name: event.target.value })} placeholder="e.g. Dal, rice and vegetables" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date"><Input type="date" value={form.logDate_c} onChange={(event) => setForm({ ...form, logDate_c: event.target.value })} /></Field>
            <Field label="Meal">
              <Select value={form.mealType_c} onValueChange={(value) => setForm({ ...form, mealType_c: value })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{['Breakfast', 'Lunch', 'Dinner', 'Snack'].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              ['calories_c', 'Calories', 'e.g. 450'],
              ['protein_c', 'Protein (g)', 'e.g. 25'],
              ['carbs_c', 'Carbs (g)', 'e.g. 60'],
              ['fats_c', 'Fats (g)', 'e.g. 12'],
            ].map(([key, label, placeholder]) => (
              <Field key={key} label={label}><Input min="0" step="0.1" type="number" placeholder={placeholder} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></Field>
            ))}
          </div>
          <Button type="submit" disabled={saving} className="w-full">{saving ? 'Saving...' : 'Add meal'}</Button>
        </form>
        <div className="rounded-2xl border border-border bg-card p-5">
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
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Nutrition needs vary by person, activity and health context. These manual logs are not medical or dietary prescriptions.</p>
    </div>
  );
}

function Field({ label, children }) {
  return <div className="space-y-2"><Label>{label}</Label>{children}</div>;
}
