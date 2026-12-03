import type { Metadata } from "next";

export type Locale = "en" | "hi";
export type LegalPage = "privacy" | "terms";

export const siteName = "Digital Bano";
export const brandIconPath = "/digital-bano-icon.png";
export const defaultSiteOrigin = "https://digitalbano.online";
export const siteLocales = ["en", "hi"] as const;

export const siteCopy = {
  en: {
    title: "Digital Bano | Website Development, Apps & AI Automation",
    description: "Digital Bano builds professional websites, eCommerce stores, Android apps, custom web applications, WhatsApp AI automation, and powerful business integrations.",
    tagline: "Turning ideas into digital reality.",
    navigation: ["Home", "Services", "Portfolio", "Integrations", "About", "Contact"],
    consult: "Book a Free Consultation",
    skip: "Skip to content",
    menuOpen: "Open navigation",
    menuClose: "Close navigation",
    primaryNav: "Main navigation",
    language: "Switch to Hindi",
    footer: {
      quick: "Quick Links", services: "Our Services", connect: "Connect With Us",
      serviceLinks: ["Website Development", "E-commerce Development", "Android Apps", "AI Automation", "API Integrations"],
      email: "Email", rights: "© 2026 Digital Bano. All Rights Reserved.", privacy: "Privacy Policy", terms: "Terms & Conditions",
    },
  },
  hi: {
    title: "Digital Bano | वेबसाइट डेवलपमेंट, ऐप्स और एआई ऑटोमेशन",
    description: "Digital Bano पेशेवर वेबसाइट, ई-कॉमर्स स्टोर, Android ऐप, कस्टम वेब ऐप, WhatsApp एआई ऑटोमेशन और बिज़नेस इंटीग्रेशन बनाता है।",
    tagline: "विचारों को डिजिटल रूप देते हैं।",
    navigation: ["होम", "सेवाएँ", "पोर्टफ़ोलियो", "इंटीग्रेशन", "हमारे बारे में", "संपर्क"],
    consult: "मुफ़्त परामर्श बुक करें",
    skip: "मुख्य सामग्री पर जाएँ",
    menuOpen: "नेविगेशन खोलें",
    menuClose: "नेविगेशन बंद करें",
    primaryNav: "मुख्य नेविगेशन",
    language: "Switch to English",
    footer: {
      quick: "ज़रूरी लिंक", services: "हमारी सेवाएँ", connect: "हमसे जुड़ें",
      serviceLinks: ["वेबसाइट डेवलपमेंट", "ई-कॉमर्स डेवलपमेंट", "Android ऐप्स", "एआई ऑटोमेशन", "API इंटीग्रेशन"],
      email: "ईमेल", rights: "© 2026 Digital Bano. सर्वाधिकार सुरक्षित।", privacy: "गोपनीयता नीति", terms: "नियम और शर्तें",
    },
  },
};

export const sectionIds = ["home", "services", "portfolio", "integrations", "about", "contact"] as const;
export const serviceIds = ["website-development", "ecommerce-development", "android-app-development", "ai-automation", "api-integrations"];

export function localePath(locale: Locale, page?: LegalPage) {
  const prefix = locale === "en" ? "" : "/hi";
  return `${prefix}${page ? `/${page}` : ""}` || "/";
}

export function siteOrigin() {
  const configured = process.env.DIGITAL_BANO_SITE_URL?.trim();
  if (!configured) return null;
  try {
    const { protocol, username, password, origin } = new URL(configured);
    return (protocol === "https:" || protocol === "http:") && !username && !password ? origin : null;
  } catch {
    return null;
  }
}

export function localizedMetadata(locale: Locale, page?: LegalPage): Metadata {
  const copy = siteCopy[locale];
  const origin = siteOrigin() ?? defaultSiteOrigin;
  const title = page ? `${copy.footer[page]} | ${siteName}` : copy.title;
  const description = page
    ? (locale === "en" ? `${copy.footer[page]} for the Digital Bano website.` : `Digital Bano वेबसाइट की ${copy.footer[page]}।`)
    : copy.description;
  const socialImageAlt = locale === "en"
    ? "Digital Bano — Your Ideas. Our Technology."
    : "Digital Bano — आपके विचार, हमारी तकनीक।";
  const path = localePath(locale, page);
  return {
    title,
    description,
    applicationName: siteName,
    authors: [{ name: siteName, url: origin }],
    creator: siteName,
    publisher: siteName,
    category: "technology",
    referrer: "origin-when-cross-origin",
    formatDetection: { telephone: false, email: false, address: false },
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "any" },
        { url: "/digital-bano-favicon.png", type: "image/png", sizes: "48x48" },
        { url: brandIconPath, type: "image/png", sizes: "512x512" },
      ],
      apple: { url: "/apple-touch-icon.png", type: "image/png", sizes: "180x180" },
    },
    metadataBase: new URL(origin),
    keywords: locale === "en"
      ? ["website development", "eCommerce development", "Android app development", "AI automation", "business integrations", "Digital Bano"]
      : ["वेबसाइट डेवलपमेंट", "ई-कॉमर्स डेवलपमेंट", "Android ऐप डेवलपमेंट", "AI ऑटोमेशन", "बिज़नेस इंटीग्रेशन", "Digital Bano"],
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
    alternates: {
      canonical: path,
      languages: { en: localePath("en", page), hi: localePath("hi", page), "x-default": localePath("en", page) },
    },
    openGraph: {
      title, description, siteName, type: "website", url: path,
      locale: locale === "en" ? "en_IN" : "hi_IN",
      alternateLocale: locale === "en" ? ["hi_IN"] : ["en_IN"],
      images: [{ url: "/social-preview.png", width: 1200, height: 630, alt: socialImageAlt }],
    },
    twitter: { card: "summary_large_image", title, description, images: [{ url: "/social-preview.png", alt: socialImageAlt }] },
  };
}
