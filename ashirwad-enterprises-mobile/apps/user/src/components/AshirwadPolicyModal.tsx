import React, { useState, useRef, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Dimensions,
  Platform,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';

export interface PolicyModalProps {
  visible: boolean;
  type: 'terms' | 'privacy';
  isAccepted?: boolean;
  onClose: () => void;
  onAccept: () => void;
  onSwitchType?: (type: 'terms' | 'privacy') => void;
}

const TERMS_SECTIONS = [
  {
    id: 'agreement',
    title: '1. Agreement to Terms & Commercial Scope',
    content:
      'By accessing, registering with, or placing commercial orders through the Ashirwad Enterprises distribution management mobile app, you enter into a legally binding B2B contract with Ashirwad Enterprises, Authorized Distributor operating across designated territories in Bihar, India. These Terms govern all commercial catalog transactions, retailer registrations, checkout policies, delivery routing protocols, credit arrangements, and dispute resolutions.',
  },
  {
    id: 'kyc',
    title: '2. Business Registration, KYC & Account Approval',
    content:
      'Commercial purchasing privileges are strictly reserved for verified retail businesses, institutional buyers, and authorized merchants.\n\n• Mandatory Email & OTP Verification: Every account registrant must provide a valid commercial email address and successfully complete a two-step 6-digit OTP verification.\n• Administrative Review: All newly created accounts are placed in an unverified state. Commercial ordering is unlocked once depot administration audits business credentials (GSTIN / Trade License / Shop Establishment proof) within 24–48 hours.\n• Single Business Entity Rule: Each retail establishment is permitted a single primary commercial account.',
  },
  {
    id: 'pricing',
    title: '3. Wholesale Catalog, Slab Pricing & Minimum Orders',
    content:
      'All catalog prices are listed in Indian Rupees (INR) and are subject to commercial volume tiers and statutory GST.\n\n• Automated Volume-Based Slab Pricing: Wholesale unit prices dynamically decrease as order quantities reach predetermined crate/case tiers. Slabs are calculated and applied automatically at checkout.\n• Promotional Coupons & Wallet Deductions: Digital wallet balances can be partially redeemed at checkout; promotional cashback wallet credits cannot be encashed or transferred to third-party bank accounts.\n• Minimum Order Quantities (MOQ): To optimize route logistics, wholesale orders may be subject to minimum crate thresholds depending on delivery zone classification.',
  },
  {
    id: 'checkout_cod',
    title: '4. Checkout Policies & Mandatory Cash on Delivery (COD) Rules',
    content:
      'Orders confirmed at checkout are legally binding purchase orders subject to strict fulfillment and payment rules:\n\n• Mandatory COD Acknowledgment: When selecting Cash on Delivery (COD) at checkout, the retailer must provide exact payment upon vehicle arrival. Failure to provide exact payment upon arrival results in permanent account suspension and blacklisting.\n• Stock Validation at Checkout: Checkout dynamically verifies real-time depot inventory.\n• Order Cancellation Cutoff: Orders may be cancelled via dashboard only while status remains in "Packed" or "Pending Dispatch" state. Once marked "Dispatched" or "Out for Delivery", cancellation is disabled.',
  },
  {
    id: 'delivery_otp',
    title: '5. Doorstep Delivery & Mandatory OTP Handshake',
    content:
      'To guarantee fulfillment integrity and eradicate consignee fraud:\n\n• Doorstep OTP Verification: The delivery partner is contractually prohibited from releasing physical crates without verifying the 6-digit Doorstep Delivery OTP generated upon driver arrival.\n• Immediate Consignment Inspection: Retailers must inspect delivered crate integrity, sealed bottle caps, and batch dates in the presence of the fleet driver before handing over OTP or cash.',
  },
  {
    id: 'returns',
    title: '6. Returns, Breakages & Auto-Refund Processing',
    content:
      'Claims for transit breakage, missing crates, or manufacturing seal defects must be logged within 24 hours of delivery. Once verified by depot dispatch logs, auto-refunds are disbursed directly to your wholesale wallet balance or original Razorpay payment instrument.',
  },
  {
    id: 'governing_law',
    title: '7. Governing Law & Territorial Jurisdiction',
    content:
      'These Terms shall be governed by and construed in accordance with the laws of the Republic of India. Any legal dispute, arbitration, or statutory claim arising under these Terms shall be subject to the exclusive jurisdiction of the competent courts in Patna, Bihar.',
  },
];

const PRIVACY_SECTIONS = [
  {
    id: 'collection',
    title: '1. Information We Collect for Commercial Operations',
    content:
      'We collect business credentials, owner name, business email, delivery depot coordinates, GSTIN, shop front photographs, and order transaction history solely for B2B supply chain operations.',
  },
  {
    id: 'google_signin',
    title: '2. Google Sign-In & Single Sign-On (SSO)',
    content:
      'When you choose to register or authenticate using Sign in with Google, we securely receive your verified name, email address, and profile photo. We do not access your contacts, private drive data, or Google passwords.',
  },
  {
    id: 'telemetry',
    title: '3. Device Telemetry & Anti-Fraud Security',
    content:
      'To prevent account hijacking and enforce single-retailer territorial licensing, our mobile applications capture device identifier, operating system version, and IP address upon authentication. These logs are encrypted with AES-256 standards.',
  },
  {
    id: 'data_retention',
    title: '4. Commercial Ledger & Data Retention',
    content:
      'Tax invoices, payment gateway reference numbers, and delivery logs are retained for statutory periods in compliance with the GST Act and Indian accounting standards.',
  },
  {
    id: 'contact_privacy',
    title: '5. Grievance Officer & Privacy Inquiries',
    content:
      'For any privacy inquiries or statutory data rectification, contact our Grievance Officer at:\nAshirwad Enterprises Central Depot, Patna, Bihar, India\nEmail: ashirwadenterprisesbihar@gmail.com',
  },
];

export const AshirwadPolicyModal: React.FC<PolicyModalProps> = ({
  visible,
  type,
  isAccepted = false,
  onClose,
  onAccept,
  onSwitchType,
}) => {
  const { isDark } = useTheme();
  const [currentType, setCurrentType] = useState<'terms' | 'privacy'>(type);
  const [searchQuery, setSearchQuery] = useState('');
  const [scrollProgress, setScrollProgress] = useState(isAccepted ? 100 : 0);
  const [hasReachedBottom, setHasReachedBottom] = useState(isAccepted);
  const [containerLayoutH, setContainerLayoutH] = useState(0);
  const [contentH, setContentH] = useState(0);
  const scrollViewRef = useRef<ScrollView>(null);

  useEffect(() => {
    setCurrentType(type);
    setSearchQuery('');
    setHasReachedBottom(isAccepted);
    setScrollProgress(isAccepted ? 100 : 0);
  }, [type, visible, isAccepted]);

  const activeSections = currentType === 'terms' ? TERMS_SECTIONS : PRIVACY_SECTIONS;
  const filteredSections = activeSections.filter(
    (s) =>
      !searchQuery.trim() ||
      s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.content.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Unlock automatically if content fits completely inside visible viewport without scrolling
  useEffect(() => {
    if (!visible) return;
    if (contentH > 0 && containerLayoutH > 0 && contentH <= containerLayoutH + 24 && !searchQuery.trim()) {
      setHasReachedBottom(true);
      setScrollProgress(100);
    }
  }, [visible, contentH, containerLayoutH, searchQuery]);

  const handleScroll = (event: any) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    const paddingToBottom = 30;
    const totalHeight = contentSize.height - layoutMeasurement.height;

    if (totalHeight > 0) {
      const progress = Math.min(100, Math.max(0, Math.round((contentOffset.y / totalHeight) * 100)));
      setScrollProgress(progress);

      if (layoutMeasurement.height + contentOffset.y >= contentSize.height - paddingToBottom) {
        setHasReachedBottom(true);
        setScrollProgress(100);
      }
    } else {
      // Content fits in single screen
      setHasReachedBottom(true);
      setScrollProgress(100);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View
          style={[
            styles.modalContainer,
            {
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(249, 115, 22, 0.3)',
            },
          ]}
        >
          {/* Frosted Modal Header */}
          <View
            style={[
              styles.modalHeader,
              {
                borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)',
              },
            ]}
          >
            <View style={styles.headerTitleRow}>
              <Text style={[styles.modalTitleText, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                {currentType === 'terms' ? '📜 Commercial Terms' : '🔒 Privacy & Security'}
              </Text>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
                <Text style={styles.closeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Type Switcher Tabs */}
            <View style={[styles.tabsRow, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }]}>
              <TouchableOpacity
                onPress={() => {
                  setCurrentType('terms');
                  onSwitchType?.('terms');
                  setHasReachedBottom(false);
                  setScrollProgress(0);
                  scrollViewRef.current?.scrollTo({ y: 0, animated: false });
                }}
                style={[
                  styles.tabButton,
                  currentType === 'terms' && [
                    styles.tabButtonActive,
                    { backgroundColor: isDark ? '#334155' : '#ffffff' },
                  ],
                ]}
              >
                <Text
                  style={[
                    styles.tabButtonText,
                    currentType === 'terms' && styles.tabButtonTextActive,
                    { color: currentType === 'terms' ? '#ea580c' : isDark ? '#94a3b8' : '#64748b' },
                  ]}
                >
                  📜 Terms & Conditions
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setCurrentType('privacy');
                  onSwitchType?.('privacy');
                  setHasReachedBottom(false);
                  setScrollProgress(0);
                  scrollViewRef.current?.scrollTo({ y: 0, animated: false });
                }}
                style={[
                  styles.tabButton,
                  currentType === 'privacy' && [
                    styles.tabButtonActive,
                    { backgroundColor: isDark ? '#334155' : '#ffffff' },
                  ],
                ]}
              >
                <Text
                  style={[
                    styles.tabButtonText,
                    currentType === 'privacy' && styles.tabButtonTextActive,
                    { color: currentType === 'privacy' ? '#ea580c' : isDark ? '#94a3b8' : '#64748b' },
                  ]}
                >
                  🔒 Privacy Policy
                </Text>
              </TouchableOpacity>
            </View>

            {/* Search Filter Box */}
            <View
              style={[
                styles.searchBox,
                {
                  backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                  borderColor: isDark ? '#334155' : '#e2e8f0',
                },
              ]}
            >
              <Text style={{ fontSize: 13, marginRight: 6 }}>🔍</Text>
              <TextInput
                style={[styles.searchInput, { color: isDark ? '#f8fafc' : '#0f172a' }]}
                placeholder="Search clauses (e.g. KYC, delivery, refund...)"
                placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Text style={{ color: '#94a3b8', fontSize: 12 }}>✕</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Scroll Reading Verification Tracker */}
            <View style={styles.progressContainer}>
              <View style={styles.progressBarTrack}>
                <View
                  style={[
                    styles.progressBarFill,
                    {
                      width: `${scrollProgress}%`,
                      backgroundColor: hasReachedBottom ? '#22c55e' : '#f97316',
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  styles.progressLabel,
                  { color: hasReachedBottom ? '#16a34a' : isDark ? '#f97316' : '#ea580c' },
                ]}
              >
                {hasReachedBottom
                  ? '✅ Document Fully Reviewed & Ready to Accept'
                  : `📜 Scroll through all clauses to unlock Accept (${scrollProgress}%)`}
              </Text>
            </View>
          </View>

          {/* Modal Scrollable Clauses Content */}
          <ScrollView
            ref={scrollViewRef}
            style={styles.modalBody}
            contentContainerStyle={styles.modalBodyContent}
            onScroll={handleScroll}
            onLayout={(e) => setContainerLayoutH(e.nativeEvent.layout.height)}
            onContentSizeChange={(_w, h) => setContentH(h)}
            scrollEventThrottle={16}
            nestedScrollEnabled={true}
            showsVerticalScrollIndicator={true}
          >
            {filteredSections.length === 0 ? (
              <View style={styles.emptySearchBox}>
                <Text style={[styles.emptySearchText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  No clauses match "{searchQuery}". Clear search to read all terms.
                </Text>
              </View>
            ) : (
              filteredSections.map((sec) => (
                <View
                  key={sec.id}
                  style={[
                    styles.clauseCard,
                    {
                      backgroundColor: isDark ? 'rgba(30, 41, 59, 0.72)' : '#f8fafc',
                      borderColor: isDark ? 'rgba(71, 85, 105, 0.6)' : '#e2e8f0',
                    },
                  ]}
                >
                  <Text style={[styles.clauseTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                    {sec.title}
                  </Text>
                  <Text style={[styles.clauseContent, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                    {sec.content}
                  </Text>
                </View>
              ))
            )}

            <View style={styles.bottomSentinel}>
              <Text style={[styles.bottomSentinelText, { color: isDark ? '#64748b' : '#94a3b8' }]}>
                — End of Official Legal Document —
              </Text>
            </View>
          </ScrollView>

          {/* Sticky Acceptance Gate Action Bar */}
          <View
            style={[
              styles.modalFooter,
              {
                borderTopColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)',
                backgroundColor: isDark ? '#0f172a' : '#ffffff',
              },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.acceptButton,
                hasReachedBottom
                  ? styles.acceptButtonActive
                  : [
                      styles.acceptButtonLocked,
                      {
                        backgroundColor: isDark ? 'rgba(148, 163, 184, 0.16)' : '#f1f5f9',
                        borderColor: isDark ? 'rgba(148, 163, 184, 0.35)' : '#cbd5e1',
                      },
                    ],
              ]}
              disabled={!hasReachedBottom}
              onPress={onAccept}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.acceptButtonText,
                  !hasReachedBottom && { color: isDark ? '#cbd5e1' : '#475569' },
                ]}
              >
                {hasReachedBottom ? '✓ Accept & Mark as Read' : '⏳ Scroll to End to Accept'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.cancelButton,
                { backgroundColor: isDark ? 'rgba(148, 163, 184, 0.14)' : '#f1f5f9' },
              ]}
              onPress={onClose}
              activeOpacity={0.7}
            >
              <Text style={[styles.cancelButtonText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                Close
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 15, 30, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  modalContainer: {
    width: '100%',
    height: Math.min(700, Math.round(SCREEN_HEIGHT * 0.84)),
    maxHeight: Math.min(700, Math.round(SCREEN_HEIGHT * 0.88)),
    flexDirection: 'column',
    borderRadius: 22,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 15,
  },
  modalHeader: {
    padding: 16,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitleText: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(148, 163, 184, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#64748b',
  },
  tabsRow: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 3,
    marginBottom: 10,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    borderRadius: 9,
  },
  tabButtonActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  tabButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tabButtonTextActive: {
    fontWeight: '800',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    padding: 0,
  },
  progressContainer: {
    marginTop: 2,
  },
  progressBarTrack: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
    overflow: 'hidden',
    marginBottom: 4,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  progressLabel: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  modalBody: {
    flex: 1,
    minHeight: 220,
  },
  modalBodyContent: {
    padding: 16,
    paddingBottom: 24,
  },
  emptySearchBox: {
    paddingVertical: 32,
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  emptySearchText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  clauseCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  clauseTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    marginBottom: 6,
  },
  clauseContent: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  bottomSentinel: {
    alignItems: 'center',
    paddingVertical: 18,
  },
  bottomSentinelText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderTopWidth: 1,
    gap: 10,
  },
  acceptButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptButtonActive: {
    backgroundColor: '#ea580c',
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  acceptButtonLocked: {
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.3)',
    borderStyle: 'dashed',
  },
  acceptButtonText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
  },
  cancelButton: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 13,
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
  },
  cancelButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
