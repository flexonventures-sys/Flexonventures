// IV-AI, the Tournament Builder Guide: the organiser's conversation (and an uploaded format) goes to a language
// model through OpenRouter, with the builder knowledge of the FLEXON web app (lib/fx/engine.mjs) as its
// instructions. OPENROUTER_API_KEY switches it on; OPENROUTER_MODEL picks the model (OpenRouter's router by default).
// Without a key, or when the model fails, the engine's own offline reply stands.
import * as engine from "./fx/engine.mjs";

type Message = { role: "user" | "assistant"; text: string };
type Attachment = { name: string; kind: "pdf" | "text"; text?: string; data?: string } | null | undefined;
export type GuideInput = { messages: Message[]; attachment?: Attachment };

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

export const ivAiConnected = () => !!process.env.OPENROUTER_API_KEY;

type Part = { type: "text"; text: string } | { type: "file"; file: { filename: string; file_data: string } };

/** The model's reply in Markdown, or null when it is not connected or did not answer. */
export async function askIvAi(input: GuideInput): Promise<string | null> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return null;
  const history = input.messages.slice(0, -1).slice(-12);
  const last = input.messages[input.messages.length - 1];
  if (!last) return null;
  const a = input.attachment ?? null;
  const parts: Part[] = [];
  let text = last.text;
  if (a?.kind === "text" && a.text) text += `\n\n--- Uploaded format: ${a.name} ---\n${a.text}`;
  if (a?.kind === "pdf" && a.data) text += `\n\n(The uploaded format is the attached PDF, ${a.name}.)`;
  parts.push({ type: "text", text });
  if (a?.kind === "pdf" && a.data) parts.push({ type: "file", file: { filename: a.name, file_data: `data:application/pdf;base64,${a.data}` } });

  const body = {
    model: process.env.OPENROUTER_MODEL || "openrouter/auto",
    temperature: 0.2,
    max_tokens: 3000,
    messages: [
      { role: "system", content: engine.builderKnowledge() },
      ...history.map((m) => ({ role: m.role, content: m.text })),
      { role: "user", content: parts.length === 1 ? text : parts },
    ],
    ...(a?.kind === "pdf" ? { plugins: [{ id: "file-parser", pdf: { engine: "pdf-text" } }] } : {}),
  };
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        "HTTP-Referer": "https://www.flexonventures.in",
        "X-Title": "FLEXON IV-AI",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(55_000),
    });
    const json = (await res.json().catch(() => null)) as { choices?: { message?: { content?: unknown } }[]; error?: { message?: string } } | null;
    if (!res.ok) {
      console.error("IV-AI model error", res.status, json?.error?.message ?? "");
      return null;
    }
    const content = json?.choices?.[0]?.message?.content;
    const reply = typeof content === "string" ? content : Array.isArray(content) ? content.map((c) => (typeof c === "object" && c && "text" in c ? String((c as { text: unknown }).text) : "")).join("") : "";
    return reply.trim() || null;
  } catch (error) {
    console.error("IV-AI model failed", (error as Error).message);
    return null;
  }
}
