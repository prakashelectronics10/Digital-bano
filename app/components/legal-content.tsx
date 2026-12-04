import Link from "next/link";
import { localePath, siteCopy, type LegalPage, type Locale } from "../lib/site";
import { Icon } from "./ui-icon";
import "./legal-content.css";

type LegalSection = { id: string; title: string; text: string };
type LegalCopy = { intro: string; sections: LegalSection[] };

const legalCopy: Record<Locale, Record<LegalPage, LegalCopy>> = {
  en: {
    privacy: {
      intro: "This policy explains what Digital Bano collects when you browse the site, request a consultation, or contact us about a project.",
      sections: [
        {
          id: "information-you-share",
          title: "Information you share",
          text: "When you request a consultation, we collect your name, email address, phone or WhatsApp number, selected date and time, service or project of interest, and project description. You can also share your business name and budget. Please leave passwords, payment information, and account credentials out of your message.",
        },
        {
          id: "appointments-and-inquiries",
          title: "Appointments and inquiries",
          text: "We store your request and the selected time so we can review the booking, respond to your inquiry, and discuss a proposal or next steps. We use your email address to send appointment updates, including confirmation or cancellation when applicable.",
        },
        {
          id: "website-analytics",
          title: "Website analytics",
          text: "We use a random visit identifier stored in your browser tab to count visits, measure engagement from scrolling and time spent on the site, and see how often a visit leads to an appointment request. Our analytics records do not include the name, email address, or other contact details you submit. The site respects Global Privacy Control signals for these analytics.",
        },
        {
          id: "service-providers",
          title: "Service providers and external links",
          text: "The configured email or inquiry delivery service receives the details needed to send appointment updates or deliver your inquiry to us. Our host may process technical information, such as IP addresses and request logs, to operate the site. If you follow a link to WhatsApp or another external service, that service handles your activity under its own privacy policy.",
        },
        {
          id: "contact-about-data",
          title: "Questions about your information",
          text: "Contact us if you want to ask what information we hold about your inquiry or request a correction or deletion. If your question is about an appointment, include its booking reference if you have it.",
        },
      ],
    },
    terms: {
      intro: "These terms apply to your use of the Digital Bano website, including browsing project examples and requesting a consultation.",
      sections: [
        {
          id: "consultation-requests",
          title: "Consultation requests",
          text: "Choose an available time and submit accurate contact and project details. Your request remains pending until our team accepts it. We send a confirmation to your submitted email address when we accept the appointment. If an appointment is cancelled, we use that address to send an update. Contact us if you need to change your appointment or have a question about it.",
        },
        {
          id: "project-agreements",
          title: "Project agreements",
          text: "A consultation is a chance to discuss your requirements. We agree on the scope of work, deliverables, price, and timeline separately before starting a project. Any project we take on is governed by its own agreement.",
        },
        {
          id: "portfolio-concepts",
          title: "Portfolio concepts",
          text: "Projects marked as concepts are illustrative examples of design and development approaches. They show ideas and features you can discuss with us when planning your own project.",
        },
        {
          id: "external-services",
          title: "Third-party services and integrations",
          text: "Payment, messaging, automation, and other integrations depend on the provider’s API availability, account requirements, and permissions. The provider’s pricing and terms may apply to your use of its service.",
        },
        {
          id: "using-the-site",
          title: "Using this website",
          text: "Use the inquiry form for genuine project or consultation requests. Share only material you have permission to provide. Do not submit spam or harmful content, attempt to disrupt the site, or access another person’s appointment information.",
        },
      ],
    },
  },
  hi: {
    privacy: {
      intro: "इस नीति में बताया गया है कि वेबसाइट देखने, परामर्श का अनुरोध करने या किसी प्रोजेक्ट के बारे में संपर्क करने पर Digital Bano कौन-सी जानकारी लेता है।",
      sections: [
        {
          id: "information-you-share",
          title: "आपकी साझा की गई जानकारी",
          text: "परामर्श का अनुरोध करते समय हम आपका नाम, ईमेल पता, फ़ोन या WhatsApp नंबर, चुनी हुई तारीख़ और समय, सेवा या प्रोजेक्ट और उसका विवरण लेते हैं। आप चाहें तो अपने बिज़नेस का नाम और बजट भी बता सकते हैं। कृपया संदेश में पासवर्ड, भुगतान की जानकारी या खाते के क्रेडेंशियल न भेजें।",
        },
        {
          id: "appointments-and-inquiries",
          title: "अपॉइंटमेंट और पूछताछ",
          text: "हम आपका अनुरोध और चुना हुआ समय सहेजते हैं, ताकि बुकिंग की समीक्षा कर सकें, आपकी पूछताछ का जवाब दे सकें और प्रस्ताव या अगले कदमों पर बात कर सकें। हम अपॉइंटमेंट की पुष्टि या रद्द होने जैसी जानकारी देने के लिए आपके ईमेल पते का इस्तेमाल करते हैं।",
        },
        {
          id: "website-analytics",
          title: "वेबसाइट एनालिटिक्स",
          text: "हम आपके ब्राउज़र टैब में विज़िट के लिए एक रैंडम पहचान संख्या रखते हैं। इसकी मदद से हम विज़िट गिनते हैं, स्क्रॉल और साइट पर बिताए समय से दिलचस्पी का अंदाज़ा लगाते हैं और देखते हैं कि कितनी विज़िट से अपॉइंटमेंट का अनुरोध आया। आपके नाम, ईमेल पते और दूसरी संपर्क जानकारी को इन रिकॉर्ड में शामिल नहीं किया जाता। इस एनालिटिक्स के लिए साइट Global Privacy Control के संकेत का सम्मान करती है।",
        },
        {
          id: "service-providers",
          title: "सेवा प्रदाता और बाहरी लिंक",
          text: "अपॉइंटमेंट की जानकारी भेजने या आपकी पूछताछ हम तक पहुँचाने के लिए इस्तेमाल की जाने वाली ईमेल या डिलीवरी सेवा को ज़रूरी जानकारी मिलती है। साइट चलाने के लिए होस्टिंग प्रदाता IP पते और रिक्वेस्ट लॉग जैसी तकनीकी जानकारी प्रोसेस कर सकता है। WhatsApp या किसी दूसरी बाहरी सेवा का लिंक खोलने पर उसकी अपनी गोपनीयता नीति लागू होती है।",
        },
        {
          id: "contact-about-data",
          title: "आपकी जानकारी से जुड़े सवाल",
          text: "अपनी पूछताछ से जुड़ी जानकारी के बारे में जानने, उसमें सुधार करवाने या उसे हटाने का अनुरोध करने के लिए हमसे संपर्क करें। सवाल किसी अपॉइंटमेंट के बारे में है तो बुकिंग संदर्भ उपलब्ध होने पर उसे शामिल करें।",
        },
      ],
    },
    terms: {
      intro: "ये शर्तें Digital Bano की वेबसाइट के इस्तेमाल पर लागू होती हैं, जिसमें प्रोजेक्ट के उदाहरण देखना और परामर्श का अनुरोध करना शामिल है।",
      sections: [
        {
          id: "consultation-requests",
          title: "परामर्श के अनुरोध",
          text: "उपलब्ध समय चुनें और संपर्क व प्रोजेक्ट की सही जानकारी दें। हमारी टीम के स्वीकार करने तक आपका अनुरोध लंबित रहता है। अपॉइंटमेंट स्वीकार होने पर हम आपके दिए हुए ईमेल पते पर पुष्टि भेजते हैं। अपॉइंटमेंट रद्द होने पर उसकी सूचना भी उसी पते पर भेजी जाती है। अपॉइंटमेंट बदलने या उससे जुड़े सवाल के लिए हमसे संपर्क करें।",
        },
        {
          id: "project-agreements",
          title: "प्रोजेक्ट के समझौते",
          text: "परामर्श में हम आपकी ज़रूरतों पर बात करते हैं। प्रोजेक्ट शुरू करने से पहले उसके काम का दायरा, देने वाली चीज़ें, कीमत और समयसीमा अलग से तय की जाती हैं। हर प्रोजेक्ट पर उसका अपना समझौता लागू होता है।",
        },
        {
          id: "portfolio-concepts",
          title: "पोर्टफ़ोलियो कॉन्सेप्ट",
          text: "कॉन्सेप्ट के तौर पर दिखाए गए प्रोजेक्ट डिज़ाइन और डेवलपमेंट के उदाहरण हैं। इनसे आपको अपने प्रोजेक्ट की योजना बनाते समय उन विचारों और सुविधाओं को समझने में मदद मिल सकती है, जिन पर आप हमसे बात कर सकते हैं।",
        },
        {
          id: "external-services",
          title: "थर्ड पार्टी सेवाएँ और इंटीग्रेशन",
          text: "भुगतान, मैसेजिंग, ऑटोमेशन और दूसरे इंटीग्रेशन प्रदाता की API उपलब्धता, खाते की ज़रूरतों और अनुमतियों पर निर्भर करते हैं। उस सेवा का इस्तेमाल करने पर प्रदाता की कीमतें और शर्तें लागू हो सकती हैं।",
        },
        {
          id: "using-the-site",
          title: "इस वेबसाइट का इस्तेमाल",
          text: "पूछताछ फ़ॉर्म का इस्तेमाल प्रोजेक्ट या परामर्श के अनुरोध के लिए करें और वही सामग्री साझा करें जिसकी आपको अनुमति है। स्पैम या हानिकारक सामग्री न भेजें, साइट के संचालन में बाधा न डालें और किसी दूसरे व्यक्ति की अपॉइंटमेंट जानकारी तक पहुँचने की कोशिश न करें।",
        },
      ],
    },
  },
};

export function LegalContent({ locale, page }: { locale: Locale; page: LegalPage }) {
  const home = localePath(locale);
  const { intro, sections } = legalCopy[locale][page];
  const related = page === "privacy" ? "terms" : "privacy";
  const hi = locale === "hi";
  const footer = siteCopy[locale].footer;

  return (
    <main className="legal-main" id="main-content" tabIndex={-1} lang={locale}>
      <article className="container legal-content">
        <Link href={home}><Icon name="arrow-left" />{hi ? "होम पर वापस जाएँ" : "Back to Home"}</Link>
        <h1 className="section-title">{footer[page]}</h1>
        <p className="section-copy">{intro}</p>
        <nav className="legal-index" aria-labelledby="legal-index-title">
          <h2 id="legal-index-title">{hi ? "इस पेज पर" : "On this page"}</h2>
          <ul>
            {sections.map(({ id, title }) => (
              <li key={id}><a href={`#${id}`}>{title}</a></li>
            ))}
          </ul>
        </nav>
        {sections.map(({ id, title, text }) => (
          <section id={id} aria-labelledby={`${id}-title`} key={id}>
            <h2 id={`${id}-title`}>{title}</h2>
            <p>{text}</p>
          </section>
        ))}
        <div className="legal-actions">
          <Link className="button button-secondary" href={localePath(locale, "contact")}>
            {hi ? "Digital Bano से संपर्क करें" : "Contact Digital Bano"}<Icon name="arrow-up-right" />
          </Link>
          <Link className="legal-related" href={localePath(locale, related)}>{footer[related]}</Link>
        </div>
      </article>
    </main>
  );
}
