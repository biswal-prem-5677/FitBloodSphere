import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import ApperIcon from '@/components/ApperIcon';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { toast } from 'sonner';

export const route = { path: '/workouts/:id', layout: 'owner', access: 'authenticated' };
const FIELDS = ['Name', 'date_c', 'duration_c', 'focus_c', 'status_c', 'exerciseLog_c', 'notes_c'];

export default function WorkoutDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: workout, loading, error, run } = useFetch(() => sdk.table('workouts_c').select(FIELDS).get(id).then((r) => r.data), [id]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [restSeconds, setRestSeconds] = useState(90);
  const [restRunning, setRestRunning] = useState(false);
  const current = form ?? workout;
  const exerciseRows = (workout?.exerciseLog_c ?? '').split(/\r?\n/).map((line) => {
    const [name, setsText, repsText, weightText] = line.split('|').map((part) => part.trim());
    const sets = Number(setsText);
    const reps = Number(repsText);
    const weight = Number(weightText);
    if (!name || ![sets, reps, weight].every(Number.isFinite) || sets < 0 || reps < 0 || weight < 0) return null;
    return { name, sets, reps, weight, volume: sets * reps * weight };
  }).filter(Boolean);
  const totalVolume = exerciseRows.reduce((sum, item) => sum + item.volume, 0);
  const totalSets = exerciseRows.reduce((sum, item) => sum + item.sets, 0);
  const change = (key, value) => setForm((old) => ({ ...(old ?? workout), [key]: value }));

  useEffect(() => {
    if (!restRunning) return undefined;
    if (restSeconds <= 0) {
      setRestRunning(false);
      toast.info('Rest period complete.');
      return undefined;
    }
    const timer = window.setTimeout(() => setRestSeconds((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [restRunning, restSeconds]);

  function formatRest(seconds) {
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }

  async function save() {
    setSaving(true);
    try {
      const result = await sdk.table('workouts_c').update({ Id: workout.Id, ...form, duration_c: Number(form.duration_c) });
      if (!result.data?.length) return toast.error(result.messages?.[0] ?? 'No changes were saved.');
      toast.success('Workout updated.');
      setEditing(false);
      setForm(null);
      run();
    } catch (err) {
      toast.error(err.message || 'Update failed.');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      const result = await sdk.table('workouts_c').remove(workout.Id);
      if (!result.data?.length) return toast.error(result.messages?.[0] ?? 'Workout could not be deleted.');
      toast.success('Workout deleted.');
      navigate('/workouts');
    } catch (err) {
      toast.error(err.message || 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  }

  if (loading) return <div className="mx-auto max-w-2xl space-y-4"><div className="h-8 w-36 animate-pulse rounded bg-muted" /><div className="h-64 animate-pulse rounded-2xl bg-muted" /></div>;
  if (error || !workout) return <div className="space-y-4"><Button asChild variant="ghost"><Link to="/workouts">Back to Workouts</Link></Button><p className="text-sm text-muted-foreground">{error?.message ?? 'Workout not found.'}</p></div>;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Button asChild variant="ghost" size="sm"><Link to="/workouts"><ApperIcon name="ArrowLeft" size={16} /> Back to Workouts</Link></Button>
      <Card className="border-border/70 bg-card">
        <CardContent className="p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><p className="text-xs font-semibold uppercase tracking-widest text-primary">Workout record</p><h1 className="mt-2 font-heading text-3xl font-bold">{workout.Name}</h1><p className="mt-2 text-sm text-muted-foreground">{workout.date_c} · {workout.focus_c}</p></div>
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{workout.status_c}</span>
          </div>
          {editing ? (
            <div className="mt-7 space-y-4">
              <Field label="Workout name"><Input value={current.Name} onChange={(e) => change('Name', e.target.value)} placeholder="e.g. Full body strength" /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Date"><Input type="date" value={current.date_c} onChange={(e) => change('date_c', e.target.value)} /></Field>
                <Field label="Duration (minutes)"><Input type="number" min="1" placeholder="e.g. 45" value={current.duration_c} onChange={(e) => change('duration_c', e.target.value)} /></Field>
                <Field label="Focus"><Select value={current.focus_c} onValueChange={(v) => change('focus_c', v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['Strength', 'Cardio', 'Mobility', 'Full body', 'Recovery'].map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent></Select></Field>
                <Field label="Status"><Select value={current.status_c} onValueChange={(v) => change('status_c', v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['Planned', 'Completed', 'Skipped'].map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent></Select></Field>
              </div>
              <Field label="Exercise log — exercise | sets | reps | kg"><Textarea rows={7} value={current.exerciseLog_c ?? ''} onChange={(e) => change('exerciseLog_c', e.target.value)} /></Field>
              <Field label="Session notes"><Textarea rows={4} value={current.notes_c ?? ''} onChange={(e) => change('notes_c', e.target.value)} /></Field>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => { setEditing(false); setForm(null); }}>Cancel</Button><Button disabled={saving} onClick={save}>{saving ? 'Saving...' : 'Save changes'}</Button></div>
            </div>
          ) : (
            <>
              <div className="mt-8 grid grid-cols-2 gap-3"><Stat label="Duration" value={`${workout.duration_c} min`} /><Stat label="Training focus" value={workout.focus_c} /><Stat label="Logged sets" value={totalSets} /><Stat label="Estimated volume" value={`${totalVolume.toLocaleString()} kg`} /></div>
              <section className="mt-7 rounded-2xl border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Recovery between sets</p><h2 className="mt-1 font-heading text-lg font-semibold">Rest timer</h2></div>
                  <p className="font-heading text-3xl font-bold tabular-nums">{formatRest(restSeconds)}</p>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => { if (restRunning) { setRestRunning(false); } else { if (restSeconds <= 0) setRestSeconds(90); setRestRunning(true); } }}>{restRunning ? 'Pause' : restSeconds === 0 ? 'Start 90 sec' : 'Start'}</Button>
                  <Button size="sm" variant="outline" onClick={() => setRestSeconds((seconds) => seconds + 30)}>+30 sec</Button>
                  <Button size="sm" variant="outline" onClick={() => { setRestRunning(false); setRestSeconds(90); }}>Reset 90 sec</Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">A simple adjustable rest aid. Choose rest periods based on your training and recovery needs.</p>
              </section>
              <section className="mt-7">
                <h2 className="font-heading text-lg font-semibold">Exercise breakdown</h2>
                {exerciseRows.length ? <div className="mt-3 overflow-hidden rounded-xl border border-border">
                  <div className="grid grid-cols-[1.5fr_repeat(3,0.7fr)] gap-2 bg-muted px-3 py-2 text-xs font-semibold text-muted-foreground"><span>Exercise</span><span>Sets</span><span>Reps</span><span>Load</span></div>
                  {exerciseRows.map((item) => <div key={item.name} className="grid grid-cols-[1.5fr_repeat(3,0.7fr)] gap-2 border-t border-border px-3 py-3 text-sm"><span className="font-medium">{item.name}</span><span>{item.sets}</span><span>{item.reps}</span><span>{item.weight} kg</span></div>)}
                </div> : <p className="mt-2 text-sm text-muted-foreground">No exercise-level sets have been logged for this session.</p>}
                <p className="mt-2 text-xs text-muted-foreground">Volume is estimated as sets × reps × load. Bodyweight and cardio entries at 0 kg are not meaningful load comparisons.</p>
              </section>
              <div className="mt-6 rounded-xl bg-muted/60 p-4"><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Session notes</p><p className="mt-2 whitespace-pre-wrap text-sm">{workout.notes_c || 'No notes added.'}</p></div>
              <div className="mt-6 flex flex-wrap justify-between gap-3 border-t border-border pt-5">
                <AlertDialog>
                  <AlertDialogTrigger asChild><Button variant="outline" className="text-destructive hover:text-destructive" disabled={deleting}><ApperIcon name="Trash2" size={16} /> Delete workout</Button></AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>Delete this workout?</AlertDialogTitle><AlertDialogDescription>This removes “{workout.Name}” from your workout history.</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>Keep workout</AlertDialogCancel><AlertDialogAction onClick={remove}>Delete workout</AlertDialogAction></AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <Button onClick={() => { setForm(workout); setEditing(true); }}><ApperIcon name="Pencil" size={16} /> Edit workout</Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Field({ label, children }) {
  return <div className="space-y-2"><Label>{label}</Label>{children}</div>;
}

function Stat({ label, value }) {
  return <div className="rounded-xl border border-border p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-heading text-xl font-semibold">{value}</p></div>;
}
