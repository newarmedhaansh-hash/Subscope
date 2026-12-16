// UI primitives: escaping, formatting, modals, toasts, tooltips and SVG charts.

import { getState, today } from './store.js';
import { formatMoney } from './core/money.js';
import { formatDate } from './core/dates.js';
import { monogram, findProvider, categoryLabel } from './core/catalog.js';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function ctx() {
  const s = getState();
  const p = s.profile || {};
  return { today: today(), currency: p.currency || 'USD', fx: s.fx, locale: p.locale || navigator.language || 'en-US' };
}

export function money(minor, cur, opts) { const c = ctx(); return formatMoney(minor, cur || c.currency, c.locale, opts); }
/** Format a sumIn() total; prefixes ≈ when conversion was involved. */
export function total(t, opts) { if (!t) return '—'; return `${t.converted ? '<span title="Includes currency conversion — estimate" class="faint">≈ </span>' : ''}${money(t.minor, null, opts)}`; }
export function date(s, opts) { return formatDate(s, ctx().locale, opts); }
export function catLabel(id) { return categoryLabel(id, getState().customCategories); }

export function logo(sub, sm = false) {
  const p = sub.providerId ? findProvider(sub.providerId, getState().customProviders) : null;
  const m = monogram(p?.name || sub.name);
  return `<div class="mono-logo ${sm ? 'sm' : ''}" style="background:${m.bg}" title="${esc(p?.name || sub.name)} (monogram — not an official logo)">${esc(m.letters)}</div>`;
}

/** e.g. "List £10.00 · 20% off until 2027-01-31 · +20% tax" */
export function adjustmentLabel(sub, cur = sub.currency) {
  const parts = [];
  const d = sub.discount;
  if (d?.type === 'percent' && d.value > 0) parts.push(`${d.value}% off${d.until ? ` until ${d.until}` : ''}`);
  if (d?.type === 'amount' && d.amountMinor > 0) parts.push(`${money(d.amountMinor, cur)} off${d.until ? ` until ${d.until}` : ''}`);
  if (sub.taxPercent > 0) parts.push(`+${sub.taxPercent}% tax`);
  return parts.join(' · ');
}

const STATUS_LABEL = { active: 'Active', trial: 'Trial', paused: 'Paused', cancelled: 'Cancelled', archived: 'Archived', paid: 'Paid', refunded: 'Refunded', failed: 'Failed', overdue: 'Overdue', upcoming: 'Upcoming', due: 'Due today', unconfirmed: 'Unconfirmed' };
export function pill(status, label) { return `<span class="pill ${esc(status)}">${esc(label || STATUS_LABEL[status] || status)}</span>`; }

export function empty({ icon = '◎', title, text, actions = '' }) {
  return `<div class="empty"><div class="icon">${icon}</div><h2>${esc(title)}</h2><p>${esc(text)}</p>${actions ? `<div class="row">${actions}</div>` : ''}</div>`;
}

export function kpi(label, value, sub = '') {
  return `<div class="card kpi"><div class="label">${esc(label)}</div><div class="value">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
}

/* ---------------- Toast ---------------- */
export function toast(msg, kind = 'ok', action = null) {
  const el = document.createElement('div');
  el.className = `toast ${kind === 'error' ? 'error' : ''}`;
  el.textContent = msg;
  let timer;
  const dismiss = () => { clearTimeout(timer); el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 300); };
  if (action) {
    el.classList.add('has-action');
    const b = document.createElement('button');
    b.className = 'btn sm';
    b.textContent = action.label;
    b.onclick = () => { dismiss(); action.onClick(); };
    el.appendChild(b);
  }
  timer = setTimeout(dismiss, action?.ms || (kind === 'error' ? 6000 : 3200));
  $('#toast-root').appendChild(el);
  return dismiss;
}

/* ---------------- Modal ---------------- */
export function modal({ title, body, foot = '', size = '', onMount }) {
  const root = $('#modal-root');
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal ${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">✕</button></div>
    <div class="modal-body">${body}</div>${foot ? `<div class="modal-foot">${foot}</div>` : ''}</div>`;
  const prevFocus = document.activeElement;
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); prevFocus?.focus?.(); };
  const onKey = (e) => { if (e.key === 'Escape' && root.lastElementChild === back) { e.stopImmediatePropagation(); close(); } };
  back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
  back.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  root.appendChild(back);
  const m = back.querySelector('.modal');
  onMount?.(m, close);
  (m.querySelector('input:not([type=hidden]), select, textarea') || m.querySelector('button'))?.focus();
  return { el: m, close };
}

export function confirmDialog({ title, text, confirm = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const { close } = modal({
      title, size: 'narrow',
      body: `<p class="muted">${text}</p>`,
      foot: `<button class="btn ghost" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(confirm)}</button>`,
      onMount: (m, close) => {
        m.querySelector('[data-ok]').addEventListener('click', () => { done = true; resolve(true); close(); });
        m.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { if (!done) resolve(false); }));
      },
    });
    void close;
  });
}

/* ---------------- Tooltip ---------------- */
let tipEl;
export function initTooltips() {
  tipEl = document.createElement('div');
  tipEl.className = 'tooltip';
  tipEl.hidden = true;
  document.body.appendChild(tipEl);
  document.addEventListener('mousemove', (e) => {
    const t = e.target.closest?.('[data-tip]');
    if (!t) { tipEl.hidden = true; return; }
    tipEl.innerHTML = t.getAttribute('data-tip');
    tipEl.hidden = false;
    const x = Math.min(e.clientX + 14, window.innerWidth - tipEl.offsetWidth - 8);
    tipEl.style.left = x + 'px';
    tipEl.style.top = e.clientY + 14 + 'px';
  });
}

/* ---------------- Charts (SVG) ---------------- */
export const PALETTE = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c7)', 'var(--c8)'];

function niceMax(v) {
  if (v <= 0) return 1;
  const e = 10 ** Math.floor(Math.log10(v));
  const f = v / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}

/**
 * Vertical bar chart. data: [{ key, label, value, tip, color, faded }]
 * Bars carry data-chart="<id>" data-key for click-to-inspect.
 */
export function barChart(id, data, { height = 220, fmt = (v) => money(v, null, { compact: true }) } = {}) {
  if (!data.length) return '<div class="note">No data for this period.</div>';
  const W = 640, H = height, L = 56, B = 26, T = 10;
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const bw = (W - L - 8) / data.length;
  const y = (v) => T + (H - T - B) * (1 - v / max);
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i;
    g += `<line class="grid-line" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${esc(fmt(v))}</text>`;
  }
  const every = Math.ceil(data.length / 12);
  const bars = data.map((d, i) => {
    const x = L + i * bw + bw * 0.18;
    const h = Math.max(0, y(0) - y(d.value));
    return `<rect class="bar" data-chart="${id}" data-key="${esc(d.key)}" data-tip="${esc(d.tip || `${d.label}: ${fmt(d.value)}`)}" x="${x}" y="${y(0) - h}" width="${bw * 0.64}" height="${h}" rx="4" fill="${d.color || 'var(--c1)'}" opacity="${d.faded ? 0.4 : 1}"/>` +
      (i % every === 0 ? `<text x="${x + bw * 0.32}" y="${H - 8}" text-anchor="middle">${esc(d.label)}</text>` : '');
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Bar chart">${g}${bars}</svg>`;
}

/** Line chart with one or more series: series = [{ name, color, points: [{ key, label, value, tip }] }] */
export function lineChart(id, series, { height = 220, fmt = (v) => money(v, null, { compact: true }) } = {}) {
  const pts = series.flatMap((s) => s.points);
  if (!pts.length) return '<div class="note">No data for this period.</div>';
  const W = 640, H = height, L = 56, B = 26, T = 10, R = 12;
  const n = series[0].points.length;
  const max = niceMax(Math.max(...pts.map((p) => p.value), 0));
  const x = (i) => L + (n <= 1 ? 0 : (i * (W - L - R)) / (n - 1));
  const y = (v) => T + (H - T - B) * (1 - v / max);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = (max / 4) * i; g += `<line class="grid-line" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${esc(fmt(v))}</text>`; }
  const every = Math.ceil(n / 12);
  const labels = series[0].points.map((p, i) => (i % every === 0 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(p.label)}</text>` : '')).join('');
  const lines = series.map((s, si) => {
    const d = s.points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ');
    const area = si === 0 ? `<path d="${d} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z" fill="${s.color}" opacity=".08"/>` : '';
    const dots = s.points.map((p, i) => `<circle class="pt" data-chart="${id}" data-key="${esc(p.key)}" data-tip="${esc(p.tip || `${s.name} · ${p.label}: ${fmt(p.value)}`)}" cx="${x(i)}" cy="${y(p.value)}" r="4" fill="var(--bg)" stroke="${s.color}" stroke-width="2"/>`).join('');
    return `${area}<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" ${s.dashed ? 'stroke-dasharray="5 5"' : ''}/>${dots}`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart">${g}${labels}${lines}</svg>`;
}

/** Donut chart. data: [{ key, label, value, color }] */
export function donut(id, data, { size = 200, center = '', fmt = (v) => money(v) } = {}) {
  const sum = data.reduce((t, d) => t + d.value, 0);
  if (!sum) return '<div class="note">No data.</div>';
  const r = 80, c = 2 * Math.PI * r;
  let off = 0;
  const arcs = data.map((d, i) => {
    const len = (d.value / sum) * c;
    const s = `<circle class="bar" data-chart="${id}" data-key="${esc(d.key)}" data-tip="${esc(`${d.label}: ${fmt(d.value)} (${((d.value / sum) * 100).toFixed(1)}%)`)}" r="${r}" cx="100" cy="100" fill="none" stroke="${d.color || PALETTE[i % PALETTE.length]}" stroke-width="26" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"/>`;
    off += len;
    return s;
  }).join('');
  return `<svg class="chart" viewBox="0 0 200 200" style="max-width:${size}px;margin:auto" role="img" aria-label="Donut chart">${arcs}<text x="100" y="96" text-anchor="middle" style="font-size:12px">${esc(center.split('|')[0] || '')}</text><text x="100" y="116" text-anchor="middle" style="font-size:16px;fill:var(--text);font-weight:600">${esc(center.split('|')[1] || '')}</text></svg>`;
}

export function legend(data) {
  return `<div class="legend">${data.map((d, i) => `<span style="--c:${d.color || PALETTE[i % PALETTE.length]}">${esc(d.label)}</span>`).join('')}</div>`;
}

/** Horizontal ranked bars (HTML). data: [{ key, label, value, right }] */
export function hbars(id, data, { fmt = (v) => money(v) } = {}) {
  if (!data.length) return '<div class="note">No data.</div>';
  const max = Math.max(...data.map((d) => d.value), 1);
  return `<div class="hbar">${data.map((d, i) => `<div class="item" data-chart="${id}" data-key="${esc(d.key)}">
    <div class="spread"><span>${esc(d.label)}</span><span class="num">${d.right ?? esc(fmt(d.value))}</span></div>
    <div class="track"><div class="fill" style="width:${(d.value / max) * 100}%;background:${d.color || PALETTE[i % PALETTE.length]}"></div></div></div>`).join('')}</div>`;
}

/** Attach a click handler for a chart id within root. */
export function onChart(root, id, fn) {
  root.addEventListener('click', (e) => {
    const t = e.target.closest(`[data-chart="${id}"]`);
    if (t) fn(t.getAttribute('data-key'));
  });
}

export function downloadFile(name, content, type = 'text/plain') {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

export function toCSV(rows) {
  return rows.map((r) => r.map((v) => {
    let s = String(v ?? '');
    if (/^[=+@\t\r]|^-(?![\d.]+$)/.test(s)) s = "'" + s; // neutralise spreadsheet formula injection
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\r\n');
}
