import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import ApperIcon from '@/components/ApperIcon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

export const route = { path: '/workouts/new', layout: 'owner', access: 'authenticated' };

const WORKOUT_TEMPLATES = [
  { name: 'Full body foundations', focus: 'Full body', log: 'Goblet squat | 3 | 10 | 16\nPush-up | 3 | 8 | 0\nDumbbell row | 3 | 10 | 12\nGlute bridge | 3 | 12 | 0' },
  { name: 'Upper body strength', focus: 'Strength', log: 'Push-up | 3 | 10 | 0\nDumbbell row | 3 | 10 | 12\nDumbbell shoulder press | 3 | 10 | 8\nLat pulldown | 3 | 10 | 25' },
  { name: 'Lower body strength', focus: 'Strength', log: 'Goblet squat | 3 | 10 | 16\nRomanian deadlift | 3 | 10 | 20\nSplit squat | 3 | 8 | 0\nGlute bridge | 3 | 12 | 0' },
];

export default function WorkoutForm() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ Name: '', date_c: new Date().toISOString().slice(0, 10), duration_c: '45', focus_c: 'Strength', status_c: 'Completed', exerciseLog_c: '', notes_c: '' });
  const [saving, setSaving] = useState(false);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const applyTemplate = (template) => setForm((current) => ({ ...current, Name: template.name, focus_c: template.focus, exerciseLog_c: template.log }));

  async function save(event) {
    event.preventDefault();
    if (!form.Name.trim() || Number(form.duration_c) <= 0) {
      toast.error('Add a workout name and a valid duration.');
      return;
    }
    setSaving(true);
    try {
      const result = await sdk.table('workouts_c').create({ ...form, Name: form.Name.trim(), duration_c: Number(form.duration_c) });
      if (!result.data?.length) {
        toast.error(result.messages?.[0] ?? 'Workout could not be saved.');
        return;
      }
      toast.success('Workout saved.');
      navigate('/workouts');
    } catch (error) {
      toast.error(error.message || 'Workout could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Button asChild variant="ghost" size="sm"><Link to="/workouts"><ApperIcon name="ArrowLeft" size={16} /> Back to Workouts</Link></Button>
      <div><p className="text-xs font-semibold uppercase tracking-widest text-primary">Training log</p><h1 className="mt-1 font-heading text-3xl font-bold">Add a workout</h1><p className="mt-2 text-sm text-muted-foreground">Record a session or plan one for later.</p></div>
      <form onSubmit={save} className="space-y-5 rounded-2xl border border-border bg-card p-5 md:p-7">
        <div className="space-y-2">
          <Label>Start from a template</Label>
          <div className="flex flex-wrap gap-2">
            {WORKOUT_TEMPLATES.map((template) => (
              <Button key={template.name} type="button" size="sm" variant="outline" onClick={() => applyTemplate(template)}>{template.name}</Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Templates are editable starting points. Choose loads and variations appropriate to your experience.</p>
        </div>
        <Field label="Workout name"><Input required value={form.Name} onChange={(e) => update('Name', e.target.value)} placeholder="e.g. Full body strength" /></Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Date"><Input required type="date" value={form.date_c} onChange={(e) => update('date_c', e.target.value)} /></Field>
          <Field label="Duration (minutes)"><Input required min="1" max="600" type="number" value={form.duration_c} onChange={(e) => update('duration_c', e.target.value)} /></Field>
          <Field label="Training focus"><Select value={form.focus_c} onValueChange={(value) => update('focus_c', value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['Strength', 'Cardio', 'Mobility', 'Full body', 'Recovery'].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></Field>
          <Field label="Status"><Select value={form.status_c} onValueChange={(value) => update('status_c', value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['Planned', 'Completed', 'Skipped'].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></Field>
        </div>
        <Field label="Exercise log — one exercise per line"><Textarea value={form.exerciseLog_c} onChange={(e) => update('exerciseLog_c', e.target.value)} placeholder={'Exercise | sets | reps | weight in kg\nBench press | 3 | 8 | 40\nDumbbell row | 3 | 10 | 16'} rows={6} /><p className="text-xs text-muted-foreground">Format: exercise name | sets | reps | weight in kg. Use 0 kg for bodyweight or cardio. This is session-level logging, not yet individual set history.</p></Field>
        <Field label="Session notes"><Textarea value={form.notes_c} onChange={(e) => update('notes_c', e.target.value)} placeholder="Effort, technique, energy, recovery..." rows={4} /></Field>
        <div className="flex justify-end gap-3 border-t border-border pt-4"><Button type="button" variant="outline" onClick={() => navigate('/workouts')}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save workout'}</Button></div>
      </form>
    </div>
  );
}

function Field({ label, children }) {
  return <div className="space-y-2"><Label>{label}</Label>{children}</div>;
}
