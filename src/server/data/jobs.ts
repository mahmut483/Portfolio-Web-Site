import "server-only";
import { requireOwner } from "../auth";
import { adminDb } from "../firebase-admin";
import { extractJob, suggestEdits } from "../ai";
import {
  extractionSchema,
  jobInputSchema,
  suggestionSchema,
  versionLabelSchema,
  type Analysis,
  type CvVersion,
  type Job,
  type JobInput,
  type JobSummary,
  type Suggestion,
} from "@/app/admin/_lib/jobs";
import { analyze, buildEvidence } from "@/app/admin/_lib/match";
import { cvContentSchema } from "@/app/admin/_lib/schema";
import { allowedTermsOf, assembleSuggestions, factsForBullets } from "@/app/admin/_lib/suggest";
import { applySuggestions } from "@/app/admin/_lib/apply";
import { getMasterCv } from "./cv";
import { listAbsences, listFacts, listSkills } from "./facts";

// Job posts (analysis + suggestions) and saved CV versions. Every exported function checks the owner.

const db = () => adminDb();
const now = () => new Date().toISOString();

async function nextId(kind: "job" | "version", prefix: string): Promise<string> {
  const counter = db().collection("meta").doc("counters");
  return db().runTransaction(async (tx) => {
    const n = Number((await tx.get(counter)).data()?.[kind] ?? 0) + 1;
    tx.set(counter, { [kind]: n }, { merge: true });
    return `${prefix}${String(n).padStart(3, "0")}`;
  });
}

function toJob(id: string, d: FirebaseFirestore.DocumentData): Job {
  const suggestions = Array.isArray(d.suggestions)
    ? d.suggestions.map((s: unknown) => suggestionSchema.safeParse(s)).filter((r: { success: boolean }) => r.success).map((r: { data?: Suggestion }) => r.data!)
    : null;
  return {
    id,
    url: String(d.url ?? ""),
    postText: String(d.postText ?? ""),
    extraction: extractionSchema.parse(d.extraction),
    analysis: d.analysis as Analysis,
    suggestions,
    suggestedAt: d.suggestedAt ?? null,
    createdAt: String(d.createdAt ?? ""),
  };
}

// Everything the matching needs, read fresh (the analysis reflects the current CV and fact bank)
async function loadEvidence() {
  const [master, facts, skills, absences] = await Promise.all([getMasterCv(), listFacts(), listSkills(), listAbsences()]);
  return { master, facts, skills, absences, evidence: buildEvidence(master?.content ?? null, facts, skills, absences) };
}

// ── Jobs ─────────────────────────────────────────────────────────────────────

export async function createJob(input: JobInput): Promise<string> {
  await requireOwner();
  const data = jobInputSchema.parse(input);
  const extraction = await extractJob(data.postText);
  const { evidence } = await loadEvidence();
  const analysis = analyze(extraction, evidence, data.postText);
  const id = await nextId("job", "J");
  await db().collection("jobs").doc(id).set({
    url: data.url,
    postText: data.postText,
    extraction,
    analysis,
    suggestions: null,
    suggestedAt: null,
    createdAt: now(),
  });
  return id;
}

export async function listJobs(): Promise<JobSummary[]> {
  await requireOwner();
  const [jobs, versions] = await Promise.all([db().collection("jobs").get(), db().collection("cvVersions").get()]);
  const counts = new Map<string, number>();
  for (const v of versions.docs) {
    const j = v.data().jobId;
    if (j) counts.set(j, (counts.get(j) ?? 0) + 1);
  }
  return jobs.docs
    .map((d) => {
      const x = d.data();
      return {
        id: d.id,
        createdAt: String(x.createdAt ?? ""),
        title: String(x.extraction?.title ?? ""),
        company: String(x.extraction?.company ?? ""),
        percent: Number(x.analysis?.score?.percent ?? 0),
        versions: counts.get(d.id) ?? 0,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getJob(id: string): Promise<Job | null> {
  await requireOwner();
  const snap = await db().collection("jobs").doc(id).get();
  return snap.exists ? toJob(snap.id, snap.data()!) : null;
}

export async function deleteJob(id: string): Promise<void> {
  await requireOwner();
  await db().collection("jobs").doc(id).delete();
}

// Re-run the matching (no AI) after the CV or the fact bank changed
export async function reanalyzeJob(id: string): Promise<{ error?: string }> {
  await requireOwner();
  const ref = db().collection("jobs").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return { error: "İlan bulunamadı." };
  const job = toJob(id, snap.data()!);
  const { evidence } = await loadEvidence();
  await ref.update({ analysis: analyze(job.extraction, evidence, job.postText) });
  return {};
}

// ── Suggestions ──────────────────────────────────────────────────────────────

export async function generateSuggestions(id: string): Promise<{ error?: string }> {
  await requireOwner();
  const ref = db().collection("jobs").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return { error: "İlan bulunamadı." };
  const job = toJob(id, snap.data()!);
  const { master, facts, skills, evidence } = await loadEvidence();
  if (!master) return { error: "Önce Ana CV'yi kaydet." };
  const cv = master.content;

  // Fresh analysis, so the allowed terms match the current evidence
  const analysis = analyze(job.extraction, evidence, job.postText);
  const factsByBullet = factsForBullets(cv, facts);
  const raw = await suggestEdits({ job: job.extraction, cv, factsByBullet, allowedTerms: allowedTermsOf(analysis) });
  const suggestions = assembleSuggestions({ cv, analysis, facts, skills, raw });

  await ref.update({ analysis, suggestions, suggestedAt: now() });
  return {};
}

// ── CV versions ──────────────────────────────────────────────────────────────

function toVersion(id: string, d: FirebaseFirestore.DocumentData): CvVersion {
  return {
    id,
    kind: d.kind === "fixed" ? "fixed" : "job",
    label: String(d.label ?? id),
    jobId: d.jobId ?? null,
    content: cvContentSchema.parse(d.content),
    appliedSuggestions: Array.isArray(d.appliedSuggestions) ? d.appliedSuggestions.map(String) : [],
    createdAt: String(d.createdAt ?? ""),
  };
}

export async function createJobVersion(jobId: string, accepted: string[], label: string): Promise<{ id?: string; error?: string }> {
  await requireOwner();
  const name = versionLabelSchema.safeParse(label);
  if (!name.success) return { error: name.error.issues[0]?.message ?? "Geçersiz ad." };
  const job = await getJob(jobId);
  if (!job) return { error: "İlan bulunamadı." };
  const master = await getMasterCv();
  if (!master) return { error: "Önce Ana CV'yi kaydet." };
  const { content, skipped } = applySuggestions(master.content, job.suggestions ?? [], accepted);
  if (skipped.length) {
    return { error: `Ana CV öneriler oluşturulduktan sonra değişmiş (${skipped.join(", ")}). Önerileri yeniden oluştur.` };
  }
  const id = await nextId("version", "V");
  await db().collection("cvVersions").doc(id).set({
    kind: "job",
    label: name.data,
    jobId,
    content: cvContentSchema.parse(content),
    appliedSuggestions: accepted,
    createdAt: now(),
  });
  return { id };
}

export async function createFixedVersion(label: string): Promise<{ id?: string; error?: string }> {
  await requireOwner();
  const name = versionLabelSchema.safeParse(label);
  if (!name.success) return { error: name.error.issues[0]?.message ?? "Geçersiz ad." };
  const master = await getMasterCv();
  if (!master) return { error: "Önce Ana CV'yi kaydet." };
  const id = await nextId("version", "V");
  await db().collection("cvVersions").doc(id).set({
    kind: "fixed",
    label: name.data,
    jobId: null,
    content: master.content,
    appliedSuggestions: [],
    createdAt: now(),
  });
  return { id };
}

export async function listVersions(): Promise<CvVersion[]> {
  await requireOwner();
  const snap = await db().collection("cvVersions").get();
  return snap.docs.map((d) => toVersion(d.id, d.data())).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getVersion(id: string): Promise<CvVersion | null> {
  await requireOwner();
  const snap = await db().collection("cvVersions").doc(id).get();
  return snap.exists ? toVersion(snap.id, snap.data()!) : null;
}

export async function deleteVersion(id: string): Promise<void> {
  await requireOwner();
  await db().collection("cvVersions").doc(id).delete();
}
