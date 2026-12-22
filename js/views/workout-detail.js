import * as db from '../db.js';
import { icon, confirmSheet, toast } from '../ui.js';
import { esc, fmtDateLong, fmtNum, fmtVolume, fmtMinutes, go } from '../utils.js';
import {
  validSet, workoutVolume, countSets, durationMin, computePRs, e1rm, unitOf, setLabels,
} from '../stats.js';
import { startWorkout, structureOf, deleteWorkout } from '../workouts.js';

export default async function workoutDetail(el, [id]) {
  const [w, all, exMap] = await Promise.all([db.get('workouts', id), db.getAll('workouts'), db.exerciseMap()]);
  if (!w) {
    el.innerHTML = '<div class="empty"><div class="big">🤷</div>Este entrenamiento no existe.<br><br><a class="btn" href="#/">Volver al calendario</a></div>';
    return;
  }
  if (w.status === 'active') {
    location.replace(`#/workout/${w.id}/edit`);
    return;
  }

  const prs = computePRs(all);
  const prCount = [...prs].filter((k) => k.startsWith(`${w.id}:`)).length;
  const dur = durationMin(w);

  const time = w.startedAt
    ? new Date(w.startedAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
    : null;

  el.innerHTML = `
    <div class="page-head">
      <a class="icon-btn" href="#/?m=${w.date.slice(0, 7)}" aria-label="Volver">${icon('left')}</a>
      <div style="flex:1;min-width:0">
        <h1 style="font-size:24px">${esc(w.name || 'Entrenamiento')}</h1>
        <div class="muted small">${fmtDateLong(w.date)}${time ? ` · ${time}` : ''}</div>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><b>${dur ? fmtMinutes(dur) : '—'}</b><span>Duración</span></div>
      <div class="stat"><b>${fmtVolume(workoutVolume(w))}</b><span>Volumen</span></div>
      <div class="stat"><b>${countSets(w)}</b><span>Series</span></div>
    </div>
    ${prCount ? `<div class="card" style="display:flex;gap:12px;align-items:center;background:rgba(250,204,21,.1)">
      <span style="font-size:26px">🏆</span><div><b>${prCount} récord${prCount > 1 ? 's' : ''} personal${prCount > 1 ? 'es' : ''}</b>
      <div class="muted small">Mejor 1RM estimado hasta la fecha</div></div></div>` : ''}

    ${w.exercises.map((e, ei) => {
    const ex = exMap.get(e.exerciseId);
    const labels = setLabels(e.sets.filter(validSet));
    const sets = e.sets.map((s, si) => ({ s, si })).filter(({ s }) => validSet(s));
    if (!sets.length) return '';
    return `<div class="card detail-ex">
        <h3><a href="#/exercise/${esc(e.exerciseId)}">${esc(ex?.name || 'Ejercicio eliminado')}</a>
          ${e.variant ? `<span class="vchip on static">${esc(e.variant)}</span>` : ''}
          <div class="muscle">${esc(ex?.zone || ex?.muscle || '')}</div></h3>
        ${sets.map(({ s, si }, n) => `
          <div class="set-line ${s.drop ? 'drop' : ''}">
            <span class="set-idx">${labels[n]}</span>
            <span class="val">${s.weight ? `${fmtNum(s.weight)} ${unitOf(ex)} × ${s.reps}` : `${s.reps} reps`}${s.drop ? ' <small class="muted">drop set</small>' : ''}</span>
            ${prs.has(`${w.id}:${ei}:${si}`) ? '<span class="pr-badge">PR</span>' : ''}
            ${s.weight && s.reps > 1 ? `<span class="e1rm">1RM ≈ ${fmtNum(e1rm(s.weight, s.reps))}</span>` : ''}
          </div>`).join('')}
        ${e.notes ? `<p class="notes small" style="margin-top:8px">${esc(e.notes)}</p>` : ''}
      </div>`;
  }).join('')}

    ${w.notes ? `<div class="section-title">Notas</div><div class="card"><p class="notes">${esc(w.notes)}</p></div>` : ''}

    <div class="btn-row" style="margin-top:20px">
      <a class="btn" href="#/workout/${w.id}/edit">${icon('edit', 18)} Editar</a>
      <button class="btn btn-soft" data-repeat>${icon('repeat', 18)} Repetir</button>
    </div>
    <button class="btn btn-danger-ghost btn-block" data-delete style="margin-top:8px">${icon('trash', 18)} Eliminar entrenamiento</button>
  `;

  el.querySelector('[data-repeat]').onclick = async () => {
    const { workout, existed } = await startWorkout({
      name: w.name,
      routineId: w.routineId,
      exercises: structureOf(w),
    });
    if (existed) toast('Ya tienes un entrenamiento en curso');
    go(`/workout/${workout.id}/edit`);
  };

  el.querySelector('[data-delete]').onclick = async () => {
    if (!(await confirmSheet('¿Eliminar este entrenamiento? No se puede deshacer.', { ok: 'Eliminar', danger: true }))) return;
    await deleteWorkout(w);
    toast('Entrenamiento eliminado');
    go(`/?m=${w.date.slice(0, 7)}`);
  };
}
