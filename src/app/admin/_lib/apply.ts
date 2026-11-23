import type { Suggestion } from "./jobs";
import type { CvContent } from "./schema";

// Applies the accepted suggestions to a copy of the master CV. A suggestion whose "before" no longer
// matches the master (the CV changed since) is skipped and reported.
export function applySuggestions(cv: CvContent, suggestions: Suggestion[], accepted: string[]): { content: CvContent; skipped: string[] } {
  const next: CvContent = structuredClone(cv);
  const skipped: string[] = [];
  for (const s of suggestions) {
    if (!accepted.includes(s.id) || s.problems.length) continue;
    let ok = false;
    if (s.type === "bullet") {
      for (const sec of [...next.experience, ...next.projects]) {
        const b = sec.bullets.find((x) => x.id === s.target);
        if (b && b.text === s.before) {
          b.text = s.after;
          ok = true;
        }
      }
    } else if (s.type === "summary") {
      if (next.summary === s.before) {
        next.summary = s.after;
        ok = true;
      }
    } else {
      // Skill suggestions apply to the group as it is now, so several for one group can be accepted
      const g = next.skills.find((x) => x.id === s.target);
      if (g && s.type === "skill_add") {
        for (const term of s.addedTerms) if (!g.items.includes(term)) g.items.push(term);
        ok = true;
      } else if (g && s.type === "skill_order") {
        const order = s.after.split(/,\s*/).filter(Boolean);
        const rank = (it: string) => (order.includes(it) ? order.indexOf(it) : order.length);
        g.items = [...g.items].sort((x, y) => rank(x) - rank(y));
        ok = true;
      }
    }
    if (!ok) skipped.push(s.id);
  }
  return { content: next, skipped };
}
