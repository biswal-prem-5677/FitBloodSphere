import { useMemo, useState } from 'react';
import { sdk } from '@/services/sdk';
import {
  parseAccountBackup,
  prepareCloudMigration,
} from '@/lib/cloudDataMigration';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import ApperIcon from '@/components/ApperIcon';
import { toast } from 'sonner';

export const route = { path: '/data-management', layout: 'owner', access: 'authenticated' };
export const nav = { icon: 'Database', label: 'Data & backups', section: 'Account', order: 90 };

const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

function downloadJson(value, filename) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function countRows(prepared) {
  return [
    { key: 'workouts', label: 'Workouts', count: prepared.workouts.length },
    { key: 'nutritionEntries', label: 'Nutrition entries', count: prepared.nutritionEntries.length },
    { key: 'progressEntries', label: 'Progress check-ins', count: prepared.progressEntries.length },
    { key: 'personalRecipes', label: 'Personal recipes', count: prepared.personalRecipes.length },
  ];
}

function countResult(result) {
  const sections = [
    ['workouts', 'Workouts'],
    ['nutritionEntries', 'Nutrition entries'],
    ['progressEntries', 'Progress check-ins'],
    ['personalRecipes', 'Personal recipes'],
  ];
  return sections.map(([key, label]) => ({
    key,
    label,
    inserted: Number(result?.[key]?.inserted ?? 0),
    skipped: Number(result?.[key]?.skipped ?? 0),
  }));
}

export default function DataManagement() {
  const [backupName, setBackupName] = useState('');
  const [backupMetadata, setBackupMetadata] = useState(null);
  const [prepared, setPrepared] = useState(null);
  const [fileError, setFileError] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const previewCounts = useMemo(() => prepared ? countRows(prepared) : [], [prepared]);
  const totalReady = previewCounts.reduce((sum, row) => sum + row.count, 0);
  const totalErrors = prepared?.errors?.length ?? 0;

  async function exportBackup() {
    setExporting(true);
    try {
      const result = await sdk.data.export();
      if (!result.success || !result.data) {
        throw new Error(result.messages?.[0] ?? 'Account backup could not be created.');
      }
      const date = new Date().toISOString().slice(0, 10);
      downloadJson(result.data, `fitbloodsphere-account-backup-${date}.json`);
      toast.success('Your account backup has been downloaded.');
    } catch (error) {
      toast.error(error.message || 'Account backup could not be created.');
    } finally {
      setExporting(false);
    }
  }

  async function inspectBackup(event) {
    const file = event.target.files?.[0];
    setBackupName('');
    setBackupMetadata(null);
    setPrepared(null);
    setFileError(null);
    setImportResult(null);
    if (!file) return;

    if (file.size > MAX_BACKUP_BYTES) {
      setFileError('This backup is larger than 5 MB. Export smaller data sets or split the file before importing.');
      event.target.value = '';
      return;
    }

    try {
      const text = await file.text();
      const backup = parseAccountBackup(text);
      const result = prepareCloudMigration(backup);
      setBackupName(file.name);
      setBackupMetadata({
        exportedAt: backup.exportedAt,
        sourceAccountId: backup.sourceAccountId,
      });
      setPrepared(result);
      if (result.errors.length) {
        toast.warning('The backup was read, but validation issues must be resolved before import.');
      } else {
        toast.success('Backup preview is ready. No records have been imported yet.');
      }
    } catch (error) {
      setFileError(error.message || 'This backup could not be read.');
    } finally {
      event.target.value = '';
    }
  }

  async function importBackup() {
    if (!prepared || totalReady === 0 || totalErrors > 0 || importing) return;
    setImporting(true);
    setImportResult(null);
    try {
      const result = await sdk.data.import(prepared);
      if (!result.success) throw new Error(result.messages?.[0] ?? 'Backup import failed.');
      setImportResult(result.data);
      toast.success('Import completed. Existing records were skipped, not overwritten.');
    } catch (error) {
      toast.error(error.message || 'Backup import failed. The database transaction was rolled back.');
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Account ownership and portability</p>
        <h1 className="mt-1 font-heading text-3xl font-bold">Data & backups</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Export a portable copy of your workouts, nutrition history, progress check-ins and personal recipes.
          Import a previous FitBloodSphere backup into the account you are currently signed in to.
        </p>
      </header>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <ApperIcon name="Download" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-heading text-lg font-semibold">Export your account</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Download a JSON backup containing your account-owned workout sets, nutrition entries and ingredient snapshots,
              progress check-ins, and personal recipes with preparation steps.
            </p>
          </div>
        </div>
        <Button onClick={exportBackup} disabled={exporting}>
          <ApperIcon name="Download" size={16} />
          {exporting ? 'Preparing backup…' : 'Download account backup'}
        </Button>
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <ApperIcon name="Upload" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-heading text-lg font-semibold">Import a previous backup</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Select a FitBloodSphere account backup. The app validates every section and previews the records before writing anything.
              Files up to 5 MB and 500 records per section are accepted.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="account-backup">Backup JSON file</Label>
          <input
            id="account-backup"
            type="file"
            accept=".json,application/json"
            onChange={inspectBackup}
            className="block w-full cursor-pointer rounded-lg border border-border bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2 file:text-sm file:font-semibold"
          />
        </div>

        {fileError && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{fileError}</p>
        )}

        {prepared && (
          <div className="space-y-4 rounded-xl border border-border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold">{backupName}</p>
                <p className="text-xs text-muted-foreground">
                  {backupMetadata?.exportedAt ? `Exported ${new Date(backupMetadata.exportedAt).toLocaleString()}` : 'Export time not recorded'}
                </p>
              </div>
              <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">Preview only</span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {previewCounts.map((item) => (
                <div key={item.key} className="rounded-lg bg-muted/50 p-3">
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                  <p className="mt-1 font-heading text-2xl font-bold tabular-nums">{item.count}</p>
                  <p className="text-xs text-muted-foreground">ready to import</p>
                </div>
              ))}
            </div>

            {totalErrors > 0 && (
              <div className="space-y-2 rounded-lg border border-destructive/30 p-3">
                <p className="text-sm font-semibold text-destructive">{totalErrors} validation issue(s) — import disabled</p>
                <ul className="max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-xs text-muted-foreground">
                  {prepared.errors.slice(0, 30).map((error, index) => (
                    <li key={`${error.type}-${error.index}-${index}`}>
                      {error.type}{error.index == null ? '' : ` #${error.index + 1}`}: {error.message}
                    </li>
                  ))}
                </ul>
                {totalErrors > 30 && <p className="text-xs text-muted-foreground">Showing the first 30 issues.</p>}
              </div>
            )}

            <div className="rounded-lg bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">
              The backup's original account ID and owner fields are never used for access control. Every imported record is assigned by the database to the account currently signed in. Existing records with the same stable ID are skipped; they are not overwritten. This operation does not delete data from the source account or browser.
            </div>

            <Button onClick={importBackup} disabled={importing || totalReady === 0 || totalErrors > 0}>
              <ApperIcon name="CloudUpload" size={16} />
              {importing ? 'Importing in one transaction…' : `Import ${totalReady} record(s) into this account`}
            </Button>
          </div>
        )}
      </section>

      {importResult && (
        <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
          <div>
            <h2 className="font-heading text-lg font-semibold">Import reconciliation</h2>
            <p className="mt-1 text-sm text-muted-foreground">These counts were returned by the database transaction.</p>
          </div>
          <div className="space-y-2">
            {countResult(importResult).map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 p-3 text-sm">
                <span className="font-medium">{item.label}</span>
                <span className="text-right tabular-nums">
                  <strong>{item.inserted}</strong> inserted · {item.skipped} already present
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            The importer is retry-safe. Re-importing this same file does not create duplicates or overwrite edited cloud records.
          </p>
        </section>
      )}

      <section className="rounded-xl border border-border p-4">
        <h2 className="text-sm font-semibold">Important migration notes</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-muted-foreground">
          <li>Keep your source backup until the inserted/skipped counts are checked against the original export.</li>
          <li>Imports require stable record IDs. The tool will not invent IDs for records that lack them.</li>
          <li>If a file has validation errors, no part of it can be imported until those errors are fixed.</li>
          <li>Checked-in synthetic development/demo records are not automatically added to a real account.</li>
        </ul>
      </section>
    </div>
  );
}
