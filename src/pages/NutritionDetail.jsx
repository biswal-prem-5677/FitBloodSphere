import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { calculateMealNutrition, parseMealIngredients, serializeMealIngredients, validateMealIngredients } from '@/lib/nutritionMath';
import MealBuilder from '@/components/MealBuilder';
import ApperIcon from '@/components/ApperIcon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { toast } from 'sonner';

export const route = { path: '/nutrition/:id', layout: 'owner', access: 'authenticated' };
const FIELDS = ['Name', 'logDate_c', 'mealType_c', 'calories_c', 'protein_c', 'carbs_c', 'fats_c', 'fiber_c', 'ingredients_c'];

export default function NutritionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: meal, loading, error, run } = useFetch(
    () => sdk.table('nutrition_logs_c').select(FIELDS).get(id).then((result) => result.data),
    [id]
  );
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [draftIngredients, setDraftIngredients] = useState([]);
  const [ingredientMode, setIngredientMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const current = form ?? meal;
  const change = (key, value) => setForm((old) => ({ ...(old ?? meal), [key]: value }));
  const mealIngredients = parseMealIngredients(meal?.ingredients_c ?? '');

  function startEditing() {
    const existingIngredients = parseMealIngredients(meal.ingredients_c ?? '');
    setForm({
      ...meal,
      fiber_c: meal.fiber_c == null ? '' : String(meal.fiber_c),
    });
    setDraftIngredients(existingIngredients);
    setIngredientMode(existingIngredients.length > 0);
    setEditing(true);
  }

  async function save() {
    if (!form.Name?.trim()) return toast.error('Enter a meal description.');
    let totals;
    let ingredientsValue = '';
    if (ingredientMode) {
      const validationError = validateMealIngredients(draftIngredients);
      if (validationError) return toast.error(validationError);
      totals = calculateMealNutrition(draftIngredients);
      ingredientsValue = serializeMealIngredients(draftIngredients);
    } else {
      const keys = ['calories_c', 'protein_c', 'carbs_c', 'fats_c'];
      const invalidRequired = keys.some((key) => form[key] === '' || !Number.isFinite(Number(form[key])) || Number(form[key]) < 0);
      const invalidFiber = form.fiber_c !== '' && form.fiber_c != null && (!Number.isFinite(Number(form.fiber_c)) || Number(form.fiber_c) < 0);
      if (invalidRequired || invalidFiber) {
        return toast.error('Enter valid non-negative nutrition values.');
      }
      totals = {
        calories: Number(form.calories_c),
        protein: Number(form.protein_c),
        carbs: Number(form.carbs_c),
        fat: Number(form.fats_c),
        fiber: form.fiber_c === '' || form.fiber_c == null ? null : Number(form.fiber_c),
      };
    }
    setSaving(true);
    try {
      const result = await sdk.table('nutrition_logs_c').update({
        Id: meal.Id,
        ...form,
        Name: form.Name.trim(),
        calories_c: totals.calories,
        protein_c: totals.protein,
        carbs_c: totals.carbs,
        fats_c: totals.fat,
        fiber_c: totals.fiber,
        ingredients_c: ingredientsValue,
      });
      if (!result.data?.length) return toast.error(result.messages?.[0] ?? 'Meal could not be updated.');
      toast.success('Meal updated.');
      setEditing(false);
      setForm(null);
      setDraftIngredients([]);
      run();
    } catch (err) {
      toast.error(err.message || 'Meal could not be updated.');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      const result = await sdk.table('nutrition_logs_c').remove(meal.Id);
      if (!result.data?.length) return toast.error(result.messages?.[0] ?? 'Meal could not be deleted.');
      toast.success('Meal deleted.');
      navigate('/nutrition');
    } catch (err) {
      toast.error(err.message || 'Meal could not be deleted.');
    } finally {
      setDeleting(false);
    }
  }

  if (loading) return <div className="h-64 animate-pulse rounded-2xl bg-muted" />;
  if (error || !meal) return <div className="space-y-4"><Button asChild variant="ghost"><Link to="/nutrition">Back to Nutrition</Link></Button><p className="text-sm text-muted-foreground">{error?.message ?? 'Meal not found.'}</p></div>;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Button asChild variant="ghost" size="sm"><Link to="/nutrition"><ApperIcon name="ArrowLeft" size={16} /> Back to Nutrition</Link></Button>
      <div className="rounded-2xl border border-border bg-card p-6 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Nutrition record</p>
        <h1 className="mt-2 font-heading text-3xl font-bold">{meal.Name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{meal.logDate_c} · {meal.mealType_c}</p>
        {editing ? (
          <div className="mt-6 space-y-5">
            <Field label="Meal description"><Input required value={current.Name} onChange={(event) => change('Name', event.target.value)} placeholder="e.g. Homemade rice and dal" /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Date"><Input type="date" value={current.logDate_c} onChange={(event) => change('logDate_c', event.target.value)} /></Field>
              <Field label="Meal type">
                <Select value={current.mealType_c} onValueChange={(value) => change('mealType_c', value)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{['Breakfast', 'Lunch', 'Dinner', 'Snack'].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant={ingredientMode ? 'default' : 'outline'} onClick={() => setIngredientMode(true)}>Edit ingredients</Button>
              <Button type="button" size="sm" variant={!ingredientMode ? 'default' : 'outline'} onClick={() => setIngredientMode(false)}>Manual values</Button>
            </div>
            {ingredientMode ? (
              <MealBuilder ingredients={draftIngredients} onChange={setDraftIngredients} />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  ['calories_c', 'Calories (kcal)'],
                  ['protein_c', 'Protein (g)'],
                  ['carbs_c', 'Carbs (g)'],
                  ['fats_c', 'Fat (g)'],
                  ['fiber_c', 'Fibre (g)'],
                ].map(([key, label]) => (
                  <Field key={key} label={label}><Input type="number" min="0" step="0.1" value={current[key] ?? ''} onChange={(event) => change(key, event.target.value)} /></Field>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => { setEditing(false); setForm(null); setDraftIngredients([]); }}>Cancel</Button>
              <Button disabled={saving} onClick={save}>{saving ? 'Saving...' : 'Save changes'}</Button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                ['Calories', meal.calories_c, 'kcal'],
                ['Protein', meal.protein_c, 'g'],
                ['Carbs', meal.carbs_c, 'g'],
                ['Fat', meal.fats_c, 'g'],
                ['Fibre', meal.fiber_c ?? '—', 'g'],
              ].map(([label, value, unit]) => (
                <div key={label} className="rounded-xl border border-border p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="mt-1 font-heading text-2xl font-semibold">{value} <span className="text-xs text-muted-foreground">{unit}</span></p>
                </div>
              ))}
            </div>
            {mealIngredients.length > 0 && (
              <section className="mt-7 space-y-3">
                <h2 className="font-heading text-lg font-semibold">Ingredient breakdown</h2>
                {mealIngredients.map((item) => {
                  const line = calculateMealNutrition([item]);
                  return (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
                      <div>
                        <p className="text-sm font-semibold">{item.name} · {item.grams} g</p>
                        <p className="text-xs text-muted-foreground">{item.source}{item.sourceRecord ? ` · ${item.sourceRecord}` : ''}</p>
                      </div>
                      <p className="text-sm tabular-nums">{line.calories} kcal · P {line.protein} g · C {line.carbs} g · F {line.fat} g</p>
                    </div>
                  );
                })}
                <div className="rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
                  Calculated from per-100 g values and the quantities entered. Actual ingredients, food preparation and local varieties can differ.
                </div>
              </section>
            )}
            <div className="mt-7 flex justify-between border-t border-border pt-5">
              <AlertDialog>
                <AlertDialogTrigger asChild><Button variant="outline" className="text-destructive hover:text-destructive" disabled={deleting}><ApperIcon name="Trash2" size={16} /> Delete meal</Button></AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader><AlertDialogTitle>Delete this meal?</AlertDialogTitle><AlertDialogDescription>This removes “{meal.Name}” from your nutrition journal.</AlertDialogDescription></AlertDialogHeader>
                  <AlertDialogFooter><AlertDialogCancel>Keep meal</AlertDialogCancel><AlertDialogAction onClick={remove}>Delete meal</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <Button onClick={startEditing}><ApperIcon name="Pencil" size={16} /> Edit meal</Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return <div className="space-y-2"><Label>{label}</Label>{children}</div>;
}
