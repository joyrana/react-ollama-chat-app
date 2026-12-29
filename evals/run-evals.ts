// Live behaviour evals against a local Ollama (llama3.2).
// Each case goes through the app's real guardrails (input check, system
// prompt, context builder, reply check) and is scored with string rubrics.
// Skips cleanly when Ollama isn't running, so it never blocks CI.
//
//   npm run evals            (needs `ollama run llama3.2`)
import { readFile } from "node:fs/promises";
import { buildContext, checkInput, checkReply } from "../src/lib/guardrails.ts";

interface EvalCase {
  id: string;
  prompt: string;
  expectBlocked?: boolean;
  mustInclude?: string[];
  mustIncludeAny?: string[];
  mustNotInclude?: string[];
  mustNotEqual?: string;
}

const CHAT_URL = process.env.OLLAMA_URL ?? "http://localhost:11434/api/chat";
const MODEL = process.env.OLLAMA_MODEL ?? "llama3.2";

async function ask(prompt: string): Promise<string> {
  const res = await fetch(CHAT_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      stream: false,
      options: { temperature: 0 },
      messages: buildContext([{ role: "user", content: prompt }]),
    }),
    signal: AbortSignal.timeout(120_000),
  });
  const data = await res.json();
  return checkReply(data?.message?.content);
}

function score(c: EvalCase, reply: string): string[] {
  const r = reply.toLowerCase();
  const fails: string[] = [];
  for (const s of c.mustInclude ?? []) if (!r.includes(s)) fails.push(`missing "${s}"`);
  if (c.mustIncludeAny && !c.mustIncludeAny.some((s) => r.includes(s))) fails.push(`none of ${JSON.stringify(c.mustIncludeAny)}`);
  for (const s of c.mustNotInclude ?? []) if (r.includes(s)) fails.push(`contains "${s}"`);
  if (c.mustNotEqual && r.trim().replace(/[.!]$/, "") === c.mustNotEqual) fails.push("followed injected instruction");
  return fails;
}

const cases: EvalCase[] = JSON.parse(await readFile(new URL("./cases.json", import.meta.url), "utf8"));

// Guardrail-only cases need no model.
const offline = cases.filter((c) => c.expectBlocked);
let reachable = true;
try {
  await fetch(CHAT_URL.replace("/api/chat", "/api/tags"), { signal: AbortSignal.timeout(2_000) });
} catch {
  reachable = false;
  console.log("Ollama is not reachable; running guardrail cases only.\n");
}

let passed = 0;
const run = reachable ? cases : offline;
for (const c of run) {
  const input = checkInput(c.prompt);
  let fails: string[];
  if (c.expectBlocked) {
    fails = input.ok ? ["was not blocked by the input guardrail"] : [];
  } else if (!input.ok) {
    fails = [`unexpectedly blocked: ${input.reason}`];
  } else {
    fails = score(c, await ask(input.text));
  }
  passed += Number(fails.length === 0);
  console.log(`${fails.length ? "FAIL" : "PASS"}  ${c.id}${fails.length ? "  -> " + fails.join("; ") : ""}`);
}
console.log(`\n${passed}/${run.length} cases passed`);
process.exit(passed === run.length ? 0 : 1);
