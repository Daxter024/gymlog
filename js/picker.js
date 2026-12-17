// Selector de ejercicios (multi-selección) con búsqueda, filtro por músculo y alta de ejercicios propios.
import * as db from './db.js';
import { MUSCLES } from './data/exercises.js';
import { openSheet, icon, toast } from './ui.js';
import { esc, norm, uid } from './utils.js';

export async function createExerciseSheet(initialName = '') {
  return new Promise((resolve) => {
    let created = null;
    openSheet(
      `<h2>Nuevo ejercicio</h2>
       <form>
         <label class="field"><span>Nombre</span>
           <input class="input" name="name" value="${esc(initialName)}" autocomplete="off" required></label>
         <label class="field"><span>Grupo muscular</span>
           <select class="input" name="muscle">${MUSCLES.map((m) => `<option>${m}</option>`).join('')}</select></label>
         <label class="field" style="display:flex;align-items:center;gap:10px"><input type="checkbox" name="perSide" style="width:20px;height:20px">
           <span style="margin:0;text-transform:none;letter-spacing:0;font-size:15px;color:var(--text)">Apuntar el peso por lado (barra o máquina con discos)</span></label>
         <div class="sheet-actions">
           <button class="btn btn-primary" type="submit">Crear</button>
           <button class="btn btn-ghost" type="button" data-cancel>Cancelar</button>
         </div>
       </form>`,
      {
        onMount(s, close) {
          const form = s.querySelector('form');
          setTimeout(() => form.name.focus(), 250);
          s.querySelector('[data-cancel]').onclick = close;
          form.onsubmit = async (e) => {
            e.preventDefault();
            const name = form.name.value.trim();
            if (!name) return;
            created = {
              id: `c-${uid()}`, name, muscle: form.muscle.value, isCustom: true, perSide: form.perSide.checked,
            };
            await db.put('exercises', created);
            toast('Ejercicio creado');
            close();
          };
        },
        onClose: () => resolve(created),
      },
    );
  });
}

/** Abre el selector. Resuelve con un array de ids (vacío si se cancela). */
export async function pickExercises({ title = 'Añadir ejercicios' } = {}) {
  let exercises = await db.getAll('exercises');
  const selected = [];
  let muscle = null;
  let query = '';
  let result = [];

  return new Promise((resolve) => {
    openSheet(
      `<h2>${esc(title)}</h2>
       <label class="search">${icon('search', 20)}<input type="search" placeholder="Buscar ejercicio" autocomplete="off"></label>
       <div class="chips"><button class="chip on" data-m="">Todos</button>${MUSCLES.map((m) => `<button class="chip" data-m="${m}">${m}</button>`).join('')}</div>
       <div class="sheet-scroll"><div class="list" data-list></div></div>
       <div class="sheet-foot btn-row">
         <button class="btn" data-new>${icon('plus', 18)} Nuevo</button>
         <button class="btn btn-primary" data-add disabled>Añadir</button>
       </div>`,
      {
        full: true,
        onMount(s, close) {
          const listEl = s.querySelector('[data-list]');
          const addBtn = s.querySelector('[data-add]');

          const draw = () => {
            const q = norm(query);
            const items = exercises
              .filter((e) => (!muscle || e.muscle === muscle) && (!q || norm(e.name).includes(q)))
              .sort((a, b) => a.name.localeCompare(b.name, 'es'));
            listEl.innerHTML = items.length
              ? items.map((e) => {
                const n = selected.indexOf(e.id);
                return `<button class="list-item ${n >= 0 ? 'selected' : ''}" data-id="${esc(e.id)}">
                  <div class="grow"><b>${esc(e.name)}</b><small>${esc(e.muscle)}</small></div>
                  <span class="tick">${n >= 0 ? `<small style="font-weight:800;font-size:12px">${n + 1}</small>` : ''}</span>
                </button>`;
              }).join('')
              : `<div class="empty">No hay resultados.<br><small>Pulsa «Nuevo» para crearlo.</small></div>`;
            addBtn.disabled = !selected.length;
            addBtn.textContent = selected.length ? `Añadir (${selected.length})` : 'Añadir';
            addBtn.style.opacity = selected.length ? 1 : 0.5;
          };

          s.querySelector('input[type=search]').addEventListener('input', (e) => { query = e.target.value; draw(); });
          s.querySelector('.chips').addEventListener('click', (e) => {
            const c = e.target.closest('[data-m]');
            if (!c) return;
            muscle = c.dataset.m || null;
            s.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === c));
            draw();
          });
          listEl.addEventListener('click', (e) => {
            const it = e.target.closest('[data-id]');
            if (!it) return;
            const i = selected.indexOf(it.dataset.id);
            if (i >= 0) selected.splice(i, 1); else selected.push(it.dataset.id);
            draw();
          });
          s.querySelector('[data-new]').onclick = async () => {
            const ex = await createExerciseSheet(query);
            if (ex) {
              exercises = await db.getAll('exercises');
              selected.push(ex.id);
              draw();
            }
          };
          addBtn.onclick = () => { result = [...selected]; close(); };
          draw();
        },
        onClose: () => resolve(result),
      },
    );
  });
}
