export const publicPages = {
  "learn-more": {
    icon: "book-open",
    en: { title: "Learn More About Digital Bano", label: "Learn More", description: "Find the right starting point for your website, app or automation project, from comparing services to preparing for a consultation." },
    hi: { title: "Digital Bano के बारे में और जानें", label: "और जानें", description: "अपनी वेबसाइट, ऐप या ऑटोमेशन के लिए सही शुरुआत चुनें। सेवाओं की तुलना करें और परामर्श की तैयारी करें।" },
  },
  services: {
    icon: "layers",
    en: { title: "Web, App & Automation Services", label: "Services", description: "Compare Digital Bano’s services for business websites, online stores, Android apps, custom web applications, AI automation and API integrations." },
    hi: { title: "वेबसाइट, ऐप और ऑटोमेशन सेवाएँ", label: "सेवाएँ", description: "बिज़नेस वेबसाइट, ऑनलाइन स्टोर, Android ऐप, कस्टम वेब ऐप, एआई ऑटोमेशन और API इंटीग्रेशन की सेवाएँ देखें।" },
  },
  portfolio: {
    icon: "layout-grid",
    en: { title: "Selected Work & Design Portfolio", label: "Portfolio", description: "Browse Digital Bano’s selected work and design concepts for business websites, online stores, dashboards, Android apps and automated workflows." },
    hi: { title: "चुनिंदा काम और डिज़ाइन पोर्टफ़ोलियो", label: "पोर्टफ़ोलियो", description: "Digital Bano की बिज़नेस वेबसाइट, ऑनलाइन स्टोर, डैशबोर्ड, Android ऐप और ऑटोमेटेड वर्कफ़्लो की डिज़ाइन अवधारणाएँ देखें।" },
  },
  integrations: {
    icon: "workflow",
    en: { title: "Business Integrations & Automation", label: "Integrations", description: "Explore how payments, WhatsApp, AI tools and CRM integrations can connect to the website or app your team uses." },
    hi: { title: "बिज़नेस इंटीग्रेशन और ऑटोमेशन", label: "इंटीग्रेशन", description: "जानें कि भुगतान, WhatsApp, एआई टूल और CRM को आपकी टीम की वेबसाइट या ऐप से कैसे जोड़ा जा सकता है।" },
  },
  about: {
    icon: "users",
    en: { title: "About Digital Bano", label: "About", description: "Meet Digital Bano and learn how we approach design, development and automation for businesses with a new project or an existing product." },
    hi: { title: "Digital Bano का परिचय", label: "हमारे बारे में", description: "Digital Bano को जानें और देखें कि हम नए प्रोजेक्ट और मौजूदा डिजिटल उत्पाद के डिज़ाइन, डेवलपमेंट और ऑटोमेशन पर कैसे काम करते हैं।" },
  },
  process: {
    icon: "compass",
    en: { title: "Our Project Process", label: "Process", description: "See how a Digital Bano project moves from an initial consultation through planning, design, development and launch." },
    hi: { title: "हमारी प्रोजेक्ट प्रक्रिया", label: "काम की प्रक्रिया", description: "देखें कि Digital Bano में प्रोजेक्ट पहली बातचीत से योजना, डिज़ाइन, डेवलपमेंट और लॉन्च तक कैसे आगे बढ़ता है।" },
  },
  faq: {
    icon: "circle-help",
    en: { title: "Frequently Asked Questions", label: "FAQ", description: "Read answers about website and app development, project pricing, maintenance, payments and WhatsApp automation at Digital Bano." },
    hi: { title: "अक्सर पूछे जाने वाले सवाल", label: "सवाल-जवाब", description: "Digital Bano की वेबसाइट और ऐप सेवाओं, प्रोजेक्ट की कीमत, रखरखाव, भुगतान और WhatsApp ऑटोमेशन पर जवाब पढ़ें।" },
  },
  contact: {
    icon: "calendar",
    en: { title: "Contact Digital Bano", label: "Contact", description: "Tell Digital Bano about your website, app or automation project and request a consultation using the available appointment slots." },
    hi: { title: "Digital Bano से संपर्क करें", label: "संपर्क", description: "अपनी वेबसाइट, ऐप या ऑटोमेशन का विवरण भेजें और उपलब्ध समय चुनकर परामर्श का अनुरोध करें।" },
  },
} as const;

export type PublicPage = keyof typeof publicPages;
export const publicPageIds = Object.keys(publicPages) as PublicPage[];

export function isPublicPage(value: string): value is PublicPage {
  return Object.hasOwn(publicPages, value);
}

export const serviceSlugs = [
  "website-development", "ecommerce-development", "android-app-development",
  "custom-web-applications", "ai-automation", "api-integrations",
] as const;
export type ServiceSlug = typeof serviceSlugs[number];

export function isServiceSlug(value: string): value is ServiceSlug {
  return serviceSlugs.some((slug) => slug === value);
}
