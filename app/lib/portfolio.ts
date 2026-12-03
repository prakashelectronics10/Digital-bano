import type { PortfolioConceptProject } from "./managed-portfolio";
import type { Locale } from "./site";

type Translated = Record<Locale, string>;

export const portfolioCategories = {
  business: { en: "Business Websites", hi: "बिज़नेस वेबसाइट" },
  ecommerce: { en: "E-commerce", hi: "ई-कॉमर्स" },
  web: { en: "Web Applications", hi: "वेब ऐप्लिकेशन" },
  mobile: { en: "Mobile Apps", hi: "मोबाइल ऐप" },
  automation: { en: "Automation", hi: "ऑटोमेशन" },
} satisfies Record<string, Translated>;

export type PortfolioCategory = keyof typeof portfolioCategories;

export type Project = {
  id: string;
  name: string;
  category: PortfolioCategory;
  preview: "store" | "dashboard" | "corporate" | "restaurant" | "property" | "booking" | "mobile" | "automation";
  title: Translated;
  summary: Translated;
  details: Translated;
  features: Translated[];
};

export const projects: Project[] = [
  {
    id: "form-field",
    name: "Form & Field",
    category: "ecommerce",
    preview: "store",
    title: { en: "E-commerce Store", hi: "ई-कॉमर्स स्टोर" },
    summary: {
      en: "An online homewares store with an editorial storefront and a straightforward checkout.",
      hi: "घरेलू सजावट के लिए एक ऑनलाइन स्टोर, जिसमें सुंदर उत्पाद प्रस्तुति और आसान चेकआउट है।",
    },
    details: {
      en: "A homewares shop organized around curated collections. Shoppers can browse by category, compare product variants, and see delivery information before checkout. A merchant workspace would support catalog and order management.",
      hi: "चुनिंदा कलेक्शन के आधार पर बनाया गया घरेलू सजावट का स्टोर। ग्राहक श्रेणी के अनुसार ब्राउज़ कर सकते हैं, उत्पाद विकल्पों की तुलना कर सकते हैं और चेकआउट से पहले डिलीवरी की जानकारी देख सकते हैं। विक्रेता के लिए कैटलॉग और ऑर्डर प्रबंधन का अलग कार्यक्षेत्र सोचा गया है।",
    },
    features: [
      { en: "Product collections and variants", hi: "उत्पाद कलेक्शन और विकल्प" },
      { en: "Mobile-first cart and checkout", hi: "मोबाइल के लिए आसान कार्ट और चेकआउट" },
      { en: "Order and stock management", hi: "ऑर्डर और स्टॉक प्रबंधन" },
    ],
  },
  {
    id: "controlroom",
    name: "Controlroom",
    category: "web",
    preview: "dashboard",
    title: { en: "Business Management Dashboard", hi: "बिज़नेस प्रबंधन डैशबोर्ड" },
    summary: {
      en: "A dashboard that gives teams one place to track orders, tasks, and daily operations.",
      hi: "ऑर्डर, काम और रोज़मर्रा के संचालन को एक ही जगह देखने के लिए टीम डैशबोर्ड।",
    },
    details: {
      en: "This workspace brings order data, task assignments, and recent activity into one view. Teams would be able to filter work by priority, assign responsibilities, and review recent changes before acting.",
      hi: "इस कार्यक्षेत्र में ऑर्डर डेटा, सौंपे गए काम और हाल की गतिविधि एक साथ दिखाई देती है। टीमें प्राथमिकता के आधार पर काम फ़िल्टर कर सकती हैं, ज़िम्मेदारियाँ सौंप सकती हैं और कार्रवाई से पहले बदलाव देख सकती हैं।",
    },
    features: [
      { en: "Role-based workspace access", hi: "भूमिका के अनुसार कार्यक्षेत्र की अनुमति" },
      { en: "Task assignment and status tracking", hi: "काम सौंपना और उसकी स्थिति देखना" },
      { en: "Configurable reports and filters", hi: "ज़रूरत के अनुसार रिपोर्ट और फ़िल्टर" },
    ],
  },
  {
    id: "northline",
    name: "Northline",
    category: "business",
    preview: "corporate",
    title: { en: "Corporate Business Website", hi: "कॉर्पोरेट बिज़नेस वेबसाइट" },
    summary: {
      en: "A corporate site that puts service areas, expertise, and inquiries within easy reach.",
      hi: "सेवाओं, विशेषज्ञता और संपर्क के विकल्पों को आसानी से उपलब्ध कराने वाली कॉर्पोरेट वेबसाइट।",
    },
    details: {
      en: "Designed for a professional services firm, this site gives each practice area a clear page and a direct inquiry path. A modular content structure supports publishing new articles and case studies over time.",
      hi: "पेशेवर सेवाएँ देने वाली फ़र्म के लिए इस डिज़ाइन में हर सेवा का अपना पेज और सीधे संपर्क करने का रास्ता है। सामग्री की संरचना से नए लेख और केस स्टडी समय के साथ जोड़े जा सकते हैं।",
    },
    features: [
      { en: "Dedicated service and team pages", hi: "सेवाओं और टीम के लिए अलग पेज" },
      { en: "Structured resources and case studies", hi: "व्यवस्थित संसाधन और केस स्टडी" },
      { en: "Inquiry paths by service", hi: "हर सेवा के लिए पूछताछ का विकल्प" },
    ],
  },
  {
    id: "saffron-table",
    name: "Saffron Table",
    category: "business",
    preview: "restaurant",
    title: { en: "Restaurant Website", hi: "रेस्तराँ वेबसाइट" },
    summary: {
      en: "A restaurant site that gets guests from browsing the menu to requesting a table.",
      hi: "रेस्तराँ की वेबसाइट जहाँ मेहमान मेनू देखकर टेबल बुक करने का अनुरोध भेज सकते हैं।",
    },
    details: {
      en: "The design gives seasonal menus, service hours, and location information room to breathe. On mobile, guests can move directly from a dish or dining experience to a reservation request.",
      hi: "डिज़ाइन में मौसमी मेनू, खुलने के समय और पते की जानकारी आसानी से दिखाई देती है। मोबाइल पर मेहमान किसी व्यंजन या डाइनिंग अनुभव से सीधे आरक्षण अनुरोध तक जा सकते हैं।",
    },
    features: [
      { en: "Responsive seasonal menu", hi: "हर स्क्रीन पर पढ़ने योग्य मौसमी मेनू" },
      { en: "Table reservation requests", hi: "टेबल आरक्षण अनुरोध" },
      { en: "Location and opening hours", hi: "पता और खुलने का समय" },
    ],
  },
  {
    id: "habitat",
    name: "Habitat",
    category: "web",
    preview: "property",
    title: { en: "Real Estate Platform", hi: "रियल एस्टेट प्लेटफ़ॉर्म" },
    summary: {
      en: "A property discovery platform with filters, listing details, and viewing inquiries.",
      hi: "फ़िल्टर, लिस्टिंग विवरण और प्रॉपर्टी देखने की पूछताछ वाला प्रॉपर्टी प्लेटफ़ॉर्म।",
    },
    details: {
      en: "Property seekers could narrow listings by neighborhood, budget, and property type. A listing page would keep floor plans, amenities, and viewing requests together so buyers can evaluate their options before reaching out.",
      hi: "प्रॉपर्टी खोजने वाले लोग इलाक़े, बजट और प्रकार के अनुसार लिस्टिंग फ़िल्टर कर सकते हैं। हर लिस्टिंग पर फ़्लोर प्लान, सुविधाएँ और विज़िट अनुरोध एक साथ रखने की योजना है।",
    },
    features: [
      { en: "Location and property type filters", hi: "जगह और प्रॉपर्टी प्रकार के फ़िल्टर" },
      { en: "Property details and floor plans", hi: "प्रॉपर्टी विवरण और फ़्लोर प्लान" },
      { en: "Viewing appointment requests", hi: "प्रॉपर्टी विज़िट के अनुरोध" },
    ],
  },
  {
    id: "slotwise",
    name: "Slotwise",
    category: "web",
    preview: "booking",
    title: { en: "Appointment Booking System", hi: "अपॉइंटमेंट बुकिंग सिस्टम" },
    summary: {
      en: "A self-service booking experience for customers and a practical schedule for staff.",
      hi: "ग्राहकों के लिए खुद बुकिंग करने की सुविधा और स्टाफ़ के लिए व्यवस्थित शेड्यूल।",
    },
    details: {
      en: "This concept guides customers from choosing a service to selecting an available slot. A separate staff view would support schedule management, changes, and confirmations.",
      hi: "यह अवधारणा ग्राहकों को सेवा चुनने से लेकर उपलब्ध समय तय करने तक ले जाती है। स्टाफ़ के अलग दृश्य से समय-सारणी, बदलाव और पुष्टि प्रबंधित की जा सकती है।",
    },
    features: [
      { en: "Service and availability selection", hi: "सेवा और उपलब्ध समय का चयन" },
      { en: "Booking confirmations and reminders", hi: "बुकिंग की पुष्टि और रिमाइंडर" },
      { en: "Staff calendar and rescheduling", hi: "स्टाफ़ कैलेंडर और समय बदलने की सुविधा" },
    ],
  },
  {
    id: "stride",
    name: "Stride",
    category: "mobile",
    preview: "mobile",
    title: { en: "Field Service Android App", hi: "फ़ील्ड सर्विस Android ऐप" },
    summary: {
      en: "An Android app concept that helps field teams find, update, and complete service jobs.",
      hi: "फ़ील्ड टीमों को सर्विस के काम ढूँढने, अपडेट करने और पूरा करने में मदद करने वाला Android ऐप।",
    },
    details: {
      en: "The app brings a technician’s assigned visits into a simple daily queue. A job screen would show site details and a checklist, letting the technician record progress and prepare the next handoff from their phone.",
      hi: "ऐप में तकनीशियन को दिन की सभी तय विज़िट एक सूची में मिलती हैं। हर काम में साइट का विवरण और चेकलिस्ट दिखाई देती है, जिससे तकनीशियन फ़ोन से प्रगति दर्ज कर सकता है।",
    },
    features: [
      { en: "Daily visit queue", hi: "दिन की विज़िट सूची" },
      { en: "Job details and checklists", hi: "काम का विवरण और चेकलिस्ट" },
      { en: "Progress updates and handoff notes", hi: "प्रगति अपडेट और हैंडऑफ़ नोट" },
    ],
  },
  {
    id: "relay",
    name: "Relay",
    category: "automation",
    preview: "automation",
    title: { en: "Lead Intake Automation", hi: "लीड प्राप्ति ऑटोमेशन" },
    summary: {
      en: "A workflow concept for collecting, organizing, and following up on incoming leads.",
      hi: "आने वाली लीड इकट्ठा करने, व्यवस्थित करने और उनका फ़ॉलो-अप करने के लिए वर्कफ़्लो।",
    },
    details: {
      en: "An inquiry would start a workflow that records the lead, sends an acknowledgment, and alerts the right team. A review step gives staff control over unusual requests and exceptions.",
      hi: "पूछताछ आने पर वर्कफ़्लो लीड रिकॉर्ड करता है, प्राप्ति की पुष्टि भेजता है और संबंधित टीम को सूचना देता है। अलग समीक्षा चरण से स्टाफ़ असामान्य अनुरोधों को संभाल सकता है।",
    },
    features: [
      { en: "Lead capture and classification", hi: "लीड कैप्चर और वर्गीकरण" },
      { en: "Acknowledgment and internal alerts", hi: "प्राप्ति की पुष्टि और आंतरिक सूचनाएँ" },
      { en: "Human review for exceptions", hi: "असामान्य मामलों में टीम की समीक्षा" },
    ],
  },
];

export function websitePortfolioConcepts(): PortfolioConceptProject[] {
  return projects.map(({ id, name, category, preview, title, summary, details, features }) => {
    function copy(locale: Locale) {
      return { name, title: title[locale], summary: summary[locale], details: details[locale], features: features.map((feature) => feature[locale]) };
    }
    return {
      id, categoryId: category, en: copy("en"), hi: copy("hi"),
      image: { url: `/portfolio-concepts/${preview}.jpg`, width: 796, height: 448 },
    };
  });
}
