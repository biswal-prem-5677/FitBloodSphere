import { parseWorkoutLog } from '@/lib/trainingLog';

export function normalizeExerciseName(name) {
  return String(name ?? '').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

export function estimateOneRepMax(set) {
  const reps = Number(set?.reps);
  const weight = Number(set?.weight);
  if (!Number.isFinite(reps) || !Number.isFinite(weight)) return null;
  if (!Number.isInteger(reps) || reps < 1 || reps > 10 || weight <= 0) return null;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

function validNumber(value) {
  if (value === '' || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function summarizeSets(sets) {
  const validSets = sets.map((set) => ({
    reps: validNumber(set.reps),
    weight: validNumber(set.weight),
    rpe: validNumber(set.rpe),
  })).filter((set) => set.reps !== null && set.reps >= 0 && set.weight !== null && set.weight >= 0);

  const loadedSets = validSets.filter((set) => set.weight > 0);
  const estimatedOneRepMax = loadedSets.reduce((best, set) => {
    const estimate = estimateOneRepMax(set);
    return estimate === null ? best : Math.max(best ?? 0, estimate);
  }, null);

  const topLoad = loadedSets.length
    ? Math.max(...loadedSets.map((set) => set.weight))
    : null;

  const rpeValues = validSets.filter((set) => set.rpe !== null).map((set) => set.rpe);

  return {
    setCount: validSets.length,
    repCount: validSets.reduce((total, set) => total + set.reps, 0),
    volume: Math.round(validSets.reduce((total, set) => total + (set.reps * set.weight), 0) * 10) / 10,
    topLoad,
    estimatedOneRepMax,
    averageRpe: rpeValues.length
      ? Math.round((rpeValues.reduce((total, value) => total + value, 0) / rpeValues.length) * 10) / 10
      : null,
  };
}

export function buildExerciseProgression(workouts = []) {
  const grouped = new Map();

  workouts.forEach((workout, sourceIndex) => {
    if (workout.status_c && workout.status_c !== 'Completed') return;
    if (!workout.date_c) return;

    const workoutExercises = parseWorkoutLog(workout.exerciseLog_c ?? '');
    const groupedInWorkout = new Map();

    workoutExercises.forEach((exercise) => {
      const key = normalizeExerciseName(exercise.name);
      if (!key) return;
      const existing = groupedInWorkout.get(key) ?? { name: exercise.name.trim(), sets: [] };
      existing.sets.push(...exercise.sets);
      groupedInWorkout.set(key, existing);
    });

    groupedInWorkout.forEach((exercise, key) => {
      if (!grouped.has(key)) {
        grouped.set(key, { key, name: exercise.name, sessions: [] });
      }

      grouped.get(key).sessions.push({
        workoutId: workout.Id,
        workoutName: workout.Name || 'Workout',
        date: String(workout.date_c),
        createdOn: String(workout.CreatedOn ?? ''),
        sourceIndex,
        ...summarizeSets(exercise.sets),
      });
    });
  });

  return Array.from(grouped.values()).map((exercise) => {
    const sessions = exercise.sessions
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date)
        || a.createdOn.localeCompare(b.createdOn)
        || a.sourceIndex - b.sourceIndex);

    let bestTopLoad = null;
    let bestEstimatedOneRepMax = null;

    const scoredSessions = sessions.map((session) => {
      const priorBestTopLoad = bestTopLoad;
      const priorBestEstimatedOneRepMax = bestEstimatedOneRepMax;
      const isLoadPersonalRecord = session.topLoad !== null
        && (bestTopLoad === null || session.topLoad > bestTopLoad);
      const isEstimatedOneRepMaxPersonalRecord = session.estimatedOneRepMax !== null
        && (bestEstimatedOneRepMax === null || session.estimatedOneRepMax > bestEstimatedOneRepMax);

      if (session.topLoad !== null) {
        bestTopLoad = Math.max(bestTopLoad ?? 0, session.topLoad);
      }
      if (session.estimatedOneRepMax !== null) {
        bestEstimatedOneRepMax = Math.max(bestEstimatedOneRepMax ?? 0, session.estimatedOneRepMax);
      }

      return {
        ...session,
        priorBestTopLoad,
        priorBestEstimatedOneRepMax,
        isLoadPersonalRecord: priorBestTopLoad !== null && isLoadPersonalRecord,
        isEstimatedOneRepMaxPersonalRecord: priorBestEstimatedOneRepMax !== null && isEstimatedOneRepMaxPersonalRecord,
      };
    });

    const comparableLoadSessions = scoredSessions.filter((session) => session.topLoad !== null);
    const firstLoadedSession = comparableLoadSessions[0] ?? null;
    const latestLoadedSession = comparableLoadSessions.at(-1) ?? null;

    return {
      key: exercise.key,
      name: exercise.name,
      sessions: scoredSessions,
      sessionCount: scoredSessions.length,
      totalSets: scoredSessions.reduce((total, session) => total + session.setCount, 0),
      totalVolume: Math.round(scoredSessions.reduce((total, session) => total + session.volume, 0) * 10) / 10,
      bestTopLoad,
      startingTopLoad: firstLoadedSession?.topLoad ?? null,
      latestTopLoad: latestLoadedSession?.topLoad ?? null,
      loadChange: firstLoadedSession && latestLoadedSession
        ? Math.round((latestLoadedSession.topLoad - firstLoadedSession.topLoad) * 10) / 10
        : null,
      bestEstimatedOneRepMax,
      latestSession: scoredSessions.at(-1) ?? null,
      personalRecordCount: scoredSessions.filter((session) => (
        session.isLoadPersonalRecord || session.isEstimatedOneRepMaxPersonalRecord
      )).length,
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

export function getWorkoutProgressFlags(workouts, workoutId) {
  const flags = {};
  buildExerciseProgression(workouts).forEach((exercise) => {
    const session = exercise.sessions.find((item) => String(item.workoutId) === String(workoutId));
    if (!session) return;
    flags[exercise.key] = {
      isLoadPersonalRecord: session.isLoadPersonalRecord,
      isEstimatedOneRepMaxPersonalRecord: session.isEstimatedOneRepMaxPersonalRecord,
      priorBestTopLoad: session.priorBestTopLoad,
      priorBestEstimatedOneRepMax: session.priorBestEstimatedOneRepMax,
    };
  });
  return flags;
}
