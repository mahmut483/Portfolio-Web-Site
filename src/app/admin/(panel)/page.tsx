import Link from "next/link";
import { Suspense } from "react";
import { getMasterCv } from "@/server/data/cv";
import { factBankStats } from "@/server/data/facts";
import { listJobs, listVersions } from "@/server/data/jobs";

// Only static chrome renders outside Suspense (it ends up in the prerendered shell, visible to anyone).
// Everything owner-specific is loaded inside <Dashboard>, whose data functions call requireOwner().
export default function AdminHomePage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-8 sm:py-14">
      <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] sm:text-4xl">Yönetim Paneli</h1>
      <Suspense fallback={<p className="mt-10 text-mist">Yükleniyor…</p>}>
        <Dashboard />
      </Suspense>
    </main>
  );
}

const card = "block rounded-2xl border border-line bg-panel p-5 transition-colors hover:border-line-strong";

async function Dashboard() {
  const [stats, master, jobs, versions] = await Promise.all([factBankStats(), getMasterCv(), listJobs(), listVersions()]);

  return (
    <ul className="mt-10 grid gap-4 sm:grid-cols-2">
      <li>
        <Link href="/admin/facts" className={card}>
          <span className="font-display text-xl font-semibold">Bilgi Bankası</span>
          <p className="mt-2 text-sm text-mist">
            {stats.confirmed} onaylı, {stats.pending} onay bekleyen bilgi · {stats.absences} &quot;bende yok&quot; ·{" "}
            {stats.skills} beceri
          </p>
          {stats.pending > 0 ? (
            <p className="mt-3 text-sm text-ink">Onay bekleyen bilgiler yapay zekâ önerilerinde kullanılamaz.</p>
          ) : null}
        </Link>
      </li>
      <li>
        <Link href="/admin/cv" className={card}>
          <span className="font-display text-xl font-semibold">Ana CV</span>
          <p className="mt-2 text-sm text-mist">
            {master ? `Son kayıt: ${new Date(master.updatedAt).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "medium", timeStyle: "short" })}` : "Henüz kayıtlı değil"}
          </p>
        </Link>
      </li>
      <li>
        <Link href="/admin/jobs" className={card}>
          <span className="font-display text-xl font-semibold">İlanlar</span>
          <p className="mt-2 text-sm text-mist">
            {jobs.length ? `${jobs.length} ilan · son: ${jobs[0].title || "İsimsiz"} (%${jobs[0].percent})` : "İlan yapıştır, eşleşme puanını ve eksikleri gör"}
          </p>
        </Link>
      </li>
      <li>
        <Link href="/admin/versions" className={card}>
          <span className="font-display text-xl font-semibold">CV&apos;ler</span>
          <p className="mt-2 text-sm text-mist">
            {versions.length
              ? `${versions.filter((v) => v.kind === "job").length} ilana özel · ${versions.filter((v) => v.kind === "fixed").length} sabit`
              : "İlana özel ve sabit CV'ler burada"}
          </p>
        </Link>
      </li>
    </ul>
  );
}
