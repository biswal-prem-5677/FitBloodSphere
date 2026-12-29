import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const makeSet = () => ({ reps: '8', weight: '0', rpe: '' });
const makeExercise = () => ({ name: '', sets: [makeSet()] });

export default function ExerciseSetEditor({ exercises, onChange }) {
  function updateExercise(index, patch) {
    onChange(exercises.map((exercise, current) => current === index ? { ...exercise, ...patch } : exercise));
  }

  function updateSet(exerciseIndex, setIndex, patch) {
    onChange(exercises.map((exercise, currentExercise) => {
      if (currentExercise !== exerciseIndex) return exercise;
      return {
        ...exercise,
        sets: exercise.sets.map((set, currentSet) => currentSet === setIndex ? { ...set, ...patch } : set),
      };
    }));
  }

  function addSet(exerciseIndex) {
    onChange(exercises.map((exercise, index) => index === exerciseIndex
      ? { ...exercise, sets: [...exercise.sets, makeSet()] }
      : exercise));
  }

  function removeSet(exerciseIndex, setIndex) {
    onChange(exercises.map((exercise, index) => index === exerciseIndex
      ? { ...exercise, sets: exercise.sets.filter((_, currentSet) => currentSet !== setIndex) }
      : exercise));
  }

  function addExercise() {
    onChange([...exercises, makeExercise()]);
  }

  function removeExercise(exerciseIndex) {
    onChange(exercises.filter((_, index) => index !== exerciseIndex));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <Label>Exercises and sets</Label>
          <p className="mt-1 text-xs text-muted-foreground">Record each set separately. Weight is in kg; bodyweight movements can use 0.</p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={addExercise}>Add exercise</Button>
      </div>
      {exercises.map((exercise, exerciseIndex) => (
        <section key={exerciseIndex} className="space-y-3 rounded-xl border border-border p-4">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Label htmlFor={`exercise-name-${exerciseIndex}`} className="text-xs text-muted-foreground">Exercise {exerciseIndex + 1}</Label>
              <Input
                id={`exercise-name-${exerciseIndex}`}
                value={exercise.name}
                onChange={(event) => updateExercise(exerciseIndex, { name: event.target.value })}
                placeholder="e.g. Bench press"
              />
            </div>
            <Button type="button" size="sm" variant="ghost" className="mt-5 text-destructive" onClick={() => removeExercise(exerciseIndex)}>Remove</Button>
          </div>
          <div className="hidden grid-cols-[0.45fr_1fr_1fr_0.8fr_auto] gap-2 px-1 text-xs text-muted-foreground sm:grid">
            <span>Set</span><span>Reps</span><span>Load (kg)</span><span>RPE</span><span />
          </div>
          {exercise.sets.map((set, setIndex) => (
            <div key={set.id ?? `${exerciseIndex}-${setIndex}`} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[0.45fr_1fr_1fr_0.8fr_auto]">
              <div className="col-span-2 flex items-center justify-between sm:col-span-1">
                <span className="text-xs font-semibold text-muted-foreground sm:hidden">Set</span>
                <span className="text-sm font-semibold">{setIndex + 1}</span>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground sm:hidden">Reps</Label>
                <Input aria-label={`Set ${setIndex + 1} reps`} type="number" min="0" step="1" value={set.reps} onChange={(event) => updateSet(exerciseIndex, setIndex, { reps: event.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground sm:hidden">Load (kg)</Label>
                <Input aria-label={`Set ${setIndex + 1} load in kilograms`} type="number" min="0" step="0.5" value={set.weight} onChange={(event) => updateSet(exerciseIndex, setIndex, { weight: event.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground sm:hidden">RPE 1–10</Label>
                <Input aria-label={`Set ${setIndex + 1} RPE`} type="number" min="1" max="10" step="0.5" placeholder="—" value={set.rpe} onChange={(event) => updateSet(exerciseIndex, setIndex, { rpe: event.target.value })} />
              </div>
              <Button type="button" size="sm" variant="ghost" className="col-span-2 justify-self-end text-destructive sm:col-span-1" onClick={() => removeSet(exerciseIndex, setIndex)} disabled={exercise.sets.length === 1}>Remove set</Button>
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => addSet(exerciseIndex)}>Add set</Button>
        </section>
      ))}
      {!exercises.length && (
        <div className="rounded-xl border border-dashed border-border p-6 text-center">
          <p className="text-sm text-muted-foreground">No exercises added yet.</p>
          <Button type="button" size="sm" className="mt-3" onClick={addExercise}>Add your first exercise</Button>
        </div>
      )}
    </div>
  );
}
