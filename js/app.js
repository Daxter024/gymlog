import * as db from './db.js';
import { icon } from './ui.js';
import { esc, fmtElapsed, go } from './utils.js';
import { initRest } from './rest.js';
import { initUpdates } from './update.js';
import { initCloud } from './cloud.js';
import { getActive } from './workouts.js';

import calendarView from './views/calendar.js';
import workoutDetail from './views/workout-detail.js';
import workoutEdit from './views/workout-edit.js';
import trainView from './views/train.js';
import routinesView from './views/routines.js';
import routineEdit from './views/routine-edit.js';
import exercisesView from './views/exercises.js';
import exerciseDetail from './views/exercise-detail.js';
import settingsView from './views/settings.js';
import yearView from './views/year.js';
import progressView from './views/progress.js';
import bodyView from './views/body.js';
import { maybePrompt } from './body.js';
import { refresh as refreshPush } from './push.js';

const routes = [
  [/^\/$/, calendarView, 'cal'],
  [/^\/year$/, yearView, 'cal'],
  [/^\/workout\/([^/]+)$/, workoutDetail, 'cal'],
  [/^\/workout\/([^/]+)\/edit$/, workoutEdit, 'train'],
  [/^\/train$/, trainView, 'train'],
  [/^\/routines$/, routinesView, 'routines'],
  [/^\/routine\/([^/]+)$/, routineEdit, 'routines'],
  [/^\/progress$/, progressView, 'progress'],
  [/^\/body$/, bodyView, 'progress'],
  [/^\/exercises$/, exercisesView, 'progress'],
  [/^\/exercise\/([^/]+)$/, exerciseDetail, 'progress'],
  [/^\/settings$/, settingsView, 'settings'],
];

const NAV = [
  ['cal', '#/', 'calendar', 'Calendario'],
  ['routines', '#/routines', 'list', 'Rutinas'],
  ['train', '#/train', 'plus', 'Entrenar'],
  ['progress', '#/progress', 'chart', 'Progreso'],
  ['settings', '#/settings', 'settings', 'Ajustes'],
];

const main = document.getElementById('main');
const nav = document.getElementById('nav');
const banner = document.getElementById('active-banner');

nav.innerHTML = NAV.map(([key, href, ico, label]) => (key === 'train'
  ? `<a href="${href}" data-key="${key}" class="fab"><span class="fab-circle">${icon(ico, 26)}</span></a>`
  : `<a href="${href}" data-key="${key}">${icon(ico)}<span>${label}</span></a>`)).join('');

let token = 0;
let cleanup = null;

async function render() {
  const my = ++token;
  const hash = location.hash.slice(1) || '/';
  const [path, qs = ''] = hash.split('?');
  const params = new URLSearchParams(qs);

  let view = null;
  let args = [];
  let section = '';
  for (const [re, v, s] of routes) {
    const m = path.match(re);
    if (m) { view = v; args = m.slice(1).map(decodeURIComponent); section = s; break; }
  }

  const prevCleanup = cleanup;
  cleanup = null;
  if (prevCleanup) {
    try { await prevCleanup(); } catch (e) { console.error(e); }
  }

  const el = document.createElement('div');
  el.className = 'view';
  let c = null;
  if (!view) {
    el.innerHTML = '<div class="empty"><div class="big">🧭</div>Página no encontrada.<br><br><a class="btn" href="#/">Ir al calendario</a></div>';
  } else {
    try {
      c = await view(el, args, params);
    } catch (e) {
      console.error(e);
      el.innerHTML = `<div class="empty"><div class="big">⚠️</div>Algo ha fallado.<br><small>${esc(e.message)}</small><br><br><a class="btn" href="#/">Ir al calendario</a></div>`;
    }
  }
  if (my !== token) {
    if (typeof c === 'function') c();
    return;
  }
  cleanup = typeof c === 'function' ? c : null;
  main.replaceChildren(el);
  window.scrollTo(0, 0);

  nav.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.key === section));
  updateBanner(path);
}

// ---- Aviso de entrenamiento en curso ----
let bannerTimer = null;
async function updateBanner(path) {
  clearInterval(bannerTimer);
  const active = await getActive();
  if (!active || path === `/workout/${active.id}/edit`) {
    banner.hidden = true;
    return;
  }
  banner.hidden = false;
  banner.innerHTML = `${icon('clock', 20)}<div class="grow">${esc(active.name || 'Entrenamiento')} en curso</div>
    <span class="timer" data-t></span><span>${icon('right', 18)}</span>`;
  const t = banner.querySelector('[data-t]');
  const upd = () => { t.textContent = fmtElapsed(Date.now() - active.startedAt); };
  upd();
  bannerTimer = setInterval(upd, 1000);
  banner.onclick = () => go(`/workout/${active.id}/edit`);
}

// ---- Arranque ----
async function boot() {
  initRest();
  try {
    await db.syncCatalog();
  } catch (e) {
    main.innerHTML = `<div class="empty"><div class="big">⚠️</div>No se puede acceder al almacenamiento del navegador.<br><small>${esc(e.message || e)}</small></div>`;
    return;
  }
  window.addEventListener('hashchange', render);
  await render();
  initCloud();
  refreshPush();

  // Peso del lunes: se pide al abrir la app y al volver a ella (desde 2027, lunes ≥ 8:00, si falta).
  const askWeight = () => { if (!location.hash.startsWith('#/body') && !location.hash.includes('/edit')) maybePrompt(); };
  setTimeout(askWeight, 800);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(askWeight, 800); });
  // Notificación tocada con la app abierta (si el SW no pudo navegar).
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'OPEN') location.href = e.data.url; });

  // Antes de recargar por una actualización, guardar lo pendiente de la pantalla actual.
  initUpdates(async () => {
    const c = cleanup;
    cleanup = null;
    if (c) await c();
  });
}

boot();
