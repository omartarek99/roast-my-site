import { Check, TriangleExclamationPoint } from "lucide-react";

export interface TerminalLine {
  id: string;
  text: string;
  kind: "command" | "step" | "done" | "warn" | "flavor" | "error";
}

/** Presentational terminal. Always LTR, even on Arabic pages. */
export function Terminal({ label, lines, cursor }: { label: string; lines: TerminalLine[]; cursor: boolean }) {
  return (
    <section
      aria-label={label}
      dir="ltr"
      className="border border-line bg-ink-2 shadow-[0_0_40px_-12px_rgb(255_176_0/0.35)]"
    >
      <div className="flex items-center gap-1.5 border-b border-line px-3 py-2" aria-hidden>
        <span className="size-2.5 rounded-full bg-inferno/80" />
        <span className="size-2.5 rounded-full bg-amber/80" />
        <span className="size-2.5 rounded-full bg-green/70" />
      </div>
      <ol role="log" aria-live="polite" className="space-y-1 p-4 text-sm sm:text-base">
        {lines.map((l) => (
          <li key={l.id} className="flex gap-2 break-words">
            {l.kind === "command" && <span className="glow-amber shrink-0">$</span>}
            {(l.kind === "step" || l.kind === "flavor") && <span className="shrink-0 text-muted">&gt;</span>}
            {l.kind === "done" && <Check aria-label="ok" className="mt-1 size-4 shrink-0 text-green" />}
            {(l.kind === "warn" || l.kind === "error") && (
              <TriangleExclamationPoint aria-label="warning" className="mt-1 size-4 shrink-0 text-amber" />
            )}
            <span
              className={
                l.kind === "command"
                  ? "glow-amber"
                  : l.kind === "flavor"
                    ? "text-muted"
                    : l.kind === "error"
                      ? "text-amber"
                      : l.kind === "done"
                        ? "text-green"
                        : ""
              }
            >
              {l.text}
            </span>
          </li>
        ))}
        {cursor && (
          <li aria-hidden className="flex gap-2">
            <span className="text-muted">&gt;</span>
            <span className="inline-block h-[1.2em] w-[0.6em] translate-y-[0.15em] animate-blink bg-amber" />
          </li>
        )}
      </ol>
    </section>
  );
}
