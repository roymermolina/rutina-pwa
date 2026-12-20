// Pantallas principales y navegación.
import * as store from './store.js';
import * as P from './plan.js';
import * as Session from './session.js';
import { h, toast, sheet, confirmSheet, field, numInput, stepper, progressBar, lineChart, balanceChart } from './ui.js';

const st = () => store.get();
const MEALS = [['desayuno', 'Desayuno'], ['comida', 'Comida'], ['cena', 'Cena'], ['colaciones', 'Colaciones']];
const ui = { tab: 'hoy', foodDate: null, calView: 'mes', calMonth: null };

function dayData(date, create = true) {
  const s = st();
  if (!s.days[date] && create) s.days[date] = { meals: { desayuno: [], comida: [], cena: [], colaciones: [] }, water: 0, steps: null };
  const d = s.days[date];
  if (d && !d.meals) d.meals = { desayuno: [], comida: [], cena: [], colaciones: [] };
  if (d) for (const [k] of MEALS) d.meals[k] = d.meals[k] || [];
  return d;
}

// ---------- Tema ----------
function applyTheme() {
  const t = st().settings.theme;
  document.documentElement.dataset.theme = t;
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]').setAttribute('content', dark ? '#121417' : '#f5f6f8');
}

// ---------- Navegación ----------
const TABS = [['hoy', 'Hoy', '🏠'], ['calendario', 'Calendario', '📅'], ['comida', 'Comida', '🍽'], ['progreso', 'Progreso', '📈'], ['ajustes', 'Ajustes', '⚙️']];

function render() {
  applyTheme();
  const main = document.getElementById('main');
  const scroll = main.scrollTop;
  const screens = { hoy: renderHoy, calendario: renderCalendario, comida: renderComida, progreso: renderProgreso, ajustes: renderAjustes };
  main.replaceChildren(screens[ui.tab]());
  main.scrollTop = scroll;
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === ui.tab));
}

function go(tab) { ui.tab = tab; location.hash = tab; document.getElementById('main').scrollTop = 0; render(); }

function buildShell() {
  document.getElementById('tabbar').replaceChildren(...TABS.map(([id, label, icon]) =>
    h('button', { 'data-tab': id, onclick: () => go(id) }, h('span', { class: 'ti', 'aria-hidden': 'true' }, icon), h('span', {}, label))));
}

const card = (...kids) => h('section', { class: 'card' }, ...kids);
const title = (t, sub) => h('header', { class: 'page-head' }, h('h1', {}, t), sub ? h('p', { class: 'muted' }, sub) : null);

// ======================= HOY =======================
function renderHoy() {
  const s = st();
  const t = P.today();
  const wn = P.weekNum(s, t);
  const w = Math.max(1, wn);
  const plan = P.planFor(s, t);
  const sub = wn === 0 ? `Tu plan empieza el ${P.fmtDate(s.profile.startDate)}` : `Semana ${wn} · ${P.phaseText(w)}`;
  return h('div', { class: 'page' },
    title(`Hoy, ${P.fmtDate(t)}`, sub),
    banners(),
    workoutCard(t, plan, w),
    nutritionCard(t),
    habitsCard(t),
    streakMini());
}

function banners() {
  const s = st();
  const t = P.today();
  const out = [];
  if (s.activeSession) {
    out.push(h('div', { class: 'banner primary' }, h('span', {}, '⏱ Tienes una sesión en curso'), h('button', { class: 'btn small', onclick: () => Session.open() }, 'Volver')));
  }
  const lastB = s.settings.lastBackup;
  const hasData = s.sessions.length > 0 || Object.keys(s.days).length > 0;
  if (hasData && (!lastB || P.diffDays(lastB.slice(0, 10), t) >= 7)) {
    out.push(h('div', { class: 'banner warn' }, h('span', {}, `💾 ${lastB ? `Último respaldo hace ${P.diffDays(lastB.slice(0, 10), t)} días` : 'Aún no has hecho un respaldo'}`), h('button', { class: 'btn small', onclick: exportBackup }, 'Respaldar')));
  }
  if (t >= s.profile.startDate) {
    const lw = [...s.weights].sort((a, b) => (a.date < b.date ? -1 : 1)).pop();
    if (!lw || P.diffDays(lw.date, t) >= 7) out.push(h('div', { class: 'banner' }, h('span', {}, '⚖️ Toca registrar tu peso semanal'), h('button', { class: 'btn small', onclick: () => addMeasure('peso') }, 'Anotar')));
    const lc = [...s.waists].sort((a, b) => (a.date < b.date ? -1 : 1)).pop();
    if (!lc || P.diffDays(lc.date, t) >= 14) out.push(h('div', { class: 'banner' }, h('span', {}, '📏 Toca medir tu cintura (cada 2 semanas)'), h('button', { class: 'btn small', onclick: () => addMeasure('cintura') }, 'Anotar')));
  }
  return out.length ? h('div', { class: 'stack' }, out) : null;
}

function workoutCard(t, plan, w) {
  const s = st();
  const done = P.sessionsOn(s, t);
  const busy = !!s.activeSession;
  if (plan.type === 'strength') {
    const r = P.routineFor(s, t);
    const ids = s.routines[r].filter((id) => s.exercises[id]);
    const doneStrength = done.find((x) => x.type === 'strength');
    return card(
      h('div', { class: 'row between' }, h('h2', {}, `💪 Fuerza ${r}`), h('span', { class: 'chip' }, P.fmt12(plan.time))),
      h('p', { class: 'muted' }, `Calentamiento + ${ids.length} ejercicios · 35 a 45 min`),
      doneStrength ? doneSummary(doneStrength) : null,
      h('ul', { class: 'ex-list' }, ids.map((id) => {
        const e = s.exercises[id];
        const tg = P.targets(s, id, w);
        const sug = P.suggestion(s, id);
        const flag = P.wristFlag(s, id);
        return h('li', {},
          h('div', { class: 'grow' }, h('strong', {}, flag ? e.alt : e.name),
            flag ? h('div', { class: 'tag warn' }, 'Alternativa por dolor de muñeca') : null,
            sug ? h('div', { class: 'tag ok' }, `📈 Listo para subir: ${sug.text}`, ' ', h('button', { class: 'link', onclick: () => applySug(id, sug) }, 'Aplicar')) : null),
          h('span', { class: 'muted nowrap' }, `${tg.sets}×${tg.target}${e.kind === 'time' ? ' s' : ''}${e.perSide ? '/lado' : ''}`));
      })),
      !doneStrength && !busy ? h('div', { class: 'row gap' },
        h('button', { class: 'btn primary big grow', onclick: () => Session.startStrength(r) }, '▶ Empezar'),
        h('button', { class: 'btn ghost', onclick: () => { s.settings.routineOverride = { date: t, routine: r === 'A' ? 'B' : 'A' }; store.save(); render(); } }, `Cambiar a ${r === 'A' ? 'B' : 'A'}`)) : null,
      doneStrength && !busy ? h('button', { class: 'btn ghost', onclick: () => Session.startStrength(r) }, 'Hacer otra sesión') : null);
  }
  if (plan.type === 'walk') {
    const wp = P.walkPlan(s, w);
    const dw = done.find((x) => x.type === 'walk');
    return card(
      h('div', { class: 'row between' }, h('h2', {}, '🚶 Caminata rápida'), h('span', { class: 'chip' }, P.fmt12(plan.time))),
      h('p', {}, `${wp.minutes} min${wp.hills ? ' con subidas' : ''}`),
      plan.note ? h('p', { class: 'muted' }, `📌 ${plan.note}`) : null,
      dw ? doneSummary(dw) : null,
      !dw && !busy ? h('div', { class: 'stack' },
        h('button', { class: 'btn primary big', onclick: () => Session.startWalk() }, '▶ Empezar'),
        h('button', { class: 'btn ghost', onclick: () => Session.logWalkManual(render) }, 'Registrar sin cronómetro')) : null);
  }
  return card(h('h2', {}, '😴 Descanso'),
    h('p', { class: 'muted' }, 'Recupera. Si quieres moverte, una caminata ligera suma pasos.'),
    done.length ? done.map(doneSummary) : null,
    !busy ? h('button', { class: 'btn ghost', onclick: () => Session.logWalkManual(render) }, 'Registrar caminata ligera') : null);
}

function doneSummary(x) {
  return h('div', { class: 'note ok' }, `✓ Hecho: ${x.type === 'walk' ? `caminata ${x.walk?.minutes || Math.round(x.durationSec / 60)} min` : `Fuerza ${x.routine}, ${P.fmtDur(x.durationSec)}`} · ${x.kcal} kcal · ${P.fmtTime(x.startedAt)}–${P.fmtTime(x.endedAt)}`);
}

function applySug(id, sug) {
  store.update((s) => { s.exercises[id].bonus = (s.exercises[id].bonus || 0) + sug.apply; });
  toast(`Meta actualizada: +${sug.apply}${st().exercises[id].kind === 'time' ? ' s' : ' reps'}`, 'ok');
  render();
}

function nutritionCard(t) {
  const s = st();
  const f = P.dayFood(s, t);
  const g = s.goals;
  const burned = P.sessionsOn(s, t).reduce((a, x) => a + (x.kcal || 0), 0);
  return card(
    h('div', { class: 'row between' }, h('h2', {}, '🍽 Comida de hoy'), h('button', { class: 'btn small ghost', onclick: () => { ui.foodDate = t; go('comida'); } }, 'Registrar')),
    progressBar(f.kcal, g.kcalMin, g.kcalMax, { unit: ' kcal', label: 'Calorías' }),
    progressBar(f.prot, g.protMin, g.protMax, { unit: ' g', label: 'Proteína' }),
    burned ? h('small', { class: 'muted' }, `🔥 Quemadas en ejercicio hoy: ${burned} kcal (estimado)`) : null);
}

function habitsCard(t) {
  return card(waterBlock(t), h('hr'), stepsBlock(t));
}

function waterBlock(date) {
  const s = st();
  const d = dayData(date, false);
  const n = d ? d.water || 0 : 0;
  const g = s.goals;
  const minG = Math.ceil(g.waterMinMl / g.glassMl), maxG = Math.ceil(g.waterMaxMl / g.glassMl);
  const ml = n * g.glassMl;
  return h('div', {},
    h('div', { class: 'row between' }, h('h2', {}, '💧 Agua'), h('span', {}, `${(ml / 1000).toFixed(2)} L / ${(g.waterMinMl / 1000).toFixed(1)}–${(g.waterMaxMl / 1000).toFixed(1)} L`)),
    h('div', { class: 'glasses', 'aria-label': `${n} vasos` }, Array.from({ length: Math.max(maxG, n) }, (_, i) =>
      h('span', { class: `glass ${i < n ? 'full' : ''} ${i >= minG ? 'extra' : ''}` }))),
    h('div', { class: 'row gap' },
      h('button', { class: 'btn ghost', 'aria-label': 'Quitar vaso', onclick: () => { const dd = dayData(date); dd.water = Math.max(0, (dd.water || 0) - 1); store.save(); render(); } }, '−'),
      h('button', { class: 'btn primary grow', onclick: () => { const dd = dayData(date); dd.water = (dd.water || 0) + 1; store.save(); if (dd.water === minG) toast('¡Meta de agua cumplida! 💧', 'ok'); render(); } }, `+ 1 vaso (${g.glassMl} ml)`)),
    h('small', { class: 'muted' }, `${n} de ${minG}–${maxG} vasos`));
}

function stepsBlock(date) {
  const s = st();
  const d = dayData(date, false);
  const goal = P.stepsGoal(s, date);
  const v = d && d.steps != null ? d.steps : null;
  const pct = Math.min(100, ((v || 0) / goal) * 100);
  return h('div', {},
    h('div', { class: 'row between' }, h('h2', {}, '👟 Pasos'), h('span', {}, `Meta ${P.fmtNum(goal)}`)),
    h('div', { class: 'pbar' }, h('div', { class: `pbar-fill ${pct >= 100 ? 'ok' : 'low'}`, style: `width:${pct}%` })),
    h('div', { class: 'row gap' },
      h('input', { type: 'number', inputmode: 'numeric', placeholder: 'Pasos del día (ve la app Salud)', value: v ?? '', class: 'grow',
        onchange: (e) => { const dd = dayData(date); dd.steps = e.target.value === '' ? null : Math.max(0, Math.round(+e.target.value)); store.save(); if (dd.steps >= goal) toast('¡Meta de pasos cumplida! 👟', 'ok'); render(); } })),
    h('small', { class: 'muted' }, v != null ? `${Math.round(pct)}% de la meta` : 'Anótalos en la noche'));
}

function streakMini() {
  const cal = P.calendar(st());
  return card(h('div', { class: 'row between' },
    h('div', {}, h('h2', {}, `🔥 Racha: ${cal.current} ${cal.current === 1 ? 'día' : 'días'}`), h('small', { class: 'muted' }, `Mejor racha: ${cal.best}`)),
    h('button', { class: 'btn small ghost', onclick: () => go('calendario') }, 'Ver calendario')));
}

// ======================= CALENDARIO =======================
const ST_LABEL = { done: 'Cumplido', missed: 'Fallado', grace: 'Día de gracia', rest: 'Descanso', pending: 'Pendiente hoy', future: 'Programado', pre: 'Antes del plan' };

function renderCalendario() {
  const s = st();
  const cal = P.calendar(s);
  const t = P.today();
  if (!ui.calMonth) ui.calMonth = (t < s.profile.startDate ? s.profile.startDate : t).slice(0, 7);
  return h('div', { class: 'page' },
    title('Calendario'),
    h('div', { class: 'stats' },
      h('div', { class: 'stat' }, h('small', {}, 'Racha actual'), h('strong', {}, `🔥 ${cal.current}`)),
      h('div', { class: 'stat' }, h('small', {}, 'Mejor racha'), h('strong', {}, cal.best)),
      h('div', { class: 'stat' }, h('small', {}, 'Sesiones'), h('strong', {}, s.sessions.length))),
    h('p', { class: 'muted small' }, `Solo cuentan los días programados; el domingo no rompe la racha. Tienes ${s.goals.gracePerWeek} día de gracia por semana.`),
    h('div', { class: 'seg' },
      h('button', { class: ui.calView === 'semana' ? 'on' : '', onclick: () => { ui.calView = 'semana'; render(); } }, 'Semana'),
      h('button', { class: ui.calView === 'mes' ? 'on' : '', onclick: () => { ui.calView = 'mes'; render(); } }, 'Mes')),
    ui.calView === 'mes' ? monthView(cal) : weekView(cal),
    h('div', { class: 'legend cal-legend' }, ['done', 'grace', 'missed', 'pending', 'future', 'rest'].map((k) => h('span', {}, h('i', { class: `dotk ${k}` }), ST_LABEL[k]))));
}

function monthView(cal) {
  const s = st();
  const [y, m] = ui.calMonth.split('-').map(Number);
  const first = `${y}-${P.pad(m)}-01`;
  const start = P.mondayOf(first);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = P.addDays(start, i);
    if (i >= 35 && d.slice(0, 7) !== ui.calMonth) break;
    const k = P.statusOf(s, cal, d);
    const plan = P.planFor(s, d);
    const ic = plan.type === 'strength' ? P.routineFor(s, d) : plan.type === 'walk' ? '🚶' : '';
    cells.push(h('button', { class: `cal-cell ${k} ${d.slice(0, 7) !== ui.calMonth ? 'other' : ''} ${d === P.today() ? 'today' : ''}`, 'aria-label': `${P.fmtDate(d)}: ${ST_LABEL[k]}`, onclick: () => dayDetail(d, k) },
      h('span', { class: 'cal-n' }, Number(d.slice(8))), h('span', { class: 'cal-i' }, k === 'done' ? '✓' : k === 'grace' ? '☆' : ic)));
  }
  const shift = (n) => { const d = new Date(y, m - 1 + n, 1); ui.calMonth = `${d.getFullYear()}-${P.pad(d.getMonth() + 1)}`; render(); };
  return card(
    h('div', { class: 'row between' }, h('button', { class: 'icon-btn', 'aria-label': 'Mes anterior', onclick: () => shift(-1) }, '‹'), h('h2', { class: 'cap' }, `${P.monthName(m - 1)} ${y}`), h('button', { class: 'icon-btn', 'aria-label': 'Mes siguiente', onclick: () => shift(1) }, '›')),
    h('div', { class: 'cal-grid' }, ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x) => h('span', { class: 'cal-h' }, x)), cells));
}

function weekView(cal) {
  const s = st();
  const mon = P.mondayOf(P.today());
  const rows = [];
  for (let i = 0; i < 7; i++) {
    const d = P.addDays(mon, i);
    const k = P.statusOf(s, cal, d);
    const plan = P.planFor(s, d);
    const what = plan.type === 'strength' ? `Fuerza ${P.routineFor(s, d)} · ${P.fmt12(plan.time)}` : plan.type === 'walk' ? `Caminata ${P.walkPlan(s, P.effWeek(s, d)).minutes} min · ${P.fmt12(plan.time)}` : 'Descanso';
    const f = P.dayFood(s, d);
    rows.push(h('li', { class: `wk-row ${k}`, onclick: () => dayDetail(d, k) },
      h('i', { class: `dotk ${k}` }),
      h('div', { class: 'grow' }, h('strong', { class: 'cap' }, P.fmtDate(d)), h('div', { class: 'muted small' }, what, plan.note ? ` · ${plan.note}` : '')),
      h('div', { class: 'right small' }, h('div', {}, ST_LABEL[k]), f.items ? h('div', { class: 'muted' }, `${P.fmtNum(f.kcal)} kcal`) : null)));
  }
  return card(h('h2', {}, `Semana del ${P.fmtShort(mon)}`), h('ul', { class: 'wk' }, rows));
}

function dayDetail(d, k) {
  const s = st();
  const ss = P.sessionsOn(s, d);
  const f = P.dayFood(s, d);
  const dd = s.days[d];
  sheet(P.fmtDate(d), (close) => h('div', { class: 'stack' },
    h('p', {}, h('strong', {}, ST_LABEL[k] || '')),
    ss.length ? ss.map((x) => h('div', { class: 'card inner' },
      h('strong', {}, x.type === 'walk' ? `🚶 Caminata ${x.walk?.minutes || Math.round(x.durationSec / 60)} min${x.walk?.hills ? ' con subidas' : ''}` : `💪 Fuerza ${x.routine}`),
      h('div', { class: 'muted small' }, `${P.fmtTime(x.startedAt)}–${P.fmtTime(x.endedAt)} · ${P.fmtDur(x.durationSec)} · ${x.kcal} kcal`),
      x.exercises.length ? h('ul', { class: 'small' }, x.exercises.map((l) => {
        const e = s.exercises[l.exId];
        return h('li', {}, `${l.usedAlt ? e?.alt : e?.name || l.exId}: ${l.sets.filter((q) => q.done).map((q) => q.actual).join(' · ') || '—'}${l.wristPain ? ' · 🖐 dolor' : ''}${l.note ? ` · “${l.note}”` : ''}`);
      })) : null,
      h('button', { class: 'link danger', onclick: () => confirmSheet('Borrar sesión', '¿Seguro que quieres borrar esta sesión?', 'Borrar', () => { store.update((q) => { q.sessions = q.sessions.filter((z) => z.id !== x.id); }); close(); render(); }, true) }, 'Borrar sesión'))) : h('p', { class: 'muted' }, 'Sin sesiones registradas.'),
    f.items ? h('p', {}, `🍽 ${P.fmtNum(f.kcal)} kcal · ${P.fmtNum(f.prot)} g proteína`) : null,
    dd && dd.water ? h('p', {}, `💧 ${dd.water} vasos`) : null,
    dd && dd.steps != null ? h('p', {}, `👟 ${P.fmtNum(dd.steps)} pasos`) : null,
    h('button', { class: 'btn ghost', onclick: () => { close(); ui.foodDate = d; go('comida'); } }, 'Ver / editar comida de este día')));
}

// ======================= COMIDA =======================
function renderComida() {
  const s = st();
  const date = ui.foodDate || P.today();
  const d = dayData(date, false);
  const f = P.dayFood(s, date);
  const g = s.goals;
  const shift = (n) => { ui.foodDate = P.addDays(date, n); render(); };
  return h('div', { class: 'page' },
    title('Comida'),
    h('div', { class: 'row between datebar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Día anterior', onclick: () => shift(-1) }, '‹'),
      h('button', { class: 'link cap', onclick: () => { ui.foodDate = P.today(); render(); } }, date === P.today() ? `Hoy, ${P.fmtDate(date)}` : P.fmtDate(date)),
      h('button', { class: 'icon-btn', 'aria-label': 'Día siguiente', onclick: () => shift(1) }, '›')),
    card(progressBar(f.kcal, g.kcalMin, g.kcalMax, { unit: ' kcal', label: 'Calorías' }), progressBar(f.prot, g.protMin, g.protMax, { unit: ' g', label: 'Proteína' })),
    MEALS.map(([k, label]) => mealCard(date, k, label, d)),
    h('button', { class: 'btn ghost', onclick: () => copyDay(date) }, '⧉ Copiar todo el día de ayer'),
    card(waterBlock(date), h('hr'), stepsBlock(date)),
    card(h('div', { class: 'row between' }, h('h2', {}, '⭐ Frecuentes y combos'), h('button', { class: 'btn small ghost', onclick: manageFoods }, 'Administrar')),
      h('p', { class: 'muted small' }, `${s.foods.length} alimentos frecuentes · ${s.combos.length} combos`)));
}

function mealCard(date, k, label, d) {
  const items = d ? d.meals[k] : [];
  const tk = items.reduce((a, i) => a + (+i.kcal || 0), 0), tp = items.reduce((a, i) => a + (+i.prot || 0), 0);
  return card(
    h('div', { class: 'row between' }, h('h2', {}, label), h('span', { class: 'muted' }, `${P.fmtNum(tk)} kcal · ${P.fmtNum(tp)} g`)),
    items.length ? h('ul', { class: 'food-list' }, items.map((it, i) => h('li', {},
      h('div', { class: 'grow' }, h('div', {}, it.name), h('small', { class: 'muted' }, `${P.fmtNum(it.kcal)} kcal · ${P.fmtNum(it.prot, it.prot % 1 ? 1 : 0)} g proteína`)),
      h('button', { class: 'icon-btn', 'aria-label': `Quitar ${it.name}`, onclick: () => { dayData(date).meals[k].splice(i, 1); store.save(); render(); } }, '✕')))) : null,
    h('div', { class: 'row gap wrap' },
      h('button', { class: 'btn primary grow', onclick: () => addFoodSheet(date, k, label) }, '+ Agregar'),
      h('button', { class: 'btn ghost', onclick: () => copyMeal(date, k, label) }, 'Copiar de ayer'),
      items.length > 1 ? h('button', { class: 'btn ghost', onclick: () => saveCombo(items, label) }, 'Guardar combo') : null));
}

function addItems(date, k, items) {
  const d = dayData(date);
  for (const it of items) d.meals[k].push({ name: it.name, kcal: +it.kcal || 0, prot: +it.prot || 0 });
  store.save();
}

function addFoodSheet(date, k, label) {
  const s = st();
  let tab = s.foods.length ? 'frecuentes' : 'manual';
  sheet(`Agregar a ${label}`, (close) => {
    const body = h('div', {});
    const draw = () => {
      const tabs = h('div', { class: 'seg' }, [['frecuentes', 'Frecuentes'], ['combos', 'Combos'], ['manual', 'Nuevo']].map(([id, l]) =>
        h('button', { class: tab === id ? 'on' : '', onclick: () => { tab = id; draw(); } }, l)));
      let content;
      if (tab === 'frecuentes') {
        content = s.foods.length ? h('ul', { class: 'pick-list' }, [...s.foods].sort((a, b) => (b.uses || 0) - (a.uses || 0)).map((f) => h('li', {},
          h('button', { class: 'pick', onclick: () => { f.uses = (f.uses || 0) + 1; addItems(date, k, [f]); toast(`${f.name} agregado`, 'ok'); close(); render(); } },
            h('span', { class: 'grow' }, f.name), h('small', { class: 'muted' }, `${f.kcal} kcal · ${f.prot} g`))))) : h('p', { class: 'muted' }, 'Aún no tienes frecuentes. Crea uno en "Nuevo".');
      } else if (tab === 'combos') {
        content = s.combos.length ? h('ul', { class: 'pick-list' }, s.combos.map((c) => h('li', {},
          h('button', { class: 'pick', onclick: () => { addItems(date, k, c.items); toast(`${c.name} agregado`, 'ok'); close(); render(); } },
            h('span', { class: 'grow' }, c.name, h('br'), h('small', { class: 'muted' }, c.items.map((i) => i.name).join(', '))),
            h('small', { class: 'muted' }, `${c.items.reduce((a, i) => a + +i.kcal, 0)} kcal · ${c.items.reduce((a, i) => a + +i.prot, 0)} g`))))) : h('p', { class: 'muted' }, 'Arma una comida con varios alimentos y toca "Guardar combo".');
      } else {
        const name = h('input', { type: 'text', placeholder: 'Ej. Licuado de proteína' });
        const kcal = h('input', { type: 'number', inputmode: 'numeric', placeholder: '0' });
        const prot = h('input', { type: 'number', inputmode: 'decimal', step: '0.1', placeholder: '0' });
        const fav = h('input', { type: 'checkbox', checked: true });
        content = h('div', { class: 'stack' },
          field('Nombre', name), h('div', { class: 'row gap' }, field('Calorías', kcal), field('Proteína (g)', prot)),
          h('label', { class: 'pain' }, fav, ' Guardar en frecuentes'),
          h('button', { class: 'btn primary big', onclick: () => {
            if (!name.value.trim() || kcal.value === '') { toast('Escribe nombre y calorías', 'warn'); return; }
            const it = { name: name.value.trim(), kcal: +kcal.value, prot: +prot.value || 0 };
            addItems(date, k, [it]);
            if (fav.checked) s.foods.push({ id: store.uid(), ...it, uses: 1 });
            store.save(); close(); render();
          } }, 'Agregar'));
      }
      body.replaceChildren(tabs, content);
    };
    draw();
    return body;
  });
}

function copyMeal(date, k, label) {
  const y = dayData(P.addDays(date, -1), false);
  const items = y ? y.meals[k] : [];
  if (!items || !items.length) { toast(`Ayer no registraste ${label.toLowerCase()}`, 'warn'); return; }
  addItems(date, k, items); toast(`${label} de ayer copiado`, 'ok'); render();
}

function copyDay(date) {
  const y = dayData(P.addDays(date, -1), false);
  if (!y || !Object.values(y.meals).some((m) => m.length)) { toast('Ayer no hay comida registrada', 'warn'); return; }
  confirmSheet('Copiar día de ayer', 'Se agregarán todas las comidas de ayer a este día.', 'Copiar', () => {
    for (const [k] of MEALS) addItems(date, k, y.meals[k] || []);
    toast('Día copiado', 'ok'); render();
  });
}

function saveCombo(items, label) {
  const name = h('input', { type: 'text', value: `${label} de siempre` });
  sheet('Guardar combo', (close) => h('div', { class: 'stack' },
    field('Nombre del combo', name),
    h('p', { class: 'muted small' }, items.map((i) => i.name).join(', ')),
    h('button', { class: 'btn primary big', onclick: () => { store.update((s) => s.combos.push({ id: store.uid(), name: name.value.trim() || label, items: items.map((i) => ({ ...i })) })); toast('Combo guardado', 'ok'); close(); render(); } }, 'Guardar')));
}

function manageFoods() {
  const s = st();
  sheet('Frecuentes y combos', (close) => {
    const body = h('div', { class: 'stack' });
    const draw = () => body.replaceChildren(
      h('h3', {}, 'Alimentos frecuentes'),
      h('ul', { class: 'food-list' }, s.foods.map((f, i) => h('li', {},
        h('input', { type: 'text', value: f.name, class: 'grow', onchange: (e) => { f.name = e.target.value; store.save(); } }),
        h('input', { type: 'number', class: 'w-num', value: f.kcal, 'aria-label': 'kcal', onchange: (e) => { f.kcal = +e.target.value; store.save(); } }),
        h('input', { type: 'number', class: 'w-num', value: f.prot, 'aria-label': 'proteína', onchange: (e) => { f.prot = +e.target.value; store.save(); } }),
        h('button', { class: 'icon-btn', 'aria-label': 'Borrar', onclick: () => { s.foods.splice(i, 1); store.save(); draw(); } }, '✕')))),
      h('small', { class: 'muted' }, 'Columnas: nombre · kcal · proteína (g)'),
      h('h3', {}, 'Combos'),
      s.combos.length ? h('ul', { class: 'food-list' }, s.combos.map((c, i) => h('li', {},
        h('div', { class: 'grow' }, h('strong', {}, c.name), h('div', { class: 'muted small' }, c.items.map((x) => x.name).join(', '))),
        h('button', { class: 'icon-btn', 'aria-label': 'Borrar combo', onclick: () => { s.combos.splice(i, 1); store.save(); draw(); } }, '✕')))) : h('p', { class: 'muted' }, 'Sin combos.'));
    draw();
    return body;
  }, { onClose: render });
}

// ======================= PROGRESO =======================
function addMeasure(kind) {
  const isW = kind === 'peso';
  const s = st();
  const date = h('input', { type: 'date', value: P.today() });
  const last = isW ? P.weightOn(s) : ([...s.waists].sort((a, b) => (a.date < b.date ? -1 : 1)).pop()?.cm ?? '');
  const val = h('input', { type: 'number', inputmode: 'decimal', step: '0.1', value: last });
  sheet(isW ? 'Registrar peso' : 'Registrar cintura', (close) => h('div', { class: 'stack' },
    field('Fecha', date),
    field(isW ? 'Peso (kg)' : 'Cintura (cm)', val, isW ? 'En ayunas, después de ir al baño, misma báscula.' : 'A la altura del ombligo, sin apretar, exhalando.'),
    h('button', { class: 'btn primary big', onclick: () => {
      const v = +val.value;
      if (!v || !date.value) { toast('Escribe un valor', 'warn'); return; }
      store.update((q) => {
        const list = isW ? q.weights : q.waists;
        const i = list.findIndex((x) => x.date === date.value);
        const entry = isW ? { date: date.value, kg: v } : { date: date.value, cm: v };
        if (i >= 0) list[i] = entry; else list.push(entry);
      });
      close(); toast('Guardado ✓', 'ok'); render();
    } }, 'Guardar')));
}

function renderProgreso() {
  const s = st();
  const trend = P.weightTrend(s.weights);
  const goalKg = s.profile.startWeight - s.profile.goalLossKg;
  const cur = trend.length ? trend[trend.length - 1].trend : s.profile.startWeight;
  const lost = s.profile.startWeight - cur;
  const pct = Math.max(0, Math.min(100, (lost / s.profile.goalLossKg) * 100));
  const rec = P.recommendedKcal(s);
  const bal = P.weeklyBalance(s).slice(-8).map((w) => ({ ...w, label: P.fmtShort(w.week) }));
  const wrist = P.wristReport(s);
  const weeksElapsed = Math.max(1, P.diffDays(s.profile.startDate, P.today()) / 7);
  const rate = trend.length > 1 ? (trend[0].trend - cur) / Math.max(1, P.diffDays(trend[0].date, trend[trend.length - 1].date) / 7) : null;
  return h('div', { class: 'page' },
    title('Progreso'),
    card(
      h('div', { class: 'row gap' },
        h('button', { class: 'btn primary grow', onclick: () => addMeasure('peso') }, '+ Peso'),
        h('button', { class: 'btn ghost grow', onclick: () => addMeasure('cintura') }, '+ Cintura')),
      h('div', { class: 'stats' },
        h('div', { class: 'stat' }, h('small', {}, 'Tendencia'), h('strong', {}, `${cur.toFixed(1)} kg`)),
        h('div', { class: 'stat' }, h('small', {}, 'Bajado'), h('strong', {}, `${lost >= 0 ? '' : '+'}${Math.abs(lost).toFixed(1)} kg`)),
        h('div', { class: 'stat' }, h('small', {}, 'Ritmo'), h('strong', {}, rate !== null ? `${rate.toFixed(2)} kg/sem` : '—'))),
      h('div', { class: 'pbar' }, h('div', { class: 'pbar-fill ok', style: `width:${pct}%` })),
      h('small', { class: 'muted' }, `${pct.toFixed(0)}% de tu meta (${goalKg} kg). Ritmo sano: ${s.profile.rateMin}–${s.profile.rateMax} kg por semana.`)),
    card(h('h2', {}, 'Peso'),
      h('p', { class: 'muted small' }, 'La tendencia suaviza las subidas y bajadas por agua o sal. Fíjate en ella, no en el número del día.'),
      lineChart({ unit: ' kg', series: [
        { name: 'Peso', cls: 's2', line: false, dots: true, points: trend.map((p) => ({ x: p.date, y: p.kg })) },
        { name: 'Tendencia', cls: 's1', dots: false, points: trend.map((p) => ({ x: p.date, y: p.trend })) }] }),
      s.weights.length ? editList(s.weights, 'kg', (i) => { s.weights.splice(i, 1); }) : null),
    card(h('h2', {}, 'Cintura'),
      lineChart({ unit: ' cm', series: [{ name: 'Cintura', cls: 's1', dots: true, points: s.waists.map((p) => ({ x: p.date, y: p.cm })) }] }),
      s.waists.length ? editList(s.waists, 'cm', (i) => { s.waists.splice(i, 1); }) : null),
    card(h('h2', {}, 'Balance semanal de calorías'),
      h('p', { class: 'muted small' }, `Consumo registrado menos gasto estimado (metabolismo × ${s.profile.activity}) en los días con comida anotada. 7,700 kcal ≈ 1 kg.`),
      balanceChart(bal),
      bal.length ? h('p', { class: 'small' }, `Última semana: ${bal[bal.length - 1].kg <= 0 ? 'bajarías' : 'subirías'} ≈ ${Math.abs(bal[bal.length - 1].kg).toFixed(2)} kg (${bal[bal.length - 1].days} días registrados).`) : null),
    card(h('h2', {}, '🎯 Meta de calorías recomendada'),
      h('p', {}, `Metabolismo basal: ${P.fmtNum(rec.bmr)} kcal · Gasto diario estimado: ${P.fmtNum(rec.tdee)} kcal (con ${P.weightOn(s).toFixed(1)} kg).`),
      h('p', {}, 'Para bajar ', h('strong', {}, `${s.profile.rateMin}–${s.profile.rateMax} kg/sem`), ': ', h('strong', {}, `${P.fmtNum(rec.min)}–${P.fmtNum(rec.max)} kcal`), ` al día. Tu meta actual: ${P.fmtNum(s.goals.kcalMin)}–${P.fmtNum(s.goals.kcalMax)} kcal.`),
      (rec.min !== s.goals.kcalMin || rec.max !== s.goals.kcalMax) ? h('button', { class: 'btn ghost', onclick: () => confirmSheet('Actualizar meta', `¿Cambiar tu meta a ${rec.min}–${rec.max} kcal?`, 'Cambiar', () => { store.update((q) => { q.goals.kcalMin = rec.min; q.goals.kcalMax = rec.max; }); render(); }) }, 'Usar recomendación') : h('p', { class: 'muted small' }, 'Tu meta coincide con la recomendación ✓'),
      h('small', { class: 'muted' }, 'Fórmula Mifflin-St Jeor. Se recalcula con tu último peso. Es una estimación: ajústala si en 3–4 semanas el ritmo real es distinto.')),
    card(h('h2', {}, '🏆 Récords personales'), recordsList()),
    card(h('h2', {}, '🖐 Reporte de muñeca'),
      wrist.length ? h('ul', { class: 'rec-list' }, wrist.map((w) => h('li', {},
        h('div', { class: 'grow' }, h('strong', {}, w.name), h('div', { class: 'muted small' }, `Dolor en ${w.count} de ${w.total} sesiones · última vez ${P.fmtShort(w.last)}`)),
        w.flag ? h('span', { class: 'tag warn' }, 'Usando alternativa') : null))) : h('p', { class: 'muted' }, 'Sin molestias registradas. ¡Sigue cuidándola! 👍'),
      h('small', { class: 'muted' }, 'Si el dolor se repite en varios ejercicios o dura más de unos días, consulta a un médico o fisioterapeuta.')),
    h('p', { class: 'muted small center' }, `${Math.floor(weeksElapsed)} semanas desde el inicio del plan`));
}

function editList(list, unit, del) {
  const sorted = list.map((x, i) => ({ ...x, i })).sort((a, b) => (a.date < b.date ? 1 : -1));
  return h('details', { class: 'tbl' }, h('summary', {}, 'Editar registros'),
    h('ul', { class: 'food-list' }, sorted.map((x) => h('li', {},
      h('span', { class: 'grow' }, `${P.fmtShort(x.date)} · ${x.kg ?? x.cm} ${unit}`),
      h('button', { class: 'icon-btn', 'aria-label': 'Borrar registro', onclick: () => confirmSheet('Borrar registro', `¿Borrar ${x.kg ?? x.cm} ${unit} del ${P.fmtShort(x.date)}?`, 'Borrar', () => { del(x.i); store.save(); render(); }, true) }, '✕')))));
}

function recordsList() {
  const s = st();
  const rows = [];
  for (const [id, e] of Object.entries(s.exercises)) {
    const r = P.records(s, id);
    if (!r.bestSet) continue;
    const u = e.kind === 'time' ? 's' : 'reps';
    rows.push(h('li', {}, h('div', { class: 'grow' }, h('strong', {}, e.name), h('div', { class: 'muted small' }, `Mejor sesión: ${r.bestTotal.value} ${u} en total (${P.fmtShort(r.bestTotal.date)})`)),
      h('span', { class: 'rec' }, `${r.bestSet.value} ${u}`)));
  }
  const walks = s.sessions.filter((x) => x.type === 'walk');
  if (walks.length) {
    const lw = walks.reduce((a, b) => ((b.walk?.minutes || 0) > (a.walk?.minutes || 0) ? b : a));
    rows.push(h('li', {}, h('div', { class: 'grow' }, h('strong', {}, 'Caminata más larga'), h('div', { class: 'muted small' }, P.fmtShort(lw.date))), h('span', { class: 'rec' }, `${lw.walk?.minutes} min`)));
  }
  return rows.length ? h('ul', { class: 'rec-list' }, rows) : h('p', { class: 'muted' }, 'Completa tu primera sesión para ver récords.');
}

// ======================= AJUSTES =======================
function renderAjustes() {
  const s = st();
  const p = s.profile, g = s.goals;
  const set = (fn) => (v) => { store.update(() => fn(v)); };
  const num = (label, val, fn, opts = {}) => field(label, numInput(val, { ...opts, onchange: (v) => { if (v !== null) { store.update(() => fn(v)); } } }), opts.hint);
  return h('div', { class: 'page' },
    title('Ajustes'),
    group('👤 Perfil', true,
      field('Nombre (opcional)', h('input', { type: 'text', value: p.name, onchange: (e) => set((v) => { p.name = v; })(e.target.value) })),
      h('div', { class: 'grid2' },
        num('Edad', p.age, (v) => { p.age = v; }),
        field('Sexo', h('select', { onchange: (e) => store.update(() => { p.sex = e.target.value; }) }, h('option', { value: 'M', selected: p.sex === 'M' ? 'selected' : null }, 'Hombre'), h('option', { value: 'F', selected: p.sex === 'F' ? 'selected' : null }, 'Mujer'))),
        num('Estatura (cm)', p.heightCm, (v) => { p.heightCm = v; }),
        num('Peso inicial (kg)', p.startWeight, (v) => { p.startWeight = v; }, { step: 0.1 }),
        num('Meta a bajar (kg)', p.goalLossKg, (v) => { p.goalLossKg = v; }),
        field('Inicio del plan', h('input', { type: 'date', value: p.startDate, onchange: (e) => { if (e.target.value) store.update(() => { p.startDate = e.target.value; }); } })),
        num('Ritmo mín. (kg/sem)', p.rateMin, (v) => { p.rateMin = v; }, { step: 0.1 }),
        num('Ritmo máx. (kg/sem)', p.rateMax, (v) => { p.rateMax = v; }, { step: 0.1 })),
      field('Nivel de actividad', h('select', { onchange: (e) => store.update(() => { p.activity = +e.target.value; }) },
        [[1.2, 'Sedentario (1.2)'], [1.375, 'Ligero: 3–6 días de ejercicio suave (1.375)'], [1.55, 'Moderado (1.55)']].map(([v, l]) => h('option', { value: v, selected: p.activity === v ? 'selected' : null }, l)))),
      field('Notas de salud', h('textarea', { rows: 2, value: p.notes, onchange: (e) => store.update(() => { p.notes = e.target.value; }) }))),
    group('🎯 Metas', false,
      h('div', { class: 'grid2' },
        num('Kcal mínimas', g.kcalMin, (v) => { g.kcalMin = v; }, { step: 50 }),
        num('Kcal máximas', g.kcalMax, (v) => { g.kcalMax = v; }, { step: 50 }),
        num('Proteína mín. (g)', g.protMin, (v) => { g.protMin = v; }),
        num('Proteína máx. (g)', g.protMax, (v) => { g.protMax = v; }),
        num('Agua mín. (ml)', g.waterMinMl, (v) => { g.waterMinMl = v; }, { step: 250 }),
        num('Agua máx. (ml)', g.waterMaxMl, (v) => { g.waterMaxMl = v; }, { step: 250 }),
        num('Tamaño del vaso (ml)', g.glassMl, (v) => { g.glassMl = Math.max(50, v); }, { step: 50 }),
        num('Días de gracia por semana', g.gracePerWeek, (v) => { g.gracePerWeek = Math.max(0, Math.round(v)); })),
      h('h3', {}, 'Pasos'),
      h('div', { class: 'grid2' },
        num('Meta inicial', g.stepsBase, (v) => { g.stepsBase = v; }, { step: 500 }),
        num('Meta máxima', g.stepsMax, (v) => { g.stepsMax = v; }, { step: 500 }),
        num('Subir cada (semanas)', g.stepsEveryWeeks, (v) => { g.stepsEveryWeeks = Math.max(1, v); }),
        num('Cuánto sube', g.stepsInc, (v) => { g.stepsInc = v; }, { step: 100 })),
      field('Meta manual (deja vacío para automática)', numInput(g.stepsManual, { step: 500, placeholder: `Automática: ${P.stepsGoal({ ...s, goals: { ...g, stepsManual: null } }, P.today())}`, onchange: (v) => store.update(() => { g.stepsManual = v || null; }) })),
      h('h3', {}, 'Caminata (minutos)'),
      h('div', { class: 'grid3' },
        num('Sem. 1–2', s.walk.w12, (v) => { s.walk.w12 = v; }, { step: 5 }),
        num('Sem. 3–4', s.walk.w34, (v) => { s.walk.w34 = v; }, { step: 5 }),
        num('Sem. 5+', s.walk.w5, (v) => { s.walk.w5 = v; }, { step: 5 }))),
    group('🗓 Días y horarios', false, scheduleEditor()),
    group('🏋️ Ejercicios y rutinas', false, exercisesEditor()),
    group('🎒 Equipo', false, equipmentEditor()),
    group('🔥 Valores MET', false,
      h('p', { class: 'muted small' }, 'Calorías = MET × peso (kg) × horas. Valores del Compendio de Actividades Físicas.'),
      h('div', { class: 'grid3' },
        num('Caminata rápida', s.met.walk, (v) => { s.met.walk = v; }, { step: 0.1 }),
        num('Con subidas', s.met.walkHills, (v) => { s.met.walkHills = v; }, { step: 0.1 }),
        num('Fuerza', s.met.strength, (v) => { s.met.strength = v; }, { step: 0.1 }))),
    group('🎨 Apariencia y sonido', false,
      h('div', { class: 'seg' }, [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([v, l]) =>
        h('button', { class: s.settings.theme === v ? 'on' : '', onclick: () => { store.update(() => { s.settings.theme = v; }); render(); } }, l))),
      h('label', { class: 'pain' }, h('input', { type: 'checkbox', checked: s.settings.sound, onchange: (e) => store.update(() => { s.settings.sound = e.target.checked; }) }), ' Sonido al terminar descansos'),
      h('small', { class: 'muted' }, 'En iPhone el sonido no se oye con el modo silencio activado; la pantalla destella siempre. iPhone no permite vibrar desde apps web.')),
    group('💾 Respaldo', true,
      h('p', { class: 'muted small' }, s.settings.lastBackup ? `Último respaldo: ${new Date(s.settings.lastBackup).toLocaleString('es-MX')}` : 'Aún no has respaldado.'),
      h('button', { class: 'btn primary', onclick: exportBackup }, 'Exportar respaldo (JSON)'),
      h('label', { class: 'btn ghost file-btn' }, 'Importar respaldo', h('input', { type: 'file', accept: 'application/json,.json', onchange: importBackup })),
      h('button', { class: 'btn danger', onclick: () => confirmSheet('Borrar todo', 'Se borrarán TODOS tus datos de este dispositivo. Exporta un respaldo antes.', 'Borrar todo', () => { store.resetAll(); render(); toast('Datos borrados'); }, true) }, 'Borrar todos los datos')),
    h('p', { class: 'muted small center' }, 'Rutina en Casa · funciona sin internet · tus datos solo viven en este dispositivo'));
}

function group(t, openDefault, ...kids) {
  return h('details', { class: 'card group', open: openDefault ? '' : null }, h('summary', {}, h('h2', {}, t)), h('div', { class: 'stack' }, ...kids));
}

function scheduleEditor() {
  const s = st();
  const order = [1, 2, 3, 4, 5, 6, 0];
  return h('div', { class: 'stack' }, order.map((i) => {
    const d = s.schedule[i];
    return h('div', { class: 'sched-row' },
      h('strong', { class: 'sched-day' }, P.dayShort(i)),
      h('select', { onchange: (e) => { store.update(() => { d.type = e.target.value; if (d.type !== 'rest' && !d.time) d.time = d.type === 'walk' ? '17:30' : '10:00'; }); render(); } },
        [['strength', 'Fuerza'], ['walk', 'Caminata'], ['rest', 'Descanso']].map(([v, l]) => h('option', { value: v, selected: d.type === v ? 'selected' : null }, l))),
      d.type !== 'rest' ? h('input', { type: 'time', value: d.time, onchange: (e) => store.update(() => { d.time = e.target.value; }) }) : h('span', {}),
      h('input', { type: 'text', class: 'sched-note', placeholder: 'Nota (ej. juntas 7–10 PM)', value: d.note || '', onchange: (e) => store.update(() => { d.note = e.target.value; }) }));
  }), h('small', { class: 'muted' }, 'Fuerza A y B se alternan por sesión completada.'));
}

function exercisesEditor() {
  const s = st();
  const list = (r) => h('div', { class: 'stack' },
    h('h3', {}, `Fuerza ${r}`),
    h('ul', { class: 'rec-list' }, s.routines[r].map((id, i) => {
      const e = s.exercises[id];
      if (!e) return null;
      return h('li', {},
        h('div', { class: 'grow' }, h('strong', {}, e.name), h('div', { class: 'muted small' }, `${e.sets}×${e.reps}${e.kind === 'time' ? ' s' : ''}${e.perSide ? ' por lado' : ''}${e.bonus ? ` (+${e.bonus})` : ''} · descanso ${e.rest} s`)),
        h('button', { class: 'icon-btn', 'aria-label': 'Subir', disabled: i === 0, onclick: () => { store.update(() => { const a = s.routines[r]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; }); render(); } }, '↑'),
        h('button', { class: 'btn small ghost', onclick: () => editExercise(id, r) }, 'Editar'));
    })),
    h('button', { class: 'btn small ghost', onclick: () => editExercise(null, r) }, `+ Agregar ejercicio a ${r}`));
  return h('div', { class: 'stack' }, list('A'), list('B'),
    h('h3', {}, 'Calentamiento'),
    h('ul', { class: 'rec-list' }, s.routines.warmup.map((w, i) => h('li', {},
      h('input', { type: 'text', class: 'grow', value: w.name, onchange: (e) => store.update(() => { w.name = e.target.value; }) }),
      h('input', { type: 'number', class: 'w-num', value: w.secs || w.reps, 'aria-label': w.secs ? 'segundos' : 'repeticiones', onchange: (e) => store.update(() => { if (w.secs) w.secs = +e.target.value; else w.reps = +e.target.value; }) }),
      h('small', {}, w.secs ? 's' : 'rep'),
      h('button', { class: 'icon-btn', 'aria-label': 'Quitar', onclick: () => { store.update(() => s.routines.warmup.splice(i, 1)); render(); } }, '✕')))),
    h('button', { class: 'btn small ghost', onclick: () => { store.update(() => s.routines.warmup.push({ name: 'Nuevo', secs: 30 })); render(); } }, '+ Agregar al calentamiento'));
}

function editExercise(id, routine) {
  const s = st();
  const isNew = !id;
  const e = isNew ? { name: '', kind: 'reps', sets: 3, reps: 10, rest: 60, perSide: false, wrist: '', alt: '', cues: [], bonus: 0, load: null } : { ...s.exercises[id] };
  const inp = (k, type = 'text') => h('input', { type, value: e[k] ?? '', onchange: (ev) => { e[k] = type === 'number' ? +ev.target.value : ev.target.value; } });
  sheet(isNew ? 'Nuevo ejercicio' : 'Editar ejercicio', (close) => h('div', { class: 'stack' },
    field('Nombre', inp('name')),
    h('div', { class: 'grid2' },
      field('Tipo', h('select', { onchange: (ev) => { e.kind = ev.target.value; } }, h('option', { value: 'reps', selected: e.kind === 'reps' ? 'selected' : null }, 'Repeticiones'), h('option', { value: 'time', selected: e.kind === 'time' ? 'selected' : null }, 'Tiempo (s)'))),
      field('Carga', h('select', { onchange: (ev) => { e.load = ev.target.value || null; } }, [['', 'Peso corporal'], ['band', 'Banda'], ['backpack', 'Mochila']].map(([v, l]) => h('option', { value: v, selected: (e.load || '') === v ? 'selected' : null }, l)))),
      field('Series (completas)', inp('sets', 'number')),
      field('Reps o segundos base', inp('reps', 'number')),
      field('Descanso (s)', inp('rest', 'number')),
      field('Extra por progreso', inp('bonus', 'number'))),
    h('label', { class: 'pain' }, h('input', { type: 'checkbox', checked: e.perSide, onchange: (ev) => { e.perSide = ev.target.checked; } }), ' Por lado / por pierna'),
    field('Cuidado de muñeca', h('textarea', { rows: 2, value: e.wrist, onchange: (ev) => { e.wrist = ev.target.value; } })),
    field('Alternativa', inp('alt')),
    field('Técnica (una por línea)', h('textarea', { rows: 3, value: (e.cues || []).join('\n'), onchange: (ev) => { e.cues = ev.target.value.split('\n').map((x) => x.trim()).filter(Boolean); } })),
    h('button', { class: 'btn primary big', onclick: () => {
      if (!e.name.trim()) { toast('Escribe un nombre', 'warn'); return; }
      if (!e.wrist.trim() || !e.alt.trim()) { toast('Agrega la nota de muñeca y la alternativa', 'warn'); return; }
      store.update((q) => {
        if (isNew) { const nid = `ex_${store.uid()}`; q.exercises[nid] = e; q.routines[routine].push(nid); } else q.exercises[id] = e;
      });
      close(); render();
    } }, 'Guardar'),
    !isNew ? h('button', { class: 'btn danger', onclick: () => confirmSheet('Quitar de la rutina', `¿Quitar "${e.name}" de Fuerza ${routine}? Tu historial se conserva.`, 'Quitar', () => { store.update((q) => { q.routines[routine] = q.routines[routine].filter((x) => x !== id); }); close(); render(); }, true) }, `Quitar de Fuerza ${routine}`) : null));
}

function equipmentEditor() {
  const s = st();
  return h('div', { class: 'stack' },
    h('h3', {}, 'Bandas (de más ligera a más dura)'),
    h('ul', { class: 'rec-list' }, s.equipment.bands.map((b, i) => h('li', {},
      h('input', { type: 'text', class: 'grow', value: b.name, onchange: (e) => store.update(() => { b.name = e.target.value; }) }),
      h('button', { class: 'icon-btn', 'aria-label': 'Quitar banda', onclick: () => { store.update(() => s.equipment.bands.splice(i, 1)); render(); } }, '✕')))),
    h('button', { class: 'btn small ghost', onclick: () => { store.update(() => s.equipment.bands.push({ id: store.uid(), name: `Banda ${s.equipment.bands.length + 1}` })); render(); } }, '+ Agregar banda'),
    field('Peso de la mochila (kg)', numInput(s.equipment.backpackKg, { step: 0.5, onchange: (v) => store.update(() => { s.equipment.backpackKg = v || 0; }) })));
}

// ---------- Respaldo ----------
async function exportBackup() {
  const text = store.exportJSON();
  const name = `rutina-respaldo-${P.today()}.json`;
  const file = new File([text], name, { type: 'application/json' });
  let ok = false;
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Respaldo Rutina' }); ok = true; }
  } catch (e) { if (e.name === 'AbortError') return; }
  if (!ok) {
    const a = h('a', { href: URL.createObjectURL(file), download: name });
    document.body.append(a); a.click(); a.remove();
    ok = true;
  }
  store.update((s) => { s.settings.lastBackup = new Date().toISOString(); });
  toast('Respaldo exportado ✓', 'ok');
  render();
}

function importBackup(e) {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    confirmSheet('Importar respaldo', 'Esto reemplazará los datos actuales de este dispositivo por los del archivo.', 'Importar', () => {
      try { store.importJSON(r.result); toast('Respaldo importado ✓', 'ok'); render(); } catch (err) { toast(err.message || 'Archivo inválido', 'warn'); }
    });
  };
  r.readAsText(f);
}

// ---------- Inicio ----------
function init() {
  store.load();
  buildShell();
  const tab = location.hash.slice(1);
  if (TABS.some(([id]) => id === tab)) ui.tab = tab;
  Session.setExitHandler(render);
  render();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  window.addEventListener('hashchange', () => { const t2 = location.hash.slice(1); if (t2 !== ui.tab && TABS.some(([id]) => id === t2)) { ui.tab = t2; render(); } });
  // Si cambia el día con la app abierta, refrescar.
  let lastDay = P.today();
  setInterval(() => { if (P.today() !== lastDay) { lastDay = P.today(); if (!document.body.classList.contains('in-session')) render(); } }, 60000);
  if (st().activeSession) Session.open();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
}

init();
