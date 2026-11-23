"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { jobInputSchema } from "../../_lib/jobs";
import type { ActionResult } from "../../_lib/schema";
import { GeminiError } from "@/server/gemini";
import {
  createFixedVersion,
  createJob,
  createJobVersion,
  deleteJob,
  deleteVersion,
  generateSuggestions,
  reanalyzeJob,
} from "@/server/data/jobs";

// Every action validates its input and goes through the data layer, which calls requireOwner().

const docId = z.string().regex(/^[A-Za-z0-9_-]{1,60}$/);
const ids = z.array(z.string().regex(/^[A-Za-z0-9_-]{1,40}$/)).max(60);

// AI failures come back as a readable Turkish message instead of a crash
async function guard(fn: () => Promise<{ error?: string } | void>): Promise<ActionResult> {
  try {
    const r = await fn();
    if (r && r.error) return { ok: false, error: r.error };
  } catch (e) {
    if (e instanceof GeminiError) return { ok: false, error: e.message };
    throw e;
  }
  refresh();
  return { ok: true };
}

export async function createJobAction(input: unknown): Promise<ActionResult> {
  const parsed = jobInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Geçersiz veri." };
  let id = "";
  const result = await guard(async () => {
    id = await createJob(parsed.data);
  });
  if (!result.ok) return result;
  redirect(`/admin/jobs/${id}`);
}

export async function reanalyzeJobAction(id: unknown): Promise<ActionResult> {
  const ok = docId.safeParse(id);
  if (!ok.success) return { ok: false, error: "Geçersiz kimlik." };
  return guard(() => reanalyzeJob(ok.data));
}

export async function generateSuggestionsAction(id: unknown): Promise<ActionResult> {
  const ok = docId.safeParse(id);
  if (!ok.success) return { ok: false, error: "Geçersiz kimlik." };
  return guard(() => generateSuggestions(ok.data));
}

export async function deleteJobAction(id: unknown): Promise<ActionResult> {
  const ok = docId.safeParse(id);
  if (!ok.success) return { ok: false, error: "Geçersiz kimlik." };
  await deleteJob(ok.data);
  redirect("/admin/jobs");
}

export async function createJobVersionAction(jobId: unknown, accepted: unknown, label: unknown): Promise<ActionResult> {
  const j = docId.safeParse(jobId);
  const a = ids.safeParse(accepted);
  if (!j.success || !a.success || typeof label !== "string") return { ok: false, error: "Geçersiz istek." };
  let id = "";
  const result = await guard(async () => {
    const r = await createJobVersion(j.data, a.data, label);
    if (r.id) id = r.id;
    return r;
  });
  if (!result.ok) return result;
  redirect(`/admin/versions?saved=${id}`);
}

export async function createFixedVersionAction(label: unknown): Promise<ActionResult> {
  if (typeof label !== "string") return { ok: false, error: "Geçersiz istek." };
  return guard(() => createFixedVersion(label));
}

export async function deleteVersionAction(id: unknown): Promise<ActionResult> {
  const ok = docId.safeParse(id);
  if (!ok.success) return { ok: false, error: "Geçersiz kimlik." };
  return guard(() => deleteVersion(ok.data));
}
