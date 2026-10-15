export const shippingTranslations = {
  en: {
    title: "Commercial Shipping & Logistics Policy",
    subtitle: "Official B2B distribution protocol covering multi-tier freight delivery, live GPS tracking, doorstep OTP verification, transit damages, and depot reconciliation.",
    lastUpdated: "Last Updated: August 20, 2026",
    legalFramework: "🚚 PepsiCo Authorized Commercial Logistics",
    complianceBadge: "Bihar Commercial Freight & GPS Monitored",
    tocTitle: "Logistics Chapters",
    searchPlaceholder: "Search shipping methods, COD, timelines...",
    printText: "🖨️ Print Shipping Policy",
    goBack: "← Return to Previous Screen",
    sections: {
      overview: {
        title: "1. Distribution Network & Operational Scope",
        content: "Ashirwad Enterprises operates as the official authorized distributor of PepsiCo India beverages and foods across designated commercial territories in Bihar. Our supply chain infrastructure is designed for high-throughput business-to-business (B2B) replenishment, servicing registered grocery stores, supermarkets, restaurants, hotels, institutional caterers, and wholesale partners.",
        sub1: "Central Logistics Hub",
        text1: "All orders placed on this portal are dispatched from our automated central distribution hub in Bihar. Stock is maintained in climate-controlled warehousing under strict ISO/FSSAI temperature standards.",
        sub2: "Dedicated Fleet Operations",
        text2: "Deliveries are conducted via proprietary PepsiCo-branded transport vehicles (ranging from localized 3-wheeler cargo units for narrow urban lanes to heavy-payload commercial trucks for bulk district routes)."
      },
      timelines: {
        title: "2. Fulfillment Modes & Execution Timelines",
        content: "Retailers can select from three structured fulfillment channels at checkout depending on urgency and order volume:",
        stages: [
          { title: "Standard Freight (24–48 Hrs)", text: "Standard commercial fulfillment for crate volumes. Dispatched within 24 hours of confirmation for next-day doorstep drop." },
          { title: "Express Dispatch (< 12 Hrs)", text: "Priority same-day delivery available for orders placed before 12:00 PM IST within serviceable municipal zones." },
          { title: "Depot Drive-Through (Instant)", text: "Zero-freight self-pickup directly from our central warehouse loading dock between 09:00 AM and 07:00 PM, Mon–Sat." },
          { title: "Festival Bulk Freight", text: "Pre-scheduled dedicated multi-truck convoys for large seasonal demands (Chhath Puja, Diwali, Holi, wedding seasons)." }
        ]
      },
      cutoff: {
        title: "3. Order Cut-Off Windows & Dispatch Scheduling",
        content: "To ensure optimal route consolidation and vehicle payload balancing, our dispatch queue operates on strictly enforced daily time slots.",
        sub1: "4:00 PM Daily Route Freeze",
        text1: "Orders confirmed prior to 04:00 PM IST are batched, picked, and loaded into route manifests for next-morning 07:00 AM dispatch. Orders received after 04:00 PM are processed in the subsequent day's loading cycle.",
        sub2: "Working Calendar & Sunday Rest",
        text2: "Fleet delivery operates Monday through Saturday. Sunday operations are reserved exclusively for emergency festival allocations and pre-booked enterprise bulk event drops.",
        sub3: "Statutory & State Holidays",
        text3: "Logistics pauses on national and regional public holidays (Republic Day, Independence Day, Gandhi Jayanti, Chhath Puja, Holi). Advance dispatch alerts are sent via SMS/WhatsApp 48 hours prior."
      },
      gpsTracking: {
        title: "4. 4-Stage Pipeline & Real-Time GPS Tracking",
        content: "Every consignment moves through an end-to-end monitored 4-stage logistics pipeline with live tracking visible in the retailer dashboard:",
        sub1: "Stage Progression",
        text1: "1. Packed: Inventory picked and palletized at central depot.\n2. Dispatched: Manifest generated and loaded onto assigned truck.\n3. Out for Delivery: Live vehicle GPS telemetry streamed to your 'Track Order' screen.\n4. Delivered: Handover finalized via digital OTP verification.",
        sub2: "Live Driver Telemetry",
        text2: "When the shipment status transitions to 'Out for Delivery', the retailer portal displays driver contact info, estimated time of arrival (ETA), and live route map coordinates."
      },
      otpValidation: {
        title: "5. Doorstep 6-Digit OTP Handshake Protocol",
        content: "To eliminate cargo theft, misplacement, and disputed drop-offs, all handovers require a cryptographically generated 6-digit OTP verification.",
        points: [
          "Driver Check-In: The driver arrives at the geo-tagged registered retailer address and commences crate unloading.",
          "OTP Generation: A secure 6-digit Delivery OTP is transmitted via SMS/WhatsApp to the registered account proprietor's phone.",
          "Crate Verification: The retailer inspects physical crates, batch seals, and item counts against the digital invoice.",
          "Handshake Finalization: The retailer provides the OTP to the driver, who keys it into the terminal to officially close the manifest and trigger statutory tax invoice generation."
        ]
      },
      charges: {
        title: "6. Freight Slabs, Minimum Orders & Free Shipping",
        content: "Freight costs are dynamically computed based on volumetric weight, crate volume, and transit distance.",
        sub1: "Free Delivery Threshold (₹5,000+)",
        text1: "Commercial orders with a net invoice value exceeding ₹5,000 qualify for 100% free delivery on Standard Commercial Freight.",
        sub2: "Standard Delivery Charges",
        text2: "Orders below ₹5,000 incur a nominal logistics handling surcharge starting from ₹99, clearly displayed on the checkout breakdown prior to payment.",
        sub3: "Premium Tier Freight Subsidies",
        text3: "Retailers with active Gold or Platinum Commercial status receive complimentary express delivery allowances and waived handling fees regardless of order minimums."
      },
      codRules: {
        title: "7. Cash on Delivery (COD) Transport & Blacklist Policy",
        content: "For retailers utilizing Cash on Delivery (COD), strict transit payment protocols apply:",
        sub1: "Doorstep Cash Verification Modal",
        text1: "The driver's handheld portal requires an exact digital cash count entry before the delivery OTP field is unlocked. The full invoice amount must be tendered in legal currency.",
        sub2: "Mandatory Blacklisting on Delivery Refusal",
        text2: "Failure to pay the full COD invoice amount upon delivery, or unjustified refusal of undamaged consignments, results in immediate and permanent account blacklisting. Blacklisted retailers are blocked from future deliveries and barred from re-registering with the same GSTIN, phone, or premises address."
      },
      damagedCrates: {
        title: "8. Transit Damage, Leakage & Shortage Protocols",
        content: "Our logistics protocol enforces clear on-the-spot defect recording and instant credit resolution:",
        sub1: "Doorstep Inspection & Partial Rejection",
        text1: "Retailers must examine glass bottles, PET seals, and snack packaging before releasing the OTP. If crushed cans, leaked syrups, or broken bottles are detected, the driver records the damaged units on the digital terminal.",
        sub2: "Instant Digital Credit Note",
        text2: "Validated transit damages result in an immediate credit adjustment applied to the retailer's wallet balance or deducted from the final COD collectible total.",
        sub3: "24-Hour Hidden Defect Window",
        text3: "For internal carbonation defects or hidden seal failures discovered post-unloading, retailers may file a support ticket with batch photos within 24 hours of delivery."
      },
      failedDelivery: {
        title: "9. Failed Delivery Attempts & Consignment Return",
        content: "If a delivery vehicle reaches the registered location but cannot complete the handover:",
        points: [
          "Premises Closed: If the shop/warehouse is closed during standard operational hours, the driver logs a timestamped geo-tagged photo and attempts re-delivery within 24 hours.",
          "Authorized Representative: Account owners may delegate delivery receipt by sharing the 6-digit OTP with an authorized staff member on-site.",
          "Maximum 2 Attempts: If two consecutive delivery attempts fail due to non-availability or non-payment, the consignment is returned to the central warehouse, and a return logistics fee of ₹250 is billed to the account."
        ]
      },
      support: {
        title: "10. Central Logistics Control Room & Escalations",
        content: "For live delivery assistance, route deviations, or fleet inquiries, contact our Bihar transport control desk:",
        address: [
          "Ashirwad Enterprises Logistics Control Room",
          "Main Highway Transport Hub, Patna / Muzaffarpur Corridor, Bihar, India",
          "Logistics Helpline: +91 94310 00000 / 0612 2345678",
          "Fleet Tracking Desk: 08:00 AM – 08:00 PM (Mon–Sat)",
          "Email: ashirwadenterprisesbihar@gmail.com"
        ]
      }
    }
  },
  hi: {
    title: "वाणिज्यिक शिपिंग और लॉजिस्टिक नीति",
    subtitle: "पेप्सीको आधिकारिक B2B वितरण प्रोटोकॉल — मल्टी-टियर फ्रेट, लाइव जीपीएस ट्रैकिंग, डोरस्टेप OTP हैंडशेक और डिपो सेटलमेंट।",
    lastUpdated: "अंतिम अपडेट: 20 अगस्त, 2026",
    legalFramework: "🚚 पेप्सीको अधिकृत वाणिज्यिक लॉजिस्टिक्स",
    complianceBadge: "बिहार वाणिज्यिक माल ढुलाई एवं GPS निगरानी",
    tocTitle: "लॉजिस्टिक्स अध्याय",
    searchPlaceholder: "डिलीवरी के तरीके, COD, समय सीमा खोजें...",
    printText: "🖨️ शिपिंग नीति प्रिंट करें",
    goBack: "← पिछले पृष्ठ पर वापस जाएं",
    sections: {
      overview: {
        title: "1. वितरण नेटवर्क और परिचालन क्षेत्र",
        content: "आशीर्वाद एंटरप्राइजेज बिहार के अधिकृत वाणिज्यिक क्षेत्रों में पेप्सीको इंडिया के पेय पदार्थों और खाद्य उत्पादों का आधिकारिक वितरक है। हमारा आपूर्ति नेटवर्क खुदरा दुकानों, सुपरमार्केट, रेस्तरां, होटल और थोक विक्रेताओं की सेवा के लिए विशेष रूप से संचालित है।",
        sub1: "केंद्रीय लॉजिस्टिक्स हब",
        text1: "सभी ऑर्डर बिहार स्थित हमारे स्वचालित केंद्रीय गोदाम से FSSAI मानकों के तहत तापमान-नियंत्रित वातावरण में भेजे जाते हैं।",
        sub2: "समर्पित वाहन बेड़ा",
        text2: "डिलीवरी विशेष पेप्सीको-ब्रांडेड वाहनों (3-व्हीलर कार्गो से लेकर भारी वाणिज्यिक ट्रकों) द्वारा की जाती है।"
      },
      timelines: {
        title: "2. डिलीवरी के प्रकार और समय सीमा",
        content: "व्यापारी चेकआउट पर अपनी आवश्यकतानुसार तीन मुख्य डिलीवरी विकल्प चुन सकते हैं:",
        stages: [
          { title: "मानक वाणिज्यिक माल (24–48 घंटे)", text: "थोक क्रेट ऑर्डर के लिए मानक B2B डिलीवरी। ऑर्डर पुष्टि के 24 घंटे के भीतर भेजा जाता है।" },
          { title: "एक्सप्रेस डिलीवरी (12 घंटे से कम)", text: "दोपहर 12:00 बजे से पहले दिए गए ऑर्डर उसी दिन शाम तक डिलीवर किए जाते हैं।" },
          { title: "डिपो वेयरहाउस पिकअप (तत्काल)", text: "हमारे केंद्रीय डिपो से सुबह 9:00 से शाम 7:00 बजे तक मुफ्त में स्वयं ऑर्डर पिकअप करें।" },
          { title: "त्योहार थोक आपूर्ति", text: "छठ पूजा, दिवाली, होली एवं शादी सीजन के लिए पूर्व-निर्धारित विशेष बहु-ट्रक आपूर्ति।" }
        ]
      },
      cutoff: {
        title: "3. ऑर्डर कट-ऑफ समय और शेड्यूलिंग",
        content: "दैनिक वाहन लोडिंग और रूट तय करने के लिए निर्धारित कट-ऑफ समय का पालन किया जाता है।",
        sub1: "शाम 4:00 बजे दैनिक रूट फ्रीज",
        text1: "शाम 4:00 बजे से पहले दिए गए ऑर्डर अगली सुबह 7:00 बजे की डिलीवरी के लिए लोड किए जाते हैं। इसके बाद के ऑर्डर अगले दिन संसाधित होते हैं।",
        sub2: "कार्य दिवस और रविवार",
        text2: "डिलीवरी सोमवार से शनिवार तक चलती है। रविवार की सेवा केवल आपातकालीन त्योहारी बुकिंग के लिए सीमित है।",
        sub3: "सार्वजनिक अवकाश",
        text3: "राष्ट्रीय एवं राज्यीय छुट्टियों पर डिलीवरी स्थगित रहती है। इसकी अग्रिम सूचना 48 घंटे पहले SMS/WhatsApp द्वारा दी जाती है।"
      },
      gpsTracking: {
        title: "4. 4-चरणीय डिलीवरी और लाइव GPS ट्रैकिंग",
        content: "प्रत्येक कंसाइनमेंट को 4-चरणीय प्रक्रिया के तहत ट्रैक किया जाता है:",
        sub1: "चरण प्रगति",
        text1: "1. पैक्ड (Packed): गोदाम में सामान पैक और पैलेटाइज्ड।\n2. डिस्पैच्ड (Dispatched): ट्रक में लोड और रवाना।\n3. आउट फॉर डिलीवरी (Out for Delivery): लाइव GPS लोकेशन आपके डैशबोर्ड पर दृश्यमान।\n4. डिलीवर्ड (Delivered): OTP सत्यापन के साथ सुरक्षित हैंडओवर।",
        sub2: "ड्राइवर लाइव लोकेशन",
        text2: "आउट फॉर डिलीवरी के दौरान ड्राइवर का फोन नंबर, अनुमानित समय (ETA) और लाइव मैप प्रदर्शित होता है।"
      },
      otpValidation: {
        title: "5. डोरस्टेप 6-अंकों का OTP हैंडशेक प्रोटोकॉल",
        content: "सुरक्षित डिलीवरी सुनिश्चित करने के लिए सभी ऑर्डर के लिए 6-अंकों का OTP अनिवार्य है:",
        points: [
          "ड्राइवर आगमन: ड्राइवर आपके पंजीकृत पते पर पहुंचकर अनलोडिंग शुरू करता है।",
          "OTP प्रेषण: पंजीकृत मोबाइल नंबर पर 6-अंकों का सुरक्षित OTP भेजा जाता है।",
          "सामान जांच: व्यापारी चालान के अनुसार क्रेटों और सीलों की गिनती की जांच करता है।",
          "सत्यापन पूर्ण: OTP दर्ज होने के बाद ही डिलीवरी पूर्ण मानी जाती है और टैक्स इनवॉइस जारी होता है।"
        ]
      },
      charges: {
        title: "6. डिलीवरी शुल्क, न्यूनतम ऑर्डर और मुफ्त डिलीवरी",
        content: "भाड़े की गणना वजन, क्रेट की संख्या और दूरी के आधार पर की जाती है।",
        sub1: "मुफ्त डिलीवरी सीमा (₹5,000+)",
        text1: "₹5,000 से अधिक के कुल ऑर्डर पर मानक डिलीवरी 100% मुफ्त है।",
        sub2: "मानक डिलीवरी शुल्क",
        text2: "₹5,000 से कम के ऑर्डर पर ₹99 से शुरू होने वाला न्यूनतम हैंडलिंग शुल्क लागू होता है।",
        sub3: "प्रीमियम सदस्य छूट",
        text3: "गोल्ड और प्लेटिनम सदस्यों को मानार्थ एक्सप्रेस डिलीवरी और शुल्क छूट का लाभ मिलता है।"
      },
      codRules: {
        title: "7. कैश ऑन डिलीवरी (COD) और ब्लैकलिस्टिंग नियम",
        content: "कैश ऑन डिलीवरी (COD) का उपयोग करने वाले व्यापारियों के लिए सख्त नियम:",
        sub1: "डोरस्टेप कैश काउंट लॉक",
        text1: "ड्राइवर के टर्मिनल में सही नकद राशि दर्ज होने के बाद ही डिलीवरी OTP विकल्प खुलता है।",
        sub2: "डिलीवरी अस्वीकार करने पर स्थायी ब्लैकलिस्ट",
        text2: "डिलीवरी के समय नकद भुगतान न करने या बिना वैध कारण माल अस्वीकार करने पर खाता तुरंत ब्लैकलिस्ट कर दिया जाएगा। ऐसा व्यापारी भविष्य में उसी GSTIN, फोन या पते पर दोबारा पंजीकरण नहीं कर सकेगा।"
      },
      damagedCrates: {
        title: "8. ट्रांजिट क्षति, रिसाव और शॉर्टेज नीति",
        content: "अनलोडिंग के समय खराबी मिलने पर तत्काल समाधान की व्यवस्था है:",
        sub1: "डोरस्टेप निरीक्षण",
        text1: "OTP देने से पहले टूटी हुई बोतलें या लीकेज की जांच करें। ड्राइवर अपने टर्मिनल में इसे दर्ज करेगा।",
        sub2: "तत्काल डिजिटल क्रेडिट नोट",
        text2: "सत्यापित क्षति की राशि तुरंत व्यापारी के वॉलेट में क्रेडिट की जाती है या COD बिल से कम कर दी जाती है।",
        sub3: "24 घंटे की आंतरिक रिपोर्टिंग",
        text3: "छिपे हुए डिफेक्ट के लिए डिलीवरी के 24 घंटे के भीतर फोटो के साथ सपोर्ट टिकट दर्ज कर सकते हैं।"
      },
      failedDelivery: {
        title: "9. असफल डिलीवरी और कंसाइनमेंट वापसी",
        content: "यदि दुकान बंद होने या व्यापारी के उपलब्ध न होने के कारण डिलीवरी नहीं हो पाती:",
        points: [
          "दुकान बंद होना: ड्राइवर फोटो प्रमाण दर्ज करेगा और 24 घंटे के भीतर पुनः प्रयास करेगा।",
          "अधिकृत प्रतिनिधि: मालिक अपने स्टाफ को 6-अंकों का OTP देकर डिलीवरी प्राप्त करने के लिए अधिकृत कर सकता है।",
          "अधिकतम 2 प्रयास: लगातार 2 प्रयास विफल होने पर माल गोदाम लौट जाएगा और ₹250 वापसी शुल्क खाते पर लगाया जाएगा।"
        ]
      },
      support: {
        title: "10. केंद्रीय लॉजिस्टिक्स कंट्रोल रूम और सहायता",
        content: "लाइव डिलीवरी सहायता या पूछताछ के लिए हमारे ट्रांसपोर्ट डेस्क से संपर्क करें:",
        address: [
          "आशीर्वाद एंटरप्राइजेज लॉजिस्टिक्स कंट्रोल रूम",
          "मुख्य हाईवे ट्रांसपोर्ट हब, पटना / मुजफ्फरपुर कॉरिडोर, बिहार, भारत",
          "हेल्पलाइन: +91 94310 00000 / 0612 2345678",
          "फ्लीट ट्रैकिंग डेस्क: सुबह 08:00 – रात 08:00 (सोम–शनि)",
          "ईमेल: ashirwadenterprisesbihar@gmail.com"
        ]
      }
    }
  },
  bho: {
    title: "वाणिज्यिक शिपिंग आ लॉजिस्टिक नीति",
    subtitle: "पेप्सीको आधिकारिक B2B डिलीवरी नियम — लाइव जीपीएस ट्रैकिंग, 6-अंकों के OTP आ गोदाम सेटलमेंट।",
    lastUpdated: "अंतिम अपडेट: 20 अगस्त, 2026",
    legalFramework: "🚚 पेप्सीको अधिकृत लॉजिस्टिक्स",
    complianceBadge: "बिहार फ्रेट एवं GPS मॉनिटरिंग",
    tocTitle: "लॉजिस्टिक्स पाठ",
    searchPlaceholder: "डिलीवरी नियम, COD, समय खोजीं...",
    printText: "🖨️ शिपिंग नीति प्रिंट करीं",
    goBack: "← पाछे जाईं",
    sections: {
      overview: {
        title: "1. नेटवर्क आ वितरण क्षेत्र",
        content: "आशीर्वाद एंटरप्राइजेज बिहार के अधिकृत क्षेत्र में पेप्सीको इंडिया के उत्पाद पहुंचावे खातिर आधिकारिक वितरक बा। हमनी के डिलीवरी व्यवस्था खुदरा दोकानदार आ थोक ब्यापारी लोगन खातिर बा।",
        sub1: "केंद्रीय हब",
        text1: "सभ आर्डर बिहार के केंद्रीय गोदाम से सुरक्षित रूप से भेजल जाला।",
        sub2: "गाड़ी के बेड़ा",
        text2: "पेप्सीको के ब्रांडेड टेम्पू आ भारी ट्रकन से माल दुकान ले पहुंचल जाला।"
      },
      timelines: {
        title: "2. डिलीवरी के समय आ प्रकार",
        content: "व्यापारी चेकआउट पर तीन गो विकल्प चुन सकत बाड़न:",
        stages: [
          { title: "मानक डिलीवरी (24–48 घंटा)", text: "साधारण B2B आर्डर खातिर 24 घंटा में गाड़ी रवाना होला।" },
          { title: "एक्सप्रेस डिलीवरी (12 घंटा से कम)", text: "दुपहरिया 12 बजे से पहिले के आर्डर उहे दिन सांझ ले पहुंच जाला।" },
          { title: "गोदाम से खुद उठावे के (तुरंत)", text: "केंद्रीय गोदाम से बिना कवनो भाड़ा के खुद माल उठा सकीं।" },
          { title: "त्योहार थोक आपूर्ति", text: "छठ, दिवाली, होली खातिर पहिले से बुक कइल ट्रक।" }
        ]
      },
      cutoff: {
        title: "3. आर्डर कट-ऑफ समय",
        content: "सांझ 4:00 बजे से पहिले के आर्डर अगिला सबेरे के गाड़ी में लोड होला।",
        sub1: "सांझ 4:00 बजे कट-ऑफ",
        text1: "4:00 बजे के बाद के आर्डर अगिला दिन के लोडिंग में जाई।",
        sub2: "काम के दिन",
        text2: "सोमवार से शनिवार ले गाड़ी चलेला। इतवार के खाली खास बुकिंग खातिर होला।",
        sub3: "छुट्टी के दिन",
        text3: "बड़का त्योहारन पर डिलीवरी बंद रहेला आ 48 घंटा पहिले SMS भेजल जाला।"
      },
      gpsTracking: {
        title: "4. 4-चरण में डिलीवरी आ GPS ट्रैकिंग",
        content: "हर आर्डर 4 गो स्टेज से होके गुजरेला:",
        sub1: "स्टेज के चाल",
        text1: "1. पैक्ड -> 2. डिस्पैच्ड -> 3. आउट फॉर डिलीवरी -> 4. डिलीवर्ड।",
        sub2: "ड्राइवर के लाइव पता",
        text2: "आउट फॉर डिलीवरी के घरी ड्राइवर के फोन नंबर आ नक्शा पर गाड़ी लउकी।"
      },
      otpValidation: {
        title: "5. 6-अंक के OTP सत्यापन",
        content: "माल सुरक्षित पहुंचे खातिर 6-अंक के OTP जरूरी बा:",
        points: [
          "ड्राइवर दुकान पर पहुंच के अनलोडिंग शुरू करी।",
          "मालिक के मोबाइल पर 6 अंक के OTP आई।",
          "दुकानदार माल के गिनती आ सील जांच करी।",
          "OTP देवे के बादे डिलीवरी फाइनल मानल जाई।"
        ]
      },
      charges: {
        title: "6. डिलीवरी भाड़ा आ फ्री डिलीवरी",
        content: "भाड़ा के हिसाब वजन आ दूरी से होला।",
        sub1: "फ्री डिलीवरी (₹5,000+)",
        text1: "₹5,000 से ढेर के आर्डर पर कवनो भाड़ा ना लागी।",
        sub2: "कम आर्डर पर भाड़ा",
        text2: "₹5,000 से कम पर ₹99 से शुरू होखे वाला मामूली भाड़ा लागी।",
        sub3: "प्रीमियम सदस्य",
        text3: "गोल्ड आ प्लेटिनम सदस्यन खातिर भाड़ा में भारी छूट मिली।"
      },
      codRules: {
        title: "7. कैश ऑन डिलीवरी (COD) आ ब्लैकलिस्ट नियम",
        content: "कैश ऑन डिलीवरी लेवे वाला व्यापारी लोगन खातिर कड़ा नियम:",
        sub1: "नकद रुपया के जांच",
        text1: "ड्राइवर के पूरा नकद रुपया देवे के बादे OTP वाला स्क्रीन खुली।",
        sub2: "माल ना लेवे पर ब्लैकलिस्ट",
        text2: "बिना खराबी के माल लेवे से मना कइला पर चाहे रुपया ना देला पर खाता हमेशा खातिर ब्लैकलिस्ट हो जाई।"
      },
      damagedCrates: {
        title: "8. टूट-फूट आ लीकेज के नियम",
        content: "अनलोडिंग के समय बोतल टूटल मिले पर तुरंते हल होई:",
        sub1: "दुकान पर जांच",
        text1: "OTP देवे से पहिले देख लीं, ड्राइवर आपन मोबाइल में टूटल बोतल दर्ज करी।",
        sub2: "तुरंत वॉलेट में पइसा",
        text2: "टूटल सामान के पइसा तुरंते आपके वॉलेट में आ जाई चाहे COD बिल से कट जाई।",
        sub3: "24 घंटा के भीतर रपट",
        text3: "अंदरूनी खराबी खातिर 24 घंटा के भीतर फोटो सहित रपट दर्ज करीं।"
      },
      failedDelivery: {
        title: "9. दुकान बंद होखला पर नियम",
        content: "दुकान बंद मिलला पर:",
        points: [
          "ड्राइवर फोटो खींची आ 24 घंटा में फेरु आई।",
          "मालिक आपन स्टाफ के OTP बता के माल लिवा सकेलें।",
          "2 बेर ना मिलला पर माल गोदाम लवट जाई आ ₹250 हरजाना लागी।"
        ]
      },
      support: {
        title: "10. लॉजिस्टिक्स कंट्रोल रूम",
        content: "कवनो पूछताछ खातिर हमनी के कंट्रोल रूम से संपर्क करीं:",
        address: [
          "आशीर्वाद एंटरप्राइजेज ट्रांसपोर्ट कंट्रोल रूम",
          "पटना / मुजफ्फरपुर हाईवे हब, बिहार",
          "हेल्पलाइन: +91 94310 00000",
          "ईमेल: ashirwadenterprisesbihar@gmail.com"
        ]
      }
    }
  },
  mai: {
    title: "वाणिज्यिक शिपिंग आ लॉजिस्टिक्स नीति",
    subtitle: "पेप्सीको आधिकारिक B2B वितरण नियमावली — लाइव जीपीएस ट्रैकिंग, 6-अंकक OTP आ गोदाम सेटलमेंट।",
    lastUpdated: "अंतिम अपडेट: 20 अगस्त, 2026",
    legalFramework: "🚚 पेप्सीको अधिकृत लॉजिस्टिक्स",
    complianceBadge: "बिहार फ्रेट एवं GPS मॉनिटरिंग",
    tocTitle: "लॉजिस्टिक्स अध्याय",
    searchPlaceholder: "डिलीवरी नियम, COD, समय खोजी...",
    printText: "🖨️ शिपिंग नीति प्रिंट करू",
    goBack: "← पाछा जाउ",
    sections: {
      overview: {
        title: "1. वितरण नेटवर्क आ क्षेत्र",
        content: "आशीर्वाद एंटरप्राइजेज बिहार मे पेप्सीको इंडियाक आधिकारिक वितरक अछि। हमर वितरण व्यवस्था खुदरा आ थोक व्यापारीक सेवा लेल अछि।",
        sub1: "केंद्रीय डिपो",
        text1: "सभ ऑर्डर बिहारक केंद्रीय गोदाम सँ सुरक्षित रूपेँ पठाओल जाइत अछि।",
        sub2: "समर्पित गाड़ी",
        text2: "पेप्सीकोक विशेष वाहन द्वारा समय पर माल दुकान धरि पहुँचाओल जाइत अछि।"
      },
      timelines: {
        title: "2. डिलीवरी प्रकार आ समय सीमा",
        content: "व्यापारी आवश्यकतानुसार विकल्प चुनि सकैत छथि:",
        stages: [
          { title: "मानक डिलीवरी (24–48 घंटा)", text: "थोक B2B ऑर्डर लेल 24 घंटा मे गाड़ी रवाना होइत अछि।" },
          { title: "एक्सप्रेस डिलीवरी (< 12 घंटा)", text: "दोपहर 12 बजे सँ पहिनेक ऑर्डर ओहि दिन साँझ धरि भेटत।" },
          { title: "गोदाम पिकअप (तत्काल)", text: "केंद्रीय डिपो सँ बिना कोनो भाड़ाक स्वयं माल उठाउ।" },
          { title: "त्योहार विशेष आपूर्ति", text: "छठ, दीवाली, होली लेल पूर्व-निर्धारित ट्रक।" }
        ]
      },
      cutoff: {
        title: "3. ऑर्डर कट-ऑफ समय",
        content: "साँझ 4:00 बजे सँ पहिनेक ऑर्डर अगिला भोरक गाड़ी मे लोड होइत अछि।",
        sub1: "4:00 बजे कट-ऑफ",
        text1: "4:00 बजेक बादक ऑर्डर अगिला दिनक लोडिंग मे जाइत अछि।",
        sub2: "कार्य दिवस",
        text2: "सोमवार सँ शनिवार धरि गाड़ी चलैत अछि।",
        sub3: "सार्वजनिक छुट्टी",
        text3: "राष्ट्रीय एवं राज्यीय छुट्टी पर डिलीवरी स्थगित रहैत अछि।"
      },
      gpsTracking: {
        title: "4. 4-चरणीय डिलीवरी आ GPS ट्रैकिंग",
        content: "प्रत्येक ऑर्डर 4 चरण सँ गुजरैत अछि:",
        sub1: "चरणक चालि",
        text1: "1. पैक्ड -> 2. डिस्पैच्ड -> 3. आउट फॉर डिलीवरी -> 4. डिलीवर्ड।",
        sub2: "ड्राइवरक लाइव पता",
        text2: "आउट फॉर डिलीवरीक समय ड्राइवरक फोन नंबर आ नक्शा पर लाइव लोकेशन देखू।"
      },
      otpValidation: {
        title: "5. 6-अंकक OTP सत्यापन",
        content: "सुरक्षित डिलीवरी लेल 6-अंकक OTP अनिवार्य अछि:",
        points: [
          "ड्राइवर दुकान पर पहुँचि कऽ अनलोडिंग शुरू करत।",
          "मालिकक फोन पर 6 अंकक OTP आएत।",
          "दुकानदार क्रेट आ सीलक गिनती करत।",
          "OTP देलाक बादहि डिलीवरी पूर्ण मानल जाएत।"
        ]
      },
      charges: {
        title: "6. डिलीवरी भाड़ा आ मुफ्त डिलीवरी",
        content: "भाड़ाक गणना वजन आ दूरीक आधार पर होइत अछि।",
        sub1: "मुफ्त डिलीवरी (₹5,000+)",
        text1: "₹5,000 सँ बेसीक ऑर्डर पर कोनो भाड़ा नहि लागत।",
        sub2: "कम ऑर्डर पर भाड़ा",
        text2: "₹5,000 सँ कम पर ₹99 सँ शुरू होएबला सामान्य भाड़ा लागत।",
        sub3: "प्रीमियम सदस्य",
        text3: "गोल्ड आ प्लेटिनम सदस्य लेल विशेष भाड़ा छूट भेटत।"
      },
      codRules: {
        title: "7. कैश ऑन डिलीवरी (COD) आ ब्लैकलिस्ट नियम",
        content: "कैश ऑन डिलीवरी (COD) लेल कड़ा नियम:",
        sub1: "नकद सत्यापन",
        text1: "ड्राइवरक टर्मिनल मे पूरा नकद दर्ज भेलाक बादहि OTP विकल्प खुलत।",
        sub2: "अस्वीकार केला पर ब्लैकलिस्ट",
        text2: "नकद नहि देला पर वा बिना कारण माल अस्वीकार केला पर खाता स्थायी रूपेँ ब्लैकलिस्ट भऽ जाएत।"
      },
      damagedCrates: {
        title: "8. टूट-फूट आ लीकेज नियम",
        content: "अनलोडिंगक समय टूटल बोतल भेटला पर तुरंत समाधान:",
        sub1: "दुकान पर जांच",
        text1: "OTP देबा सँ पहिने देखू, ड्राइवर अपन सिस्टम मे दर्ज करत।",
        sub2: "तुरंत क्रेडिट नोट",
        text2: "टूटल सामानक राशि तुरंत वॉलेट मे क्रेडिट भऽ जाएत वा COD सँ कटि जाएत।",
        sub3: "24 घंटाक भीतर सूचना",
        text3: "अंदरूनी डिफेक्ट लेल 24 घंटाक भीतर फोटो संग सपोर्ट टिकट दर्ज करू।"
      },
      failedDelivery: {
        title: "9. दुकान बंद भेला पर नियम",
        content: "दुकान बंद रहला पर:",
        points: [
          "ड्राइवर फोटो प्रमाण दर्ज करत आ 24 घंटा मे पुनः आएत।",
          "मालिक अपन स्टाफ केँ OTP दऽ कऽ माल लऽ सकैत छथि।",
          "2 बेर विफल भेला पर माल गोदाम लौटत आ ₹250 वापसी शुल्क लागत।"
        ]
      },
      support: {
        title: "10. लॉजिस्टिक्स कंट्रोल रूम",
        content: "कोनो जानकारी लेल हमर कंट्रोल रूम सँ संपर्क करू:",
        address: [
          "आशीर्वाद एंटरप्राइजेज ट्रांसपोर्ट कंट्रोल रूम",
          "पटना / मुजफ्फरपुर हाईवे हब, बिहार",
          "हेल्पलाइन: +91 94310 00000",
          "ईमेल: ashirwadenterprisesbihar@gmail.com"
        ]
      }
    }
  },
  mag: {
    title: "वाणिज्यिक शिपिंग आ लॉजिस्टिक्स नीति",
    subtitle: "पेप्सीको आधिकारिक B2B वितरण नियमावली — लाइव जीपीएस ट्रैकिंग, 6-अंक के OTP आ डिपो सेटलमेंट।",
    lastUpdated: "अंतिम अपडेट: 20 अगस्त, 2026",
    legalFramework: "🚚 पेप्सीको अधिकृत लॉजिस्टिक्स",
    complianceBadge: "बिहार फ्रेट एवं GPS मॉनिटरिंग",
    tocTitle: "लॉजिस्टिक्स अध्याय",
    searchPlaceholder: "डिलीवरी नियम, COD, समय खोजा...",
    printText: "🖨️ शिपिंग नीति प्रिंट करा",
    goBack: "← पीछे जावा",
    sections: {
      overview: {
        title: "1. वितरण नेटवर्क आ क्षेत्र",
        content: "आशीर्वाद एंटरप्राइजेज बिहार मे पेप्सीको इंडिया के आधिकारिक वितरक हे। हमनी के वितरण व्यवस्था खुदरा आ थोक व्यापारी के सेवा ला हे।",
        sub1: "केंद्रीय गोदाम",
        text1: "सब ऑर्डर बिहार के केंद्रीय गोदाम से सुरक्षित भेजल जा हे।",
        sub2: "गाड़ी के व्यवस्था",
        text2: "पेप्सीको के गाड़ी से समय पर माल दुकान तक पहुंचावल जा हे।"
      },
      timelines: {
        title: "2. डिलीवरी के प्रकार आ समय सीमा",
        content: "व्यापारी आपन जरूरत के हिसाब से विकल्प चुन सकथिन:",
        stages: [
          { title: "मानक डिलीवरी (24–48 घंटा)", text: "थोक B2B ऑर्डर ला 24 घंटा मे गाड़ी रवाना होव हे।" },
          { title: "एक्सप्रेस डिलीवरी (< 12 घंटा)", text: "दुपहरिया 12 बजे से पहिले के ऑर्डर ओही दिन सांझ तक मिलत।" },
          { title: "गोदाम पिकअप (तत्काल)", text: "केंद्रीय गोदाम से बिना भाड़ा के खुद माल उठावा।" },
          { title: "त्योहार विशेष आपूर्ति", text: "छठ, दीवाली, होली ला पहिले से बुक कइल ट्रक।" }
        ]
      },
      cutoff: {
        title: "3. ऑर्डर कट-ऑफ समय",
        content: "सांझ 4:00 बजे से पहिले के ऑर्डर अगिला बिहान के गाड़ी मे लोड होव हे।",
        sub1: "4:00 बजे कट-ऑफ",
        text1: "4:00 बजे के बाद के ऑर्डर अगिला दिन के लोडिंग मे जैतै।",
        sub2: "काम के दिन",
        text2: "सोमवार से शनिवार तक गाड़ी चले हे।",
        sub3: "सार्वजनिक छुट्टी",
        text3: "सरकारी छुट्टी पर डिलीवरी बंद रहे हे।"
      },
      gpsTracking: {
        title: "4. 4-चरणीय डिलीवरी आ GPS ट्रैकिंग",
        content: "हर ऑर्डर 4 गो स्टेज से गुजरे हे:",
        sub1: "स्टेज के चाल",
        text1: "1. पैक्ड -> 2. डिस्पैच्ड -> 3. आउट फॉर डिलीवरी -> 4. डिलीवर्ड।",
        sub2: "ड्राइवर के लाइव लोकेशन",
        text2: "आउट फॉर डिलीवरी के घरी ड्राइवर के फोन नंबर आ नक्शा पर लाइव लोकेशन दिखतै।"
      },
      otpValidation: {
        title: "5. 6-अंक के OTP सत्यापन",
        content: "सुरक्षित डिलीवरी ला 6-अंक के OTP जरूरी हे:",
        points: [
          "ड्राइवर दुकान पर पहुंच के अनलोडिंग शुरू करतै।",
          "मालिक के फोन पर 6 अंक के OTP जेतै।",
          "दुकानदार क्रेट आ सील के गिनती करतै।",
          "OTP देला के बादे डिलीवरी फाइनल मानल जेतै।"
        ]
      },
      charges: {
        title: "6. डिलीवरी भाड़ा आ फ्री डिलीवरी",
        content: "भाड़ा के हिसाब वजन आ दूरी से होव हे।",
        sub1: "फ्री डिलीवरी (₹5,000+)",
        text1: "₹5,000 से बेसी के ऑर्डर पर कवनो भाड़ा ना लागतै।",
        sub2: "कम ऑर्डर पर भाड़ा",
        text2: "₹5,000 से कम पर ₹99 से शुरू होवे वाला सामान्य भाड़ा लागतै।",
        sub3: "प्रीमियम सदस्य",
        text3: "गोल्ड आ प्लेटिनम सदस्य ला विशेष भाड़ा छूट मिलतै।"
      },
      codRules: {
        title: "7. कैश ऑन डिलीवरी (COD) आ ब्लैकलिस्ट नियम",
        content: "कैश ऑन डिलीवरी (COD) ला कड़ा नियम:",
        sub1: "नकद सत्यापन",
        text1: "ड्राइवर के पूरा नकद देला के बादे OTP के ऑप्शन खुलतै।",
        sub2: "मना कइला पर ब्लैकलिस्ट",
        text2: "पैसा ना देला पर या बिना कारण माल ना लेला पर खाता हमेशा ला ब्लैकलिस्ट हो जेतै।"
      },
      damagedCrates: {
        title: "8. टूट-फूट आ लीकेज नियम",
        content: "अनलोडिंग के समय टूटल बोतल मिलला पर तुरंत समाधान:",
        sub1: "दुकान पर जांच",
        text1: "OTP देवे से पहिले देखा, ड्राइवर आपन सिस्टम मे दर्ज करतै।",
        sub2: "तुरंत क्रेडिट नोट",
        text2: "टूटल सामान के पैसा तुरंत वॉलेट मे क्रेडिट हो जेतै या COD से कट जेतै।",
        sub3: "24 घंटा मे सूचना",
        text3: "अंदरूनी खराबी ला 24 घंटा के भीतर फोटो के साथ सपोर्ट टिकट दर्ज करा।"
      },
      failedDelivery: {
        title: "9. दुकान बंद रहला पर नियम",
        content: "दुकान बंद रहला पर:",
        points: [
          "ड्राइवर फोटो प्रमाण दर्ज करतै आ 24 घंटा मे फेरु औतै।",
          "मालिक आपन स्टाफ के OTP देके माल लेवा सकथिन।",
          "2 बेर ना मिलला पर माल गोदाम लौटतै आ ₹250 वापसी चार्ज लगतै।"
        ]
      },
      support: {
        title: "10. लॉजिस्टिक्स कंट्रोल रूम",
        content: "कवनो जानकारी ला हमनी के कंट्रोल रूम से संपर्क करा:",
        address: [
          "आशीर्वाद एंटरप्राइजेज ट्रांसपोर्ट कंट्रोल रूम",
          "पटना / मुजफ्फरपुर हाईवे हब, बिहार",
          "हेल्पलाइन: +91 94310 00000",
          "ईमेल: ashirwadenterprisesbihar@gmail.com"
        ]
      }
    }
  }
}

