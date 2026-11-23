import "server-only";
import { z } from "zod";
import { IMPORTANCE, REASON, REQ_KIND, SENIORITY, extractionSchema, type Extraction } from "@/app/admin/_lib/jobs";
import type { CvContent, Fact } from "@/app/admin/_lib/schema";
import { GeminiError, MODELS, generateJson } from "./gemini";

// The two AI steps. Inputs are built here so it's easy to see what leaves the server: the job post,
// and the CV's work content (summary, experience and project bullets, confirmed facts). Never the
// profile (name, email, phone, address, links).

// ── 1. Extract requirements from a post ──────────────────────────────────────

const EXTRACT_SYSTEM = `You read job posts (Turkish or English) and list what the employer asks for.
Rules:
- Only list what the post actually asks for. Do not guess or add common requirements.
- "term": a short English name for the requirement (e.g. "Unity", "C#", "Meta Ads", "After Effects", "3+ years of experience", "Bachelor's degree", "English"). One skill or tool per item; split lists ("Unity, C# and Spine" = 3 items).
- "quote": copy the exact words from the post that state it (same language, same spelling, max 200 characters). Never translate or rephrase the quote.
- "importance": "must" for required/mandatory/aranan nitelikler; "nice" for plus/preferred/tercih sebebi/artı.
- Also list every skill, tool, platform, channel and method the duties name (what you'll do, responsibilities, what you'll learn, sorumluluklar), e.g. "Meta Ads", "Google Ads", "A/B testing", "data analysis", "performance marketing", "creatives". These are "nice" unless the post says they are required. ATS systems match these words, so don't skip them.
- Soft traits ("curiosity", "passion for data", "willing to learn") are kind "soft" with a short term ("Curiosity", "Interest in data").
- "responsibilities": up to 12 short English phrases of what the job does day to day.
- Unknown fields: empty string, seniority "unknown".`;

const EXTRACT_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    company: { type: "string" },
    location: { type: "string" },
    seniority: { type: "string", enum: [...SENIORITY] },
    postLanguage: { type: "string", enum: ["tr", "en", "other"] },
    requirements: {
      type: "array",
      maxItems: 40,
      items: {
        type: "object",
        properties: {
          term: { type: "string" },
          kind: { type: "string", enum: [...REQ_KIND] },
          importance: { type: "string", enum: [...IMPORTANCE] },
          quote: { type: "string" },
        },
        required: ["term", "kind", "importance", "quote"],
      },
    },
    responsibilities: { type: "array", maxItems: 12, items: { type: "string" } },
  },
  required: ["title", "company", "location", "seniority", "postLanguage", "requirements", "responsibilities"],
};

const clip = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

export async function extractJob(postText: string): Promise<Extraction> {
  const raw = (await generateJson({
    model: MODELS.extract,
    system: EXTRACT_SYSTEM,
    prompt: `Job post:\n"""\n${postText}\n"""`,
    schema: EXTRACT_SCHEMA,
    temperature: 0,
  })) as Record<string, unknown>;
  // Trim to the schema limits before validating (the model sometimes runs a little long)
  const reqs = Array.isArray(raw.requirements) ? raw.requirements : [];
  const parsed = extractionSchema.safeParse({
    title: clip(raw.title, 120),
    company: clip(raw.company, 120),
    location: clip(raw.location, 120),
    seniority: SENIORITY.includes(raw.seniority as never) ? raw.seniority : "unknown",
    postLanguage: ["tr", "en"].includes(String(raw.postLanguage)) ? raw.postLanguage : "other",
    requirements: reqs.slice(0, 40).map((r: Record<string, unknown>) => ({
      term: clip(r?.term, 60),
      kind: REQ_KIND.includes(r?.kind as never) ? r.kind : "other",
      importance: r?.importance === "must" ? "must" : "nice",
      quote: clip(r?.quote, 300),
    })).filter((r: { term: string }) => r.term),
    responsibilities: (Array.isArray(raw.responsibilities) ? raw.responsibilities : []).slice(0, 12).map((x: unknown) => clip(x, 200)),
  });
  if (!parsed.success) throw new GeminiError("Gemini'nin ilan özeti beklenen biçimde değil. Tekrar dene.");
  return parsed.data;
}

// ── 2. Suggest edits for a job ───────────────────────────────────────────────

const SUGGEST_SYSTEM = `You tailor a CV to a job post by editing existing lines. You never invent.
Hard rules (code checks every suggestion and throws away any that break them):
- Use only facts present in the given bullet or in the confirmed facts listed for it. No new numbers, tools, companies, results or claims.
- You may add a job term only if it is in "allowedTerms" AND it is already supported by that bullet's own sources.
- Keep the owner's verbs: never upgrade to stronger ones (led, owned, managed, spearheaded...) unless the source already says so.
- Keep scope words (prototype, jam, case study, personal project, AI, internship...).
- Plain, specific English. No buzzwords, no "I/my/we", no em dashes, no exclamation marks, no adverbs like "successfully".
- Bullets: past tense, start with a verb, at most 200 characters, at most 2 added terms.
- Summary ("About"): you may only INSERT allowedTerms (with joining words like "and", "with", "including") into the existing text. Never remove or reword anything.
- Suggest nothing when a line already fits. Fewer, safe suggestions are better than many.`;

const SUGGEST_SCHEMA = {
  type: "object",
  properties: {
    bullets: {
      type: "array",
      maxItems: 12,
      items: {
        type: "object",
        properties: {
          bulletId: { type: "string" },
          newText: { type: "string" },
          addedTerms: { type: "array", maxItems: 2, items: { type: "string" } },
          factIds: { type: "array", items: { type: "string" } },
          reason: { type: "string", enum: [...REASON] },
        },
        required: ["bulletId", "newText", "addedTerms", "factIds", "reason"],
      },
    },
    summary: {
      type: "object",
      properties: {
        newText: { type: "string" },
        addedTerms: { type: "array", maxItems: 3, items: { type: "string" } },
      },
      required: ["newText", "addedTerms"],
    },
  },
  required: ["bullets"],
};

const rawSuggestionSchema = z.object({
  bullets: z
    .array(
      z.object({
        bulletId: z.string(),
        newText: z.string(),
        addedTerms: z.array(z.string()).default([]),
        factIds: z.array(z.string()).default([]),
        reason: z.enum(REASON).catch("add_keyword"),
      }),
    )
    .default([]),
  summary: z.object({ newText: z.string(), addedTerms: z.array(z.string()).default([]) }).nullish(),
});
export type RawSuggestions = z.infer<typeof rawSuggestionSchema>;

export type SuggestInput = {
  job: Extraction;
  cv: CvContent;
  factsByBullet: Map<string, Fact[]>; // confirmed facts each bullet may draw on
  allowedTerms: string[];
};

export async function suggestEdits({ job, cv, factsByBullet, allowedTerms }: SuggestInput): Promise<RawSuggestions> {
  // Work content only. The profile block is deliberately not part of this payload.
  const payload = {
    job: {
      title: job.title,
      seniority: job.seniority,
      requirements: job.requirements.map((r) => ({ term: r.term, importance: r.importance })),
      responsibilities: job.responsibilities,
    },
    allowedTerms,
    summary: cv.summary,
    sections: [
      ...cv.experience.map((e) => ({ kind: "experience", title: e.title, org: e.company, bullets: e.bullets })),
      ...cv.projects.map((p) => ({ kind: "project", title: p.name, org: p.context, bullets: p.bullets })),
    ].map((s) => ({
      ...s,
      bullets: s.bullets
        .filter((b) => b.text.trim())
        .map((b) => ({
          bulletId: b.id,
          text: b.text,
          facts: (factsByBullet.get(b.id) ?? []).map((f) => ({ id: f.id, statement: f.statement, tools: f.tools, qualifiers: f.qualifiers, status: f.status })),
        })),
    })),
  };
  const raw = await generateJson({
    model: MODELS.suggest,
    system: SUGGEST_SYSTEM,
    prompt: `Tailor this CV content to the job. Data (JSON):\n${JSON.stringify(payload)}`,
    schema: SUGGEST_SCHEMA,
    temperature: 0.3,
    thinking: "low",
  });
  const parsed = rawSuggestionSchema.safeParse(raw);
  if (!parsed.success) throw new GeminiError("Gemini'nin önerileri beklenen biçimde değil. Tekrar dene.");
  return parsed.data;
}
