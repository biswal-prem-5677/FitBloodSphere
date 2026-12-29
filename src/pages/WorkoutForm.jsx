import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import ApperIcon from '@/components/ApperIcon';
import ExerciseSetEditor from '@/components/ExerciseSetEditor';
import { serializeWorkoutLog, validateWorkoutLog } from '@/lib/trainingLog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

export const route = { path: '/workouts/new', layout: 'owner', access: 'authenticated' };

const makeSets = (reps, weight, count = 3) => Array.from({ length: count }, () => ({ reps: String(reps), weight: String(weight), rpe: '' }));
const WORKOUT_TEMPLATES = [
  {
    name: 'Full body foundations',
    focus: 'Full body',
    exercises: [
      { name: 'Goblet squat', sets: makeSets(10, 16) },
      { name: 'Push-up', sets: makeSets(8, 0) },
      { name: 'Dumbbell row', sets: makeSets(10, 12) },
      { name: 'Glute bridge', sets: makeSets(12, 0) },
    ],
  },
  {
    name: 'Upper body strength',
    focus: 'Strength',
    exercises: [
      { name: 'Push-up', sets: makeSets(10, 0) },
      { name: 'Dumbbell row', sets: makeSets(10, 12) },
      { name: 'Dumbbell shoulder press', sets: makeSets(10, 8) },
      { name: 'Lat pulldown', sets: makeSets(10, 25) },
    ],
  },
  {
    name: 'Lower body strength',
    focus: 'Strength',
    exercises: [
      { name: 'Goblet squat', sets: makeSets(10, 16) },
      { name: 'Romanian deadlift', sets: makeSets(10, 20) },
      { name: 'Split squat', sets: makeSets(8, 0) },
      { name: 'Glute bridge', sets: makeSets(12, 0) },
    ],
  },
];

export default function WorkoutForm() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    Name: '',
    date_c: new Date().toISOString().slice(0, 10),
    duration_c: '45',
    focus_c: 'Strength',
    status_c: 'Completed',
    notes_c: '',
  });
  const [exercises, setExercises] = useState([]);
  const [saving, setSaving] = useState(false);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  function applyTemplate(template) {
    setForm((current) => ({ ...current, Name: template.name, focus_c: template.focus }));
    setExercises(template.exercises.map((exercise) => ({
      ...exercise,
      sets: exercise.sets.map((set) => ({ ...set })),
    })));
  }

  async function save(event) {
    event.preventDefault();
    if (!form.Name.trim() || !Number.isFinite(Number(form.duration_c)) || Number(form.duration_c) <= 0) {
      toast.error('Add a workout name and a valid duration.');
      return;
    }
    const validationError = validateWorkoutLog(exercises);
    if (validationError) {
      toast.error(validationError);
      return;
    }
    setSaving(true);
    try {
      const result = await sdk.table('workouts_c').create({
        ...form,
        Name: form.Name.trim(),
        duration_c: Number(form.duration_c),
        exerciseLog_c: serializeWorkoutLog(exercises),
      });
      if (!result.data?.length) {
        toast.error(result.messages?.[0] ?? 'Workout could not be saved.');
        return;
      }
      toast.success('Workout saved with individual set records.');
      navigate('/workouts');
    } catch (error) {
      toast.error(error.message || 'Workout could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Button asChild variant="ghost" size="sm"><Link to="/workouts"><ApperIcon name="ArrowLeft" size={16} /> Back to Workouts</Link></Button>
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Training log</p>
        <h1 className="mt-1 font-heading text-3xl font-bold">Add a workout</h1>
        <p className="mt-2 text-sm text-muted-foreground">Capture every working set, load and effort rating instead of storing a single summary per exercise.</p>
      </div>
      <form onSubmit={save} className="space-y-5 rounded-2xl border border-border bg-card p-5 md:p-7">
        <div className="space-y-2">
          <Label>Start from a template</Label>
          <div className="flex flex-wrap gap-2">
            {WORKOUT_TEMPLATES.map((template) => (
              <Button key={template.name} type="button" size="sm" variant="outline" onClick={() => applyTemplate(template)}>{template.name}</Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Templates are editable starting points. Adjust movements, sets and loads to your level and equipment.</p>
        </div>
        <Field label="Workout name"><Input required value={form.Name} onChange={(event) => update('Name', event.target.value)} placeholder="e.g. Full body strength" /></Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Date"><Input required type="date" value={form.date_c} onChange={(event) => update('date_c', event.target.value)} /></Field>
          <Field label="Duration (minutes)"><Input required min="1" max="600" type="number" value={form.duration_c} onChange={(event) => update('duration_c', event.target.value)} /></Field>
          <Field label="Training focus">
            <Select value={form.focus_c} onValueChange={(value) => update('focus_c', value)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{['Strength', 'Cardio', 'Mobility', 'Full body', 'Recovery'].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Status">
            <Select value={form.status_c} onValueChange={(value) => update('status_c', value)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{['Planned', 'Completed', 'Skipped'].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
        </div>
        <ExerciseSetEditor exercises={exercises} onChange={setExercises} />
        <Field label="Session notes"><Textarea value={form.notes_c} onChange={(event) => update('notes_c', event.target.value)} placeholder="Effort, technique, energy, recovery..." rows={4} /></Field>
        <div className="flex justify-end gap-3 border-t border-border pt-4">
          <Button type="button" variant="outline" onClick={() => navigate('/workouts')}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save workout'}</Button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, children }) {
  return <div className="space-y-2"><Label>{label}</Label>{children}</div>;
}
