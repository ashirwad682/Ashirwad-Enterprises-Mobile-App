import React from 'react';
import {
  LegalPolicyPageLayout,
  LegalPolicyPageConfig,
  LegalPageNavProps,
} from '../components/LegalPolicyPageLayout';

const PRIVACY_CONFIG: LegalPolicyPageConfig = {
  policyKey: 'privacy',
  title: 'Privacy Policy',
  territory: 'Data Protection & Security',
  icon: '🔒',
  badge: '🔒 DATA PROTECTION & COMPLIANCE',
  accentColor: '#059669',
  lastUpdated: 'Jul 14, 2026',
  effectiveScope: 'Mobile App, Auth & Cloud Vault',
  metricThreeLabel: 'SECURITY',
  metricThreeValue: 'RLS + TLS',
  intro:
    'Full transparency on how Ashirwad Enterprises collects, encrypts, audits, and safeguards your B2B partner profile, KYC documents, bank payout details, and transaction telemetry.',
  highlights: [
    'Row Level Security (RLS) isolates each retailer account and order ledger.',
    'Razorpay handles all card/UPI credentials under PCI-DSS Level 1 compliance.',
    'Biometrics & 4-digit App Lock PIN remain encrypted locally on your device.',
  ],
  sections: [
    {
      num: '01',
      title: '1. Introduction & Privacy Scope',
      content:
        'This Privacy Policy explains how Ashirwad Enterprises collects, uses, and protects personal and commercial information across our iOS/Android mobile apps, web portal, and warehouse logistics systems.',
    },
    {
      num: '02',
      title: '2. Commercial & KYC Information Collected',
      content:
        'We process only information strictly required for wholesale commerce, statutory taxation, and payout verification:',
      bullets: [
        'Partner Identity: Full name, shop/business name, registered email, and verified mobile number.',
        'KYC Compliance Vault: Encrypted Aadhaar, PAN, and GST certificate files uploaded for verification.',
        'Settlement Details: Verified bank account number, IFSC branch metadata, and optional UPI ID for refunds.',
      ],
    },
    {
      num: '03',
      title: '3. Delivery Coordinates & Fleet Telemetry',
      content:
        'Saved shop/warehouse addresses, pincodes, and dispatch GPS logs are used strictly to route freight accurately and verify doorstep handover timestamps.',
    },
    {
      num: '04',
      title: '4. Payment, OTP & Accounting Audit Records',
      content:
        'Razorpay payment IDs, auto-refund case references, wallet ledger credits, and 6-digit delivery OTP logs are retained for GST accounting and dispute protection.',
    },
    {
      num: '05',
      title: '5. Payment Gateway Security (PCI-DSS)',
      content:
        'We never store raw card numbers, CVVs, or UPI PINs on Ashirwad servers. All digital transactions execute directly through Razorpay’s PCI-DSS Level 1 certified gateway.',
    },
    {
      num: '06',
      title: '6. Cloud Storage & Row Level Security (RLS)',
      content:
        'User tables, addresses, bank accounts, and verification documents reside in Supabase PostgreSQL protected by strict Row Level Security (RLS) and signed storage URLs.',
    },
    {
      num: '07',
      title: '7. Biometrics, App Lock & Local Caching',
      content:
        'Face ID / Fingerprint prompts use native iOS/Android secure enclaves without uploading biometric templates. Offline caches store non-sensitive catalog/product preferences in encrypted local storage.',
    },
    {
      num: '08',
      title: '8. Notifications & Session Audit Log',
      content:
        'Push tokens and active session telemetry (device model, IP region, and timestamp) allow you to monitor logins and receive real-time order, refund, and security alerts.',
    },
    {
      num: '09',
      title: '9. Your Rights, Updates & Account Deletion',
      content:
        'Partners may update profile/bank/address details anytime in Profile & Settings, or permanently delete their account using OTP-verified account deletion with confirmation audit email.',
      callout:
        'Upon confirmed account deletion, active credentials are revoked and a final deletion receipt is emailed.',
    },
    {
      num: '10',
      title: '10. Data Protection Desk Contact',
      content:
        'For privacy inquiries, KYC document audits, or data requests, email our Compliance & Data Desk at ashirwadenterprisesbihar@gmail.com.',
    },
  ],
};

export const PrivacyPolicyScreen: React.FC<LegalPageNavProps> = (props) => (
  <LegalPolicyPageLayout {...props} config={PRIVACY_CONFIG} />
);
