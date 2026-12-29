import { createServerFn } from "@tanstack/react-start";
import { getRequestIP } from "@tanstack/react-start/server";
import { configFromEnv, handleChat, parseHistory, type ChatResult } from "./chat-core";
import { RateLimiter } from "./rate-limit";

// Read and validated once, when the server first loads this module; a bad value is logged
// with the variable name and every chat request fails until it is fixed.
const config = configFromEnv();
const limiter = new RateLimiter(Number(process.env.CHAT_RATE_LIMIT_PER_MINUTE ?? 20), 60_000);

export const sendChat = createServerFn({ method: "POST" })
  .validator((body: unknown) => ({ messages: parseHistory(body) }))
  .handler(async ({ data }): Promise<ChatResult> => {
    const ip = getRequestIP({ xForwardedFor: true }) ?? "unknown";
    const waitMs = limiter.check(ip);
    if (waitMs > 0) {
      return { ok: false, error: `Too many messages. Try again in ${Math.ceil(waitMs / 1000)}s.`, status: 429 };
    }
    const result = await handleChat(data.messages, config);
    const log = { ts: new Date().toISOString(), event: "chat", ip, ok: result.ok, status: result.ok ? 200 : result.status };
    console.log(JSON.stringify(log)); // structured log line; no message content is logged
    // Errors travel in the body (with their HTTP-style status) so the UI can show them inline.
    return result;
  });
