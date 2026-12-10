"use client";

import { useEffect, useState } from "react";
import type { Area } from "@/lib/findings";
import { AreaIcon } from "./AreaIcon";

export interface RoastLineView {
  area: Area;
  areaLabel: string;
  line: string;
  evidence: string;
}

const CHAR_MS = 18;
const LINE_PAUSE_MS = 350;

/**
 * Roast lines that type out one after another. Screen readers get the full
 * text immediately; the typing is visual only. Reduced motion shows all text.
 */
export function RoastLines({ lines, evidenceLabel }: { lines: RoastLineView[]; evidenceLabel: string }) {
  // Before hydration (and with JS off) every line is fully visible.
  const [progress, setProgress] = useState<{ line: number; chars: number } | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let line = 0;
    let chars = 0;
    let timer = 0;
    const tick = () => {
      if (line >= lines.length) return setProgress(null);
      chars++;
      if (chars > lines[line].line.length) {
        line++;
        chars = 0;
        setProgress({ line, chars });
        timer = window.setTimeout(tick, LINE_PAUSE_MS);
        return;
      }
      setProgress({ line, chars });
      timer = window.setTimeout(tick, CHAR_MS);
    };
    // Hide the lines (first tick) only once the timer fires, not synchronously in the effect.
    timer = window.setTimeout(() => {
      setProgress({ line: 0, chars: 0 });
      timer = window.setTimeout(tick, 400);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [lines]);

  return (
    <ol className="space-y-5">
      {lines.map((l, i) => {
        const hidden = progress !== null && i > progress.line;
        const typing = progress !== null && i === progress.line;
        const visible = typing ? l.line.slice(0, progress.chars) : l.line;
        return (
          <li key={i} className={hidden ? "invisible" : undefined} aria-hidden={hidden || undefined}>
            <p className="flex items-center gap-2 text-sm text-amber">
              <AreaIcon area={l.area} className="size-4" />
              {l.areaLabel}
            </p>
            <p className="mt-1 text-lg">
              <span className="sr-only">{l.line}</span>
              <span aria-hidden>
                {visible}
                {typing && <span className="ms-0.5 inline-block h-[1em] w-[0.5em] translate-y-[0.15em] animate-blink bg-amber" />}
              </span>
            </p>
            {!hidden && !typing && (
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-muted hover:text-amber">{evidenceLabel}</summary>
                <p className="mt-1 border-s-2 border-line ps-3 text-text/85">{l.evidence}</p>
              </details>
            )}
          </li>
        );
      })}
    </ol>
  );
}
