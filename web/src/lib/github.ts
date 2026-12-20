// The private applications repository, with the same token classic Jobzy saved in this browser
// (Applications → Connect). Used for "Draft answers" and the "In Applications" status on job cards.
import { store } from './jobs';

const STATUS: Record<string, string> = { drafting: 'Drafting', review: 'To review', approved: 'Ready to apply', applied: 'Applied', interviewing: 'Interviewing', offer: 'Offer', skipped: 'Skipped', rejected: 'Rejected' };
export const fileId = (jobId: string) => jobId.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 90);
const conn = () => ({ repo: store.get('jobzy.apps.repo') || 'romeet9/jobzy-private', token: store.get('jobzy.apps.token') || '' });
export const connected = () => !!conn().token;

async function gh(path: string, opts: RequestInit = {}) {
  const { repo, token } = conn();
  const res = await fetch(`https://api.github.com/repos/${repo}/${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.headers || {}) },
  });
  if (!res.ok) { const e = new Error(`GitHub ${res.status}`) as Error & { status: number }; e.status = res.status; throw e; }
  const text = res.status === 204 ? '' : await res.text();
  return text ? JSON.parse(text) : null;
}

// application id -> status label
export async function loadStatuses(): Promise<Record<string, string>> {
  if (!connected()) return {};
  const r = await gh(`contents/applications/index.json?ref=main&t=${Date.now()}`);
  const bytes = Uint8Array.from(atob(String(r.content).replace(/\n/g, '')), (c) => c.charCodeAt(0));
  const idx = JSON.parse(new TextDecoder().decode(bytes)) as { id: string; status: string }[];
  return Object.fromEntries(idx.map((x) => [x.id, STATUS[x.status] || x.status]));
}
export const draft = (jobId: string) => gh('actions/workflows/draft.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { job_id: jobId } }) });
