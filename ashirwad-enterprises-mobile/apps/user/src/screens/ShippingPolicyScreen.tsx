import React from 'react';
import {
  LegalPolicyPageLayout,
  LegalPolicyPageConfig,
  LegalPageNavProps,
} from '../components/LegalPolicyPageLayout';

const SHIPPING_CONFIG: LegalPolicyPageConfig = {
  policyKey: 'shipping',
  title: 'Shipping & Delivery Policy',
  territory: 'Dispatch & Logistics Rules',
  icon: '🚚',
  badge: '🚚 TERRITORY DISPATCH FRAMEWORK',
  accentColor: '#ea580c',
  lastUpdated: 'Aug 10, 2026',
  effectiveScope: 'Bihar & Eastern Depot Routes',
  metricThreeLabel: 'STANDARD ETA',
  metricThreeValue: '24–48 Hours',
  intro:
    'Comprehensive dispatch guidelines covering standard and VIP Express delivery windows, 12:00 PM daily order cutoff, depot self-pickup, fleet tracking, and doorstep OTP confirmation.',
  highlights: [
    'Standard wholesale dispatches arrive within 24–48 business hours.',
    'VIP Partners receive 5 Free Express deliveries per 4-month cycle.',
    '6-digit OTP verification protects every doorstep crate handoff.',
  ],
  sections: [
    {
      num: '01',
      title: '1. Wholesale Delivery Service Tiers',
      content:
        'Ashirwad Enterprises operates scheduled cold-storage and dry-goods fleet routes across designated delivery zones:',
      bullets: [
        'Standard Route Delivery: Delivered within 24 to 48 business hours across active district routes.',
        'VIP Express Priority Dispatch: Priority morning/same-day routing (free for VIP Partners within quota; ₹500 standard freight otherwise).',
        'Warehouse Self-Pickup: Orders marked for depot pickup are staged within 4 working hours of approval.',
      ],
    },
    {
      num: '02',
      title: '2. Daily Dispatch Cutoff Schedule',
      content:
        'Same-day route manifest allocation closes at 12:00 PM IST. Orders placed and approved after 12:00 PM enter the immediately following morning dispatch wave.',
    },
    {
      num: '03',
      title: '3. Real-Time Fleet & Milestone Tracking',
      content:
        'Once approved by the hub manager, Track Order provides live status updates (Packed → Dispatched → Out for Delivery → Delivered) along with assigned courier details and masked contact.',
    },
    {
      num: '04',
      title: '4. Delivery Reschedule & Notice Safeguard',
      content:
        'If extreme weather, route congestion, or vehicle capacity shifts an estimated arrival window, the updated deadline and apology notice appear in Track Order while preserving the original baseline target.',
    },
    {
      num: '05',
      title: '5. Mandatory 6-Digit Doorstep OTP Handshake',
      content:
        'Delivery partners cannot complete an order without verifying your unique 6-digit handover OTP. Never share your OTP prior to counting and inspecting your consignment.',
      callout:
        'Tip: Count crate quantities and verify bottle seals before providing the handover OTP.',
    },
    {
      num: '06',
      title: '6. Freight Charges & Volume Waivers',
      content:
        'Applicable freight charges are displayed transparently at checkout before payment. VIP Gold members enjoy automatic freight waiver up to their active Express Delivery quota.',
    },
    {
      num: '07',
      title: '7. Damaged Crates & Transit Shortage Handling',
      content:
        'Any transit-damaged bottle, torn multipack, or short-shipped crate discovered upon vehicle arrival may be declined directly with the delivery executive before OTP confirmation.',
    },
    {
      num: '08',
      title: '8. Re-Attempt & Logistics Support',
      content:
        'If your shop gate was closed during a delivery attempt, our depot team coordinates one scheduled re-attempt or pickup conversion. Reach Logistics Desk at ashirwadenterprisesbihar@gmail.com.',
    },
  ],
};

export const ShippingPolicyScreen: React.FC<LegalPageNavProps> = (props) => (
  <LegalPolicyPageLayout {...props} config={SHIPPING_CONFIG} />
);
