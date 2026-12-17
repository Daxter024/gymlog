// Cálculos sobre entrenamientos. Una serie cuenta si tiene repeticiones (> 0).

export const validSet = (s) => s && s.reps > 0;

export const hasValidSets = (w) => w.exercises.some((e) => e.sets.some(validSet));

/** Series (los drop sets cuentan como parte de la serie anterior, no como serie nueva). */
export const countSets = (w) => w.exercises.reduce((n, e) => n + e.sets.filter((s) => validSet(s) && !s.drop).length, 0);

/** Unidad del peso de un ejercicio. */
export const unitOf = (ex) => (ex?.perSide ? 'kg/lado' : 'kg');

/** Etiquetas de serie: 1, 2, D, 3… (los drop sets no avanzan el número). */
export function setLabels(sets) {
  let n = 0;
  return sets.map((s) => (s.drop ? 'D' : String(++n)));
}

export const workoutVolume = (w) => w.exercises.reduce(
  (sum, e) => sum + e.sets.filter(validSet).reduce((s, x) => s + (x.weight || 0) * x.reps, 0),
  0,
);

/** 1RM estimado (Epley). */
export function e1rm(weight, reps) {
  if (!weight || !reps) return 0;
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
}

export function durationMin(w) {
  if (w.durationMin != null) return w.durationMin;
  if (w.startedAt && w.endedAt) return Math.max(1, Math.round((w.endedAt - w.startedAt) / 60000));
  return null;
}

/** Orden cronológico: fecha y, dentro del mismo día, hora de inicio. */
export const chrono = (a, b) => (a.date === b.date
  ? (a.startedAt || 0) - (b.startedAt || 0)
  : (a.date < b.date ? -1 : 1));

export const isFinished = (w) => w.status === 'done' && hasValidSets(w);

/** ¿El entrenamiento `a` es anterior a `b`? */
function isBefore(a, b) {
  if (a.date !== b.date) return a.date < b.date;
  return (a.startedAt || 0) < (b.startedAt || Number.MAX_SAFE_INTEGER);
}

/** Series válidas de la última vez que se hizo un ejercicio antes del entrenamiento `w`. */
export function previousSets(all, w, exerciseId) {
  let best = null;
  for (const o of all) {
    if (o.id === w.id || o.status !== 'done' || !isBefore(o, w)) continue;
    const entry = o.exercises.find((e) => e.exerciseId === exerciseId && e.sets.some(validSet));
    if (!entry) continue;
    if (!best || chrono(best.o, o) < 0) best = { o, sets: entry.sets.filter(validSet) };
  }
  return best ? best.sets : [];
}

/**
 * Récords personales: devuelve un Set con claves "workoutId:exIndex:setIndex"
 * de la mejor serie (por 1RM estimado) de cada ejercicio que superó todo lo anterior.
 * La primera vez que se hace un ejercicio no cuenta como récord.
 */
export function computePRs(all) {
  const prs = new Set();
  const maxByEx = new Map();
  for (const w of all.filter(isFinished).sort(chrono)) {
    const bestInWorkout = new Map(); // exId -> {value, key}
    w.exercises.forEach((e, ei) => {
      e.sets.forEach((s, si) => {
        if (!validSet(s)) return;
        const v = e1rm(s.weight, s.reps);
        const cur = bestInWorkout.get(e.exerciseId);
        if (v > 0 && (!cur || v > cur.value)) bestInWorkout.set(e.exerciseId, { value: v, key: `${w.id}:${ei}:${si}` });
      });
    });
    for (const [exId, { value, key }] of bestInWorkout) {
      const prev = maxByEx.get(exId);
      if (prev != null && value > prev + 1e-9) prs.add(key);
      if (prev == null || value > prev) maxByEx.set(exId, value);
    }
  }
  return prs;
}

/** Historial de un ejercicio, una entrada por entrenamiento, en orden cronológico. */
export function exerciseHistory(all, exerciseId) {
  const out = [];
  for (const w of all.filter(isFinished).sort(chrono)) {
    const sets = w.exercises
      .filter((e) => e.exerciseId === exerciseId)
      .flatMap((e) => e.sets.filter(validSet));
    if (!sets.length) continue;
    out.push({
      workout: w,
      sets,
      bestE1rm: Math.max(...sets.map((s) => e1rm(s.weight, s.reps))),
      maxWeight: Math.max(...sets.map((s) => s.weight || 0)),
      maxReps: Math.max(...sets.map((s) => s.reps)),
      volume: sets.reduce((sum, s) => sum + (s.weight || 0) * s.reps, 0),
    });
  }
  return out;
}
