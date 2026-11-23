import type { RawSuggestions } from "@/server/ai";
import type { Analysis, Suggestion } from "./jobs";
import { compact, findSkill, mentions } from "./match";
import type { CvContent, Fact, Skill } from "./schema";
import { validateBullet, validateSummary } from "./validate";

// Turns the AI's raw suggestions into reviewed ones: each is checked by the validators (problems
// filled in), plus the deterministic skill suggestions. Pure: no I/O, so it is easy to test.

export function allowedTermsOf(analysis: Analysis): string[] {
  return [...new Set(analysis.items.filter((i) => i.status === "have").flatMap((i) => [i.term, ...(i.skill ? [i.skill] : [])]))];
}

// The confirmed facts a bullet may draw on: the ones linked to it, plus those on the card with the
// same name as its company / project
export function factsForBullets(cv: CvContent, facts: Fact[]): Map<string, Fact[]> {
  const confirmed = facts.filter((f) => f.confirmed);
  const byId = new Map(confirmed.map((f) => [f.id, f]));
  const out = new Map<string, Fact[]>();
  const sections = [
    ...cv.experience.map((e) => ({ org: e.company, bullets: e.bullets })),
    ...cv.projects.map((p) => ({ org: p.name, bullets: p.bullets })),
  ];
  for (const s of sections) {
    const sameCard = confirmed.filter((f) => s.org && compact(f.context) === compact(s.org));
    for (const b of s.bullets) {
      const linked = b.factIds.map((fid) => byId.get(fid)).filter((f): f is Fact => Boolean(f));
      out.set(b.id, [...new Map([...linked, ...sameCard].map((f) => [f.id, f])).values()]);
    }
  }
  return out;
}

function skillSuggestions(cv: CvContent, analysis: Analysis, skills: Skill[], startAt: number): Suggestion[] {
  const out: Suggestion[] = [];
  let n = startAt;
  const have = analysis.items.filter((i) => i.status === "have");
  const groups = cv.skills.filter((g) => g.items.length);
  const listed = () => cv.skills.flatMap((g) => g.items).join(", ") + ", " + out.flatMap((o) => o.addedTerms).join(", ");
  const tokensOf = (x: string) => new Set(x.toLocaleLowerCase("en").split(/[^a-z0-9#+]+/).filter((t) => t.length > 1));

  // 1. Evidenced job skills that the Skills section doesn't list yet ("C#" counts as listed when
  //    "Unity C#" is there)
  for (const item of have) {
    const skill = item.skill ? skills.find((s) => s.name === item.skill) : findSkill(item.term, skills);
    if (!skill || [skill.name, ...skill.aliases].some((sp) => mentions(listed(), sp))) continue;
    // The group whose items look most like it: shared words first ("Meta Ads" ~ "Google Ads"),
    // then the same dictionary category
    const words = tokensOf(skill.name);
    const score = (g: (typeof groups)[number]) =>
      g.items.reduce(
        (sum, it) =>
          sum + ([...tokensOf(it)].some((t) => words.has(t)) ? 10 : 0) + (findSkill(it, skills)?.category === skill.category ? 1 : 0),
        0,
      );
    const group = [...groups].sort((a, b) => score(b) - score(a))[0];
    if (!group) continue;
    out.push({
      id: `s${n++}`,
      type: "skill_add",
      target: group.id,
      section: `Skills: ${group.label || "—"}`,
      before: group.items.join(", "),
      after: [...group.items, skill.name].join(", "),
      addedTerms: [skill.name],
      factIds: item.facts,
      reason: "add_keyword",
      problems: [],
    });
  }

  // 2. Within each group, the skills the job asks for first ("Unity C#" matches "Unity" and "C#")
  const wanted = (it: string) =>
    have.some((h) => [h.term, h.skill ?? ""].some((t) => t && (mentions(it, t) || mentions(t, it))));
  for (const g of groups) {
    const ordered = [...g.items.filter(wanted), ...g.items.filter((it) => !wanted(it))];
    if (ordered.join("|") === g.items.join("|")) continue;
    out.push({
      id: `s${n++}`,
      type: "skill_order",
      target: g.id,
      section: `Skills: ${g.label || "—"}`,
      before: g.items.join(", "),
      after: ordered.join(", "),
      addedTerms: [],
      factIds: [],
      reason: "reorder",
      problems: [],
    });
  }
  return out;
}

export function assembleSuggestions({
  cv,
  analysis,
  facts,
  skills,
  raw,
}: {
  cv: CvContent;
  analysis: Analysis;
  facts: Fact[];
  skills: Skill[];
  raw: RawSuggestions;
}): Suggestion[] {
  const allowedTerms = allowedTermsOf(analysis);
  const factsByBullet = factsForBullets(cv, facts);

  const bullets = new Map<string, { b: CvContent["experience"][number]["bullets"][number]; section: string }>([
    ...cv.experience.flatMap((e) => e.bullets.map((b) => [b.id, { b, section: `Experience: ${e.company || e.title}` }] as const)),
    ...cv.projects.flatMap((p) => p.bullets.map((b) => [b.id, { b, section: `Projects: ${p.name}` }] as const)),
  ]);

  const suggestions: Suggestion[] = [];
  let n = 1;
  const seenBullets = new Set<string>();
  for (const s of raw.bullets) {
    const hit = bullets.get(s.bulletId);
    if (!hit || seenBullets.has(s.bulletId)) continue;
    seenBullets.add(s.bulletId);
    const sourceFacts = factsByBullet.get(s.bulletId) ?? [];
    const after = s.newText.trim().slice(0, 1200);
    const problems = validateBullet(after, s.addedTerms, {
      before: hit.b.text,
      sources: [hit.b.text, ...sourceFacts.map((f) => [f.statement, ...f.tools].join(" "))],
      facts: sourceFacts,
      skills,
      allowedTerms,
    });
    suggestions.push({
      id: `s${n++}`,
      type: "bullet",
      target: s.bulletId,
      section: hit.section,
      before: hit.b.text,
      after,
      addedTerms: s.addedTerms.map((t) => t.slice(0, 60)).slice(0, 5),
      factIds: s.factIds.filter((fid) => sourceFacts.some((f) => f.id === fid)).slice(0, 10),
      reason: s.reason,
      problems,
    });
  }
  if (raw.summary?.newText.trim() && cv.summary.trim()) {
    const after = raw.summary.newText.trim().slice(0, 1200);
    suggestions.push({
      id: `s${n++}`,
      type: "summary",
      target: "summary",
      section: "About",
      before: cv.summary,
      after,
      addedTerms: raw.summary.addedTerms.map((t) => t.slice(0, 60)).slice(0, 5),
      factIds: [],
      reason: "add_keyword",
      problems: validateSummary(cv.summary, after, raw.summary.addedTerms, allowedTerms),
    });
  }
  suggestions.push(...skillSuggestions(cv, analysis, skills, n));

  // A rewrite that adds a term must really mention it (catches "added" terms the text lacks)
  for (const s of suggestions) {
    if (s.type === "bullet" && s.addedTerms.some((t) => !mentions(s.after, t)) && !s.problems.length) {
      s.problems.push("Eklendiği söylenen terim metinde yok.");
    }
  }

  return suggestions;
}
