// Job data types and the formatting and filtering rules, ported from the classic Jobzy page.
import { tag, cityById, countryLabel } from './places';

export type Exp = { min: number; max: number | null; text?: string; estimated?: boolean };
export type Job = {
  id: string; title: string; company: string; role: string;
  locations?: string[]; remote?: boolean | 'hybrid'; salary?: string;
  posted_at?: string; posted?: string; first_seen?: string; last_seen?: string;
  apply_url?: string; job_page?: string; company_stage?: string;
  investors?: string[]; sources?: string[]; yc_batch?: string;
  jd?: string; summary?: string; exp?: Exp | null; experience?: string; visa?: string;
};
export type Scan = {
  updated_at: string; total: number; new_today?: number;
  sources?: { investor: string; ok: boolean }[];
  jobs: Job[];
};

export const ROLE_TAG: Record<string, 'blue' | 'purple' | 'teal'> = { 'Product Designer': 'blue', 'Interaction Designer': 'purple', 'Design Engineer': 'teal' };
export const ROLE_LABEL: Record<string, string> = { '': 'All roles', 'Product Designer': 'Product designer', 'Interaction Designer': 'Interaction designer', 'Design Engineer': 'Design engineer' };
export const ROLES = ['', 'Product Designer', 'Interaction Designer', 'Design Engineer'];
export const OURS = ['Y Combinator', 'a16z', 'Sequoia', 'Lightspeed', 'Kleiner Perkins', 'Bessemer', 'General Catalyst', 'Accel'];
export const EXP_OPTIONS: [string, string][] = [['', 'Show every role'], ['0', 'Under 1 year / new grad'], ['1', '1 year'], ['2', '2 years'], ['3', '3 years'], ['4', '4 years'], ['5', '5 years'], ['6', '6 years'], ['8', '8 years'], ['10', '10+ years']];
const EXP_LABEL: Record<string, string> = { 0: 'Under 1 year', 1: '1 year', 10: '10+ years' };
export const SORTS: [string, string][] = [['new', 'Newest first'], ['exp', 'Least experience'], ['company', 'Company A–Z'], ['salary', 'Salary listed']];
export const POSTED: [string, string][] = [['', 'Any time'], ['1', 'Last 24 hours'], ['3', 'Last 3 days'], ['7', 'Last 7 days'], ['14', 'Last 14 days'], ['30', 'Last 30 days']];

const SHORT = (n: string) => String(n).replace(/^Andreessen Horowitz.*/, 'a16z').replace(/ (Venture Partners|Capital)$/, '');
export const shortInvestor = SHORT;
export const stage = (s?: string) => (!s || /unknown|other/i.test(s)) ? '' : String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bIpo\b/, 'IPO');
const SYM: Record<string, string> = { USD: '$', GBP: '£', EUR: '€', INR: '₹', CAD: 'CA$', AUD: 'A$' };
export function salary(s?: string) {
  if (!s) return '';
  let t = String(s).replace(/\s*-\s*/g, '–');
  const m = t.match(/^([A-Z]{3})\s+(.*)$/);
  if (m && SYM[m[1]]) t = m[2].split('–').map((x) => SYM[m[1]] + x.replace(/^[^\d]+/, '')).join('–');
  return t.replace(/\s*\/\s*year(ly)?$/i, '').replace(/\s*\/\s*hour(ly)?$/i, ' / hr').replace(/\s*\/\s*month(ly)?$/i, ' / mo').replace(/\s+[A-Z]{3}$/, '');
}
export const places = (j: Job) => (j.locations || []).flatMap((l) => String(l).split(/\s+\/\s+|;\s*|\s+•\s+/)).map((s) => s.trim())
  .filter((s) => s && !/(USD|EUR|GBP|[$€£])\s*\d|salary|offers (equity|bonus)/i.test(s));

// Cached per job: location tags and the posted date.
const placeCache = new WeakMap<Job, ReturnType<typeof tag>>();
export const placeTags = (j: Job) => { let t = placeCache.get(j); if (!t) { t = tag(places(j)); placeCache.set(j, t); } return t; };
export const placeName = (v: string) => v.startsWith('c-') ? cityById[v.slice(2)]?.label : countryLabel[v.slice(2)];
export const cityLabel = (id: string) => cityById[id]?.label || id;

export const backers = (j: Job) => {
  const set = new Set([...(j.sources || []), ...(j.investors || [])].map(SHORT));
  return OURS.filter((o) => set.has(o));
};
export function expText(e?: Exp | null): { text: string; estimated: boolean } | null {
  if (!e) return null;
  const base = e.min === 0 && e.max == null ? (e.estimated ? 'Entry level' : 'Any level') : e.max ? `${e.min}–${e.max} yrs` : `${e.min}+ yrs`;
  return { text: e.estimated ? `~${base}` : base, estimated: !!e.estimated };
}
export const expFilterLabel = (v: string) => EXP_LABEL[v] || `${v} years`;

export const fmtDate = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const ago = (iso: string) => {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  if (d < 1) return 'Today'; if (d === 1) return 'Yesterday'; if (d < 30) return d + ' days ago';
  const m = Math.floor(d / 30); return m < 12 ? m + (m === 1 ? ' month ago' : ' months ago') : 'Over a year ago';
};
const UNIT: Record<string, number> = { hour: 36e5, day: 864e5, week: 6048e5, month: 2592e6, year: 31536e6 };
const pdCache = new WeakMap<Job, number | null>();
export function postedDate(j: Job, scanAt: string) {
  if (pdCache.has(j)) return pdCache.get(j)!;
  let t: number | null = null;
  if (j.posted_at) t = Date.parse(j.posted_at);
  else if (j.posted) {
    const m = String(j.posted).match(/(\d+|an?|one)\s+(hour|day|week|month|year)s?/i);
    if (m) t = Date.parse(scanAt) - (/^\d+$/.test(m[1]) ? Number(m[1]) : 1) * UNIT[m[2].toLowerCase()];
  }
  const v = Number.isFinite(t) ? t : null;
  pdCache.set(j, v); return v;
}
export const postedText = (j: Job) => j.posted_at ? ago(j.posted_at) : (j.posted ? j.posted.replace(/^about /, '').replace(/^\w/, (c) => c.toUpperCase()) : j.first_seen ? ago(j.first_seen) : '');

// "New" = first seen in the last day, but not on the very first scan (when everything was new).
export function newChecker(scan: Scan) {
  const firstEver = scan.jobs.reduce((m, x) => (x.first_seen && x.first_seen < m ? x.first_seen : m), scan.updated_at);
  return (j: Job) => !!j.first_seen && j.first_seen !== firstEver && Date.parse(scan.updated_at) - Date.parse(j.first_seen) < 864e5;
}

// Posts aimed at students: internships, new grad programmes, early-career cohorts.
const GRAD = /\b(intern|interns|internship|new grad|new graduate|graduate program(me)?|university|campus|early[- ]career|apprentice(ship)?|fellowship|co-?op)\b/i;
export const isGradPost = (j: Job) => GRAD.test(j.title);

export type Filters = {
  q: string; role: string; investors: Set<string>; remote: boolean; sort: string;
  locs: Set<string>; myExp: string; expUnknown: boolean; hideGrad: boolean; posted: string;
};

export function filterJobs(scan: Scan, f: Filters) {
  const q = f.q.toLowerCase();
  const fitsExp = (j: Job) => f.myExp === '' ? true : !j.exp ? f.expUnknown : j.exp.min <= Number(f.myExp);
  let list = scan.jobs.filter((j) =>
    (!f.role || j.role === f.role) &&
    (!f.investors.size || backers(j).some((b) => f.investors.has(b))) &&
    (!f.remote || j.remote === true || places(j).some((l) => /remote/i.test(l))) &&
    (!f.locs.size || [...f.locs].some((v) => { const t = placeTags(j); return v.startsWith('c-') ? t.cities.has(v.slice(2)) : t.countries.has(v.slice(2)); })) &&
    (!f.posted || (postedDate(j, scan.updated_at) !== null && Date.now() - postedDate(j, scan.updated_at)! <= Number(f.posted) * 864e5)) &&
    fitsExp(j) &&
    !(f.hideGrad && isGradPost(j)) &&
    (!q || [j.title, j.company, ...places(j)].join(' ').toLowerCase().includes(q)));
  if (f.sort === 'new') list = [...list].sort((a, b) => (postedDate(b, scan.updated_at) ?? 0) - (postedDate(a, scan.updated_at) ?? 0));
  if (f.sort === 'company') list = [...list].sort((a, b) => a.company.localeCompare(b.company));
  if (f.sort === 'salary') list = [...list].sort((a, b) => (b.salary ? 1 : 0) - (a.salary ? 1 : 0));
  if (f.sort === 'exp') list = [...list].sort((a, b) => (a.exp ? a.exp.min : 99) - (b.exp ? b.exp.min : 99));
  return list;
}

// Location options with counts: countries ("any city") first, then cities, most jobs first.
export function locationOptions(scan: Scan) {
  const cityN: Record<string, number> = {}, countryN: Record<string, number> = {};
  for (const j of scan.jobs) { const t = placeTags(j); t.cities.forEach((c) => { cityN[c] = (cityN[c] || 0) + 1; }); t.countries.forEach((c) => { countryN[c] = (countryN[c] || 0) + 1; }); }
  return [
    ...Object.entries(countryN).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id: `n-${id}`, label: `${countryLabel[id]} · any city (${n})` })),
    ...Object.entries(cityN).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id: `c-${id}`, label: `${cityById[id].label} (${n})` })),
  ];
}
export function investorCounts(scan: Scan) {
  const inv: Record<string, number> = Object.fromEntries(OURS.map((o) => [o, 0]));
  for (const j of scan.jobs) for (const b of backers(j)) inv[b]++;
  return Object.entries(inv).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
}

// Job descriptions: keep only simple formatting, then drop the empty blocks scraped pages are full of.
const ALLOWED = new Set(['P', 'BR', 'UL', 'OL', 'LI', 'STRONG', 'EM', 'H3', 'H4', 'A', 'BLOCKQUOTE']);
export function safeHtml(html: string) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstChild as HTMLElement;
  const walk = (node: Element) => {
    for (const el of [...node.children]) {
      if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IMG'].includes(el.tagName)) { el.remove(); continue; }
      walk(el);
      if (!ALLOWED.has(el.tagName)) { el.replaceWith(...el.childNodes); continue; }
      const href = el.tagName === 'A' ? el.getAttribute('href') : null;
      for (const a of [...el.attributes]) el.removeAttribute(a.name);
      if (href && /^(https?:|mailto:)/i.test(href)) { el.setAttribute('href', href); el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
    }
  };
  walk(root);
  const blank = (t: string | null) => !String(t || '').replace(/[\s\u00a0\u200b]+/g, '');
  const tidy = (el: Element) => {
    for (const n of [...el.childNodes]) {
      if (n.nodeType === 3) { if (el === root && blank(n.textContent)) n.remove(); continue; }
      if (n.nodeType !== 1) { n.remove(); continue; }
      const e = n as Element;
      if (/^(P|DIV|SPAN|LI|H\d|STRONG|B|EM|I)$/.test(e.tagName) && blank(e.textContent)) { e.remove(); continue; }
      if (/^(DIV|SECTION|ARTICLE)$/.test(e.tagName)) tidy(e);
    }
  };
  tidy(root);
  root.querySelectorAll('p,li,div').forEach((b) => {
    while (b.firstChild && (b.firstChild.nodeName === 'BR' || (b.firstChild.nodeType === 3 && blank(b.firstChild.textContent)))) b.firstChild.remove();
    while (b.lastChild && (b.lastChild.nodeName === 'BR' || (b.lastChild.nodeType === 3 && blank(b.lastChild.textContent)))) b.lastChild.remove();
  });
  return root.innerHTML;
}

export const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string | null) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } },
};
