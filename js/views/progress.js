// Progreso: ejercicios repetidos en el año y su evolución del 1RM estimado de la mejor serie.
import * as db from '../db.js';
import { MUSCLES } from '../data/exercises.js';
import { icon } from '../ui.js';
import { esc, fmtNum, fmtDateShort } from '../utils.js';
import {
  exerciseHistory, progressOf, trend,
} from '../stats.js';

const STALL = 1; // ±1 % se considera estancado
let lastMuscle = null;

function sparkline(values) {
  const W = 96;
  const H = 34;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i) => (values.length === 1 ? W / 2 : 2 + (i * (W - 4)) / (values.length - 1));
  const y = (v) => H - 3 - ((v - min) / span) * (H - 6);
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const t = trend(values);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <polyline points="${pts}" fill="none" stroke="#9B85FF" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
    ${values.length > 2 ? `<line x1="${x(0)}" y1="${y(t(0))}" x2="${x(values.length - 1)}" y2="${y(t(values.length - 1))}" stroke="#FACC15" stroke-width="1" stroke-dasharray="3 3" opacity=".7"/>` : ''}
    <circle cx="${x(values.length - 1)}" cy="${y(values[values.length - 1])}" r="2.6" fill="#fff"/>
  </svg>`;
}

const setText = (s, ex) => (s.weight ? `${fmtNum(s.weight)}${ex?.perSide ? 'L' : ''}×${s.reps}` : `${s.reps} reps`);

export default async function progressView(el, _args, params) {
  const now = new Date();
  const yp = params.get('y');
  const y = yp && /^\d{4}$/.test(yp) ? +yp : now.getFullYear();

  const [all, exMap, body] = await Promise.all([db.getAll('workouts'), db.exerciseMap(), db.getAll('body')]);
  body.sort((a, b) => a.week.localeCompare(b.week));
  const lastBody = body[body.length - 1];
  const bodyCard = `<a class="card body-card" href="#/body">
      <div class="grow"><b>⚖️ Peso corporal</b>
        <small>${lastBody ? `${fmtNum(lastBody.weight)} kg · semana del ${fmtDateShort(lastBody.week)}` : 'Apunta tu peso cada lunes'}</small></div>
      ${body.length > 1 ? sparkline(body.slice(-12).map((b) => b.weight)) : ''}
      <span class="chev">${icon('right', 18)}</span>
    </a>`;
  const yearWs = all.filter((w) => w.date.startsWith(`${y}-`));
  const ids = new Set(yearWs.flatMap((w) => w.exercises.map((e) => e.exerciseId)));

  const items = [];
  for (const id of ids) {
    const hist = exerciseHistory(yearWs, id);
    if (hist.length < 2) continue; // solo ejercicios repetidos
    const ex = exMap.get(id);
    items.push({ id, ex, hist, p: progressOf(hist) });
  }
  items.sort((a, b) => b.hist.length - a.hist.length || a.ex?.name.localeCompare(b.ex?.name, 'es'));

  const up = items.filter((i) => i.p.pct > STALL).length;
  const down = items.filter((i) => i.p.pct < -STALL).length;
  const flat = items.length - up - down;
  const muscles = MUSCLES.filter((m) => items.some((i) => i.ex?.muscle === m));
  if (lastMuscle && !muscles.includes(lastMuscle)) lastMuscle = null;

  el.innerHTML = `
    <div class="page-head">
      <h1>Progreso</h1>
      <a class="btn btn-sm" href="#/exercises">${icon('dumbbell', 18)} Ejercicios</a>
    </div>
    <div class="cal-head" style="margin-top:-6px">
      <h2 style="flex:1">${y}</h2>
      <a class="icon-btn" href="#/progress?y=${y - 1}" aria-label="Año anterior">${icon('left')}</a>
      <a class="icon-btn" href="#/progress?y=${y + 1}" aria-label="Año siguiente">${icon('right')}</a>
    </div>
    ${bodyCard}
    ${items.length ? `
      <div class="card year-total">
        <div><b class="num">${up}</b><span class="num">/${items.length}</span></div>
        <div class="muted small">ejercicios progresando</div>
        <div class="prog-legend small">
          <span class="up">▲ ${up} suben</span><span class="flat">● ${flat} estables</span><span class="down">▼ ${down} bajan</span>
        </div>
      </div>
      <p class="muted small" style="margin:0 4px 12px">Progreso = 1RM estimado de tu mejor serie de cada día (peso y repeticiones). Se comparan tus primeras sesiones del año con las últimas.</p>
      <div class="chips">
        <button class="chip" data-m="">Todos</button>
        ${muscles.map((m) => `<button class="chip" data-m="${m}">${m}</button>`).join('')}
      </div>
      <div data-list></div>`
    : `<div class="empty"><div class="big">📈</div>Aún no hay ejercicios repetidos en ${y}.<br><small>Cuando hagas un ejercicio al menos dos veces aparecerá aquí.</small></div>`}
  `;

  const listEl = el.querySelector('[data-list]');
  if (!listEl) return;

  const draw = () => {
    el.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', (c.dataset.m || null) === lastMuscle));
    const shown = items.filter((i) => !lastMuscle || i.ex?.muscle === lastMuscle);
    listEl.innerHTML = shown.map(({ id, ex, hist, p }) => {
      const cls = p.pct > STALL ? 'up' : p.pct < -STALL ? 'down' : 'flat';
      const sign = p.pct > 0 ? '+' : '';
      return `<a class="card card-link prog-item" href="#/exercise/${esc(id)}">
        <div class="prog-main">
          <h3>${esc(ex?.name || 'Ejercicio eliminado')}</h3>
          <div class="muted small">${esc(ex?.muscle || '')} · ${hist.length} sesiones</div>
          <div class="prog-sets num">${setText(p.first.bestSet, ex)} <span class="muted">→</span> <b>${setText(p.last.bestSet, ex)}</b></div>
        </div>
        <div class="prog-side">
          ${sparkline(p.values)}
          <span class="pct ${cls} num">${sign}${fmtNum(p.pct, 0)}%</span>
        </div>
      </a>`;
    }).join('');
  };
  draw();

  el.querySelector('.chips').addEventListener('click', (e) => {
    const c = e.target.closest('[data-m]');
    if (!c) return;
    lastMuscle = c.dataset.m || null;
    draw();
  });
}

