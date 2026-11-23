import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getMasterCv } from "@/server/data/cv";
import { listFacts } from "@/server/data/facts";
import { getJob } from "@/server/data/jobs";
import JobView from "./JobView";

export const metadata: Metadata = { title: "İlan analizi" };

// The id is runtime data (no generateStaticParams), so it is read inside Suspense
export default function JobPage({ params }: PageProps<"/admin/jobs/[id]">) {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-8">
      <Link href="/admin/jobs" className="text-sm text-mist hover:text-ink">
        ← İlanlar
      </Link>
      <Suspense fallback={<p className="mt-8 text-mist">Yükleniyor…</p>}>
        <JobLoader params={params} />
      </Suspense>
    </main>
  );
}

async function JobLoader({ params }: { params: PageProps<"/admin/jobs/[id]">["params"] }) {
  const { id } = await params;
  // Each data function calls requireOwner()
  const [job, master, facts] = await Promise.all([getJob(id), getMasterCv(), listFacts()]);
  if (!job) notFound();
  const factText = Object.fromEntries(facts.map((f) => [f.id, `${f.context}: ${f.statement}`]));
  return <JobView job={job} master={master?.content ?? null} factText={factText} />;
}
