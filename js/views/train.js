import * as db from '../db.js';
import { icon } from '../ui.js';
import { esc, go, norm, parseYmd, todayStr } from '../utils.js';
import { getActive, startWorkout } from '../workouts.js';
import { isFinished } from '../stats.js';

const DAY = 86400000;
const daysAgo = (date) => Math.round((parseYmd(todayStr()) - parseYmd(date)) / DAY);

/** Un entrenamiento «es» de una rutina si se empezó desde ella o tiene su mismo nombre (histórico importado). */
const fromRoutine = (w, r) => w.routineId === r.id || (!w.routineId && norm(w.name || '') === norm(r.name));

/**
 * Rutina «de la semana pasada»: la hecha hace 7 días (mismo día de la semana);
 * si ese día no hubo, la de hace 6 u 8 días.
 */
export function lastWeekRoutine(routines, workouts) {
  for (const d of [7, 6, 8]) {
    const ws = workouts.filter((w) => daysAgo(w.date) === d);
    for (const w of ws) {
      const r = routines.find((x) => fromRoutine(w, x));
      if (r) return r;
    }
  }
  return null;
}

const ago = (n) => (n === 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`);

export default async function trainView(el) {
  const active = await getActive();
  if (active) {
    location.replace(`#/workout/${active.id}/edit`);
    return;
  }
  const [routines, exMap, all] = await Promise.all([db.getAll('routines'), db.exerciseMap(), db.getAll('workouts')]);
  const done = all.filter(isFinished);
  routines.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'es'));
  const lastWeek = lastWeekRoutine(routines, done);
  if (lastWeek) routines.splice(routines.indexOf(lastWeek), 1), routines.unshift(lastWeek);

  const lastDone = (r) => done.filter((w) => fromRoutine(w, r)).reduce((m, w) => (!m || w.date > m ? w.date : m), null);
  const muscles = (r) => [...new Set(r.exercises.map((e) => exMap.get(e.exerciseId)?.muscle).filter(Boolean))];
  const exLine = (e) => {
    const ex = exMap.get(e.exerciseId);
    return `${ex?.name || '¿?'}${e.variant ? ` (${e.variant})` : ''}`;
  };

  el.innerHTML = `
    <div class="page-head"><h1>Entrenar</h1></div>
    <button class="btn btn-primary btn-block" data-empty style="min-height:56px;font-size:17px">${icon('plus', 20)} Entrenamiento vacío</button>

    <div class="section-title" style="display:flex;justify-content:space-between;align-items:center">
      <span>Mis rutinas</span><a href="#/routines" style="color:var(--accent-2);text-transform:none;letter-spacing:0">Gestionar</a>
    </div>
    ${routines.length ? routines.map((r) => {
    const last = lastDone(r);
    return `
      <div class="card routine-card ${r === lastWeek ? 'is-last-week' : ''}">
        <div class="routine-top">
          <h3>${esc(r.name)}</h3>
          ${r === lastWeek ? '<span class="pr-badge">SEMANA PASADA</span>' : ''}
        </div>
        ${muscles(r).length ? `<div class="routine-muscles">${muscles(r).map((m) => `<span>${esc(m)}</span>`).join('')}${last ? `<small>· ${ago(daysAgo(last))}</small>` : ''}</div>` : ''}
        <p>${esc(r.exercises.map(exLine).join(' · ')) || 'Sin ejercicios'}</p>
        <button class="btn ${r === lastWeek ? 'btn-primary' : 'btn-soft'} btn-block btn-sm" data-start="${r.id}" ${r.exercises.length ? '' : 'disabled'}>${icon('play', 16)} Empezar</button>
      </div>`;
  }).join('')
    : `<div class="card empty" style="padding:24px">Aún no tienes rutinas.<br><br><a class="btn btn-sm" href="#/routines?new=1">${icon('plus', 16)} Crear rutina</a></div>`}
  `;

  el.querySelector('[data-empty]').onclick = async () => {
    const { workout } = await startWorkout();
    go(`/workout/${workout.id}/edit`);
  };
  el.querySelectorAll('[data-start]').forEach((b) => {
    b.onclick = async () => {
      const r = routines.find((x) => x.id === b.dataset.start);
      const { workout } = await startWorkout({ name: r.name, routineId: r.id, exercises: r.exercises });
      go(`/workout/${workout.id}/edit`);
    };
  });
}
