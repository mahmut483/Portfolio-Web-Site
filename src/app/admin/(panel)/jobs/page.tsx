import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { listJobs } from "@/server/data/jobs";
import NewJobForm from "./NewJobForm";

export const metadata: Metadata = { title: "İlanlar" };

export default function JobsPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-8">
      <h1 className="font-display text-3xl font-semibold tracking-[-0.02em]">İlanlar</h1>
      <p className="mt-2 max-w-2xl text-mist">
        İlan metnini yapıştır. Gemini gereksinimleri çıkarır; eşleşme puanı ve eksikler kodla hesaplanır.
      </p>
      <div className="mt-8">
        <NewJobForm />
      </div>
      <Suspense fallback={<p className="mt-10 text-mist">Yükleniyor…</p>}>
        <JobList />
      </Suspense>
    </main>
  );
}

const fmt = (iso: string) =>
  iso ? new Date(iso).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "medium" }) : "";

async function JobList() {
  const jobs = await listJobs(); // calls requireOwner()
  if (!jobs.length) return <p className="mt-10 text-sm text-mist">Henüz ilan yok.</p>;
  return (
    <section aria-labelledby="jobs-heading" className="mt-10">
      <h2 id="jobs-heading" className="font-display text-xl font-semibold">
        Analiz edilen ilanlar <span className="font-normal text-mist">({jobs.length})</span>
      </h2>
      <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-panel">
        {jobs.map((j) => (
          <li key={j.id}>
            <Link href={`/admin/jobs/${j.id}`} className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-raised">
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{j.title || "İsimsiz ilan"}</p>
                <p className="mt-0.5 text-sm text-mist">
                  {[j.company, fmt(j.createdAt), j.versions ? `${j.versions} CV` : ""].filter(Boolean).join(" · ")}
                </p>
              </div>
              <span className="shrink-0 font-display text-2xl font-semibold tabular-nums">%{j.percent}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
