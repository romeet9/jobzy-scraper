// Azyaz: the job search assistant in Jobzy's right-hand sidebar.
// Messages are saved in Romeet's private repository (chat/thread.json) with the same GitHub token the
// Applications board uses; sending one starts the "Azyaz chat" workflow there, where Claude runs on his
// subscription, writes a reply into the same file, and this sidebar picks it up (about a minute).
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
  const THREAD = 'chat/thread.json';
  const POLL_MS = 3000, GIVE_UP_MS = 8 * 60 * 1000, MAX_ATTACH = 5, JD_CHARS = 15000;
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

  const AVATAR = (size) => `<span class="az-avatar${size ? ' ' + size : ''}" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 32 32"><path d="M16,31c-1.6543,0-3-1.3457-3-3,0-1.3037.8359-2.416,2-2.8291v-4.6104c-.1479-.0859-.2876-.1914-.4141-.3184l-.7012-.7012-3.1738,3.1748c.1855.3896.2891.8252.2891,1.2842,0,1.6543-1.3457,3-3,3s-3-1.3457-3-3,1.3457-3,3-3c.4658,0,.9072.1064,1.3008.2969l3.1694-3.1699-.7129-.7129c-.1265-.126-.2324-.2656-.3179-.4141h-4.6108c-.4126,1.1641-1.5249,2-2.8286,2-1.6543,0-3-1.3457-3-3s1.3457-3,3-3c1.3037,0,2.416.8359,2.8286,2h4.6104c.0859-.1479.1919-.2876.3184-.4141l.7061-.7061-3.1719-3.1724c-.3916.1875-.8296.2925-1.2915.2925-1.6543,0-3-1.3457-3-3s1.3457-3,3-3,3,1.3457,3,3c0,.4629-.1055.9019-.2935,1.2939l3.1709,3.1719.7085-.7085c.1265-.1265.2661-.2324.4141-.3184v-4.6104c-1.1641-.4126-2-1.5249-2-2.8286,0-1.6543,1.3457-3,3-3s3,1.3457,3,3c0,1.3037-.8359,2.416-2,2.8286v4.6104c.1484.0859.2871.1919.4141.3184l.7129.7129,3.1699-3.1694c-.1904-.3936-.2969-.835-.2969-1.3008,0-1.6543,1.3457-3,3-3s3,1.3457,3,3-1.3457,3-3,3c-.459,0-.8945-.1035-1.2842-.2891l-3.1748,3.1738.7012.7012c.127.1265.2324.2661.3184.4141h4.6104c.4131-1.1641,1.5254-2,2.8291-2,1.6543,0,3,1.3457,3,3s-1.3457,3-3,3c-1.3037,0-2.416-.8359-2.8291-2h-4.6104c-.0859.1484-.1914.2871-.3184.4141l-.708.708,3.1719,3.1719c.3916-.1885.8311-.2939,1.2939-.2939,1.6543,0,3,1.3457,3,3s-1.3457,3-3,3-3-1.3457-3-3c0-.4619.1045-.9004.292-1.291l-3.1719-3.1729-.7061.7061c-.127.127-.2656.2324-.4141.3184v4.6104c1.1641.4131,2,1.5254,2,2.8291,0,1.6543-1.3457,3-3,3ZM16,27c-.5513,0-1,.4482-1,1s.4487,1,1,1,1-.4482,1-1-.4487-1-1-1ZM24,23c-.5518,0-1,.4482-1,1s.4482,1,1,1,1-.4482,1-1-.4482-1-1-1ZM8,23c-.5513,0-1,.4482-1,1s.4487,1,1,1,1-.4482,1-1-.4487-1-1-1ZM16,13.1714l-2.8286,2.8286,2.8286,2.8281,2.8281-2.8281-2.8281-2.8286ZM28,15c-.5518,0-1,.4487-1,1s.4482,1,1,1,1-.4487,1-1-.4482-1-1-1ZM4,15c-.5513,0-1,.4487-1,1s.4487,1,1,1,1-.4487,1-1-.4487-1-1-1ZM24,7c-.5518,0-1,.4487-1,1s.4482,1,1,1,1-.4487,1-1-.4482-1-1-1ZM8,7c-.5513,0-1,.4487-1,1s.4487,1,1,1,1-.4487,1-1-.4487-1-1-1ZM16,3c-.5513,0-1,.4487-1,1s.4487,1,1,1,1-.4487,1-1-.4487-1-1-1Z"/></svg></span>`;
  const ARROW = '<svg width="16" height="16" viewBox="0 0 32 32" aria-hidden="true"><path d="M18 6L16.57 7.39 24.15 15 4 15 4 17 24.15 17 16.57 24.57 18 26 28 16 18 6z"/></svg>';
  // Thinking trail icons (Carbon): workflow step, reading, searching, writing, thinking.
  const TRAIL_ICON = {
    step: '<svg width="16" height="16" viewBox="0 0 32 32" aria-hidden="true"><path d="M16,7h0a7.66,7.66,0,0,1,1.51.15,8,8,0,0,1,6.35,6.34l.26,1.35,1.35.24a5.5,5.5,0,0,1-1,10.92H7.5a5.5,5.5,0,0,1-1-10.92l1.34-.24.26-1.35A8,8,0,0,1,16,7m0-2a10,10,0,0,0-9.83,8.12A7.5,7.5,0,0,0,7.49,28h17a7.5,7.5,0,0,0,1.32-14.88,10,10,0,0,0-7.94-7.94A10.27,10.27,0,0,0,16,5Z"/></svg>',
    read: '<svg width="16" height="16" viewBox="0 0 32 32" aria-hidden="true"><path d="M25.7,9.3l-7-7C18.5,2.1,18.3,2,18,2H8C6.9,2,6,2.9,6,4v24c0,1.1,0.9,2,2,2h16c1.1,0,2-0.9,2-2V10C26,9.7,25.9,9.5,25.7,9.3	z M18,4.4l5.6,5.6H18V4.4z M24,28H8V4h8v6c0,1.1,0.9,2,2,2h6V28z"/><path d="M10 22H22V24H10z"/><path d="M10 16H22V18H10z"/></svg>',
    search: '<svg width="16" height="16" viewBox="0 0 32 32" aria-hidden="true"><path d="M29,27.5859l-7.5521-7.5521a11.0177,11.0177,0,1,0-1.4141,1.4141L27.5859,29ZM4,13a9,9,0,1,1,9,9A9.01,9.01,0,0,1,4,13Z"/></svg>',
    write: '<svg width="16" height="16" viewBox="0 0 32 32" aria-hidden="true"><path d="M2 26H30V28H2z"/><path d="M25.4,9c0.8-0.8,0.8-2,0-2.8c0,0,0,0,0,0l-3.6-3.6c-0.8-0.8-2-0.8-2.8,0c0,0,0,0,0,0l-15,15V24h6.4L25.4,9z M20.4,4L24,7.6	l-3,3L17.4,7L20.4,4z M6,22v-3.6l10-10l3.6,3.6l-10,10H6z"/></svg>',
    thought: '<svg width="16" height="16" viewBox="0 0 32 32" aria-hidden="true"><path d="M11 24H21V26H11z"/><path d="M13 28H19V30H13z"/><path d="M16,2A10,10,0,0,0,6,12a9.19,9.19,0,0,0,3.46,7.62c1,.93,1.54,1.46,1.54,2.38h2c0-1.84-1.11-2.87-2.19-3.86A7.2,7.2,0,0,1,8,12a8,8,0,0,1,16,0,7.2,7.2,0,0,1-2.82,6.14c-1.07,1-2.18,2-2.18,3.86h2c0-.92.53-1.45,1.54-2.39A9.18,9.18,0,0,0,26,12,10,10,0,0,0,16,2Z"/></svg>',
    done: '<svg width="16" height="16" viewBox="0 0 32 32" aria-hidden="true"><path d="M14 21.414 9 16.413 10.413 15 14 18.586 21.585 11 23 12.415 14 21.414z"/><path d="M16,2A14,14,0,1,0,30,16,14,14,0,0,0,16,2Zm0,26A12,12,0,1,1,28,16,12,12,0,0,1,16,28Z"/></svg>',
  };
  const MIN_W = 320, DEF_W = 400;
  let live = { id: null, items: [] }; // live thinking trail for the pending message
  let sendingId = null, stopRequested = null;
  const failed = new Map(); // message id -> { text, jobs } kept for Retry
  const BTN_SEND = '<svg slot="icon" width="16" height="16" viewBox="0 0 32 32" aria-hidden="true"><path d="M27.45,15.11l-22-11a1,1,0,0,0-1.08.12,1,1,0,0,0-.33,1L6.69,15H18v2H6.69L4,26.74A1,1,0,0,0,5,28a1,1,0,0,0,.45-.11l22-11a1,1,0,0,0,0-1.78Z"/></svg><span slot="tooltip-content">Send</span>';
  const BTN_STOP = '<svg slot="icon" width="16" height="16" viewBox="0 0 32 32" aria-hidden="true"><path d="M16,2A14,14,0,1,0,30,16,14,14,0,0,0,16,2Zm6,18a2,2,0,0,1-2,2H12a2,2,0,0,1-2-2V12a2,2,0,0,1,2-2h8a2,2,0,0,1,2,2Z"/></svg><span slot="tooltip-content">Stop Azyaz</span>';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const kfmt = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(n >= 1e5 ? 0 : 1)}k` : String(n || 0));
  const maxW = () => Math.max(MIN_W, Math.min(840, Math.round(innerWidth * 0.6)));
  const apps = () => window.JobzyApps;
  const connected = () => !!apps()?.connected();

  // ---------- open / close ----------
  const isOpen = () => document.body.classList.contains('az-open');
  function open(focus = true) {
    requestAnimationFrame(() => { styleInput(); });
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
      box.innerHTML = `<div class="az-empty">${AVATAR('lg')}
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
      parts.push(`<div class="az-empty">${AVATAR('lg')}
        <p class="az-empty-title">Hi Romeet, I'm Azyaz.</p>
        <p class="az-empty-sub">Ask me about today's jobs across every board, your applications, or a role you send me with "Send to Azyaz". Replies take about a minute.</p>
        <div class="az-suggest">${SUGGESTIONS.map((s) => `<button type="button" class="az-sugg"><span>${esc(s)}</span>${ARROW}</button>`).join('')}</div>
      </div>`);
    }
    for (const m of msgs) {
      if (m.role === 'user') {
        const meta = m.failed ? `<span class="az-time az-failed">Not sent · <button type="button" class="az-retry" data-id="${esc(m.id)}">Retry</button></span>`
          : m.sending ? '<span class="az-time">Sending…</span>' : `<span class="az-time">${when(m.at)}</span>`;
        parts.push(`<div class="az-msg az-me${m.failed ? ' az-me-failed' : ''}"><div class="az-bubble">${esc(m.text).replace(/\n/g, '<br>')}</div>
          ${m.jobs?.length ? `<div class="az-jobs">${m.jobs.map(jobChip).join('')}</div>` : ''}${meta}</div>`);
      } else {
        const trail = Array.isArray(m.trail) && m.trail.length ? `<details class="az-trail"><summary><svg class="az-chev" width="16" height="16" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 22 6 12 7.4 10.6 16 19.2 24.6 10.6 26 12z"/></svg><span>Show thinking · ${m.trail.length} step${m.trail.length === 1 ? '' : 's'}${m.took_s ? ` · ${m.took_s}s` : ''}</span></summary>${trailList(m.trail, false)}</details>` : '';
        parts.push(`<div class="az-msg az-bot${m.error ? ' az-err' : ''}${m.stopped ? ' az-stopped' : ''}">${AVATAR('sm')}<span class="az-name">Azyaz</span>
          ${trail}<div class="az-text">${md(m.text)}</div><span class="az-time">${when(m.at)}${m.usage?.total ? ` · ${kfmt(m.usage.total)} tokens` : ''}</span></div>`);
      }
    }
    if (thread.pending) {
      const items = live.id === thread.pending.id && live.items.length ? live.items : [{ kind: 'step', text: 'Waiting for GitHub to start the run' }];
      parts.push(`<div class="az-msg az-bot az-wait">${AVATAR('sm')}<span class="az-name">Azyaz</span>
        <div class="az-trail az-trail-live"><p class="az-trail-head"><span class="az-wait-text">${waitText()}</span></p>${trailList(items, true)}</div></div>`);
    }
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    const open = [...box.querySelectorAll('details.az-trail')].map((d) => d.open);
    box.innerHTML = parts.join('');
    box.querySelectorAll('details.az-trail').forEach((d, i) => { if (open[i]) d.open = true; });
    if (atBottom || !renderMessages.done) box.scrollTop = box.scrollHeight;
    renderMessages.done = true;
  }
  function trailIcon(it) {
    if (it.kind === 'thought' || it.kind === 'note') return TRAIL_ICON.thought;
    if (it.kind === 'step') return /^Done/.test(it.text) ? TRAIL_ICON.done : TRAIL_ICON.step;
    if (/^Searching|^Looking/.test(it.text)) return TRAIL_ICON.search;
    if (/^Writing|^Updating/.test(it.text)) return TRAIL_ICON.write;
    return TRAIL_ICON.read;
  }
  function trailList(items, liveLast) {
    return `<ol class="az-trail-list">${items.map((it, i) => {
      const last = liveLast && i === items.length - 1;
      const cls = it.kind === 'thought' || it.kind === 'note' ? ' az-tr-thought' : '';
      if (last) return `<li class="az-tr az-tr-now${cls}"><cds-inline-loading status="active">${esc(it.text)}</cds-inline-loading></li>`;
      return `<li class="az-tr${cls}">${trailIcon(it)}<span>${esc(it.text)}</span></li>`;
    }).join('')}</ol>`;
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
    const btn = $('azSend'), mode = waiting ? 'stop' : 'send';
    if (btn.dataset.mode !== mode) { btn.dataset.mode = mode; btn.innerHTML = waiting ? BTN_STOP : BTN_SEND; btn.setAttribute('kind', waiting ? 'secondary' : 'primary'); }
    btn.disabled = !on || busy;
    $('azInput').disabled = !on || busy;
    $('azNew').hidden = !on || !(thread.messages || []).length;
    $('azHint').textContent = waiting ? 'Azyaz is replying · Stop cancels the run on GitHub' : 'Enter to send · Shift+Enter for a new line';
  }
  function renderAll() { renderMessages(); renderAttach(); renderCompose(); }

  // ---------- AI settings: subscription, Anthropic API key, or a custom endpoint ----------
  // Non-secret choices go to ai.json in the private repository. The key is encrypted here with the
  // repository's public key (libsodium sealed box) and saved as the Actions secret JOBZY_API_KEY.
  const AI = 'ai.json', SECRET = 'JOBZY_API_KEY';
  let aiHasKey = false;
  const aiMsg = (kind, title, sub) => { $('aiMsg').innerHTML = title ? `<cds-inline-notification kind="${kind}" low-contrast hide-close-button title="${esc(title)}" subtitle="${esc(sub || '')}"></cds-inline-notification>` : ''; };
  function aiShowFields() {
    const v = $('aiProvider').value;
    $('aiFields').hidden = v === 'subscription';
    $('aiBaseUrl').hidden = v !== 'custom';
    $('aiKey').setAttribute('placeholder', aiHasKey ? 'A key is saved. Paste a new one to replace it.' : 'Paste your key');
    $('aiRemove').hidden = !aiHasKey;
  }
  async function openAi() {
    if (!connected()) { toast('info', 'Connect GitHub first', 'Open Applications and connect your private repository.'); return; }
    aiMsg(); $('aiKey').value = '';
    let cfg = {};
    try { cfg = (await apps().getFile(AI)).json || {}; } catch { /* not set yet: subscription */ }
    try { await apps().gh(`actions/secrets/${SECRET}`); aiHasKey = true; }
    catch (e) { aiHasKey = false; if (e.status === 403) aiMsg('warning', 'Your GitHub token can\'t see secrets', 'To save a key, give the token "Secrets: Read and write" on your private repository.'); }
    $('aiProvider').value = cfg.provider || 'subscription';
    $('aiProvider').querySelectorAll('cds-radio-button').forEach((r) => { r.checked = r.value === $('aiProvider').value; });
    $('aiBaseUrl').value = cfg.base_url || ''; $('aiModel').value = cfg.model || '';
    aiShowFields();
    $('aiModal').open = true;
  }
  let sealLoaded = null;
  const loadSeal = () => sealLoaded || (sealLoaded = new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'assets/vendor/sealedbox.js?v=1'; sc.onload = ok; sc.onerror = no; document.head.append(sc); }));
  async function saveSecret(value) {
    await loadSeal();
    const pk = await apps().gh('actions/secrets/public-key');
    const raw = Uint8Array.from(atob(pk.key), (c) => c.charCodeAt(0));
    const sealed = window.sealedBox(new TextEncoder().encode(value), raw);
    let bin = ''; sealed.forEach((b) => { bin += String.fromCharCode(b); });
    await apps().gh(`actions/secrets/${SECRET}`, { method: 'PUT', body: JSON.stringify({ encrypted_value: btoa(bin), key_id: pk.key_id }) });
  }
  async function saveAi() {
    const provider = $('aiProvider').value;
    const key = ($('aiKey').value || '').trim();
    const base = ($('aiBaseUrl').value || '').trim().replace(/\/+$/, '');
    const model = ($('aiModel').value || '').trim();
    if (provider !== 'subscription' && !key && !aiHasKey) { aiMsg('error', 'Add an API key', 'Paste the key this option should use.'); return; }
    if (provider === 'custom' && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(base)) { aiMsg('error', 'Check the base URL', 'Use a full https:// address.'); return; }
    if (model && !/^[\w.:@\/-]{2,100}$/.test(model)) { aiMsg('error', 'Check the model name', 'Letters, numbers, dots, dashes and colons only.'); return; }
    const btn = $('aiSave'); btn.disabled = true;
    try {
      if (key) { await saveSecret(key); aiHasKey = true; $('aiKey').value = ''; }
      await apps().updateFile(AI, () => ({ provider, base_url: provider === 'custom' ? base : '', model: provider === 'subscription' ? '' : model, updated_at: new Date().toISOString() }), 'AI settings');
      $('aiModal').open = false;
      toast('success', 'AI settings saved', provider === 'subscription' ? 'Azyaz and drafting use your Claude subscription.' : `Azyaz and drafting use your ${provider === 'custom' ? 'custom endpoint' : 'API key'} from the next run.`);
    } catch (e) {
      aiMsg('error', "Couldn't save", e.status === 403 || e.status === 404 ? 'Your GitHub token needs "Secrets: Read and write" (for the key) and "Contents: Read and write".' : "GitHub didn't respond. Try again in a moment.");
    } finally { btn.disabled = false; }
  }
  async function removeKey() {
    try {
      await apps().gh(`actions/secrets/${SECRET}`, { method: 'DELETE' });
      aiHasKey = false;
      await apps().updateFile(AI, (c) => ({ ...(c || {}), provider: 'subscription', base_url: '', model: '', updated_at: new Date().toISOString() }), 'AI settings: back to the subscription');
      $('aiProvider').value = 'subscription'; $('aiProvider').querySelectorAll('cds-radio-button').forEach((r) => { r.checked = r.value === 'subscription'; });
      aiShowFields(); aiMsg('success', 'Key removed', 'Back on your Claude subscription.');
    } catch (e) { aiMsg('error', "Couldn't remove the key", e.status === 403 ? 'Your GitHub token needs "Secrets: Read and write".' : "GitHub didn't respond. Try again in a moment."); }
  }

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
  function startTicker() {
    clearInterval(tickTimer);
    tickTimer = setInterval(() => { const w = document.querySelector('#azMsgs .az-wait-text'); if (w) w.textContent = waitText(); }, 1000);
  }
  function startPolling() {
    stopPolling();
    startTicker();
    pollTimer = setInterval(async () => {
      try {
        if (thread.pending) {
          const r = await apps().gh(`contents/chat/progress.json?ref=azyaz-progress&t=${Date.now()}`).catch(() => null);
          if (r?.content) {
            const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(r.content.replace(/\n/g, '')), (c) => c.charCodeAt(0))));
            if (p.message_id === thread.pending.id && (p.items || []).length !== live.items.length) {
              live = { id: p.message_id, items: (p.items || []).filter((i) => i.text) };
              if (isOpen()) renderMessages();
            }
          }
        }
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

  // Send: the message shows at once; saving it and starting the GitHub run happen in the background.
  async function send(textArg, retryOf) {
    const text = (textArg ?? $('azInput').value ?? '').trim();
    if (!text || thread.pending || !connected() || !loaded) return;
    const id = `u-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const at = new Date().toISOString();
    const prev = retryOf ? failed.get(retryOf) : null;
    const jobsSrc = prev ? [] : attached.slice();
    if (retryOf) { thread.messages = thread.messages.filter((m) => m.id !== retryOf); failed.delete(retryOf); }
    const shown = { id, role: 'user', text, at, sending: true,
      jobs: prev ? prev.jobs.map(({ id: jid, title, company }) => ({ id: jid, title, company })) : jobsSrc.map(({ id: jid, title, company }) => ({ id: jid, title, company })) };
    if (!shown.jobs.length) delete shown.jobs;
    thread.messages = [...(thread.messages || []), shown];
    thread.pending = { id, at };
    live = { id, items: [{ kind: 'step', text: 'Sending to GitHub' }] };
    sendingId = id; stopRequested = null;
    if (textArg == null) { $('azInput').value = ''; $('azInput').updateComplete?.then(() => requestAnimationFrame(grow)); }
    attached = [];
    renderAll(); startTicker();
    let jobs = [];
    try {
      jobs = prev ? prev.jobs : await Promise.all(jobsSrc.map(async (j) => ({
        id: j.id, title: j.title, company: j.company, role: j.role, locations: j.locations || [], remote: !!j.remote,
        salary: j.salary || '', experience: j.exp?.text || '', posted: j.posted_at || j.first_seen || '', apply_url: j.apply_url || j.job_page || '',
        jd_text: await jdText(j),
      })));
      const msg = { id, role: 'user', text, at, ...(jobs.length ? { jobs } : {}) };
      await apps().updateFile(THREAD, (t) => {
        const cur = { messages: [], pending: null, ...(t || {}) };
        return { ...cur, messages: [...(cur.messages || []).filter((m) => m.id !== id), msg].slice(-200), pending: { id, at }, updated_at: at };
      }, 'Azyaz: new message');
      shown.sending = false;
      if (stopRequested === id) { await apps().updateFile(THREAD, (t) => ({ ...(t || {}), pending: null }), 'Azyaz: stopped').catch(() => {}); return; }
      try {
        await apps().gh('actions/workflows/azyaz.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { message_id: id } }) });
      } catch (e) {
        // Not started: take the message back out so the saved chat stays clean, and offer Retry here.
        await apps().updateFile(THREAD, (t) => ({ ...(t || {}), pending: null, messages: ((t || {}).messages || []).filter((m) => m.id !== id) }), 'Azyaz: message not sent').catch(() => {});
        throw Object.assign(e, { dispatch: true });
      }
      if (live.id === id) live.items = [{ kind: 'step', text: 'Waiting for GitHub to start the run' }];
      renderMessages();
      startPolling();
    } catch (e) {
      if (stopRequested === id) return;
      stopPolling();
      thread.pending = null; live = { id: null, items: [] };
      shown.sending = false; shown.failed = true;
      failed.set(id, { text, jobs });
      const why = e.status === 404 && e.dispatch ? 'The "Azyaz chat" workflow isn\'t in your private repository yet.'
        : e.status === 403 ? 'The GitHub token needs "Contents: Read and write" and "Actions: Read and write".'
        : e.status === 401 ? 'The GitHub token was rejected. Reconnect in Applications.'
        : e.status >= 500 || !e.status ? "GitHub didn't respond. Press Retry in a moment." : String(e.message || e);
      toast('error', "Couldn't send to Azyaz", why);
      renderAll();
    } finally {
      if (sendingId === id) sendingId = null;
    }
  }

  // Stop: cancels the GitHub run for the message Azyaz is working on (a run can't be paused, only stopped).
  async function stop() {
    if (!thread.pending) return;
    const pid = thread.pending.id, since = new Date(thread.pending.at).getTime() - 60000;
    stopRequested = pid;
    stopPolling();
    const note = { id: `a-stop-${Date.now().toString(36)}`, role: 'azyaz', reply_to: pid, at: new Date().toISOString(), stopped: true, text: 'Stopped.',
      ...(live.id === pid && live.items.length > 1 ? { trail: live.items.map(({ kind, text }) => ({ kind, text })) } : {}) };
    thread.pending = null; thread.messages = [...thread.messages, note];
    live = { id: null, items: [] };
    renderAll();
    if (sendingId === pid) return; // send() sees stopRequested and doesn't start the run
    apps().updateFile(THREAD, (t) => ({ ...(t || {}), pending: null, messages: [...((t || {}).messages || []).filter((m) => m.id !== note.id), note].slice(-200) }), 'Azyaz: stopped').catch(() => {});
    // The run may take a few seconds to appear, so look again shortly after.
    for (const wait of [0, 3000, 8000]) {
      await sleep(wait);
      try {
        const r = await apps().gh('actions/workflows/azyaz.yml/runs?per_page=5&event=workflow_dispatch');
        for (const run of r?.workflow_runs || []) {
          if (['queued', 'in_progress', 'waiting', 'requested', 'pending'].includes(run.status) && new Date(run.created_at).getTime() >= since) {
            await apps().gh(`actions/runs/${run.id}/cancel`, { method: 'POST' }).catch(() => {});
          }
        }
      } catch { /* keep trying */ }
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

  // ---------- composer: Carbon text area inside one field box, growing with the text ----------
  const inputSheet = new CSSStyleSheet();
  inputSheet.replaceSync(`
    .cds--text-area{resize:none;background:transparent;border:0;border-block-end:0;outline:none!important;box-shadow:none;
      padding:12px 16px 4px;min-block-size:0;block-size:auto;max-block-size:200px;overflow-y:auto;font-size:14px;line-height:20px}
    .cds--text-area__wrapper,.cds--text-area__label-wrapper{inline-size:100%}
    .cds--text-area__label-wrapper{display:none}`);
  const inner = () => $('azInput').shadowRoot?.querySelector('textarea');
  function grow() {
    const t = inner(); if (!t) return;
    t.style.height = 'auto';
    t.style.height = `${Math.min(200, t.scrollHeight)}px`;
  }
  async function styleInput() {
    await customElements.whenDefined('cds-textarea'); await $('azInput').updateComplete;
    const sr = $('azInput').shadowRoot;
    if (sr && !sr.adoptedStyleSheets.includes(inputSheet)) sr.adoptedStyleSheets = [...sr.adoptedStyleSheets, inputSheet];
    grow();
  }

  // ---------- width: drag the left edge (desktop) ----------
  let width = Math.min(maxW(), Math.max(MIN_W, Number(store.get('jobzy.azyaz.w')) || DEF_W));
  function setWidth(w, save = true) {
    width = Math.min(maxW(), Math.max(MIN_W, Math.round(w)));
    document.body.style.setProperty('--az-panel', `${width}px`);
    const r = $('azResizer');
    if (r) { r.setAttribute('aria-valuenow', String(width)); r.setAttribute('aria-valuemin', String(MIN_W)); r.setAttribute('aria-valuemax', String(maxW())); }
    if (save) store.set('jobzy.azyaz.w', String(width));
    window.dispatchEvent(new Event('resize'));
  }
  function wireResizer() {
    const r = $('azResizer'); let startX = 0, startW = 0;
    r.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault(); startX = e.clientX; startW = width;
      r.setPointerCapture(e.pointerId); r.classList.add('dragging'); document.body.classList.add('az-resizing');
    });
    r.addEventListener('pointermove', (e) => { if (r.hasPointerCapture(e.pointerId)) setWidth(startW + (startX - e.clientX), false); });
    const end = () => { r.classList.remove('dragging'); document.body.classList.remove('az-resizing'); store.set('jobzy.azyaz.w', String(width)); };
    r.addEventListener('pointerup', end); r.addEventListener('pointercancel', end); r.addEventListener('lostpointercapture', end);
    r.addEventListener('dblclick', () => setWidth(DEF_W));
    r.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 64 : 16;
      if (e.key === 'ArrowLeft') setWidth(width + step);
      else if (e.key === 'ArrowRight') setWidth(width - step);
      else if (e.key === 'Home') setWidth(MIN_W);
      else if (e.key === 'End') setWidth(maxW());
      else return;
      e.preventDefault();
    });
    let last = innerWidth;
    addEventListener('resize', () => { if (innerWidth !== last) { last = innerWidth; setWidth(width, false); } });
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
    $('azSettings').addEventListener('click', openAi);
    $('aiProvider').addEventListener('cds-radio-button-group-changed', aiShowFields);
    $('aiSave').addEventListener('click', saveAi);
    $('aiCancel').addEventListener('click', () => { $('aiModal').open = false; });
    $('aiRemove').addEventListener('click', removeKey);
    $('azSend').addEventListener('click', () => (thread.pending ? stop() : send()));
    setWidth(width, false); wireResizer(); styleInput();
    $('azInput').addEventListener('input', grow);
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
      if (s) { send(s.textContent.trim()); return; }
      const rt = e.target.closest('.az-retry');
      if (rt) { const f = failed.get(rt.dataset.id); if (f) send(f.text, rt.dataset.id); return; }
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
