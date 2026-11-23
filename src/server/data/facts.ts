import "server-only";
import { requireOwner } from "../auth";
import { adminDb } from "../firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import {
  absenceInputSchema,
  cardInputSchema,
  factInputSchema,
  skillInputSchema,
  type Absence,
  type Card,
  type CardInput,
  type Fact,
  type FactInput,
  type Skill,
  type SkillInput,
} from "@/app/admin/_lib/schema";

// Data access for the fact bank (cards and the facts under them), the "bende yok" list and the
// skill dictionary. Every exported function checks the owner itself.

const db = () => adminDb();
const now = () => new Date().toISOString();

function toCard(id: string, d: FirebaseFirestore.DocumentData): Card {
  return {
    id,
    ...cardInputSchema.parse(d),
    createdAt: String(d.createdAt ?? ""),
    updatedAt: String(d.updatedAt ?? ""),
  };
}

function toFact(id: string, d: FirebaseFirestore.DocumentData, cards: Map<string, Card>): Fact {
  const card = cards.get(String(d.cardId));
  return {
    id,
    ...factInputSchema.parse(d),
    context: card?.name ?? "",
    kind: card?.kind ?? "other",
    status: card?.status ?? null,
    start: card?.start ?? null,
    end: card?.end ?? null,
    confirmed: Boolean(d.confirmed),
    confirmedAt: d.confirmedAt ?? null,
    origin: d.origin === "cv" || d.origin === "site" ? d.origin : "manual",
    sourceText: String(d.sourceText ?? ""),
    createdAt: String(d.createdAt ?? ""),
    updatedAt: String(d.updatedAt ?? ""),
  };
}

// Jobs first (newest first), then projects, education and the rest
const KIND_ORDER: Card["kind"][] = ["role", "project", "education", "achievement", "skill", "other"];
function byCardOrder(a: Card, b: Card) {
  const k = KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind);
  if (k) return k;
  const s = (b.start ?? "").localeCompare(a.start ?? "");
  return s || a.id.localeCompare(b.id);
}

// One-time move from the old layout (kind, context, dates and status on every fact) to cards:
// facts with the same context become one card. Runs in a transaction behind a flag, so it happens
// once even when two requests race.
async function migrateToCards(): Promise<void> {
  const flagRef = db().collection("meta").doc("migrations");
  if ((await flagRef.get()).data()?.cards) return;
  await db().runTransaction(async (tx) => {
    const flag = await tx.get(flagRef);
    if (flag.data()?.cards) return;
    const counterRef = db().collection("meta").doc("counters");
    const [counter, facts] = await Promise.all([tx.get(counterRef), tx.get(db().collection("facts"))]);
    let n = Number(counter.data()?.card ?? 0);
    const groups = new Map<string, { cardId: string; docs: FirebaseFirestore.QueryDocumentSnapshot[] }>();
    for (const doc of facts.docs.sort((a, b) => a.id.localeCompare(b.id))) {
      if (doc.data().cardId) continue;
      const name = String(doc.data().context ?? "").trim() || "General";
      const key = name.toLocaleLowerCase("tr");
      let g = groups.get(key);
      if (!g) {
        n += 1;
        g = { cardId: `C${String(n).padStart(3, "0")}`, docs: [] };
        groups.set(key, g);
        const d = doc.data();
        const parsed = cardInputSchema.safeParse({
          name,
          kind: d.kind,
          status: d.status ?? null,
          start: d.start ?? null,
          end: d.end ?? null,
        });
        const card = parsed.success ? parsed.data : { name, kind: "other" as const, status: null, start: null, end: null };
        tx.set(db().collection("cards").doc(g.cardId), { ...card, createdAt: now(), updatedAt: now() });
      }
      g.docs.push(doc);
    }
    for (const g of groups.values()) {
      for (const doc of g.docs) {
        tx.update(doc.ref, {
          cardId: g.cardId,
          kind: FieldValue.delete(),
          context: FieldValue.delete(),
          start: FieldValue.delete(),
          end: FieldValue.delete(),
          status: FieldValue.delete(),
        });
      }
    }
    tx.set(counterRef, { card: n }, { merge: true });
    tx.set(flagRef, { cards: now() }, { merge: true });
  });
}

async function readCards(): Promise<Map<string, Card>> {
  const snap = await db().collection("cards").get();
  return new Map(snap.docs.map((d) => [d.id, toCard(d.id, d.data())]));
}

// Cards and facts together (the fact bank screen)
export async function loadFactBank(): Promise<{ cards: Card[]; facts: Fact[] }> {
  await requireOwner();
  await migrateToCards();
  const [cards, factSnap] = await Promise.all([readCards(), db().collection("facts").get()]);
  const facts = factSnap.docs.map((d) => toFact(d.id, d.data(), cards)).sort((a, b) => a.id.localeCompare(b.id));
  return { cards: [...cards.values()].sort(byCardOrder), facts };
}

export async function listFacts(): Promise<Fact[]> {
  return (await loadFactBank()).facts;
}

// Readable, stable ids (F001, C001...) so suggestions can cite them
async function nextId(kind: "fact" | "card", prefix: string): Promise<string> {
  const counter = db().collection("meta").doc("counters");
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(counter);
    const n = Number(snap.data()?.[kind] ?? 0) + 1;
    tx.set(counter, { [kind]: n }, { merge: true });
    return `${prefix}${String(n).padStart(3, "0")}`;
  });
}

// ── Cards ────────────────────────────────────────────────────────────────────

export async function createCard(input: CardInput): Promise<string> {
  await requireOwner();
  const data = cardInputSchema.parse(input);
  const id = await nextId("card", "C");
  const t = now();
  await db().collection("cards").doc(id).set({ ...data, createdAt: t, updatedAt: t });
  return id;
}

async function confirmedFactsOf(cardId: string) {
  const snap = await db().collection("facts").where("cardId", "==", cardId).get();
  return { all: snap.size, confirmed: snap.docs.filter((d) => d.data().confirmed).length };
}

export async function updateCard(id: string, input: CardInput): Promise<{ error?: string }> {
  await requireOwner();
  const data = cardInputSchema.parse(input);
  const ref = db().collection("cards").doc(id);
  if (!(await ref.get()).exists) return { error: "Kart bulunamadı." };
  // Confirmed facts depend on the status (the AI keeps scope words like "prototype")
  if (!data.status && (await confirmedFactsOf(id)).confirmed > 0) {
    return { error: "Bu kartta onaylı bilgiler var; \"Durum\" boş bırakılamaz." };
  }
  await ref.update({ ...data, updatedAt: now() });
  return {};
}

export async function deleteCard(id: string): Promise<{ error?: string }> {
  await requireOwner();
  const ref = db().collection("cards").doc(id);
  if (!(await ref.get()).exists) return { error: "Kart bulunamadı." };
  if ((await confirmedFactsOf(id)).all > 0) return { error: "Önce karttaki bilgileri sil ya da başka karta taşı." };
  await ref.delete();
  return {};
}

// ── Facts ────────────────────────────────────────────────────────────────────

async function cardOf(cardId: string): Promise<Card | null> {
  const snap = await db().collection("cards").doc(cardId).get();
  return snap.exists ? toCard(snap.id, snap.data()!) : null;
}

export async function createFact(input: FactInput): Promise<{ id?: string; error?: string }> {
  await requireOwner();
  const data = factInputSchema.parse(input);
  if (!(await cardOf(data.cardId))) return { error: "Kart bulunamadı." };
  const id = await nextId("fact", "F");
  const t = now();
  await db().collection("facts").doc(id).set({
    ...data,
    confirmed: false,
    confirmedAt: null,
    origin: "manual",
    sourceText: "",
    createdAt: t,
    updatedAt: t,
  });
  return { id };
}

export async function updateFact(id: string, input: FactInput): Promise<{ error?: string }> {
  await requireOwner();
  const data = factInputSchema.parse(input);
  const ref = db().collection("facts").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return { error: "Bilgi bulunamadı." };
  const card = await cardOf(data.cardId);
  if (!card) return { error: "Kart bulunamadı." };
  // Same rule as confirming: a confirmed fact stays on a card with a status (scope words like
  // "prototype" come from it). How strong a verb may be comes from the statement's own wording.
  if (snap.data()!.confirmed && !card.status) {
    return { error: "Onaylı bir bilgi, \"Durum\"u seçilmemiş bir karta taşınamaz. Önce onayı kaldır." };
  }
  await ref.update({ ...data, updatedAt: now() });
  return {};
}

// A fact can only be confirmed once its card has a status: the AI keeps scope words from it
export async function setFactConfirmed(id: string, confirmed: boolean): Promise<{ error?: string }> {
  await requireOwner();
  const ref = db().collection("facts").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return { error: "Bilgi bulunamadı." };
  const d = snap.data()!;
  if (confirmed) {
    const card = await cardOf(String(d.cardId));
    if (!card?.status) return { error: "Onaylamadan önce kartın \"Durum\"unu seç (kartta Düzenle)." };
  }
  await ref.update({ confirmed, confirmedAt: confirmed ? now() : null, updatedAt: now() });
  return {};
}

export async function deleteFact(id: string): Promise<void> {
  await requireOwner();
  await db().collection("facts").doc(id).delete();
}

// ── "Bende yok" ──────────────────────────────────────────────────────────────

export async function listAbsences(): Promise<Absence[]> {
  await requireOwner();
  const snap = await db().collection("absences").get();
  return snap.docs
    .map((d) => ({ id: d.id, ...absenceInputSchema.parse(d.data()), createdAt: String(d.data().createdAt ?? "") }))
    .sort((a, b) => a.text.localeCompare(b.text));
}

export async function addAbsence(input: { text: string; note: string }): Promise<void> {
  await requireOwner();
  const data = absenceInputSchema.parse(input);
  await db().collection("absences").add({ ...data, createdAt: now() });
}

export async function removeAbsence(id: string): Promise<void> {
  await requireOwner();
  await db().collection("absences").doc(id).delete();
}

// ── Skill dictionary ─────────────────────────────────────────────────────────

function skillId(name: string) {
  return name
    .toLowerCase()
    .replace(/#/g, "sharp")
    .replace(/\+/g, "plus")
    .replace(/\./g, "dot")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export async function listSkills(): Promise<Skill[]> {
  await requireOwner();
  const snap = await db().collection("skills").get();
  return snap.docs
    .map((d) => ({ id: d.id, ...skillInputSchema.parse(d.data()), updatedAt: String(d.data().updatedAt ?? "") }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function upsertSkill(input: SkillInput, existingId?: string): Promise<{ error?: string }> {
  await requireOwner();
  const data = skillInputSchema.parse(input);
  const id = existingId ?? skillId(data.name);
  if (!id) return { error: "Geçersiz beceri adı." };
  const ref = db().collection("skills").doc(id);
  const exists = (await ref.get()).exists;
  // New skill: never overwrite one that already exists. Edit: the document must exist.
  if (!existingId && exists) return { error: `"${data.name}" sözlükte zaten var.` };
  if (existingId && !exists) return { error: "Beceri bulunamadı." };
  await ref.set({ ...data, updatedAt: now() });
  return {};
}

export async function removeSkill(id: string): Promise<void> {
  await requireOwner();
  await db().collection("skills").doc(id).delete();
}

// Counts for the dashboard
export async function factBankStats() {
  await requireOwner();
  const [facts, absences, skills] = await Promise.all([
    db().collection("facts").get(),
    db().collection("absences").count().get(),
    db().collection("skills").count().get(),
  ]);
  const confirmed = facts.docs.filter((d) => d.data().confirmed).length;
  return {
    facts: facts.size,
    confirmed,
    pending: facts.size - confirmed,
    absences: absences.data().count,
    skills: skills.data().count,
  };
}
