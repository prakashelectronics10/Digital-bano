import type { Metadata } from "next";
import { publicPages, type PublicPage, type ServiceSlug } from "./public-pages";
export { serviceSlugs, type ServiceSlug } from "./public-pages";

export type Locale = "en" | "hi";
export const legalPages = ["privacy", "terms"] as const;
export type LegalPage = typeof legalPages[number];
export type SitePage = LegalPage | PublicPage | `services/${ServiceSlug}`;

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
      email: "ईमेल", rights: "© 2026 Digital Bano. सर्वाधिकार सुरक्षित।", privacy: "गोपनीयता नीति", terms: "नियम और शर्तें",
    },
  },
};

export const sectionIds = ["home", "services", "portfolio", "integrations", "about", "contact"] as const;

export function localePath(locale: Locale, page?: SitePage) {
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

const legalDescriptions = {
  en: {
    privacy: "How Digital Bano handles consultation requests, contact details and website analytics, and how to reach us about your information.",
    terms: "Terms for using the Digital Bano website, requesting a consultation, and exploring our portfolio and third-party integrations.",
  },
  hi: {
    privacy: "जानें कि Digital Bano परामर्श अनुरोध, संपर्क जानकारी और वेबसाइट एनालिटिक्स का उपयोग कैसे करता है और आप हमसे कैसे संपर्क कर सकते हैं।",
    terms: "Digital Bano की वेबसाइट, परामर्श अनुरोध, पोर्टफ़ोलियो और बाहरी इंटीग्रेशन के उपयोग की शर्तें पढ़ें।",
  },
};

type PageSummary = { title: string; description: string };

export function localeAlternates(page?: SitePage) {
  return { en: localePath("en", page), hi: localePath("hi", page), "x-default": localePath("en", page) };
}

export function localizedMetadata(locale: Locale, page?: SitePage, detail?: PageSummary): Metadata {
  const copy = siteCopy[locale];
  const origin = siteOrigin() ?? defaultSiteOrigin;
  let summary = detail;
  if (page === "privacy" || page === "terms") {
    summary = { title: copy.footer[page], description: legalDescriptions[locale][page] };
  } else if (page && Object.hasOwn(publicPages, page)) {
    summary = publicPages[page as PublicPage][locale];
  }
  const title = summary && !summary.title.includes(siteName)
    ? `${summary.title} | ${siteName}`
    : summary?.title ?? copy.title;
  const description = summary?.description ?? copy.description;
  const socialImageAlt = locale === "en"
    ? "Digital Bano — Your Ideas. Our Technology."
    : "Digital Bano — आपके विचार, हमारी तकनीक।";
  const path = localePath(locale, page);
  const googleVerification = process.env.GOOGLE_SEARCH_CONSOLE_VERIFICATION?.trim();
  return {
    title,
    description,
    ...(!page && locale === "en" && googleVerification ? { verification: { google: googleVerification } } : {}),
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
      languages: localeAlternates(page),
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
