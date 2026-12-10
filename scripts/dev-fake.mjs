// Dev server with the placeholder roast (no Anthropic key needed). Never used in production.
import { spawn } from "node:child_process";

const port = process.argv[2] ?? "3100";
const child = spawn("npx", ["next", "dev", "--port", port], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, ROAST_FAKE: "1" },
});
child.on("exit", (code) => process.exit(code ?? 0));
