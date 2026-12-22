import * as db from '../db.js';
import { confirmSheet, actionSheet, toast, openSheet } from '../ui.js';
import { todayStr, fmtDateShort, esc } from '../utils.js';
import * as cloud from '../cloud.js';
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
  const cs = await cloud.status();

  el.innerHTML = `
    <div class="page-head"><h1>Ajustes</h1></div>

    <div class="section-title">Entrenamiento</div>
    <div class="list">
      <label class="setting-row">
        <div class="grow"><b>Descanso entre series</b><div class="muted small">Se inicia al completar una serie</div></div>
        <select data-rest>${REST_OPTIONS.map((s) => `<option value="${s}" ${s === rest ? 'selected' : ''}>${restLabel(s)}</option>`).join('')}</select>
      </label>
    </div>

    <div class="section-title">Copia en la nube</div>
    <div class="card cloud-card">
      ${cs.connected ? `
        <p style="margin:0 0 4px">☁️ Conectado a GitHub${cs.login ? ` como <b>@${esc(cs.login)}</b>` : ''}</p>
        <p class="muted small" style="margin:0 0 14px">
          Se copia sola al terminar cada entreno y al cambiar datos.<br>
          Última copia: <b>${cs.last ? agoTime(cs.last) : 'todavía no'}</b>
          ${cs.gistId ? ` · <a href="https://gist.github.com/${esc(cs.gistId)}" target="_blank" rel="noopener" style="color:var(--accent-2)">ver en GitHub</a>` : ''}
        </p>
        ${cs.error ? `<p class="small" style="margin:-6px 0 14px;color:var(--danger)">⚠️ ${esc(cs.error)}</p>` : ''}
        <div class="btn-row">
          <button class="btn btn-primary" data-cloud-now>Copiar ahora</button>
          <button class="btn" data-cloud-restore>Recuperar</button>
        </div>
        <button class="btn btn-ghost btn-block btn-sm" data-cloud-off style="margin-top:8px">Desconectar este móvil</button>`
    : `
        <p style="margin:0 0 4px"><b>Guarda tus entrenos en tu GitHub</b></p>
        <p class="muted small" style="margin:0 0 14px">Copia automática en un gist secreto de tu cuenta. Si pierdes o cambias de móvil, lo recuperas todo con la misma clave.</p>
        <button class="btn btn-primary btn-block" data-cloud-on>Conectar con GitHub</button>`}
    </div>

    <div class="section-title">Tus datos</div>
    <div class="card">
      <p style="margin:0 0 4px"><b>${total}</b> entrenamiento${total === 1 ? '' : 's'} guardado${total === 1 ? '' : 's'} en este dispositivo.</p>
      <p class="muted small" style="margin:0 0 14px">
        ${cs.connected ? 'Además de la copia en la nube, puedes exportar un archivo.' : 'Los datos solo viven en este navegador. Haz copias de seguridad de vez en cuando.'}<br>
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

  const refresh = () => settingsView(el);
  el.querySelector('[data-cloud-on]')?.addEventListener('click', () => connectSheet(refresh));
  el.querySelector('[data-cloud-now]')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    e.target.textContent = 'Copiando…';
    try {
      const r = await cloud.backupNow({ force: true });
      toast(r === 'subida' ? 'Copia guardada en GitHub' : 'Ya estaba al día');
    } catch (err) { toast(err.message); }
    refresh();
  });
  el.querySelector('[data-cloud-restore]')?.addEventListener('click', async () => {
    const mode = await actionSheet('Recuperar la copia de la nube', [
      { label: 'Añadir a mis datos', value: 'merge', primary: true },
      { label: 'Reemplazar todo por la nube', value: 'replace', danger: true },
    ]);
    if (!mode) return;
    if (mode === 'replace' && !(await confirmSheet('Se borrarán los datos de este móvil y se sustituirán por la copia de la nube. ¿Continuar?', { ok: 'Reemplazar', danger: true }))) return;
    try {
      const n = await cloud.restore(mode === 'replace');
      toast(`Recuperados ${n} entrenamientos`);
    } catch (err) { toast(err.message); }
    refresh();
  });
  el.querySelector('[data-cloud-off]')?.addEventListener('click', async () => {
    if (!(await confirmSheet('Este móvil dejará de copiar en GitHub y de recibir el aviso del lunes. La copia que ya está en la nube no se borra.', { ok: 'Desconectar' }))) return;
    await import('../push.js').then((p) => p.disable()).catch(() => {}); // deja de recibir el aviso del lunes
    await cloud.disconnect();
    toast('Desconectado');
    refresh();
  });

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

function agoTime(ms) {
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  return fmtDateShort(new Date(ms).toISOString().slice(0, 10));
}

/** Hoja para conectar: instrucciones, pegar la clave y decidir qué hacer si ya hay copia. */
function connectSheet(done) {
  openSheet(
    `<h2>Conectar con GitHub</h2>
     <ol class="cloud-steps">
       <li>Abre <a href="${cloud.TOKEN_URL}" target="_blank" rel="noopener">este enlace</a> (con tu sesión de GitHub iniciada).</li>
       <li>Deja marcado solo <b>gist</b>. En <i>Expiration</i> elige <b>No expiration</b> o la fecha que quieras.</li>
       <li>Pulsa <b>Generate token</b>, copia la clave (empieza por <code>ghp_</code>) y pégala aquí.</li>
     </ol>
     <form>
       <label class="field"><span>Clave de acceso</span>
         <input class="input" name="token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ghp_…" required></label>
       <p class="muted small" style="margin:-4px 0 12px">La clave se guarda solo en este móvil y solo permite crear y editar gists. No se incluye al exportar.</p>
       <p class="small" data-err style="color:var(--danger);margin:0 0 10px" hidden></p>
       <div class="sheet-actions">
         <button class="btn btn-primary" type="submit">Conectar</button>
         <button class="btn btn-ghost" type="button" data-cancel>Cancelar</button>
       </div>
     </form>`,
    {
      onMount(s, close) {
        const form = s.querySelector('form');
        const err = s.querySelector('[data-err]');
        const btn = form.querySelector('[type=submit]');
        s.querySelector('[data-cancel]').onclick = close;
        form.onsubmit = async (e) => {
          e.preventDefault();
          const token = form.token.value.trim();
          if (!token) return;
          btn.disabled = true;
          btn.textContent = 'Comprobando…';
          err.hidden = true;
          try {
            const { login, remote } = await cloud.probe(token);
            let mode = 'new';
            if (remote) {
              const n = remote.data.workouts?.length ?? 0;
              const when = remote.data.exportedAt ? fmtDateShort(remote.data.exportedAt.slice(0, 10)) : '';
              mode = await actionSheet(`Ya tienes una copia en la nube${when ? ` del ${when}` : ''} con ${n} entrenamientos`, [
                { label: 'Juntarla con este móvil', value: 'merge', primary: true },
                { label: 'Usar solo la de la nube (borra este móvil)', value: 'replace', danger: true },
                { label: 'Sobrescribir la nube con este móvil', value: 'overwrite' },
              ]);
              if (!mode) throw new Error('Conexión cancelada');
              if (mode === 'replace' && !(await confirmSheet('Se borrarán los datos de este móvil y se usarán los de la nube. ¿Continuar?', { ok: 'Usar la nube', danger: true }))) throw new Error('Conexión cancelada');
            }
            await cloud.connect(token, login, remote, mode);
            toast(remote && mode !== 'overwrite' ? 'Conectado y datos recuperados' : 'Conectado: copia guardada en GitHub');
            close();
            done();
          } catch (e2) {
            err.textContent = e2.message;
            err.hidden = false;
            btn.disabled = false;
            btn.textContent = 'Conectar';
          }
        };
      },
    },
  );
}
