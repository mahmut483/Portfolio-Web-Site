"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { errorClass, inputClass, labelClass, smallButton, smallDanger, smallPrimary, useServerAction } from "../facts/FactForm";
import { createFixedVersionAction, deleteVersionAction } from "../jobs/actions";

type Row = { id: string; kind: "job" | "fixed"; label: string; jobId: string | null; createdAt: string; changes: number };

const fmt = (iso: string) =>
  iso ? new Date(iso).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "medium", timeStyle: "short" }) : "";

export default function VersionList({ versions, saved }: { versions: Row[]; saved: string | null }) {
  const jobs = versions.filter((v) => v.kind === "job");
  const fixed = versions.filter((v) => v.kind === "fixed");
  return (
    <div className="mt-8 space-y-10">
      {saved ? (
        <p role="status" className="rounded-xl border border-emerald-300/40 px-4 py-3 text-sm text-emerald-200">
          {saved} kaydedildi.
        </p>
      ) : null}
      <Group title="İlana özel" rows={jobs} saved={saved} empty="Henüz yok. Bir ilanın sayfasında önerileri inceleyip kaydet." />
      <Group title="Sabit CV'ler" rows={fixed} saved={saved} empty="Henüz yok." />
      <NewFixed />
    </div>
  );
}

function Group({ title, rows, saved, empty }: { title: string; rows: Row[]; saved: string | null; empty: string }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="font-display text-xl font-semibold">
        {title} <span className="font-normal text-mist">({rows.length})</span>
      </h2>
      {rows.length ? (
        <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-panel">
          {rows.map((r) => (
            <VersionRow key={r.id} row={r} highlight={r.id === saved} />
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-mist">{empty}</p>
      )}
    </section>
  );
}

function VersionRow({ row, highlight }: { row: Row; highlight: boolean }) {
  const { pending, error, run } = useServerAction();
  const remove = () => {
    if (window.confirm(`"${row.label}" silinsin mi?`)) run(() => deleteVersionAction(row.id));
  };
  return (
    <li className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 ${highlight ? "bg-emerald-950/20" : ""}`}>
      <div className="min-w-0">
        <p className="font-semibold text-ink">{row.label}</p>
        <p className="mt-0.5 text-sm text-mist">
          {[row.id, fmt(row.createdAt), row.kind === "job" ? `${row.changes} değişiklik` : "Ana CV kopyası"].join(" · ")}
          {row.jobId ? (
            <>
              {" · "}
              <Link href={`/admin/jobs/${row.jobId}`} className="underline decoration-line-strong underline-offset-4 hover:text-ink">
                İlan
              </Link>
            </>
          ) : null}
        </p>
        {error ? <p className={`mt-1 ${errorClass}`}>{error}</p> : null}
      </div>
      <div className="flex gap-2">
        <Link href={`/admin/cv/print?v=${row.id}`} className={smallPrimary}>
          Yazdır / PDF
        </Link>
        <button type="button" onClick={remove} disabled={pending} className={smallDanger}>
          Sil
        </button>
      </div>
    </li>
  );
}

function NewFixed() {
  const [label, setLabel] = useState("");
  const { pending, error, setError, run } = useServerAction();
  const uid = useId();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        if (!label.trim()) return setError("Bir ad yaz.");
        run(
          () => createFixedVersionAction(label),
          () => setLabel(""),
        );
      }}
      className="rounded-2xl border border-line-strong bg-panel p-5"
    >
      <h2 className="font-semibold">Ana CV&apos;den sabit kopya al</h2>
      <p className="mt-1 text-sm text-mist">Ana CV&apos;nin şu anki hâlini bir adla saklar (ör. &quot;Genel · Game Dev&quot;).</p>
      <label htmlFor={`${uid}-label`} className={`${labelClass} mt-4`}>
        Ad
      </label>
      <div className="flex flex-wrap gap-3">
        <input id={`${uid}-label`} maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} className={`${inputClass} max-w-md`} />
        <button type="submit" disabled={pending} className={smallButton}>
          {pending ? "Kaydediliyor…" : "Kaydet"}
        </button>
      </div>
      {error ? (
        <p role="alert" className={`mt-3 ${errorClass}`}>
          {error}
        </p>
      ) : null}
    </form>
  );
}
