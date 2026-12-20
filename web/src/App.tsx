import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Button, DismissibleTag, Dropdown, Header, HeaderGlobalAction, HeaderGlobalBar, HeaderMenuItem, HeaderName, HeaderNavigation,
  InlineNotification, Pagination, Search, SkeletonText, Tag, ToastNotification,
} from '@carbon/react';
import { AiAgent, ColorPalette, Filter } from '@carbon/icons-react';
import {
  type Filters, type Job, POSTED, ROLE_LABEL, SORTS, type Scan, expFilterLabel, filterJobs, fmtDate, newChecker, placeName,
  shortInvestor, store,
} from './lib/jobs';
import { THEMES } from './lib/themes';
import * as gh from './lib/github';
import JobCard from './components/JobCard';
import JobModal from './components/JobModal';
import FiltersPanel from './components/FiltersPanel';
import ThemeMenu from './components/ThemeMenu';

type Opt = { id: string; label: string };
const CLASSIC = '../';   // the classic site, for Applications and Azyaz until they move to React

const initialFilters = (): Filters => ({
  q: '', role: '', investors: new Set(), remote: false, sort: 'new',
  locs: new Set((store.get('jobzy.locs') || '').split(',').filter(Boolean)),
  myExp: store.get('jobzy.myExp') ?? '', expUnknown: store.get('jobzy.expUnknown') !== 'false',
  hideGrad: store.get('jobzy.hideGrad') !== 'false', posted: store.get('jobzy.posted') ?? '',
});

function useTheme() {
  const [theme, setThemeState] = useState(() => document.documentElement.dataset.theme || 'light');
  useEffect(() => {
    const t = THEMES.find((x) => x.key === theme) || THEMES[0];
    document.body.className = t.className;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.meta);
  }, [theme]);
  const setTheme = useCallback((k: string) => { store.set('jobzy.theme', k); setThemeState(k); }, []);
  return [theme, setTheme] as const;
}

type Toast = { id: number; kind: 'info' | 'error' | 'success' | 'warning'; title: string; subtitle?: string };

export default function App() {
  const [scan, setScan] = useState<Scan | null>(null);
  const [failed, setFailed] = useState(false);
  const [f, setF] = useState<Filters>(initialFilters);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [openJob, setOpenJob] = useState<Job | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [theme, setTheme] = useTheme();
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [drafting, setDrafting] = useState<Set<string>>(new Set());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const listRef = useRef<HTMLElement>(null);
  const appRef = useRef<HTMLDivElement>(null);

  const toast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random();
    setToasts((x) => [...x, { ...t, id }]);
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 6000);
  }, []);

  useEffect(() => {
    fetch(`../data/jobs.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: Scan) => setScan(d))
      .catch(() => setFailed(true));
    gh.loadStatuses().then(setStatuses).catch(() => { /* not connected or offline: no badges */ });
  }, []);

  // Saved filters (same keys as classic Jobzy).
  useEffect(() => {
    store.set('jobzy.locs', [...f.locs].join(','));
    store.set('jobzy.myExp', f.myExp); store.set('jobzy.expUnknown', String(f.expUnknown));
    store.set('jobzy.hideGrad', String(f.hideGrad)); store.set('jobzy.posted', f.posted);
  }, [f.locs, f.myExp, f.expUnknown, f.hideGrad, f.posted]);

  // Search waits for a short pause in typing.
  useEffect(() => { const t = setTimeout(() => setF((x) => (x.q === query.trim() ? x : { ...x, q: query.trim() })), 150); return () => clearTimeout(t); }, [query]);

  const set = useCallback((patch: Partial<Filters>) => setF((x) => ({ ...x, ...patch })), []);
  useEffect(() => { setPage(1); if (!filtersOpen) listRef.current?.scrollTo({ top: 0 }); }, [f]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => (scan ? filterJobs(scan, f) : []), [scan, f]);
  const isNew = useMemo(() => (scan ? newChecker(scan) : () => false), [scan]);
  const slice = list.slice((page - 1) * pageSize, page * pageSize);

  // Bottom fade stops at the list's scrollbar.
  useEffect(() => {
    const fit = () => { const l = listRef.current; if (l) appRef.current?.style.setProperty('--sbw', `${l.offsetWidth - l.clientWidth}px`); };
    fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit);
  }, [scan]);
  useEffect(() => {
    // Capture phase: Carbon's menus stop Escape from bubbling. An open menu inside the panel closes first.
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !filtersOpen) return;
      if ((e.target as Element)?.closest?.('.cds--list-box--expanded, [aria-expanded="true"]')) return;
      setFiltersOpen(false);
    };
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true);
  }, [filtersOpen]);

  const chips: [string, string, () => void][] = [];
  if (f.q) chips.push(['q', `“${f.q}”`, () => { setQuery(''); set({ q: '' }); }]);
  for (const v of f.locs) chips.push([`loc:${v}`, placeName(v) || v, () => { const n = new Set(f.locs); n.delete(v); set({ locs: n }); }]);
  if (f.remote) chips.push(['remote', 'Remote only', () => set({ remote: false })]);
  if (f.myExp !== '') chips.push(['exp', `Up to ${expFilterLabel(f.myExp)} experience`, () => set({ myExp: '' })]);
  if (f.role) chips.push(['role', ROLE_LABEL[f.role], () => set({ role: '' })]);
  for (const i of f.investors) chips.push([`inv:${i}`, i, () => { const n = new Set(f.investors); n.delete(i); set({ investors: n }); }]);
  if (f.posted) chips.push(['posted', f.posted === '1' ? 'Posted in last 24 hours' : `Posted in last ${f.posted} days`, () => set({ posted: '' })]);
  const clearAll = () => { setQuery(''); set({ q: '', role: '', remote: false, posted: '', myExp: '', locs: new Set(), investors: new Set() }); };

  const sendToAzyaz = useCallback((j: Job) => {
    // Azyaz still lives in classic Jobzy: hand the job over and open it there.
    store.set('jobzy.azyaz.ask', j.id); store.set('jobzy.azyaz.open', '1');
    location.href = `${CLASSIC}#jobs`;
  }, []);
  const onDraft = useCallback(async (j: Job) => {
    setDrafting((s) => new Set(s).add(j.id));
    try { await gh.draft(j.id); toast({ kind: 'info', title: 'Drafting answers', subtitle: 'Ready in Applications → To review in about 3 minutes.' }); }
    catch (e) {
      setDrafting((s) => { const n = new Set(s); n.delete(j.id); return n; });
      toast({ kind: 'error', title: "Couldn't start drafting", subtitle: (e as { status?: number }).status === 403 ? 'The token needs "Actions: Read and write".' : String((e as Error).message) });
    }
  }, [toast]);

  const failedBoards = (scan?.sources || []).filter((s) => !s.ok);
  const locNames = [...f.locs].map(placeName).filter(Boolean) as string[];
  const n = list.length;
  const total = scan?.jobs.length || 0;
  const sortItems = SORTS.map(([id, label]) => ({ id, label }));
  const postedItems = POSTED.map(([id, label]) => ({ id, label }));
  const connected = gh.connected();

  return (
    <>
      <Header aria-label="Jobzy">
        <HeaderName href="./" prefix="Jobzy">Design jobs</HeaderName>
        <HeaderNavigation aria-label="Jobzy">
          <HeaderMenuItem href="./" isActive aria-current="page">Jobs</HeaderMenuItem>
          <HeaderMenuItem href={`${CLASSIC}#applications`}>Applications</HeaderMenuItem>
        </HeaderNavigation>
        <div className="meta" aria-live="polite">
          <span className="when">{scan ? `Updated ${fmtDate(scan.updated_at)}` : failed ? 'Waiting for the first scan' : 'Loading the latest scan…'}</span>
          {scan && <Tag size="sm" type={failedBoards.length ? 'red' : 'green'} title={failedBoards.length ? `Failed: ${failedBoards.map((s) => shortInvestor(s.investor)).join(', ')}` : 'Every job board was scanned successfully'}>
            {failedBoards.length ? `${failedBoards.length} board failed` : 'All boards OK'}</Tag>}
          <Tag size="sm" type="purple" title="This page is the new React version. Applications and Azyaz open in classic Jobzy for now.">React preview</Tag>
        </div>
        <HeaderGlobalBar>
          <HeaderGlobalAction aria-label="Azyaz (opens in classic Jobzy)" tooltipAlignment="end" onClick={() => { store.set('jobzy.azyaz.open', '1'); location.href = `${CLASSIC}#jobs`; }}>
            <AiAgent size={20} />
          </HeaderGlobalAction>
          <HeaderGlobalAction aria-label="Theme" tooltipAlignment="end" className="jz-theme-btn" aria-haspopup="menu" aria-expanded={themeOpen}
            onClick={() => setThemeOpen((o) => !o)}>
            <ColorPalette size={20} />
          </HeaderGlobalAction>
        </HeaderGlobalBar>
      </Header>
      <ThemeMenu open={themeOpen} current={theme} onPick={(k) => { setTheme(k); setThemeOpen(false); }} onClose={() => setThemeOpen(false)} />

      <div className="app" ref={appRef}>
        <main className="list" ref={listRef} id="list">
          <div className="list-inner">
            <div className="listhead">
              <h1>{scan ? `${n.toLocaleString()} ${f.role ? ROLE_LABEL[f.role].toLowerCase() : 'design'} role${n === 1 ? '' : 's'}`
                + (locNames.length ? ` in ${locNames.length > 2 ? `${locNames.slice(0, 2).join(', ')} +${locNames.length - 2}` : locNames.join(' & ')}` : '')
                : 'Design jobs at venture-backed startups'}</h1>
              <p aria-live="polite">{scan ? `${n < total ? `Filtered from ${total.toLocaleString()} open roles` : 'Open roles'} at companies backed by Y Combinator, a16z, Sequoia, Lightspeed, Kleiner Perkins, Bessemer, General Catalyst and Accel · scan of ${fmtDate(scan.updated_at)}`
                : failed ? 'No data yet' : 'Loading the latest scan…'}</p>
            </div>
            <div className="toolbar">
              <div className="chips">
                {chips.map(([k, label, remove]) => <DismissibleTag key={k} size="md" type="high-contrast" text={label} dismissTooltipLabel="Remove filter" onClose={remove} />)}
                {chips.length > 1 && <Button kind="ghost" size="sm" onClick={clearAll}>Clear all</Button>}
              </div>
              <div className="views">
                <Dropdown<Opt> id="sort" type="inline" titleText="Sort by" label="" items={sortItems} itemToString={(o) => o?.label || ''}
                  selectedItem={sortItems.find((o) => o.id === f.sort)} onChange={({ selectedItem }) => set({ sort: selectedItem?.id || 'new' })} />
                <Dropdown<Opt> id="posted" type="inline" titleText="Posted" label="" items={postedItems} itemToString={(o) => o?.label || ''}
                  selectedItem={postedItems.find((o) => o.id === f.posted)} onChange={({ selectedItem }) => set({ posted: selectedItem?.id ?? '' })} />
              </div>
            </div>
            {failed && <InlineNotification kind="warning" hideCloseButton title="No scan yet" subtitle="The first daily scan hasn't finished. Check back after 8:17 AM India time." />}
            <div className="posts">
              {!scan && !failed && Array.from({ length: 4 }, (_, i) => (
                <div className="skel" key={i}><SkeletonText heading width="50%" /><SkeletonText width="30%" /><SkeletonText paragraph lineCount={3} /></div>
              ))}
              {slice.map((j) => {
                const st = statuses[gh.fileId(j.id)];
                return <JobCard key={j.id} job={j} isNew={isNew} onOpen={setOpenJob} onAzyaz={sendToAzyaz}
                  onDraft={connected ? onDraft : undefined} status={st} drafting={drafting.has(j.id)} />;
              })}
            </div>
            {scan && !n && <InlineNotification className="empty" kind="info" lowContrast hideCloseButton title="No roles match" subtitle="Remove a filter above, pick more years of experience, or add another location." />}
            {n > 10 && <Pagination className="pager" page={page} pageSize={pageSize} pageSizes={[10, 20, 50, 100]} totalItems={n} itemsPerPageText="Per page:"
              onChange={({ page: p, pageSize: s }) => { if (s !== pageSize) { setPageSize(s); setPage(1); } else setPage(p); listRef.current?.scrollTo({ top: 0 }); }} />}
          </div>
        </main>
        <div className="edge-fade" aria-hidden="true"><i /><i /><i /></div>
      </div>

      <div className="bottombar" role="search">
        <Search id="q" size="lg" labelText="Search title, company or city" placeholder="Search title, company or city" value={query}
          onChange={(e) => setQuery(typeof e === 'string' ? e : e.target.value)} onClear={() => setQuery('')} closeButtonLabelText="Clear search" />
        <Button kind="primary" size="lg" renderIcon={Filter} aria-expanded={filtersOpen} aria-controls="side" onClick={() => setFiltersOpen((o) => !o)}>
          {chips.length ? `Filters (${chips.length})` : 'Filters'}
        </Button>
      </div>
      <FiltersPanel open={filtersOpen} scan={scan} f={f} shown={n} activeCount={chips.length} set={set} onClear={clearAll} onClose={() => setFiltersOpen(false)} />
      <JobModal job={openJob} isNew={isNew} onClose={() => setOpenJob(null)} onAzyaz={(j) => { setOpenJob(null); sendToAzyaz(j); }} />

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => <ToastNotification key={t.id} kind={t.kind} title={t.title} subtitle={t.subtitle} timeout={6000}
          caption={new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} onClose={() => { setToasts((x) => x.filter((y) => y.id !== t.id)); return false; }} />)}
      </div>
    </>
  );
}
