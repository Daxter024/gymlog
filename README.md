# GymLog

App personal para registrar entrenamientos de gimnasio. Es una web instalable en el móvil (PWA): funciona sin conexión y guarda los datos solo en el dispositivo.

## Funcionalidades (v1)

- **Calendario**: marca los días entrenados. Al tocar un día se abre su entrenamiento; si hay varios, primero sale una lista. Un día vacío permite registrar un entrenamiento pasado. Debajo hay un resumen del mes.
- **Entrenar**: entrenamiento vacío o desde una rutina, con columna «Anterior», cronómetro, descanso automático al completar una serie y guardado continuo.
- **Detalle**: duración, volumen, series y récords personales (🏆 PR según el 1RM estimado). Se puede editar, repetir y eliminar.
- **Rutinas**: plantillas con ejercicios y número de series. Los ejercicios se eligen por músculo → zona (p. ej. Pecho → Pectoral superior) → variante (p. ej. inclinación del banco). La rutina de la semana pasada sale primera en Entrenar con la etiqueta «SEMANA PASADA».
- **Copia en la nube** (opcional): en Ajustes → «Conectar con GitHub», con una clave con permiso `gist`. Los datos se copian solos en un gist secreto de tu cuenta y se recuperan en otro móvil con la misma clave.
- **Peso corporal**: en Progreso → «Peso corporal», un registro por semana con gráfica. Desde el lunes 4/1/2027 la app lo pide los lunes a partir de las 8:00 y, con la copia en la nube conectada, envía además una notificación (GitHub Actions + Web Push).
- **Progreso**: ejercicios repetidos en el año con su evolución del 1RM estimado de la mejor serie (peso y repeticiones, sin drop sets), una minigráfica con tendencia y el % de cambio (media de las 3 primeras sesiones frente a las 3 últimas). Se puede filtrar por músculo.
- **Ejercicios** (desde Progreso): unos 50 precargados, más los propios. Cada uno tiene historial y gráfica (1RM estimado, peso máximo, volumen y repeticiones).
- **Ajustes**: tiempo de descanso, y exportar o importar una copia en JSON.

## Ejecutar en local

No hace falta instalar nada: es HTML, CSS y JavaScript sin compilación.

```bash
python3 -m http.server 8000
# abrir http://localhost:8000
```

## Instalar en el móvil

Para instalarla, la app tiene que servirse por **HTTPS**. Vale cualquier hosting estático gratuito: GitHub Pages, Netlify o Cloudflare Pages. Basta con subir la carpeta tal cual.

- **Android (Chrome)**: menú ⋮ → «Instalar aplicación».
- **iPhone (Safari)**: Compartir → «Añadir a pantalla de inicio».

## Datos y copias de seguridad

Los datos están en IndexedDB, en el navegador del dispositivo. Si se borran los datos del navegador se pierden, así que conviene usar **Ajustes → Exportar copia** de vez en cuando.

## Desarrollo

- `js/app.js`: router por hash y arranque.
- `js/db.js`: acceso a IndexedDB.
- `js/stats.js`: volumen, 1RM y récords.
- `js/workouts.js`: crear, terminar y borrar entrenamientos.
- `js/views/`: una pantalla por archivo.
- `sw.js`: caché sin conexión y actualizaciones. **Si añades un archivo, inclúyelo en `ASSETS`** (la Action falla si falta alguno). En local (`__BUILD__`) siempre se sirve lo último de la red.
- `js/update.js`: aviso de «Nueva versión disponible».
- `docs/DISENO_TECNICO.md`: **diseño técnico**: arquitectura, modelo de datos, flujos y recetas para modificar la app. Léelo antes de tocar el código.
- `docs/ESTUDIO_REQUISITOS.md`: estudio de requisitos completo. La sección 1.1 es el alcance actual.

## Publicar una versión nueva

Basta con hacer `git push` a `main`. La Action `.github/workflows/pages.yml` pone el commit como versión en `sw.js` y publica en GitHub Pages. La app instalada detecta la versión nueva al abrirse o al volver a ella (y cada hora) y muestra el aviso **«Nueva versión disponible · Actualizar»**. Los datos se conservan. La versión instalada aparece al final de Ajustes.
