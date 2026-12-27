import React from 'react';
import {
  LegalPolicyPageLayout,
  LegalPolicyPageConfig,
  LegalPageNavProps,
} from '../components/LegalPolicyPageLayout';

const REFUND_CONFIG: LegalPolicyPageConfig = {
  policyKey: 'refund',
  title: 'Return & Refund Policy',
  territory: 'Claims & Auto-Refunds',
  icon: '↩️',
  badge: '↩️ COMMERCIAL SETTLEMENT & REVERSALS',
  accentColor: '#7c3aed',
  lastUpdated: 'Aug 15, 2026',
  effectiveScope: 'Orders, Wallet & Razorpay Reversals',
  metricThreeLabel: 'BANK TAT',
  metricThreeValue: '3–5 Days',
  intro:
    'Transparent commercial policy covering doorstep return eligibility, 24-hour defect claims, automated Razorpay payment-failure reversals, commercial wallet credits, and escalation support.',
  highlights: [
    '100% automated Razorpay reversal if stock runs out during payment.',
    'Report transit damage or seal defects within 24 hours with photo proof.',
    'Track live refund status anytime in the Refund Status & Tracking page.',
  ],
  sections: [
    {
      num: '01',
      title: '1. Return Eligibility for Wholesale Consignments',
      content:
        'Because beverage crates and snack cartons are consumable FMCG inventory, returns are accepted exclusively under verified commercial conditions:',
      bullets: [
        'Physical Transit Damage: Crushed cartons, leaking caps, or shattered bottles noticed at delivery.',
        'Tampered or Broken Factory Seals: Unsealed cases rejected prior to OTP confirmation.',
        'Short-Life / Batch Discrepancy: Wrong SKU or short-dated batch verified against invoice.',
      ],
    },
    {
      num: '02',
      title: '2. 24-Hour Post-Delivery Defect Window',
      content:
        'Any concealed batch defect discovered after unpacking must be logged within 24 hours of delivery via Support Desk with clear photos of the batch code, invoice ID, and affected units.',
    },
    {
      num: '03',
      title: '3. Automated Payment Safeguard Reversals',
      content:
        'If an online Razorpay payment succeeds but final stock verification or server validation halts order creation, the platform automatically initiates a 100% full refund reversal and logs a trackable Case Reference in Refund Status & Tracking.',
      callout:
        'No manual request is needed for stock-safeguard reversals—funds return directly to your source account.',
    },
    {
      num: '04',
      title: '4. Settlement Modes & Turnaround Times',
      content:
        'Approved returns and cancellations settle through your selected or original channel:',
      bullets: [
        'Ashirwad Commercial Wallet: Credited instantly for immediate 1-click reuse on future orders.',
        'Razorpay Source Refund (UPI): Typically reflects within 24–48 hours.',
        'Razorpay Source Refund (Cards / NetBanking): Settles in 3–5 working days per RBI/bank processing.',
        'Stock Replacement: Dispatched on the next scheduled hub route at zero freight cost.',
      ],
    },
    {
      num: '05',
      title: '5. Verified Bank Account Reversals',
      content:
        'For COD rebates or manual bank settlements, ensure your IFSC-verified bank account is saved and approved under Profile & Business → Bank Account Details.',
    },
    {
      num: '06',
      title: '6. Non-Returnable & Excluded Goods',
      content:
        'Retailer-opened crates without factory defect, goods stored improperly after OTP acceptance, and expired promotional items held past saleable shelf window are ineligible for return.',
    },
    {
      num: '07',
      title: '7. Pre-Dispatch Order Cancellations',
      content:
        'Orders cancelled prior to hub dispatch qualify for 100% refund of prepaid value (or instant wallet credit). VIP Partner annual fees (₹999/yr) are non-refundable once activated.',
    },
    {
      num: '08',
      title: '8. Claims Escalation & Settlement Support',
      content:
        'For delayed bank settlements beyond 5 working days, tap Verify Status in Refund Status & Tracking or contact Settlement Support at ashirwadenterprisesbihar@gmail.com.',
    },
  ],
};

export const ReturnRefundPolicyScreen: React.FC<LegalPageNavProps> = (props) => (
  <LegalPolicyPageLayout {...props} config={REFUND_CONFIG} />
);
