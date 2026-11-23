import type { Metadata } from "next";
import { Suspense } from "react";
import { listVersions } from "@/server/data/jobs";
import VersionList from "./VersionList";

export const metadata: Metadata = { title: "CV'ler" };

export default function VersionsPage({ searchParams }: PageProps<"/admin/versions">) {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-8">
      <h1 className="font-display text-3xl font-semibold tracking-[-0.02em]">CV&apos;ler</h1>
      <p className="mt-2 max-w-2xl text-mist">
        İlana özel kaydettiğin CV&apos;ler ve Ana CV&apos;den aldığın sabit kopyalar. Ana CV&apos;yi değiştirmek bunları
        etkilemez.
      </p>
      <Suspense fallback={<p className="mt-8 text-mist">Yükleniyor…</p>}>
        <Loader searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Loader({ searchParams }: { searchParams: PageProps<"/admin/versions">["searchParams"] }) {
  const [versions, sp] = await Promise.all([listVersions(), searchParams]); // listVersions calls requireOwner()
  const saved = typeof sp.saved === "string" ? sp.saved : null;
  return (
    <VersionList
      versions={versions.map((v) => ({ id: v.id, kind: v.kind, label: v.label, jobId: v.jobId, createdAt: v.createdAt, changes: v.appliedSuggestions.length }))}
      saved={saved}
    />
  );
}
