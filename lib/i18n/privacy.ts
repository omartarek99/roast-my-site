import type { Lang } from "../roast/schema";

export interface PrivacyContent {
  title: string;
  description: string;
  updated: string;
  intro: string;
  sections: { heading: string; paragraphs: string[]; list?: string[] }[];
  contactHeading: string;
  contactWithEmail: (email: string) => string;
  contactWithoutEmail: string;
}

const UPDATED = "2026-12-11";

const en: PrivacyContent = {
  title: "Privacy",
  description: "What Roast My Site collects, why, how long it keeps it and who it shares it with.",
  updated: `Last updated ${UPDATED}`,
  intro: "Roast My Site is a free tool made by Vizo. This page explains what it collects when you use it.",
  sections: [
    {
      heading: "When you roast a website",
      paragraphs: [
        "We open the homepage you entered once, the way a visitor's browser would, and run Google's PageSpeed Insights test on it.",
        "We keep the address, the check results, the score, the roast, the fix list and a mobile screenshot of the page. We never keep the page's HTML. Screenshots are deleted automatically after 30 days.",
        "Anyone with a roast's link can open it. Roast pages aren't listed anywhere and ask search engines not to index them.",
      ],
    },
    {
      heading: "Your IP address",
      paragraphs: [
        "We don't store your IP address with your roast. To prevent abuse, a scrambled (hashed) form of it counts how many roasts you start, and that counter expires within 24 hours.",
      ],
    },
    {
      heading: "If you unlock the full fix list",
      paragraphs: [
        "We store the email address or WhatsApp number you enter, which roast you unlocked, your language and your answers to the two optional boxes.",
        "If you gave an email address, we email you the fix list. Vizo is told about each unlock. Vizo contacts you about its services only if you ticked the box that allows it. Your roast appears in a public Hall of Flame only if you ticked that box.",
      ],
    },
    {
      heading: "Services we use",
      paragraphs: ["These companies process data for us to run the tool:"],
      list: [
        "Google PageSpeed Insights: tests the website's speed and takes the screenshot.",
        "Anthropic (Claude): writes the roast from the check results and the screenshot. It doesn't receive your contact details.",
        "Cloudflare Turnstile: checks in your browser that you're a person, not a bot.",
        "Vercel: hosts the site and stores screenshots.",
        "Neon: stores roasts and unlock details.",
        "Upstash: keeps the short-lived rate-limit counters and the 24-hour roast cache.",
        "Resend: sends the fix-list email and Vizo's unlock alert.",
      ],
    },
    {
      heading: "Cookies",
      paragraphs: [
        "We don't use advertising or analytics cookies. We set one cookie when you unlock a fix list, so that roast stays unlocked for you. Vizo staff get a sign-in cookie on the admin page.",
      ],
    },
  ],
  contactHeading: "Deleting your data",
  contactWithEmail: (email) =>
    `Email ${email} to have your unlock details deleted, or to have the roast of your own website removed. Tell us the roast link or the email or number you used.`,
  contactWithoutEmail:
    "Contact Vizo to have your unlock details deleted, or to have the roast of your own website removed. Tell us the roast link or the email or number you used.",
};

const ar: PrivacyContent = {
  title: "الخصوصية",
  description: "ما الذي يجمعه حمّص موقعي، ولماذا، وكم يحتفظ به، ومع من يشاركه.",
  updated: `آخر تحديث ${UPDATED}`,
  intro: "حمّص موقعي أداة مجانية من Vizo. توضح هذه الصفحة ما تجمعه الأداة عند استخدامها.",
  sections: [
    {
      heading: "عندما تحمّص موقعاً",
      paragraphs: [
        "نفتح الصفحة الرئيسية التي أدخلتها مرة واحدة، كما يفعل متصفح أي زائر، ونشغّل عليها اختبار PageSpeed Insights من Google.",
        "نحتفظ بالرابط ونتائج الفحص والدرجة والتحميص وقائمة الإصلاحات ولقطة شاشة للجوال. لا نحتفظ أبداً بكود HTML للصفحة. تُحذف لقطات الشاشة تلقائياً بعد 30 يوماً.",
        "يستطيع أي شخص لديه رابط التحميص فتحه. صفحات التحميص غير مدرجة في أي مكان، وتطلب من محركات البحث عدم أرشفتها.",
      ],
    },
    {
      heading: "عنوان IP الخاص بك",
      paragraphs: [
        "لا نحفظ عنوان IP مع التحميص. لمنع إساءة الاستخدام، نستخدم صيغة مشفّرة (hash) منه لعدّ التحميصات التي تبدأها، وينتهي هذا العدّاد خلال 24 ساعة.",
      ],
    },
    {
      heading: "إذا فتحت قائمة الإصلاحات كاملة",
      paragraphs: [
        "نحفظ البريد الإلكتروني أو رقم واتساب الذي تدخله، والتحميص الذي فتحته، ولغتك، وإجاباتك على المربعين الاختياريين.",
        "إذا أدخلت بريداً إلكترونياً نرسل لك قائمة الإصلاحات. تصل Vizo رسالة بكل عملية فتح، ولا تتواصل معك بخصوص خدماتها إلا إذا اخترت المربع الذي يسمح بذلك. لا يظهر تحميصك في قاعة اللهب العامة إلا إذا اخترت ذلك المربع.",
      ],
    },
    {
      heading: "الخدمات التي نستخدمها",
      paragraphs: ["تعالج هذه الشركات البيانات نيابة عنا لتشغيل الأداة:"],
      list: [
        "Google PageSpeed Insights: يختبر سرعة الموقع ويلتقط لقطة الشاشة.",
        "Anthropic (Claude): يكتب التحميص من نتائج الفحص ولقطة الشاشة، ولا يستلم بيانات التواصل الخاصة بك.",
        "Cloudflare Turnstile: يتحقق في متصفحك أنك شخص حقيقي وليس برنامجاً آلياً.",
        "Vercel: يستضيف الموقع ويخزّن لقطات الشاشة.",
        "Neon: يخزّن التحميصات وبيانات الفتح.",
        "Upstash: يحفظ عدّادات الحد المؤقتة وذاكرة التحميص لمدة 24 ساعة.",
        "Resend: يرسل بريد قائمة الإصلاحات وتنبيه Vizo بعملية الفتح.",
      ],
    },
    {
      heading: "ملفات تعريف الارتباط (الكوكيز)",
      paragraphs: [
        "لا نستخدم كوكيز للإعلانات أو التحليلات. نضع ملفاً واحداً عندما تفتح قائمة الإصلاحات، ليبقى ذلك التحميص مفتوحاً لك. ويحصل فريق Vizo على ملف تسجيل دخول في صفحة الإدارة.",
      ],
    },
  ],
  contactHeading: "حذف بياناتك",
  contactWithEmail: (email) =>
    `راسل ${email} لحذف بيانات الفتح الخاصة بك، أو لإزالة تحميص موقعك. أرسل لنا رابط التحميص أو البريد أو الرقم الذي استخدمته.`,
  contactWithoutEmail:
    "تواصل مع Vizo لحذف بيانات الفتح الخاصة بك، أو لإزالة تحميص موقعك. أرسل لنا رابط التحميص أو البريد أو الرقم الذي استخدمته.",
};

export const PRIVACY: Record<Lang, PrivacyContent> = { en, ar };
