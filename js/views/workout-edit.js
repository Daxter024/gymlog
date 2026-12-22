// Editor de entrenamientos: sirve para el entrenamiento en curso y para editar uno pasado.
import * as db from '../db.js';
import { icon, confirmSheet, actionSheet, toast } from '../ui.js';
import {
  esc, fmtDateLong, fmtElapsed, fmtNum, parseNum, todayStr, go,
} from '../utils.js';
import {
  previousSets, hasValidSets, validSet, unitOf, setLabels,
} from '../stats.js';
import {
  newSet, finishWorkout, deleteWorkout, prune,
} from '../workouts.js';
import { pickExercises, chooseVariant } from '../picker.js';
import { VARIATIONS } from '../data/exercises.js';
import { startRest, stop as stopRest } from '../rest.js';

export default async function workoutEdit(el, [id]) {
  const [w, all, restSeconds] = await Promise.all([
    db.get('workouts', id), db.getAll('workouts'), db.getMeta('restSeconds', 90),
  ]);
  let exMap = await db.exerciseMap();
  if (!w) {
    el.innerHTML = '<div class="empty"><div class="big">🤷</div>Este entrenamiento no existe.<br><br><a class="btn" href="#/">Volver al calendario</a></div>';
    return;
  }

  const isActive = w.status === 'active';
  let gone = false; // eliminado o terminado: no volver a guardar

  // ---- Guardado automático ----
  let saveTimer = null;
  let dirty = false;
  const flush = async () => {
    clearTimeout(saveTimer);
    if (dirty && !gone) {
      dirty = false;
      await db.put('workouts', w);
    }
  };
  const save = () => {
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 300);
  };

  // Guardar al instante si la app pasa a segundo plano (p. ej. bloquear el móvil).
  const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
  document.addEventListener('visibilitychange', onHide);

  // ---- "Anterior" ----
  const prevCache = new Map();
  const prevFor = (exId, variant = null) => {
    const key = `${exId}|${variant || ''}`;
    if (!prevCache.has(key)) prevCache.set(key, previousSets(all, w, exId, variant));
    return prevCache.get(key);
  };
  const prevText = (p) => (p ? (p.weight ? `${fmtNum(p.weight)}×${p.reps}` : `${p.reps} reps`) : '—');

  // ---- Render ----
  const header = () => (isActive
    ? `<div class="editor-head">
        <div class="row">
          <input class="title-input" data-f="name" value="${esc(w.name)}" aria-label="Nombre del entrenamiento">
          <button class="btn btn-primary btn-sm" data-act="finish">Terminar</button>
        </div>
        <div class="meta-line">${icon('clock', 15)}<span class="timer" data-elapsed>${fmtElapsed(Date.now() - w.startedAt)}</span><span>·</span><span>${fmtDateLong(w.date)}</span></div>
      </div>`
    : `<div class="editor-head">
        <div class="row">
          <button class="icon-btn" data-act="done" aria-label="Volver">${icon('left')}</button>
          <h2 style="flex:1">${hasValidSets(w) ? 'Editar' : 'Registrar'} entrenamiento</h2>
          <button class="btn btn-primary btn-sm" data-act="done">Listo</button>
        </div>
      </div>
      <label class="field"><span>Nombre</span><input class="input" data-f="name" value="${esc(w.name)}"></label>
      <div class="fields-2">
        <label class="field"><span>Fecha</span><input class="input" type="date" data-f="date" value="${w.date}" max="${todayStr()}"></label>
        <label class="field"><span>Duración (min)</span><input class="input" data-f="durationMin" inputmode="numeric" value="${w.durationMin ?? ''}" placeholder="—"></label>
      </div>`);

  const setRow = (e, ei, s, si, label) => {
    const p = prevFor(e.exerciseId, e.variant)[si];
    return `<tr data-si="${si}" class="${isActive && s.done ? 'done' : ''}">
      <td class="c-idx ${s.drop ? 'is-drop' : ''}" ${si > 0 ? 'data-act="toggle-drop"' : ''} title="${si > 0 ? 'Tocar para marcar o quitar drop set' : ''}">${label}</td>
      <td class="c-prev">${prevText(p)}</td>
      <td class="c-in"><input class="set-input" data-f="weight" inputmode="decimal" value="${s.weight != null ? String(s.weight).replace('.', ',') : ''}" placeholder="${p?.weight ? fmtNum(p.weight) : 'kg'}" aria-label="Peso"></td>
      <td class="c-in"><input class="set-input" data-f="reps" inputmode="numeric" value="${s.reps ?? ''}" placeholder="${p?.reps ?? 'reps'}" aria-label="Repeticiones"></td>
      <td class="c-act">${isActive
    ? `<button class="check-btn" data-act="check" aria-label="Completar serie">${icon('check', 18)}</button>`
    : `<button class="del-btn" data-act="del-set" aria-label="Borrar serie">${icon('x', 18)}</button>`}</td>
    </tr>`;
  };

  const exCard = (e, ei) => {
    const ex = exMap.get(e.exerciseId);
    const labels = setLabels(e.sets);
    return `<div class="card ex-card" data-ei="${ei}">
      <div class="ex-top">
        <div class="ex-name"><a href="#/exercise/${esc(e.exerciseId)}">${esc(ex?.name || 'Ejercicio eliminado')}</a>
          <small>${esc(ex?.zone || ex?.muscle || '')}</small>
          ${VARIATIONS[ex?.variation] ? `<button class="vchip ${e.variant ? 'on' : ''}" data-act="variant">${esc(e.variant || `${VARIATIONS[ex.variation].label}…`)}</button>` : ''}</div>
        <button class="icon-btn" data-act="ex-menu" aria-label="Opciones del ejercicio">${icon('more', 18)}</button>
      </div>
      <table class="sets">
        <thead><tr><th>Serie</th><th>Anterior</th><th>${unitOf(ex)}</th><th>Reps</th><th></th></tr></thead>
        <tbody>${e.sets.map((s, si) => setRow(e, ei, s, si, labels[si])).join('')}</tbody>
      </table>
      <button class="add-set" data-act="add-set">+ Añadir serie</button>
      <input class="ex-notes" data-f="notes" value="${esc(e.notes || '')}" placeholder="Añadir nota…">
    </div>`;
  };

  function render() {
    el.innerHTML = `
      ${header()}
      ${w.exercises.length ? w.exercises.map(exCard).join('') : '<div class="empty"><div class="big">💪</div>Añade tu primer ejercicio.</div>'}
      <button class="btn btn-soft btn-block" data-act="add-ex" style="margin:4px 0 16px">${icon('plus', 18)} Añadir ejercicio</button>
      <label class="field"><span>Notas del entrenamiento</span>
        <textarea class="input" data-f="notes" placeholder="¿Cómo te has sentido?">${esc(w.notes || '')}</textarea></label>
      <button class="btn btn-danger-ghost btn-block" data-act="${isActive ? 'discard' : 'delete'}" style="margin-top:8px">
        ${icon('trash', 18)} ${isActive ? 'Descartar entrenamiento' : 'Eliminar entrenamiento'}</button>
    `;
  }
  render();

  // ---- Temporizador de la sesión ----
  const tick = isActive ? setInterval(() => {
    const t = el.querySelector('[data-elapsed]');
    if (t) t.textContent = fmtElapsed(Date.now() - w.startedAt);
  }, 1000) : null;

  // ---- Entradas de texto ----
  el.addEventListener('input', (ev) => {
    const t = ev.target;
    const f = t.dataset.f;
    if (!f) return;
    const card = t.closest('[data-ei]');
    const row = t.closest('[data-si]');
    if (row) {
      const set = w.exercises[card.dataset.ei].sets[row.dataset.si];
      set[f] = f === 'reps' ? (parseNum(t.value) == null ? null : Math.round(parseNum(t.value))) : parseNum(t.value);
    } else if (card) {
      w.exercises[card.dataset.ei][f] = t.value;
    } else if (f === 'durationMin') {
      const n = parseNum(t.value);
      w.durationMin = n == null ? null : Math.round(n);
    } else if (f === 'date') {
      if (!t.value) return;
      w.date = t.value;
    } else {
      w[f] = t.value;
    }
    save();
  });

  // ---- Acciones ----
  el.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    const card = b.closest('[data-ei]');
    const ei = card ? +card.dataset.ei : null;
    const e = ei != null ? w.exercises[ei] : null;
    const si = b.closest('[data-si]') ? +b.closest('[data-si]').dataset.si : null;

    if (act === 'check') {
      const s = e.sets[si];
      if (!s.done) {
        const p = prevFor(e.exerciseId, e.variant)[si];
        if (s.weight == null && p?.weight) s.weight = p.weight;
        if (s.reps == null && p?.reps) s.reps = p.reps;
        if (!validSet(s)) {
          toast('Introduce las repeticiones');
          el.querySelector(`[data-ei="${ei}"] [data-si="${si}"] [data-f="reps"]`)?.focus();
          return;
        }
        s.done = true;
        navigator.vibrate?.(20);
        if (!s.drop) startRest(restSeconds);
      } else {
        s.done = false;
      }
      save();
      render();
    } else if (act === 'toggle-drop') {
      e.sets[si].drop = !e.sets[si].drop;
      save();
      render();
    } else if (act === 'add-set') {
      const last = e.sets[e.sets.length - 1];
      e.sets.push(last && !isActive ? { ...newSet(), weight: last.weight } : newSet());
      save();
      render();
    } else if (act === 'del-set') {
      e.sets.splice(si, 1);
      save();
      render();
    } else if (act === 'ex-menu') {
      const exName = exMap.get(e.exerciseId)?.name || 'Ejercicio';
      const choice = await actionSheet(exName, [
        { label: 'Añadir drop set', value: 'drop' },
        ...(e.sets.length > 1 && isActive ? [{ label: 'Borrar última serie', value: 'pop' }] : []),
        ...(ei > 0 ? [{ label: 'Mover arriba', value: 'up' }] : []),
        ...(ei < w.exercises.length - 1 ? [{ label: 'Mover abajo', value: 'down' }] : []),
        { label: 'Ver historial', value: 'history' },
        { label: 'Quitar ejercicio', value: 'remove', danger: true },
      ]);
      if (!choice) return;
      if (choice === 'history') return go(`/exercise/${e.exerciseId}`);
      if (choice === 'pop') e.sets.pop();
      if (choice === 'drop') e.sets.push({ ...newSet(), drop: true });
      if (choice === 'up') [w.exercises[ei - 1], w.exercises[ei]] = [w.exercises[ei], w.exercises[ei - 1]];
      if (choice === 'down') [w.exercises[ei + 1], w.exercises[ei]] = [w.exercises[ei], w.exercises[ei + 1]];
      if (choice === 'remove') {
        if (e.sets.some(validSet) && !(await confirmSheet(`¿Quitar «${exName}» y sus series?`, { ok: 'Quitar', danger: true }))) return;
        w.exercises.splice(ei, 1);
      }
      save();
      render();
    } else if (act === 'add-ex') {
      const picked = await pickExercises();
      if (!picked.length) return;
      exMap = await db.exerciseMap();
      for (const { exerciseId, variant } of picked) {
        const n = prevFor(exerciseId, variant).length || 3;
        w.exercises.push({
          exerciseId, ...(variant ? { variant } : {}), notes: '', sets: Array.from({ length: n }, newSet),
        });
      }
      save();
      render();
      el.querySelectorAll('.ex-card')[w.exercises.length - picked.length]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (act === 'variant') {
      const v = await chooseVariant(exMap.get(e.exerciseId), e.variant);
      if (v === undefined) return;
      if (v) e.variant = v; else delete e.variant;
      save();
      render();
    } else if (act === 'finish') {
      await finish();
    } else if (act === 'done') {
      await flush();
      go(hasValidSets(w) ? `/workout/${w.id}` : `/?m=${w.date.slice(0, 7)}`);
    } else if (act === 'discard' || act === 'delete') {
      const msg = act === 'discard'
        ? '¿Descartar el entrenamiento en curso? Se perderán las series.'
        : '¿Eliminar este entrenamiento? No se puede deshacer.';
      if (!(await confirmSheet(msg, { ok: act === 'discard' ? 'Descartar' : 'Eliminar', danger: true }))) return;
      gone = true;
      stopRest();
      await deleteWorkout(w);
      toast(act === 'discard' ? 'Entrenamiento descartado' : 'Entrenamiento eliminado');
      go(`/?m=${w.date.slice(0, 7)}`);
    }
  });

  async function finish() {
    const pending = w.exercises.reduce((n, e) => n + e.sets.filter((s) => !validSet(s)).length, 0);
    if (!hasValidSets(w)) {
      if (await confirmSheet('No has registrado ninguna serie. ¿Descartar el entrenamiento?', { ok: 'Descartar', danger: true })) {
        gone = true;
        stopRest();
        await deleteWorkout(w);
        go('/');
      }
      return;
    }
    if (pending && !(await confirmSheet(`Hay ${pending} serie${pending > 1 ? 's' : ''} vacía${pending > 1 ? 's' : ''} que no se guardarán. ¿Terminar?`, { ok: 'Terminar' }))) return;
    gone = true;
    clearTimeout(saveTimer);
    stopRest();
    await finishWorkout(w);
    toast('¡Entrenamiento guardado! 💪');
    go(`/workout/${w.id}`);
  }

  // ---- Al salir de la pantalla ----
  return async () => {
    if (tick) clearInterval(tick);
    document.removeEventListener('visibilitychange', onHide);
    await flush();
    if (gone || isActive) return;
    // Entrenamiento pasado: limpiar series vacías y borrar si no queda nada.
    const fresh = await db.get('workouts', w.id);
    if (!fresh) return;
    prune(fresh);
    if (fresh.exercises.length) await db.put('workouts', fresh);
    else await db.del('workouts', fresh.id);
  };
}
