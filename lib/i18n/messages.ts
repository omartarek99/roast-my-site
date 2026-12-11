import type { Area } from "../findings";
import type { Lang, Tone } from "../roast/schema";
import type { RoastStep } from "../sse";

export interface Messages {
  dir: "ltr" | "rtl";
  meta: { title: string; description: string };
  brand: string;
  langSwitch: { label: string; href: string };
  hero: { title: string; lead: string };
  form: {
    urlLabel: string;
    urlPlaceholder: string;
    toneLegend: string;
    tones: Record<Tone, { name: string; hint: string }>;
    submit: string;
    submitting: string;
    langNote: string;
  };
  terminal: {
    label: string;
    command: (url: string, tone: Tone) => string;
    steps: Partial<Record<`${RoastStep}:${"start" | "done" | "failed" | "skipped"}`, string>>;
    flavor: string[];
    stillCooking: string;
    redirecting: string;
    tryAgain: string;
  };
  errors: Record<string, string>;
  examples: { title: string; note: string; items: { domain: string; score: number; headline: string; line: string }[] };
  how: { title: string; steps: { title: string; body: string }[] };
  faq: { title: string; items: { q: string; a: string }[] };
  footer: { disclaimer: string; privacy: string; by: string };
  result: {
    scoreLabel: string;
    heat: Record<"inferno" | "hot" | "warm" | "mild", string>;
    speedUnknown: string;
    screenshotAlt: (domain: string) => string;
    noScreenshot: string;
    roastTitle: string;
    evidence: string;
    visualEvidence: string;
    complimentTitle: string;
    fixesTitle: string;
    fixesLead: string;
    priority: Record<"high" | "medium" | "low", string>;
    why: string;
    how: string;
    lockedTitle: (n: number) => string;
    lockedBody: string;
    ctaTitle: string;
    ctaBody: string;
    ctaWhatsApp: string;
    ctaBrief: string;
    shareTitle: string;
    copyLink: string;
    copied: string;
    shareX: string;
    shareLinkedIn: string;
    shareWhatsApp: string;
    downloadCard: string;
    roastAnother: string;
    reroast: string;
    reroastNote: string;
    screenshotExpired: string;
    roastedOn: (date: string) => string;
    toneLabel: Record<Tone, string>;
    shareText: (domain: string, score: number) => string;
  };
  lead: {
    email: string;
    whatsapp: string;
    whatsappHint: string;
    either: string;
    contactOptIn: string;
    hallOptIn: string;
    submit: string;
    submitting: string;
    privacy: string;
    unlocked: string;
    emailSent: string;
    errors: Record<"need_contact" | "bad_email" | "bad_whatsapp" | "not_found" | "failed" | "rate_limited" | "verification_failed", string>;
  };
  emails: {
    fixPlanSubject: (domain: string) => string;
    fixPlanIntro: (domain: string, score: number) => string;
    viewOnline: string;
    ctaLine: string;
    whyYouGotThis: string;
  };
  vizoWhatsAppText: (url: string, score: number) => string;
  areas: Record<Area, string>;
}

const en: Messages = {
  dir: "ltr",
  meta: {
    title: "Roast My Site by Vizo: a funny, honest website review in 20 seconds",
    description:
      "Paste your website address and get a funny but honest roast, a score out of 100 and a serious fix list. Free, in English or Arabic, by Vizo.",
  },
  brand: "Roast My Site",
  langSwitch: { label: "العربية", href: "/ar" },
  hero: {
    title: "Is your website roast-worthy?",
    lead: "Paste your homepage. We measure its speed, mobile layout, SEO and trust signals, then roast it. The jokes are for fun; the fix list is real.",
  },
  form: {
    urlLabel: "Website address",
    urlPlaceholder: "yourbusiness.qa",
    toneLegend: "Heat level",
    tones: {
      mild: { name: "Mild", hint: "Friendly teasing" },
      spicy: { name: "Spicy", hint: "Stand-up comedy" },
      brutal: { name: "Brutal", hint: "No mercy for the website" },
    },
    submit: "Roast it",
    submitting: "Roasting…",
    langNote: "The roast will be written in English.",
  },
  terminal: {
    label: "Roast progress",
    command: (url, tone) => `roast ${url} --heat=${tone}`,
    steps: {
      "validate:start": "checking the address is a public website",
      "validate:done": "address ok",
      "fetch:start": "fetching the homepage like a normal visitor",
      "fetch:done": "homepage loaded",
      "fetch:failed": "couldn't load the HTML, carrying on with speed data",
      "psi:start": "measuring mobile speed with Google PageSpeed Insights",
      "psi:done": "speed measured",
      "psi:failed": "speed test didn't finish, roasting without it",
      "checks:start": "checking titles, Arabic version, WhatsApp, footer year…",
      "checks:done": "checks done",
      "score:done": "score calculated",
      "roast:start": "writing the roast",
      "roast:done": "roast ready",
      "save:done": "saved",
    },
    flavor: [
      "scanning the hero section",
      "counting the H1s",
      "reading the footer for an old copyright year",
      "looking for a WhatsApp button",
      "waiting for the largest image to show up",
    ],
    stillCooking: "Still cooking. Slow websites take longer to measure, which is a roast in itself.",
    redirecting: "opening your results",
    tryAgain: "Try again",
  },
  errors: {
    rate_hour: "You've roasted 3 sites in the last hour. Try again in about {n} minutes.",
    rate_day: "You've reached today's limit of 10 roasts. Come back tomorrow.",
    daily_cap: "We've roasted as many sites as we can for today. Please try again tomorrow.",
    verification_failed: "We couldn't confirm you're a person. Reload the page and try again.",
    unavailable: "Roasting is paused right now. Please try again later.",
    invalid_url: "That doesn't look like a website address.",
    unsupported_protocol: "Only http and https websites can be roasted.",
    credentials_in_url: "Remove the username or password from the address.",
    blocked_port: "Only websites on standard ports can be roasted.",
    blocked_host: "That address isn't a public website.",
    blocked_ip: "That address points to a private network, so we won't fetch it.",
    social_profile: "We roast websites, not social media profiles. Paste your own website's address.",
    dns_failed: "We couldn't find that website. Check the address.",
    too_many_redirects: "That website redirects too many times.",
    timeout: "That website took too long to answer.",
    http_error: "That website answered with an error.",
    not_html: "That address isn't a web page.",
    fetch_failed: "We couldn't load that website.",
    category_adult: "We only roast websites we can show at a family dinner. This one, not so much.",
    category_gambling: "We don't roast gambling sites. The house always wins, and so does our policy.",
    category_hateful: "We don't roast that kind of site.",
    refused: "The AI declined to roast this one. Try a different page.",
    failed: "The roast didn't come together this time. Please try again.",
    internal: "Something went wrong on our side. Please try again.",
    network: "The connection dropped. Please try again.",
    bad_request: "Enter a website address to roast.",
  },
  examples: {
    title: "Example roasts",
    note: "These sites are made up. Yours will be real.",
    items: [
      {
        domain: "royal-shawarma-palace.example",
        score: 34,
        headline: "A palace with no front door.",
        line: "No phone number, no WhatsApp, no contact page. Hungry customers have to guess where you are, like a treasure hunt with garlic sauce.",
      },
      {
        domain: "elite-consulting-group.example",
        score: 58,
        headline: "Elite strategy, 2019 footer.",
        line: "The footer still says © 2019. Either business is so good nobody has had time to update it, or the website retired before you did.",
      },
      {
        domain: "pearl-interiors.example",
        score: 81,
        headline: "Beautiful, until you tap something.",
        line: "Gorgeous photos, but the largest one takes 6.1 seconds to appear on a phone. Visitors get to admire the loading spinner first.",
      },
    ],
  },
  how: {
    title: "How it works",
    steps: [
      { title: "Paste your homepage", body: "Pick a heat level and a language. We fetch the page once, like a normal visitor." },
      { title: "We measure it", body: "Google PageSpeed Insights checks mobile speed. We check titles, Arabic support, WhatsApp, alt text and more." },
      { title: "Get roasted, then fixed", body: "Every joke is tied to a real finding, and every finding comes with a serious fix you can act on." },
    ],
  },
  faq: {
    title: "Questions",
    items: [
      {
        q: "Is the roast accurate?",
        a: "The jokes are written by AI, but each one has to point at a real measurement, and you can open the evidence under every line. The score is calculated from the measurements, not by the AI.",
      },
      {
        q: "What exactly do you look at?",
        a: "Only the public homepage you paste, fetched once, the way a normal visitor would see it. We don't log in, crawl other pages or store the page's HTML.",
      },
      {
        q: "Will you roast my competitor's site?",
        a: "Any public website can be roasted. We roast the website only: never the people, the owner or anyone's background.",
      },
      {
        q: "Is it free?",
        a: "Yes. The top fixes are free to read. To see the full fix list, leave an email or WhatsApp number.",
      },
      {
        q: "What do you store?",
        a: "The address, the score, the roast and the findings, so your result link keeps working. Contact details only if you give them. See the privacy page for retention and deletion.",
      },
    ],
  },
  footer: {
    disclaimer: "Roasted for fun by AI. Fixes are real.",
    privacy: "Privacy",
    by: "A Vizo tool",
  },
  result: {
    scoreLabel: "Score",
    heat: { inferno: "Inferno", hot: "Hot", warm: "Warm", mild: "Mild" },
    speedUnknown: "Speed unknown: the speed test didn't finish, so this score uses the page checks only.",
    screenshotAlt: (d) => `Mobile screenshot of ${d}`,
    noScreenshot: "No screenshot: the speed test didn't finish.",
    roastTitle: "The roast",
    evidence: "Evidence",
    visualEvidence: "Based on the screenshot.",
    complimentTitle: "One genuine compliment",
    fixesTitle: "The fix list",
    fixesLead: "The serious part. Ordered by impact.",
    priority: { high: "High", medium: "Medium", low: "Low" },
    why: "Why",
    how: "How",
    lockedTitle: (n) => `${n} more ${n === 1 ? "fix" : "fixes"}`,
    lockedBody: "Leave an email or WhatsApp number to unlock the full fix list.",
    ctaTitle: "Want Vizo to fix this?",
    ctaBody: "Vizo designs and builds fast, bilingual websites for businesses in Qatar and the Gulf.",
    ctaWhatsApp: "Message Vizo on WhatsApp",
    ctaBrief: "Send a brief",
    shareTitle: "Share the roast",
    copyLink: "Copy link",
    copied: "Link copied",
    shareX: "Share on X",
    shareLinkedIn: "Share on LinkedIn",
    shareWhatsApp: "Share on WhatsApp",
    downloadCard: "Download share card",
    roastAnother: "Roast another site",
    reroast: "Re-roast after fixing",
    reroastNote: "Re-roast: we'll test the site again from scratch and link it to the earlier roast.",
    screenshotExpired: "Screenshots are deleted after 30 days.",
    roastedOn: (d) => `Roasted ${d}`,
    toneLabel: { mild: "Mild", spicy: "Spicy", brutal: "Brutal" },
    shareText: (d, s) => `My website ${d} just got roasted: ${s}/100. Get yours roasted:`,
  },
  lead: {
    email: "Email",
    whatsapp: "WhatsApp number",
    whatsappHint: "With country code, for example +974 5555 1234. Numbers with 8 digits and no code are treated as Qatari.",
    either: "Fill in at least one.",
    contactOptIn: "Vizo may contact me about fixing my website.",
    hallOptIn: "Feature this roast in the public Hall of Flame.",
    submit: "Unlock all fixes",
    submitting: "Unlocking…",
    privacy: "We use this to send you the fix list. We only contact you about Vizo's services if you tick the first box.",
    unlocked: "Unlocked. Here is the full list.",
    emailSent: "We also emailed you a copy.",
    errors: {
      need_contact: "Enter an email or a WhatsApp number.",
      bad_email: "That email address doesn't look right.",
      bad_whatsapp: "Enter the WhatsApp number with its country code, digits only.",
      not_found: "This roast no longer exists.",
      failed: "Something went wrong saving that. Please try again.",
      rate_limited: "Too many attempts. Please try again in an hour.",
      verification_failed: "We couldn't confirm you're a person. Reload the page and try again.",
    },
  },
  emails: {
    fixPlanSubject: (d) => `Your fix list for ${d}`,
    fixPlanIntro: (d, s) => `${d} scored ${s}/100. Here is the full fix list, ordered by impact.`,
    viewOnline: "See the full roast",
    ctaLine: "Want Vizo to fix this for you? Reply to this email or message us on WhatsApp.",
    whyYouGotThis: "You're getting this email because you asked for this fix list on Roast My Site.",
  },
  vizoWhatsAppText: (u, s) => `Hi Vizo, my website ${u} scored ${s}/100 on Roast My Site. I'd like to get it fixed.`,
  areas: { design: "Design", speed: "Speed", mobile: "Mobile", seo: "SEO", copy: "Copy", trust: "Trust", arabic: "Arabic" },
};

const ar: Messages = {
  dir: "rtl",
  meta: {
    title: "حمّص موقعي من Vizo: مراجعة ساخرة وصادقة لموقعك في 20 ثانية",
    description: "الصق رابط موقعك واحصل على تحميص ساخر وصادق، ودرجة من 100، وقائمة إصلاحات جادة. مجاناً، بالعربية أو الإنجليزية، من Vizo.",
  },
  brand: "حمّص موقعي",
  langSwitch: { label: "English", href: "/" },
  hero: {
    title: "هل موقعك يستاهل التحميص؟",
    lead: "الصق رابط صفحتك الرئيسية. نقيس السرعة وتجربة الجوال والسيو وعلامات الثقة، ثم نحمّصه. النكت للضحك، وقائمة الإصلاحات حقيقية.",
  },
  form: {
    urlLabel: "رابط الموقع",
    urlPlaceholder: "yourbusiness.qa",
    toneLegend: "درجة الحرارة",
    tones: {
      mild: { name: "خفيف", hint: "مزح ودّي" },
      spicy: { name: "حار", hint: "كوميديا على المسرح" },
      brutal: { name: "ناري", hint: "بلا رحمة للموقع" },
    },
    submit: "حمّصه",
    submitting: "جاري التحميص…",
    langNote: "سيُكتب التحميص بالعربية.",
  },
  terminal: {
    label: "تقدّم التحميص",
    command: (url, tone) => `roast ${url} --heat=${tone}`,
    steps: {
      "validate:start": "نتأكد أن الرابط موقع عام",
      "validate:done": "الرابط سليم",
      "fetch:start": "نفتح الصفحة الرئيسية كزائر عادي",
      "fetch:done": "تم تحميل الصفحة",
      "fetch:failed": "تعذّر تحميل الصفحة، نكمل ببيانات السرعة",
      "psi:start": "نقيس سرعة الجوال عبر Google PageSpeed Insights",
      "psi:done": "تم قياس السرعة",
      "psi:failed": "اختبار السرعة لم يكتمل، نحمّص بدونه",
      "checks:start": "نفحص العنوان والنسخة العربية وواتساب وسنة الفوتر…",
      "checks:done": "انتهى الفحص",
      "score:done": "تم حساب الدرجة",
      "roast:start": "نكتب التحميص",
      "roast:done": "التحميص جاهز",
      "save:done": "تم الحفظ",
    },
    flavor: ["نتفحّص الواجهة الرئيسية", "نعدّ عناوين H1", "نقرأ الفوتر بحثاً عن سنة قديمة", "نبحث عن زر واتساب", "ننتظر ظهور أكبر صورة"],
    stillCooking: "ما زال على النار. المواقع البطيئة تأخذ وقتاً أطول في القياس، وهذا بحد ذاته تحميص.",
    redirecting: "نفتح النتيجة",
    tryAgain: "حاول مرة أخرى",
  },
  errors: {
    rate_hour: "حمّصت 3 مواقع خلال الساعة الأخيرة. حاول مرة أخرى بعد {n} دقيقة تقريباً.",
    rate_day: "وصلت إلى حد اليوم وهو 10 تحميصات. عُد غداً.",
    daily_cap: "حمّصنا أكبر عدد ممكن من المواقع اليوم. حاول مرة أخرى غداً.",
    verification_failed: "لم نتمكن من التأكد أنك شخص حقيقي. أعد تحميل الصفحة وحاول مرة أخرى.",
    unavailable: "التحميص متوقف مؤقتاً. حاول مرة أخرى لاحقاً.",
    invalid_url: "هذا لا يبدو رابط موقع.",
    unsupported_protocol: "نحمّص فقط المواقع التي تبدأ بـ http أو https.",
    credentials_in_url: "احذف اسم المستخدم أو كلمة المرور من الرابط.",
    blocked_port: "نحمّص فقط المواقع على المنافذ المعتادة.",
    blocked_host: "هذا الرابط ليس موقعاً عاماً.",
    blocked_ip: "هذا الرابط يشير إلى شبكة خاصة، لذلك لن نفتحه.",
    social_profile: "نحمّص المواقع، لا حسابات التواصل الاجتماعي. الصق رابط موقعك أنت.",
    dns_failed: "لم نجد هذا الموقع. تأكد من الرابط.",
    too_many_redirects: "هذا الموقع يعيد التوجيه مرات كثيرة.",
    timeout: "استغرق الموقع وقتاً طويلاً للرد.",
    http_error: "ردّ الموقع برسالة خطأ.",
    not_html: "هذا الرابط ليس صفحة ويب.",
    fetch_failed: "تعذّر تحميل الموقع.",
    category_adult: "نحمّص فقط المواقع التي يمكن عرضها على سفرة العائلة. هذا ليس منها.",
    category_gambling: "لا نحمّص مواقع القمار.",
    category_hateful: "لا نحمّص هذا النوع من المواقع.",
    refused: "رفض الذكاء الاصطناعي تحميص هذه الصفحة. جرّب صفحة أخرى.",
    failed: "لم ينجح التحميص هذه المرة. حاول مرة أخرى.",
    internal: "حدث خطأ من جهتنا. حاول مرة أخرى.",
    network: "انقطع الاتصال. حاول مرة أخرى.",
    bad_request: "أدخل رابط موقع لتحميصه.",
  },
  examples: {
    title: "أمثلة على التحميص",
    note: "هذه مواقع خيالية. موقعك سيكون حقيقياً.",
    items: [
      {
        domain: "royal-shawarma-palace.example",
        score: 34,
        headline: "قصر بلا باب.",
        line: "لا رقم هاتف، لا واتساب، لا صفحة تواصل. الزبون الجائع عليه أن يخمّن مكانكم، كأنها رحلة بحث عن كنز بالثومية.",
      },
      {
        domain: "elite-consulting-group.example",
        score: 58,
        headline: "استراتيجية نخبوية، وفوتر من 2019.",
        line: "الفوتر ما زال يقول © 2019. إما أن الشغل كثير لدرجة أن لا أحد وجد وقتاً لتحديثه، أو أن الموقع تقاعد قبلكم.",
      },
      {
        domain: "pearl-interiors.example",
        score: 81,
        headline: "جميل، حتى تضغط على شيء.",
        line: "صور رائعة، لكن أكبرها يحتاج 6.1 ثانية ليظهر على الجوال. الزائر يتأمل أيقونة التحميل أولاً.",
      },
    ],
  },
  how: {
    title: "كيف يعمل",
    steps: [
      { title: "الصق رابط صفحتك", body: "اختر درجة الحرارة واللغة. نفتح الصفحة مرة واحدة كأي زائر عادي." },
      { title: "نقيسها", body: "يقيس Google PageSpeed Insights سرعة الجوال، ونفحص العنوان ودعم العربية وواتساب ووصف الصور وأكثر." },
      { title: "تحميص، ثم إصلاح", body: "كل نكتة مرتبطة بملاحظة حقيقية، وكل ملاحظة معها إصلاح جاد يمكنك تنفيذه." },
    ],
  },
  faq: {
    title: "أسئلة",
    items: [
      {
        q: "هل التحميص دقيق؟",
        a: "النكت يكتبها الذكاء الاصطناعي، لكن كل نكتة يجب أن تشير إلى قياس حقيقي، ويمكنك فتح الدليل تحت كل سطر. الدرجة تُحسب من القياسات، وليس من الذكاء الاصطناعي.",
      },
      {
        q: "ماذا تفحصون بالضبط؟",
        a: "الصفحة الرئيسية العامة التي تلصقها فقط، مرة واحدة، كما يراها أي زائر. لا نسجّل الدخول، ولا نتصفح صفحات أخرى، ولا نحفظ كود الصفحة.",
      },
      {
        q: "هل تحمّصون موقع منافسي؟",
        a: "يمكن تحميص أي موقع عام. نحمّص الموقع فقط، لا الأشخاص ولا المالك ولا خلفية أي أحد.",
      },
      { q: "هل هو مجاني؟", a: "نعم. أهم الإصلاحات متاحة مجاناً. لرؤية القائمة كاملة اترك بريدك أو رقم واتساب." },
      {
        q: "ماذا تحفظون؟",
        a: "الرابط والدرجة والتحميص والملاحظات، حتى يبقى رابط النتيجة يعمل. وبيانات التواصل فقط إن أعطيتنا إياها. راجع صفحة الخصوصية لمدة الحفظ وطلب الحذف.",
      },
    ],
  },
  footer: { disclaimer: "تحميص للضحك بالذكاء الاصطناعي. الإصلاحات حقيقية.", privacy: "الخصوصية", by: "أداة من Vizo" },
  result: {
    scoreLabel: "الدرجة",
    heat: { inferno: "جحيم", hot: "حار", warm: "دافئ", mild: "خفيف" },
    speedUnknown: "السرعة غير معروفة: اختبار السرعة لم يكتمل، لذا تعتمد الدرجة على فحص الصفحة فقط.",
    screenshotAlt: (d) => `لقطة شاشة الجوال لموقع ${d}`,
    noScreenshot: "لا توجد لقطة شاشة: اختبار السرعة لم يكتمل.",
    roastTitle: "التحميص",
    evidence: "الدليل",
    visualEvidence: "مبني على لقطة الشاشة.",
    complimentTitle: "مديح صادق واحد",
    fixesTitle: "قائمة الإصلاحات",
    fixesLead: "الجزء الجاد. مرتبة حسب الأثر.",
    priority: { high: "عالية", medium: "متوسطة", low: "منخفضة" },
    why: "لماذا",
    how: "كيف",
    lockedTitle: (n) => (n === 1 ? "إصلاح إضافي واحد" : n === 2 ? "إصلاحان إضافيان" : `${n} إصلاحات إضافية`),
    lockedBody: "اترك بريدك أو رقم واتساب لفتح قائمة الإصلاحات كاملة.",
    ctaTitle: "تريد Vizo تصلحه لك؟",
    ctaBody: "تصمم Vizo وتبني مواقع سريعة وثنائية اللغة للشركات في قطر والخليج.",
    ctaWhatsApp: "راسل Vizo على واتساب",
    ctaBrief: "أرسل تفاصيل مشروعك",
    shareTitle: "شارك التحميص",
    copyLink: "نسخ الرابط",
    copied: "تم نسخ الرابط",
    shareX: "شارك على X",
    shareLinkedIn: "شارك على LinkedIn",
    shareWhatsApp: "شارك على واتساب",
    downloadCard: "تنزيل بطاقة المشاركة",
    roastAnother: "حمّص موقعاً آخر",
    reroast: "أعد التحميص بعد الإصلاح",
    reroastNote: "إعادة تحميص: سنفحص الموقع من جديد ونربطه بالتحميص السابق.",
    screenshotExpired: "تُحذف لقطات الشاشة بعد 30 يوماً.",
    roastedOn: (d) => `حُمّص في ${d}`,
    toneLabel: { mild: "خفيف", spicy: "حار", brutal: "ناري" },
    shareText: (d, s) => `موقعي ${d} انحمص للتو: ${s}/100. حمّص موقعك:`,
  },
  lead: {
    email: "البريد الإلكتروني",
    whatsapp: "رقم واتساب",
    whatsappHint: "مع رمز الدولة، مثل ‎+974 5555 1234. الأرقام المكونة من 8 خانات بدون رمز تُعتبر قطرية.",
    either: "املأ حقلاً واحداً على الأقل.",
    contactOptIn: "أوافق على أن تتواصل معي Vizo بخصوص إصلاح موقعي.",
    hallOptIn: "اعرض هذا التحميص في قاعة اللهب العامة.",
    submit: "افتح كل الإصلاحات",
    submitting: "جارٍ الفتح…",
    privacy: "نستخدم هذه البيانات لإرسال قائمة الإصلاحات فقط. لن نتواصل معك بخصوص خدمات Vizo إلا إذا اخترت المربع الأول.",
    unlocked: "تم الفتح. هذه القائمة كاملة.",
    emailSent: "أرسلنا لك نسخة على بريدك أيضاً.",
    errors: {
      need_contact: "أدخل بريداً إلكترونياً أو رقم واتساب.",
      bad_email: "عنوان البريد غير صحيح.",
      bad_whatsapp: "أدخل رقم واتساب مع رمز الدولة، أرقاماً فقط.",
      not_found: "هذا التحميص لم يعد موجوداً.",
      failed: "حدث خطأ أثناء الحفظ. حاول مرة أخرى.",
      rate_limited: "محاولات كثيرة. حاول مرة أخرى بعد ساعة.",
      verification_failed: "لم نتمكن من التأكد أنك شخص حقيقي. أعد تحميل الصفحة وحاول مرة أخرى.",
    },
  },
  emails: {
    fixPlanSubject: (d) => `قائمة إصلاحات ${d}`,
    fixPlanIntro: (d, s) => `حصل ${d} على ${s}/100. هذه قائمة الإصلاحات كاملة، مرتبة حسب الأثر.`,
    viewOnline: "شاهد التحميص كاملاً",
    ctaLine: "تريد Vizo تصلحه لك؟ رد على هذه الرسالة أو راسلنا على واتساب.",
    whyYouGotThis: "وصلتك هذه الرسالة لأنك طلبت قائمة الإصلاحات على موقع حمّص موقعي.",
  },
  vizoWhatsAppText: (u, s) => `مرحباً Vizo، موقعي ${u} حصل على ${s}/100 في حمّص موقعي. أريد إصلاحه.`,
  areas: { design: "التصميم", speed: "السرعة", mobile: "الجوال", seo: "السيو", copy: "المحتوى", trust: "الثقة", arabic: "العربية" },
};

export const MESSAGES: Record<Lang, Messages> = { en, ar };
export const t = (lang: Lang) => MESSAGES[lang];
