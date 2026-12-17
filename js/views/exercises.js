import * as db from '../db.js';
import { MUSCLES } from '../data/exercises.js';
import { icon } from '../ui.js';
import { esc, norm, go } from '../utils.js';
import { isFinished } from '../stats.js';
import { createExerciseSheet } from '../picker.js';

let lastMuscle = null; // recordar el filtro mientras la app esté abierta

export default async function exercisesView(el) {
  const [exercises, workouts] = await Promise.all([db.getAll('exercises'), db.getAll('workouts')]);
  const sessions = new Map();
  for (const w of workouts.filter(isFinished)) {
    for (const id of new Set(w.exercises.map((e) => e.exerciseId))) sessions.set(id, (sessions.get(id) || 0) + 1);
  }
  exercises.sort((a, b) => (sessions.get(b.id) || 0) - (sessions.get(a.id) || 0) || a.name.localeCompare(b.name, 'es'));

  el.innerHTML = `
    <div class="page-head">
      <a class="icon-btn" href="#/progress" aria-label="Volver a Progreso">${icon('left')}</a>
      <h1>Ejercicios</h1>
      <button class="btn btn-sm" data-new>${icon('plus', 18)} Nuevo</button>
    </div>
    <label class="search">${icon('search', 20)}<input type="search" placeholder="Buscar ejercicio" autocomplete="off"></label>
    <div class="chips"><button class="chip" data-m="">Todos</button>${MUSCLES.map((m) => `<button class="chip" data-m="${m}">${m}</button>`).join('')}</div>
    <div class="list" data-list></div>
  `;

  const listEl = el.querySelector('[data-list]');
  let query = '';
  const draw = () => {
    const q = norm(query);
    const items = exercises.filter((e) => (!lastMuscle || e.muscle === lastMuscle) && (!q || norm(e.name).includes(q)));
    el.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', (c.dataset.m || null) === lastMuscle));
    listEl.innerHTML = items.length ? items.map((e) => {
      const n = sessions.get(e.id) || 0;
      return `<a class="list-item" href="#/exercise/${esc(e.id)}">
        <div class="grow"><b>${esc(e.name)}</b><small>${esc(e.muscle)}${n ? ` · ${n} sesión${n > 1 ? 'es' : ''}` : ''}${e.isCustom ? ' · propio' : ''}</small></div>
        <span class="chev">${icon('right', 18)}</span></a>`;
    }).join('') : '<div class="empty">Sin resultados.</div>';
  };
  draw();

  el.querySelector('input[type=search]').addEventListener('input', (e) => { query = e.target.value; draw(); });
  el.querySelector('.chips').addEventListener('click', (e) => {
    const c = e.target.closest('[data-m]');
    if (!c) return;
    lastMuscle = c.dataset.m || null;
    draw();
  });
  el.querySelector('[data-new]').onclick = async () => {
    const ex = await createExerciseSheet();
    if (ex) go(`/exercise/${ex.id}`);
  };
}
