// Works out how many years of experience a job asks for, from its description.
// Returns { min, max, text } (max is null for "5+ years"), or null when the description doesn't say.
//
// How it decides:
//   - finds phrases like "5+ years", "3-5 years", "at least four years", "minimum of 2 yrs"
//   - keeps only ones that talk about experience (e.g. "of product design experience", "designing")
//   - drops ones about other things (vesting, company age, "in the next 2 years")
//   - prefers the first match inside the requirements part of the description

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15 };

function toText(html) {
  return String(html || '')
    .replace(/<\/(p|li|h3|h4|br)>|<br\s*\/?>/gi, ' . ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&[a-z]+;/g, ' ')
    .replace(/[‐-―−]/g, '-')
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen)\b(?=\s*(\(\d+\)\s*)?(\+|plus|or more)?\s*(-|to)?\s*\w*\s*(years?|yrs?))/gi, (w) => String(WORDS[w.toLowerCase()]))
    .replace(/\(\d+\)/g, ' ')
    .replace(/\s+/g, ' ');
}

const YEARS = /(?:(minimum of|at least|min\.?|over|more than|a minimum of)\s*)?(\d{1,2}(?:\.5)?)\s*(\+|plus)?\s*(?:(?:-|to|–)\s*(\d{1,2})\s*\+?\s*)?(?:or more\s*)?(?:years?|yrs?)(?:'|’)?/gi;
const ABOUT_EXPERIENCE = /experience|\bacross\b|\bexp\b|background|working (?:in|as|on|with)|\bin (?:a |an )?(?:product|ux|ui|interaction|design|visual|digital|b2b|saas|frontend|front-end|software|startup|consumer|agency)|designing|designer|professional|industry|hands-on|track record|shipping|building|crafting|role|practice/i;
const NOT_EXPERIENCE = /vest|cliff|equity|runway|warranty|old\b|of age|founded|in business|since|anniversary|tenure|sabbatical|in a row|ago\b|annually|per year|a year\b|each year|every year|years? (?:of|in) (?:operation|existence|growth)/i;
const BEFORE_BAD = /(next|past|last|within|first|every|per|each|over the|for the|in the|after|age of|aged)\s*$/i;
const REQUIREMENTS = /(requirements|qualifications|what you(?:'|’)?ll bring|what you bring|you bring|you have|about you|who you are|you might be|you are a|what we(?:'|’)?re looking for|we(?:'|’)?re looking for|must[- ]haves?|ideal candidate|you should have|skills|what you need|experience)/i;

export function extractExperience(html) {
  const text = toText(html);
  if (!text) return null;
  const reqAt = text.search(REQUIREMENTS);
  const hits = [];
  for (const m of text.matchAll(YEARS)) {
    const min = parseFloat(m[2]);
    const max = m[4] ? parseInt(m[4], 10) : null;
    if (min > 20 || (max != null && (max > 25 || max < min))) continue;
    const before = text.slice(Math.max(0, m.index - 40), m.index);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 110);
    if (BEFORE_BAD.test(before)) continue;
    if (NOT_EXPERIENCE.test(m[0] + after.slice(0, 40)) || NOT_EXPERIENCE.test(before.slice(-25))) continue;
    if (!ABOUT_EXPERIENCE.test(after) && !/experience/i.test(before.slice(-30))) continue;
    const snippet = (m[0] + after).split(/\s\.\s|[.;•]\s/)[0].trim().slice(0, 120);
    hits.push({ min, max, text: snippet, at: m.index });
  }
  if (!hits.length) return null;
  const inReq = reqAt >= 0 ? hits.filter((h) => h.at >= reqAt) : [];
  const pick = (inReq.length ? inReq : hits)[0];
  return { min: pick.min, max: pick.max, text: pick.text };
}

// YC lists experience as e.g. "3+ years" or "Any (new grads ok)".
export function parseListedExperience(s) {
  if (!s) return null;
  if (/any|new grad/i.test(s)) return { min: 0, max: null, text: s };
  const m = String(s).match(/(\d{1,2})\s*(\+)?\s*(?:-|to)?\s*(\d{1,2})?/);
  return m ? { min: parseInt(m[1], 10), max: m[3] ? parseInt(m[3], 10) : null, text: s } : null;
}

// When a description gives no number, a rough estimate from the job title (shown as "estimated").
const TITLE_LEVELS = [
  [/\b(intern|internship|new grad|graduate|early career|apprentice)\b/i, 0],
  [/\b(junior|jr\.?|associate|entry)\b/i, 0],
  [/\b(head of|director|vp|vice president)\b/i, 10],
  [/\bprincipal\b/i, 10],
  [/\bstaff\b/i, 8],
  [/\b(lead|manager)\b/i, 6],
  [/\b(senior|sr\.?)\b/i, 5],
  [/\bfounding\b/i, 4],
];
export function estimateFromTitle(title) {
  const hit = TITLE_LEVELS.find(([re]) => re.test(title || ''));
  return hit ? { min: hit[1], max: null, text: 'Estimated from the job title', estimated: true } : null;
}
