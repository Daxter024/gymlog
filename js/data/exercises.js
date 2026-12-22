// Catálogo de ejercicios: músculos, zonas, tipos de variante y ejercicios.
//
// Para añadir o cambiar ejercicios lee «Añadir ejercicios al catálogo» en docs/DISENO_TECNICO.md (§12).
// Resumen: añade una línea a CATALOG con un id NUEVO y estable. Al abrir la app,
// db.syncCatalog() la añade también a quien ya tenga datos. Si cambias la zona o la variante
// de un ejercicio que ya existía, sube CATALOG_VERSION para que se actualice en los dispositivos.

export const CATALOG_VERSION = 2;

export const MUSCLES = [
  'Pecho', 'Espalda', 'Hombros', 'Bíceps', 'Tríceps',
  'Cuádriceps', 'Isquios', 'Glúteos', 'Gemelos', 'Core', 'Otros',
];

/** Zonas de cada músculo, en el orden en que se muestran. */
export const ZONES = {
  'Pecho': ['Pectoral superior', 'Pectoral medio', 'Pectoral inferior'],
  'Espalda': ['Dorsal (amplitud)', 'Espalda media (grosor)', 'Lumbar'],
  'Hombros': ['Deltoides anterior', 'Deltoides lateral', 'Deltoides posterior', 'Trapecio'],
  'Bíceps': ['Bíceps (general)', 'Cabeza larga', 'Cabeza corta', 'Braquial'],
  'Tríceps': ['Cabeza larga', 'Cabezas lateral y medial', 'Tríceps (general)'],
  'Cuádriceps': ['Cuádriceps'],
  'Isquios': ['Isquiotibiales'],
  'Glúteos': ['Glúteo mayor', 'Glúteo medio'],
  'Gemelos': ['Gastrocnemio', 'Sóleo'],
  'Core': ['Abdomen'],
  'Otros': ['Aductores', 'Otros'],
};

/**
 * Tipos de variante. Un ejercicio con `variation: 'angle'` deja elegir la inclinación en cada
 * entrenamiento y rutina (se guarda en `variant`, p. ej. «30°»). Siempre se puede escribir otra.
 */
export const VARIATIONS = {
  angle: { label: 'Inclinación del banco', options: ['15°', '30°', '45°', '60°'] },
  grip: { label: 'Agarre', options: ['Prono', 'Supino', 'Neutro', 'Abierto', 'Estrecho'] },
  equip: { label: 'Material', options: ['Mancuernas', 'Polea', 'Máquina'] },
  posture: { label: 'Posición', options: ['De pie', 'Sentado', 'Banco inclinado'] },
  attachment: { label: 'Accesorio', options: ['Cuerda', 'Barra recta', 'Barra V'] },
};

// [id, nombre, músculo, zona, { perSide, variation }]
// Los ids son estables: NUNCA los cambies (los entrenamientos guardados los referencian).
const rows = [
  // Pecho
  ['press-inclinado', 'Press inclinado con barra', 'Pecho', 'Pectoral superior', { perSide: true, variation: 'angle' }],
  ['press-inclinado-mancuernas', 'Press inclinado con mancuernas', 'Pecho', 'Pectoral superior', { variation: 'angle' }],
  ['inclinado-smith', 'Press inclinado en Smith', 'Pecho', 'Pectoral superior', { perSide: true, variation: 'angle' }],
  ['inclinado-maquina', 'Press inclinado en máquina', 'Pecho', 'Pectoral superior'],
  ['cruce-poleas-bajo', 'Cruce de poleas de abajo arriba', 'Pecho', 'Pectoral superior'],
  ['press-banca', 'Press banca', 'Pecho', 'Pectoral medio', { perSide: true }],
  ['press-mancuernas', 'Press con mancuernas', 'Pecho', 'Pectoral medio'],
  ['press-pecho-maquina', 'Press de pecho en máquina', 'Pecho', 'Pectoral medio'],
  ['contractor-pecho', 'Peck deck', 'Pecho', 'Pectoral medio'],
  ['cruce-poleas', 'Cruce de poleas', 'Pecho', 'Pectoral medio'],
  ['aperturas', 'Aperturas con mancuernas', 'Pecho', 'Pectoral medio', { variation: 'angle' }],
  ['flexiones', 'Flexiones', 'Pecho', 'Pectoral medio'],
  ['fondos', 'Fondos en paralelas', 'Pecho', 'Pectoral inferior'],
  ['press-declinado', 'Press declinado', 'Pecho', 'Pectoral inferior', { perSide: true }],
  ['cruce-poleas-alto', 'Cruce de poleas de arriba abajo', 'Pecho', 'Pectoral inferior'],
  // Espalda
  ['dominadas', 'Dominadas', 'Espalda', 'Dorsal (amplitud)', { variation: 'grip' }],
  ['jalon', 'Jalón al pecho', 'Espalda', 'Dorsal (amplitud)', { variation: 'grip' }],
  ['jalon-maquina', 'Jalón en máquina', 'Espalda', 'Dorsal (amplitud)'],
  ['pullover-polea', 'Pullover en polea', 'Espalda', 'Dorsal (amplitud)', { variation: 'attachment' }],
  ['remo-barra', 'Remo con barra', 'Espalda', 'Espalda media (grosor)', { variation: 'grip' }],
  ['remo-t', 'Remo en T', 'Espalda', 'Espalda media (grosor)', { variation: 'grip' }],
  ['remo-mancuerna', 'Remo con mancuerna', 'Espalda', 'Espalda media (grosor)'],
  ['remo-polea', 'Remo en polea baja', 'Espalda', 'Espalda media (grosor)', { variation: 'grip' }],
  ['remo-polea-abierto', 'Remo en polea (agarre abierto)', 'Espalda', 'Espalda media (grosor)'],
  ['remo-polea-unilateral', 'Remo sentado unilateral', 'Espalda', 'Espalda media (grosor)'],
  ['remo-gironda', 'Remo Gironda', 'Espalda', 'Espalda media (grosor)'],
  ['remo-maquina', 'Remo en máquina', 'Espalda', 'Espalda media (grosor)', { variation: 'grip' }],
  ['peso-muerto', 'Peso muerto', 'Espalda', 'Lumbar'],
  // Hombros
  ['press-militar', 'Press militar con barra', 'Hombros', 'Deltoides anterior', { perSide: true }],
  ['press-hombro-mancuernas', 'Press militar con mancuernas', 'Hombros', 'Deltoides anterior', { variation: 'posture' }],
  ['press-militar-maquina', 'Press militar en máquina', 'Hombros', 'Deltoides anterior'],
  ['press-arnold', 'Press Arnold', 'Hombros', 'Deltoides anterior'],
  ['elevaciones-laterales', 'Elevaciones laterales', 'Hombros', 'Deltoides lateral', { variation: 'equip' }],
  ['elevaciones-laterales-maquina', 'Elevaciones laterales en máquina', 'Hombros', 'Deltoides lateral'],
  ['pajaros', 'Pájaros (deltoides posterior)', 'Hombros', 'Deltoides posterior'],
  ['peck-deck-inverso', 'Peck deck inverso', 'Hombros', 'Deltoides posterior'],
  ['pajaros-polea', 'Deltoides posterior en polea', 'Hombros', 'Deltoides posterior'],
  ['face-pull', 'Face pull', 'Hombros', 'Deltoides posterior'],
  ['encogimientos', 'Encogimientos', 'Hombros', 'Trapecio', { variation: 'equip' }],
  // Bíceps
  ['curl-barra', 'Curl con barra', 'Bíceps', 'Bíceps (general)'],
  ['curl-barra-z', 'Curl con barra Z', 'Bíceps', 'Bíceps (general)', { perSide: true }],
  ['curl-mancuernas', 'Curl con mancuernas', 'Bíceps', 'Bíceps (general)', { variation: 'posture' }],
  ['curl-polea', 'Curl en polea', 'Bíceps', 'Bíceps (general)', { variation: 'attachment' }],
  ['curl-maquina', 'Curl en máquina', 'Bíceps', 'Bíceps (general)'],
  ['curl-inclinado', 'Curl en banco inclinado', 'Bíceps', 'Cabeza larga', { variation: 'angle' }],
  ['curl-predicador', 'Curl predicador (Scott)', 'Bíceps', 'Cabeza corta', { perSide: true }],
  ['curl-martillo', 'Curl martillo', 'Bíceps', 'Braquial', { variation: 'posture' }],
  ['curl-martillo-polea', 'Curl martillo en polea', 'Bíceps', 'Braquial'],
  // Tríceps
  ['press-frances', 'Press francés', 'Tríceps', 'Cabeza larga'],
  ['extension-tras-nuca', 'Katana (extensión tras nuca en polea)', 'Tríceps', 'Cabeza larga', { variation: 'attachment' }],
  ['extension-polea', 'Extensión de tríceps en polea', 'Tríceps', 'Cabezas lateral y medial', { variation: 'attachment' }],
  ['triceps-polea-unilateral', 'Tríceps en polea unilateral', 'Tríceps', 'Cabezas lateral y medial'],
  ['press-cerrado', 'Press banca agarre cerrado', 'Tríceps', 'Tríceps (general)', { perSide: true }],
  // Piernas
  ['sentadilla', 'Sentadilla', 'Cuádriceps', 'Cuádriceps'],
  ['sentadilla-hack', 'Sentadilla hack', 'Cuádriceps', 'Cuádriceps', { perSide: true }],
  ['prensa', 'Prensa de piernas', 'Cuádriceps', 'Cuádriceps', { perSide: true }],
  ['extension-cuadriceps', 'Extensión de cuádriceps', 'Cuádriceps', 'Cuádriceps'],
  ['zancadas', 'Zancadas', 'Cuádriceps', 'Cuádriceps'],
  ['sentadilla-bulgara', 'Sentadilla búlgara', 'Cuádriceps', 'Cuádriceps'],
  ['peso-muerto-rumano', 'Peso muerto rumano', 'Isquios', 'Isquiotibiales'],
  ['curl-femoral', 'Curl femoral tumbado', 'Isquios', 'Isquiotibiales'],
  ['curl-femoral-sentado', 'Curl femoral sentado', 'Isquios', 'Isquiotibiales'],
  ['hip-thrust', 'Hip thrust', 'Glúteos', 'Glúteo mayor'],
  ['patada-gluteo', 'Patada de glúteo en polea', 'Glúteos', 'Glúteo mayor'],
  ['gluteo-maquina', 'Glúteo en máquina', 'Glúteos', 'Glúteo mayor'],
  ['abductores', 'Abductores (máquina)', 'Glúteos', 'Glúteo medio'],
  ['gemelos-pie', 'Elevación de gemelos de pie', 'Gemelos', 'Gastrocnemio'],
  ['gemelos-sentado', 'Elevación de gemelos sentado', 'Gemelos', 'Sóleo'],
  ['aductores', 'Aductores (máquina)', 'Otros', 'Aductores'],
  // Core
  ['crunch-polea', 'Crunch en polea', 'Core', 'Abdomen'],
  ['crunch-maquina', 'Crunch en máquina', 'Core', 'Abdomen'],
  ['elevacion-piernas', 'Elevación de piernas', 'Core', 'Abdomen'],
  ['rueda-abdominal', 'Rueda abdominal', 'Core', 'Abdomen'],
];

export const CATALOG = rows.map(([id, name, muscle, zone, opts = {}]) => ({
  id, name, muscle, zone, isCustom: false, ...opts,
}));

/** Zonas a mostrar para un músculo (incluye «Sin zona» si algún ejercicio no la tiene). */
export const zonesOf = (muscle) => ZONES[muscle] || [];
