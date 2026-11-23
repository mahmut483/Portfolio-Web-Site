"use client";

import { useId, useMemo, useState } from "react";
import { buttonPrimary, buttonSecondary } from "@/app/lib/ui";
import { applySuggestions } from "../../../_lib/apply";
import CvDocument from "../../../_lib/CvDocument";
import {
  MATCH_STATUS_LABEL,
  REASON_LABEL,
  REQ_KIND_LABEL,
  SENIORITY_LABEL,
  type Job,
  type MatchItem,
  type MatchStatus,
  type Suggestion,
} from "../../../_lib/jobs";
import type { CvContent } from "../../../_lib/schema";
import { errorClass, inputClass, labelClass, smallButton, smallDanger, smallPrimary, useServerAction } from "../../facts/FactForm";
import { createJobVersionAction, deleteJobAction, generateSuggestionsAction, reanalyzeJobAction } from "../actions";

const STATUS_STYLE: Record<MatchStatus, string> = {
  have: "border-emerald-300/40 text-emerald-200",
  missing: "border-amber-300/40 text-amber-200",
  absent: "border-red-300/40 text-red-200",
  manual: "border-line-strong text-mist",
  ungrounded: "border-line-strong text-mist",
};

const STATUS_NOTE: Record<MatchStatus, string> = {
  have: "CV'nde ya da onaylı bilgilerinde geçiyor.",
  missing: "Kanıtı yok; CV'ye eklenmez. Gerçekten varsa Bilgi Bankası'na ekleyip onayla, sonra yeniden eşleştir.",
  absent: "\"Bende yok\" listende. Yapay zekâ bunu asla ekleyemez.",
  manual: "Kodla ölçülemiyor (yıl, eğitim, kişisel beceri). Kendin değerlendir.",
  ungrounded: "Gemini'nin verdiği alıntı ilan metninde bulunamadı; puana katılmadı.",
};

export default function JobView({ job, master, factText }: { job: Job; master: CvContent | null; factText: Record<string, string> }) {
  const { extraction: x, analysis } = job;
  const { pending, error, run } = useServerAction();

  const reanalyze = () => run(() => reanalyzeJobAction(job.id));
  const remove = () => {
    if (window.confirm("Bu ilan ve analizi silinsin mi? Kaydedilmiş CV'ler kalır.")) run(() => deleteJobAction(job.id));
  };

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-semibold tracking-[-0.02em]">{x.title || "İsimsiz ilan"}</h1>
          <p className="mt-2 text-mist">
            {[x.company, x.location, SENIORITY_LABEL[x.seniority]].filter(Boolean).join(" · ")}
            {job.url ? (
              <>
                {" · "}
                <a href={job.url} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-4 hover:text-ink">
                  İlan
                </a>
              </>
            ) : null}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-panel px-6 py-4 text-right">
          <p className="font-display text-4xl font-semibold tabular-nums">%{analysis.score.percent}</p>
          <p className="mt-1 text-xs text-mist">
            Zorunlu {analysis.score.mustHave}/{analysis.score.mustTotal} · Artı {analysis.score.niceHave}/{analysis.score.niceTotal}
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={reanalyze} disabled={pending} className={smallButton}>
          Yeniden eşleştir
        </button>
        <button type="button" onClick={remove} disabled={pending} className={smallDanger}>
          İlanı sil
        </button>
        {error ? (
          <p role="alert" className={errorClass}>
            {error}
          </p>
        ) : null}
      </div>

      <Report items={analysis.items} factText={factText} />
      <Suggestions job={job} master={master} />

      <details className="mt-10 rounded-2xl border border-line bg-panel px-5 py-4 text-sm">
        <summary className="cursor-pointer text-mist hover:text-ink">İlan metni</summary>
        <p className="mt-3 whitespace-pre-wrap break-words text-ink/90">{job.postText}</p>
      </details>
    </div>
  );
}

// ── Gap report ───────────────────────────────────────────────────────────────

const ORDER: MatchStatus[] = ["have", "missing", "absent", "manual", "ungrounded"];

function Report({ items, factText }: { items: MatchItem[]; factText: Record<string, string> }) {
  return (
    <section aria-labelledby="report-heading" className="mt-10">
      <h2 id="report-heading" className="font-display text-xl font-semibold">
        Eşleşme raporu
      </h2>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {ORDER.map((status) => {
          const list = items.filter((i) => i.status === status);
          if (!list.length) return null;
          const Wrapper = status === "ungrounded" ? "details" : "div";
          return (
            <Wrapper key={status} className={`rounded-2xl border border-line bg-panel p-5 ${status === "have" ? "lg:col-span-2" : ""}`}>
              {status === "ungrounded" ? (
                <summary className="cursor-pointer font-semibold">
                  {MATCH_STATUS_LABEL[status]} ({list.length})
                </summary>
              ) : (
                <h3 className="font-semibold">
                  {MATCH_STATUS_LABEL[status]} <span className="font-normal text-mist">({list.length})</span>
                </h3>
              )}
              <p className="mt-1 text-xs text-mist">{STATUS_NOTE[status]}</p>
              <ul className={`mt-3 ${status === "have" ? "grid gap-2 sm:grid-cols-2" : "space-y-2"}`}>
                {list.map((i) => (
                  <li key={i.term} className="text-sm">
                    <span className={`mr-2 inline-block rounded-full border px-2 py-0.5 text-xs ${STATUS_STYLE[status]}`}>
                      {i.importance === "must" ? "Zorunlu" : "Artı"}
                    </span>
                    <span lang="en" className="font-semibold text-ink">
                      {i.term}
                    </span>
                    <span className="text-mist"> · {REQ_KIND_LABEL[i.kind]}</span>
                    {status === "have" ? (
                      <span className="block pl-1 text-xs text-mist" lang="en">
                        {[...i.cv, ...i.facts.map((f) => factText[f]?.slice(0, 70) ?? f)].slice(0, 3).join(" · ")}
                      </span>
                    ) : i.quote ? (
                      <span className="block pl-1 text-xs italic text-mist">“{i.quote}”</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Wrapper>
          );
        })}
      </div>
    </section>
  );
}

// ── Suggestions, review, save ────────────────────────────────────────────────

// Word-level diff (LCS) for the before/after view
function diff(before: string, after: string): { t: string; k: "same" | "add" | "del" }[] {
  const a = before.split(/(\s+)/), b = after.split(/(\s+)/);
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: { t: string; k: "same" | "add" | "del" }[] = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ t: a[i], k: "same" });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: a[i++], k: "del" });
    else out.push({ t: b[j++], k: "add" });
  }
  while (i < a.length) out.push({ t: a[i++], k: "del" });
  while (j < b.length) out.push({ t: b[j++], k: "add" });
  return out;
}

function Diff({ before, after }: { before: string; after: string }) {
  return (
    <p lang="en" className="leading-relaxed">
      {diff(before, after).map((p, i) =>
        p.k === "same" ? (
          <span key={i}>{p.t}</span>
        ) : p.k === "add" ? (
          <ins key={i} className="rounded bg-emerald-400/15 text-emerald-100 no-underline">
            {p.t}
          </ins>
        ) : (
          <del key={i} className="rounded bg-red-400/10 text-red-200/80">
            {p.t}
          </del>
        ),
      )}
    </p>
  );
}

const TYPE_LABEL: Record<Suggestion["type"], string> = {
  bullet: "Madde",
  summary: "About",
  skill_add: "Beceri ekle",
  skill_order: "Beceri sırası",
};

function Suggestions({ job, master }: { job: Job; master: CvContent | null }) {
  const suggestions = job.suggestions;
  const valid = (suggestions ?? []).filter((s) => !s.problems.length);
  const rejected = (suggestions ?? []).filter((s) => s.problems.length);
  const [accepted, setAccepted] = useState<string[]>([]);
  const [label, setLabel] = useState(() => [job.extraction.company, job.extraction.title].filter(Boolean).join(" · ").slice(0, 80) || job.id);
  const gen = useServerAction();
  const save = useServerAction();
  const uid = useId();

  const result = useMemo(
    () => (master && suggestions ? applySuggestions(master, suggestions, accepted) : null),
    [master, suggestions, accepted],
  );

  const toggle = (id: string) => setAccepted((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
  const generate = () => {
    if (suggestions && !window.confirm("Mevcut öneriler ve seçimlerin silinip yeniden oluşturulsun mu?")) return;
    setAccepted([]);
    gen.run(() => generateSuggestionsAction(job.id));
  };

  return (
    <section aria-labelledby="sugg-heading" className="mt-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="sugg-heading" className="font-display text-xl font-semibold">
          Öneriler
        </h2>
        {master ? (
          <button type="button" onClick={generate} disabled={gen.pending} className={suggestions ? smallButton : smallPrimary}>
            {gen.pending ? "Gemini öneri yazıyor…" : suggestions ? "Yeniden oluştur" : "Önerileri oluştur"}
          </button>
        ) : null}
      </div>
      <p className="mt-1 max-w-3xl text-sm text-mist">
        Gemini sadece Ana CV&apos;ndeki satırları ve onaylı bilgilerini kullanır. Her öneriyi kod denetler: yeni sayı, araç,
        ad, daha güçlü fiil ya da silinen kapsam bilgisi varsa öneri elenir. Hepsini birden kabul etme düğmesi yok; tek tek bak.
      </p>
      {!master ? <p className="mt-4 text-sm text-amber-200">Önce Ana CV&apos;yi kaydet.</p> : null}
      {gen.error ? (
        <p role="alert" className={`mt-3 ${errorClass}`}>
          {gen.error}
        </p>
      ) : null}

      {suggestions && !valid.length ? (
        <p className="mt-5 text-sm text-mist">Denetimden geçen öneri yok. CV&apos;n bu ilan için zaten uygun olabilir.</p>
      ) : null}

      {valid.length ? (
        <ul className="mt-5 space-y-3">
          {valid.map((s) => {
            const on = accepted.includes(s.id);
            return (
              <li key={s.id} className={`rounded-2xl border p-4 transition-colors ${on ? "border-emerald-300/50 bg-emerald-950/20" : "border-line bg-panel"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-mist">
                    <span className="font-semibold text-ink">{TYPE_LABEL[s.type]}</span> · <span lang="en">{s.section}</span> ·{" "}
                    {REASON_LABEL[s.reason]}
                    {s.addedTerms.length ? (
                      <>
                        {" · "}
                        <span lang="en" className="text-emerald-200">
                          + {s.addedTerms.join(", ")}
                        </span>
                      </>
                    ) : null}
                  </p>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(s.id)}
                    className={on ? smallPrimary : smallButton}
                  >
                    {on ? "✓ Kabul edildi" : "Kabul et"}
                  </button>
                </div>
                <div className="mt-2 text-sm text-ink">
                  <Diff before={s.before} after={s.after} />
                </div>
                {s.factIds.length ? <p className="mt-1 text-xs text-mist">Kaynak: {s.factIds.join(", ")}</p> : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {rejected.length ? (
        <details className="mt-4 rounded-2xl border border-line px-5 py-3 text-sm">
          <summary className="cursor-pointer text-mist hover:text-ink">Denetimde elenen öneriler ({rejected.length})</summary>
          <ul className="mt-3 space-y-3">
            {rejected.map((s) => (
              <li key={s.id}>
                <p lang="en" className="text-ink/70">
                  {s.after}
                </p>
                <ul className="mt-1 list-disc pl-5 text-xs text-red-200">
                  {s.problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {result && suggestions ? (
        <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!save.pending) save.run(() => createJobVersionAction(job.id, accepted, label));
            }}
            className="h-fit rounded-2xl border border-line-strong bg-panel p-5"
          >
            <h3 className="font-semibold">Bu ilan için CV kaydet</h3>
            <p className="mt-1 text-sm text-mist">
              Ana CV&apos;nin bir kopyasına {accepted.length} kabul edilen öneri uygulanır. Ana CV değişmez.
            </p>
            <label htmlFor={`${uid}-label`} className={`${labelClass} mt-4`}>
              CV adı
            </label>
            <input id={`${uid}-label`} maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} className={inputClass} />
            {result.skipped.length ? (
              <p className="mt-3 text-sm text-amber-200">
                Ana CV öneriler oluşturulduktan sonra değişmiş; bazı öneriler uygulanamıyor. Önerileri yeniden oluştur.
              </p>
            ) : null}
            {save.error ? (
              <p role="alert" className={`mt-3 ${errorClass}`}>
                {save.error}
              </p>
            ) : null}
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="submit" disabled={save.pending || result.skipped.length > 0} className={`${buttonPrimary} disabled:opacity-60`}>
                {save.pending ? "Kaydediliyor…" : "CV'yi kaydet"}
              </button>
              <button type="button" onClick={() => setAccepted([])} disabled={!accepted.length} className={`${buttonSecondary} disabled:opacity-60`}>
                Seçimleri temizle
              </button>
            </div>
          </form>
          <div className="overflow-auto rounded-2xl border border-line bg-panel p-3 lg:max-h-[80dvh]">
            <div className="mx-auto w-[210mm] overflow-hidden rounded-md bg-white [zoom:0.4] sm:[zoom:0.6] lg:[zoom:0.5] xl:[zoom:0.58]">
              <CvDocument cv={result.content} />
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
