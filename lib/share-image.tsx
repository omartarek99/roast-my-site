/**
 * Share images rendered with next/og (Satori). Fonts are read from the
 * @fontsource packages (woff: Satori doesn't read woff2).
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { t } from "./i18n/messages";
import { heatLevel } from "./scoring";
import type { StoredRoast } from "./store";

const FONT_DIR = path.join(process.cwd(), "node_modules", "@fontsource");
let fontsPromise: Promise<{ name: string; data: Buffer; weight: 400 | 700; style: "normal" }[]> | null = null;

function loadFonts() {
  fontsPromise ??= Promise.all([
    readFile(path.join(FONT_DIR, "ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff")),
    readFile(path.join(FONT_DIR, "ibm-plex-mono/files/ibm-plex-mono-latin-700-normal.woff")),
    readFile(path.join(FONT_DIR, "ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff")),
    readFile(path.join(FONT_DIR, "ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-700-normal.woff")),
  ]).then(([m4, m7, a4, a7]) => [
    { name: "Plex Mono", data: m4, weight: 400 as const, style: "normal" as const },
    { name: "Plex Mono", data: m7, weight: 700 as const, style: "normal" as const },
    { name: "Plex Arabic", data: a4, weight: 400 as const, style: "normal" as const },
    { name: "Plex Arabic", data: a7, weight: 700 as const, style: "normal" as const },
  ]);
  return fontsPromise;
}

const COLORS = {
  ink: "#191a23",
  line: "#3a3b4a",
  text: "#ece7da",
  muted: "#a3a1ae",
  amber: "#ffb000",
  heat: { inferno: "#ff2d2d", hot: "#ff5a1f", warm: "#ffb000", mild: "#00ff41" },
};

function clip(s: string, max: number) {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

/**
 * Satori shapes Arabic letters but lays words out left-to-right. For RTL text,
 * render each word as its own box in a wrapping row-reverse flex row, so words
 * run right-to-left and wrap correctly. Consecutive non-Arabic words (a domain,
 * "60/100", "Roast My Site") stay together as one LTR chunk.
 */
function TextBlock({ text, rtl, style }: { text: string; rtl: boolean; style: Record<string, string | number> }) {
  if (!rtl) return <div style={{ display: "flex", ...style }}>{text}</div>;
  const chunks: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = chunks.at(-1);
    if (last !== undefined && !ARABIC_RE.test(word) && !ARABIC_RE.test(last)) chunks[chunks.length - 1] = `${last} ${word}`;
    else chunks.push(word);
  }
  return (
    <div style={{ display: "flex", flexDirection: "row-reverse", flexWrap: "wrap", columnGap: "0.3em", ...style }}>
      {chunks.map((c, i) => (
        <span key={i} style={{ display: "flex" }}>
          {c}
        </span>
      ))}
    </div>
  );
}


export async function renderShareImage(r: StoredRoast, size: { width: number; height: number }) {
  const m = t(r.lang);
  const heat = heatLevel(r.score);
  const color = COLORS.heat[heat];
  const tall = size.height > size.width;
  const rtl = r.lang === "ar";
  const segments = 20;
  const lit = Math.round(((100 - r.score) / 100) * segments);
  const textFont = rtl ? "Plex Arabic, Plex Mono" : "Plex Mono";
  const firstLine = r.roast.roasts[0]?.line;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: COLORS.ink,
          color: COLORS.text,
          padding: tall ? 80 : 64,
          fontFamily: "Plex Mono",
          backgroundImage: "linear-gradient(rgba(255,176,0,0.06), rgba(25,26,35,0) 40%)",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: tall ? 34 : 28, color: COLORS.muted }}>
            <span style={{ color: COLORS.amber, marginRight: 16 }}>$</span>
            {`roast ${clip(r.domain, 40)}`}
          </div>
          <div style={{ display: "flex", alignItems: "baseline", marginTop: tall ? 60 : 32 }}>
            <span style={{ fontSize: tall ? 260 : 170, fontWeight: 700, color, lineHeight: 1, textShadow: `0 0 30px ${color}` }}>{r.score}</span>
            <span style={{ fontSize: tall ? 56 : 44, color: COLORS.muted, marginLeft: 16 }}>/100</span>
          </div>
          <div style={{ display: "flex", marginTop: 24, gap: 6 }}>
            {Array.from({ length: segments }, (_, i) => (
              <div key={i} style={{ flex: 1, height: tall ? 26 : 18, background: i < lit ? color : "#2a2b38" }} />
            ))}
          </div>
          <TextBlock
            text={clip(r.roast.headline, tall ? 110 : 80)}
            rtl={rtl}
            style={{ marginTop: tall ? 64 : 36, fontSize: tall ? 64 : 46, fontWeight: 700, lineHeight: 1.25, fontFamily: textFont }}
          />
          {tall && firstLine && (
            <div
              style={{
                display: "flex",
                marginTop: 40,
                borderLeft: rtl ? "none" : `6px solid ${COLORS.amber}`,
                borderRight: rtl ? `6px solid ${COLORS.amber}` : "none",
                paddingLeft: rtl ? 0 : 28,
                paddingRight: rtl ? 28 : 0,
              }}
            >
              <TextBlock text={clip(firstLine, 200)} rtl={rtl} style={{ flex: 1, fontSize: 38, lineHeight: 1.45, color: COLORS.text, fontFamily: textFont }} />
            </div>
          )}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: tall ? 30 : 24, color: COLORS.muted }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ color: COLORS.amber, fontWeight: 700, fontSize: tall ? 40 : 30 }}>Roast My Site</span>
            <span>by Vizo</span>
          </div>
          <TextBlock text={m.footer.disclaimer} rtl={rtl} style={{ fontFamily: textFont, maxWidth: "55%", justifyContent: "flex-start" }} />
        </div>
      </div>
    ),
    { ...size, fonts: await loadFonts() },
  );
}
