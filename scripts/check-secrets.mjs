// Fails if a tracked file looks like it contains a real secret. Run in CI and before commits.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const PATTERNS = [
  ["Anthropic key", /sk-ant-[A-Za-z0-9_-]{20,}/],
  ["Resend key", /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}/],
  ["Google API key", /AIza[0-9A-Za-z_-]{35}/],
  ["Postgres URL with password", /postgres(?:ql)?:\/\/[^:\s"'/]+:[^@\s"']+@(?!localhost|127\.0\.0\.1|host\b)/],
  ["Upstash token", /\bA[A-Za-z0-9]{3}AAIj[A-Za-z0-9_-]{30,}/],
  ["Vercel Blob token", /vercel_blob_rw_[A-Za-z0-9]{10,}/],
  ["Private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];
// Cloudflare's published Turnstile test keys are public by design.
const ALLOWED = [/[123]x0{20,}A[AB]/];

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const forbiddenFiles = files.filter((f) => /(^|\/)\.env(?!\.example$)/.test(f) || f.startsWith(".data/"));
let problems = forbiddenFiles.map((f) => `${f}: file must not be committed`);
for (const f of files) {
  if (/\.(png|jpe?g|ico|woff2?|lock)$/.test(f) || f === "package-lock.json") continue;
  const text = readFileSync(f, "utf8");
  for (const [name, re] of PATTERNS) {
    const m = text.match(re);
    if (m && !ALLOWED.some((a) => a.test(m[0]))) problems.push(`${f}: looks like a ${name}`);
  }
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`check-secrets: ${files.length} tracked files clean`);
