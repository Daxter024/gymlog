// Notificación de los lunes (peso corporal) con Web Push, sin servidor propio:
//  1. La app se suscribe con la clave pública VAPID y guarda la suscripción en el gist de la copia
//     en la nube (archivo push-subscriptions.json, ver cloud.js).
//  2. La GitHub Action .github/workflows/weekly-weight.yml se ejecuta cada lunes a las 8:00 (Madrid),
//     lee el gist y envía la notificación firmada con la clave privada (secreto VAPID_PRIVATE_KEY).
//  3. sw.js la muestra y, al tocarla, abre #/body?add=1.
import * as db from './db.js';
import * as cloud from './cloud.js';

export const VAPID_PUBLIC = 'BCtATl2Suu3rV7hm4Hk1uKutJG5VRF4Pf3S0mPHFMHGzABVH2EK1OXtk8SXDHzdY8rXYiy8TlY7XMDSShiXOtUM';
const META = 'cloudPushEndpoint'; // «cloud*»: del dispositivo, no se exporta

function keyBytes(b64) {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

async function currentSub() {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

/** state: unsupported | denied | needs-cloud | off | on */
export async function status() {
  if (!supported()) return { state: 'unsupported' };
  if (Notification.permission === 'denied') return { state: 'denied' };
  const [saved, cs] = await Promise.all([db.getMeta(META), cloud.status()]);
  if (!cs.connected) return { state: 'needs-cloud' };
  const sub = Notification.permission === 'granted' ? await currentSub() : null;
  return { state: sub && saved ? 'on' : 'off' };
}

export function describe(st) {
  switch (st.state) {
    case 'unsupported':
      return isIOS()
        ? 'En iPhone las notificaciones solo funcionan con la app instalada en la pantalla de inicio (Compartir → Añadir a pantalla de inicio) e iOS 16.4 o superior.'
        : 'Este navegador no admite notificaciones. Instala la app desde Chrome.';
    case 'denied':
      return 'Has bloqueado las notificaciones. Actívalas en los ajustes del navegador o del móvil para esta app.';
    case 'needs-cloud':
      return 'Para recibirlas, primero conecta la copia en la nube en Ajustes (la notificación se envía desde tu GitHub).';
    case 'on':
      return 'Activado en este móvil. Si el lunes no has apuntado tu peso, te llegará un aviso a partir de las 8:00. También te lo pedirá la app al abrirla.';
    default:
      return 'Te llegará un aviso cada lunes a partir de las 8:00 para apuntar tu peso. La app también te lo pide al abrirla.';
  }
}

export async function enable() {
  if (!supported()) throw new Error('Este navegador no admite notificaciones');
  if (!(await cloud.status()).connected) throw new Error('Primero conecta la copia en la nube en Ajustes');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('No se ha dado permiso para notificaciones');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC) });
  await cloud.savePushSubscription(sub.toJSON());
  await db.setMeta(META, sub.endpoint);
}

export async function disable() {
  const sub = await currentSub();
  const endpoint = sub?.endpoint || (await db.getMeta(META));
  if (sub) await sub.unsubscribe();
  if (endpoint) await cloud.removePushSubscription(endpoint).catch(() => {});
  await db.delMeta(META);
}

/** Muestra una notificación local para comprobar que se ven (no pasa por GitHub). */
export async function test() {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification('Peso del lunes', {
    body: 'Así se verá el aviso. Toca para apuntar tu peso.',
    icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'body-weight', data: { url: '#/body?add=1' },
  });
}

/** Al arrancar: si el navegador ha renovado la suscripción, vuelve a guardarla en el gist. */
export async function refresh() {
  try {
    if (!supported() || Notification.permission !== 'granted') return;
    const saved = await db.getMeta(META);
    if (!saved) return;
    const sub = await currentSub();
    if (sub && sub.endpoint !== saved) {
      await cloud.savePushSubscription(sub.toJSON(), saved);
      await db.setMeta(META, sub.endpoint);
    }
  } catch { /* se reintenta en el próximo arranque */ }
}
