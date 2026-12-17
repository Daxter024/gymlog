# Estudio de requisitos: app de seguimiento del gimnasio

> Versión 0.1 · 16/12/2026
> Referencia de UI/UX: **Symmetry: AI Gym Workout Log** (iOS, SymmetryClub LLC)

---

## 1. Visión del producto

Una app móvil para **registrar entrenamientos de fuerza de forma rápida en el gimnasio** y **ver el progreso con claridad**: qué días has entrenado, qué músculos has trabajado, cuánto has mejorado en cada ejercicio y cómo evoluciona tu cuerpo.

**Principio guía:** registrar una serie debe costar menos de 3 toques. Todo lo demás (estadísticas, calendario, rankings) se genera solo a partir de esos registros.

---

## 1.1 ⭐ Alcance actual: v1 personal y simple

> Decisión del 16/12/2026: **de momento la app es solo para mí y debe ser simple**.
> El resto del documento queda como referencia para el futuro; **lo que manda es esta sección**.

**Supuestos:**
- Un único usuario: sin registro, sin login y sin servidor.
- Los datos se guardan **en el propio dispositivo**. La copia de seguridad es un botón para exportar e importar un JSON.
- Solo español y solo kg.
- Estética oscura inspirada en Symmetry, pero sin gamificación por ahora.

**Lo que SÍ entra (v1):**

| # | Funcionalidad | Detalle |
|---|---|---|
| 1 | **Calendario** | Mes con los días entrenados marcados y navegación entre meses. Al tocar un día se abre su entrenamiento; si hay varios, primero una lista. Debajo, nº de entrenamientos del mes |
| 2 | **Detalle de entrenamiento** | Fecha, duración, ejercicios con series (kg × reps) y notas. Se puede editar y borrar |
| 3 | **Registrar entrenamiento** | Empezar vacío o desde una rutina. Añadir ejercicios y series (kg, reps, ✓) con la columna «Anterior». Cronómetro de la sesión y descanso simple dentro de la app. Guardado automático |
| 4 | **Ejercicios** | Lista corta precargada (~40 básicos) con su grupo muscular, más ejercicios propios |
| 5 | **Rutinas** | Plantillas sencillas: nombre y lista de ejercicios con nº de series |
| 6 | **Progreso por ejercicio** | Historial, mejor marca (peso máx. y 1RM estimado) y una gráfica simple |
| 7 | **Copia de seguridad** | Exportar e importar todos los datos en JSON |

**Lo que NO entra por ahora:** cuentas o nube, IA, rangos, mapa corporal, fotos, medidas, notificaciones push, superseries, RPE, tipos de serie, programas predefinidos, widgets, integración con Health e idiomas.

**Pantallas v1 (5):**
```
[📅 Calendario]  [ ＋ Entrenar ]  [📈 Ejercicios]
      │                │                 │
  Detalle de      Entrenamiento     Historial y gráfica
  entrenamiento   activo            de cada ejercicio
                       │
                    Rutinas (crear / editar)        + Ajustes: exportar / importar
```
El calendario es la pantalla de inicio.

**Stack propuesto para v1:** **PWA** (web instalable en el móvil) con React + Vite + TypeScript + Tailwind, y datos en IndexedDB (Dexie). No hace falta tienda de apps ni servidor: se abre en el navegador del móvil y se añade a la pantalla de inicio. El hosting puede ser gratuito (GitHub Pages, Netlify o Vercel) o se puede usar solo en local.
⚠️ Si se borran los datos del navegador, se pierde el historial. Por eso la exportación a JSON es imprescindible.

**Modelo de datos v1:**
```
Exercise(id, name, muscle, isCustom)
Routine(id, name, exercises: [{exerciseId, sets}])
Workout(id, date, startedAt, endedAt, routineId?, notes,
        exercises: [{exerciseId, notes, sets: [{weight, reps, done}]}])
```

---

## 2. Análisis de la referencia (Symmetry)

### 2.1 Qué ofrece Symmetry

| Área | Funcionalidad | ¿La adoptamos? |
|---|---|---|
| Registro | Log de entrenamientos en gimnasio o en casa | ✅ Núcleo |
| Planes | Planes generados por IA y personalizados | 🔶 Fase 3 (opcional) |
| Progreso | Seguimiento detallado por ejercicio | ✅ Núcleo |
| Gamificación | **Ranking por músculo y por ejercicio** con niveles de color (p. ej. Bronce → Oro → Diamante) | ✅ Fase 2 |
| Cuerpo | **Mapa corporal / mapa de calor muscular** | ✅ Fase 2 |
| Fotos | Comparación de fotos antes/después | ✅ Fase 2 |
| Social | Red social dentro de la app | ❌ Fuera de alcance inicial |
| Pro | Body scan con IA, sobrecarga progresiva automática | 🔶 Fase 3 |

### 2.2 Patrones de UI/UX que vamos a tomar

1. **Tema oscuro por defecto**: fondo casi negro, tarjetas gris oscuro y un único color de acento vivo. Con buen contraste se lee bien en el gimnasio.
2. **Tarjetas redondeadas** (radio de 16–20 px) con métricas grandes y una etiqueta pequeña debajo.
3. **Mapa corporal interactivo** (vista frontal y trasera): cada músculo se colorea según su volumen reciente o su rango. Al tocar un músculo se ve su detalle.
4. **Rangos con colores**: un color por nivel, con insignias. Dan motivación y se entienden de un vistazo.
5. **Barra de navegación inferior** con 4–5 pestañas y un botón central destacado para **empezar un entrenamiento**.
6. **Pantalla de entrenamiento enfocada**: lista de ejercicios con una tabla de series (serie · anterior · kg · reps · ✓), temporizador de descanso automático y un cronómetro global fijo arriba.
7. **Microinteracciones**: vibración háptica al completar una serie, animación al batir un récord y confeti al terminar el entrenamiento.
8. **Onboarding corto y visual**: objetivo, nivel, días por semana y equipo disponible.

> ⚠️ Symmetry es una **inspiración de estilo y de patrones**, no un modelo a clonar. El nombre, el logo, los iconos, las ilustraciones y los textos tienen que ser propios. Los nombres de los rangos y el diseño del mapa corporal también deben ser originales.

---

## 3. Usuarios objetivo

| Perfil | Necesidad principal |
|---|---|
| **Principiante** | Saber qué hacer, aprender los ejercicios y crear el hábito (constancia en el calendario) |
| **Intermedio** | Registrar rápido, ver la progresión de cargas y equilibrar los grupos musculares |
| **Avanzado** | Datos finos: 1RM estimado, volumen semanal por músculo, RPE/RIR y periodización |

El usuario principal es **uno mismo**: una app personal, monousuario, con posibilidad de crecer después.

---

## 4. Requisitos funcionales

Prioridad: **M** = Must (MVP) · **S** = Should (fase 2) · **C** = Could (fase 3)

### 4.1 Cuenta y perfil
| ID | Requisito | Prio |
|---|---|---|
| RF-01 | Registro e inicio de sesión (email o Google/Apple), o modo local sin cuenta | M |
| RF-02 | Perfil: nombre, sexo, fecha de nacimiento, altura y peso corporal | M |
| RF-03 | Unidades kg/lb y primer día de la semana (lunes/domingo) | M |
| RF-04 | Onboarding: objetivo (fuerza, hipertrofia, pérdida de grasa), nivel y días por semana | S |
| RF-05 | Exportar e importar datos (CSV/JSON) y copia de seguridad | S |

### 4.2 📅 Calendario de asistencia *(requisito clave)*
| ID | Requisito | Prio |
|---|---|---|
| RF-10 | **Vista mensual** con los días entrenados marcados (punto o relleno de color) | M |
| RF-11 | **Al tocar un día entrenado se abre el detalle de ese entrenamiento** | M |
| RF-12 | Si un día tiene **varios entrenamientos**, se muestra primero una hoja inferior con la lista y desde ahí se elige uno | M |
| RF-13 | Al tocar un día **sin entrenamiento** se ofrece «Registrar entrenamiento pasado» o «Planificar» | S |
| RF-14 | El color de cada día indica el tipo de sesión (push/pull/pierna…) o su intensidad (volumen) | S |
| RF-15 | Navegación entre meses con deslizamiento lateral y un botón «Hoy» | M |
| RF-16 | Resumen del mes bajo el calendario: nº de entrenamientos, volumen total y tiempo total | M |
| RF-17 | **Racha** actual y racha máxima, en semanas que cumplen el objetivo de días | S |
| RF-18 | Vista anual tipo *heatmap* (como las contribuciones de GitHub) | C |
| RF-19 | Días planificados marcados con un contorno, distinto de los días completados (relleno) | C |

**Comportamiento esperado del calendario:**
```
[Pestaña Calendario]
   └── toca día 12 (entrenado)
         ├── 1 entrenamiento   → Pantalla "Detalle de entrenamiento"
         └── 2+ entrenamientos → Bottom sheet con lista → Detalle
   └── toca día 13 (vacío)
         └── Bottom sheet: [Registrar entrenamiento] [Planificar] [Cancelar]
```

**Detalle de entrenamiento** (pantalla de destino):
- Cabecera: nombre de la rutina, fecha, hora de inicio y fin, duración, volumen total y nº de series.
- Mini mapa corporal con los músculos trabajados en esa sesión.
- Lista de ejercicios con sus series (kg × reps, RPE) y los **récords conseguidos** marcados con 🏆.
- Notas de la sesión.
- Acciones: editar, duplicar («repetir este entrenamiento»), compartir como imagen y eliminar.

### 4.3 Registro de entrenamientos
| ID | Requisito | Prio |
|---|---|---|
| RF-20 | Empezar un entrenamiento vacío o desde una rutina | M |
| RF-21 | Añadir, quitar y reordenar ejercicios (arrastrar) | M |
| RF-22 | Tabla de series con kg, reps y check; columna **«Anterior»** con los datos de la última vez | M |
| RF-23 | Tipos de serie: normal, calentamiento, *drop set* y al fallo | S |
| RF-24 | Temporizador de descanso automático al marcar una serie (configurable por ejercicio), con notificación | M |
| RF-25 | Cronómetro de la sesión siempre visible, que **sigue funcionando en segundo plano** | M |
| RF-26 | RPE/RIR opcional por serie | S |
| RF-27 | Notas por ejercicio y por sesión | M |
| RF-28 | Superseries (agrupar ejercicios) | S |
| RF-29 | Ejercicios por tiempo o distancia (plancha, cardio) además de peso × reps | S |
| RF-30 | Calculadora de discos | C |
| RF-31 | Guardado automático continuo: no se pierde nada si la app se cierra | M |
| RF-32 | Resumen al terminar: duración, volumen, récords y músculos trabajados | M |
| RF-33 | Editar entrenamientos pasados y crear entrenamientos con fecha anterior | M |

### 4.4 Biblioteca de ejercicios
| ID | Requisito | Prio |
|---|---|---|
| RF-40 | Catálogo precargado (~200 ejercicios) con músculo principal, músculos secundarios y equipo | M |
| RF-41 | Búsqueda y filtros por músculo o equipo | M |
| RF-42 | Ejercicios personalizados | M |
| RF-43 | Ficha del ejercicio: instrucciones, imagen o animación, historial, récords y gráfica | S |

### 4.5 Rutinas y planes
| ID | Requisito | Prio |
|---|---|---|
| RF-50 | Crear y editar rutinas (plantillas) con ejercicios, series y reps objetivo | M |
| RF-51 | Organizar las rutinas en carpetas o programas (p. ej. «PPL», «Full body») | S |
| RF-52 | Programas predefinidos (PPL, Upper/Lower, Full Body 3 días) | S |
| RF-53 | Sugerencia de **sobrecarga progresiva** (subir peso o reps si se cumplieron los objetivos) | C |
| RF-54 | Generación de plan con IA según objetivo, nivel y equipo | C |

### 4.6 Progreso y estadísticas
| ID | Requisito | Prio |
|---|---|---|
| RF-60 | Gráfica por ejercicio: peso máximo, **1RM estimado** (Epley/Brzycki), volumen y mejor serie | M |
| RF-61 | **Récords personales** (PR) automáticos: peso, reps a un peso dado, volumen y 1RM | M |
| RF-62 | Volumen semanal por grupo muscular (series efectivas) | S |
| RF-63 | **Mapa corporal** coloreado según el volumen de los últimos 7/30 días | S |
| RF-64 | **Rangos por músculo y ejercicio** según la fuerza relativa al peso corporal (estándares de fuerza) | S |
| RF-65 | Dashboard de inicio: entrenamientos de la semana, racha, último entrenamiento y próximo plan | M |
| RF-66 | Comparativa entre periodos (este mes frente al anterior) | C |

### 4.7 Cuerpo
| ID | Requisito | Prio |
|---|---|---|
| RF-70 | Registro del peso corporal con gráfica | M |
| RF-71 | Medidas: cintura, pecho, brazo, % de grasa… | S |
| RF-72 | Fotos de progreso con comparador antes/después (deslizador) | S |
| RF-73 | Fotos guardadas en privado (cifradas o solo en el dispositivo, según configuración) | S |

### 4.8 Notificaciones y extras
| ID | Requisito | Prio |
|---|---|---|
| RF-80 | Recordatorio en los días de entrenamiento planificados | S |
| RF-81 | Aviso al terminar el descanso (también con la pantalla bloqueada) | M |
| RF-82 | Widget de racha o calendario en la pantalla de inicio | C |
| RF-83 | Integración con Apple Health / Google Health Connect | C |
| RF-84 | Logros e insignias (10 entrenamientos, 100 entrenamientos, primer 100 kg…) | C |

---

## 5. Requisitos no funcionales

| ID | Requisito |
|---|---|
| RNF-01 | **Offline-first**: todo funciona sin conexión (los gimnasios suelen tener mala cobertura); se sincroniza al recuperarla |
| RNF-02 | Rendimiento: marcar una serie responde en <100 ms y el calendario carga en <300 ms |
| RNF-03 | Usable con una mano: botones de 44 px como mínimo y acciones principales en la mitad inferior |
| RNF-04 | Accesibilidad: contraste AA y textos escalables; los colores de rango siempre van acompañados de su nombre |
| RNF-05 | Privacidad: datos de salud y fotos protegidos, borrado de cuenta y exportación (RGPD) |
| RNF-06 | Internacionalización: español por defecto, preparada para inglés |
| RNF-07 | Fiabilidad: guardado transaccional y ningún entrenamiento se pierde si la app se cierra a mitad |
| RNF-08 | Multiplataforma: iOS y Android (y web opcional) |

---

## 6. Arquitectura de información y pantallas

### Navegación inferior
```
 [🏠 Inicio]   [📅 Calendario]   [ ＋ Entrenar ]   [📈 Progreso]   [👤 Perfil]
```

| Pestaña | Contenido |
|---|---|
| **Inicio** | Saludo, racha, semana actual (7 puntos), último entrenamiento, botón «Repetir», próxima rutina |
| **Calendario** | Vista mensual, resumen del mes y lista de sesiones del día seleccionado |
| **＋ Entrenar** | Elegir rutina o entrenamiento vacío → pantalla de entrenamiento activo |
| **Progreso** | Mapa corporal, rangos, PRs, gráficas por ejercicio, peso y fotos |
| **Perfil** | Datos, ajustes, rutinas, biblioteca de ejercicios, exportar datos |

### Flujo principal
```
Inicio → ＋ → Elegir rutina → Entrenamiento activo → Terminar → Resumen
                                                                ↓
Calendario (el día aparece marcado) → toca día → Detalle del entrenamiento
```

### Inventario de pantallas (MVP)
1. Onboarding (3–4 pasos)
2. Inicio / Dashboard
3. Calendario mensual
4. Detalle de entrenamiento
5. Entrenamiento activo
6. Selector de ejercicios
7. Resumen post-entrenamiento
8. Lista de rutinas y editor de rutina
9. Ficha de ejercicio (historial y gráfica)
10. Progreso (PRs y gráficas)
11. Peso corporal
12. Ajustes

---

## 7. Sistema de diseño (inspirado en Symmetry)

| Token | Valor propuesto |
|---|---|
| Fondo | `#0B0B0F` |
| Superficie (tarjetas) | `#16161D` |
| Superficie elevada | `#1F1F28` |
| Texto principal / secundario | `#FFFFFF` / `#9A9AA8` |
| Acento primario | un color vivo propio, p. ej. `#7C5CFF` (violeta) o `#3DDC84` (verde) |
| Éxito / PR | `#22C55E` / `#FACC15` (dorado) |
| Rangos | 6 niveles con colores propios (p. ej. cobre, plata, oro, esmeralda, zafiro, élite) |
| Radio | 12 (inputs) · 20 (tarjetas) · 999 (chips) |
| Tipografía | Inter o SF Pro; números en cifras tabulares |
| Iconos | Lucide / Phosphor |

**Calendario, a nivel visual:**
- Día entrenado: círculo relleno con el color de acento (o el color del tipo de sesión).
- Hoy: anillo de acento.
- Día planificado: contorno discontinuo.
- Días de otro mes: opacidad al 30 %.

---

## 8. Modelo de datos (borrador)

```
User(id, name, sex, birthdate, height_cm, unit_system, week_start, goal, level)

Exercise(id, name, primary_muscle, secondary_muscles[], equipment,
         type[weight_reps|reps|time|distance], is_custom, instructions, media_url)

Routine(id, user_id, name, folder, notes, order)
RoutineExercise(id, routine_id, exercise_id, order, target_sets, target_reps,
                rest_seconds, superset_group)

Workout(id, user_id, routine_id?, name, started_at, ended_at, notes,
        total_volume, total_sets)                 ← el calendario consulta por started_at
WorkoutExercise(id, workout_id, exercise_id, order, notes, superset_group)
Set(id, workout_exercise_id, order, type[normal|warmup|drop|failure],
    weight, reps, duration_s, distance_m, rpe, completed, is_pr)

PersonalRecord(id, user_id, exercise_id, kind[weight|e1rm|volume|reps], value,
               set_id, achieved_at)
BodyMetric(id, user_id, date, weight, body_fat, measurements{json})
ProgressPhoto(id, user_id, date, pose[front|side|back], uri)
PlannedWorkout(id, user_id, date, routine_id)
```

**Consulta del calendario:** `SELECT date(started_at), count(*), sum(total_volume) FROM workout WHERE started_at BETWEEN :inicio_mes AND :fin_mes GROUP BY date(started_at)`. Requiere un índice en `(user_id, started_at)`.

---

## 9. Stack tecnológico recomendado

| Capa | Opción recomendada | Alternativa |
|---|---|---|
| App | **React Native + Expo** (TypeScript) | Flutter |
| UI | NativeWind (Tailwind) + Reanimated | Tamagui |
| Calendario | `react-native-calendars` (personalizable) | componente propio |
| Gráficas | `victory-native` / Skia | `react-native-gifted-charts` |
| Mapa corporal | SVG propio con un `path` por músculo | `react-native-body-highlighter` |
| BD local | **SQLite (expo-sqlite) + Drizzle ORM** | WatermelonDB |
| Backend / sync (fase 2) | Supabase (Postgres + Auth + Storage) | Firebase |
| Estado | Zustand + TanStack Query | Redux Toolkit |

> Si prefieres empezar con una **web app (PWA)**: Next.js + Tailwind + IndexedDB (Dexie) funciona igual de bien para el MVP y se prueba más rápido en el móvil.

---

## 10. Hoja de ruta

| Fase | Alcance | Resultado |
|---|---|---|
| **MVP (fase 1)** | Requisitos **M**: registro de entrenamientos, rutinas, biblioteca, **calendario con navegación al detalle**, PRs, gráfica por ejercicio, peso corporal, offline | App usable a diario |
| **Fase 2** | Requisitos **S**: mapa corporal, rangos por músculo, rachas, fotos, medidas, superseries, RPE, sync en la nube, notificaciones | Motivación y visión global |
| **Fase 3** | Requisitos **C**: IA (planes, sobrecarga automática), widgets, Health, logros, heatmap anual | Diferenciación |

---

## 11. Criterios de aceptación del calendario

- [ ] Al terminar un entrenamiento, su día aparece marcado en el calendario sin recargar la app.
- [ ] Al tocar un día con 1 entrenamiento se abre directamente su detalle.
- [ ] Al tocar un día con varios entrenamientos se muestra una lista y cada elemento lleva a su detalle.
- [ ] Al tocar un día vacío no se navega a ninguna pantalla; se ofrecen acciones (registrar o planificar).
- [ ] Al editar la fecha de un entrenamiento, el calendario se actualiza.
- [ ] Al eliminar un entrenamiento, el día se desmarca si no le queda ninguno.
- [ ] Los días se agrupan según la **zona horaria local** (un entrenamiento a las 23:30 cuenta en ese día).
- [ ] El resumen del mes coincide con la suma de los entrenamientos que se ven.

---

## 12. Decisiones

**Tomadas (16/12/2026):**
- ✅ App personal y simple, sin cuenta ni nube: datos locales con exportación a JSON (ver 1.1).
- ✅ Sin IA por ahora.
- 🔶 Plataforma propuesta: PWA (pendiente de confirmar).

**Abiertas:**
1. **Plataforma**: confirmar PWA, o app nativa con Expo si hace falta.
2. **Cuenta**: retomar la nube solo si en el futuro se quiere usar en varios dispositivos.
3. **IA**: retomar en fase 3 si interesa.
4. **Fuente de ejercicios y animaciones**: ¿dataset abierto (p. ej. *free-exercise-db*, licencia pública) o contenido propio?
5. **Estándares de fuerza para los rangos**: definir las tablas por ejercicio, sexo y peso corporal.
