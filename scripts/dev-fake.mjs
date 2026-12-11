// Dev server with the placeholder roast (no Anthropic key needed) and a local-only
// admin password, unless you set ADMIN_PASSWORD yourself. Never used in production.
import { spawn } from "node:child_process";

const port = process.argv[2] ?? "3100";
const env = { ...process.env, ROAST_FAKE: "1" };
if (!env.ADMIN_PASSWORD) {
  env.ADMIN_PASSWORD = "local-dev-admin";
  console.info("dev:fake: /admin password is \"local-dev-admin\" (local only)");
}
// Cloudflare's published Turnstile test keys (always pass), so the real widget and
// server-side check run locally. Real keys from your environment take precedence.
if (!env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !env.TURNSTILE_SECRET_KEY) {
  env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "1x00000000000000000000AA";
  env.TURNSTILE_SECRET_KEY = "1x0000000000000000000000000000000AA";
}
const child = spawn(`npx next dev --port ${Number(port)}`, { stdio: "inherit", shell: true, env });
child.on("exit", (code) => process.exit(code ?? 0));
