// Azyaz: the job search assistant in Jobzy's right-hand sidebar.
// Messages are saved in Romeet's private repository (chat/thread.json) with the same GitHub token the
// Applications board uses; sending one starts the "Azyaz chat" workflow there, where Claude runs on his
// subscription, writes a reply into the same file, and this sidebar picks it up (about a minute).
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
  const THREAD = 'chat/thread.json';
  const POLL_MS = 5000, GIVE_UP_MS = 8 * 60 * 1000, MAX_ATTACH = 5, JD_CHARS = 15000;
  const SUGGESTIONS = [
    'Which roles fit my 1.5 years of experience?',
    'Any new design engineer roles in London?',
    'What is waiting for my review in Applications?',
  ];

  const fullTag = new CSSStyleSheet();
  fullTag.replaceSync('.cds--interactive--tag-children{max-inline-size:none}');
  let thread = { messages: [], pending: null };
  let attached = []; // jobs queued for the next message
  let pollTimer = null, tickTimer = null, loaded = false, busy = false;

  const apps = () => window.JobzyApps;
  const connected = () => !!apps()?.connected();

  // ---------- open / close ----------
  const isOpen = () => document.body.classList.contains('az-open');
  function open(focus = true) {
    document.body.classList.add('az-open');
    $('azyaz').hidden = false;
    $('azToggle').setAttribute('aria-expanded', 'true');
    store.set('jobzy.azyaz.open', '1');
    if (!loaded) load();
    renderAll();
    if (focus) requestAnimationFrame(() => (connected() ? $('azInput') : $('azConnect'))?.focus());
    window.dispatchEvent(new Event('resize'));
  }
  function close() {
    document.body.classList.remove('az-open');
    $('azyaz').hidden = true;
    $('azToggle').setAttribute('aria-expanded', 'false');
    store.set('jobzy.azyaz.open', '0');
    window.dispatchEvent(new Event('resize'));
  }

  // ---------- markdown (small, safe subset) ----------
  function inline(s) {
    let t = esc(s);
    t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    t = t.replace(/\[([^\]]+)\]\((job:[^)\s]+|https?:\/\/[^)\s]+)\)/g, (m, label, href) => {
      if (href.startsWith('job:')) {
        const id = href.slice(4).replace(/&amp;/g, '&');
        return `<a href="#" class="az-job" data-job="${esc(id)}">${label}</a>`;
      }
      return `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    });
    return t;
  }
  function md(text) {
    const out = []; let list = null;
    const flush = () => { if (list) { out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`); list = null; } };
    let para = [];
    const flushPara = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
    for (const raw of String(text || '').split('\n')) {
      const line = raw.trimEnd();
      const ul = line.match(/^\s*[-*]\s+(.*)$/), ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (ul || ol) {
        flushPara();
        const tag = ul ? 'ul' : 'ol';
        if (!list || list.tag !== tag) { flush(); list = { tag, items: [] }; }
        list.items.push((ul || ol)[1]);
      } else if (!line.trim()) { flushPara(); flush(); }
      else { flush(); para.push(line.replace(/^#+\s*/, '')); }
    }
    flushPara(); flush();
    return out.join('');
  }

  // ---------- render ----------
  const when = (iso) => { try { return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch { return ''; } };
  function jobChip(j) { return `<cds-tag size="sm" type="cool-gray" title="${esc(j.title)} · ${esc(j.company)}">${esc(j.title)} · ${esc(j.company)}</cds-tag>`; }
  function renderMessages() {
    const box = $('azMsgs');
    if (!connected()) {
      box.innerHTML = `<div class="az-empty">
        <p class="az-empty-title">Connect to chat with Azyaz</p>
        <p class="az-empty-sub">Azyaz saves your conversation in your private repository and runs on your Claude subscription through GitHub, so it uses the same connection as Applications.</p>
        <cds-button kind="primary" size="md" id="azConnect" href="#applications">Connect in Applications</cds-button>
      </div>`;
      return;
    }
    if (!loaded) { box.innerHTML = '<cds-inline-loading status="active">Loading your conversation…</cds-inline-loading>'; return; }
    const msgs = thread.messages || [];
    const parts = [];
    if (!msgs.length) {
      parts.push(`<div class="az-empty">
        <p class="az-empty-title">Hi Romeet, I'm Azyaz.</p>
        <p class="az-empty-sub">Ask me about today's jobs across every board, your applications, or a role you send me with "Send to Azyaz". Replies take about a minute.</p>
        <div class="az-suggest">${SUGGESTIONS.map((s) => `<cds-button kind="tertiary" size="sm" class="az-sugg">${esc(s)}</cds-button>`).join('')}</div>
      </div>`);
    }
    for (const m of msgs) {
      if (m.role === 'user') {
        parts.push(`<div class="az-msg az-me"><div class="az-bubble">${esc(m.text).replace(/\n/g, '<br>')}</div>
          ${m.jobs?.length ? `<div class="az-jobs">${m.jobs.map(jobChip).join('')}</div>` : ''}
          <span class="az-time">${when(m.at)}</span></div>`);
      } else {
        parts.push(`<div class="az-msg az-bot${m.error ? ' az-err' : ''}"><span class="az-name">Azyaz</span>
          <div class="az-text">${md(m.text)}</div><span class="az-time">${when(m.at)}</span></div>`);
      }
    }
    if (thread.pending) {
      parts.push(`<div class="az-msg az-bot az-wait"><span class="az-name">Azyaz</span>
        <cds-inline-loading status="active">${waitText()}</cds-inline-loading></div>`);
    }
    box.innerHTML = parts.join('');
    box.scrollTop = box.scrollHeight;
  }
  function waitText() {
    const secs = thread.pending ? Math.max(0, Math.round((Date.now() - new Date(thread.pending.at).getTime()) / 1000)) : 0;
    return `Thinking… ${secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${secs % 60}s`} (usually about a minute)`;
  }
  function renderAttach() {
    $('azAttach').innerHTML = attached.map((j, i) => `<cds-dismissible-tag size="md" type="high-contrast" data-k="${i}" text="${esc(j.title)} · ${esc(j.company)}" dismiss-tooltip-label="Remove"></cds-dismissible-tag>`).join('');
    $('azAttach').hidden = !attached.length;
    // Carbon caps tag labels at 12.5rem inside the tag; show the whole job title instead.
    $('azAttach').querySelectorAll('cds-dismissible-tag').forEach(async (t) => {
      await t.updateComplete;
      if (t.shadowRoot && !t.shadowRoot.adoptedStyleSheets.includes(fullTag)) t.shadowRoot.adoptedStyleSheets = [...t.shadowRoot.adoptedStyleSheets, fullTag];
    });
  }
  function renderCompose() {
    const on = connected() && loaded;
    $('azCompose').hidden = !connected();
    const waiting = !!thread.pending;
    $('azSend').disabled = !on || waiting || busy;
    $('azInput').disabled = !on || busy;
    $('azNew').hidden = !on || !(thread.messages || []).length;
    $('azHint').textContent = waiting ? 'Azyaz is replying. You can type your next message meanwhile.' : 'Enter to send · Shift+Enter for a new line';
  }
  function renderAll() { renderMessages(); renderAttach(); renderCompose(); }

  // ---------- GitHub ----------
  async function load() {
    if (!connected()) { renderAll(); return; }
    try {
      const { json } = await apps().getFile(THREAD);
      thread = { messages: [], pending: null, ...json };
    } catch (e) {
      if (e.status !== 404) toast('error', "Couldn't load your Azyaz chat", e.status === 401 ? 'The GitHub token was rejected. Reconnect in Applications.' : String(e.message || e));
      thread = { messages: [], pending: null };
    }
    loaded = true;
    renderAll();
    if (thread.pending) startPolling();
  }
  function stopPolling() { clearInterval(pollTimer); clearInterval(tickTimer); pollTimer = tickTimer = null; }
  function startPolling() {
    stopPolling();
    tickTimer = setInterval(() => { const w = document.querySelector('#azMsgs .az-wait cds-inline-loading'); if (w) w.textContent = waitText(); }, 1000);
    pollTimer = setInterval(async () => {
      try {
        const { json } = await apps().getFile(THREAD);
        const prevLen = (thread.messages || []).length;
        thread = { messages: [], pending: null, ...json };
        if (!thread.pending) {
          stopPolling(); renderAll();
          if (!isOpen() && (thread.messages || []).length > prevLen) toast('success', 'Azyaz replied', 'Open the sidebar to read it.');
          return;
        }
      } catch { /* try again next tick */ }
      if (thread.pending && Date.now() - new Date(thread.pending.at).getTime() > GIVE_UP_MS) {
        stopPolling();
        thread.pending = null;
        thread.messages.push({ id: 'local-timeout', role: 'azyaz', error: true, at: new Date().toISOString(),
          text: `I didn't get a reply back in time. Check the [Azyaz chat runs on GitHub](https://github.com/${apps().repo()}/actions/workflows/azyaz.yml), then try again.` });
        try { await apps().updateFile(THREAD, (t) => ({ ...(t || {}), pending: null }), 'Azyaz: clear a stuck message'); } catch {}
        renderAll();
      }
    }, POLL_MS);
  }

  async function jdText(j) {
    if (!j.jd) return '';
    try {
      const r = await fetch(`data/jd/${encodeURIComponent(j.jd)}.json`);
      if (!r.ok) return '';
      const { html } = await r.json();
      const div = document.createElement('div');
      div.innerHTML = String(html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<(br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, '\n').replace(/<li[^>]*>/gi, '- ');
      return (div.textContent || '').replace(/[ \t\u00a0]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').trim().slice(0, JD_CHARS);
    } catch { return ''; }
  }

  async function send(textArg) {
    const text = (textArg ?? $('azInput').value ?? '').trim();
    if (!text || busy || thread.pending || !connected()) return;
    busy = true; renderCompose();
    const id = `u-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const at = new Date().toISOString();
    const jobs = await Promise.all(attached.map(async (j) => ({
      id: j.id, title: j.title, company: j.company, role: j.role, locations: j.locations || [], remote: !!j.remote,
      salary: j.salary || '', experience: j.exp?.text || '', posted: j.posted_at || j.first_seen || '', apply_url: j.apply_url || j.job_page || '',
      jd_text: await jdText(j),
    })));
    const msg = { id, role: 'user', text, at, ...(jobs.length ? { jobs } : {}) };
    try {
      const saved = await apps().updateFile(THREAD, (t) => {
        const cur = { messages: [], pending: null, ...(t || {}) };
        return { ...cur, messages: [...(cur.messages || []), msg].slice(-200), pending: { id, at }, updated_at: at };
      }, 'Azyaz: new message');
      thread = saved.json;
      try {
        await apps().gh('actions/workflows/azyaz.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { message_id: id } }) });
      } catch (e) {
        await apps().updateFile(THREAD, (t) => ({ ...(t || {}), pending: null }), 'Azyaz: message not sent').catch(() => {});
        thread.pending = null;
        throw Object.assign(e, { dispatch: true });
      }
      $('azInput').value = '';
      attached = [];
      startPolling();
    } catch (e) {
      const why = e.status === 404 && e.dispatch ? 'The "Azyaz chat" workflow isn\'t in your private repository yet.'
        : e.status === 403 ? 'The GitHub token needs "Contents: Read and write" and "Actions: Read and write".'
        : e.status === 401 ? 'The GitHub token was rejected. Reconnect in Applications.' : String(e.message || e);
      toast('error', "Couldn't send to Azyaz", why);
    } finally {
      busy = false; renderAll();
    }
  }

  async function newChat() {
    if (thread.pending || busy) return;
    busy = true; renderCompose();
    try {
      const saved = await apps().updateFile(THREAD, () => ({ messages: [], pending: null, updated_at: new Date().toISOString() }), 'Azyaz: new chat');
      thread = saved.json;
    } catch (e) { toast('error', "Couldn't start a new chat", String(e.message || e)); }
    busy = false; renderAll();
  }

  function toast(kind, title, subtitle) {
    const t = document.createElement('cds-toast-notification');
    t.setAttribute('kind', kind); t.setAttribute('title', title); t.setAttribute('subtitle', subtitle || ''); t.setAttribute('timeout', '7000');
    t.className = 'az-toast';
    document.body.appendChild(t);
    t.addEventListener('cds-notification-closed', () => t.remove());
  }

  // ---------- public: used by job cards and the job pop-up ----------
  window.JobzyAzyaz = {
    attach(job) {
      if (!job) return;
      if (!attached.some((j) => j.id === job.id)) {
        if (attached.length >= MAX_ATTACH) attached.shift();
        attached.push(job);
      }
      open(false);
      renderAll();
      requestAnimationFrame(() => $('azInput')?.focus());
    },
    open, close, isOpen,
  };

  document.addEventListener('DOMContentLoaded', () => {
    $('azToggle').addEventListener('click', () => (isOpen() ? close() : open()));
    $('azClose').addEventListener('click', () => { close(); $('azToggle').focus(); });
    $('azNew').addEventListener('click', newChat);
    $('azSend').addEventListener('click', () => send());
    $('azInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    });
    $('azAttach').addEventListener('cds-dismissible-tag-closed', (e) => {
      const i = Number(e.target.closest('cds-dismissible-tag')?.dataset.k);
      if (!Number.isNaN(i)) attached.splice(i, 1);
      renderAll();
    });
    $('azMsgs').addEventListener('click', (e) => {
      const s = e.target.closest('.az-sugg');
      if (s) { $('azInput').value = s.textContent.trim(); send(); return; }
      const a = e.target.closest('.az-job');
      if (a) { e.preventDefault(); window.JobzyJobs?.open(a.dataset.job); return; }
      if (e.target.closest('#azConnect') && window.matchMedia('(max-width:1056px)').matches) close();
    });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen() && document.activeElement?.closest?.('#azyaz')) { close(); $('azToggle').focus(); } });
    // Reconnecting in Applications (or a refresh of the board) makes the chat available.
    addEventListener('jobzy-apps-connected', () => { loaded = false; if (isOpen()) load(); else renderAll(); });
    if (store.get('jobzy.azyaz.open') === '1' && !window.matchMedia('(max-width:1056px)').matches) open(false);
    else renderAll();
    if (connected()) load();
  });
})();
