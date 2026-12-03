export type ContentLocale = "en" | "hi";

type Localized<T> = Record<ContentLocale, T>;

type ServiceCopy = {
  title: string;
  description: string;
  features: string[];
};

export const services: { id: string; icon: string; tone: string; copy: Localized<ServiceCopy> }[] = [
  {
    id: "website-development",
    icon: "globe",
    tone: "blue",
    copy: {
      en: {
        title: "Website Development",
        description: "Fast, responsive, SEO-friendly websites that make your business easy to find and give visitors a reason to stay.",
        features: ["Business and corporate websites", "Portfolios and landing pages", "Booking and custom websites", "Educational websites", "Restaurant websites"],
      },
      hi: {
        title: "वेबसाइट डेवलपमेंट",
        description: "तेज़, रिस्पॉन्सिव और SEO-फ्रेंडली वेबसाइटें जो आपके बिज़नेस को खोजने में आसान बनाती हैं और विज़िटर को जुड़ने की वजह देती हैं।",
        features: ["बिज़नेस और कॉर्पोरेट वेबसाइटें", "पोर्टफोलियो और लैंडिंग पेज", "बुकिंग और कस्टम वेबसाइटें", "शिक्षा से जुड़ी वेबसाइटें", "रेस्तराँ की वेबसाइटें"],
      },
    },
  },
  {
    id: "ecommerce-development",
    icon: "shopping-bag",
    tone: "violet",
    copy: {
      en: {
        title: "E-commerce Development",
        description: "Online stores built around how you sell, with intuitive shopping and the tools to manage daily operations.",
        features: ["Custom stores and shopping carts", "Product and inventory management", "Secure payments and shipping", "Order management", "Customer accounts"],
      },
      hi: {
        title: "ई-कॉमर्स डेवलपमेंट",
        description: "आपके बेचने के तरीके के मुताबिक ऑनलाइन स्टोर, जिनमें खरीदारी आसान हो और रोज़मर्रा के काम सँभालने के टूल मिलें।",
        features: ["कस्टम स्टोर और शॉपिंग कार्ट", "प्रोडक्ट और इन्वेंट्री मैनेजमेंट", "सुरक्षित भुगतान और शिपिंग", "ऑर्डर मैनेजमेंट", "ग्राहक खाते"],
      },
    },
  },
  {
    id: "android-app-development",
    icon: "smartphone",
    tone: "mint",
    copy: {
      en: {
        title: "Android App Development",
        description: "Purpose-built Android apps that help customers shop, book, and connect with your business from anywhere.",
        features: ["Business and service apps", "E-commerce and customer apps", "Booking applications", "Custom Android solutions"],
      },
      hi: {
        title: "Android ऐप डेवलपमेंट",
        description: "आपकी ज़रूरत के मुताबिक Android ऐप, जिनसे ग्राहक कहीं से भी खरीदारी, बुकिंग और आपके बिज़नेस से संपर्क कर सकें।",
        features: ["बिज़नेस और सेवा ऐप", "ई-कॉमर्स और ग्राहक ऐप", "बुकिंग ऐप", "कस्टम Android समाधान"],
      },
    },
  },
  {
    id: "custom-web-applications",
    icon: "layout-dashboard",
    tone: "violet",
    copy: {
      en: {
        title: "Custom Web Applications",
        description: "Web platforms designed around your workflows, from internal tools to the software you offer customers.",
        features: ["Dashboards and customer portals", "CRM and management systems", "SaaS platforms", "Booking management", "Custom business software"],
      },
      hi: {
        title: "कस्टम वेब एप्लिकेशन",
        description: "आपके काम करने के तरीके के हिसाब से वेब प्लेटफ़ॉर्म, आंतरिक टूल से लेकर ग्राहकों के लिए सॉफ़्टवेयर तक।",
        features: ["डैशबोर्ड और ग्राहक पोर्टल", "CRM और मैनेजमेंट सिस्टम", "SaaS प्लेटफ़ॉर्म", "बुकिंग मैनेजमेंट", "कस्टम बिज़नेस सॉफ़्टवेयर"],
      },
    },
  },
  {
    id: "ai-automation",
    icon: "sparkles",
    tone: "mint",
    copy: {
      en: {
        title: "AI & Business Automation",
        description: "Give your team time back by automating repetitive tasks and responding to customer requests sooner.",
        features: ["WhatsApp AI chatbots", "AI customer support", "Automated lead management", "WhatsApp Business automation", "Appointment reminders", "Automated notifications", "Workflow automation", "AI-powered business assistants"],
      },
      hi: {
        title: "AI और बिज़नेस ऑटोमेशन",
        description: "बार-बार होने वाले काम ऑटोमेट करके अपनी टीम का समय बचाएँ और ग्राहकों के अनुरोधों का जवाब जल्दी दें।",
        features: ["WhatsApp AI चैटबॉट", "AI ग्राहक सहायता", "ऑटोमेटेड लीड मैनेजमेंट", "WhatsApp Business ऑटोमेशन", "अपॉइंटमेंट रिमाइंडर", "ऑटोमेटेड नोटिफ़िकेशन", "वर्कफ़्लो ऑटोमेशन", "AI बिज़नेस असिस्टेंट"],
      },
    },
  },
  {
    id: "api-integrations",
    icon: "workflow",
    tone: "blue",
    copy: {
      en: {
        title: "API & Third-Party Integrations",
        description: "Connect your site or app with the services you rely on so your tools can share data and work together.",
        features: ["Payment and WhatsApp APIs", "CRM and Google integrations", "Email and SMS integrations", "Shipping API integration", "Custom API development"],
      },
      hi: {
        title: "API और थर्ड-पार्टी इंटीग्रेशन",
        description: "अपनी साइट या ऐप को ज़रूरी सेवाओं से जोड़ें, ताकि आपके टूल डेटा साझा कर सकें और साथ काम करें।",
        features: ["पेमेंट और WhatsApp API", "CRM और Google इंटीग्रेशन", "ईमेल और SMS इंटीग्रेशन", "शिपिंग API इंटीग्रेशन", "कस्टम API डेवलपमेंट"],
      },
    },
  },
];

export const websiteTypes: { icon: string; name: Localized<string> }[] = [
  { icon: "building-2", name: { en: "Business & Corporate", hi: "बिज़नेस और कॉर्पोरेट" } },
  { icon: "shopping-bag", name: { en: "E-commerce", hi: "ई-कॉमर्स" } },
  { icon: "briefcase", name: { en: "Portfolio", hi: "पोर्टफोलियो" } },
  { icon: "user-round", name: { en: "Personal Branding", hi: "पर्सनल ब्रांडिंग" } },
  { icon: "book-open", name: { en: "Education", hi: "शिक्षा" } },
  { icon: "graduation-cap", name: { en: "Schools & Colleges", hi: "स्कूल और कॉलेज" } },
  { icon: "utensils", name: { en: "Restaurants & Hotels", hi: "रेस्तराँ और होटल" } },
  { icon: "house", name: { en: "Real Estate", hi: "रियल एस्टेट" } },
  { icon: "heart-pulse", name: { en: "Healthcare", hi: "स्वास्थ्य सेवा" } },
  { icon: "calendar", name: { en: "Booking & Appointments", hi: "बुकिंग और अपॉइंटमेंट" } },
  { icon: "compass", name: { en: "Travel & Tourism", hi: "यात्रा और पर्यटन" } },
  { icon: "newspaper", name: { en: "News & Blogs", hi: "न्यूज़ और ब्लॉग" } },
  { icon: "briefcase", name: { en: "Job Portals", hi: "जॉब पोर्टल" } },
  { icon: "users", name: { en: "Membership", hi: "मेंबरशिप" } },
  { icon: "layers", name: { en: "SaaS Platforms", hi: "SaaS प्लेटफ़ॉर्म" } },
  { icon: "code", name: { en: "Custom Web Applications", hi: "कस्टम वेब एप्लिकेशन" } },
];

type IntegrationCopy = {
  title: string;
  features: string[];
};

type IntegrationProvider = { name: string; logo: string };

export const integrations: { icon: string; tone: string; providers: IntegrationProvider[]; copy: Localized<IntegrationCopy> }[] = [
  {
    icon: "credit-card",
    tone: "blue",
    providers: [
      { name: "Razorpay", logo: "razorpay.svg" },
      { name: "Stripe", logo: "stripe.svg" },
      { name: "Cashfree", logo: "cashfree.png" },
      { name: "PayU", logo: "payu.svg" },
      { name: "PayPal", logo: "paypal.svg" },
    ],
    copy: {
      en: { title: "Payments", features: ["Online payments", "UPI payments", "Credit and debit cards", "Payment verification", "Automated payment notifications", "Subscription payments", "Refund workflows"] },
      hi: { title: "भुगतान", features: ["ऑनलाइन भुगतान", "UPI भुगतान", "क्रेडिट और डेबिट कार्ड", "भुगतान की पुष्टि", "ऑटोमेटेड पेमेंट नोटिफ़िकेशन", "सब्सक्रिप्शन भुगतान", "रिफ़ंड वर्कफ़्लो"] },
    },
  },
  {
    icon: "whatsapp",
    tone: "mint",
    providers: [{ name: "WhatsApp", logo: "whatsapp.svg" }],
    copy: {
      en: { title: "WhatsApp", features: ["WhatsApp Business API", "Chat integration", "Automated customer replies", "AI WhatsApp chatbots", "Lead capture", "Order confirmations", "Appointment reminders", "Customer support automation"] },
      hi: { title: "WhatsApp", features: ["WhatsApp Business API", "चैट इंटीग्रेशन", "ऑटोमेटेड ग्राहक जवाब", "AI WhatsApp चैटबॉट", "लीड कैप्चर", "ऑर्डर की पुष्टि", "अपॉइंटमेंट रिमाइंडर", "ग्राहक सहायता ऑटोमेशन"] },
    },
  },
  {
    icon: "sparkles",
    tone: "violet",
    providers: [
      { name: "OpenAI", logo: "openai.svg" },
      { name: "Gemini", logo: "gemini.svg" },
    ],
    copy: {
      en: { title: "Artificial Intelligence", features: ["AI chatbots", "AI customer support", "OpenAI API integration", "AI content assistance", "AI-powered lead qualification", "Intelligent business workflows"] },
      hi: { title: "आर्टिफ़िशियल इंटेलिजेंस", features: ["AI चैटबॉट", "AI ग्राहक सहायता", "OpenAI API इंटीग्रेशन", "AI कॉन्टेंट सहायता", "AI से लीड का आकलन", "स्मार्ट बिज़नेस वर्कफ़्लो"] },
    },
  },
  {
    icon: "users",
    tone: "violet",
    providers: [
      { name: "HubSpot", logo: "hubspot.svg" },
      { name: "Zoho CRM", logo: "zoho-crm.svg" },
      { name: "Salesforce", logo: "salesforce.svg" },
    ],
    copy: {
      en: { title: "CRM Systems", features: ["Automated lead capture", "Customer data synchronization", "Sales pipeline automation", "CRM notifications"] },
      hi: { title: "CRM सिस्टम", features: ["ऑटोमेटेड लीड कैप्चर", "ग्राहक डेटा सिंक", "सेल्स पाइपलाइन ऑटोमेशन", "CRM नोटिफ़िकेशन"] },
    },
  },
  {
    icon: "plug",
    tone: "blue",
    providers: [
      { name: "Google Maps", logo: "google-maps.svg" },
      { name: "Google Analytics", logo: "google-analytics.svg" },
      { name: "Gmail", logo: "gmail.svg" },
    ],
    copy: {
      en: { title: "Business Tools & APIs", features: ["Google Maps, Analytics, and Login", "Gmail integration", "Email and SMS notifications", "Shipping APIs", "Cloud storage", "Custom REST APIs", "Webhooks"] },
      hi: { title: "बिज़नेस टूल और API", features: ["Google Maps, Analytics और Login", "Gmail इंटीग्रेशन", "ईमेल और SMS नोटिफ़िकेशन", "शिपिंग API", "क्लाउड स्टोरेज", "कस्टम REST API", "वेबहुक"] },
    },
  },
];

export const whyChoose: { icon: string; copy: Localized<[string, string]> }[] = [
  { icon: "code", copy: { en: ["Custom-Built Solutions", "We start with your business requirements and build around the way your team works."], hi: ["कस्टम समाधान", "हम आपकी बिज़नेस ज़रूरतें समझकर आपकी टीम के काम करने के तरीके के अनुसार समाधान बनाते हैं।"] } },
  { icon: "sparkles", copy: { en: ["Modern & Premium Designs", "Clear layouts and considered details make your product easier to use and distinctly yours."], hi: ["आधुनिक और प्रीमियम डिज़ाइन", "स्पष्ट लेआउट और बारीकियों पर ध्यान आपके प्रोडक्ट को इस्तेमाल में आसान और अलग बनाते हैं।"] } },
  { icon: "smartphone", copy: { en: ["Mobile-First Development", "We design around the smaller screen first, so every visitor can navigate and take action comfortably."], hi: ["मोबाइल-फ़र्स्ट डेवलपमेंट", "हम शुरुआत छोटी स्क्रीन से करते हैं, ताकि हर विज़िटर आसानी से नेविगेट कर सके और अगला कदम उठा सके।"] } },
  { icon: "layers", copy: { en: ["Scalable Technology", "We build with room for new features, integrations, and more customers as your business grows."], hi: ["बढ़ने के लिए तैयार टेक्नोलॉजी", "हम नई सुविधाओं, इंटीग्रेशन और बढ़ते ग्राहक आधार को ध्यान में रखकर प्रोडक्ट बनाते हैं।"] } },
  { icon: "workflow", copy: { en: ["Smart Integrations", "We connect the tools that keep your business running and reduce repetitive data entry."], hi: ["स्मार्ट इंटीग्रेशन", "हम आपके बिज़नेस के ज़रूरी टूल जोड़ते हैं और बार-बार डेटा भरने का काम कम करते हैं।"] } },
  { icon: "headphones", copy: { en: ["Ongoing Technical Support", "Agree on a support plan for maintenance and updates as your needs evolve after launch."], hi: ["लगातार तकनीकी सहायता", "लॉन्च के बाद बदलती ज़रूरतों के लिए मेंटेनेंस और अपडेट का सपोर्ट प्लान तय करें।"] } },
];

export const process: { icon: string; copy: Localized<[string, string]> }[] = [
  { icon: "search", copy: { en: ["Discover", "We learn about your business, goals, requirements, and vision."], hi: ["समझना", "हम आपके बिज़नेस, लक्ष्यों, ज़रूरतों और विज़न को समझते हैं।"] } },
  { icon: "pen-tool", copy: { en: ["Design", "We design the interface and user experience around your brand and customers."], hi: ["डिज़ाइन", "हम आपके ब्रांड और ग्राहकों के मुताबिक इंटरफ़ेस और यूज़र अनुभव डिज़ाइन करते हैं।"] } },
  { icon: "code", copy: { en: ["Develop", "We build your product, connect your tools, and test the experience."], hi: ["डेवलपमेंट", "हम आपका प्रोडक्ट बनाते हैं, टूल जोड़ते हैं और अनुभव को टेस्ट करते हैं।"] } },
  { icon: "rocket", copy: { en: ["Launch & Support", "We go live together and provide ongoing support as agreed."], hi: ["लॉन्च और सहायता", "हम साथ मिलकर प्रोडक्ट लॉन्च करते हैं और तय योजना के अनुसार सहायता देते हैं।"] } },
];

export const faq: Localized<[string, string][]> = {
  en: [
    ["What services does Digital Bano provide?", "We build professional websites, e-commerce stores, Android apps, and custom web applications. We also implement AI and WhatsApp automation and integrate third-party APIs."],
    ["Can you build a custom website for my business?", "Yes. We plan the structure, design, and features around your goals, your brand, and the people who will use the site."],
    ["Do you develop eCommerce websites?", "Yes. We can build your storefront and configure the shopping cart, product catalog, inventory, orders, and customer accounts. We can also connect the payment and shipping providers you select."],
    ["Can you develop Android applications?", "Yes. We develop Android apps for shopping, booking, customer service, and internal business workflows. We scope the app around the devices and features you need."],
    ["Can you integrate Razorpay and other payment gateways?", "Yes. We can integrate Razorpay, Stripe, Cashfree, PayU, PayPal, and other providers when their APIs support the required features. You'll generally need an approved merchant account and the appropriate credentials."],
    ["Can you integrate WhatsApp Business API?", "Yes. We can connect the WhatsApp Business Platform for supported messages and workflows. Setup depends on your business account, phone number, permissions, and any required template approvals."],
    ["Can you build AI-powered WhatsApp chatbots?", "Yes. We can build an assistant that uses your approved business information to answer common questions, collect lead details, and hand conversations to your team when needed."],
    ["Can you automate my business operations?", "Yes. We can connect lead capture, reminders, notifications, and data synchronization across your tools. We review your existing workflow and the available APIs before deciding what to automate."],
    ["Can you redesign my existing website?", "Yes. We can review the existing site and plan a redesign that preserves important content, updates the interface, and accounts for search visibility during the transition."],
    ["Do you provide website maintenance and support?", "Yes. We can agree on ongoing technical support for maintenance, updates, and fixes based on the platform and the level of support you need."],
    ["How can I start a project with Digital Bano?", "Send an inquiry with your goals, must-have features, and preferred timeline. A consultation gives us a chance to discuss the scope, your questions, and next steps."],
    ["How much does website development cost?", "Pricing depends on your requirements, features, and project complexity. Share what you want to build and we can estimate the cost after discussing the scope."],
  ],
  hi: [
    ["Digital Bano कौन-सी सेवाएँ देता है?", "हम प्रोफ़ेशनल वेबसाइटें, ई-कॉमर्स स्टोर, Android ऐप और कस्टम वेब एप्लिकेशन बनाते हैं। हम AI और WhatsApp ऑटोमेशन और थर्ड-पार्टी API इंटीग्रेशन भी करते हैं।"],
    ["क्या आप मेरे बिज़नेस के लिए कस्टम वेबसाइट बना सकते हैं?", "हाँ। हम साइट की संरचना, डिज़ाइन और फ़ीचर आपके लक्ष्यों, ब्रांड और उपयोगकर्ताओं के मुताबिक तय करते हैं।"],
    ["क्या आप ई-कॉमर्स वेबसाइट बनाते हैं?", "हाँ। हम आपका स्टोर बनाकर शॉपिंग कार्ट, प्रोडक्ट कैटलॉग, इन्वेंट्री, ऑर्डर और ग्राहक खाते सेट कर सकते हैं। आपके चुने हुए पेमेंट और शिपिंग प्रोवाइडर भी जोड़ सकते हैं।"],
    ["क्या आप Android ऐप बना सकते हैं?", "हाँ। हम खरीदारी, बुकिंग, ग्राहक सेवा और बिज़नेस के आंतरिक कामों के लिए Android ऐप बनाते हैं। ऐप का दायरा आपके ज़रूरी डिवाइस और फ़ीचर के अनुसार तय होता है।"],
    ["क्या आप Razorpay और दूसरे पेमेंट गेटवे जोड़ सकते हैं?", "हाँ। ज़रूरी फ़ीचर API में उपलब्ध हों तो हम Razorpay, Stripe, Cashfree, PayU, PayPal और दूसरे प्रोवाइडर जोड़ सकते हैं। आम तौर पर सत्यापित मर्चेंट खाते और सही क्रेडेंशियल की ज़रूरत होती है।"],
    ["क्या आप WhatsApp Business API जोड़ सकते हैं?", "हाँ। हम समर्थित मैसेज और वर्कफ़्लो के लिए WhatsApp Business Platform जोड़ सकते हैं। सेटअप बिज़नेस खाते, फ़ोन नंबर, अनुमतियों और ज़रूरी टेम्पलेट अप्रूवल पर निर्भर करता है।"],
    ["क्या आप AI से चलने वाले WhatsApp चैटबॉट बना सकते हैं?", "हाँ। हम ऐसा असिस्टेंट बना सकते हैं जो आपकी मंज़ूर की हुई बिज़नेस जानकारी से आम सवालों के जवाब दे, लीड की जानकारी ले और ज़रूरत पड़ने पर बातचीत आपकी टीम को सौंपे।"],
    ["क्या आप मेरे बिज़नेस के काम ऑटोमेट कर सकते हैं?", "हाँ। हम आपके टूल के बीच लीड कैप्चर, रिमाइंडर, नोटिफ़िकेशन और डेटा सिंक जोड़ सकते हैं। पहले हम मौजूदा काम और उपलब्ध API देखते हैं, फिर तय करते हैं कि क्या ऑटोमेट करना है।"],
    ["क्या आप मेरी मौजूदा वेबसाइट का डिज़ाइन बदल सकते हैं?", "हाँ। हम मौजूदा साइट की समीक्षा करके रीडिज़ाइन की योजना बनाते हैं। इसमें ज़रूरी कॉन्टेंट, नया इंटरफ़ेस और बदलाव के दौरान सर्च में दिखाई देने की क्षमता का ध्यान रखा जाता है।"],
    ["क्या आप वेबसाइट मेंटेनेंस और सपोर्ट देते हैं?", "हाँ। प्लेटफ़ॉर्म और आपकी ज़रूरत के आधार पर हम मेंटेनेंस, अपडेट और समस्याओं को ठीक करने के लिए तकनीकी सहायता तय कर सकते हैं।"],
    ["Digital Bano के साथ प्रोजेक्ट कैसे शुरू करें?", "अपने लक्ष्य, ज़रूरी फ़ीचर और पसंदीदा समयसीमा के साथ पूछताछ भेजें। परामर्श में हम प्रोजेक्ट के दायरे, आपके सवालों और अगले कदमों पर बात करेंगे।"],
    ["वेबसाइट डेवलपमेंट की कीमत कितनी होती है?", "कीमत आपकी ज़रूरतों, फ़ीचर और प्रोजेक्ट की जटिलता पर निर्भर करती है। आप क्या बनाना चाहते हैं, यह बताएँ और दायरे पर बात करने के बाद हम लागत का अनुमान दे सकते हैं।"],
  ],
};
