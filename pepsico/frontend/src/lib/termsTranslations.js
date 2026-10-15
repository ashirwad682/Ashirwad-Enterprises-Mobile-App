function getDistributorTitle() {
  try {
    return localStorage.getItem('app_distributor_title') || 'PepsiCo Distributor';
  } catch (_) {
    return 'PepsiCo Distributor';
  }
}

export const termsTranslations = {
  en: {
    heroTitle: "Terms & Conditions",
    heroSub: "Official B2B commercial agreement covering wholesale catalog ordering, Checkout COD policies, slab pricing, doorstep OTP handshakes, returns, and depot route settlements.",
    legalFramework: "📜 Official Commercial Operations Framework",
    lastUpdated: "Last Updated: August 20, 2026",
    sectionsTitle: "Table of Contents",
    searchPlaceholder: "Search terms, checkout policies, COD rules...",
    goBack: "← Back to Store",
    printText: "🖨️ Print Agreement",
    acceptanceNotice: "By creating an account, browsing catalogs, or placing orders through this Platform, you acknowledge that you have read, understood, and agreed to adhere to all terms, policies, and operational standards herein.",
    sections: {
      agreement: {
        title: "1. Agreement to Terms & Commercial Scope",
        get content() {
          return `By accessing, registering with, or placing commercial orders through the Ashirwad Enterprises distribution management portal ("Platform"), you enter into a legally binding contract with Ashirwad Enterprises ("Company," "we," "us," or "our"), an Authorized ${getDistributorTitle()} operating across designated territories in Bihar, India. These Terms govern all commercial catalog transactions, retailer registrations, checkout policies, delivery routing protocols, credit arrangements, and dispute resolutions. If you do not agree to these Terms in full, you must not use or access this Platform.`;
        }
      },
      "b2b-registration": {
        title: "2. Business Registration, KYC & Account Approval",
        content: `Commercial purchasing privileges are strictly reserved for verified retail businesses, institutional buyers, and authorized merchants.`,
        sub1: "2.1 Mandatory Email & OTP Verification",
        text1: "Every account registrant must provide a valid commercial email address and successfully complete a two-step 6-digit One-Time Password (OTP) verification before accessing account dashboards.",
        sub2: "2.2 Administrative Review & Verification Lock",
        text2: "All newly created accounts are placed in an unverified state (is_verified = false). Wholesale commercial ordering and discounted pricing are locked until our depot administration audits business credentials (GSTIN / Trade License / Shop Establishment proof) and manually activates the account within 24–48 hours.",
        sub3: "2.3 Single Business Entity Rule",
        text3: "Each retail establishment is permitted a single primary commercial account. Creating duplicate accounts with identical GSTIN or contact credentials to bypass order limits is strictly prohibited."
      },
      "ordering-pricing": {
        title: "3. Wholesale Catalog, Slab Pricing & Minimum Orders",
        content: `All catalog prices are listed in Indian Rupees (INR) and are subject to commercial volume tiers and applicable statutory GST.`,
        sub1: "3.1 Automated Volume-Based Slab Pricing",
        text1: "Wholesale unit prices dynamically decrease as order quantities reach predetermined crate/case tiers. Slabs are calculated and applied automatically at cart checkout.",
        sub2: "3.2 Promotional Coupons, Vouchers & Wallet Deductions",
        text2: "Promotional vouchers and coupons are subject to individual expiry dates, minimum purchase thresholds, and single-use rules. Digital wallet balances can be partially redeemed at checkout; promotional cashback wallet credits cannot be encashed or transferred to third-party bank accounts.",
        sub3: "3.3 Minimum Order Quantities (MOQ)",
        text3: "To optimize route logistics, wholesale orders may be subject to minimum crate thresholds or minimum invoice amounts depending on delivery zone classification."
      },
      "checkout-cod-policy": {
        title: "4. Checkout Policies & Mandatory Cash on Delivery (COD) Rules",
        content: `Orders confirmed at checkout are legally binding purchase orders subject to strict fulfillment and payment rules:`,
        sub1: "4.1 Mandatory COD Acknowledgment & Permanent Account Blacklisting",
        text1: "When selecting Cash on Delivery (COD) at checkout, the retailer must explicitly acknowledge the COD policy checkbox. Failure to provide exact payment upon vehicle arrival at the doorstep will result in immediate and permanent account suspension. Blacklisted entities will be permanently banned from re-registering under the same name, phone number, email, or GSTIN.",
        sub2: "4.2 Stock Validation at Checkout",
        text2: "Checkout dynamically verifies real-time depot inventory. Orders containing items exceeding available warehouse stock will prompt a cart quantity adjustment before final submission.",
        sub3: "4.3 Order Cancellation Cutoff",
        text3: "Customers may cancel orders via their dashboard only while the order status remains in the 'Packed' or 'Pending Dispatch' state. Once an order is marked as 'Dispatched' or 'Out for Delivery', cancellation is strictly disabled."
      },
      "payments-billing": {
        title: "5. Payments, Credit Terms & GST Invoicing",
        content: `We support multiple secure payment instruments designed for transparent commercial auditing:`,
        sub1: "5.1 Payment Instruments",
        text1: "Customers may settle orders via Prepaid Digital Channels (UPI, Net Banking, Debit/Credit Cards processed via Razorpay) or Cash on Delivery (COD) at the doorstep.",
        sub2: "5.2 Statutory GST E-Invoicing",
        text2: "Every fulfilled order is accompanied by a compliant GST Tax Invoice containing our distributor GSTIN, customer GSTIN (where provided), HSN product codes, and tax breakdown (CGST + SGST / IGST). Invoices are delivered electronically to the customer's registered email.",
        sub3: "5.3 Commercial Credit Arrangements",
        text3: "Credit terms, where extended to long-standing retail partners, require a signed Credit Agreement, credit limit adherence, and weekly route settlement schedules. Overdue balances incur late settlement interest."
      },
      "delivery-lifecycle": {
        title: "6. 4-Stage Fulfillment & Live Route Tracking",
        content: `Orders transition through an auditable 4-stage logistics pipeline with real-time status updates:`,
        stages: [
          { title: "1. Packed 📦", text: "Goods are verified, crate-assembled, batch-logged, and invoiced at the depot warehouse." },
          { title: "2. Dispatched 🚚", text: "Consignment is assigned to an authorized delivery partner, loaded on route vehicles, and scheduled for dispatch." },
          { title: "3. Out for Delivery 🛵", text: "Delivery partner initiates route navigation. Customer receives real-time GPS tracking link and delivery OTP." },
          { title: "4. Delivered 🎉", text: "Physical goods inspected, exact payment validated, and doorstep OTP handshake completed." }
        ]
      },
      "doorstep-validation": {
        title: "7. Doorstep Cash Validation & Collection Audit",
        content: `To eliminate payment shortfalls and protect route personnel, the delivery mobile application enforces strict cash collection controls:`,
        sub1: "7.1 COD Exact Collection Lock",
        text1: "For COD consignments, delivery partners are prohibited from completing delivery until the exact collected cash amount is counted and entered into the system. The delivery app matches this against the invoice balance in real-time.",
        sub2: "7.2 Prepaid Orders",
        text2: "Orders pre-paid via online gateways bypass physical cash collection and transition directly to the OTP delivery handshake screen."
      },
      "otp-handshake": {
        title: "8. Secure 6-Digit Doorstep OTP Handshake",
        content: `Physical delivery handoff is authenticated through a cryptographically generated 6-digit One-Time Password:`,
        points: [
          "A unique 6-digit delivery OTP is generated upon route dispatch and transmitted exclusively to the customer's registered email address and SMS.",
          "The customer must verify the condition and quantity of crates before verbally providing the OTP to the delivery associate.",
          "Entry and verification of the correct OTP on the delivery application marks the legal transfer of goods and timestamps completion on the central server.",
          "Delivery associates are strictly forbidden from demanding the OTP prior to physical crate unloading and inspection."
        ]
      },
      "returns-damages": {
        title: "9. Returns, Damaged Goods & Expiry Protocol",
        content: `Given the perishable nature of carbonated beverages, juices, and packaged snacks:`,
        sub1: "9.1 Immediate Doorstep Rejection",
        text1: "If bottles, cans, or snack cartons exhibit physical damage, leakage, or seal tampering upon arrival, the retailer must point this out to the delivery partner immediately and refuse damaged units prior to OTP verification.",
        sub2: "9.2 Defect Reporting Window",
        text2: "Any batch defects or manufacturing anomalies discovered post-delivery must be logged via a support ticket within 24 hours of delivery, accompanied by clear photographic evidence and batch code details.",
        sub3: "9.3 Credit Notes & Replacements",
        text3: "Approved returns will be resolved via replacement stock on the subsequent route cycle or credited to the retailer's digital ledger through an official Credit Note."
      },
      "cash-reconciliation": {
        title: "10. Depot Cash Reconciliation & Route Settlements",
        content: `At the conclusion of each logistics shift, all route collections undergo mandatory depot audit:`,
        sub1: "10.1 Collection Reconciliation",
        text1: "Physical currency returned by delivery associates is reconciled against digital order ledgers. The system computes variances according to the formula:",
        equation: "Discrepancy Amount = Physical Cash Returned - Sum of Invoiced COD Collections",
        sub2: "10.2 Discrepancy Logging & Security Override",
        text2: "Any cash discrepancy (shortage or excess) triggers a mandatory security log requiring senior depot manager authorization and admin password override to settle route ledgers."
      },
      "support-disputes": {
        title: "11. Support Helpdesk, Disputes & Arbitration",
        content: `We maintain dedicated support channels for swift commercial query resolution:`,
        points: [
          "Retailers can submit support tickets through the online dashboard for billing, delivery delays, or quality claims.",
          "Real-time operational assistance is accessible via the integrated Support Chat module during depot operating hours (8:00 AM – 8:00 PM IST).",
          "Unresolved disputes shall be subject to amicable mutual negotiation within 15 business days, failing which legal proceedings shall be subject to the exclusive jurisdiction of the courts in Bihar, India."
        ]
      },
      "ip-trademarks": {
        title: "12. Intellectual Property & Brand Trademarks",
        content: `All beverage and snack brand trademarks—including Pepsi, 7UP, Mirinda, Mountain Dew, Lay's, Kurkure, Tropicana, Sting, Gatorade, Doritos, and Aquafina—are the registered intellectual property of PepsiCo, Inc. and its affiliated entities. Ashirwad Enterprises distributes these products under authorized distributor agreements. No user may reproduce, modify, or misrepresent brand assets without prior written consent.`
      },
      liability: {
        title: "13. Limitations of Liability & Force Majeure",
        content: `Ashirwad Enterprises shall not be liable for delayed dispatches or service interruptions caused by events beyond our reasonable control (Force Majeure), including extreme weather events, regional road blockades, telecommunication outages, municipal restrictions, or state-wide transit strikes. Our total liability for any claim shall not exceed the invoice value of the affected order.`
      },
      contact: {
        title: "14. Official Contact & Commercial Escalation",
        content: `For legal inquiries, commercial partnership questions, GST invoice re-issuances, or distributor disputes, please contact our administrative desk:`,
        get address() {
          return [
            `Ashirwad Enterprises — Authorized ${getDistributorTitle()}`,
            "Depot & Logistics Operations Hub",
            "Bihar, India",
            "Email: ashirwadenterprisesbihar@gmail.com",
            "Helpline: +91 Operations Desk (Available Mon–Sat, 8:00 AM – 8:00 PM IST)"
          ];
        }
      }
    }
  },
  hi: {
    heroTitle: "नियम एवं शर्तें",
    heroSub: "ऑर्डर करने, स्लैब छूट, वितरण सत्यापन मार्गों और मार्ग निपटान के लिए बी2बी वितरक नीति दिशानिर्देश।",
    legalFramework: "📜 कानूनी संचालन ढांचा",
    lastUpdated: "अंतिम अद्यतन: 7 जुलाई, 2026",
    sectionsTitle: "अनुभाग",
    goBack: "← वापस जाएँ",
    acceptanceNotice: "इस प्लेटफ़ॉर्म का उपयोग करके, आप स्वीकार करते हैं कि आपने इन नियमों और शर्तों को पढ़ और समझ लिया है और इनका पालन करने के लिए सहमत हैं।",
    sections: {
      agreement: {
        title: "1. शर्तों की स्वीकृति",
        content: `आशीर्वाद एंटरप्राइजेज बी2बी वितरण प्रबंधन प्लेटफ़ॉर्म ("प्लेटफ़ॉर्म") का उपयोग या पंजीकरण करके, आप इन नियमों और शर्तों ("शर्तें") से बाध्य होने के लिए सहमत हैं। यदि आप सहमत नहीं हैं, तो आपको तुरंत हमारी सेवाओं का उपयोग बंद कर देना चाहिए। ये शर्तें आपके और आशीर्वाद एंटरप्राइजेज के बीच एक कानूनी रूप से बाध्यकारी समझौता हैं।`
      },
      "b2b-registration": {
        title: "2. बी2बी पंजीकरण और स्वीकृति प्रक्रिया",
        content: `बी2बी कैटलॉग ऑर्डरिंग सिस्टम का उपयोग करने के लिए, ग्राहकों को आधिकारिक पंजीकरण प्रक्रिया पूरी करनी होगी:`,
        sub1: "2.1 ईमेल और ओटीपी सत्यापन",
        text1: "पंजीकरणकर्ताओं को एक वैध व्यावसायिक ईमेल पता प्रदान करना होगा। पहुंच के लिए ईमेल पर भेजे गए 6-अंकीय वन-टाइम पासवर्ड (ओटीपी) के सत्यापन की आवश्यकता होती है।",
        sub2: "2.2 प्रशासक द्वारा मैन्युअल स्वीकृति",
        text2: "पंजीकरण के बाद सभी उपयोगकर्ता खाते असत्यापित और लॉक रहते हैं। व्यावसायिक ऑर्डर देने की सुविधा तब तक अक्षम रहती है जब तक कि डिपो प्रशासक व्यावसायिक क्रेडेंशियल का सत्यापन नहीं कर लेते और मैन्युअल रूप से खाता स्थिति को स्वीकृत (is_verified = true) नहीं कर देते।"
      },
      "ordering-pricing": {
        title: "3. मूल्य निर्धारण, कूपन और स्लैब छूट",
        content: `कैटलॉग के माध्यम से दिए गए ऑर्डर निम्नलिखित थोक शर्तों से बाध्य हैं:`,
        sub1: "3.1 वॉल्यूम-आधारित स्लैब मूल्य निर्धारण",
        text1: "थोक मूल्य निर्धारण स्वचालित रूप से खरीद मात्रा के अनुसार समायोजित हो जाता है। उत्पादों को स्लैब कॉन्फ़िगरेशन द्वारा वर्गीकृत किया गया है; उच्च मात्रा सीमा तक पहुंचने पर चेकआउट के समय इकाई लागत गतिशील रूप से कम हो जाती है।",
        sub2: "3.2 कूपन का उपयोग",
        text2: "चेकआउट के समय अधिकृत प्रोमो कूपन लागू किए जा सकते हैं। कूपन सत्यापन और छूट आवंटन का ऑडिट किया जाता है; अनधिकृत रूप से कूपन को एक साथ मिलाना सख्त वर्जित है।"
      },
      "delivery-lifecycle": {
        title: "4. 4-चरण वितरण ट्रैकिंग प्रणाली",
        content: `ऑर्डर हमारे संरचित, रीयल-टाइम लॉजिस्टिक्स वर्कफ़्लो के माध्यम से पूरे किए जाते हैं:`,
        stages: [
          { title: "1. पैक किया गया 📦", text: "ऑर्डर पैक, कॉन्फ़िगर और इनवॉइस किया गया है।" },
          { title: "2. प्रेषित किया गया 🚚", text: "प्रशासक वितरण भागीदार और मार्ग आवंटित करता है।" },
          { title: "3. वितरण के लिए बाहर 🛵", text: "भागीदार मार्ग शुरू करता है और जीपीएस ट्रैकिंग लॉक करता।" },
          { title: "4. वितरित किया गया 🎉", text: "ग्राहक के दरवाजे पर हैंडशेक पूरा हुआ।" }
        ]
      },
      "doorstep-validation": {
        title: "5. दरवाजे पर नकद और भुगतान सत्यापन",
        content: `संग्रह ऑडिट को सुरक्षित करने और मार्ग चोरी को रोकने के लिए, डिलीवरी ऐप भुगतान-विशिष्ट सत्यापन पाइपलाइनों को लागू करता है:`,
        sub1: "5.1 कैश ऑन Delivery (सीओडी) संग्रह",
        text1: "सीओडी ऑर्डर के लिए, वितरण भागीदारों को तब तक ओटीपी सत्यापित करने से प्रतिबंधित किया जाता है जब तक कि वे नकद सत्यापन मोड में सटीक इनवॉइस राशि एकत्र और इनपुट नहीं कर लेते। सिस्टम रीयल-टाइम में इनवॉइस राशियों के खिलाफ संग्रह को सत्यापित करता है। केवल मिलान होने पर ही ओटीपी सत्यापन चरण अनलॉक होता है।",
        sub2: "5.2 प्रीपेड ऑर्डर",
        text2: "prepaid लेनदेन (रेज़रपे जैसे ऑनलाइन भुगतान गेटवे के माध्यम से संसाधित) नकद इनपुट को छोड़ देते हैं। मार्ग भागीदार को सीधे ओटीपी सत्यापन स्क्रीन पर निर्देशित किया जाता है।"
      },
      "otp-handshake": {
        title: "6. सुरक्षित ओटीपी हैंडशेक",
        content: `सभी डिलीवरी के लिए 6-अंकीय सुरक्षित वन-टाइम पासवर्ड (ओटीपी) के माध्यम से भौतिक पुष्टि की आवश्यकता होती है:`,
        points: [
          "मार्ग प्रेषण शुरू करने पर ओटीपी कोड स्वचालित रूप से उत्पन्न होते हैं और ग्राहक को ईमेल किए जाते हैं।",
          "ग्राहक को दरवाजे पर वितरण भागीदार को यह कोड मौखिक रूप से प्रदान करना होगा।",
          "वितरण भागीदार सर्वर पर स्थिति लॉग प्रेषित करने के लिए अपने डैशबोर्ड पर ओटीपी इनपुट करता है।",
          "गलत कोड सबमिशन को अस्वीकार कर देते हैं, जिससे ग्राहक अनधिकृत स्थिति परिवर्तनों से सुरक्षित रहता है।"
        ]
      },
      "cash-reconciliation": {
        title: "7. नकद ऑडिट, मार्ग निपटान और विसंगतियां",
        content: `डिपो प्रबंधक प्रत्येक कार्य पाली के अंत में मार्ग संग्रह का ऑडिट और निपटान करते हैं:`,
        sub1: "7.1 संग्रह मिलान",
        text1: "अपेक्षित मार्ग संग्रह की तुलना लौटाए गए भौतिक नकद से की जाती है। विसंगतियों को प्रोग्रामेटिक रूप से कमी या अधिकता के रूप में पहचाना जाता है:",
        equation: "विसंगति = प्राप्त भौतिक नकद - अपेक्षित संग्रह राशि",
        sub2: "7.2 विसंगति लॉगिंग और पासवर्ड ओवरराइड",
        text2: "किसी भी विसंगति के लिए डिपो प्रशासकों को लेनदेन लॉग को ओवरराइड और लॉक करने के लिए सुरक्षा क्रेडेंशियल (एडमिन पासवर्ड) दर्ज करने की आवश्यकता होती है, जिससे एक पूर्ण ऑडिट इतिहास सुनिश्चित होता है।"
      },
      "support-disputes": {
        title: "8. सहायता टिकट और रिफंड संचालन",
        content: `खुदरा विक्रेता वितरण, गुणवत्ता या लेनदेन संबंधी विवादों की रिपोर्ट कर सकते हैं:`,
        points: [
          "डैशबोर्ड समर्थन फ़ॉर्म के माध्यम से समर्थन टिकट जमा करके विवाद उठाए जाने चाहिए।",
          "लाइव सहायता प्रतिनिधि चैट सहायता मॉड्यूल के माध्यम से उपयोगकर्ताओं की सहायता करते हैं।",
          "प्रतिपूर्ति आदेश और भुगतान शुरू करने, ट्रैक करने और लॉग करने के लिए एडमिन की मंजूरी आवश्यक है।"
        ]
      },
      liability: {
        title: "9. देयता की सीमाएं और वारंटी अस्वीकरण",
        content: `प्लेटफ़ॉर्म \"जैसा है\" और \"जैसी उपलब्धता\" के आधार पर प्रदान किया जाता है। आशीर्वाद एंटरप्राइजेज निरंतर, निर्बाध इंटरनेट उपलब्धता की गारंटी नहीं देता है। हम दूरस्थ मार्गों में नेटवर्क आउटेज, ईमेल डिलीवरी में देरी, या ग्राहक ओटीपी क्रेडेंशियल न होने के कारण होने वाली देरी के लिए उत्तरदायी नहीं हैं।`
      },
      contact: {
        title: "10. संपर्क जानकारी",
        content: `बी2बी वितरण नीतियों, इनवॉइसिंग या वितरण भागीदार पंजीकरण से संबंधित प्रश्नों के लिए हमसे संपर्क करें:`,
        address: [
          "आशीर्वाद एंटरप्राइजेज कानूनी कार्यालय",
          "बिहार, भारत",
          "ईमेल: ashirwadenterprisesbihar@gmail.com",
          "सहायता: ऑपरेशन्स डेस्क (24/7 सहायता)"
        ]
      }
    }
  },
  bho: {
    heroTitle: "नियम अउर शर्त",
    heroSub: "ऑर्डर करे, स्लैब छूट, डिलीवरी वेरिफिकेशन रास्ता अउर हिसाब-किताब खातिर बी2बी वितरक नीति के निर्देश।",
    legalFramework: "📜 कानूनी काम-काज के ढांचा",
    lastUpdated: "आखिरी अपडेट: 7 जुलाई, 2026",
    sectionsTitle: "विभाग",
    goBack: "← वापस जाईं",
    acceptanceNotice: "एह प्लेटफ़ॉर्म के इस्तेमाल कइला से ई मानल जाई कि रउआ ई सब नियम अउर शर्त पढ़ अउर समझ लिहनी ह अउर एकरा पालन करे खातिर तैयार बानी।",
    sections: {
      agreement: {
        title: "1. नियमन के मंजूरी",
        content: `आशीर्वाद एंटरप्राइजेज बी2बी वितरण प्रबंधन प्लेटफ़ॉर्म ("प्लेटफ़ॉर्म") के इस्तेमाल चाहे रजिस्ट्रेशन कइला से, रउआ एह नियम अउर शर्त ("शर्त") से बंधे खातिर तैयार बानी। अगर रउआ मंजूर नइखे, त रउआ तुरंत हमार सेवा बंद कर देवे के चाहीं। ई शर्त रउआ अउर आशीर्वाद एंटरप्राइजेज के बीच एगो कानूनी समझौता ह।`
      },
      "b2b-registration": {
        title: "2. बी2बी रजिस्ट्रेशन अउर मंजूरी प्रक्रिया",
        content: `बी2बी कैटलॉग Order के इस्तेमाल करे खातिर, ग्राहक लोगन के रजिस्ट्रेशन प्रक्रिया पूरा करे के होई:`,
        sub1: "2.1 ईमेल अउर ओटीपी सत्यापन",
        text1: "रजिस्ट्रेशन करे वाला के एगो चालू ईमेल पता देवे के होई। पहुँच खातिर ईमेल पर गइल 6-अंक के ओटीपी के सत्यापन जरूरी बा।",
        sub2: "2.2 एडमिन द्वारा हाथ से मंजूरी",
        text2: "रजिस्ट्रेशन के बाद सभ खाता असत्यापित अउर लॉक रहेला। ऑर्डर देवे के सुविधा तब तक बंद रहेला जब तक एडमिन रउआ कागजात देख के खाता चालू (is_verified = true) ना कर देवस।"
      },
      "ordering-pricing": {
        title: "3. दाम, कूपन अउर स्लैब छूट",
        content: `कैटलॉग से कइल सभ ऑर्डर एह थोक शर्त से बंधल बा:`,
        sub1: "3.1 मात्रा के हिसाब से स्लैब दाम",
        text1: "थोक दाम आटोमेटिक रूप से खरीदल गइल माल के मात्रा के हिसाब से तय होला। माल के मात्रा जादे भइला पर चेकआउट के समय दाम कम हो जाई।",
        sub2: "3.2 कूपन के इस्तेमाल",
        text2: "चेकआउट के समय चालू कूपन कोड लगावल जा सकेला। कूपन के जाँच अउर छूट के ऑडिट कइल जाला, गलत तरीका से कूपन के इस्तेमाल सख्त मना बा।"
      },
      "delivery-lifecycle": {
        title: "4. 4-चरण के डिलीवरी ट्रैकिंग सिस्टम",
        content: `ऑर्डर हमनी के तय कइल गइल रीयल-टाइम डिलीवरी सिस्टम से पूरा होला:`,
        stages: [
          { title: "1. पैक भइल 📦", text: "ऑर्डर पैक हो गइल बा अउर बिल बन गइल बा।" },
          { title: "2. रवाना भइल 🚚", text: "एडमिन डिलीवरी पार्टनर अउर रास्ता तय कर देले बानी।" },
          { title: "3. डिलीवरी खातिर निकलल 🛵", text: "पार्टनर रास्ता शुरू कइले बा अउर जीपीएस चालू बा।" },
          { title: "4. डिलीवरी भइल 🎉", text: "ग्राहक के दुआरी पर सामान पहुँच गइल।" }
        ]
      },
      "doorstep-validation": {
        title: "5. दुआर पर नकद अउर भुगतान सत्यापन",
        content: `पैसा के गड़बड़ी रोके अउर चोरी से बचे खातिर, डिलीवरी ऐप में खास नियम बा:`,
        sub1: "5.1 कैश ऑन Delivery (सीओडी) वसूली",
        text1: "सीओडी ऑर्डर खातिर, डिलीवरी पार्टनर तब तक ओटीपी ना डाल सकेला जब तक ऊ ग्राहक से पूरा बिल के पैसा लेके ऐप में ना डाल दी। सिस्टम तुरंत पैसा के मिलान करेला। पैसा सही भइला पर ही ओटीपी वाला स्क्रीन खुली।",
        sub2: "5.2 प्रीपेड ऑर्डर",
        text2: "ऑनलाइन पहले ही पे कइल गइल ऑर्डर में नकद के झंझट ना रहेला। पार्टनर सीधे ओटीपी डाल के डिलीवरी पूरा करेला।"
      },
      "otp-handshake": {
        title: "6. सुरक्षित दुआर पर ओटीपी हैंडशेक",
        content: `सभ डिलीवरी खातिर 6-अंक के ओटीपी कोड के सत्यापन जरूरी बा:`,
        points: [
          "गाड़ी रवाना होते ग्राहक के ईमेल पर ओटीपी कोड आटोमेटिक रूप से चल जाई।",
          "ग्राहक के दुआर पर डिलीवरी पार्टनर के ई कोड बतावे के होई।",
          "पार्टनर ई कोड डाल के सर्वर पर डिलीवरी के जानकारी अपडेट करी।",
          "गलत कोड डालला पर डिलीवरी पूरा ना होई, जेकरा से ग्राहक सुरक्षित रहेला।"
        ]
      },
      "cash-reconciliation": {
        title: "7. नकद जाँच, रूट हिसाब अउर गड़बड़ी",
        content: `डिपो मैनेजर हर शिफ्ट के बाद पूरा दिन के नकद वसूली के हिसाब करे बानी:`,
        sub1: "7.1 वसूली के मिलान",
        text1: "अपेक्षित वसूली के तुलना डिलीवरी पार्टनर द्वारा जमा कइल गइल नकद से होला। कम चाहे बेसी पैसा के गड़बड़ी मानल जाला:",
        equation: "विसंगति = जमा कइल गइल नकद - अपेक्षित वसूली के रकम",
        sub2: "7.2 गड़बड़ी के लॉग अउर पासवर्ड ओवरराइड",
        text2: "कवनो भी गड़बड़ी भइला पर एडमिन पासवर्ड डाल के हिसाब के लॉक करे के होई, जेकरा से पूरा ऑडिट सुरक्षित रहे।"
      },
      "support-disputes": {
        title: "8. शिकायत टिकट अउर रिफंड",
        content: `मददगार शिकायत चाहे रिफंड खातिर आवेदन कर सकेला:`,
        points: [
          "डैशबोर्ड से शिकायत टिकट जमा कइ के विवाद उठावे के होई।",
          "चैट सपोर्ट के जरिये रउआ तुरंत मदद मिल जाई।",
          "पैसा वापसी चाहे रिफंड खातिर एडमिन के मंजूरी जरूरी बा।"
        ]
      },
      liability: {
        title: "9. जिम्मेदारी के सीमा अउर अस्वीकरण",
        content: `ई प्लेटफ़ॉर्म \"जइसन बा\" ओइसने उपलब्ध बा। आशीर्वाद एंटरप्राइजेज इंटरनेट के हमेशा चालू रहे के गारंटी ना देवेला। देहात इलाका में नेटवर्क ना रहे से, ईमेल लेट गइला से चाहे ओटीपी ना बतावे से भइल देरी खातिर हमनी के जिम्मेदार ना होइब।`
      },
      contact: {
        title: "10. संपर्क करे के पता",
        content: `बी2बी वितरण नीति, बिल चाहे रजिस्ट्रेशन खातिर हमसे संपर्क करीं:`,
        address: [
          "आशीर्वाद एंटरप्राइजेज कानूनी दफ्तर",
          "बिहार, भारत",
          "ईमेल: ashirwadenterprisesbihar@gmail.com",
          "मदद: ऑपरेशन्स डेस्क (24/7 चालू)"
        ]
      }
    }
  },
  mai: {
    heroTitle: "नियम आ शर्त",
    heroSub: "ऑर्डर करबाक, स्लैब छूट, वितरण सत्यापन मार्ग आ हिसाब-किताबक लेल बी2बी वितरक नीति निर्देश।",
    legalFramework: "📜 कानूनी संचालनक ढांचा",
    lastUpdated: "अंतिम अद्यतन: 7 जुलाई, 2026",
    sectionsTitle: "खंड",
    goBack: "← वापस जाउ",
    acceptanceNotice: "एह प्लेटफ़ॉर्मक उपयोग कइला सं ई मानल जाएत जे अहाँ ई नियम आ शर्त पढ़ि आ समझि लेलहुँ अछि आ एकर पालन करबाक लेल सहमत छी।",
    sections: {
      agreement: {
        title: "1. नियमक स्वीकृति",
        content: `आशीर्वाद एंटरप्राइजेज बी2बी वितरण प्रबंधन प्लेटफ़ॉर्म ("प्लेटफ़ॉर्म") क उपयोग आ पंजीकरण कइला सं अहाँ एह नियम आ शर्तक ("शर्त") संग बंधबा लेल सहमत छी। यदि अहाँ सहमत नहि छी, त तुरंत हमर सेवा बंद कए देबाक चाही। ई शर्त अहाँक आ आशीर्वाद एंटरप्राइजेजक बीच कानूनी समझौता अछि।`
      },
      "b2b-registration": {
        title: "2. बी2बी पंजीकरण आ मंजूरी प्रक्रिया",
        content: `बी2बी कैटलॉग ऑर्डरक उपयोग करबाक लेल, ग्राहक लोकनि के आधिकारिक पंजीकरण प्रक्रिया पूरा करबाक होई:`,
        sub1: "2.1 ईमेल आ ओटीपी सत्यापन",
        text1: "पंजीकरण करबाक लेल वैध व्यावसायिक ईमेल देबाक होई। ईमेल पर पठायल ६-अंकक ओटीपीक सत्यापन आवश्यक अछि।",
        sub2: "2.2 प्रशासक द्वारा हाथ सं मंजूरी",
        text2: "पंजीकरणक बाद सभ खाता असत्यापित आ लॉक रहैत अछि। व्यावसायिक ऑर्डर देबाक सुविधा तखन धरि बंद रहत जब धरि प्रशासक व्यावसायिक कागजात जाँचि कए खाता स्वीकृत (is_verified = true) नहि कए देत।"
      },
      "ordering-pricing": {
        title: "3. मूल्य निर्धारण, कूपन आ स्लैब छूट",
        content: `कैटलॉगक माध्यम सं देल गेल सभ ऑर्डर थोक शर्तक अधीन अछि:`,
        sub1: "3.1 मात्राक आधार पर स्लैब मूल्य निर्धारण",
        text1: "थोक मूल्य स्वचालित रूप सं खरीदक मात्राक अनुसार समायोजित होइत अछि। बेसी मात्रा रहला पर चेकआउट काल प्रति इकाई दाम कम भ जाएत।",
        sub2: "3.2 कूपनक प्रयोग",
        text2: "चेकआउट काल स्वीकृत कूपन कोडक प्रयोग कएल जा सकैत अछि। कूपनक जाँच आ ऑडिट कएल जाएत अछि, गलत प्रयोग सख्त वर्जित अछि।"
      },
      "delivery-lifecycle": {
        title: "4. 4-चरणक डिलीवरी ट्रैकिंग सिस्टम",
        content: `ऑर्डर हमर रीयल-टाइम लॉजिस्टिक्स वर्कफ़्लोक माध्यम सं पूरा कएल जाएत अछि:`,
        stages: [
          { title: "1. पैक भेल 📦", text: "ऑर्डर पैक भ गेल आ बिल बनि गेल अछि।" },
          { title: "2. रवाना भेल 🚚", text: "प्रशासक डिलीवरी पार्टनर आ रास्ता तय करैत छथि।" },
          { title: "3. डिलीवरी लेल बाहर 🛵", text: "पार्टनर यात्रा शुरू कएने अछि आ जीपीएस चालू अछि।" },
          { title: "4. वितरित भेल 🎉", text: "ग्राहकक दुआरि पर डिलीवरी पूरा भेल।" }
        ]
      },
      "doorstep-validation": {
        title: "5. दुआरि पर नकद आ भुगतान सत्यापन",
        content: `पैसक गड़बड़ी रोकबाक लेल, डिलीवरी ऐप भुगतान-विशिष्ट सत्यापन करैत अछि:`,
        sub1: "5.1 कैश ऑन Delivery (सीओडी) वसूली",
        text1: "सीओडी ऑर्डरक लेल, डिलीवरी पार्टनर तखन धरि ओटीपी सत्यापित नहि कए सकैत अछि जब धरि ओ पूरा बिलक नकद पैस लए ऐप में दर्ज नहि कए देत। सिस्टम रीयल-टाइम में पैसक मिलान करैत अछि। पैस सही भेला पर ही ओटीपी स्क्रीन खुलत।",
        sub2: "5.2 प्रीपेड ऑर्डर",
        text2: "prepaid ऑर्डर (ऑनलाइन भुगतान) में नकदक आवश्यकता नहि होइत अछि। पार्टनर सीधे ओटीपी द्वारा डिलीवरी पूरा करैत छथि।"
      },
      "otp-handshake": {
        title: "6. सुरक्षित दुआरि पर ओटीपी सत्यापन",
        content: `सभ डिलीवरी लेल ६-अंकीय ओटीपीक सत्यापन आवश्यक अछि:`,
        points: [
          "गाड़ी रवाना भेला पर ओटीपी ग्राहकक ईमेल पर स्वचालित रूप सं चलि जाएत।",
          "ग्राहक के दुआरि पर पार्टनर के ई कोड मौखिक रूप सं देबाक होई।",
          "पार्टनर ई कोड ऐप में दर्ज कए सर्वर पर जानकारी अपडेट करैत छथि।",
          "गलत कोड देला पर डिलीवरी पूरा नहि होइत अछि, जे ग्राहकक सुरक्षा लेल अछि।"
        ]
      },
      "cash-reconciliation": {
        title: "7. नकद ऑडिट, रूट हिसाब आ गड़बड़ी",
        content: `डिपो प्रबंधक प्रत्येक शिफ्टक अंत में मार्ग वसूलीक ऑडिट आ हिसाब करैत छथि:`,
        sub1: "7.1 वसूलीक मिलान",
        text1: "अपेक्षित वसूलीक तुलना जमा कएल गेल भौतिक पैस सं कएल जाएत अछि। विसंगतिक कमी या बेसीक रूप में पहिचान कएल जाएत अछि:",
        equation: "विसंगति = प्राप्त भौतिक नकद - अपेक्षित वसूलीक रकम",
        sub2: "7.2 विसंगति लॉग आ पासवर्ड ओवरराइड",
        text2: "कवनो विसंगति भेला पर प्रशासक सुरक्षा कोड (एडमिन पासवर्ड) दर्ज कए हिसाब के लॉक करैत छथि, जे ऑडिट इतिहासक लेल आवश्यक अछि।"
      },
      "support-disputes": {
        title: "8. सहायता टिकट आ रिफंड दाबी",
        content: `ग्राहक कवनो शिकायत चाहे रिफंड लेल दाबी कए सकैत छथि:`,
        points: [
          "डैशबोर्डक सहायता फ़ॉर्मक माध्यम सं शिकायत टिकट जमा कएने विवाद उठायल जाएत।",
          "चैट सपोर्टक माध्यम सं अहाँक तुरंत सहायता भेटत।",
          "पैसक वापसी या रिफंड लेल एडमिनक मंजूरी आवश्यक अछि।"
        ]
      },
      liability: {
        title: "9. देयताक सीमा आ वारंटी अस्वीकरण",
        content: `प्लेटफ़ॉर्म \"जेना अछि\" उपलब्ध अछि। आशीर्वाद एंटरप्राइजेज इंटरनेटक हमेशा चालू रहबाक गारंटी नहि दैत अछि। गाम-घर में नेटवर्क नहि रहला सं, ईमेल में देरी भेला सं चाहे ओटीपी नहि भेला सं भेल विलंबाक लेल हम जिम्मेदार नहि होएब।`
      },
      contact: {
        title: "10. संपर्कक जानकारी",
        content: `बी2बी वितरण नीति, इनवॉइसिंग या वितरण भागीदारक पंजीकरणक लेल हमसे संपर्क करू:`,
        address: [
          "आशीर्वाद एंटरप्राइजेज कानूनी कार्यालय",
          "बिहार, भारत",
          "ईमेल: ashirwadenterprisesbihar@gmail.com",
          "सहायता: ऑपरेशन्स डेस्क (२४/७ उपलब्ध)"
        ]
      }
    }
  },
  mag: {
    heroTitle: "नियम अउर शर्त",
    heroSub: "ऑर्डर करे, स्लैब छूट, डिलीवरी सत्यापन रास्ता अउर हिसाब-किताब खातिर बी2बी वितरक नीति के निर्देश।",
    legalFramework: "📜 कानूनी काम-काज के ढांचा",
    lastUpdated: "आखिरी अपडेट: 7 जुलाई, 2026",
    sectionsTitle: "विभाग",
    goBack: "← वापस जाहू",
    acceptanceNotice: "एह प्लेटफ़ॉर्म के इस्तेमाल करला से ई मानल जइतै कि रउआ ई सब नियम अउर शर्त पढ़ अउर समझ लेलियउ ह अउर एकरा पालन करे खातिर तैयार हियउ।",
    sections: {
      agreement: {
        title: "1. नियमन के मंजूरी",
        content: `आशीर्वाद एंटरप्राइजेज बी2बी वितरण प्रबंधन प्लेटफ़ॉर्म ("प्लेटफ़ॉर्म") के इस्तेमाल चाहे रजिस्ट्रेशन करला से, रउआ एह नियम अउर शर्त ("शर्त") से बंधे खातिर तैयार हियउ। अगर रउआ मंजूर नइखउ, त रउआ तुरंत हमार सेवा बंद कर देवे के चाही। ई शर्त रउआ अउर आशीर्वाद एंटरप्राइजेज के बीच एगो कानूनी समझौता ह।`
      },
      "b2b-registration": {
        title: "2. बी2बी रजिस्ट्रेशन अउर मंजूरी प्रक्रिया",
        content: `बी2बी कैटलॉग ऑर्डरिंग सिस्टम के इस्तेमाल करे खातिर, ग्राहक लोगन के रजिस्ट्रेशन प्रक्रिया पूरा करे के होई:`,
        sub1: "2.1 ईमेल अउर ओटीपी सत्यापन",
        text1: "रजिस्ट्रेशन करे वाला के एगो चालू ईमेल पता देवे के होई। पहुँच खातिर ईमेल पर गेल 6-अंक के ओटीपी के सत्यापन जरूरी ह।",
        sub2: "2.2 एडमिन द्वारा हाथ से मंजूरी",
        text2: "रजिस्ट्रेशन के बाद सभ खाता असत्यापित अउर लॉक रहे ह। ऑर्डर देवे के सुविधा तब तक बंद रहे ह जब तक एडमिन क्रेडेंशियल देख के खाता चालू (is_verified = true) ना कर देथुन।"
      },
      "ordering-pricing": {
        title: "3. दाम, कूपन अउर स्लैब छूट",
        content: `कैटलॉग से करल सभ ऑर्डर थोक शर्त से बंधल ह:`,
        sub1: "3.1 मात्रा के हिसाब से स्लैब दाम",
        text1: "थोक दाम आटोमेटिक रूप से खरीदल गेल माल के मात्रा के हिसाब से तय होवे ह। माल के मात्रा जादे भेला पर चेकआउट के समय दाम कम हो जइतै।",
        sub2: "3.2 कूपन के इस्तेमाल",
        text2: "चेकआउट के समय चालू कूपन कोड लगावल जा सके ह। कूपन के जाँच अउर छूट के ऑडिट करल जाला, गलत तरीका से कूपन के इस्तेमाल सख्त मना ह।"
      },
      "delivery-lifecycle": {
        title: "4. 4-चरण के डिलीवरी ट्रैकिंग सिस्टम",
        content: `ऑर्डर हमनी के तय करल गेल रीयल-टाइम डिलीवरी सिस्टम से पूरा होवे ह:`,
        stages: [
          { title: "1. पैक भेल 📦", text: "Order पैक हो गेल ह अउर बिल बन गेल ह।" },
          { title: "2. रवाना भेल 🚚", text: "Admin डिलीवरी पार्टनर अउर रास्ता तय कर देलथुन ह।" },
          { title: "3. डिलीवरी खातिर निकलल 🛵", text: "Partner रास्ता शुरू करले ह अउर जीपीएस चालू ह।" },
          { title: "4. डिलीवरी भेल 🎉", text: "ग्राहक के दुआरी पर सामान पहुँच गेल।" }
        ]
      },
      "doorstep-validation": {
        title: "5. दुआर पर नकद अउर भुगतान सत्यापन",
        content: `पैसा के गड़बड़ी रोके अउर चोरी से बचे खातिर, डिलीवरी ऐप में खास नियम ह:`,
        sub1: "5.1 सीओडी (COD) वसूली",
        text1: "सीओडी ऑर्डर खातिर, डिलीवरी पार्टनर तब तक ओटीपी ना डाल सके ह जब तक ऊ ग्राहक से पूरा बिल के पैसा लेके ऐप में ना डाल देथुन। सिस्टम तुरंत पैसा के मिलान करे ह। पैसा सही भेला पर ही ओटीपी वाला स्क्रीन खुलतई।",
        sub2: "5.2 प्रीपेड ऑर्डर",
        text2: "ऑनलाइन पहले ही पे करल गेल ऑर्डर में नकद के झंझट ना रहे ह। पार्टनर सीधे ओटीपी डाल के डिलीवरी पूरा करे ह।"
      },
      "otp-handshake": {
        title: "6. सुरक्षित दुआर पर ओटीपी हैंडशेक",
        content: `सभ डिलीवरी खातिर 6-अंकीय ओटीपी कोड के सत्यापन जरूरी ह:`,
        points: [
          "गाड़ी रवाना होते ग्राहक के ईमेल पर ओटीपी कोड आटोमेटिक रूप से चल जइतै।",
          "ग्राहक के दुआर पर डिलीवरी पार्टनर के ई कोड बतावे के होई।",
          "पार्टनर ई कोड डाल के सर्वर पर डिलीवरी के जानकारी अपडेट करतई।",
          "गलत कोड डालला पर डिलीवरी पूरा ना होवे ह, जेकरा से ग्राहक सुरक्षित रहे ह।"
        ]
      },
      "cash-reconciliation": {
        title: "7. नकद जाँच, रूट हिसाब अउर गड़बड़ी",
        content: `डिपो मैनेजर हर शिफ्ट के बाद पूरा दिन के नकद वसूली के हिसाब करे हियुन:`,
        sub1: "7.1 वसूली के मिलान",
        text1: "अपेक्षित वसूली के तुलना डिलीवरी पार्टनर द्वारा जमा करल गेल नकद से होवे ह। कम चाहे बेसी पैसा के गड़बड़ी मानल जा ह:",
        equation: "विसंगति = जमा करल गेल नकद - अपेक्षित वसूली के रकम",
        sub2: "7.2 गड़बड़ी के लॉग अउर पासवर्ड ओवरराइड",
        text2: "कवनो भी गड़बड़ी भेला पर एडमिन पासवर्ड डाल के हिसाब के लॉक करे के होई, जेकरा से पूरा ऑडिट सुरक्षित रहे।"
      },
      "support-disputes": {
        title: "8. शिकायत टिकट अउर रिफंड",
        content: `ग्राहक कवनो भी गड़बड़ी, शिकायत चाहे रिफंड खातिर आवेदन कर सके ह:`,
        points: [
          "डैशबोर्ड से शिकायत टिकट जमा कर के विवाद उठावे के होई।",
          "चैट सपोर्ट के जरिये रउआ तुरंत मदद मिल जइतै।",
          "पैसा वापसी चाहे रिफंड खातिर एडमिन के मंजूरी जरूरी ह।"
        ]
      },
      liability: {
        title: "9. जिम्मेदारी के सीमा अउर अस्वीकरण",
        content: `ई प्लेटफ़ॉर्म \"जइसन ह\" ओइसने उपलब्ध ह। आशीर्वाद एंटरप्राइजेज इंटरनेट के हमेशा चालू रहे के गारंटी ना देवे ह। देहात इलाका में नेटवर्क ना रहे से, ईमेल लेट गेला से चाहे ओटीपी ना बतावे से भेल देरी खातिर हमनी जिम्मेदार ना होबउ।`
      },
      contact: {
        title: "10. संपर्क करे के पता",
        content: `बी2बी वितरण नीति, बिल चाहे रजिस्ट्रेशन खातिर हमसे संपर्क करू:`,
        address: [
          "आशीर्वाद एंटरप्राइजेज कानूनी दफ्तर",
          "बिहार, भारत",
          "ईमेल: ashirwadenterprisesbihar@gmail.com",
          "मदद: ऑपरेशन्स डेस्क (24/7 चालू)"
        ]
      }
    }
  }
};
