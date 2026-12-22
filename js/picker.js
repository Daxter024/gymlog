// Selector de ejercicios por pasos: músculo → ejercicio (agrupado por zona) → variante.
// También: hoja para elegir variante y hoja para crear un ejercicio propio.
import * as db from './db.js';
import { MUSCLES, VARIATIONS, zonesOf } from './data/exercises.js';
import { openSheet, icon, toast, promptSheet } from './ui.js';
import { esc, norm, uid } from './utils.js';
import { chrono } from './stats.js';

const NO_ZONE = 'Sin zona';

/** «Press inclinado en Smith · 30°» */
export function exerciseLabel(ex, variant) {
  const name = ex?.name || 'Ejercicio eliminado';
  return variant ? `${name} · ${variant}` : name;
}

/** Última variante usada de cada ejercicio, según el historial. */
export async function lastVariants() {
  const all = (await db.getAll('workouts')).filter((w) => w.status === 'done').sort(chrono);
  const map = new Map();
  for (const w of all) for (const e of w.exercises) if (e.variant) map.set(e.exerciseId, e.variant);
  return map;
}

function variantChips(ex, current) {
  const def = VARIATIONS[ex.variation];
  if (!def) return '';
  const opts = [...def.options];
  if (current && !opts.includes(current)) opts.push(current);
  return `<div class="variant-row" data-variants="${esc(ex.id)}">
    <span class="variant-label">${esc(def.label)}</span>
    <div class="variant-chips">
      ${opts.map((o) => `<button type="button" class="vchip ${o === current ? 'on' : ''}" data-variant="${esc(o)}">${esc(o)}</button>`).join('')}
      <button type="button" class="vchip" data-variant-other>Otra…</button>
    </div>
  </div>`;
}

/**
 * Hoja para elegir la variante de un ejercicio.
 * Resuelve: string (variante), null (sin variante) o undefined (cancelado).
 */
export function chooseVariant(ex, current) {
  const def = VARIATIONS[ex?.variation];
  if (!def) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    let result;
    openSheet(
      `<h2>${esc(ex.name)}</h2>
       <p class="muted" style="margin:-6px 0 14px">${esc(def.label)}</p>
       ${variantChips(ex, current)}
       <div class="sheet-actions" style="margin-top:16px">
         <button class="btn btn-ghost" data-none>Sin especificar</button>
       </div>`,
      {
        onMount(s, close) {
          s.addEventListener('click', async (e) => {
            const chip = e.target.closest('[data-variant]');
            if (chip) { result = chip.dataset.variant; close(); return; }
            if (e.target.closest('[data-variant-other]')) {
              const v = await promptSheet(def.label, { value: current || '', placeholder: 'Ej.: 35°', ok: 'Usar' });
              if (v) { result = v; close(); }
              return;
            }
            if (e.target.closest('[data-none]')) { result = null; close(); }
          });
        },
        onClose: () => resolve(result),
      },
    );
  });
}

export async function createExerciseSheet(initialName = '', initialMuscle = MUSCLES[0]) {
  return new Promise((resolve) => {
    let created = null;
    const zoneOptions = (m) => zonesOf(m).map((z) => `<option>${esc(z)}</option>`).join('');
    openSheet(
      `<h2>Nuevo ejercicio</h2>
       <form>
         <label class="field"><span>Nombre</span>
           <input class="input" name="name" value="${esc(initialName)}" autocomplete="off" required></label>
         <div class="fields-2">
           <label class="field"><span>Músculo</span>
             <select class="input" name="muscle">${MUSCLES.map((m) => `<option ${m === initialMuscle ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
           <label class="field"><span>Zona</span>
             <select class="input" name="zone">${zoneOptions(initialMuscle)}</select></label>
         </div>
         <label class="field"><span>Variante a elegir en cada entreno</span>
           <select class="input" name="variation">
             <option value="">Ninguna (solo peso)</option>
             ${Object.entries(VARIATIONS).map(([k, v]) => `<option value="${k}">${esc(v.label)} (${esc(v.options.slice(0, 3).join(', '))}…)</option>`).join('')}
           </select></label>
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
          form.muscle.onchange = () => { form.zone.innerHTML = zoneOptions(form.muscle.value); };
          s.querySelector('[data-cancel]').onclick = close;
          form.onsubmit = async (e) => {
            e.preventDefault();
            const name = form.name.value.trim();
            if (!name) return;
            created = {
              id: `c-${uid()}`,
              name,
              muscle: form.muscle.value,
              zone: form.zone.value || undefined,
              isCustom: true,
              perSide: form.perSide.checked,
              ...(form.variation.value ? { variation: form.variation.value } : {}),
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

/**
 * Selector por pasos. Resuelve con [{ exerciseId, variant }] en el orden elegido (vacío si se cancela).
 */
export async function pickExercises({ title = 'Añadir ejercicios' } = {}) {
  let [exercises, lastVar] = await Promise.all([db.getAll('exercises'), lastVariants()]);
  const selected = []; // { exerciseId, variant }
  let muscle = null;
  let query = '';
  let result = [];

  return new Promise((resolve) => {
    openSheet(
      `<div class="picker-head"><button class="icon-btn" data-back hidden aria-label="Volver">${icon('left')}</button><h2 data-title></h2></div>
       <label class="search">${icon('search', 20)}<input type="search" placeholder="Buscar en todos los ejercicios" autocomplete="off"></label>
       <div class="sheet-scroll" data-body></div>
       <div class="sheet-foot btn-row">
         <button class="btn" data-new>${icon('plus', 18)} Nuevo</button>
         <button class="btn btn-primary" data-add>Añadir</button>
       </div>`,
      {
        full: true,
        onMount(s, close) {
          const body = s.querySelector('[data-body]');
          const addBtn = s.querySelector('[data-add]');
          const backBtn = s.querySelector('[data-back]');
          const titleEl = s.querySelector('[data-title]');
          const searchInput = s.querySelector('input[type=search]');
          const sel = (id) => selected.find((x) => x.exerciseId === id);

          const item = (e, sub) => {
            const it = sel(e.id);
            const n = it ? selected.indexOf(it) + 1 : 0;
            return `<div class="list-item pick-item ${it ? 'selected' : ''}" data-id="${esc(e.id)}">
              <div class="grow"><b>${esc(e.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>
              <span class="tick">${n ? `<small style="font-weight:800;font-size:12px">${n}</small>` : ''}</span>
            </div>${it && e.variation ? variantChips(e, it.variant) : ''}`;
          };

          const draw = () => {
            const q = norm(query.trim());
            backBtn.hidden = !muscle || !!q;
            titleEl.textContent = q ? 'Resultados' : muscle || title;
            if (q) {
              const found = exercises.filter((e) => norm(e.name).includes(q)).sort((a, b) => a.name.localeCompare(b.name, 'es'));
              body.innerHTML = found.length
                ? `<div class="list">${found.map((e) => item(e, [e.muscle, e.zone].filter(Boolean).join(' · '))).join('')}</div>`
                : '<div class="empty">No hay resultados.<br><small>Pulsa «Nuevo» para crearlo.</small></div>';
            } else if (!muscle) {
              body.innerHTML = `<p class="muted small" style="margin:0 2px 10px">Elige el músculo que quieres trabajar</p>
                <div class="muscle-grid">${MUSCLES.map((m) => {
                const count = exercises.filter((e) => e.muscle === m).length;
                const picked = selected.filter((x) => exercises.find((e) => e.id === x.exerciseId)?.muscle === m).length;
                return `<button class="muscle-card" data-muscle="${m}"><b>${m}</b><small>${count} ejercicios</small>${picked ? `<i class="badge">${picked}</i>` : ''}</button>`;
              }).join('')}</div>`;
            } else {
              const mine = exercises.filter((e) => e.muscle === muscle);
              const zones = [...zonesOf(muscle)];
              if (mine.some((e) => !e.zone || !zones.includes(e.zone))) zones.push(NO_ZONE);
              body.innerHTML = zones.map((z) => {
                const list = mine
                  .filter((e) => (z === NO_ZONE ? !e.zone || !zonesOf(muscle).includes(e.zone) : e.zone === z))
                  .sort((a, b) => a.name.localeCompare(b.name, 'es'));
                if (!list.length) return '';
                return `<div class="zone-title">${esc(z)}</div><div class="list">${list.map((e) => item(e)).join('')}</div>`;
              }).join('');
            }
            addBtn.disabled = !selected.length;
            addBtn.textContent = selected.length ? `Añadir (${selected.length})` : 'Añadir';
            addBtn.style.opacity = selected.length ? 1 : 0.5;
          };

          searchInput.addEventListener('input', (e) => { query = e.target.value; draw(); });
          backBtn.onclick = () => { muscle = null; draw(); };
          body.addEventListener('click', async (e) => {
            const m = e.target.closest('[data-muscle]');
            if (m) { muscle = m.dataset.muscle; body.scrollTop = 0; draw(); return; }
            const row = e.target.closest('[data-variants]');
            if (row) {
              const it = sel(row.dataset.variants);
              const chip = e.target.closest('[data-variant]');
              if (chip && it) { it.variant = it.variant === chip.dataset.variant ? null : chip.dataset.variant; draw(); return; }
              if (e.target.closest('[data-variant-other]') && it) {
                const ex = exercises.find((x) => x.id === it.exerciseId);
                const v = await promptSheet(VARIATIONS[ex.variation].label, { value: it.variant || '', placeholder: 'Ej.: 35°', ok: 'Usar' });
                if (v) { it.variant = v; draw(); }
              }
              return;
            }
            const itEl = e.target.closest('[data-id]');
            if (!itEl) return;
            const id = itEl.dataset.id;
            const existing = sel(id);
            if (existing) selected.splice(selected.indexOf(existing), 1);
            else selected.push({ exerciseId: id, variant: lastVar.get(id) || null });
            draw();
          });
          s.querySelector('[data-new]').onclick = async () => {
            const ex = await createExerciseSheet(query, muscle || MUSCLES[0]);
            if (ex) {
              exercises = await db.getAll('exercises');
              selected.push({ exerciseId: ex.id, variant: null });
              muscle = ex.muscle;
              query = '';
              searchInput.value = '';
              draw();
            }
          };
          addBtn.onclick = () => { result = selected.map((x) => ({ ...x })); close(); };
          draw();
        },
        onClose: () => resolve(result),
      },
    );
  });
}
