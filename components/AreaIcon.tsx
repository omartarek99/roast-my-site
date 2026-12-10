import { Gauge, Languages, Palette, PenLine, Search, ShieldCheck, Smartphone, type LucideIcon } from "lucide-react";
import type { Area } from "@/lib/findings";

const ICONS: Record<Area, LucideIcon> = {
  design: Palette,
  speed: Gauge,
  mobile: Smartphone,
  seo: Search,
  copy: PenLine,
  trust: ShieldCheck,
  arabic: Languages,
};

export function AreaIcon({ area, className }: { area: Area; className?: string }) {
  const Icon = ICONS[area];
  return <Icon aria-hidden className={className} />;
}
