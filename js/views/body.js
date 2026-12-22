// Peso corporal: gráfica, historial semanal y recordatorio de los lunes.
import { icon, actionSheet, confirmSheet, toast } from '../ui.js';
import { esc, fmtNum, fmtDateShort } from '../utils.js';
import * as db from '../db.js';
import { allEntries, weightSheet, mondayOf, BODY_START } from '../body.js';
import { chartSvg } from './exercise-detail.js';
import * as push from '../push.js';

export default async function bodyView(el, _args, params) {
  const render = async () => {
    const list = await allEntries();
    const week = mondayOf();
    const thisWeek = list.find((e) => e.week === week);
    const last = list[list.length - 1];
    const first = list[0];
    const diff = list.length > 1 ? last.weight - first.weight : null;
    const pst = await push.status();

    el.innerHTML = `
      <div class="page-head">
        <a class="icon-btn" href="#/progress" aria-label="Volver">${icon('left')}</a>
        <h1 style="flex:1">Peso corporal</h1>
      </div>

      <div class="stats">
        <div class="stat"><b>${last ? fmtNum(last.weight) : '—'}</b><span>kg actual</span></div>
        <div class="stat"><b>${diff == null ? '—' : `${diff > 0 ? '+' : ''}${fmtNum(diff)}`}</b><span>kg desde el inicio</span></div>
        <div class="stat"><b>${list.length}</b><span>semana${list.length === 1 ? '' : 's'}</span></div>
      </div>

      <button class="btn ${thisWeek ? 'btn-soft' : 'btn-primary'} btn-block" data-add style="margin:14px 0">
        ${icon(thisWeek ? 'check' : 'plus', 18)} ${thisWeek ? `Esta semana: ${fmtNum(thisWeek.weight)} kg (cambiar)` : 'Apuntar el peso de esta semana'}</button>

      ${list.length ? `<div class="card chart-card">${chartSvg(list.map((e) => ({ date: e.week, v: e.weight })), 'kg')}</div>` : ''}

      <div class="card">
        <p style="margin:0 0 4px"><b>🔔 Recordatorio cada lunes a las 8:00</b></p>
        <p class="muted small" style="margin:0 0 12px">${esc(push.describe(pst))}</p>
        ${pst.state === 'on'
    ? '<div class="btn-row"><button class="btn btn-sm" data-push-test>Probar ahora</button><button class="btn btn-sm btn-ghost" data-push-off>Desactivar</button></div>'
    : pst.state === 'unsupported' || pst.state === 'denied' ? ''
      : '<button class="btn btn-sm btn-primary" data-push-on>Activar notificaciones</button>'}
      </div>

      <div class="section-title">Historial</div>
      ${list.length ? `<div class="list">${[...list].reverse().map((e, i, arr) => {
    const prev = arr[i + 1];
    const d = prev ? e.weight - prev.weight : null;
    return `<button class="list-item" data-week="${e.week}">
          <div class="grow"><b>${fmtNum(e.weight)} kg</b><small>Semana del ${fmtDateShort(e.week)}</small></div>
          ${d != null ? `<span class="pct ${d > 0 ? 'up' : d < 0 ? 'down' : 'flat'}">${d > 0 ? '+' : ''}${fmtNum(d)}</span>` : ''}
        </button>`;
  }).join('')}</div>`
    : `<div class="empty">Aún no hay registros.${week < BODY_START ? `<br><small>El aviso semanal empieza el lunes ${fmtDateShort(BODY_START)}.</small>` : ''}</div>`}
    `;
  };
  await render();

  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-add]')) {
      const cur = await db.get('body', mondayOf());
      if (await weightSheet(mondayOf(), cur?.weight)) render();
      return;
    }
    const row = e.target.closest('[data-week]');
    if (row) {
      const cur = await db.get('body', row.dataset.week);
      const act = await actionSheet(`Semana del ${fmtDateShort(row.dataset.week)}`, [
        { label: 'Cambiar peso', value: 'edit', primary: true },
        { label: 'Eliminar', value: 'del', danger: true },
      ]);
      if (act === 'edit' && (await weightSheet(row.dataset.week, cur?.weight))) render();
      if (act === 'del' && (await confirmSheet('¿Eliminar este registro?', { ok: 'Eliminar', danger: true }))) {
        await db.del('body', row.dataset.week);
        render();
      }
      return;
    }
    const btn = e.target.closest('[data-push-on],[data-push-off],[data-push-test]');
    if (!btn) return;
    btn.disabled = true;
    try {
      if (btn.matches('[data-push-on]')) { await push.enable(); toast('Notificaciones activadas'); }
      if (btn.matches('[data-push-off]')) { await push.disable(); toast('Notificaciones desactivadas'); }
      if (btn.matches('[data-push-test]')) { await push.test(); }
    } catch (err) {
      toast(err.message);
    }
    render();
  });

  // Desde la notificación: #/body?add=1 abre directamente la hoja.
  if (params.get('add')) {
    history.replaceState(null, '', '#/body');
    setTimeout(async () => {
      const cur = await db.get('body', mondayOf());
      if (await weightSheet(mondayOf(), cur?.weight)) render();
    }, 150);
  }
}
