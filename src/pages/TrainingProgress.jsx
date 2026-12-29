import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { buildExerciseProgression } from '@/lib/exerciseProgression';
import { formatLocalDate, DATE_FORMATS } from '@/utils/date';
import ApperIcon from '@/components/ApperIcon';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export const route = { path: '/training-progress', layout: 'owner', access: 'authenticated' };
export const nav = { icon: 'TrendingUp', label: 'Strength progress', section: 'Track', order: 60 };

const FIELDS = ['Name', 'date_c', 'duration_c', 'focus_c', 'status_c', 'exerciseLog_c', 'notes_c', 'CreatedOn'];

export default function TrainingProgress() {
  const [selectedKey, setSelectedKey] = useState('all');
  const { data, loading, error, run } = useFetch(() => sdk.table('workouts_c')
    .select(FIELDS)
    .orderByDesc('date_c')
    .limit(200)
    .fetch()
    .then((result) => {
      if (!result.success) throw new Error(result.message);
      return result.data;
    }), []);

  const exercises = useMemo(() => buildExerciseProgression(data ?? []), [data]);
  const selectedExercise = exercises.find((exercise) => exercise.key === selectedKey) ?? null;
  const chartSessions = (selectedExercise?.sessions ?? [])
    .filter((session) => session.topLoad !== null)
    .slice(-12);
  const chartValues = chartSessions.map((session) => session.topLoad);
  const minValue = chartValues.length ? Math.min(...chartValues) : 0;
  const maxValue = chartValues.length ? Math.max(...chartValues) : 0;
  const range = Math.max(maxValue - minValue, 1);
  const chartPoints = chartSessions.map((session, index) => ({
    ...session,
    x: chartSessions.length === 1 ? 360 : 36 + ((index / (chartSessions.length - 1)) * 648),
    y: 170 - (((session.topLoad - minValue) / range) * 125),
  }));
  const path = chartPoints.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Training intelligence</p>
          <h1 className="mt-1 font-heading text-3xl font-bold">Strength progress</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">See how your recorded lifts change over time, review personal records, and compare recent sessions.</p>
        </div>
        <Button asChild variant="outline"><Link to="/workouts"><ApperIcon name="Dumbbell" size={16} /> Workout history</Link></Button>
      </header>

      {loading && data === undefined ? (
        <div className="space-y-3">
          <div className="h-28 animate-pulse rounded-2xl bg-muted" />
          <div className="h-72 animate-pulse rounded-2xl bg-muted" />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-destructive/30 p-5 text-sm text-destructive">
          <p>{error.message}</p>
          <Button variant="ghost" size="sm" onClick={run}>Retry</Button>
        </div>
      ) : !exercises.length ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <ApperIcon name="ChartNoAxesCombined" size={30} className="mx-auto text-muted-foreground" />
          <h2 className="mt-3 font-heading text-lg font-semibold">No strength history yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Complete a workout with exercise names, sets, reps, and loaded weights to start building progression history.</p>
          <Button asChild className="mt-4"><Link to="/workouts/new">Log a workout</Link></Button>
        </div>
      ) : (
        <>
          <section className="rounded-2xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">Choose a movement</p>
                <h2 className="mt-1 font-heading text-xl font-semibold">Exercise history</h2>
              </div>
              <div className="w-full sm:w-72">
                <Select value={selectedKey} onValueChange={setSelectedKey}>
                  <SelectTrigger aria-label="Choose an exercise"><SelectValue placeholder="Select exercise" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All exercises</SelectItem>
                    {exercises.map((exercise) => (
                      <SelectItem key={exercise.key} value={exercise.key}>{exercise.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {selectedExercise ? (
              <ExerciseDetail exercise={selectedExercise} chartPoints={chartPoints} path={path} />
            ) : (
              <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {exercises.map((exercise) => (
                  <button
                    key={exercise.key}
                    type="button"
                    onClick={() => setSelectedKey(exercise.key)}
                    className="rounded-xl border border-border p-4 text-left transition-colors hover:border-primary/50 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold">{exercise.name}</h3>
                      <ApperIcon name="ChevronRight" size={16} className="text-muted-foreground" />
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">{exercise.sessionCount} completed sessions · {exercise.totalSets} sets</p>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      <span><strong>{exercise.bestTopLoad == null ? '—' : `${exercise.bestTopLoad} kg`}</strong><span className="text-muted-foreground"> best load</span></span>
                      <span><strong>{exercise.bestEstimatedOneRepMax == null ? '—' : `${exercise.bestEstimatedOneRepMax} kg`}</strong><span className="text-muted-foreground"> est. 1RM</span></span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
          <p className="text-xs text-muted-foreground">Only completed sessions are included. Load comparisons use recorded kilograms; bodyweight movements are shown in history but are not treated as loaded-lift records.</p>
        </>
      )}
    </div>
  );
}

function ExerciseDetail({ exercise, chartPoints, path }) {
  const latestLoadLabel = exercise.latestTopLoad == null ? '—' : `${exercise.latestTopLoad} kg`;
  const loadChangeLabel = exercise.loadChange == null
    ? 'Need at least one loaded session'
    : `${exercise.loadChange > 0 ? '+' : ''}${exercise.loadChange} kg since first loaded session`;

  return (
    <div className="mt-5 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="font-heading text-2xl font-bold">{exercise.name}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{exercise.sessionCount} completed sessions · {exercise.totalSets} sets · {exercise.totalVolume.toLocaleString()} kg cumulative estimated volume</p>
        </div>
        <p className="text-sm font-semibold text-primary">{loadChangeLabel}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Best top load" value={exercise.bestTopLoad == null ? '—' : `${exercise.bestTopLoad} kg`} />
        <Metric label="Most recent load" value={latestLoadLabel} />
        <Metric label="Best estimated 1RM" value={exercise.bestEstimatedOneRepMax == null ? '—' : `${exercise.bestEstimatedOneRepMax} kg`} />
        <Metric label="Recorded PR sessions" value={exercise.personalRecordCount} />
      </div>

      <section className="rounded-xl border border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-semibold">Top load trend</h4>
            <p className="text-xs text-muted-foreground">Last {chartPoints.length} loaded sessions, up to 12 points</p>
          </div>
          <span className="text-xs text-muted-foreground">Kilograms</span>
        </div>
        {chartPoints.length ? (
          <div className="mt-4">
            <svg viewBox="0 0 720 215" role="img" aria-label={`Top load trend for ${exercise.name}`} className="h-auto w-full overflow-visible">
              <line x1="24" y1="180" x2="696" y2="180" stroke="currentColor" opacity="0.18" />
              <line x1="24" y1="110" x2="696" y2="110" stroke="currentColor" opacity="0.10" strokeDasharray="4 6" />
              {path && <path d={path} fill="none" stroke="var(--primary)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
              {chartPoints.map((point) => (
                <g key={`${point.workoutId}-${point.date}`}>
                  <circle cx={point.x} cy={point.y} r="6" fill="var(--primary)" stroke="var(--card)" strokeWidth="3" />
                  <text x={point.x} y={point.y - 13} textAnchor="middle" fontSize="12" fill="currentColor">{point.topLoad}</text>
                  <text x={point.x} y="204" textAnchor="middle" fontSize="11" fill="currentColor" opacity="0.7">{point.date.slice(5)}</text>
                </g>
              ))}
            </svg>
          </div>
        ) : (
          <p className="mt-4 rounded-lg bg-muted p-4 text-sm text-muted-foreground">No loaded sets recorded for this movement yet. Bodyweight sets remain visible in the history below.</p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">The chart shows the heaviest recorded set in each session, not a strength score or a prediction.</p>
      </section>

      <section className="space-y-3">
        <h4 className="font-semibold">Session history</h4>
        {[...exercise.sessions].reverse().map((session) => (
          <div key={`${session.workoutId}-${session.date}`} className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{session.workoutName}</p>
              <p className="mt-1 text-xs text-muted-foreground">{formatDate(session.date)} · {session.setCount} sets · {session.repCount} reps</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold tabular-nums">{session.topLoad == null ? 'Bodyweight / unweighted' : `${session.topLoad} kg top set`}</p>
              <p className="mt-1 text-xs text-muted-foreground">{session.volume.toLocaleString()} kg volume</p>
            </div>
            {(session.isLoadPersonalRecord || session.isEstimatedOneRepMaxPersonalRecord) && (
              <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">Personal record</span>
            )}
            <Button asChild size="sm" variant="ghost"><Link to={`/workouts/${session.workoutId}`}>View</Link></Button>
          </div>
        ))}
      </section>
      <p className="text-xs text-muted-foreground">Estimated 1RM uses the Epley equation only for loaded sets of 1–10 reps. It is an estimate, not a tested maximum or a recommendation to lift more weight.</p>
    </div>
  );
}

function Metric({ label, value }) {
  return (
    <div className="rounded-xl border border-border p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-heading text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function formatDate(value) {
  return formatLocalDate(value, DATE_FORMATS.SHORT);
}
