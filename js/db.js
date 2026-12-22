// Pequeño envoltorio sobre IndexedDB. Todos los datos viven en el dispositivo.
import { CATALOG, CATALOG_VERSION } from './data/exercises.js';

const DB_NAME = 'gymlog';
const DB_VERSION = 2;
export const STORES = ['exercises', 'routines', 'workouts', 'meta', 'body'];

let dbPromise = null;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = req.result;
        if (e.oldVersion < 1) {
          db.createObjectStore('exercises', { keyPath: 'id' });
          db.createObjectStore('routines', { keyPath: 'id' });
          const w = db.createObjectStore('workouts', { keyPath: 'id' });
          w.createIndex('date', 'date');
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        // v2: peso corporal semanal. Clave = lunes de la semana (YYYY-MM-DD).
        if (e.oldVersion < 2) db.createObjectStore('body', { keyPath: 'week' });
      };
      req.onblocked = () => reject(new Error('Cierra la app en otras pestañas y vuelve a abrirla'));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function run(storeNames, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    let result;
    const req = fn(tx);
    if (req) req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// Aviso de cambios en los datos del usuario (no en `meta`): lo usa cloud.js para la copia automática.
const writeListeners = new Set();
export const onWrite = (fn) => writeListeners.add(fn);
const notify = (store) => { if (store !== 'meta') writeListeners.forEach((fn) => fn(store)); };

/** Claves de `meta` que son de este dispositivo: no se exportan ni se pisan al importar. */
export const isLocalMeta = (key) => key === 'activeId' || key.startsWith('cloud');

export const getAll = (store) => run(store, 'readonly', (tx) => tx.objectStore(store).getAll());
export const get = (store, id) => run(store, 'readonly', (tx) => tx.objectStore(store).get(id));
export const put = (store, obj) => run(store, 'readwrite', (tx) => tx.objectStore(store).put(obj)).then((r) => { notify(store); return r; });
export const del = (store, id) => run(store, 'readwrite', (tx) => tx.objectStore(store).delete(id)).then((r) => { notify(store); return r; });

export async function getMeta(key, fallback = null) {
  const row = await get('meta', key);
  return row === undefined ? fallback : row.value;
}
export const setMeta = (key, value) => put('meta', { key, value });
export const delMeta = (key) => del('meta', key);

/**
 * Mantiene el catálogo al día sin pisar lo que haya cambiado el usuario. Se ejecuta en cada arranque
 * y tras importar:
 *  - añade los ejercicios del catálogo que falten (también a quien ya tenga datos);
 *  - rellena campos que no existan (zona, variante, peso por lado);
 *  - si CATALOG_VERSION ha subido, sobrescribe zona y tipo de variante con los del catálogo.
 * Nunca cambia nombre, músculo ni peso por lado ya definidos, ni toca los ejercicios propios.
 */
export async function syncCatalog() {
  const [current, version] = await Promise.all([getAll('exercises'), getMeta('catalogVersion', 0)]);
  const byId = new Map(current.map((e) => [e.id, e]));
  const forceZones = version < CATALOG_VERSION;
  const changes = [];
  for (const cat of CATALOG) {
    const ex = byId.get(cat.id);
    if (!ex) { changes.push({ ...cat }); continue; }
    const next = { ...ex };
    for (const f of ['zone', 'variation', 'perSide', 'muscle']) {
      if (next[f] === undefined && cat[f] !== undefined) next[f] = cat[f];
    }
    if (forceZones) {
      next.zone = cat.zone;
      if (cat.variation) next.variation = cat.variation; else delete next.variation;
    }
    next.isCustom = false;
    if (JSON.stringify(next) !== JSON.stringify(ex)) changes.push(next);
  }
  if (!changes.length && !forceZones) return 0;
  await run(['exercises', 'meta'], 'readwrite', (tx) => {
    const s = tx.objectStore('exercises');
    for (const ex of changes) s.put(ex);
    tx.objectStore('meta').put({ key: 'catalogVersion', value: CATALOG_VERSION });
  });
  return changes.length;
}

export async function exportAll() {
  const [exercises, routines, workouts, meta, body] = await Promise.all(STORES.map(getAll));
  return {
    app: 'gymlog',
    version: 1,
    exportedAt: new Date().toISOString(),
    exercises,
    routines,
    workouts,
    body,
    meta: meta.filter((m) => !isLocalMeta(m.key)), // nunca exporta la clave de GitHub
  };
}

/** replace=true borra todo antes; replace=false añade/actualiza por id. */
export async function importAll(data, { replace = true } = {}) {
  if (!data || data.app !== 'gymlog' || !Array.isArray(data.workouts) || !Array.isArray(data.exercises)) {
    throw new Error('El archivo no es una copia de seguridad de GymLog');
  }
  const keep = replace ? (await getAll('meta')).filter((m) => m.key.startsWith('cloud')) : [];
  await run(STORES, 'readwrite', (tx) => {
    if (replace) for (const name of STORES) tx.objectStore(name).clear();
    for (const m of keep) tx.objectStore('meta').put(m);
    for (const ex of data.exercises) tx.objectStore('exercises').put(ex);
    for (const r of data.routines || []) tx.objectStore('routines').put(r);
    for (const w of data.workouts) tx.objectStore('workouts').put(w);
    for (const b of data.body || []) tx.objectStore('body').put(b); // copias antiguas no lo tienen
    if (replace) for (const m of data.meta || []) if (!isLocalMeta(m.key)) tx.objectStore('meta').put(m);
  });
  await syncCatalog();
  notify('workouts');
}

export async function exerciseMap() {
  const list = await getAll('exercises');
  return new Map(list.map((e) => [e.id, e]));
}
