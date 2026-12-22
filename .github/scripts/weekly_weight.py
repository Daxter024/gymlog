"""Envía la notificación push del peso de los lunes (ver js/push.js y docs/DISENO_TECNICO.md §10.4).

Lo ejecuta .github/workflows/weekly-weight.yml. Lee del gist de la copia en la nube:
  - push-subscriptions.json: suscripciones de los móviles que activaron el aviso;
  - gymlog-backup.json: para no avisar si esa semana ya tiene peso.
"""
import datetime
import json
import os
import sys
import urllib.request
import zoneinfo

from pywebpush import WebPushException, webpush

TZ = zoneinfo.ZoneInfo('Europe/Madrid')
START = datetime.date(2027, 1, 4)  # primer lunes de 2027
HOUR = 8
SUBJECT = 'https://daxter024.github.io'  # py_vapid solo acepta mailto: o https://dominio (sin ruta)

gist_id = os.environ['GIST_ID'].strip()
owner = os.environ.get('GIST_OWNER', 'Daxter024')
event = os.environ.get('EVENT', '')
schedule = os.environ.get('SCHEDULE', '')
force = event == 'workflow_dispatch'
now = datetime.datetime.now(TZ)


def log(msg):
    print(msg, flush=True)


if not force:
    # Hay dos crons (6:07 y 7:07 UTC). Solo actúa el que corresponde a las 8:07 en Madrid
    # según sea horario de verano (UTC+2) o de invierno (UTC+1).
    utc_hour = HOUR - int(now.utcoffset().total_seconds() // 3600)
    if schedule.split()[1:2] != [str(utc_hour)]:
        log(f'Cron {schedule!r}: no es el de las {HOUR}:00 en Madrid hoy. Nada que hacer.')
        sys.exit(0)
    if now.date() < START:
        log(f'Aún no es {START}. Nada que hacer.')
        sys.exit(0)


def fetch(name):
    urls = [
        f'https://gist.githubusercontent.com/{owner}/{gist_id}/raw/{name}',
        f'https://api.github.com/gists/{gist_id}',
    ]
    for url in urls:
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'gymlog-weekly-weight', 'Cache-Control': 'no-cache'})
            with urllib.request.urlopen(req, timeout=30) as r:
                body = r.read().decode()
            if 'api.github.com' in url:
                f = json.loads(body)['files'].get(name)
                if not f:
                    return None
                body = f['content'] if not f.get('truncated') else urllib.request.urlopen(f['raw_url'], timeout=30).read().decode()
            return json.loads(body)
        except Exception as e:  # noqa: BLE001
            log(f'No se pudo leer {name} de {url.split("/")[2]}: {e}')
    return None


monday = (now.date() - datetime.timedelta(days=now.weekday())).isoformat()

if not force:
    backup = fetch('gymlog-backup.json') or {}
    done = [b for b in backup.get('body', []) if b.get('week') == monday]
    if done:
        log(f'La semana {monday} ya tiene peso ({done[0].get("weight")} kg). No se avisa.')
        sys.exit(0)

subs = fetch('push-subscriptions.json') or []
if not subs:
    log('No hay ningún móvil con el aviso activado (push-subscriptions.json vacío o sin crear).')
    sys.exit(0)

key_path = os.path.join(os.environ.get('RUNNER_TEMP', '/tmp'), 'vapid.pem')
with open(key_path, 'w') as f:
    f.write(os.environ['VAPID_PRIVATE_KEY'])

payload = json.dumps({
    'title': 'Peso del lunes ⚖️',
    'body': 'Apunta tu peso de esta semana.' if not force else 'Prueba del aviso del lunes. Toca para apuntar tu peso.',
    'url': '#/body?add=1',
    'tag': f'body-{monday}',
})

ok = 0
for s in subs:
    host = s.get('endpoint', '').split('/')[2] if s.get('endpoint') else '?'
    try:
        webpush(
            subscription_info={'endpoint': s['endpoint'], 'keys': s['keys']},
            data=payload,
            vapid_private_key=key_path,
            vapid_claims={'sub': SUBJECT},
            ttl=12 * 3600,
            headers={'Urgency': 'high'},
        )
        ok += 1
        log(f'Enviado a {host}')
    except WebPushException as e:
        code = getattr(e.response, 'status_code', None)
        hint = ' (suscripción caducada: vuelve a activar el aviso en la app)' if code in (404, 410) else ''
        log(f'Fallo en {host}: {code} {e}{hint}')

os.remove(key_path)
log(f'{ok}/{len(subs)} notificaciones enviadas.')
sys.exit(0 if ok else 1)  # si no llega a ninguno, GitHub avisa por correo del fallo
