import React from 'react';
import {
  LegalPolicyPageLayout,
  LegalPolicyPageConfig,
  LegalPageNavProps,
} from '../components/LegalPolicyPageLayout';

const TERMS_CONFIG: LegalPolicyPageConfig = {
  policyKey: 'terms',
  title: 'Terms & Conditions',
  territory: 'Commercial B2B Agreement',
  icon: '📜',
  badge: '📜 OFFICIAL B2B COMMERCIAL AGREEMENT',
  accentColor: '#004b93',
  lastUpdated: 'Aug 20, 2026',
  effectiveScope: 'Wholesale Portal & Mobile App',
  metricThreeLabel: 'JURISDICTION',
  metricThreeValue: 'Bihar, India',
  intro:
    'Binding commercial terms governing Ashirwad Enterprises wholesale catalog ordering, volume slab pricing, checkout COD acknowledgment, 6-digit doorstep OTP verification, returns, and depot settlements.',
  highlights: [
    'Applies to all verified retailers, merchants, and institutional B2B partners.',
    'Prepaid Razorpay digital checkout & verified Cash on Delivery (COD) supported.',
    'Every fulfilled consignment carries a GST-compliant commercial Tax Invoice.',
  ],
  sections: [
    {
      num: '01',
      title: '1. Agreement to Terms & Commercial Scope',
      content:
        'By registering with or placing orders through the Ashirwad Enterprises distribution platform, you enter into a binding B2B contract with Ashirwad Enterprises, an Authorized Wholesale Distributor operating across Bihar, India. These Terms govern catalog purchasing, KYC verification, pricing tiers, delivery dispatch, credit rules, and dispute resolution.',
    },
    {
      num: '02',
      title: '2. Business Registration, KYC & Account Approval',
      content:
        'Commercial wholesale privileges are strictly reserved for verified retail shops, supermarkets, hospitality venues, and institutional buyers.',
      bullets: [
        'Mandatory OTP & Credential Verification: Registrants must verify registered email and phone credentials.',
        'Statutory Document Audit: Aadhaar, PAN, and optional GSTIN scans are reviewed before full commercial ordering activation.',
        'Single Business Entity Rule: Each retail outlet maintains one authorized primary commercial account.',
      ],
    },
    {
      num: '03',
      title: '3. Wholesale Catalog, Slab Pricing & Minimum Orders',
      content:
        'All prices are denominated in Indian Rupees (INR) per wholesale case/unit and include automatic volume slab discounts.',
      bullets: [
        'Dynamic Slab Tiers: Unit rates automatically step down when carton quantities reach higher volume thresholds.',
        'Promotions & Commercial Wallet: Active coupons and wallet credits apply directly at checkout subject to validity.',
        'Case Quantities: Inventory is sold strictly in sealed distributor case packs as displayed on each SKU card.',
      ],
    },
    {
      num: '04',
      title: '4. Checkout Policies & Mandatory COD Rules',
      content:
        'Orders placed at checkout are binding purchase orders validated against real-time depot stock.',
      bullets: [
        'COD Settlement Commitment: Retailers choosing Cash on Delivery must tender exact invoice payment upon delivery arrival.',
        'Real-Time Stock Safeguard: If stock is exhausted during online payment, an automatic 100% Razorpay reversal is initiated immediately.',
        'Cancellation Cutoff: Orders may be cancelled only prior to depot dispatch.',
      ],
      callout:
        'Note: Repeated COD refusal at doorstep without valid transit defect may suspend COD privileges.',
    },
    {
      num: '05',
      title: '5. Payments, Credit Terms & GST Invoicing',
      content:
        'Payments are accepted via Razorpay (UPI, Cards, NetBanking), Ashirwad Commercial Wallet, or authorized COD. Every fulfilled shipment includes a digital Tax Invoice PDF displaying HSN codes, CGST/SGST breakup, and total payable.',
    },
    {
      num: '06',
      title: '6. 4-Stage Fulfillment & Live Route Tracking',
      content:
        'Shipments move through an auditable fulfillment workflow: Packed 📦 → Dispatched 🚚 → Out for Delivery 🛵 → Delivered 🎉, with live telemetry and timestamp audit logs.',
    },
    {
      num: '07',
      title: '7. Doorstep Cash Validation & Collection Audit',
      content:
        'For COD consignments, delivery executives record exact cash collected in the fleet portal prior to handoff completion.',
    },
    {
      num: '08',
      title: '8. Secure 6-Digit Doorstep OTP Handshake',
      content:
        'Delivery completion is authenticated using a unique 6-digit OTP sent to your registered contact. Sharing the OTP confirms physical receipt of invoiced crates.',
    },
    {
      num: '09',
      title: '9. Returns, Damaged Goods & Expiry Protocol',
      content:
        'Broken seals or transit-damaged cases must be inspected and reported at delivery before OTP confirmation, or logged within 24 hours with photo proof via Support Desk.',
    },
    {
      num: '10',
      title: '10. Depot Cash Reconciliation & Settlements',
      content:
        'End-of-shift depot cash tallies reconcile physical collections against digital invoices to preserve transparent commercial accounting.',
    },
    {
      num: '11',
      title: '11. VIP Partner Annual Membership',
      content:
        'The ₹999/year VIP membership unlocks priority warehouse dispatch, 5 free express deliveries every 4 months, exclusive promotional slabs, and digital QR partner pass. Membership fee is non-refundable upon voluntary early cancellation.',
    },
    {
      num: '12',
      title: '12. Support Helpdesk, Disputes & Arbitration',
      content:
        'Partners may open structured tickets directly from the Support Desk. Unresolved commercial disputes are subject to jurisdiction in Patna, Bihar, India.',
    },
    {
      num: '13',
      title: '13. Intellectual Property & Trademarks',
      content:
        'All product trademarks, brand logos, and trade names displayed in the catalog belong to their respective brand proprietors and PepsiCo.',
    },
    {
      num: '14',
      title: '14. Force Majeure & Official Escalation',
      content:
        'Ashirwad Enterprises is not liable for transit delays caused by severe weather, municipal restrictions, or force majeure events. Official contact: ashirwadenterprisesbihar@gmail.com.',
    },
  ],
};

export const TermsConditionsScreen: React.FC<LegalPageNavProps> = (props) => (
  <LegalPolicyPageLayout {...props} config={TERMS_CONFIG} />
);
