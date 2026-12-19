// Jobzy scraper: opens each VC job board in a headless browser, searches for design roles,
// and writes every matching job to data/jobs.json.
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import { attachDescriptions } from './jd.js';
import { isUiDesignEngineer } from './design-engineer.js';
import {
  SEARCH_TERMS, ROLES, EXCLUDE, HARDWARE_COMPANIES, INVESTOR_ALIASES, BOARDS, YC_PAGES, MAX_LOAD_MORE, STOP_AFTER_EMPTY_PAGES,
} from './config.js';

const OUT_FILE = 'data/jobs.json';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (s) => (s == null ? '' : String(s).replace(/\s+/g, ' ').trim());

function roleFor(title, company = '') {
  if (!title || EXCLUDE.test(title)) return null;
  const hit = ROLES.find((r) => r.match.test(title));
  if (!hit) return null;
  if (hit.role === 'Design Engineer' && HARDWARE_COMPANIES.test(company)) return null;
  return hit.role;
}

function investorName(name) {
  const n = clean(name);
  const hit = INVESTOR_ALIASES.find(([re]) => re.test(n));
  return hit ? hit[1] : n;
}

function prettyStage(s) {
  if (!s || /unknown|other/i.test(s)) return null;
  return String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bIpo\b/, 'IPO');
}

const companyKey = (c) => c.toLowerCase().replace(/\(.*?\)/g, '').replace(/[,.]|\b(inc|llc|ltd|gmbh|ai|industries|technologies|labs|hq|co|corp|wholesale)\b/g, ' ').replace(/\s+/g, ' ').trim();
const cleanTitle = (t) => t.replace(/\s+\|\s+[^|]+$/, '').trim(); // drops a trailing "| Company"

function stripTracking(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    [...u.searchParams.keys()].filter((k) => k.startsWith('utm_')).forEach((k) => u.searchParams.delete(k));
    return u.toString();
  } catch { return url; }
}

function money(min, max, currency, period) {
  if (!min && !max) return null;
  const f = (n) => (n >= 1000 ? `${Math.round(n / 1000)}K` : String(n));
  const range = min && max ? `${f(min)}–${f(max)}` : f(min || max);
  return `${currency || ''} ${range}${period ? ` / ${period}` : ''}`.trim();
}

function toIso(v) {
  if (v == null || v === '') return null;
  const d = typeof v === 'number' ? new Date(v < 1e12 ? v * 1000 : v) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// Find every array of objects with a "title" somewhere inside a JSON blob.
function findJobArrays(obj, out = []) {
  if (Array.isArray(obj)) {
    if (obj.length && obj.every((x) => x && typeof x === 'object' && 'title' in x)) out.push(obj);
    else obj.forEach((x) => findJobArrays(x, out));
  } else if (obj && typeof obj === 'object') {
    Object.values(obj).forEach((v) => findJobArrays(v, out));
  }
  return out;
}

// Keep pressing "load more" / scrolling until the board stops giving new matching jobs.
async function loadAll(page, countMatches, buttonText) {
  let empty = 0;
  let last = await countMatches();
  for (let i = 0; i < MAX_LOAD_MORE && empty < STOP_AFTER_EMPTY_PAGES; i++) {
    await page.mouse.wheel(0, 20000);
    const btn = page.getByText(buttonText, { exact: false }).last();
    if (await btn.isVisible().catch(() => false)) await btn.click({ timeout: 5000 }).catch(() => {});
    await sleep(2000);
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
    const now = await countMatches();
    empty = now > last ? 0 : empty + 1;
    last = now;
  }
}

// ---------- Consider boards (Sequoia, Lightspeed, Kleiner Perkins, Bessemer) ----------
async function scrapeConsider(page, board, term, add) {
  let matched = 0;
  const addOne = (job) => { if (add(job)) matched++; };
  const handler = async (res) => {
    if (!res.url().includes('/api-boards/search-jobs') || res.status() !== 200) return;
    const data = await res.json().catch(() => null);
    if (!data || !Array.isArray(data.jobs)) return;
    for (const item of data.jobs) {
      const group = Array.isArray(item.jobs) ? item.jobs : [item];
      for (const j of group) {
        const s = j.salary || {};
        addOne({
          title: j.title,
          company: j.companyName || item.company?.name,
          investors: item.company?.investors,
          locations: j.locations,
          remote: j.remote ? true : (j.hybrid ? 'hybrid' : false),
          salary: money(s.minValue, s.maxValue, s.currency?.value, s.period?.value),
          posted_at: toIso(j.timeStamp),
          apply_url: j.url || j.applyUrl,
          company_website: item.company?.website?.url || (j.companyDomain ? `https://${j.companyDomain}` : null),
          company_stage: j.fundingLV?.label,
        });
      }
    }
  };
  page.on('response', handler);
  try {
    await page.goto(`${board.url}?titlePrefix=${encodeURIComponent(term).replace(/%20/g, '+')}`, { waitUntil: 'networkidle', timeout: 60000 });
    await loadAll(page, () => matched, /load more|show more/i);
  } finally {
    page.off('response', handler);
  }
}

// ---------- Getro boards (General Catalyst, Accel) ----------
function getroJob(raw, board) {
  // Getro's first page uses camelCase field names, its "load more" API uses snake_case: read both.
  const j = new Proxy(raw, { get: (t, k) => (typeof k === 'string' && t[k] === undefined ? t[k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())] : t[k]) });
  const o = j.organization || {};
  return {
    title: j.title,
    company: o.name,
    locations: j.locations?.length ? j.locations : (j.searchableLocations || []),
    remote: j.workMode === 'remote' ? true : (j.workMode === 'hybrid' ? 'hybrid' : (j.workMode ? false : null)),
    salary: j.compensationPublic
      ? money(j.compensationAmountMinCents / 100, j.compensationAmountMaxCents / 100, j.compensationCurrency, j.compensationPeriod)
      : null,
    posted_at: toIso(j.createdAt ?? j.postedAt ?? j.publishedAt),
    apply_url: j.url,
    job_page: o.slug && j.slug ? `${board.url.replace(/\/jobs$/, '')}/companies/${o.slug}/jobs/${j.slug}` : null,
    company_stage: o.stage,
  };
}

async function scrapeGetro(page, board, term, add) {
  let matched = 0;
  const addOne = (j) => { if (add(getroJob(j, board))) matched++; };
  const handler = async (res) => {
    if (!/api\.getro\.com\/.*\/search\/jobs/.test(res.url()) || res.status() !== 200) return;
    const data = await res.json().catch(() => null);
    if (data) findJobArrays(data).flat().filter((j) => j.organization).forEach(addOne);
  };
  page.on('response', handler);
  try {
    await page.goto(`${board.url}?q=${encodeURIComponent(term)}`, { waitUntil: 'networkidle', timeout: 60000 });
    const first = await page.evaluate(() => {
      const el = document.getElementById('__NEXT_DATA__');
      return el ? JSON.parse(el.textContent).props?.pageProps?.initialState?.jobs?.found || [] : [];
    });
    first.forEach(addOne);
    await loadAll(page, () => matched, /load more/i);
  } finally {
    page.off('response', handler);
  }
}

// ---------- a16z (custom board, read from the page itself) ----------
async function scrapeA16z(page, board, term, add) {
  const seen = new Set();
  let matched = 0;
  const readCards = async () => {
    const cards = await page.$$eval('article', (arts) => arts.map((a) => {
      const titleLink = a.querySelector('h2 a');
      const apply = [...a.querySelectorAll('a')].find((x) => /apply/i.test(x.textContent));
      const rows = a.querySelectorAll(':scope > div');
      return {
        title: titleLink?.textContent,
        href: titleLink?.getAttribute('href'),
        company: a.querySelector('a[href^="/company/"]')?.textContent,
        meta: rows[1] ? [...rows[1].querySelectorAll(':scope > span')].map((x) => x.textContent.replace(/^\s*·\s*/, '').trim()) : [],
        posted: a.querySelector('time')?.getAttribute('datetime'),
        tags: rows[2] ? [...rows[2].querySelectorAll(':scope > span')].map((s) => s.textContent.replace('·', '').trim()) : [],
        apply: apply?.href,
      };
    }));
    for (const c of cards) {
      if (!c.href || seen.has(c.href)) continue;
      seen.add(c.href);
      // The first meta row holds salary (optional), location and "Posted …" in that order.
      const isMoney = (t) => /(USD|EUR|GBP|CAD|INR|[$€£₹])\s*\d|\bsalary\b/i.test(t);
      const pay = c.meta.find(isMoney);
      c.location = c.meta.find((t) => t && !isMoney(t) && !/^posted\b/i.test(t)) || null;
      c.salary = pay ? pay.replace(/\s*•.*$/, '').replace(/\s*\(.*?\)\s*/g, '').replace(/(\d{2,3}),000/g, '$1K').trim() : null;
      const ok = add({
        title: c.title,
        company: c.company,
        locations: c.location ? [c.location] : [],
        remote: c.location ? /remote/i.test(c.location) : null,
        salary: c.salary,
        posted_at: toIso(c.posted),
        apply_url: c.apply,
        job_page: new URL(c.href, 'https://jobs.a16z.com').toString(),
        company_stage: c.tags.find((t) => /series|seed|ipo|public|acquired/i.test(t)) || null,
      });
      if (ok) matched++;
    }
    return matched;
  };
  await page.goto(`${board.url}?titlePrefix=${encodeURIComponent(term).replace(/%20/g, '+')}`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForSelector('article', { timeout: 20000 }).catch(() => {});
  await readCards();
  await loadAll(page, readCards, /show more jobs/i);
}

// ---------- Y Combinator public design pages ----------
async function scrapeYC(page, board, _term, add) {
  for (const url of YC_PAGES) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      const postings = await page.evaluate(() => {
        const el = document.querySelector('[data-page]');
        return el ? JSON.parse(el.getAttribute('data-page')).props?.jobPostings || [] : [];
      });
      for (const p of postings) {
        add({
          title: p.title,
          company: p.companyName,
          yc_batch: p.companyBatchName,
          locations: p.location ? [p.location] : [],
          remote: p.location ? /remote/i.test(p.location) : null,
          salary: p.salaryRange || null,
          posted: p.createdAt ? `${p.createdAt} ago` : null,
          apply_url: p.url ? new URL(p.url, 'https://www.ycombinator.com').toString() : null,
          company_website: p.companyUrl ? new URL(p.companyUrl, 'https://www.ycombinator.com').toString() : null,
          experience: p.minExperience || null,
          visa: p.visa || null,
        });
      }
      await sleep(1500);
    } catch (e) {
      console.warn(`  YC page failed: ${url} (${e.message})`);
    }
  }
}

const SCRAPERS = { consider: scrapeConsider, getro: scrapeGetro, a16z: scrapeA16z, yc: scrapeYC };

// ---------- Main ----------
async function main() {
  const today = new Date().toISOString();
  let previous = {};
  try {
    const old = JSON.parse(await fs.readFile(OUT_FILE, 'utf8'));
    for (const j of old.jobs || []) previous[j.id] = j;
  } catch { previous = {}; }

  const jobs = new Map(); // key: company|title
  const sources = [];

  const browser = await chromium.launch();
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    viewport: { width: 1366, height: 900 },
  });

  for (const board of BOARDS) {
    const page = await context.newPage();
    let found = 0;
    const hits = new Set();
    const add = (raw) => {
      const title = cleanTitle(clean(raw.title));
      const company = clean(raw.company);
      const role = roleFor(title, company);
      if (!role || !company) return false;
      const id = `${companyKey(company)}|${title}`.toLowerCase().replace(/[^a-z0-9|]+/g, '-');
      hits.add(id);
      const existing = jobs.get(id);
      const locations = (raw.locations || []).map(clean).filter(Boolean);
      const investors = [...new Set([board.investor, ...(raw.investors || [])].map(investorName))];
      if (existing) {
        existing.locations = [...new Set([...existing.locations, ...locations])];
        existing.investors = [...new Set([...existing.investors, ...investors])];
        existing.sources = [...new Set([...existing.sources, board.investor])];
        for (const [k, v] of Object.entries(raw)) if (existing[k] == null && v != null && v !== '') existing[k] = v;
        return false;
      }
      jobs.set(id, {
        id,
        ...raw,
        title,
        role,
        company,
        locations,
        investors,
        sources: [board.investor],
        company_stage: prettyStage(raw.company_stage),
        apply_url: stripTracking(raw.apply_url),
        first_seen: previous[id]?.first_seen || today,
        last_seen: today,
      });
      found++;
      return true;
    };
    console.log(`Scanning ${board.investor}...`);
    let error = null;
    try {
      const terms = board.type === 'yc' ? [null] : SEARCH_TERMS;
      for (const term of terms) {
        await SCRAPERS[board.type](page, board, term, add);
        console.log(`  ${term || 'design pages'}: ${hits.size} matching jobs so far (${found} not seen on earlier boards)`);
      }
    } catch (e) {
      error = e.message;
      console.warn(`  failed: ${e.message}`);
    }
    sources.push({ investor: board.investor, board: board.url || 'ycombinator.com/jobs', found: hits.size, unique: found, ok: !error, error });
    await page.close();
  }
  // Full job descriptions for the pop-up (only for jobs that don't have one saved yet).
  await attachDescriptions([...jobs.values()], context);
  await browser.close();

  // "Design Engineer" titles also cover hardware jobs (chips, rockets, mechanical parts).
  // Read each one's description and keep only UI / product design-engineering roles.
  let droppedHardware = 0;
  for (const [id, job] of jobs) {
    if (job.role !== 'Design Engineer') continue;
    let html = '';
    try { html = JSON.parse(await fs.readFile(`data/jd/${job.jd}.json`, 'utf8')).html; } catch {}
    if (!isUiDesignEngineer(job.title, html)) { jobs.delete(id); droppedHardware++; }
  }
  console.log(`Dropped ${droppedHardware} hardware "Design Engineer" jobs after reading their descriptions`);

  const list = [...jobs.values()]
    .sort((a, b) => (b.posted_at || b.first_seen).localeCompare(a.posted_at || a.first_seen));

  const countBy = (key) => list.reduce((acc, j) => {
    for (const v of [].concat(j[key])) acc[v] = (acc[v] || 0) + 1;
    return acc;
  }, {});

  const output = {
    updated_at: today,
    total: list.length,
    // "New" = first seen in the last 24 hours, but not part of the very first scan.
    new_today: (() => {
      const firstEver = list.reduce((m, j) => (j.first_seen < m ? j.first_seen : m), today);
      return list.filter((j) => j.first_seen !== firstEver && Date.parse(today) - Date.parse(j.first_seen) < 864e5).length;
    })(),
    by_role: countBy('role'),
    by_source: countBy('sources'),
    sources,
    jobs: list,
  };

  await fs.mkdir('data/history', { recursive: true });
  await fs.writeFile(OUT_FILE, JSON.stringify(output, null, 2));

  // Keep one copy per day so the dashboard can show earlier days.
  const day = today.slice(0, 10);
  await fs.writeFile(`data/history/${day}.json`, JSON.stringify(output));
  let days = [];
  try { days = JSON.parse(await fs.readFile('data/history/index.json', 'utf8')); } catch { days = []; }
  const entry = { date: day, total: output.total, new_today: output.new_today };
  days = [entry, ...days.filter((d) => d.date !== day)].sort((a, b) => b.date.localeCompare(a.date));
  await fs.writeFile('data/history/index.json', JSON.stringify(days, null, 2));
  console.log(`\nDone: ${list.length} design jobs (${output.new_today} new) written to ${OUT_FILE}`);
  if (sources.every((s) => !s.ok)) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
