// Writes docs/PRIVACY.md from the page's English text: npm run privacy:md
import { writeFileSync } from "node:fs";
import { PRIVACY } from "../lib/i18n/privacy";

const p = PRIVACY.en;
const out = [
  `# ${p.title}`,
  "",
  `_${p.updated}. Generated from \`lib/i18n/privacy.ts\` (the /privacy page); edit that file, then run \`npm run privacy:md\`._`,
  "",
  p.intro,
  ...p.sections.flatMap((s) => ["", `## ${s.heading}`, "", ...s.paragraphs.flatMap((x) => [x, ""]), ...(s.list ?? []).map((x) => `- ${x}`)]),
  "",
  `## ${p.contactHeading}`,
  "",
  p.contactWithEmail("the address set in NEXT_PUBLIC_PRIVACY_EMAIL"),
  "",
].join("\n").replace(/\n{3,}/g, "\n\n");
writeFileSync("docs/PRIVACY.md", out);
console.log("wrote docs/PRIVACY.md");
