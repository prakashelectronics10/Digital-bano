import Image from "next/image";
import Link from "next/link";
import { isServiceSlug } from "../lib/public-pages";
import { localePath } from "../lib/site";
import { Suspense } from "react";
import type { ContentImage, ContentValue } from "../lib/website-content-model";
import type { publishedWebsiteContent } from "../lib/website-content-public";
import { Icon } from "./ui-icon";
import { RevealItem } from "./reveal";
import {
  integrations,
  process,
  websiteTypes,
  whyChoose,
  type ContentLocale,
} from "./content-data";
import "./content-sections.css";

type SectionProps = { locale: ContentLocale; contactHref?: string };
type ContentProps = SectionProps & { items: (ContentValue & { id: string })[] };
type PublishedContentProps = SectionProps & {
  content: ReturnType<typeof publishedWebsiteContent>;
  guideLinks?: boolean;
};

type HeadingProps = {
  id: string;
  label: string;
  title: string;
  description?: string;
  chip?: "integrations" | "whatsapp";
};

function SectionHeading({ id, label, title, description, chip }: HeadingProps) {
  return (
    <RevealItem as="div" className="section-heading db-content-heading">
      {chip ? (
        <p className="eyebrow db-heading-chip" data-chip={chip}>
          <Icon name={chip === "whatsapp" ? "whatsapp" : "workflow"} />
          {label}
        </p>
      ) : <p className="eyebrow"><span />{label}</p>}
      <h2 className="section-title" id={id}>{title}</h2>
      {description && <p className="section-copy">{description}</p>}
    </RevealItem>
  );
}

function FeatureList({ features }: { features: string[] }) {
  if (!features.length) return null;
  return (
    <ul className="db-feature-list">
      {features.map((feature, index) => (
        <li key={`${index}-${feature}`}><Icon name="check" />{feature}</li>
      ))}
    </ul>
  );
}

function contentIconUrl(url: string, pixels: number) {
  return url.replace("/image/upload/", `/image/upload/c_limit,w_${pixels},h_${pixels},q_auto,f_auto/`);
}

function ContentIcon({ icon, image }: { icon: string; image?: ContentImage }) {
  return <span className="db-content-icon">
    {image
      ? <Image src={contentIconUrl(image.url, 128)} width={28} height={28} alt="" unoptimized />
      : <Icon name={icon} />}
  </span>;
}

function CardLoadingPlaceholder({ kind }: { kind: "service" | "integration" }) {
  const count = kind === "service" ? 6 : 5;
  return <div className={`db-${kind}-grid`} aria-hidden="true">
    {Array.from({ length: count }, (_, index) => (
      <div className={`db-${kind}-card db-card-placeholder`} key={index}><span /><span /><span /></div>
    ))}
  </div>;
}

export function Services({ locale, content, guideLinks }: PublishedContentProps) {
  const hi = locale === "hi";

  return (
    <section id="services" className="db-section db-services" aria-labelledby="services-heading">
      <div className="container">
        <SectionHeading
          id="services-heading"
          label={hi ? "हमारी सेवाएँ" : "Our services"}
          title={hi ? "अपने डिजिटल भविष्य के लिए ज़रूरी हर सेवा।" : "Everything You Need to Build Your Digital Future."}
          description={hi ? "पहली वेबसाइट से लेकर पूरे डिजिटल बिज़नेस सिस्टम तक, हम आपके लक्ष्यों के मुताबिक टेक्नोलॉजी समाधान बनाते हैं।" : "From your first website to a complete digital business ecosystem, we provide technology solutions tailored to your goals."}
        />
        <Suspense fallback={<CardLoadingPlaceholder kind="service" />}>
          <ServiceCards locale={locale} content={content} guideLinks={guideLinks} />
        </Suspense>
      </div>
    </section>
  );
}

async function ServiceCards({ locale, content, guideLinks }: PublishedContentProps) {
  const { services } = await content;
  const hi = locale === "hi";
  return <div className="db-service-grid">
    {services.map((item) => {
      if (item.kind !== "services") return null;
      const { id, icon, tone, image } = item;
      const { title, description, features } = item[locale] ?? item.en;

      return (
        <RevealItem as="article" className="db-service-card" data-tone={tone} id={id} key={id}>
          <ContentIcon icon={icon} image={image} />
          <h3>{title}</h3>
          <p>{description}</p>
          <FeatureList features={features.slice(0, 3)} />
          {features.length > 3 && <details className="db-service-details">
            <summary>
              <span className="db-service-open">{hi ? "और जानें" : "Learn more"}</span>
              <span className="db-service-close">{hi ? "कम दिखाएँ" : "Show less"}</span>
              <Icon name="arrow-right" />
            </summary>
            <FeatureList features={features.slice(3)} />
          </details>}
          {guideLinks && isServiceSlug(id) && (
            <Link className="db-service-guide" href={localePath(locale, `services/${id}`)}>
              {hi ? `${title} के बारे में पढ़ें` : `Read about ${title}`}<Icon name="arrow-right" />
            </Link>
          )}
        </RevealItem>
      );
    })}
  </div>;
}

export function WebsiteTypes({ locale }: SectionProps) {
  const hi = locale === "hi";

  return (
    <section id="website-types" className="db-section db-website-types" aria-labelledby="website-types-heading">
      <div className="container db-website-layout">
        <SectionHeading
          id="website-types-heading"
          label={hi ? "हम क्या बनाते हैं" : "What we build"}
          title={hi ? "आपका बिज़नेस जो भी हो, हम आपकी वेबसाइट बनाते हैं।" : "Whatever Your Business, We Build Your Website."}
          description={hi ? "ऐसी वेबसाइट पाएँ जो आपके काम करने के तरीके और आपके ग्राहकों की ज़रूरतों के मुताबिक हो।" : "Get a site shaped around the way you work and what your customers need."}
        />
        <RevealItem as="ul" className="db-website-grid">
          {websiteTypes.map(({ icon, name }) => (
            <li key={name.en}>
              <span className="db-content-icon"><Icon name={icon} /></span>
              {name[locale]}
            </li>
          ))}
        </RevealItem>
      </div>
    </section>
  );
}

const networkPositions = [
  { position: "top-left", category: 0 },
  { position: "bottom-left", category: 1 },
  { position: "top-right", category: 2 },
  { position: "bottom-right", category: 3 },
] as const;

function IntegrationNetwork({ locale }: SectionProps) {
  const hi = locale === "hi";

  return (
    <RevealItem as="div" className="db-network" aria-hidden="true">
      <span className="db-network-wires"><i /><i /><i /><i /></span>
      {networkPositions.map(({ position, category }) => {
        const integration = integrations[category];

        return (
          <div className={`db-network-node ${position}`} key={position} data-tone={integration.tone}>
            <span className="db-content-icon"><Icon name={integration.icon} /></span>
            <span>{category === 2 ? "AI" : integration.copy[locale].title}</span>
          </div>
        );
      })}
      <div className="db-network-hub">
        <span className="db-network-hub-icon"><Icon name="globe" /></span>
        <p>{hi ? "आपकी वेबसाइट या ऐप" : "Your website or app"}</p>
      </div>
    </RevealItem>
  );
}

export function Integrations({ locale, content }: PublishedContentProps) {
  const hi = locale === "hi";

  return (
    <section id="integrations" className="db-section db-integrations" aria-labelledby="integrations-heading">
      <div className="container">
        <SectionHeading
          id="integrations-heading"
          chip="integrations"
          label={hi ? "इंटीग्रेशन और ऑटोमेशन" : "Integrations & automation"}
          title={hi ? "अपने टूल जोड़ें। अपने काम ऑटोमेट करें।" : "Connect Everything. Automate Anything."}
          description={hi ? "थर्ड-पार्टी इंटीग्रेशन के साथ अपनी वेबसाइट को स्मार्ट बनाएँ और बिज़नेस के काम आसान करें।" : "Make your website smarter and your business operations easier with powerful third-party integrations."}
        />
        <IntegrationNetwork locale={locale} />
        <Suspense fallback={<CardLoadingPlaceholder kind="integration" />}>
          <IntegrationCards locale={locale} content={content} />
        </Suspense>
        <p className="db-integration-note">
          <Icon name="info" />
          {hi ? "इंटीग्रेशन, API की उपलब्धता, प्रोवाइडर की ज़रूरतों और आपके खाते के क्रेडेंशियल पर निर्भर करते हैं।" : "Integrations depend on API availability, provider requirements, and access to your account credentials."}
        </p>
      </div>
    </section>
  );
}

async function IntegrationCards({ locale, content }: PublishedContentProps) {
  const { integrations: items } = await content;
  return <div className="db-integration-grid">
    {items.map((item) => {
      if (item.kind !== "integrations") return null;
      const { id, icon, tone, chips, image } = item;
      const { title, description, features } = item[locale] ?? item.en;

      return (
        <RevealItem as="article" className="db-integration-card" key={id} data-tone={tone}>
          <div className="db-integration-title">
            <ContentIcon icon={icon} image={image} />
            <h3>{title}</h3>
          </div>
          {description && <p className="db-integration-description">{description}</p>}
          {chips.length > 0 && <ul className="db-provider-list">
            {chips.map(({ name, logoUrl, image }, index) => (
              <li key={`${index}-${name}`}>
                {image
                  ? <Image src={contentIconUrl(image.url, 64)} width={16} height={16} alt="" unoptimized />
                  : logoUrl && <Image src={logoUrl} width={16} height={16} alt="" unoptimized />}
                {name}
              </li>
            ))}
          </ul>}
          <FeatureList features={features} />
        </RevealItem>
      );
    })}
  </div>;
}

const whatsapp = {
  en: {
    messages: [
      "Hi, I want to know about your services.",
      "Hello! Welcome to Digital Bano. How can we help you today?",
      "I need an e-commerce website.",
      "Absolutely! We can help you build a professional online store with product management, secure payment integration, and order tracking.",
    ],
    features: ["24/7 automated replies", "AI-powered customer support", "Lead collection", "Appointment booking assistance", "Order updates", "Customer follow-ups", "Human support handover"],
  },
  hi: {
    messages: [
      "नमस्ते, मुझे आपकी सेवाओं के बारे में जानना है।",
      "नमस्ते! Digital Bano में आपका स्वागत है। आज हम आपकी क्या मदद कर सकते हैं?",
      "मुझे एक ई-कॉमर्स वेबसाइट चाहिए।",
      "ज़रूर! हम प्रोडक्ट मैनेजमेंट, सुरक्षित पेमेंट इंटीग्रेशन और ऑर्डर ट्रैकिंग के साथ प्रोफ़ेशनल ऑनलाइन स्टोर बनाने में आपकी मदद कर सकते हैं।",
    ],
    features: ["24/7 ऑटोमेटेड जवाब", "AI ग्राहक सहायता", "लीड की जानकारी जुटाना", "अपॉइंटमेंट बुकिंग में मदद", "ऑर्डर अपडेट", "ग्राहक फ़ॉलो-अप", "बातचीत सहायता टीम को सौंपना"],
  },
};

export function WhatsAppShowcase({ locale, contactHref = "#contact" }: SectionProps) {
  const hi = locale === "hi";
  const { messages, features } = whatsapp[locale];

  return (
    <section id="whatsapp" className="db-section db-whatsapp" aria-labelledby="whatsapp-heading">
      <div className="container">
        <div className="db-whatsapp-layout">
          <div className="db-whatsapp-copy">
            <SectionHeading
              id="whatsapp-heading"
              chip="whatsapp"
              label={hi ? "WhatsApp AI ऑटोमेशन" : "WhatsApp AI automation"}
              title={hi ? "WhatsApp को अपना स्मार्ट बिज़नेस असिस्टेंट बनाएँ।" : "Turn WhatsApp Into Your Smart Business Assistant."}
              description={hi ? "स्मार्ट WhatsApp ऑटोमेशन से ग्राहकों को जवाब दें, लीड जुटाएँ और बिज़नेस कम्युनिकेशन ऑटोमेट करें।" : "Respond to customers, capture leads, answer questions, and automate business communication with intelligent WhatsApp automation."}
            />
            <RevealItem as="div">
              <FeatureList features={features} />
              <a className="button button-primary" href={contactHref}>
                {hi ? "मेरा बिज़नेस ऑटोमेट करें" : "Automate My Business"} <Icon name="arrow-up-right" />
              </a>
            </RevealItem>
          </div>
          <RevealItem as="figure" className="db-whatsapp-preview">
            <div className="db-whatsapp-chat">
              <div className="db-chat-header">
                <span className="db-chat-avatar"><Icon name="whatsapp" /></span>
                <div>
                  <strong>Digital Bano</strong>
                  <span><i />{hi ? "AI असिस्टेंट" : "AI assistant"}</span>
                </div>
              </div>
              <ol className="db-chat-messages">
                {messages.map((message, index) => (
                  <li key={message} className={index % 2 === 0 ? "db-chat-customer" : "db-chat-assistant"}>
                    <strong className="db-sr-only">{index % 2 === 0 ? (hi ? "ग्राहक" : "Customer") : (hi ? "AI असिस्टेंट" : "AI assistant")}</strong>
                    {message}
                  </li>
                ))}
              </ol>
            </div>
            <figcaption>{hi ? "उदाहरण बातचीत" : "Example conversation"}</figcaption>
          </RevealItem>
        </div>
      </div>
    </section>
  );
}

export function WhyChoose({ locale }: SectionProps) {
  const hi = locale === "hi";

  return (
    <section id="why-us" className="db-section db-why" aria-labelledby="why-heading">
      <div className="container">
        <SectionHeading
          id="why-heading"
          label={hi ? "Digital Bano क्यों" : "Why us"}
          title={hi ? "बिज़नेस Digital Bano को क्यों चुनते हैं।" : "Why Businesses Choose Digital Bano."}
          description={hi ? "हम आपके बिज़नेस लक्ष्यों के हिसाब से डिजिटल समाधान बनाते हैं।" : "We create digital solutions designed around your business goals."}
        />
        <div className="db-why-grid">
          {whyChoose.map(({ icon, copy }) => (
            <RevealItem as="article" key={copy.en[0]}>
              <span className="db-content-icon"><Icon name={icon} /></span>
              <div>
                <h3>{copy[locale][0]}</h3>
                <p>{copy[locale][1]}</p>
              </div>
            </RevealItem>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Process({ locale }: SectionProps) {
  const hi = locale === "hi";

  return (
    <section id="process" className="db-section db-process" aria-labelledby="process-heading">
      <div className="container">
        <SectionHeading
          id="process-heading"
          label={hi ? "हमारी प्रक्रिया" : "Our process"}
          title={hi ? "ख़याल से लॉन्च तक। सरल और पारदर्शी।" : "From Idea to Launch. Simple and Transparent."}
        />
        <RevealItem as="ol" className="db-timeline">
          {process.map(({ icon, copy }) => (
            <li key={copy.en[0]}>
              <span className="db-content-icon"><Icon name={icon} /></span>
              <h3>{copy[locale][0]}</h3>
              <p>{copy[locale][1]}</p>
            </li>
          ))}
        </RevealItem>
      </div>
    </section>
  );
}

export function About({ locale, contactHref = "#contact" }: SectionProps) {
  const hi = locale === "hi";

  return (
    <section id="about" className="db-section db-about" aria-labelledby="about-heading">
      <div className="container db-about-layout">
        <RevealItem as="div" className="db-about-art" aria-hidden="true">
          <div className="db-about-orbit" />
          <div className="db-about-orbit db-about-orbit-inner" />
          <span className="db-about-main"><Icon name="layers" /></span>
          <span className="db-about-satellite"><Icon name="code" /></span>
          <span className="db-about-satellite"><Icon name="sparkles" /></span>
          <span className="db-about-satellite"><Icon name="workflow" /></span>
        </RevealItem>
        <div className="db-about-copy">
          <SectionHeading
            id="about-heading"
            label={hi ? "Digital Bano के बारे में" : "About Digital Bano"}
            title={hi ? "हर अच्छे ख़याल की अपनी डिजिटल पहचान होनी चाहिए।" : "We Believe Every Great Idea Deserves a Digital Identity."}
          />
          <RevealItem as="div">
            <p className="section-copy">{hi ? "Digital Bano एक टेक्नोलॉजी-केंद्रित डेवलपमेंट ब्रांड है जो बिज़नेस को अपनी ऑनलाइन पहचान बनाने और बढ़ाने में मदद करता है।" : "Digital Bano is a technology-focused digital development brand helping businesses establish and expand their online presence."}</p>
            <p className="section-copy">{hi ? "हम आधुनिक डिज़ाइन, डेवलपमेंट और स्मार्ट ऑटोमेशन को साथ लाकर आपके ख़यालों को डिजिटल अनुभवों में बदलते हैं। चाहे आपको प्रोफ़ेशनल वेबसाइट चाहिए, ऑनलाइन स्टोर, Android ऐप या पूरा बिज़नेस ऑटोमेशन, हम आपकी मदद करेंगे।" : "We combine modern design, development, and intelligent automation to turn ideas into useful digital experiences. Whether you need a professional site, online store, Android app, or a complete business automation solution, we can help."}</p>
            <a href={contactHref} className="button button-primary">
              {hi ? "साथ काम करें" : "Let's Work Together"} <Icon name="arrow-up-right" />
            </a>
          </RevealItem>
        </div>
      </div>
    </section>
  );
}

export function Faq({ locale, items, contactHref = "#contact" }: ContentProps) {
  if (!items.length) return null;
  const hi = locale === "hi";

  return (
    <section id="faq" className="db-section db-faq" aria-labelledby="faq-heading">
      <div className="container db-faq-layout">
        <div>
          <SectionHeading
            id="faq-heading"
            label={hi ? "अक्सर पूछे जाने वाले सवाल" : "FAQ"}
            title={hi ? "आपके प्रोजेक्ट से जुड़े सवालों के जवाब।" : "Questions Before You Get Started?"}
            description={hi ? "जो सवाल यहाँ नहीं मिला, उसके लिए हमारी टीम से बात करें।" : "Ask our team about anything we haven’t covered here."}
          />
          <RevealItem as="a" className="button button-secondary" href={contactHref}>
            {hi ? "हमसे बात करें" : "Talk to Us"} <Icon name="arrow-up-right" />
          </RevealItem>
        </div>
        <RevealItem as="div" className="db-faq-list">
          {items.map((item) => {
            if (item.kind !== "faqs") return null;
            const { question, answer } = item[locale] ?? item.en;
            return <details key={item.id} name="digital-bano-faq">
              <summary><span>{question}</span><span className="db-faq-toggle" aria-hidden="true" /></summary>
              <p>{answer}</p>
            </details>;
          })}
        </RevealItem>
      </div>
    </section>
  );
}
