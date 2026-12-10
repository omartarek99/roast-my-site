/**
 * What Claude returns. No score here: the score is computed in code
 * (lib/scoring.ts) and given to Claude as input.
 *
 * Counts (5–7 roasts, 5–8 fixes) are NOT expressed in the schema: structured
 * outputs don't support array-length limits, so lib/roast/grounding.ts
 * enforces them after the call.
 */
import { z } from "zod";
import { AREAS } from "../findings";

export const TONES = ["mild", "spicy", "brutal"] as const;
export type Tone = (typeof TONES)[number];

export const LANGS = ["en", "ar"] as const;
export type Lang = (typeof LANGS)[number];

/** Pseudo-finding id for roasts based only on what the screenshot shows. */
export const VISUAL_FINDING_ID = "visual.screenshot";

export const RoastOutputSchema = z.object({
  siteCategory: z
    .enum(["ok", "adult", "gambling", "hateful"])
    .describe("Classify the site from its screenshot and text. Anything other than ok is not roasted."),
  headline: z.string().describe("One-line burn about the site, under 120 characters."),
  roasts: z.array(
    z.object({
      area: z.enum(AREAS),
      findingId: z.string().describe("Exactly one id from the findings list, or visual.screenshot."),
      line: z.string().describe("The roast line, one or two sentences."),
    }),
  ),
  fixes: z.array(
    z.object({
      priority: z.enum(["high", "medium", "low"]),
      findingIds: z.array(z.string()).describe("One or more ids from the findings list that this fix addresses."),
      title: z.string(),
      why: z.string(),
      how: z.string(),
    }),
  ),
  compliment: z.object({
    findingId: z.string().describe("A passing finding id, or visual.screenshot."),
    line: z.string(),
  }),
});

export type RoastOutput = z.infer<typeof RoastOutputSchema>;
