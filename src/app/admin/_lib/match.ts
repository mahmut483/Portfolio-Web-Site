import type { Absence, CvContent, Fact, Skill } from "./schema";
import type { Analysis, Extraction, MatchItem, Requirement } from "./jobs";

// Deterministic matching of a job post's requirements against what the owner can prove: the
// skill dictionary (with aliases), the master CV and the confirmed facts. No AI here: the score and
// the gap report come from code, so they can't be talked up.

// ── Text normalisation ───────────────────────────────────────────────────────

// "C#", "Pixi.JS", "pixi js", "PixiJS" all reduce to comparable tokens
function tokens(s: string): string[] {
  return s
    .toLocaleLowerCase("en")
    .replace(/c#/g, " csharp ")
    .replace(/c\+\+/g, " cpp ")
    .replace(/\.net\b/g, " dotnet ")
    .replace(/\.js\b/g, "js")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ı/g, "i")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export const compact = (s: string) => tokens(s).join("");

// Every run of 1-4 consecutive tokens, joined: "pixi js" and "pixijs" both hit "pixijs"
function grams(s: string): Set<string> {
  const t = tokens(s);
  const out = new Set<string>();
  for (let i = 0; i < t.length; i++) {
    let g = "";
    for (let j = i; j < Math.min(t.length, i + 4); j++) {
      g += t[j];
      out.add(g);
    }
  }
  return out;
}

export function mentions(text: string, spelling: string): boolean {
  const c = compact(spelling);
  return c.length > 0 && grams(text).has(c);
}

// ── Evidence ─────────────────────────────────────────────────────────────────

export type EvidenceSource = { label: string; text: string; factId?: string };

export type Evidence = {
  skills: Skill[];
  absences: Absence[];
  cv: EvidenceSource[]; // master CV sections
  facts: EvidenceSource[]; // confirmed facts only
};

export function buildEvidence(cv: CvContent | null, facts: Fact[], skills: Skill[], absences: Absence[]): Evidence {
  const cvSources: EvidenceSource[] = [];
  if (cv) {
    if (cv.summary) cvSources.push({ label: "About", text: cv.summary });
    for (const e of cv.experience) {
      cvSources.push({ label: `Experience: ${e.company || e.title}`, text: [e.title, ...e.bullets.map((b) => b.text)].join(" \n ") });
    }
    for (const p of cv.projects) {
      cvSources.push({ label: `Projects: ${p.name}`, text: [p.name, p.context, ...p.bullets.map((b) => b.text)].join(" \n ") });
    }
    const skillText = cv.skills.flatMap((g) => g.items).join(", ");
    if (skillText) cvSources.push({ label: "Skills", text: skillText });
    for (const ed of cv.education) cvSources.push({ label: "Education", text: [ed.degree, ed.school, ed.details].join(" ") });
    for (const l of cv.languages) cvSources.push({ label: "Languages", text: `${l.name} ${l.level}` });
  }
  const factSources = facts
    .filter((f) => f.confirmed)
    .map((f) => ({ label: f.id, factId: f.id, text: [f.statement, ...f.tools].join(" \n ") }));
  return { skills, absences, cv: cvSources, facts: factSources };
}

// The dictionary skill a term refers to (by name or alias), if any
export function findSkill(term: string, skills: Skill[]): Skill | null {
  const c = compact(term);
  if (!c) return null;
  return skills.find((s) => [s.name, ...s.aliases].some((sp) => compact(sp) === c)) ?? null;
}

// All spellings worth searching for a term: the term itself plus its dictionary skill's spellings
export function spellingsOf(term: string, skills: Skill[]): string[] {
  const skill = findSkill(term, skills);
  return [...new Set([term, ...(skill ? [skill.name, ...skill.aliases] : [])])].filter((s) => compact(s));
}

// Kinds that code can't prove from keywords ("3+ years", "teamwork", "BSc"): shown for a manual check
const MANUAL_KINDS = new Set<Requirement["kind"]>(["experience", "education", "soft", "other"]);

// The quote must really be in the post (whitespace and case ignored), or the requirement is dropped
export function isGrounded(quote: string, postText: string): boolean {
  const norm = (s: string) => s.toLocaleLowerCase("tr").replace(/[\s ]+/g, " ").replace(/[“”"'’]/g, "").trim();
  const q = norm(quote);
  return q.length >= 2 && norm(postText).includes(q);
}

export function matchRequirement(req: Requirement, ev: Evidence, postText: string): MatchItem {
  const base = { ...req, skill: null as string | null, facts: [] as string[], cv: [] as string[] };
  if (!isGrounded(req.quote, postText)) return { ...base, status: "ungrounded" };

  const spellings = spellingsOf(req.term, ev.skills);
  const skill = findSkill(req.term, ev.skills);
  const hit = (text: string) => spellings.some((sp) => mentions(text, sp));

  if (ev.absences.some((a) => spellings.some((sp) => compact(a.text) === compact(sp)) || hit(a.text))) {
    return { ...base, skill: skill?.name ?? null, status: "absent" };
  }
  const cv = ev.cv.filter((s) => hit(s.text)).map((s) => s.label);
  const facts = ev.facts.filter((s) => hit(s.text)).map((s) => s.factId!);
  const found = cv.length > 0 || facts.length > 0;
  return {
    ...base,
    skill: skill?.name ?? null,
    cv: [...new Set(cv)],
    facts,
    status: found ? "have" : MANUAL_KINDS.has(req.kind) ? "manual" : "missing",
  };
}

export function analyze(extraction: Extraction, ev: Evidence, postText: string): Analysis {
  // The same term twice (e.g. once as "must", once as "nice") counts once, at the higher importance
  const seen = new Map<string, Requirement>();
  for (const r of extraction.requirements) {
    const key = compact(r.term);
    if (!key) continue;
    const prev = seen.get(key);
    if (!prev || (prev.importance === "nice" && r.importance === "must")) seen.set(key, r);
  }
  const items = [...seen.values()].map((r) => matchRequirement(r, ev, postText));

  const scored = items.filter((i) => i.status === "have" || i.status === "missing" || i.status === "absent");
  const must = scored.filter((i) => i.importance === "must");
  const nice = scored.filter((i) => i.importance === "nice");
  const weight = (i: MatchItem) => (i.importance === "must" ? 2 : 1);
  const total = scored.reduce((n, i) => n + weight(i), 0);
  const have = scored.filter((i) => i.status === "have").reduce((n, i) => n + weight(i), 0);

  return {
    items,
    score: {
      percent: total ? Math.round((100 * have) / total) : 0,
      mustHave: must.filter((i) => i.status === "have").length,
      mustTotal: must.length,
      niceHave: nice.filter((i) => i.status === "have").length,
      niceTotal: nice.length,
    },
  };
}
