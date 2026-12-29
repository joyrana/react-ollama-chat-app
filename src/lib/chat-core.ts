// Server-side chat handling: the browser never talks to Ollama directly.
// Guardrails run here, where a client can't skip them, before and after the model call.
import { buildContext, checkInput, checkReply, LIMITS, type ChatMessage } from "./guardrails";

export interface ChatConfig {
  ollamaUrl: string;
  model: string;
  timeoutMs: number;
  maxRetries: number;
}

export function configFromEnv(env: Record<string, string | undefined> = process.env): ChatConfig {
  const num = (name: string, def: number, lo: number, hi: number) => {
    const raw = env[name];
    if (raw === undefined || raw === "") return def;
    const v = Number(raw);
    if (!Number.isFinite(v) || v < lo || v > hi) throw new Error(`${name} must be a number between ${lo} and ${hi}, got "${raw}"`);
    return v;
  };
  const ollamaUrl = env.OLLAMA_URL ?? "http://localhost:11434";
  if (!/^https?:\/\//.test(ollamaUrl)) throw new Error(`OLLAMA_URL must start with http:// or https://, got "${ollamaUrl}"`);
  return {
    ollamaUrl: ollamaUrl.replace(/\/+$/, ""),
    model: env.OLLAMA_MODEL ?? "llama3.2",
    timeoutMs: num("CHAT_TIMEOUT_MS", LIMITS.requestTimeoutMs, 1_000, 600_000),
    maxRetries: num("CHAT_MAX_RETRIES", 1, 0, 5),
  };
}

export type ChatResult = { ok: true; reply: string } | { ok: false; error: string; status: number };

const MAX_MESSAGES = 200;

/** Validate the untrusted request body from the browser. */
export function parseHistory(body: unknown): ChatMessage[] {
  const msgs = (body as { messages?: unknown })?.messages;
  if (!Array.isArray(msgs) || msgs.length === 0 || msgs.length > MAX_MESSAGES) throw new Error("invalid messages");
  return msgs.map((m) => {
    const role = (m as ChatMessage)?.role;
    const content = (m as ChatMessage)?.content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") throw new Error("invalid message");
    return { role, content: content.slice(0, LIMITS.maxHistoryChars) };
  });
}

export async function handleChat(
  history: ChatMessage[],
  cfg: ChatConfig,
  fetchImpl: typeof fetch = fetch,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<ChatResult> {
  const last = history.at(-1);
  if (!last || last.role !== "user") return { ok: false, error: "The last message must be from the user.", status: 400 };
  const check = checkInput(last.content);
  if (!check.ok) return { ok: false, error: check.reason, status: 400 };
  const messages = buildContext([...history.slice(0, -1), { role: "user", content: check.text }]);

  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetchImpl(`${cfg.ollamaUrl}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: cfg.model, messages, stream: false, options: { temperature: 0.2 } }),
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
      if (res.status >= 500 && attempt < cfg.maxRetries) throw new Error(`upstream ${res.status}`);
      if (!res.ok) return { ok: false, error: "The model server rejected the request.", status: 502 };
      const data = (await res.json()) as { message?: { content?: unknown } };
      return { ok: true, reply: checkReply(data?.message?.content) };
    } catch (err) {
      if (attempt >= cfg.maxRetries) {
        const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
        return {
          ok: false,
          error: timedOut ? "The model took too long to answer. Please try again." : "The model server is unavailable.",
          status: timedOut ? 504 : 503,
        };
      }
      await sleep(Math.min(4_000, 500 * 2 ** attempt));
    }
  }
}
