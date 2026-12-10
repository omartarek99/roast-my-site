/**
 * Run the M1 analysis on a real URL and print findings, score and timings.
 *   npm run analyze -- https://example.com
 * Reads PSI_API_KEY from .env.local if present (never printed).
 */
import { analyzeSite, AnalysisError } from "../lib/analyze";

try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local: PSI will be skipped
}

async function main() {
  const url = process.argv[2];
  if (!url) {
    console.error("Usage: npm run analyze -- <url>");
    process.exit(1);
  }
  const t0 = Date.now();
  try {
    const r = await analyzeSite(url, {
      onProgress: (step, status, info) =>
        console.log(`> [${String(Date.now() - t0).padStart(5)} ms] ${step} ${status}${info ? " " + JSON.stringify(info) : ""}`),
    });
    console.log(`\nScore ${r.score.score}/100${r.score.speedUnknown ? " (speed unknown)" : ""}`, r.score.breakdown);
    if (r.psiError) console.log(`PSI: ${r.psiError}`);
    if (r.htmlError) console.log(`HTML: ${r.htmlError}`);
    console.log("Facts:", r.facts);
    for (const f of r.findings) console.log(`  ${f.status.padEnd(4)} ${f.id.padEnd(24)} ${f.detail}`);
    console.log("Timings (ms):", r.timings, "screenshot:", r.psi?.screenshot ? `${r.psi.screenshot.base64.length} b64 chars` : "none");
  } catch (e) {
    if (e instanceof AnalysisError) console.error(`Blocked/failed: ${e.code}: ${e.message}`);
    else throw e;
    process.exitCode = 2;
  }
}

void main();
