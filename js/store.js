// Almacenamiento local: todo el estado vive en un objeto JSON en localStorage.
const KEY = 'rutina-casa-v1';
export const SCHEMA = 1;

const ex = (o) => ({ bonus: 0, load: null, cues: [], ...o });

export function defaultExercises() {
  return {
    sentadilla_silla: ex({
      name: 'Sentadilla a silla', kind: 'reps', sets: 3, reps: 10, rest: 90, big: true,
      wrist: 'Brazos al frente o cruzados al pecho. No apoyes las manos en la silla ni en las rodillas para levantarte.',
      alt: 'Sentadilla a silla más alta (menos rango), brazos al frente',
      cues: ['Pies al ancho de hombros', 'Cadera hacia atrás, toca la silla sin dejarte caer', 'Empuja con los talones al subir'],
    }),
    lagartija_pared: ex({
      name: 'Lagartija inclinada en pared con puños', kind: 'reps', sets: 3, reps: 8, rest: 60,
      wrist: 'Apoya los nudillos con el puño cerrado y la muñeca recta, alineada con el antebrazo. Nunca la palma plana con la muñeca doblada hacia atrás.',
      alt: 'Press de pecho con banda de pie (muñeca neutra, pulgar arriba)', load: 'band',
      cues: ['Cuerpo en línea recta de cabeza a talones', 'Codos a 45° del cuerpo', 'Baja el pecho hacia la pared con control'],
    }),
    puente_gluteo: ex({
      name: 'Puente de glúteo', kind: 'reps', sets: 3, reps: 12, rest: 60,
      wrist: 'Brazos relajados a los lados. No empujes el piso con las manos para subir.',
      alt: 'Puente con pausa de 2 s arriba (brazos cruzados al pecho)',
      cues: ['Talones cerca de la cadera', 'Aprieta glúteos arriba', 'Costillas abajo, no arquees la espalda'],
    }),
    remo_banda: ex({
      name: 'Remo con banda', kind: 'reps', sets: 3, reps: 12, rest: 60, load: 'band',
      wrist: 'Agarre neutro (pulgar arriba) con la muñeca recta. Si sostener molesta, enrolla la banda en el antebrazo izquierdo.',
      alt: 'Remo con la banda enrollada en el antebrazo (sin agarrar con la mano)',
      cues: ['Hombros abajo y atrás', 'Codos pegados al cuerpo', 'Junta los omóplatos 1 s al final'],
    }),
    plancha_antebrazos: ex({
      name: 'Plancha en antebrazos', kind: 'time', sets: 3, reps: 20, rest: 60,
      wrist: 'Todo el peso en los antebrazos, puños de lado o palmas juntas. Cero peso sobre la mano.',
      alt: 'Plancha en antebrazos con rodillas apoyadas',
      cues: ['Codos bajo los hombros', 'Aprieta abdomen y glúteos', 'Respira, no contengas el aire'],
    }),
    talones: ex({
      name: 'Elevación de talones', kind: 'reps', sets: 2, reps: 15, rest: 60,
      wrist: 'Si necesitas equilibrio, toca la pared con la mano derecha o el antebrazo izquierdo, no con la palma izquierda.',
      alt: 'Elevación de talones sentado con la mochila sobre las rodillas',
      cues: ['Sube lo más alto posible', 'Pausa 1 s arriba', 'Baja lento'],
    }),
    zancada_atras: ex({
      name: 'Zancada atrás', kind: 'reps', sets: 3, reps: 8, perSide: true, rest: 90, big: true,
      wrist: 'Manos en la cintura. Si pierdes equilibrio, toca la pared con la mano derecha.',
      alt: 'Sentadilla dividida estática junto a la pared (mano derecha de apoyo)',
      cues: ['Paso largo hacia atrás', 'Rodilla de atrás casi al piso', 'Empuja con el talón de adelante'],
    }),
    buenos_dias: ex({
      name: 'Buenos días con mochila', kind: 'reps', sets: 3, reps: 10, rest: 90, big: true, load: 'backpack',
      wrist: 'Mochila puesta con ambos tirantes y manos cruzadas al pecho. No la sostengas con las manos.',
      alt: 'Bisagra de cadera sin peso, manos en la cintura',
      cues: ['Rodillas ligeramente flexionadas', 'Cadera hacia atrás, espalda recta', 'Sube apretando glúteos'],
    }),
    subir_escalon: ex({
      name: 'Subir escalón', kind: 'reps', sets: 3, reps: 10, perSide: true, rest: 90, big: true,
      wrist: 'No te jales del barandal con la mano izquierda; usa la derecha si necesitas apoyo.',
      alt: 'Escalón más bajo o marcha con rodillas altas en el lugar',
      cues: ['Todo el pie sobre el escalón', 'Empuja con la pierna de arriba, no impulses con la de abajo', 'Baja con control'],
    }),
    aperturas_banda: ex({
      name: 'Aperturas con banda', kind: 'reps', sets: 3, reps: 12, rest: 60, load: 'band',
      wrist: 'Agarre suave con la muñeca recta; enrolla la banda en la palma sin doblar la muñeca hacia atrás.',
      alt: 'Y-T acostado boca abajo, sin peso ni apoyo en las manos',
      cues: ['Brazos extendidos a la altura del pecho', 'Abre juntando los omóplatos', 'Regresa lento'],
    }),
    dead_bug: ex({
      name: 'Dead bug', kind: 'reps', sets: 3, reps: 8, perSide: true, rest: 60,
      wrist: 'Brazos al techo con las muñecas relajadas y sin carga.',
      alt: 'Dead bug solo piernas (brazos en el piso)',
      cues: ['Espalda baja pegada al piso', 'Extiende brazo y pierna contrarios', 'Exhala al extender'],
    }),
    sentadilla_pared: ex({
      name: 'Sentadilla en pared', kind: 'time', sets: 3, reps: 30, rest: 60,
      wrist: 'Manos en los muslos o cruzadas. No empujes la pared con las palmas.',
      alt: 'Sentadilla en pared más alta (menos flexión de rodilla)',
      cues: ['Espalda completa contra la pared', 'Rodillas sobre los tobillos', 'Muslos lo más paralelos que aguantes'],
    }),
  };
}

export function defaultWarmup() {
  return [
    { name: 'Marcha en el lugar', secs: 60 },
    { name: 'Círculos de hombros', secs: 30 },
    { name: 'Giros de cadera', secs: 30 },
    { name: 'Sentadillas al aire', reps: 10 },
    { name: 'Zancadas atrás', reps: 6, perSide: true },
    { name: 'Círculos suaves de muñeca', secs: 20, note: 'Solo en rango cómodo, sin dolor.' },
  ];
}

export function defaultState() {
  return {
    schema: SCHEMA,
    profile: {
      name: '', age: 26, sex: 'M', heightCm: 185, startWeight: 110, goalLossKg: 20,
      rateMin: 0.5, rateMax: 1, startDate: '2026-12-21', activity: 1.375,
      notes: 'Muñeca izquierda lesionada: nada que cargue peso con la mano doblada hacia atrás.',
    },
    goals: {
      kcalMin: 2100, kcalMax: 2300, protMin: 120, protMax: 150,
      waterMinMl: 2500, waterMaxMl: 3000, glassMl: 250,
      stepsBase: 7000, stepsMax: 10000, stepsInc: 500, stepsEveryWeeks: 2, stepsManual: null,
      gracePerWeek: 1,
    },
    // 0 = domingo ... 6 = sábado
    schedule: {
      0: { type: 'rest', time: '' },
      1: { type: 'walk', time: '17:30', note: 'Juntas 7–10 PM' },
      2: { type: 'strength', time: '10:00', note: '' },
      3: { type: 'walk', time: '17:30', note: 'Juntas 7–10 PM' },
      4: { type: 'strength', time: '10:00', note: '' },
      5: { type: 'walk', time: '17:30', note: 'Juntas 7–10 PM' },
      6: { type: 'strength', time: '10:00', note: '' },
    },
    walk: { w12: 30, w34: 40, w5: 45 },
    equipment: {
      bands: [
        { id: 'b1', name: 'Ligera' },
        { id: 'b2', name: 'Media' },
        { id: 'b3', name: 'Fuerte' },
      ],
      backpackKg: 5,
    },
    met: { walk: 4.3, walkHills: 5.3, strength: 3.8 },
    exercises: defaultExercises(),
    routines: {
      warmup: defaultWarmup(),
      A: ['sentadilla_silla', 'lagartija_pared', 'puente_gluteo', 'remo_banda', 'plancha_antebrazos', 'talones'],
      B: ['zancada_atras', 'buenos_dias', 'subir_escalon', 'aperturas_banda', 'dead_bug', 'sentadilla_pared'],
    },
    sessions: [],
    activeSession: null,
    days: {},
    foods: [
      { id: 'f1', name: 'Huevo (1 pieza)', kcal: 72, prot: 6 },
      { id: 'f2', name: 'Pechuga de pollo 150 g', kcal: 248, prot: 46 },
      { id: 'f3', name: 'Tortilla de maíz', kcal: 60, prot: 1.5 },
      { id: 'f4', name: 'Yogur griego natural 170 g', kcal: 100, prot: 17 },
      { id: 'f5', name: 'Atún en agua (lata)', kcal: 110, prot: 25 },
      { id: 'f6', name: 'Plátano', kcal: 105, prot: 1.3 },
    ],
    combos: [],
    weights: [],
    waists: [],
    settings: { theme: 'auto', sound: true, lastBackup: null, defaultEffort: null },
  };
}

let state = null;
const listeners = new Set();

function merge(base, saved) {
  // Rellena claves nuevas sin pisar los datos del usuario.
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return saved === undefined ? base : saved;
  const out = { ...base };
  for (const k of Object.keys(saved || {})) {
    out[k] = (k in base && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) && saved[k] && typeof saved[k] === 'object' && !Array.isArray(saved[k]))
      ? merge(base[k], saved[k]) : saved[k];
  }
  return out;
}

export function load() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { saved = null; }
  const base = defaultState();
  if (saved) {
    // Los ejercicios del usuario reemplazan por completo los de fábrica (puede haber borrado alguno).
    const exs = saved.exercises;
    state = merge(base, saved);
    if (exs) state.exercises = exs;
  } else {
    state = base;
  }
  state.schema = SCHEMA;
  return state;
}

export function get() { return state || load(); }

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    alert('No se pudo guardar: el almacenamiento está lleno. Exporta un respaldo.');
  }
  listeners.forEach((fn) => fn(state));
}

export function update(fn) { fn(state); save(); }
export function onChange(fn) { listeners.add(fn); }

export function exportJSON() {
  return JSON.stringify({ app: 'rutina-casa', exportedAt: new Date().toISOString(), data: state }, null, 1);
}

export function importJSON(text) {
  const parsed = JSON.parse(text);
  const data = parsed && parsed.app === 'rutina-casa' ? parsed.data : parsed;
  if (!data || typeof data !== 'object' || !data.profile || !Array.isArray(data.sessions)) {
    throw new Error('El archivo no parece un respaldo de esta app.');
  }
  const exs = data.exercises;
  state = merge(defaultState(), data);
  if (exs) state.exercises = exs;
  save();
}

export function resetAll() {
  state = defaultState();
  save();
}

export function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
