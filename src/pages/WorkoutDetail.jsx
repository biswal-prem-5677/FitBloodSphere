import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import ApperIcon from '@/components/ApperIcon';
import ExerciseSetEditor from '@/components/ExerciseSetEditor';
import { parseWorkoutLog, serializeWorkoutLog, summarizeWorkoutLog, validateWorkoutLog } from '@/lib/trainingLog';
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
  const { data: workout, loading, error, run } = useFetch(
    () => sdk.table('workouts_c').select(FIELDS).get(id).then((result) => result.data),
    [id]
  );
  const { data: history } = useFetch(
    () => sdk.table('workouts_c').select(FIELDS).orderByDesc('date_c').limit(100).fetch().then((result) => {
      if (!result.success) throw new Error(result.message);
      return result.data;
    }),
    []
  );
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [draftExercises, setDraftExercises] = useState([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [restSeconds, setRestSeconds] = useState(90);
  const [restRunning, setRestRunning] = useState(false);
  const exercises = parseWorkoutLog(workout?.exerciseLog_c ?? '');
  const summary = summarizeWorkoutLog(exercises);
  const current = form ?? workout;
  const change = (key, value) => setForm((old) => ({ ...(old ?? workout), [key]: value }));

  const previousBest = new Map();
  (history ?? []).filter((record) => record.Id !== workout?.Id).forEach((record) => {
    parseWorkoutLog(record.exerciseLog_c ?? '').forEach((exercise) => {
      const topSet = exercise.sets.reduce((best, set) => Math.max(best, Number(set.weight) || 0), 0);
      previousBest.set(exercise.name.toLowerCase(), Math.max(previousBest.get(exercise.name.toLowerCase()) ?? 0, topSet));
    });
  });

  const recordComparisons = exercises.map((exercise) => {
    const topSet = exercise.sets.reduce((best, set) => Math.max(best, Number(set.weight) || 0), 0);
    const previous = previousBest.get(exercise.name.toLowerCase());
    return {
      name: exercise.name,
      topSet,
      previous,
      isBest: topSet > 0 && (previous == null || topSet > previous),
    };
  });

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

  function startEditing() {
    setForm({ ...workout });
    setDraftExercises(parseWorkoutLog(workout.exerciseLog_c ?? ''));
    setEditing(true);
  }

  async function save() {
    if (!form.Name?.trim() || !Number.isFinite(Number(form.duration_c)) || Number(form.duration_c) <= 0) {
      toast.error('Add a workout name and a valid duration.');
      return;
    }
    const validationError = validateWorkoutLog(draftExercises);
    if (validationError) {
      toast.error(validationError);
      return;
    }
    setSaving(true);
    try {
      const result = await sdk.table('workouts_c').update({
        Id: workout.Id,
        ...form,
        Name: form.Name.trim(),
        duration_c: Number(form.duration_c),
        exerciseLog_c: serializeWorkoutLog(draftExercises),
      });
      if (!result.data?.length) {
        toast.error(result.messages?.[0] ?? 'No changes were saved.');
        return;
      }
      toast.success('Workout updated.');
      setEditing(false);
      setForm(null);
      setDraftExercises([]);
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
      if (!result.data?.length) {
        toast.error(result.messages?.[0] ?? 'Workout could not be deleted.');
        return;
      }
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
    <div className="mx-auto max-w-3xl space-y-6">
      <Button asChild variant="ghost" size="sm"><Link to="/workouts"><ApperIcon name="ArrowLeft" size={16} /> Back to Workouts</Link></Button>
      <Card className="border-border/70 bg-card">
        <CardContent className="p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">Workout record</p>
              <h1 className="mt-2 font-heading text-3xl font-bold">{workout.Name}</h1>
              <p className="mt-2 text-sm text-muted-foreground">{workout.date_c} · {workout.focus_c}</p>
            </div>
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{workout.status_c}</span>
          </div>
          {editing ? (
            <div className="mt-7 space-y-5">
              <Field label="Workout name"><Input value={current.Name} onChange={(event) => change('Name', event.target.value)} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Date"><Input type="date" value={current.date_c} onChange={(event) => change('date_c', event.target.value)} /></Field>
                <Field label="Duration (minutes)"><Input type="number" min="1" value={current.duration_c} onChange={(event) => change('duration_c', event.target.value)} /></Field>
                <Field label="Focus">
                  <Select value={current.focus_c} onValueChange={(value) => change('focus_c', value)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{['Strength', 'Cardio', 'Mobility', 'Full body', 'Recovery'].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
                <Field label="Status">
                  <Select value={current.status_c} onValueChange={(value) => change('status_c', value)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{['Planned', 'Completed', 'Skipped'].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
              </div>
              <ExerciseSetEditor exercises={draftExercises} onChange={setDraftExercises} />
              <Field label="Session notes"><Textarea rows={4} value={current.notes_c ?? ''} onChange={(event) => change('notes_c', event.target.value)} /></Field>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => { setEditing(false); setForm(null); setDraftExercises([]); }}>Cancel</Button>
                <Button disabled={saving} onClick={save}>{saving ? 'Saving...' : 'Save changes'}</Button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="Duration" value={`${workout.duration_c} min`} />
                <Stat label="Exercises" value={summary.exerciseCount} />
                <Stat label="Sets logged" value={summary.setCount} />
                <Stat label="Total reps" value={summary.repCount} />
                <Stat label="Load volume" value={`${summary.volume.toLocaleString()} kg`} />
                <Stat label="Top weight" value={`${summary.topLoad} kg`} />
              </div>
              <section className="mt-7 rounded-2xl border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">Recovery between sets</p>
                    <h2 className="mt-1 font-heading text-lg font-semibold">Rest timer</h2>
                  </div>
                  <p className="font-heading text-3xl font-bold tabular-nums">{formatRest(restSeconds)}</p>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => { if (restRunning) setRestRunning(false); else { if (restSeconds <= 0) setRestSeconds(90); setRestRunning(true); } }}>{restRunning ? 'Pause' : restSeconds === 0 ? 'Start 90 sec' : 'Start'}</Button>
                  <Button size="sm" variant="outline" onClick={() => setRestSeconds((seconds) => seconds + 30)}>+30 sec</Button>
                  <Button size="sm" variant="outline" onClick={() => { setRestRunning(false); setRestSeconds(90); }}>Reset 90 sec</Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">A simple adjustable rest aid. Choose rest periods based on your training and recovery needs.</p>
              </section>
              <section className="mt-7 space-y-3">
                <div>
                  <h2 className="font-heading text-lg font-semibold">Exercise and set breakdown</h2>
                  <p className="mt-1 text-xs text-muted-foreground">Volume = reps × load for each set. RPE is a subjective effort rating from 1 to 10.</p>
                </div>
                {exercises.length ? exercises.map((exercise, exerciseIndex) => (
                  <div key={exercise.name + exerciseIndex} className="rounded-xl border border-border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold">{exercise.name}</h3>
                      {recordComparisons[exerciseIndex]?.isBest && (
                        <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">New top load</span>
                      )}
                    </div>
                    <div className="mt-3 grid grid-cols-4 gap-2 text-xs font-semibold text-muted-foreground">
                      <span>Set</span><span>Reps</span><span>Load</span><span>RPE</span>
                    </div>
                    {exercise.sets.map((set, setIndex) => (
                      <div key={set.id ?? setIndex} className="mt-2 grid grid-cols-4 gap-2 border-t border-border pt-2 text-sm tabular-nums">
                        <span>{setIndex + 1}</span><span>{set.reps}</span><span>{set.weight} kg</span><span>{set.rpe || '—'}</span>
                      </div>
                    ))}
                    <p className="mt-3 text-xs text-muted-foreground">
                      {recordComparisons[exerciseIndex]?.previous == null
                        ? 'First recorded load for this exercise.'
                        : `Previous best top load: ${recordComparisons[exerciseIndex].previous} kg`}
                    </p>
                  </div>
                )) : (
                  <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">No exercise-level sets in this session yet. Edit this workout to add them.</p>
                )}
              </section>
              <div className="mt-6 rounded-xl bg-muted/60 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Session notes</p>
                <p className="mt-2 whitespace-pre-wrap text-sm">{workout.notes_c || 'No notes added.'}</p>
              </div>
              <div className="mt-6 flex flex-wrap justify-between gap-3 border-t border-border pt-5">
                <AlertDialog>
                  <AlertDialogTrigger asChild><Button variant="outline" className="text-destructive hover:text-destructive" disabled={deleting}><ApperIcon name="Trash2" size={16} /> Delete workout</Button></AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>Delete this workout?</AlertDialogTitle><AlertDialogDescription>This removes “{workout.Name}” from your workout history.</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>Keep workout</AlertDialogCancel><AlertDialogAction onClick={remove}>Delete workout</AlertDialogAction></AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <Button onClick={startEditing}><ApperIcon name="Pencil" size={16} /> Edit workout</Button>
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
