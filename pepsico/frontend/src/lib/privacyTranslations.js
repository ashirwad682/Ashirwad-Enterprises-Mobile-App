function getDistributorTitle() {
  try {
    return localStorage.getItem('app_distributor_title') || 'PepsiCo Distributor';
  } catch (_) {
    return 'PepsiCo Distributor';
  }
}

export const privacyTranslations = {
  en: {
    heroTitle: "Privacy & Data Protection Policy",
    heroSub: "Official B2B data processing disclosures covering retailer identity, Google OAuth, GPS route telemetry, doorstep OTPs, Razorpay transactions, and statutory GST compliance.",
    legalFramework: "🔒 Enterprise Data Protection & Security Framework",
    lastUpdated: "Last Updated: August 20, 2026",
    sectionsTitle: "Privacy Chapters",
    searchPlaceholder: "Search privacy clauses, data categories, or rights...",
    goBack: "← Back to Store",
    printText: "🖨️ Print Privacy Policy",
    complianceBadge: "Digital Personal Data Protection (DPDP) & GST Compliance Ready",
    sections: {
      introduction: {
        title: "1. Introduction & Organizational Scope",
        get content() {
          return `Ashirwad Enterprises ("Company," "we," "us," or "our") operates as an Authorized ${getDistributorTitle()} across designated territories in Bihar, India. We are committed to safeguarding the commercial, operational, and personal data of our retail partners, institutional buyers, independent delivery associates, depot managers, and platform visitors. This Privacy Policy comprehensively details how we collect, process, store, transmit, and protect data across the Ashirwad Enterprises distribution platform, catalog ordering system, and delivery routing applications.`;
        }
      },
      "data-collect": {
        title: "2. Information We Collect Across the Platform",
        content: "We collect information required to verify commercial eligibility, fulfill wholesale beverage and snack orders, and manage logistics routes:",
        sub1: "2.1 B2B Retailer Profile & KYC Information",
        text1: "During registration and profile management, we collect business legal entity names, shop establishment names, proprietor/contact person names, commercial email addresses, phone numbers, and statutory credentials including Goods and Services Tax Identification Numbers (GSTIN) and trade licenses.",
        sub2: "2.2 Google OAuth Authentication Data",
        text2: "When you select 'Sign in with Google', we receive basic profile credentials (full name, verified email address, avatar image URL, and Google unique account identifier) directly from Google Identity Services. If you are a new user, an account is automatically provisioned for you using these verified details.",
        sub3: "2.3 Delivery Addresses & Geolocation",
        text3: "We collect precise store delivery addresses, landmark directions, PIN codes, and geolocation coordinates to route dispatch vehicles and ensure accurate doorstep delivery."
      },
      "logistics-logs": {
        title: "3. Logistics Telemetry, GPS Tracking & Route Audits",
        content: "To maintain route integrity and provide live shipment visibility:",
        points: [
          "Real-time GPS coordinates of active route delivery vehicles are streamed exclusively while orders are in the 'Out for Delivery' status to render the live tracking interface.",
          "Timestamped audit logs are recorded at every stage: Packed, Dispatched, Out for Delivery, and Delivered.",
          "Delivery associate IDs, vehicle route assignments, and odometer/dispatch logs are linked with order manifest records."
        ]
      },
      "doorstep-cash": {
        title: "4. Doorstep OTP Handshakes & Cash Collections",
        content: "To guarantee tamper-proof delivery and eliminate transit misappropriation:",
        sub1: "4.1 Cryptographic 6-Digit Delivery OTPs",
        text1: "A randomized 6-digit delivery OTP is generated upon vehicle dispatch and sent exclusively to the retailer's verified email/SMS. The delivery associate must verbally receive and input this OTP into the mobile app to legally complete fulfillment.",
        sub2: "4.2 Cash on Delivery (COD) Validation Protocol",
        text2: "For COD orders, the delivery application enforces a mandatory cash validation modal. The delivery associate must count and key in the exact rupee amount collected. The system validates this in real-time against the invoice before allowing the OTP confirmation screen to unlock."
      },
      "payments-gateways": {
        title: "5. Online Payments, Razorpay & Bank Payout Data",
        content: "Financial transactions on our platform adhere to strict banking and data security standards:",
        sub1: "5.1 Digital Payment Processing via Razorpay",
        text1: "Prepaid orders (UPI, Net Banking, Debit/Credit Cards, Wallets) are processed securely through Razorpay, a PCI-DSS Level 1 certified payment gateway. Sensitive payment card numbers, CVVs, and banking passwords are never transmitted to or stored on Ashirwad Enterprises servers.",
        sub2: "5.2 Delivery Associate Bank & Settlement Accounts",
        text2: "Bank account numbers and IFSC details provided by delivery route partners for commission payouts and fuel reimbursements are stored with field-level encryption and accessed solely by authorized depot finance personnel.",
        sub3: "5.3 Statutory GST Tax E-Invoicing",
        text3: "All transactional invoices include mandated GST tax breakdowns, HSN codes, and distributor/retailer GSTINs. Electronic copies of tax invoices are archived and emailed directly to the customer."
      },
      reconciliation: {
        title: "6. Depot Cash Settlements & Discrepancy Audits",
        content: "At the conclusion of each daily delivery shift, physical cash collections undergo comprehensive depot auditing:",
        points: [
          "Physical currency returned by delivery associates is reconciled digitally against total invoiced COD amounts for the assigned route.",
          "Cash shortfalls or overages are recorded permanently in immutable auditing ledgers.",
          "Any discrepancy override requires senior depot management credentials (Admin Master Password), establishing a clear security audit trail."
        ]
      },
      "security-rls": {
        title: "7. Enterprise Security Architecture & Database Isolation",
        content: "We implement defense-in-depth engineering to protect commercial data:",
        sub1: "7.1 PostgreSQL Row-Level Security (RLS)",
        text1: "Our central database enforces strict PostgreSQL Row-Level Security. Retailers are strictly isolated and can only query their own orders, invoices, and profile records. Delivery partners can only access orders assigned to their active route.",
        sub2: "7.2 Cryptographic In-Transit & At-Rest Encryption",
        text2: "All network traffic is encrypted using 256-bit SSL/TLS (HTTPS). Databases and file storage repositories employ AES-256 encryption at rest. Highly privileged database service-role secret keys are confined to the backend server environment and never exposed to client browsers."
      },
      "cookies-storage": {
        title: "8. Cookies, Local Storage & Session State",
        content: "We utilize local browser storage mechanisms strictly for functional platform operation:",
        points: [
          "Authentication Tokens: Secure JSON Web Tokens (JWT) stored in browser storage to maintain active authenticated user sessions.",
          "Wholesale Cart State: Cached order quantities and selected crate items saved locally to prevent cart loss during active browsing.",
          "Preferences: User interface language selections (English, Hindi, Bhojpuri, Maithili, Magahi) and audio playback states."
        ]
      },
      "user-rights": {
        title: "9. Data Access, Rectification & Retention Rights",
        content: "In compliance with applicable data protection regulations and Indian statutory frameworks:",
        points: [
          "Right to Access: Retailers may view and export their complete order history, GST invoices, and profile records via the dashboard.",
          "Right to Rectification: You may update business contact details, delivery addresses, and contact persons at any time.",
          "Data Retention: Account records are retained for the duration of the commercial relationship. Following account closure, transactional and tax records are retained for statutory periods (minimum 8 years under Indian GST and Income Tax regulations) before secure archival or permanent deletion."
        ]
      },
      "contact-info": {
        title: "10. Grievance Officer & Contact Information",
        content: "For privacy inquiries, data subject requests, or grievance escalations, contact our designated Data Protection & Grievance Desk:",
        get address() {
          return [
            `Ashirwad Enterprises — Authorized ${getDistributorTitle()}`,
            "Attn: Data Privacy & Grievance Redressal Officer",
            "Depot & Central Logistics Hub, Bihar, India",
            "Email: ashirwadenterprisesbihar@gmail.com",
            "Operations Support Desk: Active Mon–Sat, 8:00 AM – 8:00 PM IST"
          ];
        }
      }
    }
  },
  hi: {
    heroTitle: "गोपनीयता नीति",
    heroSub: "ग्राहक खातों, डिलीवरी रूटिंग और वित्तीय मिलान ऑडिट के लिए बी2बी वितरण डेटा प्रसंस्करण दिशानिर्देश।",
    legalFramework: "🔒 डेटा गोपनीयता ढांचा",
    lastUpdated: "अंतिम अद्यतन: 7 जुलाई, 2026",
    sectionsTitle: "अनुभाग",
    goBack: "← वापस जाएँ",
    sections: {
      introduction: {
        title: "1. परिचय",
        content: `आशीर्वाद एंटरप्राइजेज ("हम," "हमारा," या "हमें") में आपका स्वागत है। हम एक अधिकृत व्यावसायिक पेप्सिको वितरक के रूप में काम करते हैं। यह गोपनीयता नीति बताती है कि हम अपने डिजिटल प्लेटफ़ॉर्म पर काम करने वाले बी2बी खुदरा विक्रेताओं, वितरण भागीदारों और सहायता प्रशासकों के डेटा को कैसे संसाधित करते हैं। खाता पंजीकृत करके, ऑर्डर प्रेषण शुरू करके, या हमारे लेनदेन एपीआई के साथ बातचीत करके, आप इस दस्तावेज़ में उल्लिखित प्रसंस्करण मापदंडों को स्वीकार करते हैं।`
      },
      "data-collect": {
        title: "2. जानकारी जो हम एकत्र करते हैं",
        content: "हम सीधे आपसे, प्लेटफ़ॉर्म इंटरैक्शन के माध्यम से स्वचालित रूप से, और डिलीवरी रूटिंग के दौरान जानकारी एकत्र करते हैं:",
        sub1: "2.1 बी2बी खाता पंजीकरण डेटा",
        text1: "हम कंपनी के नाम, व्यापार क्रेडेंशियल, संपर्क नाम, ईमेल पते और फोन नंबर एकत्र करते हैं। इस डेटा का उपयोग डिपो प्रबंधकों द्वारा खातों को मैन्युअल रूप से सत्यापित और स्वीकृत करने के लिए किया जाता है।",
        sub2: "2.2 डिलीवरी पते और निर्देशांक",
        text2: "हम पिनकोड और जिलों सहित विस्तृत भौतिक डिलीवरी पते एकत्र और संग्रहीत करते हैं। सटीक मार्ग मानचित्रण सुनिश्चित करने के लिए यह डेटा असाइन किए गए डिलीवरी भागीदारों को प्रदर्शित किया जाता है।"
      },
      "logistics-logs": {
        title: "3. रसद और वितरण डेटा",
        content: "वितरण दक्षता का ऑडिट करने और परिचालन प्रदर्शन को ट्रैक करने के लिए, हमारे सिस्टम विस्तृत लेनदेन लॉग एकत्र और बनाए रखते हैं:",
        points: [
          "ऑर्डर जीवनचक्र चरणों को ट्रैक करने वाले टाइमस्टैम्प: पैक किया गया, प्रेषित, वितरण के लिए बाहर, और वितरित किया गया।",
          "ऑर्डर नंबरों को सीधे असाइन किए गए डिलीवरी पार्टनर की आईडी से जोड़ने वाले ऑडिट लॉग।",
          "दरवाजे पर सत्यापन रिकॉर्ड (नकद संग्रह इनपुट और ओटीपी सत्यापन ट्रिगर के टाइमस्टैम्प)।"
        ]
      },
      "doorstep-cash": {
        title: "4. दरवाजे पर सत्यापन डेटा प्रसंस्करण",
        content: "दरवाजे पर लेनदेन सत्यापन के लिए भुगतान कॉन्फ़िगरेशन के आधार पर सशर्त चरों के प्रसंस्करण की आवश्यकता होती है:",
        sub1: "4.1 सीओडी नकद इनपुट सत्यापन",
        text1: "कैश ऑन डिलीवरी (सीओडी) लेनदेन के लिए, हमारा सर्वर इनवॉइस की गई ऑर्डर राशि के खिलाफ डिलीवरी पार्टनर द्वारा दर्ज की गई भौतिक नकद राशि को संसाधित और सत्यापित करता है। यह लेनदेन ऑडिट डेटा ऑर्डर रिकॉर्ड में लिखा जाता है।",
        sub2: "4.2 ओटीपी हैंडशेक लॉग",
        text2: "डिलीवरी प्रमाणित करने के लिए, प्लेटफ़ॉर्म एक अद्वितीय, अस्थायी 6-अंकीय ओटीपी कोड उत्पन्न करता है, जो ग्राहक के सत्यापित ईमेल पर भेजा जाता है। डिलीवरी पार्टनर का डैशबोर्ड कोड इनपुट लॉग करता है, जिसे वितरित स्थिति को अनलॉक करने के लिए सर्वर-साइड संसाधित किया जाता है।"
      },
      reconciliation: {
        title: "5. ऑडिट और नकद निपटान",
        content: "हम कार्य शिफ्ट के अंत में संग्रह और निपटान के सख्त रिकॉर्ड बनाए रखते हैं:",
        points: [
          "अपेक्षित मार्ग संग्रह राशि की तुलना लौटाए गए भौतिक नकद से की जाती है।",
          "विसंगतियों को ऑडिटिंग तालिकाओं में कमी या अधिकता के रूप में प्रोग्रामेटिक रूप से दर्ज किया जाता है।",
          "सुलह समायोजन के लिए डिपो प्रबंधकों को प्रशासनिक क्रेडेंशियल दर्ज करने की आवश्यकता होती है, जिन्हें सुरक्षा ऑडिट के लिए लॉग किया जाता है।"
        ]
      },
      "financial-payouts": {
        title: "6. बैंक खाते और रिफंड",
        content: "हम भुगतान, सहायता टिकट और छूट वितरण के लिए वित्तीय जानकारी संसाधित करते हैं:",
        text: "मार्ग भुगतान के लिए भागीदारों द्वारा प्रस्तुत खाता संख्या और आईएफएससी विवरण सुरक्षित रूप से रखे जाते हैं और इसके लिए मैन्युअल प्रशासक की मंजूरी की आवश्यकता होती है। बी2बी खाता धोखाधड़ी को रोकने के लिए भुगतान वितरण, टिकट दावों और कूपन उपयोग के आंकड़ों के लेनदेन इतिहास रिकॉर्ड का ऑडिट किया जाता है।"
      },
      integrations: {
        title: "7. डेटा साझाकरण और तृतीय पक्ष",
        content: "हम आपके व्यक्तिगत व्यावसायिक डेटा को तीसरे पक्षों को बेचते, व्यापार या किराए पर नहीं देते हैं। हम केवल प्लेटफ़ॉर्म संचालित करने के लिए आवश्यक विश्वसनीय सेवा प्रदाताओं के साथ जानकारी साझा करते हैं:",
        points: [
          "क्लाउड इन्फ्रास्ट्रक्चर और डेटाबेस होस्टिंग: सभी ग्राहक खाते, इन्वेंट्री कैटलॉग और लेनदेन रिकॉर्ड सुरक्षित क्लाउड-होस्टेड डेटाबेस में संग्रहीत किए जाते हैं जो अनधिकृत क्रॉस-टेनेंट प्रश्नों को रोकने के लिए अलगाव परतों का उपयोग करते हैं।",
          "कम्युनिकेशन गेटवे: डिलीवरी नोटिफिकेशन, 6-अंकीय ओटीपी कोड और डिजिटल पीडीएफ इनवॉइस स्वचालित सुरक्षित एसएमटीपी मेल गेटवे के माध्यम से संसाधित और प्रेषित किए जाते हैं।",
          "प्रीपेड भुगतान गेटवे: ऑनलाइन भुगतान प्रसंस्करण उद्योग-मानक, पीसीआई-अनुपालन भुगतान प्रोसेसर द्वारा प्रबंधित किया जाता है। भुगतान विवरण सीधे गेटवे द्वारा संसाधित किए जाते हैं और हमारे सर्वर पर कभी संग्रहीत नहीं होते हैं।"
        ]
      },
      "security-rls": {
        title: "8. डेटा सुरक्षा और पहुंच नियंत्रण",
        content: "हम उद्यम-ग्रेड संरचनात्मक नियंत्रणों का उपयोग करके वाणिज्यिक बी2बी रिकॉर्ड सुरक्षित करते हैं:",
        sub1: "8.1 रो-लेवल डेटाबेस सुरक्षा नीतियां",
        text1: "हमारे डेटाबेस सख्त रो-लेवल सुरक्षा (आरएलएस) नीतियों का उपयोग करते हैं। बी2बी ग्राहक खाते केवल अपने स्वयं के ऑर्डर, इनवॉइस और प्रोफ़ाइल विवरण देख सकते हैं। वितरण भागीदारों को केवल उनके सक्रिय वितरण मार्गों के लिए आवंटित विशिष्ट ऑर्डरों की पूछताछ करने तक सीमित किया गया है।",
        sub2: "8.2 डेटा एन्क्रिप्शन और कुंजी अलगाव",
        text2: "डेटा को एसएसएल/टीएलएस प्रोटोकॉल का उपयोग करके पारगमन में और सुरक्षित क्लाउड स्टोरेज के भीतर एन्क्रिप्ट किया जाता है। विशेषाधिकार प्राप्त डेटाबेस सेवा-भूमिका क्रेडेंशियल बैकएंड एपीआई परत तक सीमित हैं और कभी भी क्लाउड ब्राउज़र के संपर्क में नहीं आते हैं।"
      },
      "user-rights": {
        title: "9. आपके अधिकार और पहुंच नियंत्रण",
        content: "एक पंजीकृत बी2बी भागीदार या ग्राहक के रूप में, आपके पास विशिष्ट डेटा नियंत्रण अधिकार हैं:",
        points: [
          "पहुंच और सुवाह्यता: आप लेनदेन लॉग और इनवॉइस की प्रतियों का अनुरोध कर सकते हैं।",
          "डेटा सुधार: आप अपने डैशबोर्ड के माध्यम से व्यावसायिक स्थानों और संपर्क जानकारी को सही कर सकते हैं।",
          "खाता बंद करना: खाता समाप्त होने पर, कर और वितरण ऑडिट रिकॉर्ड प्रतिधारण आवश्यकताओं के अधीन, व्यक्तिगत लॉग हटा दिए जाते हैं।"
        ]
      },
      "contact-info": {
        title: "10. कानूनी संपर्क जानकारी",
        content: "डेटा प्रोसेसिंग, गोपनीयता प्रकटीकरण, या डेटा हटाने के अनुरोधों के संबंध में प्रश्नों के लिए हमसे संपर्क करें:",
        address: [
          "आशीर्वाद एंटरप्राइजेज गोपनीयता डेस्क",
          "बिहार, भारत",
          "ईमेल: ashirwadenterprisesbihar@gmail.com",
          "सहायता: उपलब्ध 24/7"
        ]
      }
    }
  },
  bho: {
    heroTitle: "गोपनीयता नीति",
    heroSub: "ग्राहक खाता, डिलीवरी रूटिंग अउर वित्तीय हिसाब-किताब के ऑडिट खातिर बी2बी डेटा सुरक्षा निर्देश।",
    legalFramework: "🔒 डेटा गोपनीयता के नियम",
    lastUpdated: "आखिरी अपडेट: 7 जुलाई, 2026",
    sectionsTitle: "विभाग",
    goBack: "← वापस जाईं",
    sections: {
      introduction: {
        title: "1. परिचय",
        content: `आशीर्वाद एंटरप्राइजेज ("हमनी के", "हमार", चाहे "हमरा के") में रउआ सब के स्वागत बा। हमनी के एगो अधिकृत व्यावसायिक पेप्सिको वितरक बानी। ई गोपनीयता नीति बतावेला कि हमनी के बी2बी ग्राहक, डिलीवरी पार्टनर अउर एडमिन लोगन के डेटा कइसे सुरक्षित रखिला। खाता बनावला, ऑर्डर देवेला चाहे हमनी के वेबसाइट के इस्तेमाल कइला से रउआ एह नियमों से सहमत बानी।`
      },
      "data-collect": {
        title: "2. जानकारी जौन हमनी के जमा करिला",
        content: "हमनी के सीधे रउआ से, वेबसाइट के इस्तेमाल से आटोमेटिक रूप से, अउर डिलीवरी के समय जानकारी जमा करिला:",
        sub1: "2.1 बी2बी खाता रजिस्ट्रेशन डेटा",
        text1: "हमनी के कंपनी के नाम, व्यापार के कागजात, संपर्क करे वाला के नाम, ईमेल पता अउर फोन नंबर जमा करिला। एह डेटा के इस्तेमाल एडमिन खाता चेक कइ के चालू करे खातिर करेला।",
        sub2: "2.2 डिलीवरी के पता",
        text2: "हमनी के रउआ दुकान के पता, पिनकोड अउर जिला के जानकारी सुरक्षित रखिला। ई जानकारी डिलीवरी पार्टनर के ऐप में रूट मैप खातिर देखावल जाला।"
      },
      "logistics-logs": {
        title: "3. डिलीवरी अउर रसद के डेटा",
        content: "डिलीवरी के काम अउर पार्टनर के परफॉर्मेंस ट्रैक करे खातिर, हमनी के सिस्टम में लॉग जमा कइल जाला:",
        points: [
          "ऑर्डर के हर चरण (पैक भइल, रवाना भइल, डिलीवरी खातिर निकलल, अउर सामान पहुँच गेल) के टाइमस्टैम्प।",
          "ऑर्डर नंबर अउर ओकरा पूरा करे वाला डिलीवरी पार्टनर के आईडी के विवरण।",
          "दुआर पर कइल गइल नकद जमा के रकम अउर ओटीपी मिलान के टाइमस्टैम्प।"
        ]
      },
      "doorstep-cash": {
        title: "4. दुआर पर सत्यापन डेटा प्रोसेसिंग",
        content: "दुआर पर होवे वाला हिसाब खातिर ऐप में खास नियम बा:",
        sub1: "4.1 सीओडी नकद वसूली के जाँच",
        text1: "कैश ऑन डिलीवरी (सीओडी) खातिर, डिलीवरी पार्टनर द्वारा ऐप में डालल गइल नकद के रकम के मिलान बिल के रकम से कइल जाला। ई जानकारी हमेशा खातिर ऑर्डर रिकॉर्ड में दर्ज हो जाला।",
        sub2: "4.2 ओटीपी हैंडशेक लॉग",
        text2: "डिलीवरी पूरा करे खातिर, सिस्टम से ग्राहक के ईमेल पर एगो 6-अंक के ओटीपी कोड भेजल जाला। पार्टनर ई कोड डाल के डिलीवरी पूरा करेला, जौन सर्वर पर वेरिफाई होला।"
      },
      reconciliation: {
        title: "5. हिसाब अउर नकद निपटान",
        content: "काम के शिफ्ट खत्म भइला पर हमनी के पूरा हिसाब के जाँच करिला:",
        points: [
          "अपेक्षित वसूली के रकम के तुलना पार्टनर द्वारा जमा कइल गइल नकद से कइल जाला।",
          "कमी चाहे बेसी पैसा के गड़बड़ी के प्रोग्राम से ऑडिट टेबल में दर्ज कइल जाला।",
          "हिसाब के मिलान खातिर डिपो मैनेजर के एडमिन पासवर्ड डाल के लॉग लॉक करे के होई।"
        ]
      },
      "financial-payouts": {
        title: "6. बैंक खाता अउर रिफंड",
        content: "हमनी के शिकायत टिकट अउर पार्टनर के भुगतान खातिर वित्तीय जानकारी प्रोसेस करिला:",
        text: "पार्टनर द्वारा जमा कइल गइल बैंक खाता नंबर अउर आईएफएससी कोड सुरक्षित रखल जाला अउर एडमिन के मंजूरी के बाद ही इस्तेमाल होला। कवनो भी गड़बड़ी से बचे खातिर कूपन अउर रिफंड के इतिहास के जाँच कइल जाला।"
      },
      integrations: {
        title: "7. डेटा शेयरिंग अउर तीसरा पक्ष",
        content: "हमनी के कवनो भी हाल में रउआ निजी डेटा के बेचे चाहे भाड़ा पर ना देइब। हमनी के सिर्फ जरूरी सर्विस खातिर ही डेटा शेयर करिला जइसे:",
        points: [
          "क्लाउड स्टोरेज अउर डेटाबेस: सभ डेटा क्लाउड सर्वर पर सुरक्षित बा जेकरा में कवनो दूसरा कस्टूमर रउआ जानकारी ना देख सके।",
          "ईमेल सर्विस: इनवॉइस, कूपन अउर ओटीपी कोड भेजे खातिर सुरक्षित मेल सर्वर के इस्तेमाल होला।",
          "पेमेंट गेटवे: ऑनलाइन भुगतान के काम पीसीआई-अनुपालित पेमेंट प्रोसेसर द्वारा कइल जाला। रउआ बैंक के जानकारी हमनी के सर्वर पर सुरक्षित ना कइल जाला।"
        ]
      },
      "security-rls": {
        title: "8. डेटा सुरक्षा अउर RLS",
        content: "हमनी के रउआ डेटा के सुरक्षित रखे खातिर कड़ा इंतजाम कइले बानी:",
        sub1: "8.1 रो-लेवल डेटाबेस सुरक्षा (RLS)",
        text1: "हमनी के डेटाबेस में RLS नियम लागू बा। कवनो भी ग्राहक सिर्फ आपन ही ऑर्डर देख सकेला। पार्टनर सिर्फ ओही ऑर्डर के देख सकेला जौन ओकरा रूट में अलॉट भइल बा।",
        sub2: "8.2 डेटा एन्क्रिप्शन",
        text2: "डेटा के आवे-जाए के समय अउर सर्वर पर रखे के समय एन्क्रिप्ट कइल जाला। डेटाबेस के खास पासवर्ड सिर्फ बैकएंड सर्वर पर सुरक्षित रहेला, कवनो ब्राउज़र में ना देखावल जाला।"
      },
      "user-rights": {
        title: "9. रउआ अधिकार अउर नियंत्रण",
        content: "रजिस्टर ग्राहक अउर पार्टनर लोगन के पूरा अधिकार बा:",
        points: [
          "अपन बिल अउर डिलीवरी रिकॉर्ड के कॉपी मांग सके बानी।",
          "अपन दुकान के पता अउर नाम के डैशबोर्ड से सुधार सके बानी।",
          "खाता बंद कइला पर, टैक्स अउर ऑडिट नियम के छोड़ के सभ निजी डेटा सर्वर से हटा देवल जाई।"
        ]
      },
      "contact-info": {
        title: "10. कानूनी संपर्क जानकारी",
        content: "कवनो शिकायत, जानकारी चाहे डेटा हटावे खातिर हमसे संपर्क करीं:",
        address: [
          "आशीर्वाद एंटरप्राइजेज प्राइवेसी डेस्क",
          "बिहार, भारत",
          "ईमेल: ashirwadenterprisesbihar@gmail.com",
          "मदद: 24/7 चालू"
        ]
      }
    }
  },
  mai: {
    heroTitle: "गोपनीयता नीति",
    heroSub: "ग्राहक खाता, डिलीवरी रूटिंग आ वित्तीय हिसाब-किताबक ऑडिट लेल बी2बी डेटा सुरक्षा निर्देश।",
    legalFramework: "🔒 डेटा गोपनीयताक नियम",
    lastUpdated: "अंतिम अद्यतन: 7 जुलाई, 2026",
    sectionsTitle: "विभाग",
    goBack: "← वापस जाउ",
    sections: {
      introduction: {
        title: "1. परिचय",
        content: `आशीर्वाद एंटरप्राइजेज ("हमार", "हमर", चाहे "हमरा") में अहाँ सभक स्वागत अछि। हम एकटा अधिकृत व्यावसायिक पेप्सिको वितरक छी। ई गोपनीयता नीति बताबैत अछि जे हम बी2बी ग्राहक, डिलीवरी पार्टनर आ एडमिन लोकनिक डेटा कोना सुरक्षित रखैत छी। खाता बनौला, ऑर्डर देला अथवा हमर वेबसाइटक उपयोग कइला सं अहाँ एह नियम सभ सं सहमत छी।`
      },
      "data-collect": {
        title: "2. जानकारी जे हम जमा करैत छी",
        content: "हम सीधे अहाँ सं, वेबसाइटक उपयोग सं आटोमेटिक रूप सं, आ डिलीवरीक समय जानकारी जमा करैत छी:",
        sub1: "2.1 बी2बी खाता पंजीकरण डेटा",
        text1: "हम कंपनीक नाम, व्यापारक कागजात, संपर्क कएनिहारक नाम, ईमेल पता आ फोन नंबर जमा करैत छी। एह डेटाक उपयोग एडमिन खाता जाँचि कए चालू करबाक लेल करैत छथि।",
        sub2: "2.2 डिलीवरीक पता",
        text2: "हम अहाँक दुकानक पता, पिनकोड आ जिलाक जानकारी सुरक्षित रखैत छी। ई जानकारी डिलीवरी पार्टनरक ऐप में रूट मैप लेल देखाओल जाएत अछि।"
      },
      "logistics-logs": {
        title: "3. डिलीवरी आ रसदक डेटा",
        content: "डिलीवरीक काज आ पार्टनरक परफॉर्मेंस ट्रैक करबाक लेल, हमर सिस्टम में लॉग जमा कएल जाएत अछि:",
        points: [
          "ऑर्डरक प्रत्येक चरण (पैक भेल, रवाना भेल, डिलीवरी लेल बाहर, आ सामान पहुँचल) क टाइमस्टैम्प।",
          "ऑर्डर नंबर आ ओकरा पूरा कएनिहार डिलीवरी पार्टनरक आईडीक विवरण।",
          "दुआरि पर कएल गेल नकद जमाक रकम आ ओटीपी मिलानक टाइमस्टैम्प।"
        ]
      },
      "doorstep-cash": {
        title: "4. दुआरि पर सत्यापन डेटा प्रोसेसिंग",
        content: "दुआरि पर होबए वाला हिसाब लेल ऐप में खास नियम अछि:",
        sub1: "4.1 सीओडी नकद वसूलीक जाँच",
        text1: "कैश ऑन डिलीवरी (सीओडी) लेल, डिलीवरी पार्टनर द्वारा ऐप में दर्ज कएल गेल नकदक रकमक मिलान बिलक रकम सं कएल जाएत अछि। ई जानकारी हमेशा लेल ऑर्डर रिकॉर्ड में दर्ज भ जाएत अछि।",
        sub2: "4.2 ओटीपी हैंडशेक लॉग",
        text2: "डिलीवरी पूरा करबाक लेल, सिस्टम सं ग्राहकक ईमेल पर एकटा ६-अंकक ओटीपी कोड पठाओल जाएत अछि। पार्टनर ई कोड दर्ज कए डिलीवरी पूरा करैत छथि, जे सर्वर पर वेरिफाई होइत अछि।"
      },
      reconciliation: {
        title: "5. हिसाब आ नकद निपटान",
        content: "काजक शिफ्ट खत्म भेला पर हम पूरा हिसाबक जाँच करैत छी:",
        points: [
          "अपेक्षित वसूलीक रकमक तुलना पार्टनर द्वारा जमा कएल गेल नकद सं कएल जाएत अछि।",
          "कमी अथवा बेसी पैसक गड़बड़ी के प्रोग्राम सं ऑडिट टेबल में दर्ज कएल जाएत अछि।",
          "हिसाबक मिलान लेल डिपो मैनेजर के एडमिन पासवर्ड दर्ज कए लॉग लॉक करबाक होई।"
        ]
      },
      "financial-payouts": {
        title: "6. बैंक खाता आ रिफंड",
        content: "हम शिकायत टिकट आ पार्टनरक भुगतान लेल वित्तीय जानकारी प्रोसेस करैत छी:",
        text: "पार्टनर द्वारा जमा कएल गेल बैंक खाता नंबर आ आईएफएससी कोड सुरक्षित रखल जाएत अछि आ एडमिनक मंजूरीक बाद ही उपयोग होइत अछि। कवनो गड़बड़ी सं बचबाक लेल कूपन आ रिफंडक इतिहासक जाँच कएल जाएत अछि।"
      },
      integrations: {
        title: "7. डेटा शेयरिंग आ तेसर पक्ष",
        content: "हम कवनो हाल में अहाँक निजी डेटा के बेचब वा भाड़ा पर नहि देब। हम केवल जरूरी काज लेल ही डेटा शेयर करैत छी जेना:",
        points: [
          "क्लाउड स्टोरेज आ डेटाबेस: सभ डेटा क्लाउड सर्वर पर सुरक्षित अछि जेकरा में कवनो दोसर कस्टूमर अहाँक जानकारी नहि देख सकैत अछि।",
          "ईमेल सर्विस: इनवॉइस, कूपन आ ओटीपी कोड पठेबाक लेल सुरक्षित मेल सर्वरक उपयोग होइत अछि।",
          "पेमेंट गेटवे: ऑनलाइन भुगतानक काज पीसीआई-अनुपालित पेमेंट प्रोसेसर द्वारा कएल जाएत अछि। अहाँक बैंकक जानकारी हमर सर्वर पर सुरक्षित नहि कएल जाएत अछि।"
        ]
      },
      "security-rls": {
        title: "8. डेटा सुरक्षा आ RLS",
        content: "हम अहाँक डेटा के सुरक्षित रखबाक लेल कड़ा प्रबंध कएने छी:",
        sub1: "8.1 रो-लेवल डेटाबेस सुरक्षा (RLS)",
        text1: "हमर डेटाबेस में RLS नियम लागू अछि। कवनो ग्राहक केवल अपनहि ऑर्डर देख सकैत छथि। पार्टनर केवल ओही ऑर्डर के देख सकैत छथि जे ओकर रूट में अलॉट भेल अछि।",
        sub2: "8.2 डेटा एन्क्रिप्शन",
        text2: "डेटाक आबए-जाए काल आ सर्वर पर रखबाक काल एन्क्रिप्ट कएल जाएत अछि। डेटाबेसक खास पासवर्ड केवल बैकएंड सर्वर पर सुरक्षित रहैत अछि, कवनो ब्राउज़र में देखाओल नहि जाएत अछि।"
      },
      "user-rights": {
        title: "9. अहाँक अधिकार आ नियंत्रण",
        content: "रजिस्टर ग्राहक आ पार्टनर लोकनिकेँ पूरा अधिकार अछि:",
        points: [
          "अपन बिल आ डिलीवरी रिकॉर्डक कॉपी मांगि सकैत छी।",
          "अपन दुकानक पता आ नामक डैशबोर्ड सं सुधारि सकैत छी।",
          "खाता बंद कइला पर, टैक्स आ ऑडिट नियम के छोड़ि सभ निजी डेटा सर्वर सं हटा देल जाएत।"
        ]
      },
      "contact-info": {
        title: "10. कानूनी संपर्क जानकारी",
        content: "कवनो शिकायत, जानकारी चाहे डेटा हटेबाक लेल हमसे संपर्क करू:",
        address: [
          "आशीर्वाद एंटरप्राइजेज प्राइवेसी डेस्क",
          "बिहार, भारत",
          "ईमेल: ashirwadenterprisesbihar@gmail.com",
          "सहायता: २४/७ उपलब्ध"
        ]
      }
    }
  },
  mag: {
    heroTitle: "गोपनीयता नीति",
    heroSub: "ग्राहक खाता, डिलीवरी रूटिंग अउर वित्तीय हिसाब-किताब के ऑडिट खातिर बी2बी डेटा सुरक्षा निर्देश।",
    legalFramework: "🔒 डेटा गोपनीयता के नियम",
    lastUpdated: "आखिरी अपडेट: 7 जुलाई, 2026",
    sectionsTitle: "विभाग",
    goBack: "← वापस जाहू",
    sections: {
      introduction: {
        title: "1. परिचय",
        content: `आशीर्वाद एंटरप्राइजेज ("हमनी के", "हमार", चाहे "हमरा के") में रउआ सब के स्वागत होवउ ह। हमनी के एगो अधिकृत व्यावसायिक पेप्सिको वितरक हियउ। ई गोपनीयता नीति बतावे ह कि हमनी के बी2बी ग्राहक, डिलीवरी पार्टनर अउर एडमिन लोगन के डेटा कइसे सुरक्षित रखै हियउ। खाता बनावला, ऑर्डर देवेला चाहे हमनी के वेबसाइट के इस्तेमाल करला से रउआ एह नियमों से सहमत हियउ।`
      },
      "data-collect": {
        title: "2. जानकारी जौन हमनी के जमा करै हियउ",
        content: "हमनी के सीधे रउआ से, वेबसाइट के इस्तेमाल से आटोमेटिक रूप से, अउर डिलीवरी के समय जानकारी जमा करै हियउ:",
        sub1: "2.1 बी2बी खाता रजिस्ट्रेशन डेटा",
        text1: "हमनी के कंपनी के नाम, व्यापार के कागजात, संपर्क करे वाला के नाम, ईमेल पता अउर फोन नंबर जमा करै हियउ। एह डेटा के इस्तेमाल एडमिन खाता चेक कर के चालू करे खातिर करे हथुन।",
        sub2: "2.2 डिलीवरी के पता",
        text2: "हमनी के रउआ दुकान के पता, पिनकोड अउर जिला के जानकारी सुरक्षित रखै हियउ। ई जानकारी डिलीवरी पार्टनर के ऐप में रूट मैप खातिर देखावल जावे ह।"
      },
      "logistics-logs": {
        title: "3. डिलीवरी अउर रसद के डेटा",
        content: "डिलीवरी के काम अउर पार्टनर के परफॉर्मेंस ट्रैक करे खातिर, हमनी के सिस्टम में लॉग जमा करल जावे ह:",
        points: [
          "ऑर्डर के हर चरण (पैक भेल, रवाना भेल, डिलीवरी खातिर निकलल, अउर सामान पहुँच गेल) के टाइमस्टैम्प।",
          "ऑर्डर नंबर अउर ओकरा पूरा करे वाला डिलीवरी पार्टनर के आईडी के विवरण।",
          "दुआर पर करल गेल नकद जमा के रकम अउर ओटीपी मिलान के टाइमस्टैम्प।"
        ]
      },
      "doorstep-cash": {
        title: "4. दुआर पर सत्यापन डेटा प्रोसेसिंग",
        content: "दुआर पर होवे वाला हिसाब खातिर ऐप में खास नियम ह:",
        sub1: "4.1 सीओडी नकद वसूली के जाँच",
        text1: "कैश ऑन डिलीवरी (सीओडी) खातिर, डिलीवरी पार्टनर द्वारा ऐप में डालल गेल नकद के रकम के मिलान बिल के रकम से करल जावे ह। ई जानकारी हमेशा खातिर ऑर्डर रिकॉर्ड में दर्ज हो जावे ह।",
        sub2: "4.2 ओटीपी हैंडशेक लॉग",
        text2: "डिलीवरी पूरा करे खातिर, सिस्टम से ग्राहक के ईमेल पर एगो 6-अंक के ओटीपी कोड भेजल जावे ह। पार्टनर ई कोड डाल के डिलीवरी पूरा करे ह, जौन सर्वर पर वेरिफाई होवे ह।"
      },
      reconciliation: {
        title: "5. हिसाब अउर नकद निपटान",
        content: "काम के शिफ्ट खत्म भेला पर हमनी के पूरा हिसाब के जाँच करै हियउ:",
        points: [
          "अपेक्षित वसूली के रकम के तुलना पार्टनर द्वारा जमा करल गेल नकद से करल जावे ह।",
          "कमी चाहे बेसी पैसा के गड़बड़ी के प्रोग्राम से ऑडिट टेबल में दर्ज करल जावे ह।",
          "हिसाब के मिलान खातिर डिपो मैनेजर के एडमिन पासवर्ड डाल के लॉग लॉक करे के होई।"
        ]
      },
      "financial-payouts": {
        title: "6. बैंक खाता अउर रिफंड",
        content: "हमनी के शिकायत टिकट अउर पार्टनर के भुगतान खातिर वित्तीय जानकारी प्रोसेस करै हियउ:",
        text: "पार्टनर द्वारा जमा करल गेल बैंक खाता नंबर अउर आईएफएससी कोड सुरक्षित रखल जावे ह अउर एडमिन के मंजूरी के बाद ही इस्तेमाल होवे ह। कवनो भी गड़बड़ी से बचे खातिर कूपन अउर रिफंड के इतिहास के जाँच करल जावे ह।"
      },
      integrations: {
        title: "7. डेटा शेयरिंग अउर तीसरा पक्ष",
        content: "हमनी के कवनो भी हाल में रउआ निजी डेटा के बेचे चाहे भाड़ा पर ना देबो। हमनी के सिर्फ जरूरी सर्विस खातिर ही डेटा शेयर करै हियउ जइसे:",
        points: [
          "क्लाउड स्टोरेज अउर डेटाबेस: सभ डेटा क्लाउड सर्वर पर सुरक्षित ह जेकरा में कवनो दूसरा कस्टूमर रउआ जानकारी ना देख सके ह।",
          "ईमेल सर्विस: इनवॉइस, कूपन अउर ओटीपी कोड भेजे खातिर सुरक्षित मेल सर्वर के इस्तेमाल होवे ह।",
          "पेमेंट गेटवे: ऑनलाइन भुगतान के काम पीसीआई-अनुपालित पेमेंट प्रोसेसर द्वारा करल जावे ह। रउआ बैंक के जानकारी हमनी के सर्वर पर सुरक्षित ना करल जावे ह।"
        ]
      },
      "security-rls": {
        title: "8. डेटा सुरक्षा अउर RLS",
        content: "हमनी के रउआ डेटा के सुरक्षित रखे खातिर कड़ा इंतजाम करले हियउ:",
        sub1: "8.1 रो-लेवल डेटाबेस सुरक्षा (RLS)",
        text1: "हमनी के डेटाबेस में RLS नियम लागू ह। कवनो भी ग्राहक सिर्फ आपन ही ऑर्डर देख सके ह। पार्टनर सिर्फ ओही ऑर्डर के देख सके ह जौन ओकरा रूट में अलॉट भेल ह।",
        sub2: "8.2 डेटा एन्क्रिप्शन",
        text2: "डेटा के आवे-जाए के समय अउर सर्वर पर रखे के समय एन्क्रिप्ट करल जावे ह। डेटाबेस के खास पासवर्ड सिर्फ बैकएंड सर्वर पर सुरक्षित रहे ह, कवनो ब्राउज़र में ना देखावल जावे ह।"
      },
      "user-rights": {
        title: "9. रउआ अधिकार अउर नियंत्रण",
        content: "रजिस्टर ग्राहक अउर पार्टनर लोगन के पूरा अधिकार ह:",
        points: [
          "अपन बिल अउर डिलीवरी रिकॉर्ड के कॉपी मांग सके हियउ।",
          "अपन दुकान के पता अउर नाम के डैशबोर्ड से सुधार सके हियउ।",
          "खाता बंद करला पर, टैक्स अउर ऑडिट नियम के छोड़ के सभ निजी डेटा सर्वर से हटा देवल जइतई।"
        ]
      },
      "contact-info": {
        title: "10. कानूनी संपर्क जानकारी",
        content: "कवनो शिकायत, जानकारी चाहे डेटा हटावे खातिर हमसे संपर्क करू:",
        address: [
          "आशीर्वाद एंटरप्राइजेज प्राइवेसी डेस्क",
          "बिहार, भारत",
          "ईमेल: ashirwadenterprisesbihar@gmail.com",
          "मदद: 24/7 चालू"
        ]
      }
    }
  }
};
