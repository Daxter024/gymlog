import { esc } from './utils.js';

const PATHS = {
  calendar: '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11"/>',
  settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  left: '<path d="M15 18l-6-6 6-6"/>',
  right: '<path d="M9 18l6-6-6-6"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  up: '<path d="M18 15l-6-6-6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>',
  repeat: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 014-4h14M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 01-4 4H3"/>',
  play: '<path d="M6 4l14 8-14 8z"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};

export function icon(name, size = 22) {
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || ''}</svg>`;
}

/**
 * Abre una hoja inferior. Devuelve la función para cerrarla.
 * onMount(sheetEl, close) se llama al crearla; onClose() al cerrarla.
 */
export function openSheet(html, { onMount, onClose, full = false } = {}) {
  const back = document.createElement('div');
  back.className = 'sheet-backdrop';
  back.innerHTML = `<div class="sheet ${full ? 'sheet-full' : ''}" role="dialog" aria-modal="true"><div class="sheet-grip"></div>${html}</div>`;
  document.body.appendChild(back);
  const sheetEl = back.querySelector('.sheet');
  requestAnimationFrame(() => back.classList.add('open'));

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    back.classList.remove('open');
    window.removeEventListener('hashchange', close);
    setTimeout(() => back.remove(), 220);
    onClose?.();
  };
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  window.addEventListener('hashchange', close);
  onMount?.(sheetEl, close);
  return close;
}

/** Pregunta de confirmación. Resuelve true/false. */
export function confirmSheet(message, { ok = 'Aceptar', cancel = 'Cancelar', danger = false } = {}) {
  return new Promise((resolve) => {
    let value = false;
    openSheet(
      `<p class="sheet-msg">${esc(message)}</p>
       <div class="sheet-actions">
         <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(ok)}</button>
         <button class="btn btn-ghost" data-cancel>${esc(cancel)}</button>
       </div>`,
      {
        onMount(s, close) {
          s.querySelector('[data-ok]').onclick = () => { value = true; close(); };
          s.querySelector('[data-cancel]').onclick = close;
        },
        onClose: () => resolve(value),
      },
    );
  });
}

/** Hoja con una lista de acciones: [{label, value, danger}] → resuelve value o null. */
export function actionSheet(title, actions) {
  return new Promise((resolve) => {
    let value = null;
    openSheet(
      `${title ? `<h2>${esc(title)}</h2>` : ''}
       <div class="sheet-actions">
         ${actions.map((a, i) => `<button class="btn ${a.danger ? 'btn-danger-ghost' : a.primary ? 'btn-primary' : ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}
         <button class="btn btn-ghost" data-cancel>Cancelar</button>
       </div>`,
      {
        onMount(s, close) {
          s.querySelectorAll('[data-i]').forEach((b) => {
            b.onclick = () => { value = actions[+b.dataset.i].value; close(); };
          });
          s.querySelector('[data-cancel]').onclick = close;
        },
        onClose: () => resolve(value),
      },
    );
  });
}

/** Hoja con un formulario de texto simple. Resuelve el valor o null. */
export function promptSheet(title, { value = '', placeholder = '', ok = 'Guardar' } = {}) {
  return new Promise((resolve) => {
    let result = null;
    openSheet(
      `<h2>${esc(title)}</h2>
       <form>
         <input class="input" name="v" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" required>
         <div class="sheet-actions" style="margin-top:14px">
           <button class="btn btn-primary" type="submit">${esc(ok)}</button>
           <button class="btn btn-ghost" type="button" data-cancel>Cancelar</button>
         </div>
       </form>`,
      {
        onMount(s, close) {
          const input = s.querySelector('input');
          setTimeout(() => input.focus(), 250);
          s.querySelector('form').onsubmit = (e) => {
            e.preventDefault();
            const v = input.value.trim();
            if (v) { result = v; close(); }
          };
          s.querySelector('[data-cancel]').onclick = close;
        },
        onClose: () => resolve(result),
      },
    );
  });
}

let toastTimer = null;
export function toast(message) {
  document.querySelector('.toast')?.remove();
  clearTimeout(toastTimer);
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = message;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  toastTimer = setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 250);
  }, 2400);
}
