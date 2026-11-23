import { z } from "zod";
import { cvContentSchema, type CvContent } from "./schema";

// Job posts, their analysis, the AI suggestions and saved CV versions. Shared by the admin client
// components and the server. No personal data lives in this file.

const id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
const text = (max: number) => z.string().trim().max(max);

// ── Job post input ───────────────────────────────────────────────────────────

export const jobInputSchema = z.object({
  postText: z.string().trim().min(80, "İlan metni çok kısa (en az 80 karakter)").max(20000, "İlan metni çok uzun"),
  url: text(400).refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "Bağlantı http:// ya da https:// ile başlamalı"),
});
export type JobInput = z.infer<typeof jobInputSchema>;

// ── What the AI extracts from a post (every requirement carries a verbatim quote) ──────────────

export const REQ_KIND = ["skill", "tool", "domain", "soft", "language", "education", "experience", "other"] as const;
export const REQ_KIND_LABEL: Record<(typeof REQ_KIND)[number], string> = {
  skill: "Beceri",
  tool: "Araç",
  domain: "Alan bilgisi",
  soft: "Kişisel beceri",
  language: "Dil",
  education: "Eğitim",
  experience: "Deneyim",
  other: "Diğer",
};
export const IMPORTANCE = ["must", "nice"] as const;
export const SENIORITY = ["intern", "junior", "mid", "senior", "lead", "unknown"] as const;
export const SENIORITY_LABEL: Record<(typeof SENIORITY)[number], string> = {
  intern: "Stajyer",
  junior: "Junior",
  mid: "Mid",
  senior: "Senior",
  lead: "Lead",
  unknown: "Belirtilmemiş",
};

export const requirementSchema = z.object({
  term: text(60).min(1), // short English name, e.g. "Unity", "Meta Ads", "3+ years experience"
  kind: z.enum(REQ_KIND),
  importance: z.enum(IMPORTANCE),
  quote: text(300), // copied word for word from the post (checked in code)
});
export type Requirement = z.infer<typeof requirementSchema>;

export const extractionSchema = z.object({
  title: text(120),
  company: text(120),
  location: text(120),
  seniority: z.enum(SENIORITY),
  postLanguage: z.enum(["tr", "en", "other"]),
  requirements: z.array(requirementSchema).max(40),
  responsibilities: z.array(text(200)).max(12), // short English paraphrases, context only
});
export type Extraction = z.infer<typeof extractionSchema>;

// ── Deterministic analysis (code only, no AI) ────────────────────────────────

export const MATCH_STATUS = ["have", "missing", "absent", "manual", "ungrounded"] as const;
export type MatchStatus = (typeof MATCH_STATUS)[number];
export const MATCH_STATUS_LABEL: Record<MatchStatus, string> = {
  have: "Var",
  missing: "Eksik",
  absent: "Bende yok",
  manual: "Kendin kontrol et",
  ungrounded: "İlanda bulunamadı",
};

export type MatchItem = Requirement & {
  status: MatchStatus;
  skill: string | null; // the skill dictionary name it matched, if any
  facts: string[]; // confirmed fact ids that mention it
  cv: string[]; // where in the master CV it appears ("Skills", "Experience: Brew Games"...)
};

export type Analysis = {
  items: MatchItem[];
  score: { percent: number; mustHave: number; mustTotal: number; niceHave: number; niceTotal: number };
};

// ── Suggestions ──────────────────────────────────────────────────────────────

export const SUGGESTION_TYPE = ["bullet", "summary", "skill_add", "skill_order"] as const;
export const REASON = ["add_keyword", "mirror_wording", "name_tool", "reorder"] as const;
export const REASON_LABEL: Record<(typeof REASON)[number], string> = {
  add_keyword: "İlandaki bir terimi ekliyor",
  mirror_wording: "İlanın kelimelerini kullanıyor",
  name_tool: "Kullandığın aracı adıyla yazıyor",
  reorder: "İlanla ilgili olanı öne alıyor",
};

export const suggestionSchema = z.object({
  id,
  type: z.enum(SUGGESTION_TYPE),
  // where it applies: bullet id, "summary", or a skill group id
  target: id,
  section: text(120), // human label: "Experience: Brew Games", "About", "Skills: Game Development"
  before: text(1200),
  after: text(1200),
  addedTerms: z.array(text(60)).max(5),
  factIds: z.array(id).max(10),
  reason: z.enum(REASON),
  // filled by the validators: empty = passed
  problems: z.array(text(200)).max(10),
});
export type Suggestion = z.infer<typeof suggestionSchema>;

export type Job = {
  id: string;
  url: string;
  postText: string;
  extraction: Extraction;
  analysis: Analysis;
  suggestions: Suggestion[] | null; // null = not generated yet
  suggestedAt: string | null;
  createdAt: string;
};

export type JobSummary = Pick<Job, "id" | "createdAt"> & {
  title: string;
  company: string;
  percent: number;
  versions: number;
};

// ── Saved CV versions ────────────────────────────────────────────────────────

export const VERSION_KIND = ["job", "fixed"] as const;
export const versionLabelSchema = z.string().trim().min(1, "Ad boş olamaz").max(80);

export type CvVersion = {
  id: string;
  kind: (typeof VERSION_KIND)[number];
  label: string; // "Brew Games · Marketing Developer" or the owner's name for a fixed CV
  jobId: string | null;
  content: CvContent;
  appliedSuggestions: string[];
  createdAt: string;
};

export const cvVersionContentSchema = cvContentSchema;
