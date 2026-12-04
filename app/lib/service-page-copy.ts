import type { Locale } from "./site";

type ServicePageCopy = {
  title: string;
  description: string;
  sections: { heading: string; text: string }[];
};

export const servicePageCopy = {
  "website-development": {
    en: {
      title: "Website Development",
      description: "Plan a responsive business website, portfolio, or booking site with clear navigation, search metadata, and room for future content.",
      sections: [
        {
          heading: "Plan pages around what visitors need",
          text: "Start with the questions customers ask before they contact you. Give each important service its own page, show examples of your work, and make the next step clear. A restaurant might prioritise its menu and opening hours, while a consultancy might focus on services and appointment requests.",
        },
        {
          heading: "Make the site easy to browse and discover",
          text: "Discuss mobile layouts, accessible forms, image sizes, and readable navigation alongside the visual design. Plan descriptive titles, internal links, and a sitemap. If you already have a site, list the addresses people use so important pages can be mapped during the move.",
        },
        {
          heading: "What to share before a consultation",
          text: "Bring your current website if you have one, the pages you need, your brand assets, and the action you want visitors to take. Identify who will supply and maintain the copy, photos, translations, and contact information after launch.",
        },
      ],
    },
    hi: {
      title: "वेबसाइट डेवलपमेंट",
      description: "साफ़ नेविगेशन, सर्च मेटाडेटा और आगे सामग्री जोड़ने की गुंजाइश वाली बिज़नेस वेबसाइट, पोर्टफोलियो या बुकिंग साइट की योजना बनाएँ।",
      sections: [
        {
          heading: "ग्राहकों की ज़रूरत के हिसाब से पेज चुनें",
          text: "उन सवालों से शुरुआत करें जो ग्राहक संपर्क करने से पहले पूछते हैं। अहम सेवाओं के लिए अलग पेज रखें, अपने काम के उदाहरण दिखाएँ और अगला कदम साफ़ रखें। रेस्तराँ के लिए मेन्यू और खुलने का समय ज़रूरी हो सकता है, जबकि कंसल्टेंसी के लिए सेवाएँ और अपॉइंटमेंट फ़ॉर्म अहम हो सकते हैं।",
        },
        {
          heading: "साइट को ढूँढना और इस्तेमाल करना आसान रखें",
          text: "डिज़ाइन तय करते समय मोबाइल लेआउट, सुलभ फ़ॉर्म, इमेज का साइज़ और पढ़ने में आसान नेविगेशन पर भी बात करें। हर पेज के लिए स्पष्ट टाइटल, अंदरूनी लिंक और साइटमैप की योजना बनाएँ। पुरानी वेबसाइट है तो उसके ज़रूरी URLs की सूची रखें, ताकि उन्हें नई साइट के सही पेज से जोड़ा जा सके।",
        },
        {
          heading: "परामर्श से पहले क्या तैयार रखें",
          text: "मौजूदा वेबसाइट का लिंक, ज़रूरी पेजों की सूची, लोगो और ब्रांड सामग्री, और वह काम बताएं जो आप चाहते हैं कि विज़िटर साइट पर करे। यह भी तय करें कि लॉन्च के बाद टेक्स्ट, फ़ोटो, अनुवाद और संपर्क जानकारी कौन अपडेट करेगा।",
        },
      ],
    },
  },
  "ecommerce-development": {
    en: {
      title: "E-commerce Development",
      description: "Plan an online store around your catalogue, checkout, inventory, shipping, and the way your team handles orders.",
      sections: [
        {
          heading: "Organise your catalogue for shoppers",
          text: "Map how buyers find a product and choose the right option. Define categories, variants such as size or colour, product photos, pricing, and stock rules. For a store you already run, decide which catalogue data can be imported and clean up duplicate or incomplete listings first.",
        },
        {
          heading: "Connect checkout to fulfilment",
          text: "Document where you sell, which payment methods you accept, and how you charge for shipping. Walk through an order from checkout to delivery, including failed payments, cancellations, and returns. Decide which updates go to the customer and which actions belong in the admin dashboard.",
        },
        {
          heading: "Bring example products and order scenarios",
          text: "Share a few products with real variants, sizes, stock behaviour, and shipping needs. Include your existing store or inventory system if relevant. These examples help define the first release and identify where payments, tax handling, shipping, or order tracking need separate setup.",
        },
      ],
    },
    hi: {
      title: "ई-कॉमर्स डेवलपमेंट",
      description: "अपने कैटलॉग, चेकआउट, इन्वेंट्री, शिपिंग और ऑर्डर सँभालने के तरीके के हिसाब से ऑनलाइन स्टोर की योजना बनाएँ।",
      sections: [
        {
          heading: "कैटलॉग को ग्राहकों के लिए व्यवस्थित करें",
          text: "देखें कि खरीदार प्रोडक्ट कैसे ढूँढेगा और सही विकल्प कैसे चुनेगा। कैटेगरी, रंग या साइज़ जैसे वैरिएंट, फ़ोटो, कीमत और स्टॉक के नियम तय करें। अगर पहले से स्टोर है, तो तय करें कि कौन सा डेटा नई साइट में लाया जा सकता है और पहले डुप्लिकेट या अधूरी लिस्टिंग ठीक करें।",
        },
        {
          heading: "चेकआउट से डिलीवरी तक का काम तय करें",
          text: "लिखें कि आप कहाँ बेचते हैं, कौन से भुगतान विकल्प देते हैं और शिपिंग चार्ज कैसे तय करते हैं। पेमेंट फेल होने, ऑर्डर कैंसल होने और रिटर्न जैसी स्थितियों सहित पूरा ऑर्डर ट्रेस करें। तय करें कि ग्राहक को कौन से अपडेट मिलेंगे और एडमिन डैशबोर्ड में कौन से काम होंगे।",
        },
        {
          heading: "प्रोडक्ट और ऑर्डर के उदाहरण तैयार रखें",
          text: "कुछ असली प्रोडक्ट के वैरिएंट, साइज़, स्टॉक और शिपिंग की ज़रूरतें साझा करें। लागू हो तो अपना पुराना स्टोर या इन्वेंट्री सिस्टम भी बताएं। इन उदाहरणों से पहला रिलीज़ तय करना और पेमेंट, टैक्स, शिपिंग या ट्रैकिंग के लिए अलग सेटअप पहचानना आसान होगा।",
        },
      ],
    },
  },
  "android-app-development": {
    en: {
      title: "Android App Development",
      description: "Scope an Android app for booking, shopping, customer accounts, or field work, including backend access and release preparation.",
      sections: [
        {
          heading: "Define what the app helps users do",
          text: "Choose the main task users should complete on their phones, such as booking a service, viewing orders, or recording work on site. Sketch the path from opening the app to finishing that task, including when the phone has a weak connection or the user has not signed in.",
        },
        {
          heading: "Decide what happens on the device and server",
          text: "List the information the app reads or writes, and specify which system owns it. Decide whether offline work, push notifications, file uploads, or account management are needed. Specify which permissions the app needs and what users should see if they decline them.",
        },
        {
          heading: "Prepare for an Android release",
          text: "Share the target audience, devices to support, existing backend details, and how the app will be distributed. If you plan to use Google Play, identify who owns the developer account and who will prepare the listing, privacy information, and ongoing releases.",
        },
      ],
    },
    hi: {
      title: "Android ऐप डेवलपमेंट",
      description: "बुकिंग, खरीदारी, ग्राहक खातों या फ़ील्ड वर्क के लिए Android ऐप का दायरा तय करें, जिसमें बैकएंड और रिलीज़ की तैयारी शामिल हो।",
      sections: [
        {
          heading: "ऐप में यूज़र का मुख्य काम तय करें",
          text: "फोन पर यूज़र को कौन सा काम पूरा करना है, यह तय करें। उदाहरण के लिए सेवा बुक करना, ऑर्डर देखना या काम की जगह से जानकारी दर्ज करना। ऐप खोलने से लेकर उस काम के पूरा होने तक के कदम लिखें। कमज़ोर इंटरनेट और साइन इन न होने की स्थिति भी सोचें।",
        },
        {
          heading: "डिवाइस और सर्वर की ज़िम्मेदारी बाँटें",
          text: "ऐप कौन सी जानकारी पढ़ेगा या बदलेगा और कौन सा सिस्टम उस जानकारी का मुख्य स्रोत होगा, इसकी सूची बनाएँ। तय करें कि ऑफ़लाइन काम, पुश नोटिफ़िकेशन, फ़ाइल अपलोड या खाता प्रबंधन चाहिए या नहीं। ऐप को कौन सी अनुमतियाँ चाहिए और यूज़र के मना करने पर क्या दिखेगा, यह भी सोचें।",
        },
        {
          heading: "Android रिलीज़ की तैयारी करें",
          text: "यूज़र कौन होंगे, किन डिवाइस को सपोर्ट करना है, मौजूदा बैकएंड क्या है और ऐप कहाँ से मिलेगा, यह बताएं। Google Play पर प्रकाशित करना है तो तय करें कि डेवलपर खाता किसका होगा और लिस्टिंग, प्राइवेसी जानकारी और आगे की रिलीज़ कौन सँभालेगा।",
        },
      ],
    },
  },
  "custom-web-applications": {
    en: {
      title: "Custom Web Application Development",
      description: "Plan a dashboard, customer portal, or browser app around your business workflow, user roles, and records.",
      sections: [
        {
          heading: "Turn one work process into a clear workflow",
          text: "Pick a process currently spread across spreadsheets, messages, or forms. Write down what starts it, who reviews it, and when it is complete. For a booking dashboard, for example, distinguish a new request, a confirmed booking, and a cancellation before deciding how to display them.",
        },
        {
          heading: "Design around roles, records, and exceptions",
          text: "Specify who can view, create, edit, approve, or export each type of record. Identify which records need a change history and which reports support decisions. Include exceptions like duplicate entries or a rejected approval, as these shape the data model and interface.",
        },
        {
          heading: "Bring a workflow sample",
          text: "Share an example form, report, or spreadsheet with private information removed. Describe which tools the browser app must connect to and which team will maintain it. Define one complete workflow for the first release so your team can try it with real scenarios.",
        },
      ],
    },
    hi: {
      title: "कस्टम वेब एप्लिकेशन डेवलपमेंट",
      description: "अपने काम के तरीके, यूज़र की भूमिकाओं और रिकॉर्ड के हिसाब से डैशबोर्ड, ग्राहक पोर्टल या ब्राउज़र ऐप की योजना बनाएँ।",
      sections: [
        {
          heading: "एक काम के पूरे चरण लिखें",
          text: "कोई ऐसा काम चुनें जो अभी स्प्रेडशीट, मैसेज या फ़ॉर्म में बँटा हो। लिखें कि वह काम कैसे शुरू होता है, उसकी समीक्षा कौन करता है और कब पूरा माना जाता है। जैसे बुकिंग डैशबोर्ड के लिए नई रिक्वेस्ट, कन्फ़र्म बुकिंग और कैंसलेशन में फ़र्क पहले तय करें।",
        },
        {
          heading: "भूमिकाएँ, रिकॉर्ड और अपवाद तय करें",
          text: "हर तरह के रिकॉर्ड को कौन देख, बना, बदल, मंज़ूर या एक्सपोर्ट कर सकता है, यह तय करें। पहचानें कि कहाँ बदलावों का इतिहास चाहिए और कौन सी रिपोर्ट काम आएगी। डुप्लिकेट रिकॉर्ड और मंज़ूरी न मिलने जैसी स्थितियाँ भी लिखें, क्योंकि इनसे डेटा की संरचना और स्क्रीन तय होती हैं।",
        },
        {
          heading: "मौजूदा काम का नमूना लाएँ",
          text: "निजी जानकारी हटाकर किसी फ़ॉर्म, रिपोर्ट या स्प्रेडशीट का उदाहरण साझा करें। बताएं कि ब्राउज़र ऐप को किन टूल से जुड़ना है और उसे कौन सँभालेगा। पहले रिलीज़ के लिए एक पूरा वर्कफ़्लो तय करें, ताकि टीम उसे असली परिस्थितियों में आज़मा सके।",
        },
      ],
    },
  },
  "ai-automation": {
    en: {
      title: "AI and Business Automation",
      description: "Plan automation for lead follow-up, appointment reminders, or WhatsApp support, with clear rules and human handoffs.",
      sections: [
        {
          heading: "Start with a repeatable task",
          text: "Choose one task with a clear trigger and outcome. A new inquiry might create a record and assign an owner. A confirmed appointment might schedule a reminder based on local time. List the information needed to act and decide how failed or duplicate attempts will be handled.",
        },
        {
          heading: "Decide where AI fits and when a person takes over",
          text: "Rules work well for known steps like routing a request or checking booking status. An AI assistant may help interpret open questions or draft responses from approved material. Define which questions require a person, how to correct mistakes, and what information the assistant can access.",
        },
        {
          heading: "Prepare examples and success criteria",
          text: "Bring a few representative conversations or tasks with personal information removed, along with current response templates and escalation rules. Agree how to judge a pilot, such as whether it creates correct records, hands off exceptions, or avoids sending duplicate messages.",
        },
      ],
    },
    hi: {
      title: "AI और बिज़नेस ऑटोमेशन",
      description: "लीड फ़ॉलो-अप, अपॉइंटमेंट रिमाइंडर या WhatsApp सपोर्ट के लिए ऑटोमेशन की योजना बनाएँ, जिसमें स्पष्ट नियम और टीम को काम सौंपने की व्यवस्था हो।",
      sections: [
        {
          heading: "बार-बार होने वाले एक काम से शुरुआत करें",
          text: "ऐसा काम चुनें जिसकी शुरुआत और नतीजा साफ़ हो। नई पूछताछ आने पर रिकॉर्ड बन सकता है और काम किसी व्यक्ति को सौंपा जा सकता है। कन्फ़र्म अपॉइंटमेंट पर स्थानीय समय के अनुसार रिमाइंडर तय हो सकता है। ज़रूरी जानकारी लिखें और तय करें कि असफल या दोहराई गई कोशिशों को कैसे सँभालेंगे।",
        },
        {
          heading: "AI और टीम की ज़िम्मेदारियाँ तय करें",
          text: "अनुरोध सही टीम तक पहुँचाने या बुकिंग की स्थिति जाँचने जैसे तय काम नियमों से किए जा सकते हैं। AI असिस्टेंट खुले सवाल समझने या मंज़ूर सामग्री से जवाब तैयार करने में मदद कर सकता है। तय करें कि कौन से सवाल किसी व्यक्ति तक जाएँगे, गलती कैसे सुधरेगी और असिस्टेंट कौन सी जानकारी देख सकेगा।",
        },
        {
          heading: "उदाहरण और सफलता के मापदंड तय करें",
          text: "निजी जानकारी हटाकर कुछ बातचीत या काम के उदाहरण, मौजूदा जवाबों के टेम्पलेट और टीम तक काम पहुँचाने के नियम साझा करें। तय करें कि शुरुआती प्रयोग कैसे परखेंगे। उदाहरण के लिए, रिकॉर्ड सही बनते हैं, अपवाद टीम तक पहुँचते हैं और एक ही संदेश दोबारा नहीं जाता।",
        },
      ],
    },
  },
  "api-integrations": {
    en: {
      title: "API and Third-Party Integrations",
      description: "Plan how your website or app connects to payment, CRM, messaging, or shipping tools, including how failures are handled.",
      sections: [
        {
          heading: "Agree which data moves between systems",
          text: "Name the tools you need to connect and specify what should trigger each transfer. A paid order may need to update accounting and start fulfilment. Decide which tool owns each record, which fields are required, and whether updates travel in one direction or both.",
        },
        {
          heading: "Plan for provider requirements and failed requests",
          text: "Check who owns each provider account and whether it supports the required permissions and a testing environment. Decide what happens when a request times out, a webhook arrives twice, or a provider limits requests. Choose how staff will see a failure and reconcile incomplete records.",
        },
        {
          heading: "Bring documentation and sample workflows",
          text: "Share provider names, links to API documentation, and an example of the data that should move. Identify the account owner and the systems that are already connected. Keep API keys, passwords, and live customer data out of the inquiry form.",
        },
      ],
    },
    hi: {
      title: "API और थर्ड-पार्टी इंटीग्रेशन",
      description: "तय करें कि वेबसाइट या ऐप को पेमेंट, CRM, मैसेजिंग या शिपिंग टूल से कैसे जोड़ें और असफल अनुरोधों को कैसे सँभालें।",
      sections: [
        {
          heading: "सिस्टम के बीच जाने वाला डेटा तय करें",
          text: "बताएं कि किन टूल को जोड़ना है और हर बार डेटा कब भेजना है। उदाहरण के लिए, भुगतान पूरा होते ही अकाउंटिंग अपडेट हो सकती है और शिपिंग का काम शुरू हो सकता है। तय करें कि हर रिकॉर्ड का मुख्य स्रोत कौन सा टूल होगा, कौन से फ़ील्ड ज़रूरी हैं और डेटा एक तरफ जाएगा या दोनों तरफ।",
        },
        {
          heading: "प्रोवाइडर की शर्तें और असफल अनुरोध समझें",
          text: "जाँचें कि हर प्रोवाइडर का खाता किसके पास है, कौन सी अनुमतियाँ मिल सकती हैं और टेस्टिंग की सुविधा है या नहीं। तय करें कि टाइमआउट होने, वेबहुक दो बार आने या रिक्वेस्ट की सीमा लगने पर क्या होगा। सोचें कि टीम को गलती कैसे दिखेगी और अधूरे रिकॉर्ड कैसे ठीक होंगे।",
        },
        {
          heading: "डॉक्यूमेंटेशन और काम के उदाहरण लाएँ",
          text: "प्रोवाइडर के नाम, API डॉक्यूमेंटेशन के लिंक और भेजे जाने वाले डेटा का एक उदाहरण दें। खाते के मालिक और पहले से जुड़े सिस्टम की जानकारी साझा करें। पूछताछ फ़ॉर्म में API keys, पासवर्ड या ग्राहकों का असली डेटा शामिल न करें।",
        },
      ],
    },
  },
} satisfies Record<string, Record<Locale, ServicePageCopy>>;
