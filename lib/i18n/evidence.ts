/**
 * Evidence shown under each roast line, rendered from the finding (never from
 * the model). English uses the finding's own detail; Arabic has a template per
 * finding id, falling back to the English detail.
 */
import type { Finding } from "../findings";
import type { Lang } from "../roast/schema";

type P = NonNullable<Finding["params"]>;
const n = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0));
const sec = (ms: unknown) => `${(n(ms) / 1000).toFixed(1)} ث`;

const AR: Record<string, (p: P, status: Finding["status"]) => string> = {
  "html.https": (p) => (p.https ? "الموقع يعمل عبر HTTPS." : "الموقع يعمل عبر HTTP بدون تشفير HTTPS."),
  "html.title": (p) => (n(p.length) === 0 ? "الصفحة بلا وسم <title>." : `طول عنوان الصفحة ${n(p.length)} حرفاً (الأفضل بين 10 و70).`),
  "html.meta_description": (p) =>
    n(p.length) === 0 ? "لا يوجد وصف meta، فمحركات البحث تخمّن ما تعرضه." : `طول وصف meta ${n(p.length)} حرفاً (المفيد بين 50 و170).`,
  "html.og_tags": (p) =>
    p.ogTitle && p.ogImage
      ? "وسوم Open Graph مضبوطة، فالروابط المشاركة تظهر بمعاينة."
      : p.ogTitle || p.ogImage
        ? `وسوم Open Graph ناقصة: ${p.ogTitle ? "لا يوجد og:image" : "لا يوجد og:title"}.`
        : "لا توجد وسوم Open Graph: الروابط المشاركة على واتساب ووسائل التواصل تظهر بلا معاينة.",
  "html.viewport": (p) =>
    !p.hasDeviceWidth ? "لا يوجد وسم viewport للجوال: الهاتف يعرض نسخة الكمبيوتر مصغّرة." : p.blocksZoom ? "وسم viewport يمنع الزائر من التكبير." : "وسم viewport للجوال مضبوط.",
  "html.lang": (p) => (p.lang ? `الصفحة تحدد لغتها (lang="${p.lang}").` : "وسم <html> بلا خاصية lang."),
  "html.arabic": (p) =>
    p.isArabicPage ? "الصفحة الرئيسية نفسها بالعربية." : p.hreflangAr || p.arabicLink ? "توجد نسخة عربية مرتبطة من الصفحة الرئيسية." : "لا توجد نسخة عربية: لا محتوى عربي، ولا hreflang=\"ar\"، ولا رابط لصفحة عربية.",
  "html.rtl": (p, s) => (s === "pass" ? 'الصفحة العربية تضبط dir="rtl".' : 'الصفحة بالعربية لكنها لا تضبط dir="rtl"، فقد ينقلب اتجاه التخطيط وعلامات الترقيم.'),
  "html.favicon": (p) => (p.favicon ? "توجد أيقونة للموقع (favicon)." : "لا توجد أيقونة للموقع (favicon) في الكود."),
  "html.h1": (p) => (n(p.count) === 1 ? "في الصفحة عنوان H1 واحد." : n(p.count) === 0 ? "الصفحة بلا عنوان H1." : `في الصفحة ${n(p.count)} عناوين H1 (واحد أوضح للزوار ولمحركات البحث).`),
  "html.img_alt": (p) => (n(p.total) === 0 ? "لا توجد صور في الصفحة." : `${n(p.withAlt)} من ${n(p.total)} صورة لها نص بديل (${n(p.percent)}٪).`),
  "html.whatsapp": (p) => (p.whatsapp ? "يوجد رابط واتساب." : "لا يوجد رابط واتساب في الصفحة الرئيسية، في سوق يعمل على واتساب."),
  "html.contact": (_p, s) => (s === "pass" ? "يستطيع الزوار التواصل معكم." : "لا رقم هاتف ولا بريد ولا واتساب ولا صفحة تواصل في الصفحة الرئيسية."),
  "html.social": (p) => (n(p.count) > 0 ? `روابط إلى ${String(p.networks).split(",").join("، ")}.` : "لا توجد روابط لوسائل التواصل."),
  "html.placeholder_links": (p) => (n(p.count) === 0 ? "لا روابط وهمية أو معطّلة." : `${n(p.count)} رابطاً لا يؤدي إلى أي مكان (href="#" أو فارغ أو javascript:void(0) أو عنوان تجريبي).`),
  "html.copyright": (p) =>
    p.year == null ? "لم نجد سنة حقوق النشر." : n(p.age) <= 0 ? `سنة حقوق النشر محدّثة (${p.year}).` : `الفوتر ما زال يقول © ${p.year}، متأخر ${n(p.age)} ${n(p.age) === 1 ? "سنة" : "سنوات"}.`,
  "html.html_weight": (p) => (p.truncated ? "كود HTML وحده أكبر من 2 ميغابايت." : `حجم مستند HTML ${n(p.kb)} كيلوبايت.`),
  "html.scripts": (p) => `الصفحة تحمّل ${n(p.scripts)} وسم script (${n(p.externalScripts)} خارجية).`,
  "html.lorem": (p) => (n(p.count) > 0 ? `نص "Lorem ipsum" التجريبي يظهر ${n(p.count)} مرة.` : "لا يوجد نص تجريبي."),
  "psi.performance": (p) => `درجة الأداء على الجوال في Lighthouse ${n(p.score)}/100.`,
  "psi.accessibility": (p) => `درجة سهولة الوصول في Lighthouse ${n(p.score)}/100.`,
  "psi.seo": (p) => `درجة السيو في Lighthouse ${n(p.score)}/100.`,
  "psi.best_practices": (p) => `درجة أفضل الممارسات في Lighthouse ${n(p.score)}/100.`,
  "psi.lcp": (p) => `أكبر عنصر يظهر على الجوال بعد ${sec(p.ms)} (الجيد أقل من 2.5 ث).`,
  "psi.cls": (p) => `مؤشر اهتزاز التخطيط CLS يساوي ${n(p.cls).toFixed(2)} (الجيد أقل من 0.1).`,
  "psi.tbt": (p) => `زمن الحجب الكلي ${n(p.ms)} ملي ثانية (الجيد أقل من 200).`,
  "psi.inp": (p) => `الزوار الحقيقيون ينتظرون ${n(p.ms)} ملي ثانية حتى تستجيب الصفحة للمس (INP، الجيد أقل من 200).`,
  "psi.page_weight": (p) => `الصفحة الرئيسية تحمّل ${n(p.mb).toFixed(1)} ميغابايت إجمالاً.`,
};

export function evidenceText(f: Pick<Finding, "id" | "detail" | "params" | "status">, lang: Lang): string {
  if (lang === "ar") {
    const tpl = AR[f.id];
    if (tpl) return tpl(f.params ?? {}, f.status);
  }
  return f.detail;
}

export const HAS_AR_TEMPLATE = (id: string) => id in AR;
