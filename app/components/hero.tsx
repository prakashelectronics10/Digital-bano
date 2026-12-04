import Link from "next/link";
import { BrandMark } from "./brand";
import { RevealItem } from "./reveal";
import { Icon } from "./ui-icon";
import { localePath, type Locale } from "../lib/site";
import "./hero.css";

const heroCopy = {
  en: {
    heading: ["Turning Your", "Business Ideas", "Into Digital Reality."],
    description: "From stunning websites and powerful eCommerce platforms to Android apps and intelligent AI automation — we build digital solutions that help your business grow.",
    primary: "Let's Build Your Project",
    secondary: "Explore Our Services",
    trust: "Your Technology Partner for Digital Growth",
    visual: "Illustration of a website, eCommerce dashboard and mobile assistant working together",
    site: "Web experience", preview: "Build what’s next.", interface: "What we do", orders: "Store overview", chat: "AI Assistant", chatOne: "Can I track my order?", chatTwo: "Of course. I can help with that!", workflow: "Workflow connected",
    offerings: ["Web Development", "E-commerce", "Android Apps", "AI & Automation"],
  },
  hi: {
    heading: ["आपके बिज़नेस", "आइडिया को दें", "डिजिटल रूप।"],
    description: "आकर्षक वेबसाइट और ई-कॉमर्स प्लेटफ़ॉर्म से लेकर Android ऐप और एआई ऑटोमेशन तक, हम आपके बिज़नेस को बढ़ाने के लिए डिजिटल समाधान बनाते हैं।",
    primary: "अपना प्रोजेक्ट शुरू करें",
    secondary: "हमारी सेवाएँ देखें",
    trust: "डिजिटल विकास के लिए आपका टेक्नोलॉजी पार्टनर",
    visual: "एक साथ काम करते वेबसाइट, ई-कॉमर्स डैशबोर्ड और मोबाइल असिस्टेंट का चित्रण",
    site: "वेब अनुभव", preview: "नया बनाइए।", interface: "हमारी सेवाएँ", orders: "स्टोर का सारांश", chat: "एआई असिस्टेंट", chatOne: "मेरा ऑर्डर कहाँ है?", chatTwo: "ज़रूर, मैं आपकी मदद कर सकता हूँ!", workflow: "वर्कफ़्लो कनेक्ट है",
    offerings: ["वेब डेवलपमेंट", "ई-कॉमर्स", "Android ऐप्स", "एआई और ऑटोमेशन"],
  },
};

const offerings = [
  { icon: "monitor", href: "website-development" },
  { icon: "shopping-bag", href: "ecommerce-development" },
  { icon: "smartphone", href: "android-app-development" },
  { icon: "sparkles", href: "ai-automation" },
];

function ProductIllustration({ copy }: { copy: (typeof heroCopy)[Locale] }) {
  return (
    <div className="hero-visual" role="img" aria-label={copy.visual}>
      <div className="hero-grid" />
      <svg className="hero-wiring" viewBox="0 0 600 448" fill="none" aria-hidden="true" preserveAspectRatio="none">
        <path d="M0 126H37a15 15 0 0 1 15 15v199m109-295V24a11 11 0 0 1 11-11h175a11 11 0 0 1 11 11v32M488 89h39a20 20 0 0 1 20 20v108h53M432 319v64a20 20 0 0 0 20 20h84a16 16 0 0 1 16 16v29M128 397v22a16 16 0 0 0 16 16h124" />
        <circle cx="52" cy="149" r="4" /><circle cx="305" cy="13" r="4" /><circle cx="547" cy="140" r="4" /><circle cx="504" cy="403" r="4" /><circle cx="229" cy="435" r="4" />
      </svg>
      <div className="visual-browser">
        <div className="browser-chrome"><i /><i /><i /><span><Icon name="lock" />{copy.site}</span><Icon name="more-horizontal" /></div>
        <div className="browser-canvas">
          <div className="browser-nav"><span /><i /><i /><i /></div>
          <div className="browser-content"><strong>{copy.preview}</strong><span /><span /><small>{copy.interface}<Icon name="arrow-up-right" /></small></div>
          <div className="browser-orbits"><i /><i /><i /><i /><i /></div>
          <div className="browser-bottom"><i /><i /><i /></div>
        </div>
      </div>
      <div className="visual-dashboard">
        <div className="visual-dashboard-head"><span><Icon name="shopping-bag" /></span><strong>{copy.orders}</strong><Icon name="more-horizontal" /></div>
        <div className="visual-bars"><i /><i /><i /><i /><i /><i /><i /></div>
      </div>
      <div className="visual-phone">
        <div className="visual-phone-notch" />
        <div className="visual-phone-title"><span><Icon name="sparkles" /></span><strong>{copy.chat}</strong><i /></div>
        <div className="visual-phone-chat"><span>{copy.chatOne}</span><span>{copy.chatTwo}</span></div>
        <div className="visual-phone-input"><i /><Icon name="send" /></div>
        <div className="visual-phone-home" />
      </div>
      <div className="visual-connection"><span><Icon name="workflow" /></span><strong>{copy.workflow}</strong><i /></div>
      <span className="visual-spark"><Icon name="sparkles" /></span>
      <span className="visual-code"><Icon name="code-2" /></span>
    </div>
  );
}

export function Hero({ locale }: { locale: Locale }) {
  const copy = heroCopy[locale];
  return (
    <section className="hero-section" id="home" aria-labelledby="hero-heading">
      <div className="container hero-inner">
        <div className="hero-text">
          <h1 id="hero-heading">{copy.heading[0]}<br />{" "}{copy.heading[1]}<br />{" "}<em>{copy.heading[2]}</em></h1>
          <p className="hero-description">{copy.description}</p>
          <div className="hero-actions">
            <a className="button button-primary" href="#contact">{copy.primary}<Icon name="arrow-up-right" /></a>
            <Link className="button button-secondary" href={localePath(locale, "services")}>{copy.secondary}<Icon name="arrow-right" /></Link>
          </div>
          <p className="hero-trust"><Icon name="shield-check" />{copy.trust}</p>
        </div>
        <ProductIllustration copy={copy} />
      </div>
      <div className="container hero-capabilities">
        {offerings.map(({ icon, href }, index) => (
          <a key={href} href={`#${href}`}><Icon name={icon} />{copy.offerings[index]}<Icon name="arrow-up-right" className="capability-arrow" /></a>
        ))}
      </div>
    </section>
  );
}

export function ProjectCta({ locale }: { locale: Locale }) {
  const en = locale === "en";
  return (
    <RevealItem as="aside" className="project-cta container" aria-labelledby="project-cta-heading">
      <div className="project-cta-inner">
        <BrandMark />
        <h2 id="project-cta-heading">{en ? "Your Ideas. Our Technology. Unlimited Possibilities." : "आपके विचार। हमारी टेक्नोलॉजी। अनगिनत संभावनाएँ।"}</h2>
        <a className="button button-primary" href="#consultation">
          {en ? "Book a Free Consultation" : "मुफ़्त परामर्श बुक करें"}<Icon name="arrow-up-right" />
        </a>
      </div>
    </RevealItem>
  );
}
