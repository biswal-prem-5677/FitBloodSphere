import { useMemo, useState } from 'react';
import ApperIcon from '@/components/ApperIcon';
import { Input } from '@/components/ui/input';

export const route = { path: '/exercises', layout: 'owner', access: 'authenticated' };
export const nav = { icon: 'BookOpen', label: 'Exercises', section: 'Explore', order: 30 };

const EXERCISES = [
  { name: 'Goblet squat', group: 'Lower body', equipment: 'Dumbbell', level: 'Beginner', cue: 'Keep your chest tall, sit between your hips, and track knees over toes.' },
  { name: 'Push-up', group: 'Upper body', equipment: 'Bodyweight', level: 'Beginner', cue: 'Brace your trunk and keep your body in one straight line.' },
  { name: 'Romanian deadlift', group: 'Lower body', equipment: 'Dumbbell or barbell', level: 'Intermediate', cue: 'Hinge at the hips with a soft knee bend and a neutral spine.' },
  { name: 'Lat pulldown', group: 'Upper body', equipment: 'Cable machine', level: 'Beginner', cue: 'Pull elbows down toward your ribs without leaning far back.' },
  { name: 'Dead bug', group: 'Core', equipment: 'Bodyweight', level: 'Beginner', cue: 'Keep your lower back gently anchored as opposite limbs extend.' },
  { name: 'Split squat', group: 'Lower body', equipment: 'Bodyweight or dumbbells', level: 'Intermediate', cue: 'Use a comfortable stance and lower under control.' },
  { name: 'Dumbbell shoulder press', group: 'Upper body', equipment: 'Dumbbells', level: 'Intermediate', cue: 'Press smoothly without arching your lower back.' },
  { name: 'Bird dog', group: 'Core', equipment: 'Bodyweight', level: 'Beginner', cue: 'Reach long, keep hips level, and avoid rotating.' },
  { name: 'Brisk walk', group: 'Cardio', equipment: 'None', level: 'All levels', cue: 'Choose a pace that raises your breathing while still allowing conversation.' },
  { name: 'Glute bridge', group: 'Lower body', equipment: 'Bodyweight', level: 'Beginner', cue: 'Drive through your feet and finish with hips extended, not a back arch.' },
  { name: 'Incline push-up', group: 'Upper body', equipment: 'Bench or sturdy surface', level: 'Beginner', cue: 'Use a stable elevated surface and lower your chest with control.' },
  { name: 'Side plank', group: 'Core', equipment: 'Bodyweight', level: 'Intermediate', cue: 'Keep shoulders stacked and hips lifted in a straight line.' },
  { name: 'Bench press', group: 'Upper body', equipment: 'Barbell or dumbbells', level: 'Intermediate', cue: 'Keep feet planted, shoulder blades stable, and lower the load under control.' },
  { name: 'One-arm dumbbell row', group: 'Upper body', equipment: 'Dumbbell and bench', level: 'Beginner', cue: 'Keep your torso stable and pull your elbow toward your hip.' },
  { name: 'Overhead press', group: 'Upper body', equipment: 'Barbell or dumbbells', level: 'Intermediate', cue: 'Brace your trunk and press without leaning back.' },
  { name: 'Assisted pull-up', group: 'Upper body', equipment: 'Pull-up bar or machine', level: 'Intermediate', cue: 'Start from a controlled hang and pull your elbows down.' },
  { name: 'Leg press', group: 'Lower body', equipment: 'Leg press machine', level: 'Beginner', cue: 'Use a comfortable range and keep hips supported on the pad.' },
  { name: 'Reverse lunge', group: 'Lower body', equipment: 'Bodyweight or dumbbells', level: 'Beginner', cue: 'Step back with control and keep the front foot stable.' },
  { name: 'Hip thrust', group: 'Lower body', equipment: 'Bench and barbell or dumbbell', level: 'Intermediate', cue: 'Finish by extending the hips without over-arching your back.' },
  { name: 'Calf raise', group: 'Lower body', equipment: 'Bodyweight or machine', level: 'Beginner', cue: 'Move through a comfortable full range with a controlled pause.' },
  { name: 'Plank', group: 'Core', equipment: 'Bodyweight', level: 'Beginner', cue: 'Keep ribs down and hips level while breathing steadily.' },
  { name: 'Pallof press', group: 'Core', equipment: 'Resistance band or cable', level: 'Beginner', cue: 'Resist rotation and keep your torso facing forward.' },
  { name: 'Mountain climber', group: 'Cardio', equipment: 'Bodyweight', level: 'Intermediate', cue: 'Keep shoulders stacked over wrists and use a pace you can control.' },
  { name: 'Cycling', group: 'Cardio', equipment: 'Stationary or outdoor bike', level: 'All levels', cue: 'Set a manageable resistance and maintain a smooth cadence.' },
  { name: 'Jump rope', group: 'Cardio', equipment: 'Skipping rope', level: 'Intermediate', cue: 'Use small relaxed jumps and start with short intervals.' },
];

export default function Exercises() {
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('All');
  const filtered = useMemo(() => EXERCISES.filter((item) => (group === 'All' || item.group === group) && `${item.name} ${item.equipment} ${item.group} ${item.level} ${item.cue}`.toLowerCase().includes(search.toLowerCase())), [search, group]);

  return (
    <div className="space-y-6">
      <div><p className="text-xs font-semibold uppercase tracking-widest text-primary">Movement guide</p><h1 className="mt-1 font-heading text-3xl font-bold">Exercise library</h1><p className="mt-2 text-sm text-muted-foreground">{EXERCISES.length} movements with equipment, level and technique cues. Filter by muscle group or search the full guide.</p></div>
      <div className="relative"><ApperIcon name="Search" size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search movements or equipment..." className="pl-9" /></div>
      <div className="flex flex-wrap gap-2">{['All', 'Upper body', 'Lower body', 'Core', 'Cardio'].map((value) => <button key={value} onClick={() => setGroup(value)} className={`rounded-full border px-4 py-2 text-sm transition-colors ${group === value ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-accent'}`}>{value}</button>)}</div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((item) => <article key={item.name} className="rounded-2xl border border-border bg-card p-5"><div className="flex items-start justify-between gap-3"><span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><ApperIcon name={item.group === 'Cardio' ? 'Activity' : item.group === 'Core' ? 'Target' : 'Dumbbell'} size={20} /></span><span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">{item.level}</span></div><h2 className="mt-4 font-heading text-lg font-semibold">{item.name}</h2><p className="mt-1 text-xs text-muted-foreground">{item.group} · {item.equipment}</p><p className="mt-4 text-sm leading-relaxed text-muted-foreground">{item.cue}</p></article>)}
      </div>
      {!filtered.length && <p className="py-10 text-center text-sm text-muted-foreground">No exercises match that search.</p>}
      <p className="text-xs text-muted-foreground">Start with a comfortable variation, use controlled technique, and stop if you feel sharp pain. Exercise selection should match your ability and any professional guidance you have.</p>
    </div>
  );
}
