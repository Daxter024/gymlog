// Registro del service worker y aviso de «Nueva versión disponible».
import { icon } from './ui.js';

let updateRequested = false;

/**
 * beforeReload: función async que guarda lo pendiente de la pantalla actual antes de recargar.
 */
export function initUpdates(beforeReload) {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;

  // Cuando el SW nuevo toma el control tras pulsar «Actualizar», recargar con el código nuevo.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updateRequested) location.reload();
  });

  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const show = () => showBar(reg, beforeReload);

    // Ya había una versión esperando (p. ej. se descargó en la visita anterior).
    if (reg.waiting && navigator.serviceWorker.controller) show();

    reg.addEventListener('updatefound', () => {
      const sw = reg.installing;
      sw?.addEventListener('statechange', () => {
        // Solo es una actualización si ya había una versión controlando la página.
        if (sw.state === 'installed' && navigator.serviceWorker.controller) show();
      });
    });

    // Buscar versiones nuevas al volver a la app y cada hora.
    const check = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
    setInterval(check, 60 * 60 * 1000);
  }).catch((e) => console.warn('SW', e));
}

function showBar(reg, beforeReload) {
  let bar = document.getElementById('update-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'update-bar';
    document.body.appendChild(bar);
  }
  bar.innerHTML = `${icon('repeat', 20)}
    <div class="grow"><b>Nueva versión disponible</b><span>Tus datos se conservan</span></div>
    <button class="btn btn-sm btn-primary" data-update>Actualizar</button>
    <button class="icon-btn" data-dismiss aria-label="Más tarde">${icon('x', 18)}</button>`;
  requestAnimationFrame(() => bar.classList.add('show'));

  bar.querySelector('[data-dismiss]').onclick = () => bar.classList.remove('show');
  bar.querySelector('[data-update]').onclick = async () => {
    const btn = bar.querySelector('[data-update]');
    btn.disabled = true;
    btn.textContent = 'Actualizando…';
    try { await beforeReload?.(); } catch (e) { console.error(e); }
    updateRequested = true;
    if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
    else location.reload();
  };
}

/** Versión instalada (el commit), o null si no se sabe. */
export function appVersion() {
  const c = navigator.serviceWorker?.controller;
  if (!c) return Promise.resolve(null);
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => resolve(e.data);
    c.postMessage({ type: 'VERSION' }, [ch.port2]);
    setTimeout(() => resolve(null), 1000);
  });
}
