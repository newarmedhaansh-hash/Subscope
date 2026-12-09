import { getState } from '../store.js';
import { searchProviders, CATEGORY_GROUPS, monogram } from '../core/catalog.js';
import { esc, catLabel } from '../ui.js';

const ui = { q: '', cat: '' };

export function render(root, { openSubscriptionForm }) {
  const s = getState();
  const list = searchProviders(ui.q).filter((p) => !ui.cat || p.category === ui.cat);
  const tracked = new Set(s.subscriptions.filter((x) => x.status !== 'archived').map((x) => x.providerId));
  root.innerHTML = `
  <div class="page-head"><div><h1>Provider directory</h1><p>${list.length} providers. Pick one to pre-fill a new subscription.</p></div><button class="btn" data-custom>Add a provider not listed</button></div>
  <div class="note mb">This directory holds each provider’s <b>name, official website and category only</b>. It deliberately contains no prices, plans or logos — those vary by country and change often, so SUBSCOPE uses the price you actually pay. Icons are generated monograms, not brand logos. Always confirm cancellation steps on the provider’s official site.</div>
  <div class="card mb"><div class="row"><input class="input" style="flex:1;min-width:200px" type="search" placeholder="Search providers…" value="${esc(ui.q)}" data-q/>
    <select class="input" style="width:auto" data-cat><option value="">All categories</option>${CATEGORY_GROUPS.map((g) => `<optgroup label="${g.label}">${g.items.map(([id, l]) => `<option value="${id}" ${ui.cat === id ? 'selected' : ''}>${l}</option>`).join('')}</optgroup>`).join('')}</select></div></div>
  <div class="sub-grid">${list.map((p) => { const m = monogram(p.name); return `<div class="sub-card"><div class="top"><div class="mono-logo" style="background:${m.bg}">${esc(m.letters)}</div><div style="flex:1;min-width:0"><b>${esc(p.name)}</b><div class="small muted">${esc(catLabel(p.category))}</div></div>${tracked.has(p.id) ? '<span class="pill active">Tracked</span>' : ''}</div>
    <div class="small"><a href="${esc(p.website)}" target="_blank" rel="noopener noreferrer">${esc(p.website.replace(/^https?:\/\//, ''))} ↗</a></div>
    <div class="actions"><button class="btn sm primary" data-add="${esc(p.id)}">Add subscription</button></div></div>`; }).join('') || '<p class="muted">No providers match.</p>'}</div>`;

  const fresh = () => { const n = root.cloneNode(false); root.replaceWith(n); render(n, { openSubscriptionForm }); };
  let t;
  root.querySelector('[data-q]').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { ui.q = e.target.value; fresh(); const i = document.querySelector('[data-q]'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 180); };
  root.querySelector('[data-cat]').onchange = (e) => { ui.cat = e.target.value; fresh(); };
  root.querySelector('[data-custom]').onclick = () => openSubscriptionForm();
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]');
    if (!b) return;
    const p = list.find((x) => x.id === b.dataset.add);
    openSubscriptionForm(null, { name: p.name, providerId: p.id, category: p.category });
  });
}
