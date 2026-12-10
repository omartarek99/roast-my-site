/** Events streamed from POST /api/roast. Shared by the route and the client. */
import type { StepId, StepStatus } from "./analyze";

export type RoastStep = StepId | "roast" | "save";

export type RoastEvent =
  | { type: "step"; step: RoastStep; status: StepStatus; info?: Record<string, unknown> }
  | { type: "done"; id: string }
  | { type: "error"; code: string };

export function encodeEvent(e: RoastEvent): string {
  return `data: ${JSON.stringify(e)}\n\n`;
}

/** Parse a growing SSE text buffer; returns complete events and the leftover tail. */
export function parseEvents(buffer: string): { events: RoastEvent[]; rest: string } {
  const events: RoastEvent[] = [];
  const parts = buffer.split("\n\n");
  const rest = parts.pop() ?? "";
  for (const part of parts) {
    const data = part
      .split("\n")
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trimStart())
      .join("\n");
    if (!data) continue;
    try {
      events.push(JSON.parse(data) as RoastEvent);
    } catch {
      // ignore a malformed chunk
    }
  }
  return { events, rest };
}
