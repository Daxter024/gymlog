// Vista anual: los 12 meses con los días entrenados marcados y el total «N/365».
import * as db from '../db.js';
import { icon } from '../ui.js';
import {
  pad, todayStr, MONTHS, WEEKDAYS_SHORT, cap,
} from '../utils.js';
import { isFinished } from '../stats.js';

export function viewSwitch(active, y, m) {
  return `<div class="seg" role="tablist">
    <a href="#/?m=${y}-${pad(m + 1)}" class="${active === 'month' ? 'on' : ''}" role="tab">Mes</a>
    <a href="#/year?y=${y}" class="${active === 'year' ? 'on' : ''}" role="tab">Año</a>
  </div>`;
}

export default async function yearView(el, _args, params) {
  const now = new Date();
  const yp = params.get('y');
  const y = yp && /^\d{4}$/.test(yp) ? +yp : now.getFullYear();

  const all = await db.getAll('workouts');
  const trained = new Set(all.filter((w) => isFinished(w) && w.date.startsWith(`${y}-`)).map((w) => w.date));
  const daysInYear = (new Date(y, 1, 29).getMonth() === 1) ? 366 : 365;
  const today = todayStr();
  const pct = Math.round((trained.size / daysInYear) * 100);

  const month = (m) => {
    const key = `${y}-${pad(m + 1)}`;
    const daysIn = new Date(y, m + 1, 0).getDate();
    const lead = (new Date(y, m, 1).getDay() + 6) % 7;
    let count = 0;
    let cells = '<i></i>'.repeat(lead);
    for (let d = 1; d <= daysIn; d++) {
      const date = `${key}-${pad(d)}`;
      const on = trained.has(date);
      if (on) count++;
      cells += `<i class="${on ? 'on' : ''}${date === today ? ' today' : ''}${date > today ? ' future' : ''}">${d}</i>`;
    }
    return `<a class="ym" href="#/?m=${key}">
      <div class="ym-head"><b>${cap(MONTHS[m])}</b><span>${count || ''}</span></div>
      <div class="ym-grid">${WEEKDAYS_SHORT.map((w) => `<i class="wd">${w}</i>`).join('')}${cells}</div>
    </a>`;
  };

  el.innerHTML = `
    ${viewSwitch('year', y, y === now.getFullYear() ? now.getMonth() : 0)}
    <div class="cal-head">
      <h1>${y}</h1>
      <a class="icon-btn" href="#/year?y=${y - 1}" aria-label="Año anterior">${icon('left')}</a>
      <a class="icon-btn" href="#/year?y=${y + 1}" aria-label="Año siguiente">${icon('right')}</a>
    </div>
    <div class="card year-total">
      <div><b class="num">${trained.size}</b><span class="num">/${daysInYear}</span></div>
      <div class="muted small">días entrenados · ${pct}%</div>
      <div class="bar"><div style="width:${pct}%"></div></div>
    </div>
    <div class="year-grid">${Array.from({ length: 12 }, (_, m) => month(m)).join('')}</div>
  `;
}
