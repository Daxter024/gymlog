import * as db from '../db.js';
import { icon } from '../ui.js';
import { esc, go } from '../utils.js';
import { getActive, startWorkout } from '../workouts.js';

export default async function trainView(el) {
  const active = await getActive();
  if (active) {
    location.replace(`#/workout/${active.id}/edit`);
    return;
  }
  const [routines, exMap] = await Promise.all([db.getAll('routines'), db.exerciseMap()]);
  routines.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'es'));

  el.innerHTML = `
    <div class="page-head"><h1>Entrenar</h1></div>
    <button class="btn btn-primary btn-block" data-empty style="min-height:56px;font-size:17px">${icon('plus', 20)} Entrenamiento vacío</button>

    <div class="section-title" style="display:flex;justify-content:space-between;align-items:center">
      <span>Mis rutinas</span><a href="#/routines" style="color:var(--accent-2);text-transform:none;letter-spacing:0">Gestionar</a>
    </div>
    ${routines.length ? routines.map((r) => `
      <div class="card routine-card">
        <h3>${esc(r.name)}</h3>
        <p>${esc(r.exercises.map((e) => exMap.get(e.exerciseId)?.name || '¿?').join(' · ')) || 'Sin ejercicios'}</p>
        <button class="btn btn-soft btn-block btn-sm" data-start="${r.id}" ${r.exercises.length ? '' : 'disabled'}>${icon('play', 16)} Empezar</button>
      </div>`).join('')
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
