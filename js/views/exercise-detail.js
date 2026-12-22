import * as db from '../db.js';
import { MUSCLES, VARIATIONS, zonesOf } from '../data/exercises.js';
import { icon, actionSheet, promptSheet, confirmSheet, toast, openSheet } from '../ui.js';
import {
  esc, fmtNum, fmtDateShort, fmtVolume, parseYmd, MONTHS_SHORT, go,
} from '../utils.js';
import { exerciseHistory, unitOf, trend } from '../stats.js';

const METRICS = [
  { key: 'bestE1rm', label: '1RM estimado', unit: 'kg' },
  { key: 'maxWeight', label: 'Peso máx.', unit: 'kg' },
  { key: 'volume', label: 'Volumen', unit: 'kg' },
  { key: 'maxReps', label: 'Reps máx.', unit: '' },
];

let lastMetric = 'bestE1rm';

export function chartSvg(points, unit) {
  const W = 320;
  const H = 170;
  const P = { l: 36, r: 12, t: 14, b: 24 };
  if (!points.length) return '';
  const vals = points.map((p) => p.v);
  let min = Math.min(...vals);
  let max = Math.max(...vals);
  if (min === max) { min = Math.max(0, min - 1); max += 1; }
  const pad = (max - min) * 0.1;
  min = Math.max(0, min - pad);
  max += pad;
  const x = (i) => (points.length === 1 ? (P.l + W - P.r) / 2 : P.l + (i * (W - P.l - P.r)) / (points.length - 1));
  const y = (v) => P.t + (1 - (v - min) / (max - min)) * (H - P.t - P.b);
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const t = trend(vals);
  const trendLine = points.length > 2
    ? `<line x1="${x(0)}" y1="${y(t(0))}" x2="${x(points.length - 1)}" y2="${y(t(points.length - 1))}" stroke="#FACC15" stroke-width="1.5" stroke-dasharray="5 4" opacity=".8"/>`
    : '';
  const area = `${x(0)},${H - P.b} ${line} ${x(points.length - 1)},${H - P.b}`;
  const grid = [0, 0.5, 1].map((f) => {
    const v = min + (max - min) * f;
    const yy = y(v);
    return `<line x1="${P.l}" x2="${W - P.r}" y1="${yy}" y2="${yy}" stroke="#2A2A35" stroke-dasharray="3 4"/>
      <text class="chart-axis" x="${P.l - 6}" y="${yy + 3}" text-anchor="end">${fmtNum(v, 0)}</text>`;
  }).join('');
  const lbl = (p) => { const d = parseYmd(p.date); return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`; };
  const last = points[points.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfica de progreso">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#7C5CFF" stop-opacity=".35"/><stop offset="1" stop-color="#7C5CFF" stop-opacity="0"/></linearGradient></defs>
    ${grid}
    ${points.length > 1 ? `<polygon points="${area}" fill="url(#g)"/><polyline points="${line}" fill="none" stroke="#9B85FF" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
    ${trendLine}
    ${points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="${i === points.length - 1 ? 4.5 : 3}" fill="${i === points.length - 1 ? '#fff' : '#9B85FF'}"/>`).join('')}
    <text class="chart-axis" x="${P.l}" y="${H - 6}">${lbl(points[0])}</text>
    ${points.length > 1 ? `<text class="chart-axis" x="${W - P.r}" y="${H - 6}" text-anchor="end">${lbl(last)}</text>` : ''}
  </svg>
  <div class="muted small" style="display:flex;justify-content:space-between;margin-top:4px">${points.length > 2 ? '<span><span style="color:#FACC15">- - -</span> tendencia</span>' : '<span></span>'}<span>Último: <b style="color:var(--text)">${fmtNum(last.v)}${unit ? ` ${unit}` : ''}</b></span></div>`;
}

export default async function exerciseDetail(el, [id]) {
  const [ex, all] = await Promise.all([db.get('exercises', id), db.getAll('workouts')]);
  if (!ex) {
    el.innerHTML = '<div class="empty">Este ejercicio no existe.<br><br><a class="btn" href="#/exercises">Volver</a></div>';
    return;
  }
  const hist = exerciseHistory(all, id);
  const bestE1 = hist.length ? Math.max(...hist.map((h) => h.bestE1rm)) : 0;
  const bestW = hist.length ? Math.max(...hist.map((h) => h.maxWeight)) : 0;
  const bodyweight = hist.length && bestW === 0;
  const metrics = bodyweight ? METRICS.filter((m) => m.key === 'maxReps') : METRICS;
  let metric = metrics.find((m) => m.key === lastMetric) || metrics[0];
  const unit = unitOf(ex);
  const unitFor = (m) => (m.unit === 'kg' && m.key !== 'volume' ? unit : m.unit);

  const bestSetText = () => {
    let best = null;
    for (const h of hist) for (const s of h.sets) if (!best || (s.weight || 0) * 1000 + s.reps > (best.weight || 0) * 1000 + best.reps) best = s;
    return best ? (best.weight ? `${fmtNum(best.weight)}×${best.reps}` : `${best.reps}`) : '—';
  };

  el.innerHTML = `
    <div class="page-head">
      <button class="icon-btn" data-back aria-label="Volver">${icon('left')}</button>
      <div style="flex:1;min-width:0"><h1 style="font-size:24px">${esc(ex.name)}</h1><div class="muted small">${esc(ex.muscle)}${ex.zone ? ` · ${esc(ex.zone)}` : ''}${ex.perSide ? ' · peso por lado' : ''}${ex.isCustom ? ' · ejercicio propio' : ''}</div></div>
      <button class="icon-btn" data-menu aria-label="Opciones">${icon('more', 20)}</button>
    </div>
    ${hist.length ? `
      <div class="stats">
        ${bodyweight
    ? `<div class="stat"><b>${Math.max(...hist.map((h) => h.maxReps))}</b><span>Reps máx.</span></div>`
    : `<div class="stat"><b>${fmtNum(bestE1)}</b><span>1RM est. (${unit})</span></div>
           <div class="stat"><b>${bestSetText()}</b><span>Mejor serie</span></div>`}
        <div class="stat"><b>${hist.length}</b><span>Sesiones</span></div>
      </div>
      <div class="card chart-card">
        <div class="chips" style="margin:0 0 10px;padding:0">${metrics.map((m) => `<button class="chip" data-metric="${m.key}">${m.label}</button>`).join('')}</div>
        <div data-chart></div>
      </div>
      <div class="section-title">Historial</div>
      ${[...hist].reverse().map((h) => `
        <a class="card card-link" href="#/workout/${h.workout.id}" style="display:block">
          <div style="display:flex;justify-content:space-between;margin-bottom:6px">
            <b>${fmtDateShort(h.workout.date)}${[...new Set(h.workout.exercises.filter((e) => e.exerciseId === id && e.variant).map((e) => e.variant))].map((v) => ` <span class="vchip on static">${esc(v)}</span>`).join('')}</b><span class="muted small">${esc(h.workout.name || '')}</span></div>
          <div class="num" style="color:var(--muted);font-size:14px">${h.sets.map((s) => `${s.drop ? '↘' : ''}${s.weight ? `${fmtNum(s.weight)}×${s.reps}` : `${s.reps} reps`}`).join(' · ')}</div>
          ${h.volume ? `<div class="small muted" style="margin-top:4px">Volumen ${fmtVolume(h.volume)} · 1RM ≈ ${fmtNum(h.bestE1rm)} kg</div>` : ''}
        </a>`).join('')}`
    : '<div class="empty"><div class="big">📈</div>Todavía no has hecho este ejercicio.<br><small>Cuando lo registres verás aquí tu progreso.</small></div>'}
  `;

  el.querySelector('[data-back]').onclick = () => (history.length > 1 ? history.back() : go('/exercises'));

  const drawChart = () => {
    const c = el.querySelector('[data-chart]');
    if (!c) return;
    el.querySelectorAll('[data-metric]').forEach((b) => b.classList.toggle('on', b.dataset.metric === metric.key));
    c.innerHTML = chartSvg(hist.map((h) => ({ date: h.workout.date, v: h[metric.key] })), unitFor(metric));
  };
  drawChart();
  el.querySelector('.chart-card .chips')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-metric]');
    if (!b) return;
    metric = metrics.find((m) => m.key === b.dataset.metric);
    lastMetric = metric.key;
    drawChart();
  });

  el.querySelector('[data-menu]')?.addEventListener('click', async () => {
    const choice = await actionSheet(ex.name, [
      { label: ex.perSide ? 'Peso total (no por lado)' : 'Apuntar el peso por lado', value: 'side' },
      { label: 'Renombrar', value: 'rename' },
      { label: 'Cambiar músculo y zona', value: 'muscle' },
      { label: `Variante: ${VARIATIONS[ex.variation]?.label || 'ninguna'}`, value: 'variation' },
      ...(ex.isCustom ? [{ label: 'Eliminar ejercicio', value: 'delete', danger: true }] : []),
    ]);
    if (choice === 'side') {
      ex.perSide = !ex.perSide;
      await db.put('exercises', ex);
      toast(ex.perSide ? 'Ahora el peso se apunta por lado' : 'Ahora el peso es el total');
      location.reload();
    } else if (choice === 'rename') {
      const name = await promptSheet('Renombrar ejercicio', { value: ex.name });
      if (name) { ex.name = name; await db.put('exercises', ex); location.reload(); }
    } else if (choice === 'muscle') {
      const muscle = await actionSheet('Músculo', MUSCLES.map((m) => ({ label: m, value: m, primary: m === ex.muscle })));
      if (!muscle) return;
      const zones = zonesOf(muscle);
      const zone = zones.length > 1
        ? await actionSheet(`Zona de ${muscle.toLowerCase()}`, zones.map((z) => ({ label: z, value: z, primary: z === ex.zone })))
        : zones[0];
      if (!zone) return;
      Object.assign(ex, { muscle, zone });
      await db.put('exercises', ex);
      location.reload();
    } else if (choice === 'variation') {
      const v = await actionSheet('¿Qué variante se elige en cada entreno?', [
        { label: 'Ninguna (solo peso)', value: 'none', primary: !ex.variation },
        ...Object.entries(VARIATIONS).map(([k, d]) => ({ label: `${d.label}: ${d.options.join(', ')}`, value: k, primary: k === ex.variation })),
      ]);
      if (!v) return;
      ex.variation = v === 'none' ? null : v; // null = «ninguna» elegida a mano (syncCatalog no la rellena)
      await db.put('exercises', ex);
      location.reload();
    } else if (choice === 'delete') {
      const used = all.some((w) => w.exercises.some((e) => e.exerciseId === ex.id));
      const routines = await db.getAll('routines');
      const inRoutine = routines.some((r) => r.exercises.some((e) => e.exerciseId === ex.id));
      if (used || inRoutine) {
        toast(used ? 'No se puede borrar: aparece en tus entrenamientos' : 'Quítalo antes de tus rutinas');
        return;
      }
      if (!(await confirmSheet(`¿Eliminar «${ex.name}»?`, { ok: 'Eliminar', danger: true }))) return;
      await db.del('exercises', ex.id);
      toast('Ejercicio eliminado');
      go('/exercises');
    }
  });
}
