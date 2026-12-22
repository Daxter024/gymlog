import * as db from '../db.js';
import { icon, promptSheet } from '../ui.js';
import { esc, uid, go } from '../utils.js';

async function createRoutine() {
  const name = await promptSheet('Nueva rutina', { placeholder: 'Ej.: Pecho, Espalda y bíceps, Pierna…', ok: 'Crear' });
  if (!name) return;
  const all = await db.getAll('routines');
  const r = { id: uid(), name, exercises: [], order: all.length };
  await db.put('routines', r);
  go(`/routine/${r.id}`);
}

export default async function routinesView(el, _args, params) {
  const [routines, exMap] = await Promise.all([db.getAll('routines'), db.exerciseMap()]);
  routines.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'es'));

  el.innerHTML = `
    <div class="page-head">
      <h1>Rutinas</h1>
      <button class="btn btn-primary btn-sm" data-new>${icon('plus', 18)} Nueva</button>
    </div>
    ${routines.length ? `<div class="list">${routines.map((r) => `
      <a class="list-item" href="#/routine/${r.id}">
        <div class="grow"><b>${esc(r.name)}</b>
          <small>${r.exercises.length} ejercicio${r.exercises.length === 1 ? '' : 's'} · ${esc([...new Set(r.exercises.map((e) => exMap.get(e.exerciseId)?.muscle).filter(Boolean))].join(', ') || 'vacía')}</small></div>
        <span class="chev">${icon('right', 18)}</span>
      </a>`).join('')}</div>`
    : '<div class="empty"><div class="big">📋</div>Crea rutinas para empezar tus entrenamientos con un toque.</div>'}
  `;
  el.querySelector('[data-new]').onclick = createRoutine;
  if (params.get('new')) {
    history.replaceState(null, '', '#/routines');
    createRoutine();
  }
}
