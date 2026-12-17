// Pequeño envoltorio sobre IndexedDB. Todos los datos viven en el dispositivo.
import { SEED_EXERCISES } from './data/exercises.js';

const DB_NAME = 'gymlog';
const DB_VERSION = 1;
export const STORES = ['exercises', 'routines', 'workouts', 'meta'];

let dbPromise = null;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('exercises', { keyPath: 'id' });
        db.createObjectStore('routines', { keyPath: 'id' });
        const w = db.createObjectStore('workouts', { keyPath: 'id' });
        w.createIndex('date', 'date');
        db.createObjectStore('meta', { keyPath: 'key' });
      };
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

export const getAll = (store) => run(store, 'readonly', (tx) => tx.objectStore(store).getAll());
export const get = (store, id) => run(store, 'readonly', (tx) => tx.objectStore(store).get(id));
export const put = (store, obj) => run(store, 'readwrite', (tx) => tx.objectStore(store).put(obj));
export const del = (store, id) => run(store, 'readwrite', (tx) => tx.objectStore(store).delete(id));

export async function getMeta(key, fallback = null) {
  const row = await get('meta', key);
  return row === undefined ? fallback : row.value;
}
export const setMeta = (key, value) => put('meta', { key, value });
export const delMeta = (key) => del('meta', key);

export async function seedIfEmpty() {
  if (await getMeta('seeded')) return;
  await run(['exercises', 'meta'], 'readwrite', (tx) => {
    const s = tx.objectStore('exercises');
    for (const ex of SEED_EXERCISES) s.put(ex);
    tx.objectStore('meta').put({ key: 'seeded', value: true });
  });
}

export async function exportAll() {
  const [exercises, routines, workouts, meta] = await Promise.all(STORES.map(getAll));
  return {
    app: 'gymlog',
    version: 1,
    exportedAt: new Date().toISOString(),
    exercises,
    routines,
    workouts,
    meta: meta.filter((m) => m.key !== 'activeId'),
  };
}

/** replace=true borra todo antes; replace=false añade/actualiza por id. */
export async function importAll(data, { replace = true } = {}) {
  if (!data || data.app !== 'gymlog' || !Array.isArray(data.workouts) || !Array.isArray(data.exercises)) {
    throw new Error('El archivo no es una copia de seguridad de GymLog');
  }
  await run(STORES, 'readwrite', (tx) => {
    if (replace) for (const name of STORES) tx.objectStore(name).clear();
    for (const ex of data.exercises) tx.objectStore('exercises').put(ex);
    for (const r of data.routines || []) tx.objectStore('routines').put(r);
    for (const w of data.workouts) tx.objectStore('workouts').put(w);
    if (replace) for (const m of data.meta || []) tx.objectStore('meta').put(m);
    tx.objectStore('meta').put({ key: 'seeded', value: true });
  });
}

export async function exerciseMap() {
  const list = await getAll('exercises');
  return new Map(list.map((e) => [e.id, e]));
}
