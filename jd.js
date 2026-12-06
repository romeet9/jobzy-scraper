// Collects the full job description for each job and saves it to data/jd/<id>.json,
// so the dashboard can show it in a pop-up without making the main file huge.
//
// Order of attempts for each job:
//   1. The hiring system's public job API (Greenhouse, Lever, Ashby): clean and fast.
//   2. The job page itself, opened in the headless browser (YC, Getro, a16z or the company site).
// Descriptions already saved on an earlier day are reused, so each job is fetched once.
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import sanitizeHtml from 'sanitize-html';
import { extractExperience, parseListedExperience, estimateFromTitle } from './experience.js';

const DIR = 'data/jd';
const MAX_CHARS = 60000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const jdFileId = (id) => crypto.createHash('sha1').update(id).digest('hex').slice(0, 16);

const decodeEntities = (s) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

// Keep only simple formatting; strip scripts, styles, images, attributes and links' tracking.
export function clean(html) {
  const out = sanitizeHtml(html || '', {
    allowedTags: ['p', 'br', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'blockquote'],
    allowedAttributes: { a: ['href'] },
    allowedSchemes: ['https', 'http', 'mailto'],
    transformTags: {
      h1: 'h3', h2: 'h3', h3: 'h4', h4: 'h4', h5: 'h4', h6: 'h4', b: 'strong', i: 'em',
      a: (tagName, attribs) => ({ tagName: 'a', attribs: { href: attribs.href || '' } }),
    },
    exclusiveFilter: (frame) => ['p', 'li', 'h3', 'h4', 'strong'].includes(frame.tag) && !frame.text.trim() && !frame.mediaChildren?.length,
  })
    .replace(/(<br\s*\/?>\s*){3,}/g, '<br><br>')
    .trim();
  return out.length > MAX_CHARS ? out.slice(0, MAX_CHARS) : out;
}

// A short plain-text preview for the job card (first ~320 characters of the description).
export function preview(html) {
  const t = html.replace(/<\/(p|li|h3|h4)>/g, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  if (t.length <= 320) return t;
  const cut = t.slice(0, 320);
  return cut.slice(0, cut.lastIndexOf(' ')) + '…';
}

const textLength = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().length;

async function getJson(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'jobzy-scraper (daily design jobs digest)' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

// ---------- 1. Public job APIs ----------
const ashbyBoards = new Map();

async function fromApi(url) {
  if (!url) return null;
  let m;
  if ((m = url.match(/greenhouse\.io\/(?:embed\/job_app\?for=)?([^/?#]+)\/jobs\/(\d+)/))) {
    const j = await getJson(`https://boards-api.greenhouse.io/v1/boards/${m[1]}/jobs/${m[2]}`);
    return { html: clean(decodeEntities(j.content || '')), source: 'greenhouse' };
  }
  if ((m = url.match(/jobs\.(?:eu\.)?lever\.co\/([^/?#]+)\/([0-9a-f-]{36})/i))) {
    const host = url.includes('.eu.lever.co') ? 'api.eu.lever.co' : 'api.lever.co';
    const j = await getJson(`https://${host}/v0/postings/${m[1]}/${m[2]}`);
    const lists = (j.lists || []).map((l) => `<h4>${sanitizeHtml(l.text || '')}</h4><ul>${l.content || ''}</ul>`).join('');
    return { html: clean(`${j.description || ''}${lists}${j.additional || ''}`), source: 'lever' };
  }
  if ((m = url.match(/jobs\.ashbyhq\.com\/([^/?#]+)\/([0-9a-f-]{36})/i))) {
    const org = decodeURIComponent(m[1]);
    if (!ashbyBoards.has(org)) {
      ashbyBoards.set(org, getJson(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(org)}?includeCompensation=true`).catch(() => ({ jobs: [] })));
    }
    const board = await ashbyBoards.get(org);
    const j = (board.jobs || []).find((x) => x.id === m[2] || (x.jobUrl || '').includes(m[2]));
    return j ? { html: clean(j.descriptionHtml || ''), source: 'ashby' } : null;
  }
  return null;
}

// ---------- 2. The job page itself ----------
async function fromPage(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  const html = await page.evaluate(() => {
    // Pages that publish schema.org JobPosting data (YC, most careers sites and many job boards).
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const items = [].concat(JSON.parse(s.textContent));
        for (const it of items.flatMap((x) => x['@graph'] || [x])) {
          if (it['@type'] === 'JobPosting' && it.description) return it.description;
        }
      } catch {}
    }
    // Otherwise: the most text-heavy description-like block on the page.
    const sel = '[class*="description" i], [class*="job-body" i], [data-testid*="description" i], [class*="posting" i], article, main';
    let best = null, bestLen = 0;
    for (const el of document.querySelectorAll(sel)) {
      const len = (el.innerText || '').trim().length;
      if (len > bestLen && len < 40000) { best = el; bestLen = len; }
    }
    return best && bestLen > 300 ? best.innerHTML : '';
  });
  return { html: clean(/&lt;\w/.test(html) ? decodeEntities(html) : html), source: 'page' };
}

export async function attachDescriptions(jobs, context) {
  await fs.mkdir(DIR, { recursive: true });
  const existing = new Set((await fs.readdir(DIR)).map((f) => f.replace(/\.json$/, '')));
  const todo = [];
  for (const job of jobs) {
    const fid = jdFileId(job.id);
    if (existing.has(fid)) {
      job.jd = fid;
      try {
        const html = JSON.parse(await fs.readFile(`${DIR}/${fid}.json`, 'utf8')).html;
        job.summary = preview(html);
        job.exp = extractExperience(html);
      } catch {}
    } else todo.push(job);
  }
  console.log(`\nJob descriptions: ${jobs.length - todo.length} already saved, ${todo.length} to fetch`);

  const save = async (job, result) => {
    if (!result || textLength(result.html) < 200) return false;
    const fid = jdFileId(job.id);
    await fs.writeFile(`${DIR}/${fid}.json`, JSON.stringify({ id: job.id, source: result.source, fetched_at: new Date().toISOString(), html: result.html }));
    job.jd = fid;
    job.summary = preview(result.html);
    job.exp = extractExperience(result.html);
    return true;
  };

  // Pass 1: public APIs, a few at a time.
  const needPage = [];
  for (let i = 0; i < todo.length; i += 6) {
    await Promise.all(todo.slice(i, i + 6).map(async (job) => {
      const ok = await fromApi(job.apply_url).then((r) => save(job, r)).catch(() => false);
      if (!ok) needPage.push(job);
    }));
  }
  console.log(`  ${todo.length - needPage.length} from hiring-system APIs, ${needPage.length} need their job page`);

  // Pass 2: open the job page (board page first, then the company's own page).
  const page = await context.newPage();
  let fromPages = 0;
  for (const job of needPage) {
    for (const url of [job.job_page, job.apply_url].filter(Boolean)) {
      try {
        if (await save(job, await fromPage(page, url))) { fromPages++; break; }
      } catch {}
    }
    await sleep(600);
  }
  await page.close();

  // Years of experience: YC's own field first, then the description, then an estimate from the title.
  for (const job of jobs) {
    job.exp = parseListedExperience(job.experience) || job.exp || estimateFromTitle(job.title) || null;
  }
  const stated = jobs.filter((j) => j.exp && !j.exp.estimated).length;
  console.log(`  experience: ${stated} stated, ${jobs.filter((j) => j.exp?.estimated).length} estimated from title, ${jobs.filter((j) => !j.exp).length} unknown`);
  console.log(`  ${fromPages} from job pages, ${needPage.length - fromPages} without a description`);
}
