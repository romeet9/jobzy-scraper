// Jobzy Applications: a Kanban board over the private repository (default romeet9/jobzy-private).
// It talks to GitHub directly from this browser with a fine-grained access token that only you
// paste in (kept in this browser's storage). Nothing personal is stored in the public Jobzy site.
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };

  const COLUMNS = [
    ['drafting', 'Drafting', 'Claude is writing the answers'],
    ['review', 'To review', 'Read, edit, then approve or skip'],
    ['approved', 'Ready to apply', 'Applied with you in a quick session'],
    ['applied', 'Applied', ''],
    ['interviewing', 'Interviewing', ''],
    ['offer', 'Offer', ''],
    ['closed', 'Closed', 'Skipped or rejected'],
  ];
  const COL_OF = (status) => (['skipped', 'rejected'].includes(status) ? 'closed' : status);
  const PLATFORM = { greenhouse: 'Greenhouse', ashby: 'Ashby', lever: 'Lever', workday: 'Workday', yc: 'YC', linkedin: 'LinkedIn', other: 'Company site' };
  const PLATFORM_TAG = { greenhouse: 'green', ashby: 'purple', lever: 'teal', workday: 'cyan', yc: 'warm-gray', linkedin: 'blue', other: 'gray' };
  const fileId = (jobId) => jobId.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 90);

  const conn = { repo: store.get('jobzy.apps.repo') || 'romeet9/jobzy-private', token: store.get('jobzy.apps.token') || '' };
  let index = [];
  let current = null; // open application { app, sha }

  // ---------- GitHub ----------
  const b64decode = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), (c) => c.charCodeAt(0)));
  const b64encode = (s) => { const bytes = new TextEncoder().encode(s); let bin = ''; bytes.forEach((b) => { bin += String.fromCharCode(b); }); return btoa(bin); };
  async function gh(path, opts = {}) {
    const res = await fetch(`https://api.github.com/repos/${conn.repo}${path ? '/' + path : ''}`, {
      ...opts,
      headers: { Authorization: `Bearer ${conn.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.headers || {}) },
    });
    if (!res.ok) { const e = new Error(`GitHub ${res.status}`); e.status = res.status; throw e; }
    return res.status === 204 ? null : res.json();
  }
  async function getFile(path) {
    const r = await gh(`contents/${path}?ref=main&t=${Date.now()}`);
    return { json: JSON.parse(b64decode(r.content)), sha: r.sha };
  }
  // Read, change, write back; if the morning run changed the file meanwhile, re-read and retry once.
  async function updateFile(path, mutate, message) {
    for (let attempt = 0; attempt < 2; attempt++) {
      let cur;
      try { cur = await getFile(path); } catch (e) { if (e.status === 404) cur = { json: null, sha: undefined }; else throw e; }
      const next = mutate(cur.json);
      try {
        const r = await gh(`contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content: b64encode(JSON.stringify(next, null, 2) + '\n'), sha: cur.sha, branch: 'main' }) });
        return { json: next, sha: r.content.sha };
      } catch (e) { if (![409, 422].includes(e.status) || attempt) throw e; }
    }
  }
  const dispatch = (jobId) => gh('actions/workflows/draft.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { job_id: jobId || '' } }) });

  // ---------- UI helpers ----------
  function toast(kind, title, subtitle) {
    const t = document.createElement('cds-toast-notification');
    t.setAttribute('kind', kind); t.setAttribute('title', title); if (subtitle) t.setAttribute('subtitle', subtitle);
    t.setAttribute('timeout', '6000'); t.setAttribute('caption', new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    $('toasts').append(t);
  }
  const connected = () => !!conn.token;
  const statusLabel = (s) => (COLUMNS.find(([k]) => k === COL_OF(s)) || [, s])[1];

  // ---------- Connect ----------
  function showConnect(show) {
    $('appsConnect').hidden = !show; $('appsBoardWrap').hidden = show;
    $('appsActions').hidden = show;
  }
  function connectError(title, subtitle) {
    $('appsConnectMsg').innerHTML = title ? `<cds-inline-notification kind="error" low-contrast hide-close-button title="${esc(title)}" subtitle="${esc(subtitle || '')}"></cds-inline-notification>` : '';
  }
  async function connect() {
    const repo = $('appsRepo').value.trim(), token = $('appsToken').value.trim();
    connectError('');
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { connectError('Check the repository name', 'Use owner/name, for example romeet9/jobzy-private.'); return; }
    if (!token) { connectError('Paste your access token', 'Create a fine-grained token on GitHub using the steps above.'); return; }
    const btn = $('appsConnectBtn'); btn.disabled = true; btn.textContent = 'Connecting…';
    Object.assign(conn, { repo, token });
    try {
      await gh('');
      store.set('jobzy.apps.repo', repo); store.set('jobzy.apps.token', token);
      $('appsToken').value = '';
      toast('success', 'Connected', `Jobzy can now read and update ${repo}`);
      showConnect(false); await loadBoard(); window.Jobzy?.rerender?.(); window.dispatchEvent(new Event('jobzy-apps-connected'));
    } catch (e) {
      conn.token = '';
      if (e.status === 404) connectError(`Can't find ${repo}`, 'Either the repository doesn\'t exist yet, or the token wasn\'t given access to it. Create the private repository first, then make the token with "Only select repositories" → this repository.');
      else if (e.status === 401) connectError('GitHub rejected the token', 'Check you copied all of it and that it hasn\'t expired.');
      else if (e.status === 403) connectError('The token is missing a permission', 'Give it Contents: Read and write, and Actions: Read and write.');
      else connectError('Couldn\'t reach GitHub', `${e.message || e}. Check your internet connection and that no extension is blocking api.github.com, then try again.`);
    } finally { btn.disabled = false; btn.textContent = 'Connect'; }
  }
  function disconnect() {
    store.set('jobzy.apps.token', null); conn.token = ''; index = [];
    showConnect(true); renderBoard(); window.Jobzy?.rerender?.(); window.dispatchEvent(new Event('jobzy-apps-connected'));
    toast('info', 'Disconnected', 'The token was removed from this browser. You can also delete it on GitHub.');
  }

  // ---------- Board ----------
  async function loadBoard() {
    if (!connected()) { showConnect(true); return; }
    $('appsSub').textContent = 'Loading…';
    try { index = (await getFile('applications/index.json')).json || []; }
    catch (e) { if (e.status === 404) index = []; else { toast('error', 'Couldn\'t load applications', String(e.message)); if (e.status === 401) disconnect(); return; } }
    renderBoard();
    window.Jobzy?.rerender?.();
  }
  function renderBoard() {
    const by = Object.fromEntries(COLUMNS.map(([k]) => [k, []]));
    for (const it of index) (by[COL_OF(it.status)] || by.closed).push(it);
    const n = (k) => by[k].length;
    $('appsSub').textContent = index.length
      ? `${n('review')} to review · ${n('approved')} ready to apply · ${n('applied')} applied · ${n('interviewing')} interviewing`
      : 'No applications yet. Drafts appear here every day around 12:10 PM, or press "Draft today\'s matches".';
    $('board').innerHTML = COLUMNS.map(([k, label, hint]) => `
      <section class="col" data-col="${k}" aria-label="${esc(label)}">
        <header class="col-head"><h2>${esc(label)}</h2><cds-tag size="sm" type="gray">${n(k)}</cds-tag></header>
        ${hint ? `<p class="col-hint">${esc(hint)}</p>` : ''}
        <div class="col-body" data-drop="${k}">
          ${by[k].map(card).join('') || '<p class="col-empty">Nothing here</p>'}
        </div>
      </section>`).join('');
  }
  function card(it) {
    const exp = it.exp ? (it.exp.max ? `${it.exp.min}–${it.exp.max} yrs` : `${it.exp.min}+ yrs`) : '';
    return `<button class="kcard" draggable="true" data-app="${esc(it.id)}">
      <span class="k-co">${esc(it.company)}</span>
      <span class="k-title">${esc(it.title)}</span>
      <span class="k-tags">
        <cds-tag size="sm" type="${PLATFORM_TAG[it.platform] || 'gray'}">${esc(PLATFORM[it.platform] || it.platform)}</cds-tag>
        ${exp ? `<cds-tag size="sm" type="cool-gray">${esc(exp)}</cds-tag>` : ''}
        ${it.flags ? `<cds-tag size="sm" type="red">${it.flags} to check</cds-tag>` : ''}
      </span>
      ${it.location ? `<span class="k-meta">${esc(it.location)}</span>` : ''}
    </button>`;
  }

  // Move a card: update the application file and the index.
  async function move(id, status, note) {
    const it = index.find((x) => x.id === id); if (!it || it.status === status) return;
    const prev = it.status; it.status = status; renderBoard();
    try {
      await updateFile(`applications/${id}.json`, (a) => {
        a.status = status; a.updated_at = new Date().toISOString();
        (a.history = a.history || []).push({ at: a.updated_at, what: note || `Moved to ${statusLabel(status)}` });
        return a;
      }, `${it.company}: ${statusLabel(status)}`);
      await updateFile('applications/index.json', (idx) => (idx || []).map((x) => (x.id === id ? { ...x, status, updated_at: new Date().toISOString() } : x)), 'Update board');
    } catch (e) {
      it.status = prev; renderBoard(); toast('error', 'Couldn\'t move the card', String(e.message));
    }
  }

  // ---------- Detail (Carbon modal) ----------
  async function openApp(id) {
    const it = index.find((x) => x.id === id); if (!it) return;
    $('am-co').textContent = `${it.company} · ${PLATFORM[it.platform] || it.platform}`;
    $('am-title').textContent = it.title;
    $('am-body').innerHTML = '<cds-inline-loading status="active">Loading the application…</cds-inline-loading>';
    $('appModal').open = true;
    try {
      const { json, sha } = await getFile(`applications/${id}.json`);
      current = { app: json, sha };
      renderDetail(json);
    } catch (e) { $('am-body').innerHTML = `<cds-inline-notification kind="error" hide-close-button title="Couldn't load" subtitle="${esc(e.message)}"></cds-inline-notification>`; }
  }
  function fieldInput(f, i) {
    const label = esc(f.label) + (f.required ? '' : ' (optional)');
    const warn = f.flag ? ` warn warn-text="${esc(f.flag)}"` : '';
    const val = Array.isArray(f.answer) ? f.answer.join(', ') : (f.answer ?? '');
    if (f.type === 'file') return `<div class="q"><span class="q-label">${label}</span><p class="q-file">📎 ${esc(val || 'resume.pdf')} from your profile</p></div>`;
    if (['select', 'yesno'].includes(f.type) && f.options?.length) {
      return `<cds-dropdown class="q" data-i="${i}" title-text="${label}" value="${esc(val)}" label="Choose an option"${f.flag ? ` warn warn-text="${esc(f.flag)}"` : ''}>${f.options.map((o) => `<cds-dropdown-item value="${esc(o)}">${esc(o)}</cds-dropdown-item>`).join('')}</cds-dropdown>`;
    }
    if (f.type === 'textarea') return `<cds-textarea class="q" data-i="${i}" label="${label}" rows="6" value="${esc(val)}"${warn}></cds-textarea>`;
    return `<cds-text-input class="q" data-i="${i}" label="${label}" value="${esc(val)}"${warn}${f.type === 'multiselect' ? ` helper-text="Separate choices with commas. Options: ${esc((f.options || []).join(', '))}"` : ''}></cds-text-input>`;
  }
  function renderDetail(a) {
    const flags = (a.fields || []).filter((f) => f.flag).length;
    const links = [a.job.apply_url && `<cds-link href="${esc(a.job.apply_url)}" target="_blank">Job posting</cds-link>`, a.form?.form_url && a.form.form_url !== a.job.apply_url && `<cds-link href="${esc(a.form.form_url)}" target="_blank">Application form</cds-link>`].filter(Boolean).join(' · ');
    $('am-body').innerHTML = `
      <div class="am-top">
        <div class="tags">
          <cds-tag size="sm" type="${PLATFORM_TAG[a.platform] || 'gray'}">${esc(PLATFORM[a.platform] || a.platform)}</cds-tag>
          <cds-tag size="sm" type="gray">${esc(statusLabel(a.status))}</cds-tag>
          ${a.job.exp ? `<cds-tag size="sm" type="cool-gray">${esc(a.job.exp.max ? `${a.job.exp.min}–${a.job.exp.max} yrs` : `${a.job.exp.min}+ yrs`)}</cds-tag>` : ''}
        </div>
        <cds-dropdown id="am-move" type="inline" title-text="Move to" value="${esc(COL_OF(a.status))}">
          ${COLUMNS.map(([k, l]) => `<cds-dropdown-item value="${k}">${esc(l)}</cds-dropdown-item>`).join('')}
        </cds-dropdown>
      </div>
      <p class="am-links">${links}</p>
      ${a.notes?.fit ? `<cds-inline-notification kind="info" low-contrast hide-close-button title="Fit" subtitle="${esc(a.notes.fit)}"></cds-inline-notification>` : ''}
      ${flags ? `<cds-inline-notification kind="warning" low-contrast hide-close-button title="${flags} answer${flags > 1 ? 's' : ''} to check" subtitle="Marked below in yellow. Edit them, then approve."></cds-inline-notification>` : ''}
      ${a.form?.error ? `<cds-inline-notification kind="info" low-contrast hide-close-button title="Usual questions shown" subtitle="This company's form couldn't be read automatically, so Claude drafted the common questions. The real form may ask more."></cds-inline-notification>` : ''}
      <h3 class="am-h">Application questions (${(a.fields || []).length})</h3>
      <div class="qs">${(a.fields || []).map(fieldInput).join('')}</div>
      <h3 class="am-h">Cover note</h3>
      <cds-textarea id="am-cover" label="Use if the form has a cover letter, or for an email to the team" rows="7" value="${esc(a.notes?.cover_note || '')}"></cds-textarea>
      <h3 class="am-h">History</h3>
      <ul class="hist">${(a.history || []).slice().reverse().map((h) => `<li><span>${esc(new Date(h.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</span>${esc(h.what)}</li>`).join('')}</ul>`;
    const busy = a.status === 'drafting';
    $('am-approve').hidden = !['review', 'drafting'].includes(a.status);
    $('am-approve').disabled = busy;
    $('am-skip').hidden = !['review', 'drafting', 'approved'].includes(a.status);
  }
  // Collect edits from the form into the application.
  function collect(a) {
    document.querySelectorAll('#am-body .q[data-i]').forEach((el) => {
      const f = a.fields[Number(el.dataset.i)];
      let v = el.value ?? '';
      if (f.type === 'multiselect') v = String(v).split(',').map((s) => s.trim()).filter(Boolean);
      const before = JSON.stringify(f.answer ?? '');
      if (JSON.stringify(v) !== before) { f.answer = v; f.source = 'you'; delete f.flag; }
    });
    const cover = $('am-cover')?.value;
    if (cover != null) a.notes = { ...(a.notes || {}), cover_note: cover };
    return a;
  }
  async function saveCurrent(status, note) {
    if (!current) return false;
    const edited = collect(structuredClone(current.app));
    if (status === 'approved') {
      const missing = edited.fields.filter((f) => f.required && f.type !== 'file' && (f.answer === '' || f.answer == null || (Array.isArray(f.answer) && !f.answer.length)));
      if (missing.length) { toast('warning', 'Some required answers are empty', missing.slice(0, 3).map((f) => f.label).join(' · ')); return false; }
    }
    try {
      const res = await updateFile(`applications/${edited.id}.json`, (latest) => {
        const base = latest || edited;
        base.fields = edited.fields; base.notes = edited.notes;
        if (status) base.status = status;
        base.updated_at = new Date().toISOString();
        (base.history = base.history || []).push({ at: base.updated_at, what: note || 'Edited answers' });
        return base;
      }, `${edited.job.company}: ${note || 'edit answers'}`);
      current = { app: res.json, sha: res.sha };
      const flags = res.json.fields.filter((f) => f.flag).length;
      await updateFile('applications/index.json', (idx) => (idx || []).map((x) => (x.id === edited.id ? { ...x, status: res.json.status, flags, updated_at: res.json.updated_at } : x)), 'Update board');
      const it = index.find((x) => x.id === edited.id); if (it) Object.assign(it, { status: res.json.status, flags });
      renderBoard();
      return true;
    } catch (e) { toast('error', 'Couldn\'t save', String(e.message)); return false; }
  }

  // ---------- Events ----------
  document.addEventListener('DOMContentLoaded', () => {
    $('appsConnectBtn').addEventListener('click', connect);
    $('appsDisconnect').addEventListener('click', disconnect);
    $('appsRefresh').addEventListener('click', loadBoard);
    $('appsDraft').addEventListener('click', async () => {
      try { await dispatch(''); toast('info', 'Drafting today\'s matches', 'New cards appear in Drafting, then To review, in about 5 minutes. Press Refresh.'); }
      catch (e) { toast('error', 'Couldn\'t start drafting', e.status === 403 ? 'The token needs "Actions: Read and write".' : String(e.message)); }
    });
    $('board').addEventListener('click', (e) => { const c = e.target.closest('.kcard'); if (c) openApp(c.dataset.app); });
    // Drag and drop between columns (desktop).
    $('board').addEventListener('dragstart', (e) => { const c = e.target.closest('.kcard'); if (c) { e.dataTransfer.setData('text/plain', c.dataset.app); c.classList.add('dragging'); } });
    $('board').addEventListener('dragend', (e) => { e.target.closest?.('.kcard')?.classList.remove('dragging'); document.querySelectorAll('.col-body.over').forEach((x) => x.classList.remove('over')); });
    $('board').addEventListener('dragover', (e) => { const b = e.target.closest('.col-body'); if (b) { e.preventDefault(); b.classList.add('over'); } });
    $('board').addEventListener('dragleave', (e) => { e.target.closest?.('.col-body')?.classList.remove('over'); });
    $('board').addEventListener('drop', (e) => {
      const b = e.target.closest('.col-body'); if (!b) return; e.preventDefault(); b.classList.remove('over');
      const id = e.dataTransfer.getData('text/plain'); const col = b.dataset.drop;
      const status = col === 'closed' ? 'skipped' : col;
      if (col === 'approved' && index.find((x) => x.id === id)?.flags) { toast('warning', 'Check flagged answers first', 'Open the card to review it, then approve.'); return; }
      move(id, status);
    });
    $('am-save').addEventListener('click', async () => { if (await saveCurrent(null, 'Edited answers')) toast('success', 'Saved'); });
    $('am-approve').addEventListener('click', async () => { if (await saveCurrent('approved', 'Approved')) { $('appModal').open = false; toast('success', 'Approved', 'It\'s in Ready to apply.'); } });
    $('am-skip').addEventListener('click', async () => { if (await saveCurrent('skipped', 'Skipped')) { $('appModal').open = false; } });
    $('am-body').addEventListener('cds-dropdown-selected', async (e) => {
      if (e.target.id !== 'am-move' || !current) return;
      const col = e.detail.item.value; const status = col === 'closed' ? 'skipped' : col;
      if (await saveCurrent(status, `Moved to ${statusLabel(status)}`)) renderDetail(current.app);
    });
    // "Draft answers" buttons on job cards in the Jobs view.
    document.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-draft]'); if (!b) return;
      e.preventDefault();
      try { await dispatch(b.dataset.draft); toast('info', 'Drafting answers', 'Ready in Applications → To review in about 3 minutes.'); b.setAttribute('disabled', ''); b.textContent = 'Drafting…'; }
      catch (err) { toast('error', 'Couldn\'t start drafting', err.status === 403 ? 'The token needs "Actions: Read and write".' : String(err.message)); }
    });
    $('appsRepo').value = conn.repo;
    if (connected()) showConnect(false); else showConnect(true);
  });

  // Public: used by the Jobs view and the router.
  window.JobzyApps = {
    connected,
    // Shared with Azyaz (assets/azyaz.js): the same private repository and token.
    repo: () => conn.repo, gh, getFile, updateFile,
    statusOf: (jobId) => { const it = index.find((x) => x.id === fileId(jobId)); return it ? statusLabel(it.status) : null; },
    show: () => { if (connected() && !index.length) loadBoard(); },
    load: loadBoard,
  };
  if (connected()) document.addEventListener('DOMContentLoaded', () => loadBoard());
})();
