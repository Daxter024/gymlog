import * as db from '../db.js';
import { confirmSheet, actionSheet, toast } from '../ui.js';
import { todayStr, fmtDateShort } from '../utils.js';
import { isFinished } from '../stats.js';
import { appVersion } from '../update.js';

const REST_OPTIONS = [0, 45, 60, 90, 120, 150, 180, 240, 300];
const restLabel = (s) => (s === 0 ? 'Desactivado' : s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`);

export default async function settingsView(el) {
  const [rest, workouts, lastBackup] = await Promise.all([
    db.getMeta('restSeconds', 90), db.getAll('workouts'), db.getMeta('lastBackup'),
  ]);
  const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : null;
  const total = workouts.filter(isFinished).length;
  const version = await appVersion();

  el.innerHTML = `
    <div class="page-head"><h1>Ajustes</h1></div>

    <div class="section-title">Entrenamiento</div>
    <div class="list">
      <label class="setting-row">
        <div class="grow"><b>Descanso entre series</b><div class="muted small">Se inicia al completar una serie</div></div>
        <select data-rest>${REST_OPTIONS.map((s) => `<option value="${s}" ${s === rest ? 'selected' : ''}>${restLabel(s)}</option>`).join('')}</select>
      </label>
    </div>

    <div class="section-title">Tus datos</div>
    <div class="card">
      <p style="margin:0 0 4px"><b>${total}</b> entrenamiento${total === 1 ? '' : 's'} guardado${total === 1 ? '' : 's'} en este dispositivo.</p>
      <p class="muted small" style="margin:0 0 14px">
        Los datos solo viven en este navegador. Haz copias de seguridad de vez en cuando.<br>
        Última copia: <b>${lastBackup ? fmtDateShort(lastBackup) : 'nunca'}</b>
      </p>
      <div class="btn-row">
        <button class="btn btn-primary" data-export>Exportar copia</button>
        <button class="btn" data-import>Importar</button>
      </div>
      <input type="file" accept="application/json,.json" data-file hidden>
    </div>
    ${persisted === false ? `
      <div class="card">
        <p style="margin:0 0 12px" class="small">El navegador podría borrar los datos si se queda sin espacio. Puedes pedirle que los conserve.</p>
        <button class="btn btn-sm btn-soft" data-persist>Proteger almacenamiento</button>
      </div>` : ''}
    ${persisted ? '<p class="muted small" style="margin:0 4px">✅ Almacenamiento protegido por el navegador.</p>' : ''}

    <p class="muted small" style="text-align:center;margin-top:32px">GymLog${version ? ` · versión ${version.startsWith('__') ? 'de desarrollo' : version}` : ''}</p>
  `;

  el.querySelector('[data-rest]').onchange = async (e) => {
    await db.setMeta('restSeconds', +e.target.value);
    toast('Guardado');
  };

  el.querySelector('[data-export]').onclick = async () => {
    const data = await db.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const name = `gymlog-${todayStr()}.json`;
    const file = new File([blob], name, { type: 'application/json' });
    // En el móvil, el menú de compartir permite guardarlo en Archivos/Drive.
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Copia de GymLog' });
        await db.setMeta('lastBackup', todayStr());
        return settingsView(el);
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    await db.setMeta('lastBackup', todayStr());
    settingsView(el);
  };

  const fileInput = el.querySelector('[data-file]');
  el.querySelector('[data-import]').onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data?.app !== 'gymlog') throw new Error('El archivo no es una copia de seguridad de GymLog');
      const n = data.workouts?.length ?? 0;
      const mode = await actionSheet(`El archivo tiene ${n} entrenamientos`, [
        { label: 'Añadir a mis datos', value: 'merge', primary: true },
        { label: 'Reemplazar todo por la copia', value: 'replace', danger: true },
      ]);
      if (!mode) return;
      if (mode === 'replace' && !(await confirmSheet('Se borrarán TODOS tus datos actuales y se sustituirán por la copia. ¿Continuar?', { ok: 'Reemplazar', danger: true }))) return;
      await db.importAll(data, { replace: mode === 'replace' });
      toast(mode === 'replace' ? 'Copia importada' : `Añadidos ${n} entrenamientos`);
      settingsView(el);
    } catch (err) {
      toast(err.message.includes('GymLog') ? err.message : 'No se pudo leer el archivo');
    }
  };

  el.querySelector('[data-persist]')?.addEventListener('click', async () => {
    const ok = await navigator.storage.persist();
    toast(ok ? 'Almacenamiento protegido' : 'El navegador no lo ha permitido (instala la app para mejorarlo)');
    settingsView(el);
  });
}
