import { heatLevel } from "@/lib/scoring";

type Heat = ReturnType<typeof heatLevel>;

export const HEAT_TEXT: Record<Heat, string> = {
  inferno: "text-inferno [text-shadow:0_0_10px_rgb(255_45_45/0.7),0_0_34px_rgb(255_45_45/0.45)]",
  hot: "text-hot [text-shadow:0_0_8px_rgb(255_90_31/0.6),0_0_26px_rgb(255_90_31/0.3)]",
  warm: "glow-amber",
  mild: "glow-green",
};

const SEGMENT_COLOR: Record<Heat, string> = {
  inferno: "bg-inferno shadow-[0_0_12px_rgb(255_45_45/0.9)]",
  hot: "bg-hot shadow-[0_0_10px_rgb(255_90_31/0.75)]",
  warm: "bg-amber shadow-[0_0_8px_rgb(255_176_0/0.6)]",
  mild: "bg-green shadow-[0_0_6px_rgb(0_255_65/0.5)]",
};

const SEGMENTS = 20;

/**
 * Segmented phosphor bar. The worse the score, the more segments burn and
 * the hotter they glow: heat = 100 - score.
 */
export function HeatMeter({ score, label, heatLabel }: { score: number; label: string; heatLabel: string }) {
  const heat = heatLevel(score);
  const lit = Math.round(((100 - score) / 100) * SEGMENTS);
  return (
    <div>
      <p className="flex items-baseline gap-3">
        <span className={`text-7xl font-bold tabular-nums sm:text-8xl ${HEAT_TEXT[heat]}`}>{score}</span>
        <span className="text-xl text-muted">/100</span>
        <span className={`ms-2 text-lg font-bold uppercase tracking-widest ${HEAT_TEXT[heat]}`}>{heatLabel}</span>
      </p>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={score}
        aria-valuetext={`${score}/100, ${heatLabel}`}
        dir="ltr"
        className="mt-4 flex gap-1"
      >
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span key={i} className={`h-4 flex-1 ${i < lit ? SEGMENT_COLOR[heat] : "bg-ink-3"}`} />
        ))}
      </div>
    </div>
  );
}
