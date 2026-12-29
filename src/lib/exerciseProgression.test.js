import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExerciseProgression,
  estimateOneRepMax,
  getWorkoutProgressFlags,
} from './exerciseProgression.js';

function workout(Id, date_c, exerciseLog_c, extras = {}) {
  return {
    Id,
    Name: 'Strength session',
    date_c,
    status_c: 'Completed',
    exerciseLog_c,
    ...extras,
  };
}

test('builds chronological volume and set-level progression from legacy and structured logs', () => {
  const older = workout('workout-1', '2026-01-01', 'Bench press | 3 | 8 | 40');
  const newer = workout('workout-2', '2026-01-08', JSON.stringify([{
    name: 'Bench press',
    sets: [
      { reps: 8, weight: 42.5, rpe: 7 },
      { reps: 8, weight: 42.5, rpe: 8 },
      { reps: 7, weight: 42.5, rpe: 8 },
    ],
  }]));

  const [bench] = buildExerciseProgression([newer, older]);

  assert.equal(bench.sessionCount, 2);
  assert.equal(bench.sessions[0].workoutId, 'workout-1');
  assert.equal(bench.sessions[0].setCount, 3);
  assert.equal(bench.sessions[0].volume, 960);
  assert.equal(bench.sessions[1].volume, 977.5);
  assert.equal(bench.sessions[1].topLoad, 42.5);
  assert.equal(bench.sessions[1].isLoadPersonalRecord, true);
  assert.equal(bench.startingTopLoad, 40);
  assert.equal(bench.latestTopLoad, 42.5);
  assert.equal(bench.loadChange, 2.5);
});

test('does not mark the first benchmark as a new personal record', () => {
  const records = buildExerciseProgression([
    workout('workout-1', '2026-01-01', 'Squat | 3 | 8 | 60'),
  ]);

  assert.equal(records[0].sessions[0].isLoadPersonalRecord, false);
  assert.equal(records[0].sessions[0].priorBestTopLoad, null);
});

test('normalizes exercise names without merging different movements', () => {
  const records = buildExerciseProgression([
    workout('workout-1', '2026-01-01', 'Bench   Press | 3 | 8 | 40'),
    workout('workout-2', '2026-01-08', 'bench press | 3 | 8 | 42.5'),
    workout('workout-3', '2026-01-15', 'Incline bench press | 3 | 8 | 35'),
  ]);

  assert.equal(records.length, 2);
  assert.equal(records.find((item) => item.name.toLowerCase() === 'bench   press').sessionCount, 2);
});

test('Epley estimates are restricted to loaded sets of one to ten reps', () => {
  assert.equal(estimateOneRepMax({ reps: 8, weight: 40 }), 50.7);
  assert.equal(estimateOneRepMax({ reps: 12, weight: 40 }), null);
  assert.equal(estimateOneRepMax({ reps: 8, weight: 0 }), null);
  assert.equal(estimateOneRepMax({ reps: 0, weight: 40 }), null);
});

test('excludes planned and skipped workouts from progression history', () => {
  const records = buildExerciseProgression([
    workout('workout-1', '2026-01-01', 'Bench press | 3 | 8 | 40'),
    workout('workout-2', '2026-01-08', 'Bench press | 3 | 8 | 100', { status_c: 'Planned' }),
    workout('workout-3', '2026-01-15', 'Bench press | 3 | 8 | 120', { status_c: 'Skipped' }),
  ]);

  assert.equal(records[0].sessionCount, 1);
  assert.equal(records[0].bestTopLoad, 40);
});

test('session flags compare only against sessions that happened earlier', () => {
  const older = workout('older', '2026-01-01', 'Deadlift | 3 | 5 | 80');
  const newer = workout('newer', '2026-01-08', 'Deadlift | 3 | 5 | 100');
  const later = workout('later', '2026-01-15', 'Deadlift | 3 | 5 | 90');

  const oldFlags = getWorkoutProgressFlags([later, newer, older], 'older');
  const newFlags = getWorkoutProgressFlags([later, newer, older], 'newer');
  const laterFlags = getWorkoutProgressFlags([later, newer, older], 'later');

  assert.equal(oldFlags.deadlift.isLoadPersonalRecord, false);
  assert.equal(newFlags.deadlift.isLoadPersonalRecord, true);
  assert.equal(newFlags.deadlift.priorBestTopLoad, 80);
  assert.equal(laterFlags.deadlift.isLoadPersonalRecord, false);
  assert.equal(laterFlags.deadlift.priorBestTopLoad, 100);
});
