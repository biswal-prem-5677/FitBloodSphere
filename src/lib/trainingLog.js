export function parseWorkoutLog(value) {
  if (!value || typeof value !== 'string') return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.map((exercise, exerciseIndex) => ({
        name: String(exercise.name ?? '').trim(),
        sets: Array.isArray(exercise.sets)
          ? exercise.sets.map((set, setIndex) => ({
              id: `exercise-${exerciseIndex}-set-${setIndex}`,
              reps: String(set.reps ?? ''),
              weight: String(set.weight ?? ''),
              rpe: set.rpe == null ? '' : String(set.rpe),
            }))
          : [],
      })).filter((exercise) => exercise.name);
    }
  } catch {
    // Older prototype records used one pipe-separated line per exercise.
  }
  return value.split(/\r?\n/).map((line, exerciseIndex) => {
    const [name, setsText, repsText, weightText] = line.split('|').map((part) => part.trim());
    const setCount = Number(setsText);
    const reps = Number(repsText);
    const weight = Number(weightText);
    if (!name || !Number.isInteger(setCount) || setCount < 1 || !Number.isFinite(reps) || reps < 0 || !Number.isFinite(weight) || weight < 0) return null;
    return {
      name,
      sets: Array.from({ length: Math.min(setCount, 30) }, (_, setIndex) => ({
        id: `legacy-${exerciseIndex}-set-${setIndex}`,
        reps: String(reps),
        weight: String(weight),
        rpe: '',
      })),
    };
  }).filter(Boolean);
}

export function serializeWorkoutLog(exercises) {
  return JSON.stringify(exercises
    .map((exercise) => ({
      name: String(exercise.name ?? '').trim(),
      sets: (exercise.sets ?? []).map((set) => ({
        reps: Number(set.reps),
        weight: Number(set.weight),
        rpe: set.rpe === '' || set.rpe == null ? null : Number(set.rpe),
      })),
    }))
    .filter((exercise) => exercise.name && exercise.sets.length));
}

export function validateWorkoutLog(exercises) {
  for (const [exerciseIndex, exercise] of exercises.entries()) {
    if (!exercise.name.trim()) return `Add a name for exercise ${exerciseIndex + 1}.`;
    if (!exercise.sets.length) return `Add at least one set for ${exercise.name}.`;
    for (const [setIndex, set] of exercise.sets.entries()) {
      const reps = Number(set.reps);
      const weight = Number(set.weight);
      const rpe = set.rpe === '' || set.rpe == null ? null : Number(set.rpe);
      if (!Number.isInteger(reps) || reps < 0) return `Check reps in set ${setIndex + 1} of ${exercise.name}.`;
      if (!Number.isFinite(weight) || weight < 0) return `Check load in set ${setIndex + 1} of ${exercise.name}.`;
      if (rpe != null && (!Number.isFinite(rpe) || rpe < 1 || rpe > 10)) return `RPE for ${exercise.name} must be between 1 and 10.`;
    }
  }
  return null;
}

export function summarizeWorkoutLog(exercises) {
  const sets = exercises.flatMap((exercise) => exercise.sets.map((set) => ({
    exercise: exercise.name,
    reps: Number(set.reps) || 0,
    weight: Number(set.weight) || 0,
    rpe: set.rpe === '' ? null : Number(set.rpe),
  })));
  return {
    exerciseCount: exercises.length,
    setCount: sets.length,
    repCount: sets.reduce((total, set) => total + set.reps, 0),
    volume: sets.reduce((total, set) => total + set.reps * set.weight, 0),
    topLoad: sets.reduce((maximum, set) => Math.max(maximum, set.weight), 0),
  };
}
