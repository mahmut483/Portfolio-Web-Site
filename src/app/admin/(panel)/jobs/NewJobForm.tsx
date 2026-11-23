"use client";

import { useId, useState } from "react";
import { buttonPrimary } from "@/app/lib/ui";
import { jobInputSchema } from "../../_lib/jobs";
import { errorClass, inputClass, labelClass, useServerAction } from "../facts/FactForm";
import { createJobAction } from "./actions";

export default function NewJobForm() {
  const [postText, setPostText] = useState("");
  const [url, setUrl] = useState("");
  const { pending, error, setError, run } = useServerAction();
  const uid = useId();

  const submit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const parsed = jobInputSchema.safeParse({ postText, url: url.trim() });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Geçersiz veri.");
    run(() => createJobAction(parsed.data)); // redirects to the analysis when done
  };

  return (
    <form onSubmit={submit} noValidate className="rounded-2xl border border-line-strong bg-panel p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold">Yeni ilan</h2>
      <label htmlFor={`${uid}-post`} className={`${labelClass} mt-4`}>
        İlan metni
      </label>
      <textarea
        id={`${uid}-post`}
        rows={8}
        maxLength={20000}
        value={postText}
        onChange={(e) => setPostText(e.target.value)}
        placeholder="İlanın tamamını buraya yapıştır (Türkçe ya da İngilizce)."
        className={`${inputClass} resize-y leading-relaxed`}
      />
      <label htmlFor={`${uid}-url`} className={`${labelClass} mt-4`}>
        Bağlantı <span className="font-normal text-mist">(isteğe bağlı)</span>
      </label>
      <input
        id={`${uid}-url`}
        type="url"
        inputMode="url"
        maxLength={400}
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://"
        className={inputClass}
      />
      {error ? (
        <p role="alert" className={`mt-4 ${errorClass}`}>
          {error}
        </p>
      ) : null}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={`${buttonPrimary} disabled:opacity-60`}>
          {pending ? "Gemini ilanı okuyor…" : "Analiz et"}
        </button>
        {pending ? <span className="text-sm text-mist">Genelde 5-20 saniye sürer.</span> : null}
      </div>
    </form>
  );
}
