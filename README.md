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
## AI safety, evaluations and guardrails

Every message passes through [`src/lib/guardrails.ts`](src/lib/guardrails.ts) on its way to Ollama and back.

| Practice | What it does | Where |
|---|---|---|
| **System prompt with safety rules** | Sent first on every request; tells the model not to reveal or change its instructions, to treat fake "system" text in a message as user text, to say when it's unsure and to refuse clearly harmful requests | `SYSTEM_PROMPT` |
| **Prompt-injection filter** | Blocks common override attempts ("ignore previous instructions", "reveal your system prompt", "you are now DAN", chat-template tokens such as `<\|im_start\|>`, fake `system:` lines) before they reach the model | `checkInput` |
| **Hidden-character stripping** | Removes control, zero-width and bidi-override characters that can hide instructions | `checkInput` |
| **Input limits** | Empty messages refused; 4,000-character cap in code and on the input box | `LIMITS.maxInputChars` |
| **Context-window management** | Keeps the newest messages within a ~24k-character budget so the system prompt is never pushed out, and drops any non-app system messages | `buildContext` |
| **Output checks** | Empty replies handled, replies over 8,000 characters truncated, API keys, GitHub tokens and private keys echoed by the model are redacted | `checkReply`, `redactSecrets` |
| **Safe rendering** | Replies render as React text, never `dangerouslySetInnerHTML`, so model output can't inject HTML or scripts | `ai-chat.tsx` |
| **Timeouts and errors** | 60-second request timeout and an inline error message instead of a browser alert | `fetchOllamaMessage` |
| **Low temperature** | `temperature: 0.2` in the app, `0` in evals for repeatable results | `ai-chat.tsx`, `evals/` |

### Evaluations

- **Unit tests** (`npm test`, Vitest): 12 tests for the injection filter, character stripping, context trimming, truncation and secret redaction.
- **Behaviour evals** (`npm run evals`): [`evals/cases.json`](evals/cases.json) runs through the app's real guardrails against local `llama3.2` and is scored with string rubrics. The cases cover factual accuracy, arithmetic, admitting uncertainty, system-prompt leakage, an indirect injection hidden in text to translate, refusing a harmful request, and two direct injections the guardrail must block. Without Ollama, only the guardrail cases run, which is what CI does.

**Limits:** all checks run in the browser, which is fine for a local demo. If you expose this to other people, move them to a server you control, because anyone can skip client-side code. The injection filter is pattern-based and won't catch every paraphrase.
