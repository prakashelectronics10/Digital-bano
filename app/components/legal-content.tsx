import Link from "next/link";
import { localePath, siteCopy, type LegalPage, type Locale } from "../lib/site";
import { Icon } from "./ui-icon";

type LegalCopy = {
  intro: string;
  sections: [title: string, text: string][];
};

const legalCopy: Record<Locale, Record<LegalPage, LegalCopy>> = {
  en: {
    privacy: {
      intro: "This policy explains how Digital Bano handles information when you visit the website or contact us about a project.",
      sections: [
        ["Information you share", "The consultation form asks for your name, email address, phone or WhatsApp number, service of interest, and project description. You can also share your business name and budget. We store your contact details and selected time to review and manage your appointment request."],
        ["How we use inquiry details", "We use the information you share to respond, understand your requirements, and discuss a consultation, proposal, or next steps. Please keep passwords, payment details, and account credentials out of your inquiry."],
        ["Website analytics", "We use a random identifier stored in your browser tab to count visits, estimate interest from scrolling and time spent viewing the page, and measure how often a visit leads to an appointment request. Our analytics records do not include the contact information you submit. We respect Global Privacy Control."],
        ["Service providers", "The website’s configured email service or webhook receives the details needed to deliver your inquiry to us. The hosting provider may process ordinary technical information such as IP addresses and request logs to operate the site. When you open WhatsApp or another external service, that service handles your activity under its own privacy policy."],
        ["Questions about your information", "You can contact us to ask what information we hold about your inquiry or to request a correction or deletion."],
      ],
    },
    terms: {
      intro: "These terms apply to your use of the Digital Bano website. Any project we take on is governed by the agreement for that project.",
      sections: [
        ["Services and consultations", "The website describes the services we can discuss with you. Our team reviews your appointment request and sends a confirmation email after accepting it. We agree on project work, pricing, and timelines separately."],
        ["Portfolio concepts", "Projects marked as concepts demonstrate design and development approaches. They represent illustrative examples of the experiences we can build."],
        ["Third-party integrations", "An integration depends on the provider’s API availability, account requirements, permissions, and client credentials. Provider fees and terms may apply."],
        ["Using this website", "Use the inquiry form to contact us about a project and share material you have permission to provide. Avoid sending spam, uploading harmful content, or interfering with the operation of the site."],
      ],
    },
  },
  hi: {
    privacy: {
      intro: "इस नीति में बताया गया है कि जब आप वेबसाइट देखते हैं या किसी प्रोजेक्ट के बारे में संपर्क करते हैं, तो Digital Bano आपकी जानकारी का इस्तेमाल कैसे करता है।",
      sections: [
        ["आपकी साझा की गई जानकारी", "परामर्श फ़ॉर्म में आपका नाम, ईमेल पता, फ़ोन या WhatsApp नंबर, चुनी हुई सेवा और प्रोजेक्ट का विवरण माँगा जाता है। आप चाहें तो अपने बिज़नेस का नाम और बजट भी दे सकते हैं। आपके अनुरोध की समीक्षा और प्रबंधन के लिए हम आपकी संपर्क जानकारी और चुना हुआ समय सहेजते हैं।"],
        ["हम पूछताछ की जानकारी का इस्तेमाल कैसे करते हैं", "हम आपकी जानकारी का इस्तेमाल जवाब देने, ज़रूरतें समझने और परामर्श, प्रस्ताव या अगले कदमों पर बात करने के लिए करते हैं। कृपया पूछताछ में पासवर्ड, भुगतान की जानकारी या खाते के क्रेडेंशियल शामिल करने से बचें।"],
        ["वेबसाइट एनालिटिक्स", "हम आपके ब्राउज़र टैब में एक रैंडम पहचान संख्या रखते हैं। इससे विज़िट गिनते हैं, पेज स्क्रॉल और देखने के समय से दिलचस्पी का अनुमान लगाते हैं, और देखते हैं कि कितनी विज़िट से अपॉइंटमेंट का अनुरोध आता है। संपर्क फ़ॉर्म में दी गई जानकारी एनालिटिक्स रिकॉर्ड में शामिल नहीं होती। हम Global Privacy Control का सम्मान करते हैं।"],
        ["सेवा प्रदाता", "आपकी पूछताछ हम तक पहुँचाने के लिए वेबसाइट की कॉन्फ़िगर की गई ईमेल सेवा या वेबहुक को ज़रूरी जानकारी मिलती है। होस्टिंग प्रदाता साइट चलाने के लिए IP पते और रिक्वेस्ट लॉग जैसी सामान्य तकनीकी जानकारी प्रोसेस कर सकता है। WhatsApp या कोई दूसरी बाहरी सेवा खोलने पर आपकी गतिविधि पर उसकी अपनी गोपनीयता नीति लागू होती है।"],
        ["आपकी जानकारी से जुड़े सवाल", "अपनी पूछताछ से जुड़ी जानकारी के बारे में जानने, उसमें सुधार करवाने या उसे हटाने का अनुरोध करने के लिए हमसे संपर्क करें।"],
      ],
    },
    terms: {
      intro: "ये शर्तें Digital Bano की वेबसाइट के इस्तेमाल पर लागू होती हैं। हम जो भी प्रोजेक्ट लेते हैं, उस पर उसके लिए किया गया समझौता लागू होता है।",
      sections: [
        ["सेवाएँ और परामर्श", "वेबसाइट उन सेवाओं की जानकारी देती है जिन पर हम आपसे बात कर सकते हैं। हमारी टीम आपके परामर्श अनुरोध की समीक्षा करती है और स्वीकार करने के बाद पुष्टि का ईमेल भेजती है। प्रोजेक्ट का काम, कीमत और समयसीमा हम अलग से तय करते हैं।"],
        ["पोर्टफोलियो कॉन्सेप्ट", "जिन प्रोजेक्ट को कॉन्सेप्ट कहा गया है, वे डिज़ाइन और डेवलपमेंट के तरीके दिखाते हैं। वे उन डिजिटल अनुभवों के उदाहरण हैं जिन्हें हम बना सकते हैं।"],
        ["थर्ड-पार्टी इंटीग्रेशन", "इंटीग्रेशन API की उपलब्धता, प्रोवाइडर की खाता संबंधी ज़रूरतों, अनुमतियों और क्लाइंट के क्रेडेंशियल पर निर्भर है। प्रोवाइडर की फ़ीस और शर्तें लागू हो सकती हैं।"],
        ["वेबसाइट का इस्तेमाल", "प्रोजेक्ट के बारे में संपर्क करने के लिए पूछताछ फ़ॉर्म का इस्तेमाल करें और वही सामग्री साझा करें जिसे देने की अनुमति आपके पास है। स्पैम भेजने, हानिकारक सामग्री अपलोड करने या साइट के संचालन में बाधा डालने से बचें।"],
      ],
    },
  },
};

export function LegalContent({ locale, page }: { locale: Locale; page: LegalPage }) {
  const home = localePath(locale);
  const { intro, sections } = legalCopy[locale][page];
  const hi = locale === "hi";

  return (
    <main className="legal-main" id="main-content" tabIndex={-1} lang={locale}>
      <article className="container legal-content">
        <Link href={home}><Icon name="arrow-left" />{hi ? "होम पर वापस जाएँ" : "Back to Home"}</Link>
        <h1 className="section-title">{siteCopy[locale].footer[page]}</h1>
        <p>{intro}</p>
        {sections.map(([title, text]) => (
          <section key={title}>
            <h2>{title}</h2>
            <p>{text}</p>
          </section>
        ))}
        <div className="mt-8">
          <Link className="button button-secondary" href={`${home}#contact`}>
            {hi ? "Digital Bano से संपर्क करें" : "Contact Digital Bano"}<Icon name="arrow-up-right" />
          </Link>
        </div>
      </article>
    </main>
  );
}
