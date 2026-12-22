// Peso corporal semanal: un registro por semana, con clave = lunes de esa semana (YYYY-MM-DD).
// A partir de BODY_START, si es lunes 8:00 o más tarde y la semana no tiene peso, la app lo pide.
import * as db from './db.js';
import { openSheet, toast } from './ui.js';
import { ymd, parseYmd, todayStr, parseNum, fmtNum, fmtDateShort } from './utils.js';

export const BODY_START = '2027-01-04'; // primer lunes de 2027
export const REMIND_HOUR = 8;

/** Lunes (YYYY-MM-DD) de la semana de la fecha dada. */
export function mondayOf(date = new Date()) {
  const d = typeof date === 'string' ? parseYmd(date) : new Date(date);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return ymd(d);
}

export async function allEntries() {
  return (await db.getAll('body')).sort((a, b) => a.week.localeCompare(b.week));
}

export async function saveWeight(week, weight) {
  await db.put('body', { week, weight, at: Date.now() });
}

/** ¿Hay que pedir el peso ahora? (semana sin registro, ya es lunes ≥ 8:00, desde BODY_START, sin posponer hoy). */
export async function needsPrompt(now = new Date()) {
  const week = mondayOf(now);
  if (week < BODY_START) return false;
  if (week === ymd(now) && now.getHours() < REMIND_HOUR) return false; // lunes antes de las 8
  if (await db.get('body', week)) return false;
  if ((await db.getMeta('bodySnooze')) === todayStr()) return false;
  return true;
}

/** Hoja para apuntar el peso de una semana. Resuelve con el peso guardado o null. */
export function weightSheet(week = mondayOf(), current = null) {
  return new Promise((resolve) => {
    let saved = null;
    const isThisWeek = week === mondayOf();
    openSheet(
      `<h2>${isThisWeek ? 'Peso de esta semana' : 'Peso de la semana'}</h2>
       <p class="muted small" style="margin:-6px 0 14px">Semana del lunes ${fmtDateShort(week)}</p>
       <form>
         <div class="weight-input">
           <input class="input" name="w" inputmode="decimal" autocomplete="off" placeholder="${current ? String(current).replace('.', ',') : '75,0'}"
             value="${current ? String(current).replace('.', ',') : ''}" required>
           <span>kg</span>
         </div>
         <div class="sheet-actions">
           <button class="btn btn-primary" type="submit">Guardar</button>
           <button class="btn btn-ghost" type="button" data-later>${isThisWeek && !current ? 'Más tarde' : 'Cancelar'}</button>
         </div>
       </form>`,
      {
        onMount(s, close) {
          const form = s.querySelector('form');
          setTimeout(() => form.w.focus(), 250);
          s.querySelector('[data-later]').onclick = close;
          form.onsubmit = async (e) => {
            e.preventDefault();
            const w = parseNum(form.w.value);
            if (!w || w < 25 || w > 350) { toast('Escribe un peso válido'); return; }
            await saveWeight(week, Math.round(w * 10) / 10);
            saved = w;
            toast(`Guardado: ${fmtNum(w)} kg`);
            close();
          };
        },
        onClose: async () => {
          // Cerrar sin guardar pospone el aviso hasta mañana (no vuelve a salir cada vez que abres la app).
          if (!saved && isThisWeek && !current) await db.setMeta('bodySnooze', todayStr());
          resolve(saved);
        },
      },
    );
  });
}

let prompting = false;
/** La llama app.js al arrancar y al volver a la app. */
export async function maybePrompt() {
  if (prompting || document.querySelector('.sheet-backdrop')) return;
  if (!(await needsPrompt())) return;
  prompting = true;
  try {
    await weightSheet();
  } finally {
    prompting = false;
  }
}
