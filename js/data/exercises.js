// Catálogo inicial de ejercicios. Los ids son estables: no cambiarlos.
export const MUSCLES = [
  'Pecho', 'Espalda', 'Hombros', 'Bíceps', 'Tríceps',
  'Cuádriceps', 'Isquios', 'Glúteos', 'Gemelos', 'Core', 'Otros',
];

const list = {
  'Pecho': [
    ['press-banca', 'Press banca'],
    ['press-inclinado', 'Press inclinado con barra'],
    ['press-mancuernas', 'Press con mancuernas'],
    ['press-inclinado-mancuernas', 'Press inclinado con mancuernas'],
    ['aperturas', 'Aperturas con mancuernas'],
    ['cruce-poleas', 'Cruce de poleas'],
    ['contractor-pecho', 'Contractor de pecho (máquina)'],
    ['fondos', 'Fondos en paralelas'],
    ['flexiones', 'Flexiones'],
  ],
  'Espalda': [
    ['dominadas', 'Dominadas'],
    ['jalon', 'Jalón al pecho'],
    ['remo-barra', 'Remo con barra'],
    ['remo-mancuerna', 'Remo con mancuerna'],
    ['remo-polea', 'Remo en polea baja'],
    ['remo-maquina', 'Remo en máquina'],
    ['peso-muerto', 'Peso muerto'],
    ['pullover-polea', 'Pullover en polea'],
  ],
  'Hombros': [
    ['press-militar', 'Press militar'],
    ['press-hombro-mancuernas', 'Press de hombro con mancuernas'],
    ['elevaciones-laterales', 'Elevaciones laterales'],
    ['pajaros', 'Pájaros (deltoides posterior)'],
    ['face-pull', 'Face pull'],
  ],
  'Bíceps': [
    ['curl-barra', 'Curl con barra'],
    ['curl-mancuernas', 'Curl con mancuernas'],
    ['curl-martillo', 'Curl martillo'],
    ['curl-predicador', 'Curl predicador'],
  ],
  'Tríceps': [
    ['press-frances', 'Press francés'],
    ['extension-polea', 'Extensión de tríceps en polea'],
    ['press-cerrado', 'Press banca agarre cerrado'],
    ['extension-tras-nuca', 'Extensión tras nuca'],
  ],
  'Cuádriceps': [
    ['sentadilla', 'Sentadilla'],
    ['sentadilla-hack', 'Sentadilla hack'],
    ['prensa', 'Prensa de piernas'],
    ['extension-cuadriceps', 'Extensión de cuádriceps'],
    ['zancadas', 'Zancadas'],
    ['sentadilla-bulgara', 'Sentadilla búlgara'],
  ],
  'Isquios': [
    ['peso-muerto-rumano', 'Peso muerto rumano'],
    ['curl-femoral', 'Curl femoral tumbado'],
    ['curl-femoral-sentado', 'Curl femoral sentado'],
  ],
  'Glúteos': [
    ['hip-thrust', 'Hip thrust'],
    ['patada-gluteo', 'Patada de glúteo en polea'],
    ['abductores', 'Abductores (máquina)'],
  ],
  'Gemelos': [
    ['gemelos-pie', 'Elevación de gemelos de pie'],
    ['gemelos-sentado', 'Elevación de gemelos sentado'],
  ],
  'Core': [
    ['crunch-polea', 'Crunch en polea'],
    ['elevacion-piernas', 'Elevación de piernas colgado'],
    ['rueda-abdominal', 'Rueda abdominal'],
  ],
};

export const SEED_EXERCISES = Object.entries(list).flatMap(([muscle, items]) =>
  items.map(([id, name]) => ({ id, name, muscle, isCustom: false })),
);
