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
export function previousSets(all, w, exerciseId, variant = null) {
  let best = null;
  let bestSame = null;
  for (const o of all) {
    if (o.id === w.id || o.status !== 'done' || !isBefore(o, w)) continue;
    for (const entry of o.exercises) {
      if (entry.exerciseId !== exerciseId || !entry.sets.some(validSet)) continue;
      const cand = { o, sets: entry.sets.filter(validSet) };
      if (!best || chrono(best.o, o) < 0) best = cand;
      if (variant && entry.variant === variant && (!bestSame || chrono(bestSame.o, o) < 0)) bestSame = cand;
    }
  }
  // Con variante (p. ej. «30°») se prefiere la última vez con esa misma variante.
  return (bestSame || best)?.sets || [];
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
        if (!validSet(s) || s.drop) return;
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
    // Las métricas de fuerza usan solo las series principales: los drop sets van fatigados.
    const main = sets.filter((s) => !s.drop);
    if (!main.length) continue;
    const bestSet = main.reduce((b, s) => (e1rm(s.weight, s.reps) > e1rm(b.weight, b.reps)
      || (!s.weight && !b.weight && s.reps > b.reps) ? s : b), main[0]);
    out.push({
      workout: w,
      sets,
      bestSet,
      bestE1rm: e1rm(bestSet.weight, bestSet.reps),
      maxWeight: Math.max(...main.map((s) => s.weight || 0)),
      maxReps: Math.max(...main.map((s) => s.reps)),
      volume: sets.reduce((sum, s) => sum + (s.weight || 0) * s.reps, 0),
    });
  }
  return out;
}

/**
 * Progreso de un ejercicio a partir de su historial (exerciseHistory).
 * Métrica: 1RM estimado de la mejor serie (o repeticiones máximas si es sin peso).
 * El % compara la media de las primeras sesiones con la de las últimas (3 y 3 si hay ≥ 6),
 * para que un día bueno o malo suelto no lo distorsione.
 */
export function progressOf(hist) {
  const bodyweight = hist.every((h) => !h.maxWeight);
  const key = bodyweight ? 'maxReps' : 'bestE1rm';
  const values = hist.map((h) => h[key]);
  const n = values.length;
  const k = n >= 6 ? 3 : Math.max(1, Math.floor(n / 2));
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const start = avg(values.slice(0, k));
  const end = avg(values.slice(-k));
  const pct = start ? (end / start - 1) * 100 : 0;
  return {
    key, bodyweight, values, pct, first: hist[0], last: hist[n - 1],
  };
}

/** Recta de regresión (mínimos cuadrados) sobre los índices: devuelve f(i). */
export function trend(values) {
  const n = values.length;
  if (n < 2) return () => values[0];
  const mx = (n - 1) / 2;
  const my = values.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let den = 0;
  values.forEach((v, i) => { num += (i - mx) * (v - my); den += (i - mx) ** 2; });
  const b = den ? num / den : 0;
  return (i) => my + b * (i - mx);
}
