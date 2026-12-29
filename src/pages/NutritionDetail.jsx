import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import ApperIcon from '@/components/ApperIcon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { toast } from 'sonner';

export const route = { path: '/nutrition/:id', layout: 'owner', access: 'authenticated' };
const FIELDS = ['Name', 'logDate_c', 'mealType_c', 'calories_c', 'protein_c', 'carbs_c', 'fats_c'];

export default function NutritionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: meal, loading, error, run } = useFetch(() => sdk.table('nutrition_logs_c').select(FIELDS).get(id).then((r) => r.data), [id]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const current = form ?? meal;
  const change = (key, value) => setForm((old) => ({ ...(old ?? meal), [key]: value }));

  async function save() {
    setSaving(true);
    try {
      const result = await sdk.table('nutrition_logs_c').update({
        Id: meal.Id,
        ...form,
        calories_c: Number(form.calories_c || 0),
        protein_c: Number(form.protein_c || 0),
        carbs_c: Number(form.carbs_c || 0),
        fats_c: Number(form.fats_c || 0),
      });
      if (!result.data?.length) return toast.error(result.messages?.[0] ?? 'Meal could not be updated.');
      toast.success('Meal updated.');
      setEditing(false);
      setForm(null);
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
    <div className="mx-auto max-w-2xl space-y-6">
      <Button asChild variant="ghost" size="sm"><Link to="/nutrition"><ApperIcon name="ArrowLeft" size={16} /> Back to Nutrition</Link></Button>
      <div className="rounded-2xl border border-border bg-card p-6 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Nutrition record</p>
        <h1 className="mt-2 font-heading text-3xl font-bold">{meal.Name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{meal.logDate_c} · {meal.mealType_c}</p>
        {editing ? (
          <div className="mt-6 space-y-4">
            <Field label="Meal description"><Input value={current.Name} onChange={(e) => change('Name', e.target.value)} placeholder="Describe the meal" /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Date"><Input type="date" value={current.logDate_c} onChange={(e) => change('logDate_c', e.target.value)} /></Field>
              <Field label="Meal type"><Select value={current.mealType_c} onValueChange={(v) => change('mealType_c', v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['Breakfast', 'Lunch', 'Dinner', 'Snack'].map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent></Select></Field>
              {['calories_c', 'protein_c', 'carbs_c', 'fats_c'].map((key) => <Field key={key} label={key.replace('_c', '').replace('calories', 'Calories').replace('protein', 'Protein (g)').replace('carbs', 'Carbs (g)').replace('fats', 'Fats (g)')}><Input type="number" min="0" placeholder="Enter amount" value={current[key]} onChange={(e) => change(key, e.target.value)} /></Field>)}
            </div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => { setEditing(false); setForm(null); }}>Cancel</Button><Button disabled={saving} onClick={save}>{saving ? 'Saving...' : 'Save changes'}</Button></div>
          </div>
        ) : (
          <>
            <div className="mt-7 grid grid-cols-2 gap-3">
              {[['Calories', meal.calories_c, 'kcal'], ['Protein', meal.protein_c, 'g'], ['Carbs', meal.carbs_c, 'g'], ['Fats', meal.fats_c, 'g']].map(([label, value, unit]) => <div key={label} className="rounded-xl border border-border p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-heading text-2xl font-semibold">{value} <span className="text-xs text-muted-foreground">{unit}</span></p></div>)}
            </div>
            <div className="mt-7 flex justify-between border-t border-border pt-5">
              <AlertDialog>
                <AlertDialogTrigger asChild><Button variant="outline" className="text-destructive hover:text-destructive" disabled={deleting}><ApperIcon name="Trash2" size={16} /> Delete meal</Button></AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader><AlertDialogTitle>Delete this meal?</AlertDialogTitle><AlertDialogDescription>This removes “{meal.Name}” from your nutrition journal.</AlertDialogDescription></AlertDialogHeader>
                  <AlertDialogFooter><AlertDialogCancel>Keep meal</AlertDialogCancel><AlertDialogAction onClick={remove}>Delete meal</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <Button onClick={() => { setForm(meal); setEditing(true); }}><ApperIcon name="Pencil" size={16} /> Edit meal</Button>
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
