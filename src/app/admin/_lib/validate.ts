import { lintText } from "./lint";
import { compact, findSkill, mentions } from "./match";
import type { Fact, Skill } from "./schema";

// Code-enforced rules for AI suggestions. A suggestion that breaks any of them never reaches the
// owner as an option (it is listed as "elendi" with the reason). Messages are Turkish.

// Verbs that claim ownership or leadership: allowed only when the owner's own source text uses one
const STRONG_VERBS: Record<string, string[]> = {
  lead: ["led", "lead", "leads", "leading"],
  own: ["owned", "own", "owns", "owning"],
  head: ["headed", "head", "heads", "heading"],
  direct: ["directed", "direct", "directs", "directing"],
  manage: ["managed", "manage", "manages", "managing"],
  supervise: ["supervised", "supervise", "supervising"],
  oversee: ["oversaw", "oversee", "overseeing", "overseen"],
  mentor: ["mentored", "mentor", "mentoring"],
  found: ["founded", "co-founded", "cofounded"],
  launch: ["launched", "launch", "launching"],
  architect: ["architected", "architect", "architecting"],
  drive: ["drove", "drive", "driving", "driven"],
  orchestrate: ["orchestrated", "orchestrate"],
  champion: ["championed", "champion"],
};

// Scope words: if the source says it, the rewrite must keep saying it
const SCOPE_WORDS = ["prototype", "game jam", "jam", "case study", "personal project", "coursework", "school project", "ai", "ai-assisted", "intern", "internship", "freelance"];

// Words a summary insertion may use to fit an evidenced term in
const GLUE = new Set(["and", "with", "including", "in", "for", "using", "of", "on", "to", "a", "an", "the", "as", "&"]);

const words = (s: string) => s.toLocaleLowerCase("en").match(/[a-z0-9#+.]+(?:[-'][a-z0-9#+.]+)*/g) ?? [];
// Standalone numbers only: "40", "1.5", "40%"; not the digits inside names like "HTML5" or "2D"
const numbers = (s: string) => (s.match(/(?<![A-Za-z0-9])\d+(?:[.,]\d+)?(?![A-Za-z])/g) ?? []).map((n) => n.replace(",", "."));

function verbFamilies(s: string): Set<string> {
  const w = new Set(words(s));
  return new Set(Object.entries(STRONG_VERBS).filter(([, forms]) => forms.some((f) => w.has(f))).map(([k]) => k));
}

// Lint issues of `after` that `before` didn't already have (the owner's own text isn't blamed on the AI)
function newLintIssues(before: string, after: string, maxChars: number): string[] {
  const old = new Set(lintText(before, { maxChars: Math.max(maxChars, before.length) }).map((i) => i.code + (i.match ?? "")));
  return lintText(after, { maxChars: Math.max(maxChars, before.length) })
    .filter((i) => !old.has(i.code + (i.match ?? "")))
    .map((i) => i.message);
}

export type BulletContext = {
  before: string;
  sources: string[]; // the bullet itself + the confirmed facts it may draw on
  facts: Fact[]; // those facts (for qualifiers)
  skills: Skill[];
  allowedTerms: string[]; // job terms the owner has evidence for
};

export function validateBullet(after: string, addedTerms: string[], ctx: BulletContext): string[] {
  const problems: string[] = [];
  const a = after.trim();
  const sourceText = ctx.sources.join(" \n ");
  if (!a) return ["Boş metin."];
  if (a === ctx.before.trim()) return ["Değişiklik yok."];

  problems.push(...newLintIssues(ctx.before, a, 200));

  // No new numbers
  const known = new Set(numbers(sourceText));
  const newNums = numbers(a).filter((n) => !known.has(n));
  if (newNums.length) problems.push(`Kaynakta olmayan sayı: ${newNums.join(", ")}.`);

  // No new tools/skills: every dictionary skill named must be in this bullet's own sources
  const named = ctx.skills.filter((s) => [s.name, ...s.aliases].some((sp) => mentions(a, sp)));
  const unsupported = named.filter((s) => ![s.name, ...s.aliases].some((sp) => mentions(sourceText, sp)));
  if (unsupported.length) problems.push(`Bu maddenin kaynağında olmayan araç/beceri: ${unsupported.map((s) => s.name).join(", ")}.`);

  // No new proper names (capitalised words after the first) that the sources don't contain
  const tokens = a.split(/\s+/);
  const newNames = tokens
    .slice(1)
    .map((t) => t.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9#+]+$/g, ""))
    .filter((t) => /^[A-Z]/.test(t) && !mentions(sourceText, t) && !ctx.allowedTerms.some((x) => compact(x) === compact(t)));
  if (newNames.length) problems.push(`Kaynakta olmayan ad: ${[...new Set(newNames)].join(", ")}.`);

  // Verb strength can't go above the owner's own wording
  const srcVerbs = verbFamilies(sourceText);
  const stronger = [...verbFamilies(a)].filter((v) => !srcVerbs.has(v));
  if (stronger.length) problems.push(`Kaynakta olmayan güçlü fiil (${stronger.join(", ")}): sahiplik abartılmış.`);

  // Scope words and the facts' qualifiers that the bullet had must stay
  const keep = [...SCOPE_WORDS, ...ctx.facts.flatMap((f) => f.qualifiers)];
  const dropped = keep.filter((k) => mentions(ctx.before, k) && !mentions(a, k));
  if (dropped.length) problems.push(`Kapsam bilgisi silinmiş: ${[...new Set(dropped)].join(", ")}.`);

  // Added terms: only evidenced job terms, at most two, and they must really be in the text
  const notAllowed = addedTerms.filter((t) => !ctx.allowedTerms.some((x) => compact(x) === compact(t)));
  if (notAllowed.length) problems.push(`Kanıtı olmayan terim: ${notAllowed.join(", ")}.`);
  if (addedTerms.length > 2) problems.push("Bir maddeye en fazla 2 terim eklenebilir.");
  const missingTerms = addedTerms.filter((t) => !mentions(a, t));
  if (missingTerms.length) problems.push(`Eklendiği söylenen terim metinde yok: ${missingTerms.join(", ")}.`);

  if (a.length > Math.max(200, Math.round(ctx.before.length * 1.35))) problems.push("Madde çok uzamış.");
  return problems;
}

// About/summary: only insertions of evidenced terms (and a few joining words), nothing removed
export function validateSummary(before: string, after: string, addedTerms: string[], allowedTerms: string[]): string[] {
  const problems: string[] = [];
  const a = after.trim();
  if (!a || a === before.trim()) return ["Değişiklik yok."];

  const b = words(before);
  const w = words(a);
  // `before` must be a subsequence of `after`: every original word kept, in order
  let i = 0;
  const inserted: string[] = [];
  for (const word of w) {
    if (i < b.length && word === b[i]) i++;
    else inserted.push(word);
  }
  if (i < b.length) problems.push("Özgün metinden kelime silinmiş ya da değiştirilmiş; sadece ekleme yapılabilir.");

  const allowedWords = new Set(allowedTerms.flatMap((t) => words(t)));
  const stray = inserted.filter((x) => !GLUE.has(x) && !allowedWords.has(x));
  if (stray.length) problems.push(`Kanıtı olmayan eklenen kelime: ${[...new Set(stray)].join(", ")}.`);

  const notAllowed = addedTerms.filter((t) => !allowedTerms.some((x) => compact(x) === compact(t)));
  if (notAllowed.length) problems.push(`Kanıtı olmayan terim: ${notAllowed.join(", ")}.`);
  if (addedTerms.length > 3) problems.push("Özete en fazla 3 terim eklenebilir.");
  if (numbers(a).some((n) => !numbers(before).includes(n))) problems.push("Özete yeni sayı eklenmiş.");

  problems.push(...newLintIssues(before, a, 1200));
  return problems;
}

// A skill may be added to the CV only if it is in the dictionary and evidenced somewhere
export function canAddSkill(term: string, skills: Skill[], evidenced: boolean): boolean {
  return evidenced && findSkill(term, skills) !== null;
}
