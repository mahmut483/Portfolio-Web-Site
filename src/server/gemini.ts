import "server-only";

// Minimal Gemini REST client (free tier). Server only: the key never reaches the browser.
// Callers send no personal data (name, email, phone, address, links): free-tier prompts may be
// used for training. Nothing here logs prompts or responses.

// Pinned model ids (checked against the models list on 2026-11-15). gemini-4-hydrogen was too slow
// (~1.5 min for a tiny prompt) and often overloaded, so suggestions use 3.5 Flash with low thinking;
// the code validators, not the model, are what keep the output honest.
export const MODELS = {
  extract: "gemini-3.5-flash-lite",
  suggest: "gemini-3.5-flash",
  fallback: "gemini-3.5-flash-lite",
} as const;

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

export class GeminiError extends Error {
  constructor(
    message: string, // Turkish, safe to show the owner
    readonly status?: number,
  ) {
    super(message);
  }
}

type Options = {
  model: string;
  system: string;
  prompt: string;
  schema: object; // JSON Schema for the response
  temperature?: number;
  thinking?: "low" | "high";
};

async function callOnce(o: Options): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("GEMINI_API_KEY tanımlı değil.");
  let res: Response;
  try {
    res = await fetch(`${ENDPOINT}/${o.model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: o.system }] },
        contents: [{ role: "user", parts: [{ text: o.prompt }] }],
        generationConfig: {
          temperature: o.temperature ?? 0.2,
          responseMimeType: "application/json",
          responseJsonSchema: o.schema,
          ...(o.thinking ? { thinkingConfig: { thinkingLevel: o.thinking } } : {}),
        },
      }),
      signal: AbortSignal.timeout(90_000),
      cache: "no-store",
    });
  } catch {
    throw new GeminiError("Gemini'ye ulaşılamadı ya da yanıt çok uzun sürdü.", 0);
  }
  if (!res.ok) {
    const msg =
      res.status === 429
        ? "Gemini ücretsiz kullanım sınırına ulaşıldı. Biraz bekleyip tekrar dene."
        : res.status === 503
          ? "Gemini şu an çok yoğun. Biraz sonra tekrar dene."
          : `Gemini hatası (${res.status}).`;
    throw new GeminiError(msg, res.status);
  }
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  };
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const textPart = [...parts].reverse().find((p) => !p.thought && typeof p.text === "string");
  if (!textPart?.text) throw new GeminiError("Gemini boş yanıt döndü.");
  try {
    return JSON.parse(textPart.text);
  } catch {
    throw new GeminiError("Gemini geçersiz JSON döndü.");
  }
}

// One retry on overload/limits, then the fallback model
export async function generateJson(o: Options): Promise<unknown> {
  const retryable = (e: unknown) => e instanceof GeminiError && (e.status === 503 || e.status === 429 || e.status === 0 || e.status === 500);
  try {
    return await callOnce(o);
  } catch (e) {
    if (!retryable(e)) throw e;
    await new Promise((r) => setTimeout(r, 2500));
    try {
      return await callOnce(o);
    } catch (e2) {
      if (!retryable(e2) || o.model === MODELS.fallback) throw e2;
      return callOnce({ ...o, model: MODELS.fallback, thinking: undefined });
    }
  }
}
