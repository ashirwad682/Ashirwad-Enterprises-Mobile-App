import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Linking,
  Alert,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { AshirwadCard } from '@ashirwad/ui';

type PolicyType = 'terms' | 'privacy' | 'shipping' | 'refund';

interface PolicySection {
  num: string;
  title: string;
  content: string;
  bullets?: string[];
}

const POLICIES_DATA: Record<
  PolicyType,
  {
    title: string;
    badge: string;
    lastUpdated: string;
    intro: string;
    sections: PolicySection[];
  }
> = {
  terms: {
    title: 'Terms & Conditions',
    badge: '📜 Commercial Agreement',
    lastUpdated: 'August 20, 2026',
    intro:
      'Official B2B commercial agreement covering wholesale catalog ordering, Checkout COD policies, slab pricing, doorstep OTP handshakes, returns, and depot route settlements.',
    sections: [
      {
        num: '01',
        title: '1. Agreement to Terms & Commercial Scope',
        content:
          'By accessing, registering with, or placing commercial orders through the Ashirwad Enterprises distribution management portal ("Platform"), you enter into a legally binding contract with Ashirwad Enterprises ("Company," "we," "us," or "our"), an Authorized Wholesale Distributor operating across designated territories in Bihar, India. These Terms govern all commercial catalog transactions, retailer registrations, checkout policies, delivery routing protocols, credit arrangements, and dispute resolutions.',
      },
      {
        num: '02',
        title: '2. Business Registration, KYC & Account Approval',
        content:
          'Commercial purchasing privileges are strictly reserved for verified retail businesses, institutional buyers, and authorized merchants.',
        bullets: [
          'Mandatory Email & OTP Verification: Every registrant must complete 2-step verification before accessing dashboards.',
          'Administrative Review: All accounts are locked until our depot administration audits credentials (GSTIN / Trade License) and activates the account.',
          'Single Business Entity Rule: Each retail establishment is permitted a single primary commercial account.',
        ],
      },
      {
        num: '03',
        title: '3. Wholesale Catalog, Slab Pricing & Minimum Orders',
        content:
          'All catalog prices are listed in Indian Rupees (INR) and are subject to commercial volume tiers and applicable statutory GST.',
        bullets: [
          'Automated Slab Pricing: Wholesale unit prices dynamically decrease as order quantities reach predetermined crate/case tiers.',
          'Coupons & Wallet: Promotional vouchers are subject to individual expiry dates. Wallet credits can be redeemed at checkout.',
          'Minimum Order Quantities: Wholesale orders may be subject to minimum crate thresholds to optimize logistics.',
        ],
      },
      {
        num: '04',
        title: '4. Checkout Policies & Mandatory Cash on Delivery (COD) Rules',
        content:
          'Orders confirmed at checkout are legally binding purchase orders subject to strict fulfillment rules:',
        bullets: [
          'Mandatory COD Acknowledgment: Retailer must acknowledge the COD policy. Failure to provide exact payment upon arrival results in permanent account blacklisting.',
          'Real-Time Stock Validation: Checkout verifies live depot inventory before final submission.',
          'Cancellation Cutoff: Orders may be cancelled via dashboard only while status is "Packed" or "Pending Dispatch". Once dispatched, cancellation is disabled.',
        ],
      },
      {
        num: '05',
        title: '5. Payments, Credit Terms & GST Invoicing',
        content:
          'Prepaid Digital Channels (UPI, Net Banking, Debit/Credit Cards processed via Razorpay) or Cash on Delivery (COD). Every fulfilled order is accompanied by a compliant GST Tax Invoice with HSN codes.',
      },
      {
        num: '06',
        title: '6. 4-Stage Fulfillment & Live Route Tracking',
        content:
          'Orders transition through an auditable 4-stage logistics pipeline with real-time status updates: 1. Packed 📦 → 2. Dispatched 🚚 → 3. Out for Delivery 🛵 → 4. Delivered 🎉.',
      },
      {
        num: '07',
        title: '7. Doorstep Cash Validation & Collection Audit',
        content:
          'For COD consignments, delivery partners are prohibited from completing delivery until the exact collected cash amount is counted and entered into the delivery application.',
      },
      {
        num: '08',
        title: '8. Secure 6-Digit Doorstep OTP Handshake',
        content:
          'Physical delivery handoff is authenticated through a unique 6-digit OTP transmitted exclusively to the customer. Entry and verification marks the legal transfer of goods.',
      },
      {
        num: '09',
        title: '9. Returns, Damaged Goods & Expiry Protocol',
        content:
          'Immediate Doorstep Rejection: If crates exhibit physical damage or seal tampering, refuse damaged units prior to OTP verification. Defect reporting window is 24 hours with photos.',
      },
      {
        num: '10',
        title: '10. Depot Cash Reconciliation & Route Settlements',
        content:
          'Physical currency returned by delivery associates is reconciled against digital order ledgers at the end of each shift with formula: Discrepancy = Cash Returned - Invoiced Collections.',
      },
      {
        num: '11',
        title: '11. Support Helpdesk, Disputes & Arbitration',
        content:
          'Retailers can submit support tickets through the dashboard. Unresolved disputes shall be subject to amicable mutual negotiation, governed by the courts in Bihar, India.',
      },
      {
        num: '12',
        title: '12. Intellectual Property & Brand Trademarks',
        content:
          'All trademarks, brand insignias, product names, and trade identities presented on this platform are property of their respective brand owners and manufacturers.',
      },
      {
        num: '13',
        title: '13. Limitations of Liability & Force Majeure',
        content:
          'Ashirwad Enterprises shall not be liable for delayed dispatches caused by extreme weather, road blockades, or transit strikes. Total liability shall not exceed invoice value.',
      },
      {
        num: '14',
        title: '14. Official Contact & Commercial Escalation',
        content:
          'Ashirwad Enterprises — Authorized Wholesale Distributor\nDepot & Logistics Operations Hub, Bihar, India\nEmail: ashirwadenterprisesbihar@gmail.com\nHelpline: +91 Operations Desk (Mon–Sat, 8:00 AM – 8:00 PM IST)',
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    badge: '🔒 Data Protection',
    lastUpdated: 'July 14, 2026',
    intro:
      'Transparency regarding how Ashirwad Enterprises collects, stores, verifies, and secures your commercial B2B data across our authorized wholesale distribution network.',
    sections: [
      {
        num: '01',
        title: '1. Introduction & Scope',
        content:
          'This Privacy Policy describes our practices in connection with information collected through our mobile application, web dashboard, and logistics verification systems for Ashirwad Enterprises in Bihar, India.',
      },
      {
        num: '02',
        title: '2. Commercial Data We Collect',
        content:
          'We collect business name, GSTIN, PAN, shop address, contact full name, verified email, mobile phone number, delivery geolocations, and bank account details for authorized payment reconciliation.',
      },
      {
        num: '03',
        title: '3. Logistics & Live Route Tracking Data',
        content:
          'To orchestrate timely crate dispatches and route allocation, our platform processes real-time GPS location logs of delivery partners and delivery drop-off timestamps.',
      },
      {
        num: '04',
        title: '4. Doorstep Cash & Payment Audit Data',
        content:
          'Doorstep cash collections, OTP verification timestamps, and Razorpay transaction IDs are permanently archived for statutory commercial accounting and tax compliance.',
      },
      {
        num: '05',
        title: '5. Razorpay & Payment Gateway Security',
        content:
          'We do not store complete credit card or debit card numbers on our servers. All digital payments are processed through Razorpay with PCI-DSS Level 1 compliance.',
      },
      {
        num: '06',
        title: '6. Database Security & Row Level Security (RLS)',
        content:
          'All customer and order records stored on our Supabase cloud database are fortified with Row Level Security (RLS) policies ensuring retailers access only their own commercial data.',
      },
      {
        num: '07',
        title: '7. Cookies & Local Cache',
        content:
          'We utilize local mobile storage to retain active session tokens, offline cart states, and volume slab caching for seamless low-latency browsing.',
      },
      {
        num: '08',
        title: '8. User Rights & Data Rectification',
        content:
          'Retailers may update their contact information, delivery addresses, and bank accounts via the Profile screen or request administrative ledger audits.',
      },
      {
        num: '09',
        title: '9. Official Data Protection Contact',
        content:
          'For privacy questions or data deletion requests, contact our Data Desk at ashirwadenterprisesbihar@gmail.com.',
      },
    ],
  },
  shipping: {
    title: 'Shipping & Delivery Policy',
    badge: '🚚 Logistics Framework',
    lastUpdated: 'August 10, 2026',
    intro:
      'Detailed information on fulfillment timelines, dispatch cutoffs, doorstep OTP handshakes, freight charges, and damaged crate handling across our delivery routes.',
    sections: [
      {
        num: '01',
        title: '1. Wholesale Delivery Timelines',
        content:
          'Standard Wholesale Dispatch: Orders confirmed before 12:00 PM are delivered within 24–48 hours across designated route sectors in Bihar.',
        bullets: [
          'Standard Route Delivery: 24 to 48 business hours.',
          'Express Priority Delivery: Same-day or morning delivery guaranteed for VIP Premium partners.',
          'Depot Pickup: Orders marked for self-pickup are ready at the central warehouse within 4 hours.',
        ],
      },
      {
        num: '02',
        title: '2. Daily Order Cutoff Times',
        content:
          'Daily dispatch schedules close strictly at 12:00 PM IST. Orders received after this cutoff transition to the next logistics dispatch cycle.',
      },
      {
        num: '03',
        title: '3. Real-Time GPS Tracking & Driver Allocation',
        content:
          'Once an order enters the "Out for Delivery" state, customers can track the delivery vehicle route and view driver assignment in real time.',
      },
      {
        num: '04',
        title: '4. Delivery OTP Validation',
        content:
          'To ensure secure handoff, drivers cannot mark an order as delivered without the customer providing the 6-digit OTP received via email and SMS.',
      },
      {
        num: '05',
        title: '5. Freight & Delivery Charges',
        content:
          'Orders exceeding minimum volume thresholds qualify for 100% Free Wholesale Delivery. Standard delivery fee is ₹49; Express delivery is ₹99 (Free for VIP Premium).',
      },
      {
        num: '06',
        title: '6. Damaged Crates & Doorstep Inspection',
        content:
          'Retailers must physically inspect bottle seals and crate counts upon vehicle arrival. Any damaged or leaking crates should be rejected on the spot before OTP confirmation.',
      },
    ],
  },
  refund: {
    title: 'Return & Refund Policy',
    badge: '↩️ Commercial Settlement',
    lastUpdated: 'August 15, 2026',
    intro:
      'Clear commercial guidelines regarding return eligibility, defect reporting windows, wallet credit notes, and Razorpay refund turnaround times.',
    sections: [
      {
        num: '01',
        title: '1. Return Eligibility for Wholesale Consignments',
        content:
          'Due to the perishable nature of beverages and packaged snacks, returns are accepted exclusively for physical transit damage, seal compromise, or manufacturing expiry upon arrival.',
      },
      {
        num: '02',
        title: '2. Defect Reporting Window',
        content:
          'Any batch anomaly discovered post-delivery must be reported within 24 hours of delivery by raising a Support Ticket with clear photographic evidence.',
      },
      {
        num: '03',
        title: '3. Refund Methods & Turnaround Times',
        content:
          'Approved refunds are issued via:\n• Instant Wallet Credit: Available immediately for subsequent crate purchases.\n• Razorpay Source Refund: Processed within 5–7 business days to original bank/UPI.\n• Replacement Stock: Delivered on the subsequent scheduled route dispatch.',
      },
      {
        num: '04',
        title: '4. Non-Returnable Items',
        content:
          'Opened crates, broken safety seals, or goods stored under improper temperature conditions post-handshake cannot be returned or refunded.',
      },
      {
        num: '05',
        title: '5. Dispute Resolution Escalation',
        content:
          'For unresolved return claims, contact our Regional Operations Manager or email ashirwadenterprisesbihar@gmail.com with your Order ID.',
      },
    ],
  },
};

export const LegalPolicyScreen: React.FC<{
  navigation: any;
  route?: { params?: { policy?: PolicyType } };
}> = ({ navigation, route }) => {
  const { theme } = useTheme();
  const [activePolicy, setActivePolicy] = useState<PolicyType>(
    route?.params?.policy || 'terms'
  );
  const [searchQuery, setSearchQuery] = useState('');

  const currentPolicy = POLICIES_DATA[activePolicy];

  const filteredSections = currentPolicy.sections.filter((sec) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      sec.title.toLowerCase().includes(q) ||
      sec.content.toLowerCase().includes(q) ||
      sec.bullets?.some((b) => b.toLowerCase().includes(q))
    );
  });

  const handleEmailSupport = () => {
    Linking.openURL(
      'mailto:ashirwadenterprisesbihar@gmail.com?subject=Commercial%20Policy%20Inquiry%20-%20Ashirwad%20Enterprises'
    ).catch(() => {
      Alert.alert('Email Support', 'Contact us at ashirwadenterprisesbihar@gmail.com');
    });
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled={true}
      scrollEventThrottle={16}
      decelerationRate="normal"
      keyboardShouldPersistTaps="handled"
      overScrollMode="always"
    >
      <View style={styles.content}>
        {/* Policy Selector Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsContainer}
        >
          {[
            { key: 'terms', label: '📜 Terms & Conditions' },
            { key: 'privacy', label: '🔒 Privacy Policy' },
            { key: 'shipping', label: '🚚 Shipping Policy' },
            { key: 'refund', label: '↩️ Return & Refund' },
          ].map((tab) => {
            const isActive = activePolicy === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[
                  styles.tabPill,
                  isActive
                    ? { backgroundColor: '#0a1d53', borderColor: '#0a1d53' }
                    : { backgroundColor: '#ffffff', borderColor: '#e2e8f0' },
                ]}
                onPress={() => {
                  setActivePolicy(tab.key as PolicyType);
                  setSearchQuery('');
                }}
              >
                <Text
                  style={[
                    styles.tabPillText,
                    { color: isActive ? '#ffffff' : '#334155' },
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Hero Header Card */}
        <AshirwadCard variant="elevated" style={styles.heroCard}>
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>{currentPolicy.badge}</Text>
          </View>
          <Text style={[styles.heroTitle, { color: theme.textPrimary }]}>
            {currentPolicy.title}
          </Text>
          <Text style={[styles.heroSub, { color: theme.textMuted }]}>
            {currentPolicy.intro}
          </Text>
          <View style={styles.lastUpdatedRow}>
            <Text style={styles.lastUpdatedLabel}>LAST UPDATED:</Text>
            <Text style={styles.lastUpdatedVal}>{currentPolicy.lastUpdated}</Text>
          </View>
        </AshirwadCard>

        {/* In-Policy Search Input */}
        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={[styles.searchInput, { color: theme.textPrimary }]}
            placeholder={`Search ${currentPolicy.title.toLowerCase()} clauses...`}
            placeholderTextColor="#94a3b8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {Boolean(searchQuery) && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Text style={styles.clearSearchText}>✕</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Policy Clauses List */}
        <View style={styles.sectionsList}>
          {filteredSections.map((sec, idx) => (
            <AshirwadCard key={idx} variant="elevated" style={styles.clauseCard}>
              <View style={styles.clauseHeader}>
                <View style={styles.clauseNumBox}>
                  <Text style={styles.clauseNumText}>{sec.num}</Text>
                </View>
                <Text style={[styles.clauseTitle, { color: theme.textPrimary }]}>
                  {sec.title}
                </Text>
              </View>

              <Text style={[styles.clauseContent, { color: theme.textMuted }]}>
                {sec.content}
              </Text>

              {sec.bullets && (
                <View style={styles.bulletsContainer}>
                  {sec.bullets.map((b, bIdx) => (
                    <View key={bIdx} style={styles.bulletItem}>
                      <Text style={styles.bulletDot}>•</Text>
                      <Text style={[styles.bulletText, { color: theme.textPrimary }]}>
                        {b}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </AshirwadCard>
          ))}
        </View>

        {/* Official Contact Footer */}
        <AshirwadCard variant="elevated" style={styles.contactFooterCard}>
          <Text style={styles.footerBrand}>
            Ashirwad Enterprises — Authorized Wholesale Distributor
          </Text>
          <Text style={styles.footerAddress}>
            Depot & Logistics Operations Hub, Bihar, India
          </Text>
          <TouchableOpacity style={styles.emailBtn} onPress={handleEmailSupport}>
            <Text style={styles.emailBtnText}>
              📧 ashirwadenterprisesbihar@gmail.com
            </Text>
          </TouchableOpacity>
        </AshirwadCard>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 120, gap: 14 },

  tabsContainer: { gap: 8, paddingBottom: 4 },
  tabPill: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 6,
  },
  tabPillText: { fontSize: 12.5, fontWeight: '800' },

  heroCard: {
    borderRadius: 18,
    padding: 20,
    gap: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  heroBadge: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  heroBadgeText: { fontSize: 10.5, fontWeight: '800', color: '#1d4ed8' },
  heroTitle: { fontSize: 20, fontWeight: '900', letterSpacing: -0.3 },
  heroSub: { fontSize: 12.5, lineHeight: 18 },
  lastUpdatedRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  lastUpdatedLabel: { fontSize: 10, fontWeight: '800', color: '#64748b' },
  lastUpdatedVal: { fontSize: 10, fontWeight: '700', color: '#0f172a' },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  searchIcon: { fontSize: 15 },
  searchInput: { flex: 1, fontSize: 13 },
  clearSearchText: { fontSize: 14, color: '#94a3b8', paddingHorizontal: 4 },

  sectionsList: { gap: 12 },
  clauseCard: {
    borderRadius: 16,
    padding: 18,
    gap: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  clauseHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  clauseNumBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  clauseNumText: { fontSize: 12, fontWeight: '900', color: '#475569' },
  clauseTitle: { fontSize: 15, fontWeight: '800', flex: 1 },
  clauseContent: { fontSize: 12.5, lineHeight: 19 },
  bulletsContainer: { gap: 6, marginTop: 4, paddingLeft: 4 },
  bulletItem: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  bulletDot: { fontSize: 14, color: '#0a1d53', fontWeight: '900' },
  bulletText: { fontSize: 12, lineHeight: 17, flex: 1 },

  contactFooterCard: {
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  footerBrand: { fontSize: 13, fontWeight: '800', color: '#0f172a', textAlign: 'center' },
  footerAddress: { fontSize: 11.5, color: '#64748b', textAlign: 'center' },
  emailBtn: {
    marginTop: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  emailBtnText: { fontSize: 12, fontWeight: '700', color: '#2563eb' },
});
