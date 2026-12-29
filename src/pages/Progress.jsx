import { useState } from 'react';
import { Link } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import ApperIcon from '@/components/ApperIcon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';

export const route = { path: '/progress', layout: 'owner', access: 'authenticated' };
export const nav = { icon: 'TrendingUp', label: 'Progress', section: 'Track', order: 50 };
const FIELDS = ['Name', 'entryDate_c', 'weightKg_c', 'bodyFat_c', 'notes_c'];

export default function Progress() {
  const [form, setForm] = useState({ Name: 'Progress check-in', entryDate_c: new Date().toISOString().slice(0, 10), weightKg_c: '', bodyFat_c: '', notes_c: '' });
  const [saving, setSaving] = useState(false);
  const { data, loading, error, run } = useFetch(() => sdk.table('progress_entries_c').select(FIELDS).orderByDesc('entryDate_c').limit(20).fetch().then((r) => {
    if (!r.success) throw new Error(r.message);
    return r.data;
  }), []);
  const rows = data ?? [];
  const weightRows = rows.filter((item) => Number.isFinite(Number(item.weightKg_c)) && item.weightKg_c !== null).slice().reverse();
  const weightValues = weightRows.map((item) => Number(item.weightKg_c));
  const minWeight = weightValues.length ? Math.min(...weightValues) : 0;
  const maxWeight = weightValues.length ? Math.max(...weightValues) : 0;
  const weightRange = Math.max(maxWeight - minWeight, 0.2);
  const weightChange = weightValues.length > 1 ? weightValues[weightValues.length - 1] - weightValues[0] : null;

  async function addEntry(event) {
    event.preventDefault();
    if (!form.weightKg_c && !form.bodyFat_c) return toast.error('Add at least one measurement.');
    setSaving(true);
    try {
      const result = await sdk.table('progress_entries_c').create({
        ...form,
        weightKg_c: form.weightKg_c === '' ? null : Number(form.weightKg_c),
        bodyFat_c: form.bodyFat_c === '' ? null : Number(form.bodyFat_c),
      });
      if (!result.data?.length) return toast.error(result.messages?.[0] ?? 'Check-in could not be saved.');
      toast.success('Progress saved.');
      setForm((old) => ({ ...old, weightKg_c: '', bodyFat_c: '', notes_c: '' }));
      run();
    } catch (err) {
      toast.error(err.message || 'Check-in could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Measure what matters</p>
        <h1 className="mt-1 font-heading text-3xl font-bold">Progress</h1>
        <p className="mt-2 text-sm text-muted-foreground">Use consistent check-ins to understand your own trends.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
        <form onSubmit={addEntry} className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <h2 className="font-heading text-xl font-semibold">New check-in</h2>
          <Field label="Date"><Input type="date" value={form.entryDate_c} onChange={(e) => setForm({ ...form, entryDate_c: e.target.value })} /></Field>
          <Field label="Entry name"><Input value={form.Name} onChange={(e) => setForm({ ...form, Name: e.target.value })} placeholder="e.g. Weekly check-in" /></Field>
          <Field label="Weight (kg)"><Input type="number" step="0.1" min="0" value={form.weightKg_c} onChange={(e) => setForm({ ...form, weightKg_c: e.target.value })} placeholder="e.g. 72.5" /></Field>
          <Field label="Body fat (%)"><Input type="number" step="0.1" min="0" max="100" value={form.bodyFat_c} onChange={(e) => setForm({ ...form, bodyFat_c: e.target.value })} placeholder="Optional, e.g. 18.5" /></Field>
          <Field label="Notes"><Textarea rows={3} value={form.notes_c} onChange={(e) => setForm({ ...form, notes_c: e.target.value })} placeholder="Energy, sleep, strength, how you feel..." /></Field>
          <Button className="w-full" disabled={saving}>{saving ? 'Saving...' : 'Save check-in'}</Button>
        </form>
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-heading text-xl font-semibold">Your timeline</h2>
          <p className="mt-1 text-sm text-muted-foreground">Measurements are personal data. Keep the conditions similar when comparing.</p>
          {weightRows.length > 1 && (
            <section className="mt-5 rounded-xl border border-border p-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div><p className="text-xs text-muted-foreground">Weight change since first check-in</p><p className="mt-1 font-heading text-2xl font-bold">{weightChange > 0 ? '+' : ''}{weightChange.toFixed(1)} kg</p></div>
                <p className="text-xs text-muted-foreground">{weightRows.length} measurements</p>
              </div>
              <div className="mt-5 flex h-28 items-end gap-2" aria-label="Weight trend chart">
                {weightRows.map((item) => {
                  const value = Number(item.weightKg_c);
                  const height = 18 + ((value - minWeight) / weightRange) * 76;
                  return <div key={item.Id} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-2"><span className="text-[10px] tabular-nums text-muted-foreground">{value.toFixed(1)}</span><div className="w-full rounded-t-md bg-primary/80" style={{ height: `${height}px` }} /><span className="text-[10px] text-muted-foreground">{item.entryDate_c.slice(5)}</span></div>;
                })}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">This chart shows recorded values only; it does not infer body composition or assess health.</p>
            </section>
          )}
          {loading ? <div className="mt-5 space-y-3"><div className="h-16 animate-pulse rounded bg-muted" /><div className="h-16 animate-pulse rounded bg-muted" /></div> : error ? (
            <p className="mt-4 text-sm text-destructive">{error.message}<Button variant="ghost" size="sm" onClick={run}>Retry</Button></p>
          ) : rows.length ? (
            <div className="mt-5 space-y-3">
              {rows.map((item, index) => (
                <Link key={item.Id} to={`/progress/${item.Id}`} className="block rounded-xl border border-border p-4 transition-colors hover:border-primary/40 hover:bg-accent">
                  <div className="flex items-center justify-between gap-3">
                    <div><p className="text-sm font-semibold">{item.entryDate_c}</p><p className="text-xs text-muted-foreground">{item.Name}</p></div>
                    <ApperIcon name="ChevronRight" size={16} className="text-muted-foreground" />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-5"><Measure label="Weight" value={item.weightKg_c ? `${item.weightKg_c} kg` : '—'} /><Measure label="Body fat" value={item.bodyFat_c != null ? `${item.bodyFat_c}%` : '—'} /></div>
                  {item.notes_c && <p className="mt-3 text-xs text-muted-foreground">{item.notes_c}</p>}
                </Link>
              ))}
            </div>
          ) : <p className="mt-5 text-sm text-muted-foreground">No check-ins yet.</p>}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Progress is broader than body measurements. Strength, stamina, mobility, recovery, and day-to-day wellbeing all count.</p>
    </div>
  );
}

function Field({ label, children }) {
  return <div className="space-y-2"><Label>{label}</Label>{children}</div>;
}

function Measure({ label, value }) {
  return <div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-heading text-lg font-semibold">{value}</p></div>;
}
