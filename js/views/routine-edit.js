import * as db from '../db.js';
import { icon, confirmSheet, toast } from '../ui.js';
import { esc, go } from '../utils.js';
import { pickExercises, chooseVariant } from '../picker.js';
import { VARIATIONS } from '../data/exercises.js';
import { startWorkout } from '../workouts.js';

export default async function routineEdit(el, [id]) {
  const r = await db.get('routines', id);
  let exMap = await db.exerciseMap();
  if (!r) {
    el.innerHTML = '<div class="empty">Esta rutina no existe.<br><br><a class="btn" href="#/routines">Volver</a></div>';
    return;
  }

  let saveTimer = null;
  let deleted = false;
  const save = (now = false) => {
    clearTimeout(saveTimer);
    if (deleted) return Promise.resolve();
    if (now) return db.put('routines', r);
    saveTimer = setTimeout(() => db.put('routines', r), 300);
    return Promise.resolve();
  };

  function render() {
    el.innerHTML = `
      <div class="page-head">
        <a class="icon-btn" href="#/routines" aria-label="Volver">${icon('left')}</a>
        <input class="title-input" data-f="name" value="${esc(r.name)}" aria-label="Nombre de la rutina">
      </div>
      ${r.exercises.length ? `<div class="list">${r.exercises.map((e, i) => `
        <div class="list-item" data-i="${i}">
          <div class="grow"><b>${esc(exMap.get(e.exerciseId)?.name || 'Ejercicio eliminado')}</b>
            <small>${esc([exMap.get(e.exerciseId)?.muscle, exMap.get(e.exerciseId)?.zone].filter(Boolean).join(' · '))}</small>
            ${VARIATIONS[exMap.get(e.exerciseId)?.variation] ? `<button class="vchip ${e.variant ? 'on' : ''}" data-act="variant">${esc(e.variant || `${VARIATIONS[exMap.get(e.exerciseId).variation].label}…`)}</button>` : ''}</div>
          <div class="stepper">
            <button data-act="minus" aria-label="Menos series">−</button>
            <span>${e.sets} serie${e.sets === 1 ? '' : 's'}</span>
            <button data-act="plus" aria-label="Más series">+</button>
          </div>
          <div class="mini-btns">
            <button data-act="up" aria-label="Subir" ${i === 0 ? 'style="visibility:hidden"' : ''}>${icon('up', 18)}</button>
            <button data-act="remove" aria-label="Quitar">${icon('x', 18)}</button>
          </div>
        </div>`).join('')}</div>`
    : '<div class="empty">La rutina está vacía.<br><small>Elige el músculo y después los ejercicios de cada zona.</small></div>'}
      <button class="btn btn-soft btn-block" data-act="add">${icon('plus', 18)} Añadir ejercicios</button>
      <button class="btn btn-primary btn-block" data-act="start" style="margin-top:10px" ${r.exercises.length ? '' : 'disabled'}>${icon('play', 18)} Empezar entrenamiento</button>
      <button class="btn btn-danger-ghost btn-block" data-act="delete" style="margin-top:20px">${icon('trash', 18)} Eliminar rutina</button>
    `;
  }
  render();
  // Rutina recién creada: abre directamente el selector (músculo → ejercicio → variante).
  if (!r.exercises.length) setTimeout(() => el.querySelector('[data-act="add"]')?.click(), 100);

  el.addEventListener('input', (e) => {
    if (e.target.dataset.f === 'name') {
      r.name = e.target.value.trim() || 'Rutina';
      save();
    }
  });

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    const i = b.closest('[data-i]') ? +b.closest('[data-i]').dataset.i : null;
    const item = i != null ? r.exercises[i] : null;

    if (act === 'plus') item.sets = Math.min(item.sets + 1, 10);
    else if (act === 'minus') item.sets = Math.max(item.sets - 1, 1);
    else if (act === 'up') [r.exercises[i - 1], r.exercises[i]] = [r.exercises[i], r.exercises[i - 1]];
    else if (act === 'remove') r.exercises.splice(i, 1);
    else if (act === 'add') {
      const picked = await pickExercises({ title: `Añadir a «${r.name}»` });
      if (!picked.length) return;
      exMap = await db.exerciseMap();
      picked.forEach(({ exerciseId, variant }) => r.exercises.push({ exerciseId, sets: 3, ...(variant ? { variant } : {}) }));
    } else if (act === 'variant') {
      const v = await chooseVariant(exMap.get(item.exerciseId), item.variant);
      if (v === undefined) return;
      if (v) item.variant = v; else delete item.variant;
    } else if (act === 'start') {
      await save(true);
      const { workout, existed } = await startWorkout({ name: r.name, routineId: r.id, exercises: r.exercises });
      if (existed) toast('Ya tienes un entrenamiento en curso');
      return go(`/workout/${workout.id}/edit`);
    } else if (act === 'delete') {
      if (!(await confirmSheet(`¿Eliminar la rutina «${r.name}»? Tus entrenamientos no se borran.`, { ok: 'Eliminar', danger: true }))) return;
      deleted = true;
      clearTimeout(saveTimer);
      await db.del('routines', r.id);
      toast('Rutina eliminada');
      return go('/routines');
    }
    save(true);
    render();
  });

  return async () => {
    clearTimeout(saveTimer);
    if (!deleted) await db.put('routines', r);
  };
}
