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
export const EXCLUDE = /\b(mechanical|electrical|electronics?|rf|asic|analog|digital design|circuit|hardware|structural|structures?|silicon|chip|pcba?|optical|optics|photonic|fpga|verification|validation|physical design|layout|thermal|civil|package|packaging|power|antenna|soc|ic|cpu|gpu|tpu|rtl|dft|emc|bms|hvcb|hvac|sram|memory|logic|mixed[- ]signal|firmware|manufacturing|propulsion|avionics|aircraft|aerospace|vehicle|engine|assembly|harness|wire|wiring|battery|construction|transportation|roadway|highway|data cent(er|re)|process|draftsman|drafter|cad|safety|industrial|mechatronics|motor|solar|grid|substation|marine|naval|networking|interior|lighting|piping|plumbing|test|vlsi|gnc|autopilot|guidance|instrumentation|bess|actuator|robotics|logical|mechanism|mmic|microwave|dfm|dfa|configuration|warhead|production|equipment|valve|tunnel|board|tooling design engineer|design engineer, tooling|product design engineer)\b/i;

// Hardware companies: their "Design Engineer" jobs are mechanical, not UI, so that role is skipped for them.
// Product Designer and Interaction Designer jobs at these companies are still kept.
export const HARDWARE_COMPANIES = /^(anduril|relativity space|rekise marine|zetwerk|re:build manufacturing|hypersonica|castelion|cesiumastro|the boring company|k2 space|proxima fusion|helsing|the exploration company|zipline|dominion dynamics|drivenets|unconventional ai|fractile|intel|blue origin|spacex|mach industries)/i;

// The job boards to scan.
//   type "consider": boards that say "Powered by Consider"
//   type "getro":    boards that say "Powered by Getro"
//   type "a16z":     a16z's own board
//   type "yc":       Y Combinator's public design job pages
export const BOARDS = [
  { investor: 'Y Combinator', type: 'yc' },
  { investor: 'a16z', type: 'a16z', url: 'https://jobs.a16z.com/jobs' },
  { investor: 'Sequoia', type: 'consider', url: 'https://jobs.sequoiacap.com/jobs' },
  { investor: 'Lightspeed', type: 'consider', url: 'https://jobs.lsvp.com/jobs' },
  { investor: 'Kleiner Perkins', type: 'consider', url: 'https://jobs.kleinerperkins.com/jobs' },
  { investor: 'Bessemer', type: 'consider', url: 'https://jobs.bvp.com/jobs' },
  { investor: 'General Catalyst', type: 'getro', url: 'https://jobs.generalcatalyst.com/jobs' },
  { investor: 'Accel', type: 'getro', url: 'https://jobs.accel.com/jobs' },
];

// Different boards spell the same investor differently; these map them to one name.
export const INVESTOR_ALIASES = [
  [/^y ?combinator|^yc$/i, 'Y Combinator'],
  [/andreessen|^a16z/i, 'a16z'],
  [/^sequoia/i, 'Sequoia'],
  [/^lightspeed/i, 'Lightspeed'],
  [/^kleiner/i, 'Kleiner Perkins'],
  [/^bessemer/i, 'Bessemer'],
  [/^general catalyst/i, 'General Catalyst'],
  [/^accel( partners)?$/i, 'Accel'],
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
