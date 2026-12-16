// Appearance: dark, light, or follow the device. Saved per device.
const KEY = 'subscope.theme';
export const THEMES = [['system', 'Match device'], ['dark', 'Dark'], ['light', 'Light']];

export function getTheme() {
  const v = localStorage.getItem(KEY);
  return THEMES.some(([k]) => k === v) ? v : 'system';
}

const media = () => window.matchMedia?.('(prefers-color-scheme: light)');
export const resolvedTheme = (pref = getTheme()) => (pref === 'system' ? (media()?.matches ? 'light' : 'dark') : pref);

export function applyTheme() {
  const t = resolvedTheme();
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#f4f6fb' : '#0b1220');
}

export function setTheme(pref) {
  localStorage.setItem(KEY, pref);
  applyTheme();
}

export function initTheme() {
  applyTheme();
  media()?.addEventListener?.('change', () => { if (getTheme() === 'system') applyTheme(); });
}
