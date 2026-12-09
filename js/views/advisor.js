import { getState, saveConversation } from '../store.js';
import { ask, SUGGESTIONS } from '../core/advisor.js';
import { insights } from '../core/intelligence.js';
import { esc, ctx, logo } from '../ui.js';

export const autoRefresh = false; // keep the conversation and input intact while data changes

// Escape everything, then re-allow only the <b> tags the advisor itself emits.
const safe = (html) => esc(html).replace(/&lt;(\/?)b&gt;/g, '<$1b>');

function renderAnswer(r) {
  return `${r.paragraphs.map((p) => `<p class="mt-s">${safe(p)}</p>`).join('')}
    ${r.bullets.length ? `<ul>${r.bullets.map((b) => `<li>${safe(b)}</li>`).join('')}</ul>` : ''}
    ${r.calc.length ? `<div class="calc"><b>Working</b>\n${r.calc.map(esc).join('\n')}</div>` : ''}
    ${r.refs.length ? `<div class="row mt-s small"><span class="faint">Referenced:</span>${r.refs.slice(0, 12).map((s) => `<a class="row" style="gap:6px" href="#/subscriptions?id=${esc(s.id)}">${logo(s, true)}${esc(s.name)}</a>`).join('')}</div>` : ''}
    ${r.missing.length ? `<div class="note mt-s">${r.missing.map(esc).join('<br/>')}</div>` : ''}
    ${r.links.length ? `<div class="row mt-s">${r.links.map(([h, l]) => `<a class="btn sm" href="${esc(h)}">${esc(l)}</a>`).join('')}</div>` : ''}
    ${r.estimate ? '<div class="small faint mt-s">Includes estimated (converted) figures.</div>' : ''}`;
}

let root;

export function render(r) {
  root = r;
  const s = getState();
  const msgs = s.conversations[0]?.messages || [];
  const ins = insights(s, ctx());
  root.innerHTML = `
  <div class="page-head"><div><h1>SUBSCOPE Advisor</h1><p>Ask about your recurring spending. Answers are calculated from your own records, with the working shown.</p></div>
    <button class="btn ghost" data-clear ${msgs.length ? '' : 'disabled'}>Clear conversation</button></div>
  <div class="grid g3">
    <div class="card span2 chat">
      <div class="chat-log" id="chat-log">
        <div class="msg bot"><b>Hi${s.profile?.name ? ' ' + esc(s.profile.name.split(' ')[0]) : ''} — I’m your subscription analyst.</b>
          <p class="mt-s muted">I run entirely on your device (no paid AI service, nothing leaves your browser). I only use your SUBSCOPE records, I show my calculations, and I’ll tell you when information is missing. I can’t cancel or change anything for you.</p></div>
        ${msgs.map((m) => (m.role === 'user' ? `<div class="msg user">${esc(m.text)}</div>` : `<div class="msg bot">${renderAnswer(m.answer)}</div>`)).join('')}
      </div>
      <div class="chips mb" style="padding-top:8px">${SUGGESTIONS.slice(0, 6).map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <form class="chat-input" id="chat-form"><input class="input" id="chat-q" placeholder="Ask about your subscriptions…" maxlength="300" autocomplete="off" aria-label="Question"/><button class="btn primary">Ask</button></form>
    </div>
    <div class="card"><div class="card-head"><h2>Proactive insights</h2></div>
      ${ins.length ? `<div class="stack">${ins.map((i) => `<div class="insight ${i.kind === 'good' ? '' : i.kind}"><span class="dot"></span><span>${esc(i.text)}</span></div>`).join('')}</div>` : '<p class="muted">Add subscriptions to receive insights.</p>'}
      <h2 class="mt mb">More questions</h2><div class="chips">${SUGGESTIONS.slice(6).map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div></div>
  </div>`;
  const log = root.querySelector('#chat-log');
  log.scrollTop = log.scrollHeight;
  const send = (text) => {
    const q = text.trim();
    if (!q) return;
    const raw = ask(q, getState(), ctx());
    const answer = { ...raw, refs: raw.refs.map((s) => ({ id: s.id, name: s.name, providerId: s.providerId })) };
    const all = [...(getState().conversations[0]?.messages || []), { role: 'user', text: q, at: new Date().toISOString() }, { role: 'bot', answer, at: new Date().toISOString() }];
    saveConversation(all);
    log.insertAdjacentHTML('beforeend', `<div class="msg user">${esc(q)}</div><div class="msg bot">${renderAnswer(answer)}</div>`);
    log.scrollTop = log.scrollHeight;
    root.querySelector('[data-clear]').disabled = false;
  };
  root.querySelector('#chat-form').onsubmit = (e) => { e.preventDefault(); const i = root.querySelector('#chat-q'); send(i.value); i.value = ''; i.focus(); };
  root.addEventListener('click', (e) => {
    const c = e.target.closest('[data-q]');
    if (c) send(c.dataset.q);
    if (e.target.closest('[data-clear]')) { saveConversation([]); const n = root.cloneNode(false); root.replaceWith(n); render(n); }
  });
}
