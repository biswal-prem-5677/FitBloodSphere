import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import ApperIcon from '@/components/ApperIcon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { toast } from 'sonner';

export const route = { path: '/progress/:id', layout: 'owner', access: 'authenticated' };
const FIELDS = ['Name', 'entryDate_c', 'weightKg_c', 'bodyFat_c', 'notes_c'];

export default function ProgressDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: entry, loading, error, run } = useFetch(() => sdk.table('progress_entries_c').select(FIELDS).get(id).then((r) => r.data), [id]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const current = form ?? entry;
  const change = (key, value) => setForm((old) => ({ ...(old ?? entry), [key]: value }));

  async function save() {
    setSaving(true);
    try {
      const result = await sdk.table('progress_entries_c').update({
        Id: entry.Id,
        ...form,
        weightKg_c: form.weightKg_c === '' ? null : Number(form.weightKg_c),
        bodyFat_c: form.bodyFat_c === '' ? null : Number(form.bodyFat_c),
      });
      if (!result.data?.length) return toast.error(result.messages?.[0] ?? 'Check-in could not be updated.');
      toast.success('Check-in updated.');
      setEditing(false);
      setForm(null);
      run();
    } catch (err) {
      toast.error(err.message || 'Check-in could not be updated.');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      const result = await sdk.table('progress_entries_c').remove(entry.Id);
      if (!result.data?.length) return toast.error(result.messages?.[0] ?? 'Check-in could not be deleted.');
      toast.success('Check-in deleted.');
      navigate('/progress');
    } catch (err) {
      toast.error(err.message || 'Check-in could not be deleted.');
    } finally {
      setDeleting(false);
    }
  }

  if (loading) return <div className="h-64 animate-pulse rounded-2xl bg-muted" />;
  if (error || !entry) return <div className="space-y-4"><Button asChild variant="ghost"><Link to="/progress">Back to Progress</Link></Button><p className="text-sm text-muted-foreground">{error?.message ?? 'Check-in not found.'}</p></div>;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Button asChild variant="ghost" size="sm"><Link to="/progress"><ApperIcon name="ArrowLeft" size={16} /> Back to Progress</Link></Button>
      <div className="rounded-2xl border border-border bg-card p-6 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Progress record</p>
        <h1 className="mt-2 font-heading text-3xl font-bold">{entry.Name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{entry.entryDate_c}</p>
        {editing ? (
          <div className="mt-6 space-y-4">
            <Field label="Entry name"><Input value={current.Name} onChange={(e) => change('Name', e.target.value)} placeholder="Weekly check-in" /></Field>
            <Field label="Date"><Input type="date" value={current.entryDate_c} onChange={(e) => change('entryDate_c', e.target.value)} /></Field>
            <Field label="Weight (kg)"><Input type="number" step="0.1" min="0" placeholder="e.g. 72.5" value={current.weightKg_c ?? ''} onChange={(e) => change('weightKg_c', e.target.value)} /></Field>
            <Field label="Body fat (%)"><Input type="number" step="0.1" min="0" max="100" placeholder="Optional" value={current.bodyFat_c ?? ''} onChange={(e) => change('bodyFat_c', e.target.value)} /></Field>
            <Field label="Notes"><Textarea rows={3} value={current.notes_c ?? ''} onChange={(e) => change('notes_c', e.target.value)} placeholder="Add context to this check-in" /></Field>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => { setEditing(false); setForm(null); }}>Cancel</Button><Button disabled={saving} onClick={save}>{saving ? 'Saving...' : 'Save changes'}</Button></div>
          </div>
        ) : (
          <>
            <div className="mt-7 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border p-4"><p className="text-xs text-muted-foreground">Weight</p><p className="mt-1 font-heading text-2xl font-semibold">{entry.weightKg_c ?? '—'} <span className="text-xs text-muted-foreground">kg</span></p></div>
              <div className="rounded-xl border border-border p-4"><p className="text-xs text-muted-foreground">Body fat</p><p className="mt-1 font-heading text-2xl font-semibold">{entry.bodyFat_c ?? '—'} <span className="text-xs text-muted-foreground">%</span></p></div>
            </div>
            <p className="mt-5 whitespace-pre-wrap text-sm text-muted-foreground">{entry.notes_c || 'No notes added.'}</p>
            <div className="mt-7 flex justify-between border-t border-border pt-5">
              <AlertDialog>
                <AlertDialogTrigger asChild><Button variant="outline" className="text-destructive hover:text-destructive" disabled={deleting}><ApperIcon name="Trash2" size={16} /> Delete check-in</Button></AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader><AlertDialogTitle>Delete this check-in?</AlertDialogTitle><AlertDialogDescription>This removes the selected progress record from your timeline.</AlertDialogDescription></AlertDialogHeader>
                  <AlertDialogFooter><AlertDialogCancel>Keep check-in</AlertDialogCancel><AlertDialogAction onClick={remove}>Delete check-in</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <Button onClick={() => { setForm(entry); setEditing(true); }}><ApperIcon name="Pencil" size={16} /> Edit check-in</Button>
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
