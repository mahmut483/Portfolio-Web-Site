import type { CSSProperties, ReactNode } from "react";
import type { CvContent } from "./schema";
import { formatRange } from "./format";

// The CV layout shared by the editor preview and the print page: the owner's single-column ATS
// design (photo, name and headline on top, then CONTACT, About, EXPERIENCE, PROJECTS, EDUCATION,
// SKILLS, LANGUAGES). One column, plain text contact details, ligatures off so text extracts
// letter by letter. Inline styles (pt) so the preview and the printed page match exactly.
// No hooks: works in server and client trees.

// The portrait lives in public/ (not in the public git repo); it is the same photo as the public CV
const PHOTO = "/cv/photo.png";

// Every size is a base value times SCALE: the largest scale at which a typical one-page CV still
// fits on one A4 page (1.14 overflowed by two lines with four skill groups)
const SCALE = 1.1;
const pt = (n: number) => `${+(n * SCALE).toFixed(2)}pt`;

const INK = "#2b3445";
const DARK = "#172038";
const SUB = "#4a5160";
const MUTED = "#555e6e";

const s = {
  page: {
    background: "#fff",
    color: INK,
    fontFamily: "Arial, Helvetica, sans-serif",
    fontSize: pt(10),
    lineHeight: 1.33,
    fontVariantLigatures: "none",
    fontFeatureSettings: '"liga" 0, "clig" 0',
  },
  header: { display: "flex", alignItems: "center", gap: pt(20) },
  photo: { width: pt(72), height: pt(72), borderRadius: "50%", objectFit: "cover", flexShrink: 0 },
  h1: { fontFamily: "inherit", fontSize: pt(27), fontWeight: 700, lineHeight: 1.1, margin: 0, color: INK },
  headline: { fontSize: pt(13), fontWeight: 700, margin: `${pt(5)} 0 0` },
  h2: {
    fontFamily: "inherit",
    fontSize: pt(12),
    fontWeight: 700,
    lineHeight: 1.33,
    margin: `${pt(9)} 0 ${pt(4)}`,
    paddingBottom: pt(3),
    borderBottom: `${pt(1)} solid ${INK}`,
    color: DARK,
  },
  contact: { fontSize: pt(9.6), lineHeight: 1.5, margin: `${pt(5)} 0 0` },
  label: { fontWeight: 700, color: DARK },
  entry: { marginBottom: pt(5), breakInside: "avoid" },
  entryHead: { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: pt(10) },
  entryName: { fontWeight: 700, fontSize: pt(11) },
  entryDate: { color: MUTED, flexShrink: 0 },
  entryTitle: { fontWeight: 700, color: SUB, marginTop: pt(1) },
  ul: { margin: `${pt(3)} 0 0`, paddingLeft: pt(15), listStyle: "disc" },
  li: { margin: `${pt(1.5)} 0` },
  p: { margin: 0 },
} satisfies Record<string, CSSProperties>;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 style={s.h2}>{title}</h2>
      {children}
    </section>
  );
}

function Bullets({ items }: { items: { id: string; text: string }[] }) {
  const visible = items.filter((b) => b.text.trim());
  if (!visible.length) return null;
  return (
    <ul style={s.ul}>
      {visible.map((b) => (
        <li key={b.id} style={s.li}>
          {b.text}
        </li>
      ))}
    </ul>
  );
}

function Entry({ name, date, title, children }: { name: ReactNode; date?: string; title?: ReactNode; children?: ReactNode }) {
  return (
    <div style={s.entry}>
      <div style={s.entryHead}>
        <span style={s.entryName}>{name}</span>
        {date ? <span style={s.entryDate}>{date}</span> : null}
      </div>
      {title ? <div style={s.entryTitle}>{title}</div> : null}
      {children}
    </div>
  );
}

function linkText(url: string) {
  return url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");
}

// Only absolute http(s) URLs become links; anything else prints as plain text
function LinkOrText({ url, label }: { url: string; label?: string }) {
  const text = url ? linkText(url) : (label ?? "");
  return /^https?:\/\/\S+$/i.test(url) ? (
    <a href={url} style={{ color: "inherit", textDecoration: "none" }}>
      {text}
    </a>
  ) : (
    <>{text}</>
  );
}

export default function CvDocument({ cv }: { cv: CvContent }) {
  const { profile } = cv;
  const contact: [string, string][] = (
    [
      ["Phone", profile.phone],
      ["Email", profile.email],
      ["Address", profile.location],
    ] as [string, string][]
  ).filter(([, v]) => v.trim());
  const links = profile.links.filter((l) => l.url.trim() || l.label.trim());

  return (
    // lang="en": the admin panel is lang="tr", and Turkish casing would turn "i" into "İ"
    <article lang="en" className="cv-document" style={{ ...s.page, padding: pt(24) }}>
      <header style={s.header}>
        {/* eslint-disable-next-line @next/next/no-img-element -- printed page, a plain img is what Chrome prints */}
        <img src={PHOTO} alt={profile.name} style={s.photo} />
        <div>
          <h1 style={s.h1}>{profile.name}</h1>
          {profile.headline ? <p style={s.headline}>{profile.headline}</p> : null}
        </div>
      </header>

      {contact.length || links.length ? (
        <Section title="CONTACT">
          <p style={s.contact}>
            {contact.map(([k, v]) => (
              <span key={k}>
                <span style={s.label}>{k}:</span> {v}
                <br />
              </span>
            ))}
            {links.map((l, i) => (
              <span key={i}>
                {l.label ? <span style={s.label}>{l.label}:</span> : null} <LinkOrText url={l.url} label={l.label} />
                <br />
              </span>
            ))}
          </p>
        </Section>
      ) : null}

      {cv.summary.trim() ? (
        <Section title="About">
          <p style={s.p}>{cv.summary}</p>
        </Section>
      ) : null}

      {cv.experience.length ? (
        <Section title="EXPERIENCE">
          {cv.experience.map((e) => (
            <Entry
              key={e.id}
              name={[e.company, e.location].filter(Boolean).join(", ")}
              date={formatRange(e.start, e.end)}
              title={e.title}
            >
              <Bullets items={e.bullets} />
            </Entry>
          ))}
        </Section>
      ) : null}

      {cv.projects.length ? (
        <Section title="PROJECTS">
          {cv.projects.map((p) => (
            <Entry
              key={p.id}
              name={p.name}
              date={formatRange(p.start, p.end, false)}
              title={
                p.context || p.link ? (
                  <>
                    {p.context}
                    {p.context && p.link ? " | " : ""}
                    {p.link ? <LinkOrText url={p.link} /> : null}
                  </>
                ) : undefined
              }
            >
              <Bullets items={p.bullets} />
            </Entry>
          ))}
        </Section>
      ) : null}

      {cv.education.length ? (
        <Section title="EDUCATION">
          {cv.education.map((ed) => (
            <Entry
              key={ed.id}
              name={ed.school}
              date={formatRange(ed.start, ed.end, false)}
              title={[ed.degree, ed.details].filter(Boolean).join(" - ")}
            />
          ))}
        </Section>
      ) : null}

      {cv.skills.some((g) => g.items.length) ? (
        <Section title="SKILLS">
          {cv.skills
            .filter((g) => g.items.length)
            .map((g) => (
              <p key={g.id} style={s.p}>
                {g.label ? <span style={s.label}>{g.label}:</span> : null} {g.items.join(", ")}
              </p>
            ))}
        </Section>
      ) : null}

      {cv.languages.length ? (
        <Section title="LANGUAGES">
          <p style={s.p}>
            {cv.languages.map((l) => (
              <span key={l.id}>
                <span style={s.label}>{l.name}:</span> {l.level}
                <br />
              </span>
            ))}
          </p>
        </Section>
      ) : null}
    </article>
  );
}
