// Utilidades de interfaz: creación de elementos, avisos, hojas modales, gráficas, sonido y Wake Lock.

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) el.setAttribute(k, v);
  for (const c of kids.flat(Infinity)) if (c) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

// ---------- Avisos ----------
export function toast(msg, kind = '') {
  const t = h('div', { class: `toast ${kind}`, role: 'status' }, msg);
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2600);
}

// Hoja inferior. content: nodo o función (close) => nodo.
export function sheet(title, content, { onClose } = {}) {
  const close = () => { wrap.classList.remove('show'); setTimeout(() => wrap.remove(), 220); onClose && onClose(); };
  const body = typeof content === 'function' ? content(close) : content;
  const wrap = h('div', { class: 'sheet-wrap', onclick: (e) => { if (e.target === wrap) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-label': title },
      h('div', { class: 'sheet-head' }, h('h2', {}, title), h('button', { class: 'icon-btn', 'aria-label': 'Cerrar', onclick: close }, '✕')),
      h('div', { class: 'sheet-body' }, body)));
  document.body.append(wrap);
  requestAnimationFrame(() => wrap.classList.add('show'));
  return close;
}

export function confirmSheet(title, msg, okText, onOk, danger = false) {
  sheet(title, (close) => h('div', {},
    h('p', {}, msg),
    h('div', { class: 'row gap' },
      h('button', { class: 'btn ghost grow', onclick: close }, 'Cancelar'),
      h('button', { class: `btn grow ${danger ? 'danger' : 'primary'}`, onclick: () => { close(); onOk(); } }, okText))));
}

export function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', {}, label), input, hint ? h('small', { class: 'muted' }, hint) : null);
}

export function numInput(value, { step = 1, min = 0, max, onchange, inputmode = 'decimal', placeholder } = {}) {
  return h('input', { type: 'number', inputmode, step, min, max, value: value ?? '', placeholder, onchange: (e) => onchange && onchange(e.target.value === '' ? null : Number(e.target.value)) });
}

export function stepper(value, { step = 1, min = 0, onchange, suffix = '' }) {
  let v = value;
  const out = h('output', {}, `${v}${suffix}`);
  const set = (n) => { v = Math.max(min, n); out.textContent = `${v}${suffix}`; onchange(v); };
  return h('div', { class: 'stepper' },
    h('button', { class: 'step-btn', 'aria-label': 'Menos', onclick: () => set(v - step) }, '−'),
    out,
    h('button', { class: 'step-btn', 'aria-label': 'Más', onclick: () => set(v + step) }, '+'));
}

export function progressBar(value, min, max, { unit = '', label = '' } = {}) {
  const top = max * 1.25;
  const pct = Math.min(100, (value / top) * 100);
  const state = value < min ? 'low' : value <= max ? 'ok' : 'over';
  const txt = state === 'low' ? `Faltan ${Math.round(min - value)}${unit} para el mínimo` : state === 'ok' ? 'Dentro de la meta ✓' : `${Math.round(value - max)}${unit} arriba del máximo`;
  return h('div', { class: 'pbar-wrap' },
    label ? h('div', { class: 'row between' }, h('strong', {}, label), h('span', {}, `${Math.round(value)} / ${min}–${max}${unit}`)) : null,
    h('div', { class: 'pbar', role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': top, 'aria-valuenow': value },
      h('div', { class: 'pbar-zone', style: `left:${(min / top) * 100}%;width:${((max - min) / top) * 100}%` }),
      h('div', { class: `pbar-fill ${state}`, style: `width:${pct}%` })),
    h('small', { class: `pbar-txt ${state}` }, txt));
}

// ---------- Gráficas SVG ----------
// series: [{ name, cls, points:[{x:'AAAA-MM-DD', y}], line:bool, dots:bool }]
export function lineChart({ series, unit = '', goal = null, goalLabel = '', fmtX, decimals = 1 }) {
  const W = 340, H = 190, L = 40, R = 12, T = 14, B = 26;
  const all = series.flatMap((s) => s.points);
  const wrap = h('div', { class: 'chart' });
  if (all.length === 0) { wrap.append(h('p', { class: 'muted empty' }, 'Aún no hay datos para graficar.')); return wrap; }
  const toT = (x) => new Date(x + 'T12:00').getTime();
  let x0 = Math.min(...all.map((p) => toT(p.x))), x1 = Math.max(...all.map((p) => toT(p.x)));
  if (x1 - x0 < 6 * 864e5) { x0 -= 3 * 864e5; x1 += 3 * 864e5; }
  const ys = all.map((p) => p.y).concat(goal !== null ? [goal] : []);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = Math.max(1, (y1 - y0) * 0.12); y0 = Math.floor(y0 - pad); y1 = Math.ceil(y1 + pad);
  const sx = (x) => L + ((toT(x) - x0) / (x1 - x0)) * (W - L - R);
  const sy = (y) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', role: 'img', 'aria-label': series.map((s) => s.name).join(', ') });
  // Rejilla y eje Y (4 marcas)
  for (let i = 0; i <= 3; i++) {
    const v = y0 + ((y1 - y0) * i) / 3;
    g.append(svg('line', { x1: L, x2: W - R, y1: sy(v), y2: sy(v), class: 'grid' }));
    g.append(svg('text', { x: L - 6, y: sy(v) + 4, class: 'axis', 'text-anchor': 'end' }, (Math.round(v * 10) / 10).toString()));
  }
  // Eje X: primera y última fecha
  const f = fmtX || ((x) => x.slice(5).split('-').reverse().join('/'));
  const dates = [...new Set(all.map((p) => p.x))].sort();
  g.append(svg('text', { x: sx(dates[0]), y: H - 6, class: 'axis', 'text-anchor': dates.length > 1 ? 'start' : 'middle' }, f(dates[0])));
  if (dates.length > 1) g.append(svg('text', { x: sx(dates[dates.length - 1]), y: H - 6, class: 'axis', 'text-anchor': 'end' }, f(dates[dates.length - 1])));
  if (goal !== null) {
    g.append(svg('line', { x1: L, x2: W - R, y1: sy(goal), y2: sy(goal), class: 'goal' }));
    g.append(svg('text', { x: W - R, y: sy(goal) - 5, class: 'axis', 'text-anchor': 'end' }, goalLabel));
  }
  for (const s of series) {
    const pts = [...s.points].sort((a, b) => (a.x < b.x ? -1 : 1));
    if (s.line !== false && pts.length > 1) g.append(svg('path', { d: pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(''), class: `ln ${s.cls}` }));
    if (s.dots) for (const p of pts) g.append(svg('circle', { cx: sx(p.x), cy: sy(p.y), r: 4, class: `dot ${s.cls}` }));
  }
  // Interacción: cruz y lectura del punto más cercano
  const cross = svg('line', { y1: T, y2: H - B, class: 'cross', style: 'display:none' });
  g.append(cross);
  const readout = h('div', { class: 'readout muted' }, 'Toca la gráfica para ver valores');
  const pick = (ev) => {
    const r = g.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * W;
    let best = dates[0];
    for (const d of dates) if (Math.abs(sx(d) - px) < Math.abs(sx(best) - px)) best = d;
    cross.setAttribute('x1', sx(best)); cross.setAttribute('x2', sx(best)); cross.style.display = '';
    const parts = series.map((s) => { const p = s.points.find((q) => q.x === best); return p ? `${s.name}: ${p.y.toFixed(decimals)}${unit}` : null; }).filter(Boolean);
    readout.textContent = `${f(best)} · ${parts.join(' · ')}`;
    readout.classList.remove('muted');
  };
  g.addEventListener('pointerdown', pick);
  g.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') pick(e); });
  wrap.append(readout, g);
  if (series.length > 1) wrap.append(h('div', { class: 'legend' }, series.map((s) => h('span', {}, h('i', { class: `sw ${s.cls}` }), s.name))));
  // Vista de tabla
  const rows = dates.slice().reverse().map((d) => h('tr', {}, h('td', {}, f(d)), series.map((s) => { const p = s.points.find((q) => q.x === d); return h('td', {}, p ? p.y.toFixed(decimals) : '—'); })));
  wrap.append(h('details', { class: 'tbl' }, h('summary', {}, 'Ver tabla'),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Fecha'), series.map((s) => h('th', {}, `${s.name}${unit ? ` (${unit.trim()})` : ''}`)))), h('tbody', {}, rows))));
  return wrap;
}

// Barras divergentes: negativo = déficit (azul), positivo = superávit (rojo).
export function balanceChart(items) {
  const wrap = h('div', { class: 'chart' });
  if (!items.length) { wrap.append(h('p', { class: 'muted empty' }, 'Registra tu comida para ver el balance semanal.')); return wrap; }
  const W = 340, rowH = 30, L = 64, R = 70;
  const H = items.length * rowH + 10;
  const mx = Math.max(500, ...items.map((i) => Math.abs(i.balance)));
  const cx = L + (W - L - R) / 2, half = (W - L - R) / 2;
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', role: 'img', 'aria-label': 'Balance semanal de calorías' });
  g.append(svg('line', { x1: cx, x2: cx, y1: 0, y2: H, class: 'grid' }));
  items.forEach((it, i) => {
    const y = 5 + i * rowH;
    const w = Math.max(2, (Math.abs(it.balance) / mx) * half);
    const neg = it.balance < 0;
    g.append(svg('text', { x: 0, y: y + 18, class: 'axis' }, it.label));
    g.append(svg('rect', { x: neg ? cx - w : cx, y: y + 5, width: w, height: rowH - 12, rx: 4, class: neg ? 'bar-neg' : 'bar-pos' },
      svg('title', {}, `${it.label}: ${it.balance} kcal`)));
    g.append(svg('text', { x: W, y: y + 18, class: 'axis strong', 'text-anchor': 'end' }, `${neg ? '' : '+'}${it.balance.toLocaleString('es-MX')}`));
  });
  wrap.append(g, h('div', { class: 'legend' }, h('span', {}, h('i', { class: 'sw bar-neg' }), 'Déficit (bajas)'), h('span', {}, h('i', { class: 'sw bar-pos' }), 'Superávit (subes)')));
  return wrap;
}

// ---------- Sonido, vibración y pantalla encendida ----------
let actx = null;
export function unlockAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!actx) actx = new AC();
    if (actx.state === 'suspended') actx.resume();
    // Un sonido inaudible desbloquea el audio en iOS tras el toque del usuario.
    const o = actx.createOscillator(), g = actx.createGain();
    g.gain.value = 0.0001; o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.02);
  } catch { /* sin audio */ }
}

export function alertEnd(soundOn = true) {
  if (soundOn && actx) {
    try {
      if (actx.state === 'suspended') actx.resume();
      [0, 0.25, 0.5].forEach((t, i) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = 'sine'; o.frequency.value = i === 2 ? 1320 : 880;
        g.gain.setValueAtTime(0.0001, actx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.5, actx.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + t + 0.2);
        o.connect(g); g.connect(actx.destination); o.start(actx.currentTime + t); o.stop(actx.currentTime + t + 0.22);
      });
    } catch { /* sin audio */ }
  }
  if (navigator.vibrate) navigator.vibrate([250, 120, 250]);
  document.body.classList.remove('flash'); void document.body.offsetWidth; document.body.classList.add('flash');
}

let lock = null, wantLock = false;
export async function keepAwake(on) {
  wantLock = on;
  if (!('wakeLock' in navigator)) return false;
  try {
    if (on && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    if (!on && lock) { await lock.release(); lock = null; }
    return true;
  } catch { return false; }
}
export const wakeSupported = () => 'wakeLock' in navigator;
document.body.addEventListener('animationend', () => document.body.classList.remove('flash'));
document.addEventListener('visibilitychange', () => { if (wantLock && document.visibilityState === 'visible') keepAwake(true); });
