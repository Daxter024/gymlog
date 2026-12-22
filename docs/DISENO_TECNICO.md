# GymLog · Diseño técnico

> Guía para quien vaya a modificar la app: dónde está cada funcionalidad, cómo se relacionan las piezas y qué reglas no hay que romper.
> Versión del documento: 22/12/2026 (peso corporal semanal y aviso de los lunes). Si cambias la arquitectura, actualiza este archivo en el mismo commit.

---

## 1. Visión general

GymLog es una **PWA personal** para registrar entrenamientos de gimnasio. Sus principios:

| Principio | Consecuencia en el código |
|---|---|
| **Sin compilación ni dependencias** | HTML, CSS y JavaScript con módulos ES nativos (`import`/`export`). No hay `package.json`, ni bundler, ni framework. Lo que hay en el repo es exactamente lo que se sirve. |
| **Offline-first** | Un service worker (`sw.js`) guarda en caché todos los archivos. La app funciona sin conexión. |
| **Datos en el dispositivo** | Todo vive en **IndexedDB** del navegador. No hay servidor propio ni cuentas. Copia de seguridad: un JSON que se exporta e importa y, si se conecta GitHub, una copia automática en un gist secreto (§11.1). |
| **Monousuario y en español** | Sin login ni i18n. Los textos están escritos directamente en las vistas. |
| **Renderizado con plantillas** | Cada pantalla genera su HTML con *template strings* y engancha los eventos con delegación. No hay DOM virtual. |

---

## 2. Estructura de archivos

```
app_gym/
├── index.html               Esqueleto: <main>, barra de navegación, avisos flotantes; carga js/app.js
├── manifest.webmanifest     Manifiesto PWA (nombre, iconos, colores, modo standalone)
├── sw.js                    Service worker: caché offline + versión para el aviso de actualización
├── css/styles.css           Todos los estilos (tokens de color, componentes, pantallas)
├── icons/                   Iconos de la app (192, 512, maskable, apple-touch)
├── js/
│   ├── app.js               Arranque, router por hash, barra inferior, aviso de entreno en curso
│   ├── db.js                Acceso a IndexedDB, sincronización del catálogo, exportar/importar
│   ├── stats.js             Cálculos puros: series válidas, volumen, 1RM, récords, progreso, tendencia
│   ├── workouts.js          Ciclo de vida de un entrenamiento (empezar, terminar, borrar, limpiar)
│   ├── picker.js            Selector músculo → zona → variante, hoja de variante y «Nuevo ejercicio»
│   ├── rest.js              Temporizador de descanso global (barra flotante)
│   ├── update.js            Registro del SW y aviso «Nueva versión disponible»
│   ├── cloud.js             Copia automática en un gist secreto de GitHub (§11.1)
│   ├── body.js              Peso corporal semanal: lógica y hoja «Peso de esta semana» (§7.1)
│   ├── push.js              Notificación de los lunes con Web Push (§10.4)
│   ├── ui.js                Iconos SVG, hojas inferiores (sheet), confirmaciones, toasts
│   ├── utils.js             Fechas, formatos numéricos, escape HTML, ids, navegación
│   ├── data/exercises.js    Catálogo: músculos, zonas, tipos de variante y ejercicios (ver §12)
│   └── views/               Una pantalla por archivo (ver §6)
├── docs/
│   ├── ESTUDIO_REQUISITOS.md  Requisitos y alcance (la sección 1.1 es el alcance vigente)
│   └── DISENO_TECNICO.md      Este documento
├── .github/workflows/pages.yml  Despliegue a GitHub Pages
├── .github/workflows/weekly-weight.yml + .github/scripts/weekly_weight.py  Aviso push de los lunes (§10.4)
└── datos/                   ⚠️ No está en git: importador de WhatsApp y copias personales (ver §11)
```

---

## 3. Arquitectura

### 3.1 Capas y dependencias

Las dependencias van **siempre hacia abajo**: una vista puede usar servicios, cálculos y datos, pero `db.js` y `stats.js` no conocen ninguna vista.

```mermaid
flowchart TD
    HTML[index.html] --> APP[app.js<br/>router · nav · banner]
    APP --> VIEWS[views/*.js<br/>pantallas]
    APP --> UPD[update.js]
    APP --> REST[rest.js]
    APP --> CLOUD[cloud.js]
    CLOUD --> DB
    CLOUD -. HTTPS .-> GH[(api.github.com<br/>gist secreto)]

    VIEWS --> WK[workouts.js<br/>ciclo de vida]
    VIEWS --> PICK[picker.js]
    VIEWS --> REST
    VIEWS --> STATS[stats.js<br/>cálculos puros]
    VIEWS --> DB[db.js]
    WK --> DB
    WK --> STATS
    PICK --> DB
    DB --> SEED[data/exercises.js]
    DB --> IDB[(IndexedDB<br/>«gymlog»)]

    UI[ui.js · utils.js<br/>transversales] -.-> VIEWS
    UI -.-> APP

    SW[sw.js<br/>service worker] -. caché .-> HTML
    UPD -. registra / mensajes .-> SW
```

| Capa | Archivos | Regla |
|---|---|---|
| Entrada | `index.html`, `app.js` | Solo enruta y monta. No contiene lógica de negocio. |
| Pantallas | `js/views/*.js` | Leen datos, pintan HTML y responden a eventos. Cada una es independiente. |
| Servicios | `workouts.js`, `picker.js`, `rest.js`, `update.js`, `cloud.js`, `body.js`, `push.js` | Operaciones reutilizables con efectos (BD, DOM global, SW). |
| Dominio | `stats.js` | **Funciones puras** sin acceso a BD ni DOM. Se pueden probar de forma aislada. |
| Datos | `db.js`, `data/exercises.js` | Única puerta a IndexedDB. |
| Transversal | `ui.js`, `utils.js` | Componentes visuales genéricos y utilidades sin estado. |

### 3.2 Arranque

```mermaid
sequenceDiagram
    participant B as Navegador
    participant A as app.js
    participant D as db.js
    participant V as Vista
    participant U as update.js

    B->>A: carga módulo
    A->>A: pinta barra inferior (NAV)
    A->>A: initRest()
    A->>D: syncCatalog()  (añade o completa ejercicios del catálogo)
    A->>A: escucha 'hashchange'
    A->>V: render() de la ruta actual
    A->>A: initCloud()  (copia automática si hay GitHub conectado)
    A->>U: initUpdates(guardar vista actual)
    U->>B: registra sw.js y busca versiones nuevas
```

---

## 4. Router y contrato de las vistas

### 4.1 Rutas (`js/app.js`)

La navegación usa el **hash** (`#/ruta?param=valor`), que funciona en cualquier hosting estático. La tabla `routes` asocia una expresión regular con su vista y con la pestaña que se ilumina:

| Ruta | Vista | Pestaña |
|---|---|---|
| `#/` · `#/?m=2026-12` | `calendar.js` (mes) | Calendario |
| `#/year?y=2026` | `year.js` (año) | Calendario |
| `#/workout/:id` | `workout-detail.js` | Calendario |
| `#/workout/:id/edit` | `workout-edit.js` | Entrenar |
| `#/train` | `train.js` | Entrenar |
| `#/routines` · `#/routines?new=1` | `routines.js` | Rutinas |
| `#/routine/:id` | `routine-edit.js` | Rutinas |
| `#/progress?y=2026` | `progress.js` | Progreso |
| `#/body` · `#/body?add=1` | `body.js` (peso corporal; `add=1` abre la hoja, lo usa la notificación) | Progreso |
| `#/exercises` | `exercises.js` | Progreso |
| `#/exercise/:id` | `exercise-detail.js` | Progreso |
| `#/settings` | `settings.js` | Ajustes |

### 4.2 Contrato de una vista

```js
export default async function miVista(el, args, params) {
  // el:     <div> vacío y todavía fuera del documento; pinta aquí
  // args:   grupos capturados por la regex de la ruta (p. ej. [id])
  // params: URLSearchParams de la query del hash
  // ...
  return async () => { /* limpieza opcional al salir */ };
}
```

Cómo lo usa `render()` en `app.js`:

1. Incrementa un **token**: si mientras se carga una vista el usuario navega a otra, el resultado viejo se descarta.
2. **Espera (`await`) la limpieza de la vista anterior** antes de cargar la nueva. Es crítico: el editor guarda y poda el entrenamiento en su limpieza, y la vista siguiente debe leer ya los datos definitivos.
3. Llama a la vista con un `<div>` nuevo. Si lanza un error, muestra «Algo ha fallado».
4. Sustituye el contenido de `<main>`, sube el scroll arriba, ilumina la pestaña y actualiza el aviso de «entrenamiento en curso».

Reglas al escribir una vista:
- **No toques el DOM fuera de `el`** durante la carga. Las hojas (`openSheet`) sí van al `body`, pero solo en respuesta a eventos.
- Para redirigir sin dejar historial usa `location.replace('#/...')`. Para navegar con historial usa `go('/ruta')` (`utils.js`).
- Engancha eventos con **delegación** sobre `el` (`el.addEventListener('click', e => e.target.closest('[data-act]'))`). Así sobreviven a los repintados internos.
- Si la vista tiene temporizadores (`setInterval`) o escucha eventos globales, límpialos en la función devuelta.
- El estado que debe sobrevivir entre visitas dentro de la misma sesión (filtro de músculo, métrica elegida) se guarda en variables del módulo (`let lastMuscle`).

---

## 5. Modelo de datos

### 5.1 IndexedDB

Base de datos `gymlog`, versión `2` (`DB_VERSION` en `db.js`). Tiene cinco almacenes (`body` se añadió en la v2; `onupgradeneeded` crea solo lo que falta según `oldVersion`):

| Store | Clave | Contenido |
|---|---|---|
| `exercises` | `id` | Catálogo de `data/exercises.js` + ejercicios propios |
| `routines` | `id` | Plantillas de entrenamiento |
| `workouts` | `id` (índice `date`) | Entrenamientos, en curso o terminados |
| `meta` | `key` | Ajustes y estado: `{ key, value }` |
| `body` | `week` | Peso corporal: `{ week: 'YYYY-MM-DD' (lunes), weight: kg, at: ms }`. Un registro por semana. |

```mermaid
erDiagram
    EXERCISE ||--o{ ROUTINE_ITEM : "aparece en"
    EXERCISE ||--o{ WORKOUT_EXERCISE : "se hace en"
    ROUTINE ||--|{ ROUTINE_ITEM : contiene
    ROUTINE |o--o{ WORKOUT : "origen (routineId)"
    WORKOUT ||--|{ WORKOUT_EXERCISE : contiene
    WORKOUT_EXERCISE ||--|{ SET : contiene

    EXERCISE { string id PK
      string name
      string muscle
      string zone "p. ej. Pectoral superior"
      string variation "angle | grip | equip | posture | attachment | null"
      bool isCustom
      bool perSide }
    ROUTINE { string id PK
      string name
      number order }
    ROUTINE_ITEM { string exerciseId FK
      number sets
      string variant "opcional: 30°" }
    WORKOUT { string id PK
      string status "active | done"
      string name
      string date "YYYY-MM-DD local"
      number startedAt "ms o null"
      number endedAt "ms o null"
      number durationMin "o null"
      string routineId "o null"
      string notes
      string source "opcional: whatsapp" }
    WORKOUT_EXERCISE { string exerciseId FK
      string variant "opcional: 30°"
      string notes }
    SET { number weight "kg o null"
      number reps "o null"
      bool done
      bool drop "opcional" }
```

`ROUTINE_ITEM`, `WORKOUT_EXERCISE` y `SET` **no son stores propios**: van anidados como arrays dentro de `routine.exercises`, `workout.exercises` y `exercise.sets`. Un entrenamiento se lee y se escribe entero con `db.put('workouts', w)`.

### 5.2 Claves de `meta`

| Clave | Tipo | Quién la usa | Para qué |
|---|---|---|---|
| `catalogVersion` | `number` | `db.syncCatalog` | Última `CATALOG_VERSION` aplicada. Si el código trae una mayor, se reescriben zona y tipo de variante de los ejercicios del catálogo. |
| `activeId` | `string` | `workouts.js` | Id del entrenamiento en curso. **Como mucho hay uno.** |
| `restSeconds` | `number` (90) | Ajustes, editor | Descanso automático. `0` lo desactiva. |
| `lastBackup` | `YYYY-MM-DD` | Ajustes | Fecha de la última exportación. |
| `cloudToken` | `string` | `cloud.js` | Clave de GitHub (permiso `gist`). **Secreta**: solo en este dispositivo. |
| `cloudLogin` · `cloudGistId` | `string` | `cloud.js` | Usuario de GitHub e id del gist de la copia. |
| `bodySnooze` | `YYYY-MM-DD` | `body.js` | Día en que se cerró la hoja del peso sin guardar: no se vuelve a pedir hasta el día siguiente. |
| `cloudPushEndpoint` | `string` | `push.js` | Suscripción push de este móvil (para detectar si el navegador la renueva). |
| `cloudLastSync` · `cloudHash` · `cloudError` | `number` · `string` · `string` | `cloud.js` | Hora y hash de la última subida, y último error (se muestra en Ajustes). |

Las claves `activeId` y `cloud*` son **del dispositivo** (`db.isLocalMeta`): no se exportan y al importar no se sobrescriben. Así la clave de GitHub nunca acaba en un archivo exportado ni en el propio gist.

### 5.3 Reglas del modelo (invariantes)

- **Serie válida**: `reps > 0` (`stats.validSet`). Las series vacías se ignoran en todos los cálculos y se eliminan al terminar (`workouts.prune`).
- **Drop set**: una serie con `drop: true` pertenece a la serie normal anterior. Suma volumen, pero **no cuenta como serie** (`countSets`), no inicia el descanso y **no entra** en el 1RM, la mejor serie ni los récords.
- **Peso por lado** (`exercise.perSide`): el número guardado es el peso de **un lado** (barra, Smith, hack, prensa). Solo cambia la unidad que se muestra (`unitOf` → «kg/lado»). Los porcentajes de progreso siguen siendo válidos porque se comparan siempre en la misma unidad.
- **Fechas**: `date` es la fecha **local** (`YYYY-MM-DD`) en la que se empezó. El calendario agrupa por este campo, nunca por `startedAt`.
- **Entrenamiento terminado** (`isFinished`): `status === 'done'` y al menos una serie válida. Es lo que cuenta en el calendario, el año, el progreso y los récords.
- **Entrenamiento pasado**: se crea con `status: 'done'`, sin horas y sin ejercicios. Si se sale del editor sin datos, se borra solo.
- **Zona y variante**: el *músculo* agrupa el selector y la *zona* (`exercise.zone`, de `ZONES`) ordena los ejercicios dentro del músculo. Si el ejercicio tiene `variation`, cada entrenamiento y cada rutina guarda la elegida en `variant` (texto libre: «30°», «Supino»…). La variante **no crea un ejercicio nuevo**: el progreso y los récords son del ejercicio, y la variante se muestra como etiqueta. Un cambio de material (Smith o mancuernas) sí es otro ejercicio.
- **Ids**: `crypto.randomUUID()`. Los ejercicios del catálogo tienen ids legibles y estables (`press-banca`): **no los cambies**, porque los entrenamientos guardados los referencian. Los ejercicios creados por el usuario llevan el prefijo `c-`. Los entrenamientos importados de WhatsApp usan `wa-YYYY-MM-DD`.

---

## 6. Pantallas

| Archivo | Qué hace | Lee | Escribe |
|---|---|---|---|
| `views/calendar.js` | Mes con los días entrenados, resumen del mes y lista de entrenamientos. Al tocar un día: 1 entreno → detalle; varios → hoja con lista; día vacío → registrar uno pasado. Se puede deslizar para cambiar de mes. Exporta `workoutCard` y `workoutHref`. | workouts, exercises | crea un entrenamiento pasado |
| `views/year.js` | 12 meses con los días entrenados y el total «N/365» (o 366). Exporta `viewSwitch` (selector Mes \| Año), que también usa `calendar.js`. | workouts | — |
| `views/workout-detail.js` | Resumen de un entrenamiento terminado: duración, volumen, series, récords (PR) y drop sets. Repetir o eliminar. Si el entreno está en curso, redirige al editor. | workouts, exercises | borra; crea un activo al repetir |
| `views/workout-edit.js` | **Editor** del entreno en curso o de uno pasado. Etiqueta de variante bajo el nombre (al tocarla se cambia). Columna «Anterior», check de serie con descanso, drop sets (tocando el número de la serie o desde el menú ⋯), reordenar, notas y terminar o descartar. Guardado automático. | workouts, exercises, meta | workouts, meta |
| `views/train.js` | Empezar un entrenamiento vacío o desde una rutina. La rutina de **la semana pasada** (hecha hace 7 días, o 6 u 8) sale primera con la etiqueta «SEMANA PASADA» (`lastWeekRoutine`). Un entreno cuenta como de una rutina si tiene su `routineId` o, en el histórico importado, su mismo nombre. Muestra los músculos de cada rutina y cuándo se hizo por última vez. Si ya hay uno en curso, redirige a él. | routines, workouts, exercises | crea un activo |
| `views/routines.js` | Lista de rutinas. `?new=1` abre directamente «Nueva rutina». | routines | crea rutina |
| `views/routine-edit.js` | Nombre, ejercicios (con zona y variante), número de series, orden, empezar y eliminar. Una rutina vacía abre el selector al entrar. | routines, exercises | routines |
| `views/progress.js` | Ejercicios repetidos en el año: mini gráfica, tendencia, % de cambio, mejor serie al inicio y ahora, filtro por músculo y resumen de cuántos suben o bajan. | workouts, exercises | — |
| `views/exercises.js` | Catálogo completo con búsqueda y filtro. Crear ejercicio. | exercises, workouts | crea ejercicio |
| `views/exercise-detail.js` | Estadísticas del ejercicio, gráfica con 4 métricas y tendencia, e historial. El historial muestra la variante de cada día. Menú para cambiar peso por lado o total, renombrar, cambiar músculo y zona, y elegir el tipo de variante; eliminar, solo en los ejercicios propios que no se usan. | exercises, workouts, routines | exercises |
| `views/body.js` | Peso corporal: actual, cambio desde el inicio, gráfica con tendencia (`chartSvg`), historial semanal (editar o borrar) y activar o probar la notificación. En Progreso hay una tarjeta que lleva aquí. | body, meta | body, meta |
| `views/settings.js` | Descanso, copia en la nube (conectar, copiar ahora, recuperar, desconectar), exportar, importar (añadir o reemplazar), proteger almacenamiento y versión instalada. | meta, workouts | meta, todo al importar |

### 6.1 Flujos de navegación principales

```mermaid
flowchart LR
    CAL[Calendario mes] <--> YEAR[Calendario año]
    CAL -- día con 1 entreno --> DET[Detalle]
    CAL -- día con varios --> SHEET[Hoja lista] --> DET
    CAL -- día vacío --> PAST[Editor<br/>entreno pasado]
    TRAIN[Entrenar] --> EDIT[Editor<br/>en curso]
    ROUT[Rutina] -- Empezar --> EDIT
    DET -- Repetir --> EDIT
    DET -- Editar --> PAST
    EDIT -- Terminar --> DET
    PROG[Progreso] --> EXD[Detalle ejercicio]
    EXD -- historial --> DET
    BANNER[Aviso «en curso»<br/>en cualquier pantalla] --> EDIT
```

---

## 7. Ciclo de vida de un entrenamiento (`workouts.js` + editor)

```mermaid
stateDiagram-v2
    [*] --> Activo: startWorkout()<br/>(vacío, rutina o repetir)
    [*] --> PasadoVacio: createPastWorkout(fecha)
    Activo --> Terminado: finishWorkout()<br/>poda series vacías, calcula duración
    Activo --> [*]: Descartar / terminar sin series<br/>deleteWorkout()
    PasadoVacio --> Terminado: se añaden series
    PasadoVacio --> [*]: salir sin datos<br/>(la limpieza del editor lo borra)
    Terminado --> Terminado: editar (poda al salir)
    Terminado --> [*]: Eliminar
```

### 7.1 Peso corporal semanal (`body.js`)
- Un registro por semana con clave el **lunes** (`mondayOf`). Si se apunta un martes, cuenta para la semana de ese lunes.
- **Cuándo se pide** (`needsPrompt`): desde `BODY_START` (lunes 4/1/2027), si la semana actual no tiene peso, ya es lunes a partir de las 8:00 (o cualquier día posterior de la semana) y no se ha pospuesto hoy (`bodySnooze`). `app.js` llama a `maybePrompt()` al abrir la app y al volver a ella, salvo en el editor de entrenamiento y en la propia pantalla de peso.
- La notificación push (§10.4) abre `#/body?add=1`.

**Guardado automático en el editor** (`workout-edit.js`):
1. Cada cambio modifica el objeto `w` en memoria y llama a `save()`, que guarda en IndexedDB tras **300 ms** sin cambios.
2. Si la app pasa a segundo plano (`visibilitychange` → `hidden`, por ejemplo al bloquear el móvil), guarda **al instante**.
3. Al salir de la pantalla, la limpieza hace `flush()`. En los entrenos pasados, además **poda** las series vacías y borra el entreno si se ha quedado sin nada.
4. Antes de recargar por una actualización, `update.js` ejecuta esa misma limpieza.

**Repintado**: los cambios de texto (`input`) **no repintan**, para no perder el foco. Las acciones estructurales (añadir serie, check, mover, drop) llaman a `render()`, que repinta la pantalla completa.

**Columna «Anterior»**: `previousSets(all, w, exerciseId, variant)` busca el último entreno terminado **anterior** a `w` que tenga ese ejercicio (con la **misma variante** si la hay; si no, cualquiera) y lo alinea por índice de serie. Sus valores se usan como *placeholder* y rellenan la serie al marcar el check si está vacía.

---

## 8. Cálculos (`stats.js`)

Todas son funciones puras: reciben entrenamientos o series y devuelven números.

| Función | Definición |
|---|---|
| `validSet(s)` | `reps > 0` |
| `countSets(w)` | Series válidas **sin** drop sets |
| `workoutVolume(w)` | Σ peso × reps de todas las series válidas (incluye drops) |
| `e1rm(peso, reps)` | **Epley**: `peso × (1 + reps/30)`; con 1 repetición, el propio peso |
| `durationMin(w)` | `durationMin` guardado, o `endedAt − startedAt` |
| `chrono(a, b)` | Orden por `date` y luego por `startedAt` |
| `isFinished(w)` | `status === 'done'` y alguna serie válida |
| `previousSets(all, w, exId, variant)` | Series de la última vez anterior a `w` (columna «Anterior»), prefiriendo la misma variante |
| `computePRs(all)` | Recorre los entrenos en orden. Por cada ejercicio toma la mejor serie del día (1RM, sin drops); si supera el máximo previo, es récord. **La primera vez que se hace un ejercicio no cuenta como récord.** Devuelve claves `"workoutId:exIndex:setIndex"`. |
| `exerciseHistory(all, exId)` | Una entrada por entreno: `bestSet`, `bestE1rm`, `maxWeight`, `maxReps` (sin drops) y `volume` (con drops) |
| `progressOf(hist)` | Métrica: `bestE1rm`, o `maxReps` si el ejercicio es sin peso. **% = media de las k últimas / media de las k primeras − 1**, con k = 3 si hay 6 o más sesiones, y si no ⌊n/2⌋ (mínimo 1). |
| `trend(values)` | Recta de mínimos cuadrados; devuelve `f(i)` para dibujar la tendencia |
| `unitOf(ex)` · `setLabels(sets)` | «kg» o «kg/lado» · etiquetas 1, 2, D, 3… |

En **Progreso**, «estable» significa un cambio dentro de ±1 % (`STALL` en `progress.js`).

---

## 9. Componentes de interfaz

### 9.1 `ui.js`
- `icon(nombre, tamaño)`: SVG en línea. Para añadir un icono, añade su `path` al objeto `PATHS`.
- `openSheet(html, { onMount, onClose, full })`: hoja inferior. Se cierra al tocar fuera o al navegar (`hashchange`). Es la base de las demás.
- `confirmSheet`, `actionSheet` y `promptSheet` devuelven una **Promise** con la respuesta, así que se usan con `await`.
- `toast(mensaje)`: aviso breve arriba.

### 9.2 Selector de ejercicios (`picker.js`)
- `pickExercises({ title })` abre una hoja a pantalla completa en tres pasos: **músculo** (tarjetas con el número de ejercicios y de elegidos) → **ejercicios agrupados por zona** → **variante** (chips que aparecen bajo cada ejercicio elegido; se preselecciona la última usada). Con la búsqueda se salta a resultados de todos los músculos. Resuelve `[{ exerciseId, variant }]` en el orden elegido.
- `chooseVariant(ex, actual)` cambia la variante desde el editor o la rutina: resuelve el texto, `null` (sin especificar) o `undefined` (cancelado).
- `createExerciseSheet(nombre, músculo)` crea un ejercicio propio con músculo, zona, tipo de variante y peso por lado.

### 9.3 Componentes globales (fuera de las vistas)
| Elemento en `index.html` | Gestionado por | Cuándo aparece |
|---|---|---|
| `#nav` | `app.js` (`NAV`) | Siempre: 5 pestañas, la central es «Entrenar» |
| `#active-banner` | `app.js` (`updateBanner`) | Hay un entreno en curso y no estás en su editor |
| `#rest-bar` | `rest.js` | Tras marcar una serie (si el descanso no es 0) |
| `#update-bar` (se crea al vuelo) | `update.js` | Hay una versión nueva esperando |

### 9.4 Estilos (`css/styles.css`)
- **Tokens** en `:root`: `--bg`, `--surface`, `--surface-2/3`, `--text`, `--muted`, `--faint`, `--accent` (lila `#7C5CFF`), `--accent-2`, `--success`, `--gold`, `--danger`, radios y alturas. **Para cambiar el aspecto, cambia los tokens**, no los colores sueltos.
- El archivo está ordenado por secciones comentadas (`/* ---------- Calendario ---------- */`): layout, botones, stats, calendario, editor, listas, nav, hojas, drop sets, selector Mes/Año, vista anual, progreso y «Músculo → zona → variante» (selector, chips `.vchip`, tarjetas de rutina).
- Componentes reutilizables: `.card`, `.btn` (`-primary`, `-soft`, `-ghost`, `-danger`, `-sm`, `-block`), `.list` / `.list-item`, `.chips` / `.chip`, `.stats` / `.stat`, `.icon-btn`, `.empty`.
- Las gráficas (detalle del ejercicio, mini gráficas de Progreso) son **SVG generados a mano**, sin librerías.

---

## 10. Offline, actualizaciones y despliegue

### 10.1 Service worker (`sw.js`)
- `VERSION = '__BUILD__'` en el repo. **La Action la sustituye por el commit** al desplegar.
- **Modo publicado**: al instalarse precarga `ASSETS` saltándose la caché HTTP (`cache: 'reload'`) y sirve primero desde caché. Cada versión tiene su caché `gymlog-<versión>` y las anteriores se borran al activarse.
- **Modo desarrollo** (`__BUILD__`, en local): sirve primero de la red, así ves los cambios al recargar.
- Mensajes: `SKIP_WAITING` (activa la versión que espera) y `VERSION` (devuelve la versión; Ajustes la muestra).

### 10.2 Flujo de actualización

```mermaid
sequenceDiagram
    participant Dev as git push
    participant GH as GitHub Action
    participant App as App abierta
    participant SW as SW nuevo

    Dev->>GH: push a main
    GH->>GH: comprueba ASSETS, pone VERSION=commit, publica en Pages
    App->>App: al volver a la app o cada hora: reg.update()
    App->>SW: el navegador detecta sw.js distinto e instala (queda «waiting»)
    SW-->>App: updatefound → installed
    App->>App: muestra «Nueva versión disponible»
    App->>App: usuario pulsa Actualizar → guarda la vista actual
    App->>SW: postMessage(SKIP_WAITING)
    SW-->>App: controllerchange → location.reload()
```

### 10.3 Despliegue (`.github/workflows/pages.yml`)
Se lanza con cada push a `main` (y a mano con *workflow_dispatch*). Pasos:
1. Comprueba que **todos** los archivos de `css/`, `js/` e `icons/` están en `ASSETS` de `sw.js`; si falta alguno, falla.
2. Sustituye `__BUILD__` por el SHA corto del commit.
3. Copia al sitio solo lo necesario (`index.html`, `manifest`, `sw.js`, `css`, `js`, `icons`). `docs/` y `datos/` no se publican.
4. Publica en GitHub Pages: `https://daxter024.github.io/gymlog/`.

> Si falla en «deploy-pages» con *No artifacts named "github-pages"*, suele ser un problema puntual de GitHub: vuelve a lanzar el job.

---

### 10.4 Notificación de los lunes (Web Push sin servidor)

```mermaid
sequenceDiagram
    participant App as App (push.js)
    participant Gist as Gist secreto
    participant GA as GitHub Action<br/>weekly-weight.yml
    participant PS as Servicio push<br/>(Google / Apple / Mozilla)
    participant SW as sw.js

    App->>PS: pushManager.subscribe(VAPID_PUBLIC)
    App->>Gist: push-subscriptions.json (cloud.savePushSubscription)
    Note over GA: lunes 6:07 y 7:07 UTC
    GA->>GA: ¿es el cron de las 8:07 en Madrid? ¿≥ 4/1/2027?
    GA->>Gist: lee gymlog-backup.json: ¿ya hay peso esta semana?
    GA->>Gist: lee push-subscriptions.json
    GA->>PS: webpush firmado con VAPID_PRIVATE_KEY
    PS->>SW: evento push
    SW->>SW: showNotification → al tocar abre #/body?add=1
```

- **Requisito**: tener conectada la copia en la nube, porque la suscripción viaja por el gist. Sin ella, la app solo pide el peso al abrirla.
- **Claves VAPID**: la pública está en `push.js` (`VAPID_PUBLIC`). La privada **solo** está en el secreto del repositorio `VAPID_PRIVATE_KEY` (PEM). Si se cambian, hay que poner la nueva pública en `push.js` y volver a activar el aviso en cada móvil.
- **Secretos del repositorio**: `VAPID_PRIVATE_KEY` y `GIST_ID` (id del gist de la copia en la nube).
- **Hora**: GitHub programa en UTC. Hay dos crons y el script deja actuar solo el que cae a las 8:07 en Madrid según sea verano o invierno. GitHub puede retrasar los crons unos minutos (a veces más), por eso es «a partir de las 8:00».
- **Probar**: Actions → «Aviso del peso (lunes)» → *Run workflow* envía una prueba sin comprobar fecha, hora ni si ya hay peso. En la app, «Probar ahora» solo muestra una notificación local (no pasa por GitHub).
- **Fallos**: si no llega a ningún móvil, el job falla y GitHub manda un correo. Una suscripción caducada (404/410) se arregla volviendo a pulsar «Activar notificaciones».
- **Cron activo**: GitHub desactiva los crons de repos sin actividad en 60 días; el último paso del job (`gh workflow enable`) lo evita.
- **iPhone**: Web Push solo funciona con la app instalada en la pantalla de inicio e iOS 16.4 o superior.

## 11. Copias de seguridad e importación

**Formato** (`db.exportAll`):

```json
{ "app": "gymlog", "version": 1, "exportedAt": "…",
  "exercises": [...], "routines": [...], "workouts": [...], "body": [...], "meta": [...] }
```

- Al exportar se excluye `activeId`. En el móvil se usa el menú de compartir; si no está disponible, se descarga el archivo.
- `db.importAll(data, { replace })`:
  - **Añadir** (`replace: false`): `put` por id. Lo que tenga el mismo id se sobrescribe y lo demás se conserva. Las `meta` del archivo se ignoran.
  - **Reemplazar** (`replace: true`): vacía los 4 stores y carga el archivo.

### 11.1 Copia automática en GitHub (`cloud.js`)

```mermaid
sequenceDiagram
    participant V as Vista (db.put / db.del)
    participant D as db.js
    participant C as cloud.js
    participant G as api.github.com

    V->>D: escribe en exercises / routines / workouts
    D-->>C: onWrite → schedule(8 s)
    C->>C: ¿hay token, conexión y ningún entreno en curso?
    C->>D: exportAll() y hash del contenido
    C->>C: ¿hash distinto del último subido?
    C->>G: PATCH /gists/:id  (o POST /gists si no existe)
    C->>D: cloudHash, cloudLastSync
```

- **Qué se sube**: el mismo JSON que «Exportar», en el archivo `gymlog-backup.json` de un gist **secreto** (`public: false`) con la descripción «Copia de seguridad de GymLog».
- **Cuándo**: 8 s después del último cambio, 3 s después de abrir la app, al volver a ella, al recuperar la conexión y al pasar a segundo plano si había algo pendiente. **Durante un entreno en curso no se sube** (sería una subida por serie); se sube al terminarlo. Solo se sube si el hash del contenido ha cambiado.
- **Conectar** (Ajustes): `probe(token)` valida la clave con `GET /user` (comprueba el permiso `gist` en `X-OAuth-Scopes`) y busca en `GET /gists` uno con `gymlog-backup.json`. Si ya existe (otro móvil), se elige entre juntar, usar solo la nube o sobrescribirla. Después, `connect()` guarda la clave y hace la primera subida.
- **Recuperar**: `restore(replace)` descarga el gist (si viene `truncated`, lee `raw_url`) y llama a `db.importAll`.
- **Errores**: se guardan en `cloudError` y se ven en Ajustes. Si el gist se borra en GitHub, la siguiente subida crea otro.
- **Seguridad**: un gist *secreto* no aparece en tu perfil ni en buscadores, pero lo puede ver **quien tenga su enlace**. La clave solo da acceso a gists (no a repositorios) y se puede revocar en GitHub → Settings → Developer settings → Tokens.
- El service worker no intercepta peticiones a otros dominios, así que las llamadas a la API nunca se cachean.

### 11.2 Importador de WhatsApp

**Importador de WhatsApp** (`datos/importar_whatsapp.py`, **fuera de git** porque trabaja con datos personales):

```bash
python3 datos/importar_whatsapp.py "Chat de WhatsApp con Gym.txt" datos/
# → datos/gymlog-historial.json (importar desde Ajustes → «Añadir a mis datos»)
# → datos/revision.md (supuestos aplicados y sesiones deducidas)
```

- `EXERCISES`: catálogo con nombre, músculo y si el peso es por lado. Reutiliza los ids del catálogo (`data/exercises.js`); al importar, `syncCatalog` les añade zona y variante.
- `MAPPING`: expresiones regulares que convierten lo escrito en el chat en un id de ejercicio. **El orden importa**: van primero las más específicas.
- `DEDUCED`: sesiones de abril a junio reescritas con nombres; los mensajes originales solo tenían números.
- `FIXES`: correcciones puntuales de erratas por fecha.
- Las reglas de los datos que faltan (repeticiones o peso de la última vez, `a/b` como drop set) están en `parse_line`.
- Los ids `wa-YYYY-MM-DD` son deterministas: **reimportar sustituye, no duplica**.

---

## 12. Recetas para cambios habituales

**Añadir una pantalla nueva**
1. Crea `js/views/mi-vista.js` siguiendo el contrato del §4.2.
2. Impórtala en `app.js` y añade su ruta a `routes` con la pestaña que debe iluminar.
3. Si necesita pestaña propia, edítala en `NAV`. Son 5 como máximo; más no caben en el móvil.
4. **Añade el archivo a `ASSETS` en `sw.js`**, o la Action fallará.
5. Pon sus estilos en una sección nueva al final de `styles.css`.

**Añadir un campo a un entrenamiento, serie o ejercicio**
- IndexedDB no necesita esquema: basta con empezar a escribir el campo. Trata siempre su ausencia (`w.campo ?? valorPorDefecto`), porque los datos antiguos y las copias importadas no lo tendrán.
- Si el campo afecta a los cálculos, cámbialo en `stats.js` y revisa que `prune` lo conserve (copia la serie con `...s`).

**Añadir un ajuste**
- Lee y escribe con `db.getMeta('clave', porDefecto)` / `db.setMeta('clave', valor)`, pinta el control en `settings.js` y documenta la clave en el §5.2.

**Añadir ejercicios al catálogo** (`js/data/exercises.js`)

Cada ejercicio es una línea de `rows`:

```js
// [id, nombre, músculo, zona, { perSide, variation }]
['press-inclinado-maquina-hammer', 'Press inclinado Hammer', 'Pecho', 'Pectoral superior', { perSide: true, variation: 'angle' }],
```

| Campo | Reglas |
|---|---|
| `id` | Nuevo, en minúsculas y con guiones. **Es para siempre**: los entrenamientos lo referencian. No reutilices ni cambies uno existente. |
| `nombre` | Lo que se ve en la app. Se puede cambiar después desde la ficha del ejercicio, pero el catálogo no pisa el nombre que ya tenga el usuario. |
| `músculo` | Uno de `MUSCLES`. |
| `zona` | Una de `ZONES[músculo]`. Para una zona nueva, añádela en `ZONES` en el orden en que debe salir. Un ejercicio sin zona válida aparece en «Sin zona». |
| `perSide` | `true` si el peso se apunta por lado (barra, Smith, hack, prensa con discos). |
| `variation` | Clave de `VARIATIONS` si el ejercicio tiene variantes que no cambian el ejercicio (inclinación del banco, agarre, accesorio…). Omítelo si solo importa el peso, como en el peck deck. |

Qué pasa en los dispositivos que ya usan la app: al abrirla, `db.syncCatalog()` **añade los ejercicios que falten** y **rellena los campos que no tengan** (zona, variante, peso por lado). No toca los ejercicios propios ni cambia nombre, músculo o peso por lado ya guardados.

- **Si solo añades ejercicios**, no hace falta nada más.
- **Si cambias la zona o el tipo de variante de un ejercicio que ya existía**, sube `CATALOG_VERSION`. Así, la próxima vez que se abra la app, se reescriben esos dos campos en todos los ejercicios del catálogo (los cambios hechos a mano en la zona se pierden).
- **Para un tipo de variante nuevo** (por ejemplo `cable: { label: 'Altura de la polea', options: ['Alta', 'Media', 'Baja'] }`), añádelo a `VARIATIONS`. El selector, el editor, la rutina y la ficha lo recogen solos.
- **Si quitas un ejercicio del catálogo**, el que ya existe en los dispositivos se queda, porque puede tener historial. Para ocultarlo haría falta un campo nuevo (`hidden`).
- Si el importador de WhatsApp debe reconocerlo, añade también su id a `EXERCISES` y una regla a `MAPPING` en `datos/importar_whatsapp.py`.

**Cambiar el esquema de IndexedDB** (nuevo store o índice)
- Sube `DB_VERSION` en `db.js` y añade la creación en `onupgradeneeded`, comprobando `oldVersion` para no recrear lo que ya existe. Añade el store a `STORES` para que entre en exportar e importar.

**Nueva métrica o gráfica**
- El cálculo va en `stats.js` (función pura) y el dibujo en la vista. Para gráficas, reutiliza `chartSvg` (`exercise-detail.js`) o `sparkline` (`progress.js`).

**Cambiar colores o tipografía**
- Cambia los tokens de `:root` en `styles.css`, y también `theme_color` y `background_color` en `manifest.webmanifest` y `<meta name="theme-color">` en `index.html`.

---

## 13. Probar los cambios

No hay tests automáticos. El procedimiento que se ha usado es este:

1. **Servidor local**: `python3 -m http.server 8000` y abrir `http://localhost:8000`. En local el SW funciona en modo desarrollo y siempre sirve lo último.
2. **Con datos reales**: en Ajustes → Importar, carga `datos/gymlog-historial.json` (o una exportación tuya) con «Añadir a mis datos».
3. **Prueba automática con Firefox sin interfaz**: `geckodriver` + Firefox `-headless --width=390 --height=844`, manejados desde Python con peticiones WebDriver HTTP (sin librerías). Así se navega por las rutas, se hace clic con `execute/sync`, se importan datos llamando a `import('/js/db.js')` y se hacen capturas. Merece la pena comprobar siempre:
   - que todos los módulos cargan: `import('/js/x.js')` sin error;
   - que no aparece «Algo ha fallado» en ninguna pantalla;
   - el flujo completo: empezar → añadir ejercicios → marcar series → terminar → ver en el calendario.
4. **Actualizaciones**: sirve una copia con `VERSION='aaa'`, ábrela, cambia a `'bbb'`, llama a `reg.update()` y comprueba que sale el aviso y que al pulsar «Actualizar» se recarga con la versión nueva.

---

## 14. Limitaciones conocidas y deuda técnica

| Tema | Detalle |
|---|---|
| Copia, no sincronización | La copia en GitHub es de un solo sentido (móvil → nube). Si usas dos móviles a la vez, el último que sube sobrescribe; para pasar datos de uno a otro usa «Recuperar → Añadir a mis datos». Sin GitHub conectado, si se borran los datos del navegador se pierde lo no exportado. |
| Sin tests automáticos | `stats.js` es puro y sería lo primero que conviene cubrir. |
| Descanso | Solo avisa con la app abierta (la única notificación push es la del peso de los lunes). |
| Aviso del lunes | Depende de GitHub Actions (puntualidad de los crons) y de tener la copia en la nube conectada. |
| Variantes y progreso | El progreso y los récords mezclan todas las variantes de un ejercicio (30° y 45° cuentan juntos). La columna «Anterior» sí distingue la variante. |
| Recargas completas | Renombrar o cambiar ajustes de un ejercicio hace `location.reload()` en lugar de repintar la vista. |
| 1RM con peso por lado | Se calcula con el número por lado: sirve para el progreso, pero no es el 1RM total real. |
| Rendimiento | Las vistas cargan todos los entrenamientos (`getAll`) y calculan en memoria. Va sobrado para miles de entrenos; si algún día no, usar el índice `date`. |
| Versiones viejas | La primera versión publicada (caché `gymlog-v1`) no sabía mostrar el aviso. El SW actual la sustituye directamente (`skipWaiting`). |
