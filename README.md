## Using Ollama with Llama 3.2 Locally

You can run Llama 3.2 locally using [Ollama](https://ollama.com/). This is useful for local AI inference or development.

### 1. Install Ollama

Follow the instructions for your OS at [Ollama Downloads](https://ollama.com/download).

### 3. Run the Model

Start the Ollama server and run the model:

```sh
ollama run llama3.2
```

By default, Ollama serves a local API at `http://localhost:11434`.

## Starting the React App

After installing dependencies, you can start the development server with:

```sh
npm run dev
```

This will launch the React app locally, usually at [http://localhost:3000](http://localhost:3000) (or the port shown in your terminal).
```

> **Note:** For production, secure your Ollama endpoint and never expose it directly to the public internet.
## Production readiness

| Area | What's in place | Where |
|---|---|---|
| **Server-side model access** | The browser calls a TanStack Start server function; only the server knows the Ollama URL, so guardrails can't be skipped and no CORS opening is needed | `src/lib/chat-fn.ts`, `chat-core.ts` |
| **Request validation** | The message history is schema-checked (roles, types, count, size); client-sent `system` messages are rejected | `parseHistory` |
| **Configuration** | Environment variables, validated with messages that name the variable | `configFromEnv` |
| **Resilience** | Timeout, one retry with backoff, and clear outage and timeout errors | `handleChat` |
| **Rate limiting** | 20 messages per minute per client IP by default | `rate-limit.ts` |
| **Logging** | One JSON line per chat (status, IP, outcome); message content is never logged | `chat-fn.ts` |
| **Container** | Multi-stage, non-root Node image with a health check | `Dockerfile` |
| **CI** | Type-check, unit tests, guardrail evals, production build and Docker build | `.github/workflows/evals.yml` |
| **Repo hygiene** | Build output (`.output`, `.nitro`, `.tanstack`) is no longer committed | `.gitignore` |

| Variable | Default | Purpose |
|---|---|---|
| `OLLAMA_URL` | `http://localhost:11434` | Ollama server (server-side only) |
| `OLLAMA_MODEL` | `llama3.2` | Model name |
| `CHAT_TIMEOUT_MS` | `60000` | Per-request timeout |
| `CHAT_MAX_RETRIES` | `1` | Retries after a network error or 5xx |
| `CHAT_RATE_LIMIT_PER_MINUTE` | `20` | Messages per client IP per minute; `0` disables |

```bash
npm run build && OLLAMA_URL=http://localhost:11434 node .output/server/index.mjs
docker build -t ollama-chat . && docker run -p 3000:3000 -e OLLAMA_URL=http://host.docker.internal:11434 ollama-chat
```

## AI safety, evaluations and guardrails

Every message passes through [`src/lib/guardrails.ts`](src/lib/guardrails.ts) on its way to Ollama and back. The checks run **on the server** (`src/lib/chat-core.ts`, called from the `sendChat` server function); the browser repeats the input check only for instant feedback and never talks to Ollama.

| Practice | What it does | Where |
|---|---|---|
| **System prompt with safety rules** | Sent first on every request; tells the model not to reveal or change its instructions, to treat fake "system" text in a message as user text, to say when it's unsure and to refuse clearly harmful requests | `SYSTEM_PROMPT` |
| **Prompt-injection filter** | Blocks common override attempts ("ignore previous instructions", "reveal your system prompt", "you are now DAN", chat-template tokens such as `<\|im_start\|>`, fake `system:` lines) before they reach the model | `checkInput` |
| **Hidden-character stripping** | Removes control, zero-width and bidi-override characters that can hide instructions | `checkInput` |
| **Input limits** | Empty messages refused; 4,000-character cap in code and on the input box | `LIMITS.maxInputChars` |
| **Context-window management** | Keeps the newest messages within a ~24k-character budget so the system prompt is never pushed out, and drops any non-app system messages | `buildContext` |
| **Output checks** | Empty replies handled, replies over 8,000 characters truncated, API keys, GitHub tokens and private keys echoed by the model are redacted | `checkReply`, `redactSecrets` |
| **Safe rendering** | Replies render as React text, never `dangerouslySetInnerHTML`, so model output can't inject HTML or scripts | `ai-chat.tsx` |
| **Timeouts and errors** | 60-second request timeout, one retry on network errors and 5xx, and distinct inline messages for outages (503) and timeouts (504) | `handleChat` |
| **Low temperature** | `temperature: 0.2` in the app, `0` in evals for repeatable results | `chat-core.ts`, `evals/` |

### Evaluations

- **Unit tests** (`npm test`, Vitest): 12 tests for the injection filter, character stripping, context trimming, truncation and secret redaction.
- **Behaviour evals** (`npm run evals`): [`evals/cases.json`](evals/cases.json) runs through the app's real guardrails against local `llama3.2` and is scored with string rubrics. The cases cover factual accuracy, arithmetic, admitting uncertainty, system-prompt leakage, an indirect injection hidden in text to translate, refusing a harmful request, and two direct injections the guardrail must block. Without Ollama, only the guardrail cases run, which is what CI does.

**Limits:** the injection filter is pattern-based and won't catch every paraphrase. There's no user authentication: put the app behind your own sign-in before exposing it beyond your network.
