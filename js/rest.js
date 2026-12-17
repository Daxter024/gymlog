// Temporizador de descanso global (sobrevive a los cambios de pantalla).
import { icon } from './ui.js';
import { fmtElapsed } from './utils.js';

const bar = () => document.getElementById('rest-bar');
let endAt = 0;
let total = 0;
let timer = null;
let hideTimer = null;

function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.2);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch { /* sin audio */ }
}

function render() {
  const el = bar();
  const left = endAt - Date.now();
  if (left <= 0) {
    clearInterval(timer);
    timer = null;
    el.classList.add('finished');
    el.innerHTML = `<div class="grow"><span class="rest-time">¡A por la siguiente!</span><span class="rest-label">Descanso terminado</span></div>
      <button class="btn btn-sm" data-rest="close">OK</button>`;
    navigator.vibrate?.([200, 100, 200]);
    beep();
    clearTimeout(hideTimer);
    hideTimer = setTimeout(stop, 6000);
    return;
  }
  const pct = Math.max(0, Math.min(100, (left / (total * 1000)) * 100));
  if (!el.querySelector('.rest-time') || el.classList.contains('finished')) {
    el.classList.remove('finished');
    el.innerHTML = `${icon('clock')}
      <div class="grow"><span class="rest-label">Descanso</span><span class="rest-time"></span></div>
      <button class="btn btn-sm" data-rest="-15">−15</button>
      <button class="btn btn-sm" data-rest="+15">+15</button>
      <button class="btn btn-sm btn-soft" data-rest="skip">Saltar</button>
      <div class="progress"></div>`;
  }
  el.querySelector('.rest-time').textContent = fmtElapsed(left + 999);
  el.querySelector('.progress').style.width = `${pct}%`;
}

export function startRest(seconds) {
  if (!seconds) return;
  clearTimeout(hideTimer);
  total = seconds;
  endAt = Date.now() + seconds * 1000;
  bar().hidden = false;
  render();
  clearInterval(timer);
  timer = setInterval(render, 250);
}

export function stop() {
  clearInterval(timer);
  clearTimeout(hideTimer);
  timer = null;
  const el = bar();
  el.hidden = true;
  el.classList.remove('finished');
  el.innerHTML = '';
}

export function initRest() {
  bar().addEventListener('click', (e) => {
    const b = e.target.closest('[data-rest]');
    if (!b) return;
    const a = b.dataset.rest;
    if (a === 'skip' || a === 'close') return stop();
    const delta = a === '+15' ? 15 : -15;
    endAt += delta * 1000;
    total = Math.max(total + delta, 1);
    render();
  });
}
