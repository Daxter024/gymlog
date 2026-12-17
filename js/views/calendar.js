import * as db from '../db.js';
import { icon, openSheet, toast } from '../ui.js';
import {
  esc, pad, todayStr, parseYmd, MONTHS, MONTHS_SHORT, WEEKDAYS_SHORT, cap, fmtVolume, fmtMinutes, go,
} from '../utils.js';
import { isFinished, workoutVolume, durationMin, countSets, chrono } from '../stats.js';
import { createPastWorkout } from '../workouts.js';
import { viewSwitch } from './year.js';

export function workoutHref(w) {
  return w.status === 'active' ? `#/workout/${w.id}/edit` : `#/workout/${w.id}`;
}

export function workoutCard(w, exMap) {
  const d = parseYmd(w.date);
  const names = w.exercises.map((e) => exMap.get(e.exerciseId)?.name || '¿?').join(' · ');
  const dur = durationMin(w);
  return `<a class="card card-link w-item" href="${workoutHref(w)}">
    <div class="w-date"><b>${d.getDate()}</b><span>${MONTHS_SHORT[d.getMonth()]}</span></div>
    <div class="w-body">
      <h3>${esc(w.name || 'Entrenamiento')}${w.status === 'active' ? ' <span class="muted small">· en curso</span>' : ''}</h3>
      <p>${esc(names) || 'Sin ejercicios'}</p>
      <div class="chips-inline num">
        <span><b>${countSets(w)}</b> series</span>
        <span><b>${fmtVolume(workoutVolume(w))}</b></span>
        ${dur ? `<span><b>${fmtMinutes(dur)}</b></span>` : ''}
      </div>
    </div>
  </a>`;
}

export default async function calendarView(el, _args, params) {
  const now = new Date();
  let y = now.getFullYear();
  let m = now.getMonth();
  const mp = params.get('m');
  if (mp && /^\d{4}-\d{2}$/.test(mp)) {
    y = +mp.slice(0, 4);
    m = +mp.slice(5) - 1;
  }

  const [all, exMap] = await Promise.all([db.getAll('workouts'), db.exerciseMap()]);
  const visible = all.filter((w) => w.status === 'active' || isFinished(w));
  const byDate = new Map();
  for (const w of visible) {
    if (!byDate.has(w.date)) byDate.set(w.date, []);
    byDate.get(w.date).push(w);
  }
  for (const list of byDate.values()) list.sort(chrono);

  const monthKey = `${y}-${pad(m + 1)}`;
  const monthWs = visible.filter((w) => w.date.startsWith(monthKey)).sort(chrono).reverse();
  const finished = monthWs.filter((w) => w.status === 'done');
  const volume = finished.reduce((s, w) => s + workoutVolume(w), 0);
  const minutes = finished.reduce((s, w) => s + (durationMin(w) || 0), 0);

  const today = todayStr();
  const daysIn = new Date(y, m + 1, 0).getDate();
  const lead = (new Date(y, m, 1).getDay() + 6) % 7; // lunes = 0

  let cells = '<span></span>'.repeat(lead);
  for (let d = 1; d <= daysIn; d++) {
    const date = `${monthKey}-${pad(d)}`;
    const ws = byDate.get(date) || [];
    const cls = [
      'day',
      date === today && 'today',
      date > today && 'future',
      ws.some((w) => w.status === 'done') && 'trained',
      ws.some((w) => w.status === 'active') && 'active-day',
    ].filter(Boolean).join(' ');
    cells += `<button class="${cls}" data-date="${date}" aria-label="${d}${ws.length ? `, ${ws.length} entrenamiento(s)` : ''}">
      <span>${d}</span>${ws.length > 1 ? `<i class="count">${ws.length}</i>` : ''}</button>`;
  }

  const prev = new Date(y, m - 1, 1);
  const next = new Date(y, m + 1, 1);
  const monthParam = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  const isCurrentMonth = y === now.getFullYear() && m === now.getMonth();

  el.innerHTML = `
    ${viewSwitch('month', y, m)}
    <div class="cal-head">
      <h1>${cap(MONTHS[m])} <span class="muted" style="font-weight:600">${y}</span></h1>
      ${isCurrentMonth ? '' : '<button class="btn btn-sm today-btn" data-today>Hoy</button>'}
      <button class="icon-btn" data-nav="${monthParam(prev)}" aria-label="Mes anterior">${icon('left')}</button>
      <button class="icon-btn" data-nav="${monthParam(next)}" aria-label="Mes siguiente">${icon('right')}</button>
    </div>
    <div class="cal">
      <div class="cal-week">${WEEKDAYS_SHORT.map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="cal-grid">${cells}</div>
    </div>
    <div class="stats">
      <div class="stat"><b>${finished.length}</b><span>Entrenos</span></div>
      <div class="stat"><b>${fmtVolume(volume)}</b><span>Volumen</span></div>
      <div class="stat"><b>${minutes ? fmtMinutes(minutes) : '—'}</b><span>Tiempo</span></div>
    </div>
    ${monthWs.length
    ? `<div class="section-title">Entrenamientos de ${MONTHS[m]}</div>${monthWs.map((w) => workoutCard(w, exMap)).join('')}`
    : `<div class="empty"><div class="big">🏋️</div>No hay entrenamientos este mes.<br><small>Toca un día para registrar uno o pulsa ＋ para empezar.</small></div>`}
  `;

  const setMonth = (p) => location.replace(`#/?m=${p}`);

  el.querySelectorAll('[data-nav]').forEach((b) => { b.onclick = () => setMonth(b.dataset.nav); });
  el.querySelector('[data-today]')?.addEventListener('click', () => setMonth(monthParam(now)));

  // Deslizar para cambiar de mes.
  const cal = el.querySelector('.cal');
  let sx = 0;
  let sy = 0;
  cal.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  cal.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 60 && Math.abs(dy) < 50) setMonth(monthParam(dx < 0 ? next : prev));
  });

  el.querySelector('.cal-grid').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-date]');
    if (!b) return;
    const date = b.dataset.date;
    const ws = byDate.get(date) || [];

    if (ws.length === 1) return go(workoutHref(ws[0]).slice(1));
    if (ws.length > 1) return chooseWorkout(date, ws, exMap);
    if (date > today) return toast('Ese día aún no ha llegado 🙂');
    emptyDaySheet(date);
  });
}

function chooseWorkout(date, ws, exMap) {
  const d = parseYmd(date);
  openSheet(
    `<h2>${d.getDate()} de ${MONTHS[d.getMonth()]}</h2>
     <div class="list">${ws.map((w) => `
       <a class="list-item" href="${workoutHref(w)}">
         <div class="grow"><b>${esc(w.name || 'Entrenamiento')}</b>
           <small>${esc(w.exercises.map((e) => exMap.get(e.exerciseId)?.name || '¿?').join(' · '))}</small></div>
         <span class="chev">${icon('right', 18)}</span>
       </a>`).join('')}</div>`,
  );
}

function emptyDaySheet(date) {
  const d = parseYmd(date);
  const isToday = date === todayStr();
  openSheet(
    `<h2>${d.getDate()} de ${MONTHS[d.getMonth()]}</h2>
     <p class="muted" style="margin:-6px 0 16px">No entrenaste este día.</p>
     <div class="sheet-actions">
       ${isToday ? `<button class="btn btn-primary" data-start>${icon('play', 18)} Empezar entrenamiento</button>` : ''}
       <button class="btn ${isToday ? '' : 'btn-primary'}" data-past>${icon('edit', 18)} Registrar entrenamiento ${isToday ? 'ya hecho' : 'pasado'}</button>
       <button class="btn btn-ghost" data-cancel>Cancelar</button>
     </div>`,
    {
      onMount(s, close) {
        s.querySelector('[data-cancel]').onclick = close;
        s.querySelector('[data-start]')?.addEventListener('click', () => go('/train'));
        s.querySelector('[data-past]').onclick = async () => {
          const w = await createPastWorkout(date);
          go(`/workout/${w.id}/edit`);
        };
      },
    },
  );
}

