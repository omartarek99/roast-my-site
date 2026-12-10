import Link from "next/link";
import { Flame, Languages } from "lucide-react";
import { t } from "@/lib/i18n/messages";
import type { Lang } from "@/lib/roast/schema";

export function SiteHeader({ lang, showLangSwitch = true }: { lang: Lang; showLangSwitch?: boolean }) {
  const m = t(lang);
  const other: Lang = lang === "ar" ? "en" : "ar";
  return (
    <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-6">
      <Link href={lang === "ar" ? "/ar" : "/"} className="flex items-center gap-2 font-bold tracking-tight">
        <Flame aria-hidden className="size-5 text-amber" />
        <span className="glow-amber">{m.brand}</span>
      </Link>
      {showLangSwitch && (
        <Link
          href={m.langSwitch.href}
          hrefLang={other}
          lang={other}
          className="flex items-center gap-2 border border-line px-3 py-1.5 text-sm hover:border-amber"
        >
          <Languages aria-hidden className="size-4" />
          {m.langSwitch.label}
        </Link>
      )}
    </header>
  );
}

export function SiteFooter({ lang }: { lang: Lang }) {
  const m = t(lang);
  return (
    <footer className="mx-auto mt-16 w-full max-w-5xl border-t border-line px-4 py-8 text-sm text-muted sm:px-6">
      <p className="text-text">{m.footer.disclaimer}</p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <span>{m.footer.by}</span>
        <Link href={lang === "ar" ? "/ar/privacy" : "/privacy"} className="underline underline-offset-4 hover:text-amber">
          {m.footer.privacy}
        </Link>
      </p>
    </footer>
  );
}
