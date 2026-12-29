import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import ApperIcon from '@/components/ApperIcon';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export const route = { path: '/', layout: 'owner', access: 'authenticated' };
export const nav = { icon: 'LayoutDashboard', label: 'Overview', section: 'Train', order: 10 };

const workoutFields = ['Name', 'date_c', 'duration_c', 'focus_c', 'status_c', 'notes_c', 'CreatedOn'];
const nutritionFields = ['Name', 'logDate_c', 'mealType_c', 'calories_c', 'protein_c', 'carbs_c', 'fats_c'];
const progressFields = ['Name', 'entryDate_c', 'weightKg_c', 'bodyFat_c'];

export default function Home() {
  const { data: workouts, loading: workoutsLoading } = useFetch(
    () => sdk.table('workouts_c').select(workoutFields).orderByDesc('date_c').limit(30).fetch().then((r) => {
      if (!r.success) throw new Error(r.message);
      return r.data;
    }),
    []
  );
  const { data: meals } = useFetch(
    () => sdk.table('nutrition_logs_c').select(nutritionFields).orderByDesc('logDate_c').limit(30).fetch().then((r) => {
      if (!r.success) throw new Error(r.message);
      return r.data;
    }),
    []
  );
  const { data: progress } = useFetch(
    () => sdk.table('progress_entries_c').select(progressFields).orderByDesc('entryDate_c').limit(12).fetch().then((r) => {
      if (!r.success) throw new Error(r.message);
      return r.data;
    }),
    []
  );

  const completed = (workouts ?? []).filter((item) => item.status_c === 'Completed');
  const minutes = completed.reduce((sum, item) => sum + Number(item.duration_c || 0), 0);
  const todayMeals = (meals ?? []).filter((item) => item.logDate_c === new Date().toISOString().slice(0, 10));
  const calories = todayMeals.reduce((sum, item) => sum + Number(item.calories_c || 0), 0);
  const latestWeight = progress?.[0]?.weightKg_c;
  const recent = useMemo(() => (workouts ?? []).slice(0, 4), [workouts]);

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl bg-sidebar px-6 py-8 text-sidebar-foreground md:px-10 md:py-10">
        <div className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full border-[38px] border-primary/20" />
        <div className="pointer-events-none absolute -right-2 -bottom-36 size-72 rounded-full border-[1px] border-highlight/30" />
        <div className="relative max-w-2xl">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-highlight">Your training space</p>
          <h1 className="font-heading text-3xl font-bold leading-tight md:text-5xl">Show up. <span className="text-primary">Get stronger.</span></h1>
          <p className="mt-3 max-w-xl text-sm text-sidebar-foreground/70 md:text-base">Plan your sessions, keep your nutrition in view, and measure progress without the noise.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild className="rounded-full"><Link to="/workouts/new"><ApperIcon name="Plus" size={16} /> Log a workout</Link></Button>
            <Button asChild variant="outline" className="rounded-full border-sidebar-border bg-transparent text-sidebar-foreground hover:bg-sidebar-accent"><Link to="/exercises">Explore exercises</Link></Button>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Sessions completed" value={workoutsLoading ? '—' : completed.length} detail="All recorded sessions" icon="Dumbbell" />
        <Metric label="Training time" value={workoutsLoading ? '—' : `${minutes} min`} detail="Completed workout minutes" icon="Timer" />
        <Metric label="Today's intake" value={calories ? calories.toLocaleString() : '—'} detail="Calories logged today" icon="Apple" />
        <Metric label="Latest weight" value={latestWeight ? `${latestWeight} kg` : '—'} detail="Most recent check-in" icon="Scale" />
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.4fr_0.8fr]">
        <Card className="border-border/70 bg-card shadow-sm">
          <CardContent className="p-5 md:p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div><p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Your activity</p><h2 className="mt-1 font-heading text-xl font-bold">Recent workouts</h2></div>
              <Button asChild variant="ghost" size="sm"><Link to="/workouts">View all <ApperIcon name="ArrowUpRight" size={15} /></Link></Button>
            </div>
            {workoutsLoading ? <div className="space-y-3"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div> : recent.length ? (
              <div className="divide-y divide-border">
                {recent.map((item) => (
                  <Link key={item.Id} to={`/workouts/${item.Id}`} className="flex items-center gap-3 py-3 transition-colors hover:text-primary">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><ApperIcon name={item.focus_c === 'Cardio' ? 'Activity' : 'Dumbbell'} size={18} /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{item.Name}</span><span className="text-xs text-muted-foreground">{item.focus_c} · {item.date_c}</span></span>
                    <span className="text-xs text-muted-foreground">{item.duration_c} min</span>
                    <ApperIcon name="ChevronRight" size={16} className="text-muted-foreground" />
                  </Link>
                ))}
              </div>
            ) : <Empty text="Your first workout is one click away." href="/workouts/new" />}
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card shadow-sm">
          <CardContent className="p-5 md:p-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Quick access</p>
            <h2 className="mt-1 font-heading text-xl font-bold">Keep your rhythm</h2>
            <div className="mt-5 space-y-3">
              <QuickLink to="/nutrition" icon="Apple" title="Nutrition journal" detail="Track meals and macros" />
              <QuickLink to="/progress" icon="TrendingUp" title="Progress check-ins" detail="See your trends over time" />
              <QuickLink to="/exercises" icon="BookOpen" title="Exercise library" detail="Browse movement guides" />
            </div>
          </CardContent>
        </Card>
      </section>
      <p className="text-center text-xs text-muted-foreground">Consistency beats perfection. Rest and recovery are part of training.</p>
    </div>
  );
}

function Metric({ label, value, detail, icon }) {
  return (
    <Card className="border-border/70 bg-card shadow-sm">
      <CardContent className="p-5">
        <div className="flex items-center justify-between"><span className="text-sm text-muted-foreground">{label}</span><span className="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary"><ApperIcon name={icon} size={18} /></span></div>
        <p className="mt-4 font-heading text-3xl font-bold">{value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
      </CardContent>
    </Card>
  );
}

function QuickLink({ to, icon, title, detail }) {
  return <Link to={to} className="flex items-center gap-3 rounded-xl border border-border/70 p-3 transition-colors hover:border-primary/40 hover:bg-accent"><span className="grid size-10 place-items-center rounded-xl bg-muted text-primary"><ApperIcon name={icon} size={18} /></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{title}</span><span className="text-xs text-muted-foreground">{detail}</span></span><ApperIcon name="ArrowUpRight" size={16} className="text-muted-foreground" /></Link>;
}

function Empty({ text, href }) {
  return <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{text}<div className="mt-3"><Button asChild size="sm"><Link to={href}>Get started</Link></Button></div></div>;
}
