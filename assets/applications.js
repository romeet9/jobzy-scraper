// Jobzy Applications: a table over the private repository (default romeet9/jobzy-private).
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
  // Every status the table's dropdown can set, in pipeline order.
  const STATUSES = [
    ['drafting', 'Drafting'], ['review', 'To review'], ['approved', 'Ready to apply'], ['applied', 'Applied'],
    ['interviewing', 'Interviewing'], ['offer', 'Offer'], ['skipped', 'Skipped'], ['rejected', 'Rejected'],
  ];
  const ORDER = Object.fromEntries(STATUSES.map(([k], i) => [k, i]));
  let filter = 'all';
  const selected = new Set(); // application ids ticked in the table
  const TRASH = (size = 16) => `<svg slot="icon" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><path d="M12 12H14V24H12z"/><path d="M18 12H20V24H18z"/><path d="M4,6V8H6V28a2,2,0,0,0,2,2H24a2,2,0,0,0,2-2V8h2V6ZM8,28V8H24V28Z"/><path d="M12 2H20V4H12z"/></svg>`;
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
    const text = res.status === 204 ? '' : await res.text(); // some answers (a saved secret: 201) have no body
    return text ? JSON.parse(text) : null;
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
  const statusLabel = (s) => (STATUSES.find(([k]) => k === s) || COLUMNS.find(([k]) => k === COL_OF(s)) || [, s])[1];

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
    const n = (k) => index.filter((x) => x.status === k).length;
    $('appsSub').textContent = index.length
      ? `${n('drafting')} drafting · ${n('review')} to review · ${n('approved')} ready to apply · ${n('applied')} applied · ${n('interviewing')} interviewing`
      : 'No applications yet. Drafts appear here every day around 12:10 PM, or press "Draft today\'s matches".';
    const f = $('appsFilter');
    f.innerHTML = [['all', `All (${index.length})`], ['open', `Open (${index.filter((x) => !['skipped', 'rejected'].includes(x.status)).length})`], ...STATUSES.map(([k, l]) => [k, `${l} (${n(k)})`])]
      .map(([k, l]) => `<cds-select-item value="${k}"${k === filter ? ' selected' : ''}>${esc(l)}</cds-select-item>`).join('');
    f.value = filter;
    const rows = index
      .filter((x) => filter === 'all' || (filter === 'open' ? !['skipped', 'rejected'].includes(x.status) : x.status === filter))
      .sort((a, b) => (ORDER[a.status] ?? 99) - (ORDER[b.status] ?? 99) || String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
    $('board').innerHTML = rows.length ? `
      <table class="atable">
        <thead><tr><th scope="col" class="c-check"><cds-checkbox class="pick-all" hide-label${rows.length && rows.every((r) => selected.has(r.id)) ? ' checked' : rows.some((r) => selected.has(r.id)) ? ' indeterminate' : ''}>Select all shown</cds-checkbox></th><th scope="col">Role</th><th scope="col" class="c-status">Status</th><th scope="col">Applies through</th><th scope="col" class="c-loc">Location</th><th scope="col">Experience</th><th scope="col">Checks</th><th scope="col" class="c-upd">Updated</th><th scope="col" class="c-del" aria-label="Delete"></th></tr></thead>
        <tbody>${rows.map(row).join('')}</tbody>
      </table>` : `<p class="atable-empty">${index.length ? 'Nothing with this status.' : 'No applications yet.'}</p>`;
    renderBatch();
  }
  function renderBatch() {
    for (const id of [...selected]) if (!index.some((x) => x.id === id)) selected.delete(id);
    const n = selected.size;
    $('appsBatch').hidden = !n;
    $('appsBatchCount').textContent = `${n} selected`;
  }
  function syncChecks() {
    const boxes = [...document.querySelectorAll('#board cds-checkbox.pick')];
    boxes.forEach((b) => { const on = selected.has(b.dataset.app); b.checked = on; b.closest('tr').classList.toggle('sel', on); });
    const all = document.querySelector('#board cds-checkbox.pick-all');
    if (all) { const k = boxes.filter((b) => b.checked).length; all.checked = !!boxes.length && k === boxes.length; all.indeterminate = k > 0 && k < boxes.length; }
    renderBatch();
  }

  // ---------- Delete (one commit for any number of applications) ----------
  let pendingDelete = [];
  function askDelete(ids) {
    pendingDelete = ids.filter((id) => index.some((x) => x.id === id));
    if (!pendingDelete.length) return;
    const one = pendingDelete.length === 1 ? index.find((x) => x.id === pendingDelete[0]) : null;
    $('delHeading').textContent = one ? `Delete ${one.title} at ${one.company}?` : `Delete ${pendingDelete.length} applications?`;
    $('delBody').textContent = `This removes ${one ? 'its' : 'their'} drafted answers, cover note and tailored resume from your private repository. Jobzy won't draft ${one ? 'this role' : 'these roles'} again by itself; "Draft answers" on a job still works. GitHub keeps the old files in the repository's history.`;
    $('delConfirm').textContent = pendingDelete.length === 1 ? 'Delete' : `Delete ${pendingDelete.length}`;
    $('delModal').open = true;
  }
  async function deleteApps(ids) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const ref = await gh('git/ref/heads/main');
      const base = await gh(`git/commits/${ref.object.sha}`);
      const tree = await gh(`git/trees/${base.tree.sha}?recursive=1`);
      const doomed = tree.tree.filter((t) => t.type === 'blob' && ids.some((id) =>
        t.path === `applications/${id}.json` || t.path === `resumes/${id}.json` || t.path.startsWith(`resumes/${id}/`)));
      const idx = (await getFile('applications/index.json')).json || [];
      let gone = [];
      try { gone = (await getFile('deleted.json')).json || []; } catch (e) { if (e.status !== 404) throw e; }
      const entries = [
        ...doomed.map((t) => ({ path: t.path, mode: '100644', type: 'blob', sha: null })),
        { path: 'applications/index.json', mode: '100644', type: 'blob', content: JSON.stringify(idx.filter((x) => !ids.includes(x.id)), null, 2) + '\n' },
        { path: 'deleted.json', mode: '100644', type: 'blob', content: JSON.stringify([...new Set([...gone, ...ids])], null, 2) + '\n' },
      ];
      const t = await gh('git/trees', { method: 'POST', body: JSON.stringify({ base_tree: base.tree.sha, tree: entries }) });
      const names = ids.map((id) => index.find((x) => x.id === id)?.company || id);
      const c = await gh('git/commits', { method: 'POST', body: JSON.stringify({ message: `Delete ${ids.length === 1 ? 'application' : `${ids.length} applications`}: ${names.slice(0, 5).join(', ')}${names.length > 5 ? '…' : ''}`, tree: t.sha, parents: [ref.object.sha] }) });
      try { await gh('git/refs/heads/main', { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) }); return; }
      catch (e) { if (e.status !== 422 || attempt) throw e; } // the branch moved meanwhile: start again on top of it
    }
  }
  async function confirmDelete() {
    const ids = pendingDelete; if (!ids.length) return;
    const btn = $('delConfirm'); btn.disabled = true;
    const before = index.slice();
    try {
      await deleteApps(ids);
      index = index.filter((x) => !ids.includes(x.id)); ids.forEach((id) => selected.delete(id));
      $('delModal').open = false;
      if (current && ids.includes(current.app.id)) { $('appModal').open = false; current = null; }
      renderBoard(); window.Jobzy?.rerender?.();
      toast('success', ids.length === 1 ? 'Application deleted' : `${ids.length} applications deleted`);
    } catch (e) {
      index = before; renderBoard();
      toast('error', "Couldn't delete", e.status === 403 || e.status === 404 ? 'The token needs "Contents: Read and write" on your private repository.' : "GitHub didn't respond. Try again in a moment.");
    } finally { btn.disabled = false; }
  }
  function row(it) {
    const exp = it.exp ? (it.exp.max ? `${it.exp.min}–${it.exp.max} yrs` : `${it.exp.min}+ yrs`) : 'Not stated';
    const upd = it.updated_at ? new Date(it.updated_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
    return `<tr data-app="${esc(it.id)}" class="st-${esc(it.status)}${selected.has(it.id) ? ' sel' : ''}">
      <td class="c-check"><cds-checkbox class="pick" data-app="${esc(it.id)}" hide-label${selected.has(it.id) ? ' checked' : ''}>Select ${esc(it.title)} at ${esc(it.company)}</cds-checkbox></td>
      <td><button class="a-role" data-open="${esc(it.id)}"><span class="a-title">${esc(it.title)}</span><span class="a-co">${esc(it.company)}</span></button></td>
      <td class="c-status"><cds-select class="st" data-app="${esc(it.id)}" size="sm" hide-label label-text="Status for ${esc(it.title)} at ${esc(it.company)}" value="${esc(it.status)}">
        ${STATUSES.map(([k, l]) => `<cds-select-item value="${k}"${k === it.status ? ' selected' : ''}>${esc(l)}</cds-select-item>`).join('')}
      </cds-select></td>
      <td><cds-tag size="sm" type="${PLATFORM_TAG[it.platform] || 'gray'}">${esc(PLATFORM[it.platform] || it.platform)}</cds-tag></td>
      <td class="c-loc">${esc(it.location || '')}</td>
      <td>${esc(exp)}</td>
      <td>${it.flags ? `<cds-tag size="sm" type="red">${it.flags} to check</cds-tag>` : '<span class="a-ok">None</span>'}</td>
      <td class="c-upd">${esc(upd)}</td>
      <td class="c-del"><cds-icon-button class="del" data-app="${esc(it.id)}" kind="ghost" size="sm" align="left">${TRASH()}<span slot="tooltip-content">Delete</span></cds-icon-button></td>
    </tr>`;
  }

  // Move a card: update the application file and the index.
  async function move(id, status, note) {
    const it = index.find((x) => x.id === id); if (!it || it.status === status) return;
    const prev = it.status; it.status = status; it.updated_at = new Date().toISOString(); renderBoard();
    try {
      await updateFile(`applications/${id}.json`, (a) => {
        a.status = status; a.updated_at = new Date().toISOString();
        (a.history = a.history || []).push({ at: a.updated_at, what: note || `Moved to ${statusLabel(status)}` });
        return a;
      }, `${it.company}: ${statusLabel(status)}`);
      await updateFile('applications/index.json', (idx) => (idx || []).map((x) => (x.id === id ? { ...x, status, updated_at: new Date().toISOString() } : x)), 'Update board');
    } catch (e) {
      it.status = prev; renderBoard(); toast('error', 'Couldn\'t change the status', String(e.message));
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
        <cds-dropdown id="am-move" type="inline" title-text="Status" value="${esc(a.status)}">
          ${STATUSES.map(([k, l]) => `<cds-dropdown-item value="${k}">${esc(l)}</cds-dropdown-item>`).join('')}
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
      try { await dispatch(''); toast('info', 'Drafting today\'s matches', 'New rows appear as Drafting, then To review, in about 5 minutes. Press Refresh.'); }
      catch (e) { toast('error', 'Couldn\'t start drafting', e.status === 403 ? 'The token needs "Actions: Read and write".' : String(e.message)); }
    });
    // Table: the role opens the pop-up; the status dropdown changes the status right away.
    $('board').addEventListener('click', (e) => {
      if (e.target.closest('cds-select, cds-checkbox, .c-check')) return;
      const del = e.target.closest('cds-icon-button.del'); if (del) { askDelete([del.dataset.app]); return; }
      const r = e.target.closest('tr[data-app]'); if (r) openApp(r.dataset.app);
    });
    $('board').addEventListener('cds-select-selected', (e) => {
      const sel = e.target.closest('cds-select.st'); if (!sel) return;
      const id = sel.dataset.app; const status = e.detail?.value ?? sel.value; const it = index.find((x) => x.id === id);
      if (!it || it.status === status) return;
      if (status === 'approved' && it.flags) { toast('warning', 'Check flagged answers first', 'Open it, fix the answers marked in yellow, then approve.'); sel.value = it.status; return; }
      move(id, status, `Status: ${statusLabel(status)}`);
    });
    $('board').addEventListener('cds-checkbox-changed', (e) => {
      const box = e.target.closest('cds-checkbox'); if (!box) return;
      const on = e.detail?.checked ?? box.checked;
      if (box.classList.contains('pick-all')) document.querySelectorAll('#board cds-checkbox.pick').forEach((b) => (on ? selected.add(b.dataset.app) : selected.delete(b.dataset.app)));
      else if (on) selected.add(box.dataset.app); else selected.delete(box.dataset.app);
      syncChecks();
    });
    $('appsBatchDelete').addEventListener('click', () => askDelete([...selected]));
    $('appsBatchCancel').addEventListener('click', () => { selected.clear(); syncChecks(); });
    $('delConfirm').addEventListener('click', confirmDelete);
    $('delCancel').addEventListener('click', () => { $('delModal').open = false; });
    $('am-delete').addEventListener('click', () => { if (current) askDelete([current.app.id]); });
    $('appsFilter').addEventListener('cds-select-selected', (e) => { filter = e.detail?.value ?? e.target.value; renderBoard(); });
    $('am-save').addEventListener('click', async () => { if (await saveCurrent(null, 'Edited answers')) toast('success', 'Saved'); });
    $('am-approve').addEventListener('click', async () => { if (await saveCurrent('approved', 'Approved')) { $('appModal').open = false; toast('success', 'Approved', 'It\'s in Ready to apply.'); } });
    $('am-skip').addEventListener('click', async () => { if (await saveCurrent('skipped', 'Skipped')) { $('appModal').open = false; } });
    $('am-body').addEventListener('cds-dropdown-selected', async (e) => {
      if (e.target.id !== 'am-move' || !current) return;
      const status = e.detail.item.value;
      if (status === 'approved' && (current.app.fields || []).some((f) => f.flag)) { toast('warning', 'Check flagged answers first', 'Edit the answers marked in yellow, then approve.'); e.target.value = current.app.status; return; }
      if (await saveCurrent(status, `Status: ${statusLabel(status)}`)) renderDetail(current.app);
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
