// Operaciones de alto nivel sobre entrenamientos.
import * as db from './db.js';
import { uid, todayStr } from './utils.js';
import { validSet } from './stats.js';

export const newSet = () => ({ weight: null, reps: null, done: false });

export async function getActive() {
  const id = await db.getMeta('activeId');
  if (!id) return null;
  const w = await db.get('workouts', id);
  if (!w || w.status !== 'active') {
    await db.delMeta('activeId');
    return null;
  }
  return w;
}

/**
 * Empieza un entrenamiento en curso. Si ya hay uno, lo devuelve sin crear otro.
 * `exercises`: [{exerciseId, sets: número, variant?}]
 */
export async function startWorkout({ name = 'Entrenamiento', routineId = null, exercises = [] } = {}) {
  const active = await getActive();
  if (active) return { workout: active, existed: true };
  const w = {
    id: uid(),
    status: 'active',
    name,
    routineId,
    date: todayStr(),
    startedAt: Date.now(),
    endedAt: null,
    durationMin: null,
    notes: '',
    exercises: exercises.map((e) => ({
      exerciseId: e.exerciseId,
      ...(e.variant ? { variant: e.variant } : {}),
      notes: '',
      sets: Array.from({ length: Math.max(1, e.sets || 1) }, newSet),
    })),
  };
  await db.put('workouts', w);
  await db.setMeta('activeId', w.id);
  return { workout: w, existed: false };
}

/** Crea un entrenamiento ya terminado en una fecha pasada, para registrarlo a posteriori. */
export async function createPastWorkout(date) {
  const w = {
    id: uid(),
    status: 'done',
    name: 'Entrenamiento',
    routineId: null,
    date,
    startedAt: null,
    endedAt: null,
    durationMin: null,
    notes: '',
    exercises: [],
  };
  await db.put('workouts', w);
  return w;
}

/** Quita series sin repeticiones y ejercicios sin series. Modifica `w`. */
export function prune(w) {
  w.exercises = w.exercises
    .map((e) => ({ ...e, sets: e.sets.filter(validSet).map((s) => ({ ...s, done: true })) }))
    .filter((e) => e.sets.length);
  return w;
}

export async function finishWorkout(w) {
  prune(w);
  w.status = 'done';
  w.endedAt = Date.now();
  w.durationMin = Math.max(1, Math.round((w.endedAt - w.startedAt) / 60000));
  await db.put('workouts', w);
  await db.delMeta('activeId');
  return w;
}

export async function deleteWorkout(w) {
  await db.del('workouts', w.id);
  if ((await db.getMeta('activeId')) === w.id) await db.delMeta('activeId');
}

/** Estructura para repetir un entrenamiento o una rutina. */
export const structureOf = (w) => w.exercises.map((e) => ({
  exerciseId: e.exerciseId,
  variant: e.variant || null,
  sets: e.sets.length,
}));
