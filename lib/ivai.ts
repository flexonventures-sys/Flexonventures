// IV-AI, the Tournament Builder Guide: the organiser's conversation (and an uploaded format) goes to a language
// model through OpenRouter, with the builder knowledge of the FLEXON web app (lib/fx/engine.mjs) as its
// instructions. OPENROUTER_API_KEY switches it on; free models only (see FREE_MODELS).
// Without a key, or when the model fails, the engine's own offline reply stands.
import * as engine from "./fx/engine.mjs";

type Message = { role: "user" | "assistant"; text: string };
type Attachment = { name: string; kind: "pdf" | "text"; text?: string; data?: string } | null | undefined;
export type GuideInput = { messages: Message[]; attachment?: Attachment };

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

// The key has free models only. Picked for speed and answer quality on the IV-AI test cases (first is fastest
// and best); OPENROUTER_MODEL may override with a comma-separated list. Only ":free" models are ever sent.
const FREE_MODELS = ["nvidia/nemotron-3.5-super-vl:free", "nvidia/nemotron-3-ultra-550b-a55b:free", "nvidia/nemotron-3.5-lightning:free"];
function freeModels(): string[] {
  const own = (process.env.OPENROUTER_MODEL ?? "").split(",").map((m) => m.trim()).filter((m) => m.endsWith(":free"));
  return (own.length ? own : FREE_MODELS).slice(0, 3);
}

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
    // Free models only: OpenRouter tries them in order and moves on when one is busy or failing.
    models: freeModels(),
    reasoning: { enabled: false },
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
    return tidy(reply.trim()) || null;
  } catch (error) {
    console.error("IV-AI model failed", (error as Error).message);
    return null;
  }
}

/**
 * A step line may still carry a value the builder does not offer (free models slip): "Groups" takes 1, 2 or 4,
 * "Courts" 1 to 24. Such a line is rewritten to the closest offered value, pointing at the gap section.
 */
export function tidy(reply: string): string {
  const line = (label: string) => new RegExp(`^(\\s*(?:[-*•]\\s+)?(?:\\*\\*)?"?${label}"?(?:\\*\\*)?\\s*:(?:\\*\\*)?\\s*)(\\d+)\\b(.*)$`, "i");
  return reply
    .split("\n")
    .map((l) => {
      const g = l.match(line("Groups"));
      if (g && ![1, 2, 4].includes(Number(g[2]))) return `${g[1]}4${g[3] ?? ""} (${g[2]} groups is not offered: the builder takes 1, 2 or 4)`;
      const c = l.match(line("Courts"));
      if (c && Number(c[2]) > 24) return `${c[1]}24${c[3] ?? ""} (${c[2]} courts is over the builder's 24)`;
      return l;
    })
    .join("\n");
}
