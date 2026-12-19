// Decides whether a "Design Engineer" job is a UI / product design-engineering role
// (React, CSS, Figma, prototyping) or a hardware one (chips, rockets, mechanical parts).
// Titles alone can't tell them apart ("Design Engineer III" at Blue Origin), so this reads
// the full job description and counts signals from each side.

// Words that show up in software / UI design-engineer descriptions.
const UI_SIGNALS = [
  /\breact\b/i, /\bnext\.?js\b/i, /\btypescript\b/i, /\bjavascript\b/i, /\bcss\b/i, /\bhtml\b/i,
  /\btailwind\b/i, /\bfigma\b/i, /\bfront[- ]?end\b/i, /\bui\b/i, /\bux\b/i, /\buser interface/i,
  /\bdesign systems?\b/i, /\bcomponent librar/i, /\bprototyp/i, /\bmicro[- ]?interactions?\b/i,
  /\banimations?\b/i, /\bframer\b/i, /\bswiftui\b/i, /\bweb (app|experience|site)s?\b/i,
  /\bdesigners and engineers\b/i, /\bcraft\b/i, /\bpixel/i, /\bweb\b/i, /\binteraction design/i,
  /\binterfaces?\b/i, /\binteractions\b/i, /\bproduction code\b/i, /\bsoftware\b/i,
];

// Words that show up in hardware design-engineer descriptions.
const HARDWARE_SIGNALS = [
  /\bcad\b/i, /\bsolidworks\b/i, /\bcatia\b/i, /\bnx\b/, /\bcreo\b/i, /\bgd&t\b/i, /\bfea\b/i,
  /\bcfd\b/i, /\bmechanical\b/i, /\bstructural\b/i, /\bthermal\b/i, /\bfluids?\b/i, /\bpropulsion\b/i,
  /\bspacecraft\b/i, /\brocket/i, /\blaunch vehicle/i, /\bavionics\b/i, /\bmachin(ed|ing)\b/i,
  /\bmanufactur/i, /\bfabricat/i, /\btolerance/i, /\bsilicon\b/i, /\brtl\b/i, /\bverilog\b/i,
  /\bsystemverilog\b/i, /\bvhdl\b/i, /\basic\b/i, /\bfpga\b/i, /\bsoc\b/i, /\bsynthesis\b/i,
  /\btiming closure\b/i, /\bsemiconductor/i, /\bwafer/i, /\bphotonic/i, /\boptical\b/i, /\blaser/i,
  /\bqubit/i, /\bcircuit/i, /\bpcb/i, /\banalog\b/i, /\brf\b/i, /\bfilter design\b/i, /\bpackag(e|ing) design\b/i,
  /\bmaterials?\b/i, /\bhardware\b/i, /\bengineering drawings?\b/i, /\bprototype hardware\b/i,
  /\bclearance\b/i, /\bitar\b/i, /\bdefen[cs]e\b/i, /\bmunitions?\b/i,
];

const countHits = (text, list) => list.reduce((n, re) => n + (re.test(text) ? 1 : 0), 0);

// Title words that settle it on their own.
const UI_TITLE = /\b(ui|ux|front[- ]?end|web|design systems?|brand|growth|marketing|ios|android|product|member experience|platform ui|ai tooling)\b/i;

// Returns true to keep the job, false to drop it.
// `html` is the job description (can be empty when none could be fetched).
export function isUiDesignEngineer(title, html) {
  if (UI_TITLE.test(title)) return true;
  const text = (html || '').replace(/<[^>]+>/g, ' ').replace(/&\w+;/g, ' ');
  if (!text.trim()) return true; // no description: keep it rather than lose a real role
  const ui = countHits(text, UI_SIGNALS);
  const hw = countHits(text, HARDWARE_SIGNALS);
  return ui >= 2 && ui > hw;
}
