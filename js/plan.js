// Lógica pura: fechas, progresión, rutina del día, racha, calorías, récords y sugerencias.

// ---------- Fechas (siempre en hora local, formato AAAA-MM-DD) ----------
export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000); // b - a
export const dow = (s) => parse(s).getDay();
export const mondayOf = (s) => addDays(s, -((dow(s) + 6) % 7));
export const today = () => ymd();

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const dayName = (s) => DIAS[dow(s)];
export const dayShort = (i) => DIAS_CORTOS[i];
export const monthName = (m) => MESES[m];
export const fmtDate = (s) => { const d = parse(s); return `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`; };
export const fmtShort = (s) => { const d = parse(s); return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`; };
export const fmtTime = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const fmtDur = (sec) => {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};
export const fmtNum = (n, dec = 0) => Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: dec, maximumFractionDigits: dec });
export const fmt12 = (hhmm) => {
  if (!hhmm) return '';
  let [h, m] = hhmm.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return `${h}:${pad(m)} ${ap}`;
};

// ---------- Semana de progresión ----------
export function weekNum(st, date) {
  const d = diffDays(st.profile.startDate, date);
  return d < 0 ? 0 : Math.floor(d / 7) + 1;
}
export const effWeek = (st, date) => Math.max(1, weekNum(st, date));

export function phaseText(w) {
  if (w <= 2) return 'Adaptación: 2 series';
  if (w <= 4) return 'Series completas: 3 series';
  if (w <= 6) return 'Sube repeticiones: +2 a 4 reps o +10 s';
  return 'Sube carga: banda más dura o más peso en la mochila';
}

export function targets(st, exId, w) {
  const e = st.exercises[exId];
  if (!e) return null;
  const sets = w <= 2 ? Math.min(2, e.sets) : e.sets;
  let extra = 0;
  if (e.kind === 'time') extra = w >= 5 ? 10 : 0;
  else extra = w >= 6 ? 4 : w >= 5 ? 2 : 0;
  return { sets, target: e.reps + extra + (e.bonus || 0), loadHint: w >= 7 };
}

export function walkPlan(st, w) {
  const minutes = w <= 2 ? st.walk.w12 : w <= 4 ? st.walk.w34 : st.walk.w5;
  return { minutes, hills: w >= 5 };
}

export function stepsGoal(st, date) {
  const g = st.goals;
  if (g.stepsManual) return g.stepsManual;
  const w = effWeek(st, date);
  return Math.min(g.stepsMax, g.stepsBase + g.stepsInc * Math.floor((w - 1) / g.stepsEveryWeeks));
}

export const planFor = (st, date) => st.schedule[dow(date)] || { type: 'rest' };

// ---------- Sesiones ----------
export const sessionsOn = (st, date) => st.sessions.filter((s) => s.date === date);

export function routineFor(st, date) {
  const doneToday = sessionsOn(st, date).find((s) => s.type === 'strength');
  if (doneToday) return doneToday.routine;
  const ov = st.settings.routineOverride;
  if (ov && ov.date === date) return ov.routine;
  const prev = st.sessions.filter((s) => s.type === 'strength' && s.date < date)
    .sort((a, b) => (a.date + a.startedAt < b.date + b.startedAt ? -1 : 1)).pop();
  const t = today();
  if (date > t) {
    // Proyección: alterna a partir de la próxima sesión pendiente.
    const flip = (x) => (x === 'A' ? 'B' : 'A');
    const todayDone = sessionsOn(st, t).some((s) => s.type === 'strength');
    let r = todayDone ? flip(routineFor(st, t)) : routineFor(st, t);
    const first = !todayDone && planFor(st, t).type === 'strength' ? t : addDays(t, 1);
    for (let d = first; d < date; d = addDays(d, 1)) if (planFor(st, d).type === 'strength') r = flip(r);
    return r;
  }
  if (!prev) return 'A';
  return prev.routine === 'A' ? 'B' : 'A';
}

// ---------- Calorías ----------
export function weightOn(st, date = today()) {
  const w = st.weights.filter((x) => x.date <= date).sort((a, b) => (a.date < b.date ? -1 : 1)).pop();
  return w ? w.kg : st.profile.startWeight;
}
export const kcalMET = (met, kg, sec) => (met * kg * sec) / 3600;

export function bmr(st, kg) {
  const p = st.profile;
  return 10 * kg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'F' ? -161 : 5);
}
export function recommendedKcal(st) {
  const kg = weightOn(st);
  const b = bmr(st, kg);
  const tdee = b * st.profile.activity;
  const r50 = (x) => Math.round(x / 50) * 50;
  const floor = Math.max(1800, b);
  return {
    bmr: Math.round(b), tdee: Math.round(tdee),
    min: r50(Math.max(floor, tdee - (st.profile.rateMax * 7700) / 7)),
    max: r50(Math.max(floor, tdee - (st.profile.rateMin * 7700) / 7)),
  };
}

export function dayFood(st, date) {
  const d = st.days[date];
  let kcal = 0, prot = 0, items = 0;
  if (d && d.meals) for (const m of Object.values(d.meals)) for (const it of m) { kcal += +it.kcal || 0; prot += +it.prot || 0; items++; }
  return { kcal, prot, items };
}

export function weeklyBalance(st) {
  const weeks = {};
  for (const date of Object.keys(st.days)) {
    const f = dayFood(st, date);
    if (!f.items) continue;
    const wk = mondayOf(date);
    const tdee = bmr(st, weightOn(st, date)) * st.profile.activity;
    weeks[wk] = weeks[wk] || { week: wk, intake: 0, burn: 0, days: 0 };
    weeks[wk].intake += f.kcal; weeks[wk].burn += tdee; weeks[wk].days++;
  }
  return Object.values(weeks).sort((a, b) => (a.week < b.week ? -1 : 1))
    .map((w) => ({ ...w, balance: Math.round(w.intake - w.burn), kg: (w.intake - w.burn) / 7700 }));
}

// ---------- Tendencia de peso (promedio móvil exponencial por día) ----------
export function weightTrend(list) {
  const s = [...list].sort((a, b) => (a.date < b.date ? -1 : 1));
  let t = null, prev = null;
  return s.map((p) => {
    if (t === null) t = p.kg;
    else { const days = Math.max(1, diffDays(prev, p.date)); const a = 1 - Math.pow(0.9, days); t += a * (p.kg - t); }
    prev = p.date;
    return { date: p.date, kg: p.kg, trend: Math.round(t * 10) / 10 };
  });
}

// ---------- Récords, historial, sugerencias, muñeca ----------
function logsOf(st, exId, { alt = null } = {}) {
  const out = [];
  const ss = [...st.sessions].sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1));
  for (const s of ss) for (const e of s.exercises || []) {
    if (e.exId !== exId) continue;
    if (alt !== null && !!e.usedAlt !== alt) continue;
    out.push({ ...e, date: s.date, sessionId: s.id });
  }
  return out;
}

export const lastLog = (st, exId, alt) => logsOf(st, exId, { alt }).pop() || null;

export function records(st, exId) {
  let bestSet = null, bestTotal = null;
  for (const l of logsOf(st, exId, { alt: false })) {
    const done = (l.sets || []).filter((x) => x.done);
    const total = done.reduce((a, x) => a + (+x.actual || 0), 0);
    for (const x of done) if (!bestSet || x.actual > bestSet.value) bestSet = { value: +x.actual, date: l.date };
    if (done.length && (!bestTotal || total > bestTotal.value)) bestTotal = { value: total, date: l.date };
  }
  return { bestSet, bestTotal };
}

export function suggestion(st, exId) {
  const logs = logsOf(st, exId, { alt: false }).slice(-2);
  if (logs.length < 2) return null;
  const ok = logs.every((l) => !l.wristPain && l.effort !== 'dificil' && (l.sets || []).length &&
    l.sets.every((x) => x.done && +x.actual >= +x.target));
  if (!ok) return null;
  const e = st.exercises[exId];
  if (e.kind === 'time') return { text: '+5 s', apply: 5 };
  if (e.load === 'band') return { text: '+2 reps o banda más dura', apply: 2 };
  if (e.load === 'backpack') return { text: '+2 reps o +1 kg en la mochila', apply: 2 };
  return { text: '+2 reps', apply: 2 };
}

export function wristFlag(st, exId) {
  const logs = logsOf(st, exId, { alt: false }).slice(-2);
  return logs.length === 2 && logs.every((l) => l.wristPain);
}

export function wristReport(st) {
  const out = [];
  for (const [id, e] of Object.entries(st.exercises)) {
    const logs = logsOf(st, id);
    const pain = logs.filter((l) => l.wristPain);
    if (pain.length) out.push({ id, name: e.name, count: pain.length, total: logs.length, last: pain[pain.length - 1].date, flag: wristFlag(st, id) });
  }
  return out.sort((a, b) => b.count - a.count);
}

// ---------- Calendario y racha ----------
// Estado por día: done | missed | grace | rest | pending (hoy sin hacer) | future | pre
export function calendar(st, upTo = today()) {
  const start = st.profile.startDate;
  const status = {};
  let current = 0, best = 0;
  const graceUsed = {};
  const doneDates = new Set(st.sessions.map((s) => s.date));
  const t = today();
  if (start <= upTo) {
    for (let d = start; d <= t; d = addDays(d, 1)) {
      const plan = planFor(st, d);
      if (doneDates.has(d)) { status[d] = 'done'; current++; best = Math.max(best, current); continue; }
      if (plan.type === 'rest') { status[d] = 'rest'; continue; }
      if (d === t) { status[d] = 'pending'; continue; }
      const wk = mondayOf(d);
      if ((graceUsed[wk] || 0) < st.goals.gracePerWeek) { graceUsed[wk] = (graceUsed[wk] || 0) + 1; status[d] = 'grace'; continue; }
      status[d] = 'missed'; current = 0;
    }
  }
  for (const d of doneDates) if (!status[d]) status[d] = 'done';
  return { status, current, best };
}

export function statusOf(st, cal, d) {
  if (cal.status[d]) return cal.status[d];
  if (d < st.profile.startDate) return 'pre';
  return planFor(st, d).type === 'rest' ? 'rest' : 'future';
}
