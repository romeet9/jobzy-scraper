// Everything you might want to change lives in this file.

// Searches typed into each job board. Each board is searched once per term.
export const SEARCH_TERMS = ['Product Designer', 'Interaction Designer', 'Design Engineer'];

// Which job titles count, and the role label each one gets in the JSON.
export const ROLES = [
  { role: 'Product Designer', match: /\bproduct design(er)?\b/i },
  { role: 'Interaction Designer', match: /\binteraction design(er)?\b/i },
  { role: 'Design Engineer', match: /\bdesign (engineer|technologist)\b/i },
];

// Titles containing these words are dropped. This removes hardware "design engineer" jobs (chips, circuits, mechanical).
export const EXCLUDE = /\b(mechanical|electrical|rf|asic|analog|digital design|circuit|hardware|structural|silicon|chip|pcb|optical|fpga|verification|physical design|layout|thermal|civil|packaging|power|antenna|soc|ic|cpu|gpu|mixed[- ]signal|firmware|manufacturing|propulsion|avionics|battery)\b/i;

// The job boards to scan.
//   type "consider": boards that say "Powered by Consider"
//   type "getro":    boards that say "Powered by Getro"
//   type "a16z":     a16z's own board
//   type "yc":       Y Combinator's public design job pages
export const BOARDS = [
  { investor: 'Y Combinator', type: 'yc' },
  { investor: 'Andreessen Horowitz (a16z)', type: 'a16z', url: 'https://jobs.a16z.com/jobs' },
  { investor: 'Sequoia Capital', type: 'consider', url: 'https://jobs.sequoiacap.com/jobs' },
  { investor: 'Lightspeed Venture Partners', type: 'consider', url: 'https://jobs.lsvp.com/jobs' },
  { investor: 'Kleiner Perkins', type: 'consider', url: 'https://jobs.kleinerperkins.com/jobs' },
  { investor: 'Bessemer Venture Partners', type: 'consider', url: 'https://jobs.bvp.com/jobs' },
  { investor: 'General Catalyst', type: 'getro', url: 'https://jobs.generalcatalyst.com/jobs' },
  { investor: 'Accel', type: 'getro', url: 'https://jobs.accel.com/jobs' },
];

// YC public pages to read (each shows ~20 recent design jobs).
export const YC_PAGES = [
  'https://www.ycombinator.com/jobs/role/design',
  'https://www.ycombinator.com/jobs/role/designer',
  ...['san-francisco', 'new-york', 'los-angeles', 'seattle', 'boston', 'austin', 'chicago', 'india', 'remote']
    .map((loc) => `https://www.ycombinator.com/jobs/role/designer/${loc}`),
];

// Safety limits so one board can't run forever.
export const MAX_LOAD_MORE = 25; // how many times to press "load more" per search
export const STOP_AFTER_EMPTY_PAGES = 3; // stop when this many loads in a row add no matching jobs
