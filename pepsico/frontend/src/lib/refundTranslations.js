function getDistributorTitle() {
  try {
    return localStorage.getItem('app_distributor_title') || 'PepsiCo Distributor';
  } catch (_) {
    return 'PepsiCo Distributor';
  }
}

export const refundTranslations = {
  en: {
    title: "Return & Refund Policy",
    get subtitle() {
      return `Order Cancellation & Refund Terms — Ashirwad Enterprises (Authorized ${getDistributorTitle()})`;
    },
    lastUpdated: "Last Updated: October 2024",
    tocTitle: "Policy Index",
    contactSupport: "Need Refund Assistance?",
    contactDesc: "Check order cancellation status or refund timeline with our support desk.",
    sections: {
      eligibility: {
        title: "1. Admin Order Cancellation Requirement",
        content: `At Ashirwad Enterprises, returns and refunds are strictly applicable ONLY if an order is cancelled by the Admin. 

• Admin-Initiated Cancellation: If an order is cancelled from our end by the Administrator (e.g., due to stock unavailability, logistics constraint, or administrative review), a full refund will be automatically triggered.
• No Other Returns / Refund Initiations: Otherwise, refunds will NOT be initiated once an order has been placed, confirmed, or dispatched. Customer-initiated returns or post-delivery refund requests are not entertained unless explicitly cancelled by the Admin.`
      },
      timeframes: {
        title: "2. Refund Processing Timeline (2 to 5 Working Days)",
        content: `When a refund is initiated following an Admin order cancellation:

• Processing Duration: The refund will take 2 to 5 working days to be processed and credited back to the customer's original payment method or bank account.
• Prepaid Online Transactions: For Razorpay / online payments, the funds will reflect in your account within 2 to 5 working days depending on your bank's processing cycles.
• Wallet Credit Option: If preferred, the refunded amount can also be instantly credited to your Ashirwad Wallet for future commercial purchases.`
      },
      refundMethods: {
        title: "3. Approved Refund Payment Modes",
        content: `Once an order is cancelled by the Admin, refunds are processed through one of the following official channels:

• Original Source Account (2–5 Working Days): Returned directly to the credit card, debit card, net banking, or UPI ID used during online checkout.
• Ashirwad Distributor Wallet: Option for instant wallet credit upon customer request.
• B2B Statement Adjustment / Credit Note: For commercial credit accounts, a formal tax Credit Note is issued within 2 to 5 working days.`
      },
      nonReturnable: {
        title: "4. Strict Non-Initiation Policy",
        content: `Please note that refunds will NOT be initiated under the following circumstances:

• Orders that have not been cancelled by the Admin.
• Delivered orders that were successfully verified via OTP during doorstep delivery.
• Customer change-of-mind requests after order placement.
• Storage issues or damage occurring at the retailer's premises post-delivery.`
      },
      disputeResolution: {
        title: "5. Escalation & Customer Support",
        content: `If your order was cancelled by the Admin and your refund has not reflected within 5 working days, please reach out to our accounts desk:

1. Support Ticket: Log a ticket via Dashboard > Support Center with your Order ID.
2. Direct Email: Contact ashirwadenterprisesbihar@gmail.com with your cancellation confirmation details.
3. Phone Helpline: Call +91 94310 00000 / 0612 2345678.`
      }
    }
  },
  hi: {
    title: "वापसी और रिफंड नीति",
    subtitle: "ऑर्डर रद्द करने और रिफंड की शर्तें — आशीर्वाद एंटरप्राइजेज (अधिकृत पेप्सीको वितरक)",
    lastUpdated: "अंतिम अपडेट: अक्टूबर 2024",
    tocTitle: "नीति सूचकांक",
    contactSupport: "रिफंड सहायता चाहिए?",
    contactDesc: "ऑर्डर रद्द करने की स्थिति या रिफंड की समय सीमा की जांच के लिए हमारे सपोर्ट डेस्क से संपर्क करें।",
    sections: {
      eligibility: {
        title: "1. एडमिन ऑर्डर रद्द करने की अनिवार्यता",
        content: `आशीर्वाद एंटरप्राइजेज में, रिटर्न और रिफंड केवल तभी लागू होते हैं जब ऑर्डर एडमिन द्वारा रद्द (Cancel) किया जाता है।

• एडमिन द्वारा रद्द ऑर्डर: यदि हमारे एडमिन द्वारा ऑर्डर रद्द किया जाता है (जैसे कि स्टॉक अनुपलब्धता या लॉजिस्टिक कारणों से), तो 100% रिफंड प्रक्रिया शुरू की जाएगी।
• अन्य स्थितियों में रिफंड नहीं: इसके अलावा, एक बार ऑर्डर देने, पुष्टि होने या डिलीवर होने के बाद कोई रिफंड शुरू नहीं किया जाएगा। ग्राहकों द्वारा दिए गए रिटर्न या रिफंड अनुरोध स्वीकार नहीं किए जाएंगे।`
      },
      timeframes: {
        title: "2. रिफंड प्रक्रिया की समय सीमा (2 से 5 कार्य दिवस)",
        content: `जब एडमिन द्वारा ऑर्डर रद्द करने के बाद रिफंड शुरू किया जाता है:

• प्रक्रिया की अवधि: रिफंड को संसाधित होने और ग्राहक के मूल भुगतान खाते में वापस जमा होने में 2 से 5 कार्य दिवस (2 to 5 Working Days) का समय लगेगा।
• ऑनलाइन भुगतान: रेज़रपे / ऑनलाइन भुगतान के लिए, राशि 2 से 5 कार्य दिवसों के भीतर आपके खाते में दिखाई देगी।
• आशीर्वाद वॉलेट विकल्प: यदि ग्राहक चाहे, तो रिफंड राशि तुरंत उनके आशीर्वाद वॉलेट में जमा की जा सकती है।`
      },
      refundMethods: {
        title: "3. स्वीकृत रिफंड भुगतान के तरीके",
        content: `एडमिन द्वारा ऑर्डर रद्द किए जाने पर रिफंड निम्नलिखित तरीकों से संसाधित किया जाता है:

• मूल भुगतान खाता (2-5 कार्य दिवस): सीधे क्रेडिट/डेबिट कार्ड, नेट बैंकिंग या UPI आईडी में वापस जमा।
• आशीर्वाद वॉलेट क्रेडिट: ग्राहक के अनुरोध पर तुरंत वॉलेट क्रेडिट का विकल्प।
• B2B क्रेडिट नोट: वाणिज्यिक खातों के लिए 2 से 5 कार्य दिवसों के भीतर क्रेडिट नोट जारी किया जाता है।`
      },
      nonReturnable: {
        title: "4. सख्त गैर-रिफंड नियम",
        content: `कृपया ध्यान दें कि निम्नलिखित स्थितियों में रिफंड शुरू नहीं किया जाएगा:

• ऐसे ऑर्डर जो एडमिन द्वारा रद्द नहीं किए गए हैं।
• डिलीवर किए गए ऑर्डर जो ओटीपी के माध्यम से सफलतापूर्वक सत्यापित किए गए थे।
• ऑर्डर देने के बाद ग्राहक द्वारा मन बदलने के अनुरोध।`
      },
      disputeResolution: {
        title: "5. ग्राहक सहायता और शिकायत निवारण",
        content: `यदि आपका ऑर्डर एडमिन द्वारा रद्द कर दिया गया था और आपका रिफंड 5 कार्य दिवसों के भीतर प्राप्त नहीं हुआ है, तो कृपया संपर्क करें:

1. सपोर्ट टिकट: अपने ऑर्डर आईडी के साथ डैशबोर्ड > सपोर्ट सेंटर पर टिकट दर्ज करें।
2. ईमेल सहायता: ashirwadenterprisesbihar@gmail.com पर संपर्क करें।
3. हेल्पलाइन: +91 94310 00000 पर कॉल करें।`
      }
    }
  }
}
