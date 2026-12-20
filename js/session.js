// Modo sesión guiada (fuerza y caminata).
import * as store from './store.js';
import * as P from './plan.js';
import { h, toast, sheet, confirmSheet, stepper, unlockAudio, alertEnd, keepAwake, wakeSupported } from './ui.js';

let root = null, tickTimer = null, onExit = () => {};
let countdown = null; // { exIdx, setIdx, endsAt, total } para ejercicios por tiempo

const st = () => store.get();
const S = () => st().activeSession;
const persist = () => store.save();

export function setExitHandler(fn) { onExit = fn; }

// ---------- Crear sesiones ----------
export function startStrength(routine) {
  const s = st();
  const date = P.today();
  const w = P.effWeek(s, date);
  const exercises = (s.routines[routine] || []).filter((id) => s.exercises[id]).map((exId) => {
    const t = P.targets(s, exId, w);
    const e = s.exercises[exId];
    const flagged = P.wristFlag(s, exId);
    const prev = P.lastLog(s, exId, flagged);
    return {
      exId, usedAlt: flagged, autoAlt: flagged,
      sets: Array.from({ length: t.sets }, () => ({ target: t.target, actual: t.target, done: false })),
      load: prev && prev.load ? prev.load : defaultLoad(e),
      effort: null, note: '', wristPain: false, startedAt: null, endedAt: null,
    };
  });
  s.activeSession = {
    id: store.uid(), date, type: 'strength', routine, week: w, startedAt: Date.now(), endedAt: null,
    step: -1, warmup: s.routines.warmup.map(() => false), exercises, rest: null,
  };
  begin();
}

export function startWalk() {
  const s = st();
  const date = P.today();
  const w = P.effWeek(s, date);
  const wp = P.walkPlan(s, w);
  s.activeSession = {
    id: store.uid(), date, type: 'walk', week: w, startedAt: Date.now(), endedAt: null,
    walk: { targetMin: wp.minutes, hills: wp.hills, km: null, note: '' }, step: 0, exercises: [],
  };
  begin();
}

function defaultLoad(e) {
  const s = st();
  if (e.load === 'band') return s.equipment.bands[1]?.name || s.equipment.bands[0]?.name || '';
  if (e.load === 'backpack') return `${s.equipment.backpackKg} kg`;
  return null;
}

function begin() {
  unlockAudio();
  persist();
  open();
}

// ---------- Abrir / cerrar ----------
export function open() {
  if (!S()) return;
  unlockAudio();
  keepAwake(true);
  if (!root) { root = h('div', { class: 'session', id: 'session' }); document.body.append(root); }
  document.body.classList.add('in-session');
  render();
  clearInterval(tickTimer);
  tickTimer = setInterval(tick, 500);
}

function minimize() {
  clearInterval(tickTimer);
  keepAwake(false);
  root && root.remove(); root = null;
  document.body.classList.remove('in-session');
  onExit();
}

// ---------- Tic del reloj ----------
function tick() {
  const a = S();
  if (!a || !root) return;
  const now = Date.now();
  root.querySelectorAll('[data-tick]').forEach((el) => {
    const k = el.dataset.tick;
    if (k === 'total') el.textContent = P.fmtDur(((a.endedAt || now) - a.startedAt) / 1000);
    if (k === 'ex') { const e = a.exercises[a.step]; if (e && e.startedAt) el.textContent = P.fmtDur(((e.endedAt || now) - e.startedAt) / 1000); }
    if (k === 'rest' && a.rest) el.textContent = P.fmtDur(Math.ceil((a.rest.endsAt - now) / 1000));
    if (k === 'cd' && countdown) el.textContent = Math.max(0, Math.ceil((countdown.endsAt - now) / 1000));
    if (k === 'walkpct' && a.type === 'walk') el.style.width = `${Math.min(100, ((now - a.startedAt) / 60000 / a.walk.targetMin) * 100)}%`;
  });
  if (a.rest && now >= a.rest.endsAt) {
    a.rest = null; persist();
    alertEnd(st().settings.sound);
    toast('¡Descanso terminado! A la siguiente serie 💪', 'ok');
    render();
  }
  if (countdown && now >= countdown.endsAt) {
    const { exIdx, setIdx } = countdown;
    countdown = null;
    alertEnd(st().settings.sound);
    const set = a.exercises[exIdx].sets[setIdx];
    completeSet(exIdx, setIdx, set.target);
  }
  if (a.type === 'walk' && !a.walkAlerted && now - a.startedAt >= a.walk.targetMin * 60000) {
    a.walkAlerted = true; persist();
    alertEnd(st().settings.sound);
    toast(`¡Llegaste a ${a.walk.targetMin} min! 🎉`, 'ok');
  }
}

// ---------- Acciones de series ----------
function completeSet(exIdx, setIdx, actual) {
  const a = S(), s = st();
  const log = a.exercises[exIdx];
  const set = log.sets[setIdx];
  set.actual = Number(actual) || 0;
  set.done = true;
  if (!log.startedAt) log.startedAt = Date.now();
  // Récord en vivo (solo con el ejercicio principal)
  if (!log.usedAlt) {
    const rec = P.records(s, log.exId).bestSet;
    const inSession = Math.max(0, ...a.exercises.filter((x, i) => i === exIdx).flatMap((x) => x.sets.filter((y, j) => y.done && j !== setIdx).map((y) => +y.actual)));
    if (rec && set.actual > rec.value && set.actual > inSession) {
      set.pr = true;
      const unit = s.exercises[log.exId].kind === 'time' ? ' s' : ' reps';
      toast(`🏆 ¡Nuevo récord! ${set.actual}${unit} (antes ${rec.value})`, 'pr');
    }
  }
  const allDone = log.sets.every((x) => x.done);
  if (allDone) log.endedAt = Date.now();
  const lastOfAll = allDone && exIdx === a.exercises.length - 1;
  if (!lastOfAll) {
    const secs = s.exercises[log.exId].rest || 60;
    a.rest = { endsAt: Date.now() + secs * 1000, total: secs };
  }
  persist();
  if (allDone && !lastOfAll && a.step === exIdx) { a.step = exIdx + 1; ensureStarted(); persist(); }
  render();
}

function ensureStarted() {
  const a = S();
  const e = a.exercises[a.step];
  if (e && !e.startedAt) { e.startedAt = Date.now(); persist(); }
}

function goto(step) {
  const a = S();
  a.step = Math.max(-1, Math.min(a.exercises.length, step));
  countdown = null;
  ensureStarted();
  persist();
  render();
  root && root.querySelector('.s-main')?.scrollTo(0, 0);
}

// ---------- Render ----------
function render() {
  const a = S();
  if (!root || !a) return;
  root.replaceChildren(a.type === 'walk' ? renderWalk(a) : renderStrength(a));
  if (a.rest) root.append(renderRest(a));
  tick();
}

function header(a, title) {
  const s = st();
  const now = Date.now();
  let estEnd = null;
  if (a.type === 'strength') estEnd = a.startedAt + 42 * 60000;
  else estEnd = a.startedAt + a.walk.targetMin * 60000;
  return h('header', { class: 's-head' },
    h('div', { class: 'row between' },
      h('button', { class: 'icon-btn', 'aria-label': 'Minimizar sesión', onclick: minimize }, '⌄'),
      h('div', { class: 's-title' }, title, h('small', {}, `Semana ${a.week}`)),
      h('button', { class: 'icon-btn', 'aria-label': 'Opciones', onclick: () => optionsSheet(a) }, '⋯')),
    h('div', { class: 's-clock', 'data-tick': 'total' }, P.fmtDur((now - a.startedAt) / 1000)),
    h('div', { class: 's-times' }, `Inicio ${P.fmtTime(a.startedAt)} · ${a.endedAt ? `Fin ${P.fmtTime(a.endedAt)}` : `Fin aprox. ${P.fmtTime(estEnd)}`}`,
      wakeSupported() ? h('span', { class: 'chip ok', title: 'La pantalla no se apagará' }, '☀ Pantalla activa') : h('span', { class: 'chip warn' }, 'Pantalla puede apagarse')),
    s.settings.sound ? null : h('small', { class: 'muted' }, 'Sonido desactivado en Ajustes'));
}

function optionsSheet(a) {
  sheet('Opciones de la sesión', (close) => h('div', { class: 'stack' },
    h('button', { class: 'btn', onclick: () => { close(); finish(); } }, 'Terminar y ver resumen'),
    h('button', { class: 'btn ghost', onclick: () => { close(); minimize(); } }, 'Minimizar (sigue corriendo)'),
    h('button', { class: 'btn danger', onclick: () => { close(); confirmSheet('Descartar sesión', 'Se borrará esta sesión sin guardarla.', 'Descartar', () => { st().activeSession = null; persist(); minimize(); }, true); } }, 'Descartar sesión')));
}

function renderStrength(a) {
  const s = st();
  const nav = h('nav', { class: 's-chips' },
    h('button', { class: `chip-btn ${a.step === -1 ? 'on' : ''} ${a.warmup.every(Boolean) ? 'done' : ''}`, onclick: () => goto(-1) }, 'Calentar'),
    a.exercises.map((e, i) => {
      const n = e.sets.filter((x) => x.done).length;
      return h('button', { class: `chip-btn ${a.step === i ? 'on' : ''} ${n === e.sets.length ? 'done' : ''}`, onclick: () => goto(i) }, `${i + 1}. ${n}/${e.sets.length}`);
    }),
    h('button', { class: `chip-btn ${a.step === a.exercises.length ? 'on' : ''}`, onclick: () => goto(a.exercises.length) }, 'Fin'));
  let main;
  if (a.step === -1) main = renderWarmup(a);
  else if (a.step >= a.exercises.length) main = renderSummary(a);
  else main = renderExercise(a, a.step);
  const atEnd = a.step >= a.exercises.length;
  return h('div', { class: 's-wrap' },
    header(a, `Fuerza ${a.routine}`),
    nav,
    h('main', { class: 's-main' }, main),
    atEnd ? null : h('footer', { class: 's-foot' },
      h('button', { class: 'btn ghost', disabled: a.step === -1, onclick: () => goto(a.step - 1) }, '← Anterior'),
      h('button', { class: 'btn primary', onclick: () => goto(a.step + 1) }, a.step === a.exercises.length - 1 ? 'Terminar →' : 'Siguiente →')));
}

function renderWarmup(a) {
  const s = st();
  return h('section', {},
    h('h2', {}, 'Calentamiento (una vuelta)'),
    h('p', { class: 'muted' }, 'Toca cada uno al terminarlo. Los que son por tiempo tienen cuenta regresiva.'),
    h('ul', { class: 'checklist' }, s.routines.warmup.map((w, i) => {
      const desc = w.secs ? `${w.secs} s` : `${w.reps}${w.perSide ? ' por pierna' : ''}`;
      return h('li', { class: a.warmup[i] ? 'done' : '' },
        h('button', { class: 'check', 'aria-pressed': a.warmup[i] ? 'true' : 'false', onclick: () => { a.warmup[i] = !a.warmup[i]; persist(); render(); } }, a.warmup[i] ? '✓' : ''),
        h('div', { class: 'grow' }, h('strong', {}, w.name), h('div', { class: 'muted' }, desc, w.note ? ` · ${w.note}` : '')),
        w.secs && !a.warmup[i] ? h('button', { class: 'btn small', onclick: () => warmCountdown(a, i, w.secs) }, `▶ ${w.secs} s`) : null);
    })),
    h('div', { class: 'note wrist' }, '🖐 Muñeca: en el calentamiento nunca apoyes peso en la mano izquierda.'));
}

function warmCountdown(a, i, secs) {
  unlockAudio();
  const ends = Date.now() + secs * 1000;
  const el = h('div', { class: 'big-count' }, String(secs));
  const close = sheet(st().routines.warmup[i].name, h('div', { class: 'center' }, el, h('p', { class: 'muted' }, 'Cuando termine sonará un aviso.')), { onClose: () => clearInterval(iv) });
  const iv = setInterval(() => {
    const left = Math.ceil((ends - Date.now()) / 1000);
    el.textContent = Math.max(0, left);
    if (left <= 0) { clearInterval(iv); alertEnd(st().settings.sound); a.warmup[i] = true; persist(); close(); render(); }
  }, 250);
}

function renderExercise(a, idx) {
  const s = st();
  const log = a.exercises[idx];
  const e = s.exercises[log.exId];
  const isTime = e.kind === 'time';
  const unit = isTime ? 's' : 'reps';
  const prev = P.lastLog(s, log.exId, log.usedAlt);
  const rec = P.records(s, log.exId);
  const sug = !log.usedAlt ? P.suggestion(s, log.exId) : null;
  const t = P.targets(s, log.exId, a.week);
  if (!log.startedAt) { log.startedAt = Date.now(); persist(); }
  const loadSel = e.load ? loadPicker(e, log) : null;

  return h('section', { class: 'ex' },
    h('div', { class: 'row between' },
      h('small', { class: 'muted' }, `Ejercicio ${idx + 1} de ${a.exercises.length}`),
      h('span', { class: 'ex-timer' }, '⏱ ', h('span', { 'data-tick': 'ex' }, '00:00'))),
    h('h2', { class: 'ex-name' }, log.usedAlt ? e.alt : e.name),
    log.usedAlt ? h('small', { class: 'muted' }, `Alternativa de: ${e.name}`) : null,
    h('p', { class: 'ex-target' }, `${log.sets.length} × ${log.sets[0]?.target ?? t.target} ${isTime ? 's' : 'reps'}${e.perSide ? ' por lado' : ''} · descanso ${e.rest} s`),
    log.autoAlt ? h('div', { class: 'note warn' }, '⚠ Te dolió la muñeca las últimas 2 veces con este ejercicio: hoy usamos la alternativa.') : null,
    h('div', { class: 'note wrist' }, h('strong', {}, '🖐 Muñeca: '), e.wrist),
    h('div', { class: 'row gap wrap' },
      h('button', { class: `btn small ${log.usedAlt ? 'primary' : 'ghost'}`, onclick: () => { log.usedAlt = !log.usedAlt; persist(); render(); } },
        log.usedAlt ? '↺ Volver al ejercicio principal' : `⇄ Usar alternativa`),
      !log.usedAlt ? h('small', { class: 'muted alt-txt' }, `Alternativa: ${e.alt}`) : null),
    e.cues && e.cues.length ? h('details', { class: 'cues' }, h('summary', {}, 'Técnica'), h('ul', {}, e.cues.map((c) => h('li', {}, c)))) : null,
    t.loadHint && e.load ? h('div', { class: 'note info' }, e.load === 'band' ? 'Semana 7+: prueba una banda más dura.' : 'Semana 7+: agrega peso a la mochila.') : null,
    sug ? h('div', { class: 'note ok' }, `📈 Listo para subir: ${sug.text}.`) : null,
    h('div', { class: 'prev' },
      h('div', {}, h('small', { class: 'muted' }, 'Sesión anterior'),
        h('div', {}, prev ? `${prev.sets.filter((x) => x.done).map((x) => x.actual).join(' · ') || '—'} ${unit}${prev.load ? ` · ${prev.load}` : ''}` : 'Primera vez'),
        prev ? h('small', { class: 'muted' }, P.fmtShort(prev.date), prev.wristPain ? ' · dolió muñeca' : '', prev.note ? ` · “${prev.note}”` : '') : null),
      h('div', {}, h('small', { class: 'muted' }, 'Récord'), h('div', {}, rec.bestSet ? `${rec.bestSet.value} ${unit}` : '—'))),
    loadSel,
    h('ol', { class: 'sets' }, log.sets.map((set, j) => renderSet(a, idx, j, set, isTime))),
    h('div', { class: 'row gap' },
      h('button', { class: 'btn small ghost', onclick: () => { log.sets.push({ target: log.sets[0]?.target || t.target, actual: log.sets[0]?.target || t.target, done: false }); persist(); render(); } }, '+ Serie'),
      log.sets.length > 1 ? h('button', { class: 'btn small ghost', onclick: () => { log.sets.pop(); persist(); render(); } }, '− Serie') : null),
    h('h3', {}, '¿Cómo se sintió?'),
    h('div', { class: 'seg' }, [['facil', '😌 Fácil'], ['bien', '🙂 Bien'], ['dificil', '😣 Difícil']].map(([k, lbl]) =>
      h('button', { class: log.effort === k ? 'on' : '', onclick: () => { log.effort = log.effort === k ? null : k; persist(); render(); } }, lbl))),
    h('label', { class: `pain ${log.wristPain ? 'on' : ''}` },
      h('input', { type: 'checkbox', checked: log.wristPain, onchange: (ev) => { log.wristPain = ev.target.checked; persist(); render(); } }),
      ' Me dolió la muñeca'),
    h('textarea', { class: 'note-in', rows: 2, placeholder: 'Nota rápida (opcional)', value: log.note, oninput: (ev) => { log.note = ev.target.value; persist(); } }));
}

function loadPicker(e, log) {
  const s = st();
  if (e.load === 'band') {
    return h('div', { class: 'field inline' }, h('span', {}, 'Banda'),
      h('select', { onchange: (ev) => { log.load = ev.target.value; persist(); } },
        s.equipment.bands.map((b) => h('option', { value: b.name, selected: log.load === b.name ? 'selected' : null }, b.name))));
  }
  const kg = parseFloat(log.load) || s.equipment.backpackKg;
  return h('div', { class: 'field inline' }, h('span', {}, 'Mochila'),
    stepper(kg, { step: 0.5, min: 0, suffix: ' kg', onchange: (v) => { log.load = `${v} kg`; persist(); } }));
}

function renderSet(a, idx, j, set, isTime) {
  const log = a.exercises[idx];
  const running = countdown && countdown.exIdx === idx && countdown.setIdx === j;
  if (set.done) {
    return h('li', { class: 'set done' },
      h('span', { class: 'set-n' }, j + 1),
      h('span', { class: 'grow' }, `${set.actual} ${isTime ? 's' : 'reps'}`, set.pr ? ' 🏆' : '', +set.actual < +set.target ? h('small', { class: 'muted' }, ` (meta ${set.target})`) : null),
      h('button', { class: 'btn small ghost', onclick: () => { set.done = false; log.endedAt = null; persist(); render(); } }, 'Editar'));
  }
  return h('li', { class: 'set' },
    h('span', { class: 'set-n' }, j + 1),
    stepper(set.actual, { step: isTime ? 5 : 1, min: 0, suffix: isTime ? ' s' : '', onchange: (v) => { set.actual = v; persist(); } }),
    isTime ? (running
      ? h('button', { class: 'btn primary small', onclick: () => { countdown = null; render(); } }, h('span', { 'data-tick': 'cd' }, ''), ' s ■')
      : h('button', { class: 'btn small', onclick: () => { unlockAudio(); countdown = { exIdx: idx, setIdx: j, endsAt: Date.now() + set.target * 1000 }; if (!log.startedAt) log.startedAt = Date.now(); render(); } }, `▶ ${set.target} s`)) : null,
    h('button', { class: 'btn primary done-btn', 'aria-label': `Serie ${j + 1} hecha`, onclick: () => { unlockAudio(); countdown = null; completeSet(idx, j, set.actual); } }, '✓'));
}

function renderRest(a) {
  const left = Math.ceil((a.rest.endsAt - Date.now()) / 1000);
  const next = nextSetText(a);
  return h('div', { class: 'rest-ov' },
    h('div', { class: 'rest-box' },
      h('small', {}, 'Descanso'),
      h('div', { class: 'rest-clock', 'data-tick': 'rest' }, P.fmtDur(left)),
      next ? h('p', {}, 'Sigue: ', h('strong', {}, next)) : null,
      h('div', { class: 'row gap' },
        h('button', { class: 'btn ghost grow', onclick: () => { a.rest.endsAt -= 15000; persist(); tick(); } }, '−15 s'),
        h('button', { class: 'btn ghost grow', onclick: () => { a.rest.endsAt += 15000; persist(); tick(); } }, '+15 s')),
      h('button', { class: 'btn primary big', onclick: () => { a.rest = null; persist(); render(); } }, 'Saltar descanso')));
}

function nextSetText(a) {
  const s = st();
  for (let i = Math.max(0, a.step); i < a.exercises.length; i++) {
    const log = a.exercises[i];
    const j = log.sets.findIndex((x) => !x.done);
    if (j >= 0) { const e = s.exercises[log.exId]; return `${log.usedAlt ? e.alt : e.name} · serie ${j + 1}`; }
  }
  return null;
}

// ---------- Resumen ----------
function summaryData(a) {
  const s = st();
  const end = a.endedAt || Date.now();
  const durationSec = (end - a.startedAt) / 1000;
  const kg = P.weightOn(s, a.date);
  let met = s.met.strength;
  if (a.type === 'walk') met = a.walk.hills ? s.met.walkHills : s.met.walk;
  const kcal = Math.round(P.kcalMET(met, kg, durationSec));
  let sets = 0, setsTotal = 0, reps = 0; const prs = [];
  for (const log of a.exercises) {
    const e = s.exercises[log.exId];
    setsTotal += log.sets.length;
    for (const x of log.sets) if (x.done) { sets++; if (e.kind !== 'time') reps += +x.actual; }
    if (log.sets.some((x) => x.pr)) prs.push(e.name);
  }
  // Comparación con la sesión anterior de la misma rutina
  const prev = s.sessions.filter((x) => x.type === a.type && x.routine === a.routine && x.id !== a.id).sort((x, y) => x.startedAt - y.startedAt).pop();
  let prevReps = null;
  if (prev) prevReps = prev.exercises.reduce((acc, l) => acc + (s.exercises[l.exId]?.kind === 'time' ? 0 : l.sets.filter((x) => x.done).reduce((q, x) => q + +x.actual, 0)), 0);
  return { durationSec, kcal, sets, setsTotal, reps, prs, prev, prevReps, kg, met };
}

function renderSummary(a) {
  const d = summaryData(a);
  return h('section', { class: 'summary' },
    h('h2', {}, '¡Buen trabajo! 🎉'),
    h('div', { class: 'stats' },
      stat('Duración', P.fmtDur(d.durationSec)),
      stat('Calorías', `${d.kcal} kcal`),
      stat('Series', `${d.sets}/${d.setsTotal}`),
      stat('Repeticiones', d.reps)),
    h('p', { class: 'muted' }, `Inicio ${P.fmtTime(a.startedAt)} · Fin ${P.fmtTime(a.endedAt || Date.now())} · MET ${d.met} con ${d.kg} kg`),
    d.prs.length ? h('div', { class: 'note ok' }, `🏆 Récords nuevos: ${d.prs.join(', ')}`) : null,
    d.prev ? h('div', { class: 'note info' }, `Vs. Fuerza ${a.routine} anterior (${P.fmtShort(d.prev.date)}): ${d.reps - d.prevReps >= 0 ? '+' : ''}${d.reps - d.prevReps} repeticiones, ${Math.round((d.durationSec - d.prev.durationSec) / 60)} min de diferencia.`) : null,
    a.exercises.some((l) => l.wristPain) ? h('div', { class: 'note warn' }, '🖐 Marcaste dolor de muñeca. Si se repite, la app usará la alternativa.') : null,
    a.exercises.some((l) => l.sets.some((x) => !x.done)) ? h('p', { class: 'muted' }, 'Hay series sin marcar; se guardan como no hechas.') : null,
    h('button', { class: 'btn primary big', onclick: () => save(a) }, 'Guardar sesión'),
    h('button', { class: 'btn ghost', onclick: () => goto(a.exercises.length - 1) }, '← Volver a los ejercicios'));
}

const stat = (k, v) => h('div', { class: 'stat' }, h('small', {}, k), h('strong', {}, v));

function finish() {
  const a = S();
  if (a.type === 'walk') { a.endedAt = Date.now(); persist(); render(); return; }
  goto(a.exercises.length);
}

function save(a) {
  const s = st();
  if (!a.endedAt) a.endedAt = Date.now();
  const d = summaryData(a);
  const session = {
    id: a.id, date: a.date, type: a.type, routine: a.routine || null, week: a.week,
    startedAt: a.startedAt, endedAt: a.endedAt, durationSec: Math.round(d.durationSec), kcal: d.kcal, weightKg: d.kg,
    exercises: a.exercises.map((l) => ({ exId: l.exId, usedAlt: l.usedAlt, load: l.load, effort: l.effort, note: l.note.trim(), wristPain: l.wristPain,
      durationSec: l.startedAt ? Math.round(((l.endedAt || a.endedAt) - l.startedAt) / 1000) : 0,
      sets: l.sets.map((x) => ({ target: x.target, actual: +x.actual, done: x.done, pr: !!x.pr })) })),
    walk: a.walk ? { minutes: a.walk.minutes ?? Math.round(d.durationSec / 60), hills: a.walk.hills, km: a.walk.km, note: a.walk.note || '' } : null,
  };
  s.sessions.push(session);
  s.activeSession = null;
  if (s.settings.routineOverride && s.settings.routineOverride.date === a.date) s.settings.routineOverride = null;
  persist();
  toast('Sesión guardada ✓', 'ok');
  minimize();
}

// ---------- Caminata ----------
function renderWalk(a) {
  const ended = !!a.endedAt;
  if (ended) {
    if (a.walk.minutes === undefined || a.walk.minutes === null) a.walk.minutes = Math.round((a.endedAt - a.startedAt) / 60000);
    const s = st();
    const kg = P.weightOn(s, a.date);
    const met = a.walk.hills ? s.met.walkHills : s.met.walk;
    const kcalEl = h('strong', {}, '');
    const upd = () => { kcalEl.textContent = `${Math.round(P.kcalMET(met, kg, a.walk.minutes * 60))} kcal`; };
    upd();
    return h('div', { class: 's-wrap' }, header(a, 'Caminata rápida'),
      h('main', { class: 's-main' }, h('section', { class: 'summary' },
        h('h2', {}, '¡Caminata lista! 🎉'),
        h('div', { class: 'stats' }, stat('Calorías', kcalEl), stat('Meta', `${a.walk.targetMin} min`)),
        h('div', { class: 'field' }, h('span', {}, 'Minutos caminados'),
          stepper(a.walk.minutes, { step: 1, min: 1, suffix: ' min', onchange: (v) => { a.walk.minutes = v; persist(); upd(); } })),
        h('label', { class: 'field' }, h('span', {}, 'Distancia (km, opcional)'),
          h('input', { type: 'number', inputmode: 'decimal', step: 0.1, min: 0, value: a.walk.km ?? '', onchange: (ev) => { a.walk.km = ev.target.value ? +ev.target.value : null; persist(); } })),
        h('label', { class: 'pain' }, h('input', { type: 'checkbox', checked: a.walk.hills, onchange: (ev) => { a.walk.hills = ev.target.checked; persist(); render(); } }), ' Con subidas'),
        h('textarea', { class: 'note-in', rows: 2, placeholder: 'Nota (opcional)', value: a.walk.note, oninput: (ev) => { a.walk.note = ev.target.value; persist(); } }),
        h('button', { class: 'btn primary big', onclick: () => { a.durationOverride = true; save({ ...a, endedAt: a.startedAt + a.walk.minutes * 60000 }); } }, 'Guardar caminata'),
        h('button', { class: 'btn ghost', onclick: () => { a.endedAt = null; a.walk.minutes = null; persist(); render(); } }, 'Seguir caminando'))));
  }
  return h('div', { class: 's-wrap' }, header(a, 'Caminata rápida'),
    h('main', { class: 's-main' }, h('section', { class: 'walk' },
      h('p', { class: 'ex-target' }, `Meta: ${a.walk.targetMin} min${a.walk.hills ? ' con subidas' : ''} a paso rápido`),
      h('div', { class: 'pbar big' }, h('div', { class: 'pbar-fill ok', 'data-tick': 'walkpct', style: 'width:0%' })),
      h('ul', { class: 'tips' },
        h('li', {}, 'Paso rápido: puedes hablar pero no cantar.'),
        a.walk.hills ? h('li', {}, 'Busca calles con subida o escaleras al menos 10 min.') : null,
        h('li', {}, 'Brazos relajados; no cargues bolsas con la mano izquierda.'),
        P.planFor(st(), a.date).note ? h('li', {}, `Recuerda: ${P.planFor(st(), a.date).note}.`) : null),
      h('button', { class: 'btn primary big', onclick: finish }, 'Terminar caminata'))));
}

// Registro manual de caminata sin cronómetro
export function logWalkManual(onDone) {
  const s = st();
  const date = P.today();
  const w = P.effWeek(s, date);
  const wp = P.walkPlan(s, w);
  let minutes = wp.minutes, hills = wp.hills, km = null;
  sheet('Registrar caminata', (close) => h('div', { class: 'stack' },
    h('div', { class: 'field' }, h('span', {}, 'Minutos'), stepper(minutes, { step: 5, min: 5, suffix: ' min', onchange: (v) => { minutes = v; } })),
    h('label', { class: 'field' }, h('span', {}, 'Distancia (km, opcional)'), h('input', { type: 'number', inputmode: 'decimal', step: 0.1, onchange: (e) => { km = e.target.value ? +e.target.value : null; } })),
    h('label', { class: 'pain' }, h('input', { type: 'checkbox', checked: hills, onchange: (e) => { hills = e.target.checked; } }), ' Con subidas'),
    h('button', { class: 'btn primary big', onclick: () => {
      const kg = P.weightOn(s, date);
      const end = Date.now();
      s.sessions.push({ id: store.uid(), date, type: 'walk', routine: null, week: w, startedAt: end - minutes * 60000, endedAt: end,
        durationSec: minutes * 60, kcal: Math.round(P.kcalMET(hills ? s.met.walkHills : s.met.walk, kg, minutes * 60)), weightKg: kg,
        exercises: [], walk: { minutes, hills, km, note: '' } });
      persist(); close(); toast('Caminata guardada ✓', 'ok'); onDone && onDone();
    } }, 'Guardar')));
}
