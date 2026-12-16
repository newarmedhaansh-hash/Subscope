// Keyboard shortcuts. Ignored while typing, while a dialog is open, and when
// no profile is open.
import { modal } from './ui.js';
import { resolvedTheme, setTheme } from './theme.js';

export const GO = { o: ['overview', 'Overview'], s: ['subscriptions', 'Subscriptions'], c: ['calendar', 'Calendar'], a: ['analytics', 'Analytics'], v: ['savings', 'Savings Centre'], r: ['reports', 'Reports'], t: ['settings', 'Settings'] };

const kbd = (k) => `<span class="kbd">${k}</span>`;

export function showShortcuts() {
  if (document.querySelector('.modal-back')) return;
  const rows = [
    [kbd('N'), 'Add a subscription'],
    [kbd('/') + ' or ' + kbd('⌘K'), 'Search'],
    [kbd('D'), 'Switch between light and dark'],
    ...Object.entries(GO).map(([k, [, label]]) => [`${kbd('G')} then ${kbd(k.toUpperCase())}`, `Go to ${label}`]),
    [kbd('?'), 'Show this list'],
    [kbd('Esc'), 'Close a dialog'],
  ];
  modal({ title: 'Keyboard shortcuts', size: 'narrow', body: `<div class="shortcuts">${rows.map(([k, l]) => `<div>${k}</div><div>${l}</div>`).join('')}</div>` });
}

export function initShortcuts({ ready, navigate, addSubscription, focusSearch }) {
  let pendingG = 0;
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const el = e.target;
    if (el.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
    if (document.querySelector('.modal-back') || !ready()) return;
    const k = e.key.toLowerCase();
    if (pendingG && Date.now() - pendingG < 1200 && GO[k]) { pendingG = 0; e.preventDefault(); navigate(GO[k][0]); return; }
    pendingG = 0;
    if (k === 'g') { pendingG = Date.now(); return; }
    if (k === 'n') { e.preventDefault(); addSubscription(); }
    else if (k === '/') { e.preventDefault(); focusSearch(); }
    else if (k === 'd') { setTheme(resolvedTheme() === 'dark' ? 'light' : 'dark'); }
    else if (e.key === '?') { e.preventDefault(); showShortcuts(); }
  });
}
