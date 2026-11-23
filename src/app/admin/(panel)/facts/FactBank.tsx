"use client";

import { useId, useRef, useState } from "react";
import { buttonPrimary } from "@/app/lib/ui";
import { formatRange } from "../../_lib/format";
import { lintText } from "../../_lib/lint";
import {
  FACT_KIND_LABEL,
  FACT_STATUS_LABEL,
  absenceInputSchema,
  type Absence,
  type Card,
  type Fact,
  type Skill,
} from "../../_lib/schema";
import { addAbsenceAction, removeAbsenceAction, setFactConfirmedAction } from "./actions";
import FactForm, {
  CardForm,
  LintList,
  errorClass,
  hintClass,
  inputClass,
  labelClass,
  smallButton,
  smallDanger,
  smallPrimary,
  useServerAction,
  type Announce,
} from "./FactForm";
import SkillDictionary from "./SkillDictionary";

type TabKey = "facts" | "absences" | "skills";

const TABS: { key: TabKey; label: string }[] = [
  { key: "facts", label: "Bilgiler" },
  { key: "absences", label: "Bende yok" },
  { key: "skills", label: "Beceri sözlüğü" },
];

export default function FactBank({
  cards,
  facts,
  absences,
  skills,
}: {
  cards: Card[];
  facts: Fact[];
  absences: Absence[];
  skills: Skill[];
}) {
  const [tab, setTab] = useState<TabKey>("facts");
  const [status, setStatus] = useState("");
  const uid = useId();
  const counts: Record<TabKey, number> = { facts: facts.length, absences: absences.length, skills: skills.length };

  // Arrow keys / Home / End move between tabs (WAI-ARIA tabs pattern, automatic activation)
  const onTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (e.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    if (next < 0) return;
    e.preventDefault();
    setTab(TABS[next].key);
    e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <div lang="tr" className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div
          role="tablist"
          aria-label="Bilgi Bankası bölümleri"
          className="inline-flex flex-wrap gap-1 rounded-full border border-line bg-panel p-1"
        >
          {TABS.map((t, i) => {
            const selected = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                id={`${uid}-${t.key}-tab`}
                aria-selected={selected}
                aria-controls={`${uid}-${t.key}-panel`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setTab(t.key)}
                onKeyDown={(e) => onTabKeyDown(e, i)}
                className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                  selected ? "bg-ink text-night" : "text-mist hover:bg-raised hover:text-ink"
                }`}
              >
                {t.label} <span className="tabular-nums">({counts[t.key]})</span>
              </button>
            );
          })}
        </div>
        <p role="status" aria-live="polite" className="min-h-5 text-sm text-mist">
          {status}
        </p>
      </div>

      {TABS.map((t) => (
        <div
          key={t.key}
          role="tabpanel"
          id={`${uid}-${t.key}-panel`}
          aria-labelledby={`${uid}-${t.key}-tab`}
          hidden={tab !== t.key}
          tabIndex={0}
          className="mt-8 rounded-2xl"
        >
          {t.key === "facts" ? (
            <CardsPanel cards={cards} facts={facts} skills={skills} announce={setStatus} />
          ) : t.key === "absences" ? (
            <AbsencesPanel absences={absences} announce={setStatus} />
          ) : (
            <SkillDictionary skills={skills} announce={setStatus} />
          )}
        </div>
      ))}
    </div>
  );
}

// ── Bilgiler (iş / proje kartları) ──────────────────────────────────────────────────────────────

function CardsPanel({ cards, facts, skills, announce }: { cards: Card[]; facts: Fact[]; skills: Skill[]; announce: Announce }) {
  const [adding, setAdding] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const confirmed = facts.filter((f) => f.confirmed).length;

  const closeAdd = () => {
    setAdding(false);
    addButton.current?.focus();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-mist">
          {facts.length} bilgi · <span className="text-ink">{confirmed} onaylı</span>
          {facts.length - confirmed > 0 ? <> · <span className="text-amber-200">{facts.length - confirmed} onay bekliyor</span></> : null}
        </p>
        <button
          ref={addButton}
          type="button"
          aria-expanded={adding}
          onClick={() => setAdding(true)}
          className={smallButton}
        >
          + Yeni iş / proje
        </button>
      </div>

      {adding ? (
        <CardForm
          onCancel={closeAdd}
          onDone={(message) => {
            closeAdd();
            announce(message);
          }}
        />
      ) : null}

      {cards.length === 0 ? (
        <p className="text-sm text-mist">Henüz iş ya da proje yok. Önce bir kart ekle, bilgileri altına yaz.</p>
      ) : (
        <ul className="space-y-5">
          {cards.map((card) => (
            <li key={card.id}>
              <CardSection
                card={card}
                cards={cards}
                facts={facts.filter((f) => f.cardId === card.id)}
                skills={skills}
                announce={announce}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const badgeClass = "rounded-full border border-line-strong px-2.5 py-0.5 text-xs text-mist";

function CardSection({
  card,
  cards,
  facts,
  skills,
  announce,
}: {
  card: Card;
  cards: Card[];
  facts: Fact[];
  skills: Skill[];
  announce: Announce;
}) {
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const headingId = useId();
  const range = formatRange(card.start, card.end, card.kind === "role");

  if (editing) {
    return (
      <CardForm
        card={card}
        factCount={facts.length}
        onCancel={() => setEditing(false)}
        onDone={(message) => {
          setEditing(false);
          announce(message);
        }}
      />
    );
  }

  return (
    <section aria-labelledby={headingId} className="rounded-2xl border border-line bg-panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} lang="en" className="font-display text-xl font-semibold break-words">
            {card.name}
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-mist">
            <span className={badgeClass}>{FACT_KIND_LABEL[card.kind]}</span>
            {card.status ? (
              <span className={badgeClass}>{FACT_STATUS_LABEL[card.status]}</span>
            ) : (
              <span className="rounded-full border border-amber-300/40 px-2.5 py-0.5 text-xs text-amber-200">Durum seçilmedi</span>
            )}
            {range ? <span lang="en">{range}</span> : null}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`Kartı düzenle (${card.name})`}
          className={smallButton}
        >
          Düzenle
        </button>
      </div>

      {facts.length > 0 ? (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {facts.map((fact) => (
            <li key={fact.id} className="py-3">
              <FactRow fact={fact} cards={cards} skills={skills} announce={announce} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-mist">Bu kartta henüz bilgi yok.</p>
      )}

      <div className="mt-3">
        {adding ? (
          <FactForm
            cardId={card.id}
            cards={cards}
            skills={skills}
            onCancel={() => setAdding(false)}
            onDone={(message) => {
              setAdding(false);
              announce(message);
            }}
          />
        ) : (
          <button type="button" onClick={() => setAdding(true)} className={smallButton} aria-label={`Bilgi ekle (${card.name})`}>
            + Bilgi ekle
          </button>
        )}
      </div>
    </section>
  );
}

function FactRow({ fact, cards, skills, announce }: { fact: Fact; cards: Card[]; skills: Skill[]; announce: Announce }) {
  const [editing, setEditing] = useState(false);
  const { pending, error, setError, run } = useServerAction();
  const refocusEdit = useRef(false);

  const close = () => {
    refocusEdit.current = true;
    setEditing(false);
  };

  if (editing) {
    return (
      <FactForm
        fact={fact}
        cardId={fact.cardId}
        cards={cards}
        skills={skills}
        onCancel={close}
        onDone={(message) => {
          close();
          announce(message);
        }}
      />
    );
  }

  const toggleConfirm = () =>
    run(
      () => setFactConfirmedAction(fact.id, !fact.confirmed),
      () => announce(fact.confirmed ? `${fact.id} onayı kaldırıldı.` : `${fact.id} onaylandı.`),
    );

  const issues = lintText(fact.statement);
  const extras = [
    fact.metrics.length ? `${fact.metrics.length} ölçüm` : "",
    fact.qualifiers.length ? fact.qualifiers.join(", ") : "",
    fact.evidenceUrl ? "kanıt var" : "",
  ].filter(Boolean);

  return (
    <article aria-label={fact.id} className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 flex-1">
        <p lang="en" className="break-words leading-relaxed text-ink">
          {fact.statement}
        </p>
        <LintList issues={issues} className="mt-1.5" />
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-mist">
          {fact.confirmed ? (
            <span className="text-emerald-200">✓ Onaylı</span>
          ) : (
            <span className="text-amber-200">Onay bekliyor</span>
          )}
          {fact.tools.length > 0 ? (
            <>
              <span aria-hidden="true">·</span>
              <span lang="en">{fact.tools.join(", ")}</span>
            </>
          ) : null}
          {extras.length > 0 ? (
            <>
              <span aria-hidden="true">·</span>
              <span lang="en">{extras.join(" · ")}</span>
            </>
          ) : null}
          <span aria-hidden="true">·</span>
          <span className="font-mono">{fact.id}</span>
        </p>
        {error ? (
          <p role="alert" className={`mt-2 ${errorClass}`}>
            {error}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          onClick={toggleConfirm}
          disabled={pending}
          aria-label={`${fact.confirmed ? "Onayı kaldır" : "Onayla"} (${fact.id})`}
          className={fact.confirmed ? smallButton : smallPrimary}
        >
          {fact.confirmed ? "Onayı kaldır" : "Onayla"}
        </button>
        <button
          type="button"
          ref={(el) => {
            if (el && refocusEdit.current) {
              refocusEdit.current = false;
              el.focus();
            }
          }}
          onClick={() => {
            setError(null);
            setEditing(true);
          }}
          disabled={pending}
          aria-label={`Düzenle (${fact.id})`}
          className={smallButton}
        >
          Düzenle
        </button>
      </div>
    </article>
  );
}

// ── Bende yok ───────────────────────────────────────────────────────────────────────────────────

function AbsencesPanel({ absences, announce }: { absences: Absence[]; announce: Announce }) {
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const { pending, error, setError, run } = useServerAction();
  const textRef = useRef<HTMLInputElement>(null);
  const uid = useId();

  const add = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const input = { text: text.trim().replace(/\s+/g, " "), note: note.trim() };
    if (!input.text) {
      setError("Listeye eklenecek şeyi yaz.");
      textRef.current?.focus();
      return;
    }
    if (absences.some((a) => a.text.toLowerCase() === input.text.toLowerCase())) {
      setError("Bu zaten listede.");
      return;
    }
    const parsed = absenceInputSchema.safeParse(input);
    if (!parsed.success) {
      setError("Metin en fazla 120, not en fazla 200 karakter olabilir.");
      return;
    }
    run(
      () => addAbsenceAction(parsed.data),
      () => {
        setText("");
        setNote("");
        textRef.current?.focus();
        announce(`"${parsed.data.text}" listeye eklendi.`);
      },
    );
  };

  return (
    <div className="space-y-6">
      <p className="max-w-2xl text-sm text-mist">
        {"Bu listedekileri yapay zekâ asla CV'ne ekleyemez; ilanlarda eksik olarak gösterilir."}
      </p>

      <form
        onSubmit={add}
        noValidate
        aria-label="Bende yok listesine ekle"
        className="rounded-2xl border border-line bg-panel p-5"
      >
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-start">
          <div>
            <label htmlFor={`${uid}-text`} className={labelClass}>
              Bende olmayan
            </label>
            <input
              id={`${uid}-text`}
              ref={textRef}
              maxLength={120}
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Ör: Unreal Engine, C++ ile üretim tecrübesi, Takım liderliği"
              aria-describedby={`${uid}-text-hint`}
              className={inputClass}
            />
            <p id={`${uid}-text-hint`} className={hintClass}>
              Her seferinde tek bir şey ekle.
            </p>
          </div>
          <div>
            <label htmlFor={`${uid}-note`} className={labelClass}>
              Not <span className="font-normal text-mist">(isteğe bağlı)</span>
            </label>
            <input
              id={`${uid}-note`}
              maxLength={200}
              autoComplete="off"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ör: Sadece eğitim videolarından biliyorum"
              className={inputClass}
            />
          </div>
          <button type="submit" disabled={pending} className={`${buttonPrimary} disabled:opacity-60 sm:mt-7`}>
            {pending ? "Ekleniyor…" : "Ekle"}
          </button>
        </div>
        {error ? (
          <p role="alert" className={`mt-4 ${errorClass}`}>
            {error}
          </p>
        ) : null}
      </form>

      {absences.length === 0 ? (
        <p className="text-sm text-mist">Liste boş.</p>
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-panel">
          {absences.map((absence) => (
            <AbsenceItem key={absence.id} absence={absence} announce={announce} />
          ))}
        </ul>
      )}
    </div>
  );
}

function AbsenceItem({ absence, announce }: { absence: Absence; announce: Announce }) {
  const { pending, error, run } = useServerAction();

  const remove = () => {
    if (!window.confirm(`"${absence.text}" listeden kaldırılsın mı?`)) return;
    run(
      () => removeAbsenceAction(absence.id),
      () => announce(`"${absence.text}" listeden kaldırıldı.`),
    );
  };

  return (
    <li className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="break-words text-ink">{absence.text}</p>
        {absence.note ? <p className="mt-0.5 break-words text-sm text-mist">{absence.note}</p> : null}
        {error ? (
          <p role="alert" className={`mt-1 ${errorClass}`}>
            {error}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={remove}
        disabled={pending}
        aria-label={`Kaldır (${absence.text})`}
        className={smallDanger}
      >
        {pending ? "Kaldırılıyor…" : "Kaldır"}
      </button>
    </li>
  );
}
