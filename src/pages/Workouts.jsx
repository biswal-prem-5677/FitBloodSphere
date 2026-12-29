import { useState } from 'react';
import { Link } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { parseWorkoutLog, summarizeWorkoutLog } from '@/lib/trainingLog';
import ApperIcon from '@/components/ApperIcon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

export const route = { path: '/workouts', layout: 'owner', access: 'authenticated' };
export const nav = { icon: 'Dumbbell', label: 'Workouts', section: 'Train', order: 20 };

const FIELDS = ['Name', 'date_c', 'duration_c', 'focus_c', 'status_c', 'exerciseLog_c', 'notes_c'];

export default function Workouts() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const { data, loading, error, run } = useFetch(() => {
    let query = sdk.table('workouts_c').select(FIELDS).orderByDesc('date_c');
    if (search.trim()) query = query.where({field: 'Name', operator: 'ilike', value: search.trim()});
    if (status !== 'All') query = query.where({field: 'status_c', operator: 'eq', value: status});
    return query.fetch().then((result) => {
      if (!result.success) throw new Error(result.message);
      return result.data;
    });
  }, [search, status]);
  const rows = data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Training log</p>
          <h1 className="mt-1 font-heading text-3xl font-bold">Workouts</h1>
          <p className="mt-2 text-sm text-muted-foreground">Plan sessions, log every set and keep a useful training history.</p>
        </div>
        <Button asChild className="rounded-full"><Link to="/workouts/new"><ApperIcon name="Plus" size={16} /> Add workout</Link></Button>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <ApperIcon name="Search" size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search workouts..." className="pl-9" />
        </div>
        <div className="flex flex-wrap gap-2">
          {['All', 'Planned', 'Completed', 'Skipped'].map((value) => (
            <Button key={value} size="sm" variant={status === value ? 'default' : 'outline'} onClick={() => setStatus(value)}>{value}</Button>
          ))}
        </div>
      </div>
      {error && <div className="rounded-xl border border-destructive/30 p-4 text-sm text-destructive">{error.message}<Button variant="ghost" size="sm" onClick={run}>Retry</Button></div>}
      {loading && data === undefined ? (
        <div className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div>
      ) : rows.length ? (
        <div className="space-y-3" aria-busy={loading}>
          {rows.map((item) => {
            const summary = summarizeWorkoutLog(parseWorkoutLog(item.exerciseLog_c ?? ''));
            return (
              <Link key={item.Id} to={`/workouts/${item.Id}`} className="block rounded-2xl border border-border/70 bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-sm md:p-5">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary"><ApperIcon name={item.focus_c === 'Cardio' ? 'Activity' : 'Dumbbell'} size={20} /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold">{item.Name}</h2>
                    <p className="mt-1 text-xs text-muted-foreground">{item.date_c} · {item.focus_c} · {item.duration_c} min</p>
                    <p className="mt-1 text-xs text-muted-foreground">{summary.exerciseCount} exercises · {summary.setCount} sets · {summary.repCount} reps · {summary.volume.toLocaleString()} kg estimated volume</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${item.status_c === 'Completed' ? 'bg-success-muted text-success' : item.status_c === 'Planned' ? 'bg-warning-muted text-warning' : 'bg-muted text-muted-foreground'}`}>{item.status_c}</span>
                  <ApperIcon name="ChevronRight" size={18} className="text-muted-foreground" />
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <ApperIcon name="Dumbbell" size={28} className="mx-auto text-muted-foreground" />
          <h2 className="mt-3 font-heading text-lg font-semibold">No workouts found</h2>
          <p className="mt-1 text-sm text-muted-foreground">Try another filter or log your first session.</p>
          <Button asChild className="mt-4"><Link to="/workouts/new">Add workout</Link></Button>
        </div>
      )}
    </div>
  );
}
