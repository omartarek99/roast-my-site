/**
 * Analyze a URL and roast it with Claude.
 *   npm run roast -- https://example.com [en|ar] [mild|spicy|brutal]
 *   npm run roast -- https://example.com en spicy --dry-run   (no API call; prints the request)
 * Reads PSI_API_KEY and ANTHROPIC_API_KEY from .env.local if present (never printed).
 */
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { analyzeSite, AnalysisError } from "../lib/analyze";
import { generateRoast } from "../lib/roast/claude";
import { SYSTEM_PROMPT, buildUserContent } from "../lib/roast/prompt";
import { LANGS, RoastOutputSchema, TONES, type Lang, type Tone } from "../lib/roast/schema";

try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const [url, langArg = "en", toneArg = "spicy"] = args.filter((a) => !a.startsWith("--"));
  if (!url || !LANGS.includes(langArg as Lang) || !TONES.includes(toneArg as Tone)) {
    console.error("Usage: npm run roast -- <url> [en|ar] [mild|spicy|brutal] [--dry-run]");
    process.exit(1);
  }
  const t0 = Date.now();
  let analysis;
  try {
    analysis = await analyzeSite(url);
  } catch (e) {
    if (e instanceof AnalysisError) {
      console.error(`Blocked/failed: ${e.code}: ${e.message}`);
      process.exit(2);
    }
    throw e;
  }
  const input = {
    domain: analysis.domain,
    lang: langArg as Lang,
    tone: toneArg as Tone,
    score: analysis.score.score,
    speedUnknown: analysis.score.speedUnknown,
    findings: analysis.findings,
    facts: analysis.facts,
    screenshot: analysis.psi?.screenshot ?? null,
  };
  console.log(`Analysis: ${Date.now() - t0} ms, score ${input.score}${input.speedUnknown ? " (speed unknown)" : ""}, ${input.findings.length} findings, screenshot: ${input.screenshot ? "yes" : "no"}`);

  if (dryRun) {
    const format = betaZodOutputFormat(RoastOutputSchema);
    console.log("\nJSON schema sent to the API:\n" + JSON.stringify(format, null, 1).slice(0, 4000));
    const text = buildUserContent(input).find((b) => b.type === "text") as { text: string };
    console.log(`\nSystem prompt: ${SYSTEM_PROMPT.length} chars (~${Math.round(SYSTEM_PROMPT.length / 4)} tokens)`);
    console.log(`User text: ${text.text.length} chars (~${Math.round(text.text.length / 4)} tokens)\n`);
    console.log(text.text);
    return;
  }

  const t1 = Date.now();
  const r = await generateRoast(input);
  console.log(`Claude: ${Date.now() - t1} ms, total ${Date.now() - t0} ms, cost $${r.costUsd.toFixed(4)}\n`);
  if (r.kind !== "roast") {
    console.log(r);
    return;
  }
  console.log(`[${r.model}, ${r.attempts} attempt(s)] usage`, r.usage);
  if (r.warnings.length) console.log("warnings:", r.warnings);
  console.log(`\n${r.roast.headline}\n`);
  for (const line of r.roast.roasts) console.log(`> [${line.area}] ${line.line}\n    evidence: ${line.evidence ?? "(screenshot)"}`);
  console.log(`\n+ ${r.roast.compliment.line}\n`);
  for (const f of r.roast.fixes) console.log(`- (${f.priority}) ${f.title} [${f.findingIds.join(", ")}]\n    why: ${f.why}\n    how: ${f.how}`);
}

void main();
