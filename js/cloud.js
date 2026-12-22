// Copia de seguridad automática en un gist secreto de GitHub.
//
// - El usuario pega una clave de acceso (token) con permiso «gist». Se guarda solo en este dispositivo
//   (meta `cloudToken`) y nunca se exporta (db.isLocalMeta).
// - La copia es el mismo JSON que «Exportar», en el archivo FILE de un gist secreto.
// - Se sube sola tras cambiar datos (con espera), al volver a la app y al pasar a segundo plano,
//   pero no durante un entrenamiento en curso (se sube al terminarlo). Solo si algo ha cambiado (hash).
import * as db from './db.js';

const API = 'https://api.github.com';
export const FILE = 'gymlog-backup.json';
export const TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=GymLog%20(copia%20de%20seguridad)';
const K = {
  token: 'cloudToken', login: 'cloudLogin', gist: 'cloudGistId', last: 'cloudLastSync', hash: 'cloudHash', error: 'cloudError',
};
const DELAY = 8000;

function ghMessage(status) {
  if (status === 401) return 'La clave de GitHub no es válida o ha caducado';
  if (status === 403 || status === 429) return 'GitHub ha rechazado la petición (permiso «gist» o límite de peticiones)';
  if (status === 404) return 'No se encuentra la copia en GitHub';
  return `Error de GitHub (${status})`;
}

async function gh(path, { method = 'GET', body, token } = {}) {
  const t = token ?? (await db.getMeta(K.token));
  if (!t) throw new Error('No hay ninguna cuenta de GitHub conectada');
  let res;
  try {
    res = await fetch(API + path, {
      method,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${t}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Sin conexión con GitHub');
  }
  if (!res.ok) {
    const err = new Error(ghMessage(res.status));
    err.status = res.status;
    throw err;
  }
  return res.status === 204 ? null : res.json();
}

/** Hash rápido (FNV-1a) para saber si los datos han cambiado desde la última subida. */
function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `${(h >>> 0).toString(16)}:${str.length}`;
}

async function snapshot() {
  const data = await db.exportAll();
  const { exportedAt, ...rest } = data;
  return { data, hash: hash(JSON.stringify(rest)) };
}

export async function status() {
  const [token, login, gistId, last, error] = await Promise.all(
    [K.token, K.login, K.gist, K.last, K.error].map((k) => db.getMeta(k)),
  );
  return { connected: !!token, login, gistId, last, error };
}

/** Comprueba la clave y devuelve el usuario de GitHub. */
async function checkToken(token) {
  let res;
  try {
    res = await fetch(`${API}/user`, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` } });
  } catch {
    throw new Error('Sin conexión con GitHub');
  }
  if (!res.ok) throw new Error(ghMessage(res.status));
  const scopes = res.headers.get('X-OAuth-Scopes'); // null con claves «fine-grained»
  if (scopes !== null && !scopes.split(',').map((x) => x.trim()).includes('gist')) {
    throw new Error('La clave no tiene el permiso «gist». Crea otra marcando «gist».');
  }
  return (await res.json()).login;
}

/** Busca una copia ya existente en la cuenta (p. ej. hecha desde otro móvil). */
async function findBackup(token) {
  for (let page = 1; page <= 5; page++) {
    const list = await gh(`/gists?per_page=100&page=${page}`, { token });
    const g = list.find((x) => x.files?.[FILE]);
    if (g) return g;
    if (list.length < 100) return null;
  }
  return null;
}

async function readGist(id, token) {
  const g = await gh(`/gists/${id}`, { token });
  const f = g.files?.[FILE];
  if (!f) throw new Error('El gist no contiene una copia de GymLog');
  const text = f.truncated ? await (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content;
  return JSON.parse(text);
}

/**
 * Paso 1 de la conexión: valida la clave y mira si ya hay copia en la nube.
 * Devuelve { login, remote: { id, data } | null }. No guarda nada todavía.
 */
export async function probe(token) {
  const login = await checkToken(token);
  const g = await findBackup(token);
  return { login, remote: g ? { id: g.id, data: await readGist(g.id, token) } : null };
}

/**
 * Paso 2: guarda la conexión. mode: 'merge' | 'replace' (con la copia remota) | 'overwrite' | 'new'.
 */
export async function connect(token, login, remote, mode) {
  if (remote && (mode === 'merge' || mode === 'replace')) {
    await db.importAll(remote.data, { replace: mode === 'replace' });
  }
  await db.setMeta(K.token, token);
  await db.setMeta(K.login, login);
  await db.delMeta(K.hash);
  if (remote) await db.setMeta(K.gist, remote.id); else await db.delMeta(K.gist);
  return backupNow({ force: true });
}

export async function disconnect() {
  for (const k of Object.values(K)) await db.delMeta(k);
}

/** Descarga la copia de la nube y la aplica (añadir o reemplazar). */
export async function restore(replace) {
  const gistId = await db.getMeta(K.gist);
  if (!gistId) throw new Error('Todavía no hay copia en la nube');
  const data = await readGist(gistId);
  await db.importAll(data, { replace });
  return data.workouts?.length ?? 0;
}

export const PUSH_FILE = 'push-subscriptions.json';

/** Lee y reescribe la lista de suscripciones push del gist (una por móvil, por endpoint). */
async function editPushList(fn) {
  let gistId = await db.getMeta(K.gist);
  if (!gistId) { await backupNow({ force: true }); gistId = await db.getMeta(K.gist); }
  const g = await gh(`/gists/${gistId}`);
  const f = g.files?.[PUSH_FILE];
  let list = [];
  try { list = f ? JSON.parse(f.truncated ? await (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content) : []; } catch { list = []; }
  const next = fn(Array.isArray(list) ? list : []);
  await gh(`/gists/${gistId}`, { method: 'PATCH', body: { files: { [PUSH_FILE]: { content: JSON.stringify(next, null, 1) } } } });
}

export const savePushSubscription = (sub, replaceEndpoint = null) => editPushList((list) => [
  ...list.filter((x) => x.endpoint !== sub.endpoint && x.endpoint !== replaceEndpoint),
  { ...sub, addedAt: new Date().toISOString(), ua: navigator.userAgent.slice(0, 120) },
]);
export const removePushSubscription = (endpoint) => editPushList((list) => list.filter((x) => x.endpoint !== endpoint));

let running = null;
let again = false;

/** Sube la copia si ha cambiado algo (o siempre con force). Devuelve 'subida' | 'sin cambios'. */
export function backupNow({ force = false } = {}) {
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      if (!(await db.getMeta(K.token))) return 'sin conexión';
      const snap = await snapshot();
      if (!force && snap.hash === (await db.getMeta(K.hash))) return 'sin cambios';
      const files = { [FILE]: { content: JSON.stringify(snap.data) } };
      let gistId = await db.getMeta(K.gist);
      try {
        if (gistId) await gh(`/gists/${gistId}`, { method: 'PATCH', body: { files } });
      } catch (e) {
        if (e.status !== 404) throw e;
        gistId = null; // el gist se borró en GitHub: crear otro
      }
      if (!gistId) {
        const g = await gh('/gists', { method: 'POST', body: { description: 'Copia de seguridad de GymLog', public: false, files } });
        await db.setMeta(K.gist, g.id);
      }
      await db.setMeta(K.hash, snap.hash);
      await db.setMeta(K.last, Date.now());
      await db.delMeta(K.error);
      return 'subida';
    } catch (e) {
      await db.setMeta(K.error, e.message);
      throw e;
    } finally {
      running = null;
      if (again) { again = false; schedule(DELAY); }
    }
  })();
  return running;
}

let timer = null;
function schedule(ms = DELAY) {
  clearTimeout(timer);
  timer = setTimeout(auto, ms);
}

async function auto({ evenIfActive = false } = {}) {
  clearTimeout(timer);
  timer = null;
  if (!navigator.onLine) return;
  if (!(await db.getMeta(K.token))) return;
  if (!evenIfActive && (await db.getMeta('activeId'))) return; // se sube al terminar el entreno
  backupNow().catch(() => {}); // el error queda en meta y se ve en Ajustes
}

/** Se llama una vez al arrancar la app. */
export function initCloud() {
  db.onWrite(() => schedule());
  schedule(3000);
  window.addEventListener('online', () => schedule(2000));
  document.addEventListener('visibilitychange', () => {
    // Al salir de la app se intenta subir ya lo pendiente; al volver, se comprueba.
    if (document.visibilityState === 'hidden') { if (timer) auto({ evenIfActive: true }); } else schedule(2000);
  });
}
