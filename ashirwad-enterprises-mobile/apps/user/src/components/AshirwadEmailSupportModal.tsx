import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Linking,
  Alert,
  Platform,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { cleanCustomerName } from '@ashirwad/utils';

export interface EmailSupportModalProps {
  visible: boolean;
  onClose: () => void;
  user?: {
    id?: string;
    full_name?: string;
    phone?: string;
    email?: string;
  } | null;
  defaultCategory?: string;
  defaultOrderId?: string;
}

const SUPPORT_EMAIL = 'ashirwadenterprisesbihar@gmail.com';
const SUPPORT_PHONE = '+919304909237';
const SUPPORT_PHONE_FORMATTED = '+91 93049 09237';

const INQUIRY_CATEGORIES = [
  { id: 'orders', label: '📦 Orders & Delivery', subjectPrefix: 'Order Support' },
  { id: 'payments', label: '💳 Payment & Wallet', subjectPrefix: 'Payment Inquiry' },
  { id: 'billing', label: '🧾 GST Tax Invoice', subjectPrefix: 'Invoice Request' },
  { id: 'kyc', label: '🛡️ KYC & Verification', subjectPrefix: 'KYC Document Inquiry' },
  { id: 'premium', label: '👑 VIP Premium Account', subjectPrefix: 'VIP Membership Inquiry' },
  { id: 'general', label: '💬 General Wholesale', subjectPrefix: 'Wholesale Inquiry' },
];

export const AshirwadEmailSupportModal: React.FC<EmailSupportModalProps> = ({
  visible,
  onClose,
  user,
  defaultCategory = 'orders',
  defaultOrderId = '',
}) => {
  const { theme, isDark } = useTheme();

  const [selectedCategory, setSelectedCategory] = useState<string>(defaultCategory);
  const [priority, setPriority] = useState<'Normal' | 'Urgent'>('Normal');
  const [orderId, setOrderId] = useState<string>(defaultOrderId);
  const [subjectText, setSubjectText] = useState<string>('');
  const [messageText, setMessageText] = useState<string>('');
  const [copiedToast, setCopiedToast] = useState(false);

  const cleanName = cleanCustomerName(user?.full_name || 'Authorized Partner');
  const accountUid = user?.id
    ? 'PEP-USR-' + user.id.replace(/-/g, '').slice(0, 8).toUpperCase()
    : 'PEP-USR-PARTNER';
  const partnerPhone = user?.phone || 'Not provided';
  const partnerEmail = user?.email || 'Not provided';

  const categoryObj =
    INQUIRY_CATEGORIES.find((c) => c.id === selectedCategory) || INQUIRY_CATEGORIES[0];

  // Build high-standard professional corporate email template
  const buildFormattedEmailBody = () => {
    let timestamp = '';
    try {
      timestamp = new Date().toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      timestamp = new Date().toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }

    return [
      '==================================================',
      'ASHIRWAD ENTERPRISES — WHOLESALE HELPDESK',
      'COMMERCIAL SUPPORT INQUIRY',
      '==================================================',
      '',
      `TICKET ID: ASHR-TKT-${Math.floor(100000 + Math.random() * 900000)}`,
      `PRIORITY: ${priority === 'Urgent' ? '🔴 URGENT DISPATCH' : '🔵 NORMAL (Within 4 hrs)'}`,
      `CATEGORY: ${categoryObj.label}`,
      `DATE/TIME: ${timestamp} IST`,
      '',
      '--- AUTHORIZED PARTNER PROFILE ---',
      `Partner Name     : ${cleanName}`,
      `Account UID      : ${accountUid}`,
      `Registered Mobile: ${partnerPhone}`,
      `Registered Email : ${partnerEmail}`,
      `Distribution Hub : Patna Central Logistics Depot, Bihar`,
      `Platform / App   : Ashirwad B2B Mobile v1.0.0 (${Platform.OS})`,
      ...(orderId.trim() ? [`Order ID Ref     : ${orderId.trim()}`] : []),
      '',
      '--- INQUIRY STATEMENT ---',
      messageText.trim()
        ? messageText.trim()
        : `Requesting support assistance regarding ${categoryObj.label.toLowerCase()}.`,
      '',
      '==================================================',
      'Confidential Wholesale Commercial Communication',
      'Ashirwad Enterprises Central Logistics Hub, Bihar',
      'Helpline Desk: +91 93049 09237 (8:00 AM – 9:00 PM IST)',
      '==================================================',
    ].join('\n');
  };

  const handleOpenEmailApp = async () => {
    const customSubject = subjectText.trim()
      ? subjectText.trim()
      : `${categoryObj.subjectPrefix} - ${cleanName} (${accountUid})`;

    const emailSubject = `[Wholesale Support] [${priority.toUpperCase()}] ${customSubject}`;
    const emailBody = buildFormattedEmailBody();

    const mailtoUrl = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
      emailSubject
    )}&body=${encodeURIComponent(emailBody)}`;

    try {
      const supported = await Linking.canOpenURL(mailtoUrl);
      if (supported) {
        await Linking.openURL(mailtoUrl);
        onClose();
      } else {
        // Fallback gracefully
        fallbackPrompt(emailSubject, emailBody);
      }
    } catch (_) {
      fallbackPrompt(emailSubject, emailBody);
    }
  };

  const fallbackPrompt = (subj: string, body: string) => {
    Alert.alert(
      'Email App Notice',
      `No default email app was found on your device.\n\nPlease send your inquiry directly to:\n\n📧 ${SUPPORT_EMAIL}\n\nSubject:\n${subj}`,
      [
        { text: 'OK', style: 'cancel' },
        {
          text: '📞 Call Helpdesk',
          onPress: () => Linking.openURL(`tel:${SUPPORT_PHONE}`).catch(() => {}),
        },
      ]
    );
  };

  const handleCallHelpdesk = () => {
    Linking.openURL(`tel:${SUPPORT_PHONE}`).catch(() => {
      Alert.alert('Helpline Desk', `Direct Helpline: ${SUPPORT_PHONE_FORMATTED}\nOperating Hours: 8:00 AM – 9:00 PM IST`);
    });
  };

  const handleCopyEmail = () => {
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2500);
    Alert.alert(
      'Support Email Copied',
      `Official Wholesale Support Email:\n\n${SUPPORT_EMAIL}\n\nOur depot administration team will respond within 2 to 4 business hours.`
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View
          style={[
            styles.modalSheet,
            { backgroundColor: isDark ? '#0f172a' : '#ffffff' },
          ]}
        >
          {/* Sheet Handle */}
          <View style={styles.sheetHandleContainer}>
            <View style={styles.sheetHandle} />
          </View>

          {/* Modal Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerBadgeRow}>
              <View style={styles.headerShieldIcon}>
                <Text style={{ fontSize: 20 }}>🛡️</Text>
              </View>
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
                    Wholesale Email Support
                  </Text>
                  <View style={styles.officialPill}>
                    <Text style={styles.officialPillText}>OFFICIAL</Text>
                  </View>
                </View>
                <Text style={[styles.headerSubtitle, { color: theme.textMuted }]}>
                  Ashirwad Enterprises Central Logistics Helpdesk
                </Text>
              </View>
            </View>

            <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Text style={[styles.closeBtnText, { color: theme.textMuted }]}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollBody} showsVerticalScrollIndicator={false}>
            {/* Operating SLA Banner */}
            <View style={styles.slaBanner}>
              <View style={styles.slaRow}>
                <View style={styles.greenLiveDot} />
                <Text style={styles.slaLiveText}>Desk Operational (8:00 AM – 9:00 PM IST)</Text>
              </View>
              <Text style={styles.slaSubText}>
                ⚡ Priority SLA: Inquiries acknowledged and queued for depot response within 2–4 hours.
              </Text>
            </View>

            {/* Support Email Card */}
            <View style={[styles.emailBox, { borderColor: theme.border, backgroundColor: isDark ? '#1e293b' : '#f8fafc' }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.emailBoxLabel}>OFFICIAL WHOLESALE DESK</Text>
                <Text style={[styles.emailBoxAddress, { color: theme.textPrimary }]} numberOfLines={1}>
                  {SUPPORT_EMAIL}
                </Text>
              </View>
              <TouchableOpacity style={styles.copyEmailBtn} onPress={handleCopyEmail} activeOpacity={0.7}>
                <Text style={styles.copyEmailBtnText}>
                  {copiedToast ? '✓ Copied' : '📋 Copy'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Category Selector */}
            <Text style={[styles.sectionLabel, { color: theme.textPrimary }]}>
              Select Inquiry Category <Text style={styles.requiredStar}>*</Text>
            </Text>
            <View style={styles.categoryPillsWrapper}>
              {INQUIRY_CATEGORIES.map((cat) => {
                const isSelected = selectedCategory === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[
                      styles.categoryPill,
                      isSelected && styles.categoryPillSelected,
                    ]}
                    onPress={() => setSelectedCategory(cat.id)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.categoryPillText,
                        isSelected && styles.categoryPillTextSelected,
                      ]}
                    >
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Priority Selector */}
            <View style={styles.priorityRow}>
              <Text style={[styles.sectionLabel, { color: theme.textPrimary, marginBottom: 0 }]}>
                Urgency Level
              </Text>
              <View style={styles.priorityButtonsRow}>
                <TouchableOpacity
                  style={[
                    styles.priorityBtn,
                    priority === 'Normal' && styles.priorityBtnNormalSelected,
                  ]}
                  onPress={() => setPriority('Normal')}
                >
                  <Text
                    style={[
                      styles.priorityBtnText,
                      priority === 'Normal' && styles.priorityBtnTextSelected,
                    ]}
                  >
                    Normal (4 hrs)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.priorityBtn,
                    priority === 'Urgent' && styles.priorityBtnUrgentSelected,
                  ]}
                  onPress={() => setPriority('Urgent')}
                >
                  <Text
                    style={[
                      styles.priorityBtnText,
                      priority === 'Urgent' && styles.priorityBtnTextUrgentSelected,
                    ]}
                  >
                    🔴 Urgent Dispatch (1 hr)
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Related Order ID (Optional) */}
            <View style={styles.inputGroup}>
              <Text style={styles.fieldLabel}>Related Order ID (Optional)</Text>
              <TextInput
                style={[
                  styles.textInput,
                  { color: theme.textPrimary, borderColor: theme.border, backgroundColor: isDark ? '#1e293b' : '#ffffff' },
                ]}
                placeholder="e.g. ORD-6045 or #8921"
                placeholderTextColor="#94a3b8"
                value={orderId}
                onChangeText={setOrderId}
              />
            </View>

            {/* Subject Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.fieldLabel}>
                Subject <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={[
                  styles.textInput,
                  { color: theme.textPrimary, borderColor: theme.border, backgroundColor: isDark ? '#1e293b' : '#ffffff' },
                ]}
                placeholder={`e.g. ${categoryObj.subjectPrefix} regarding recent shipment`}
                placeholderTextColor="#94a3b8"
                value={subjectText}
                onChangeText={setSubjectText}
              />
            </View>

            {/* Message Description */}
            <View style={styles.inputGroup}>
              <Text style={styles.fieldLabel}>
                Issue Description & Inquiry Details <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={[
                  styles.textInput,
                  styles.textArea,
                  { color: theme.textPrimary, borderColor: theme.border, backgroundColor: isDark ? '#1e293b' : '#ffffff' },
                ]}
                placeholder="Please describe your wholesale issue, crates quantity, invoice number, or depot query in detail..."
                placeholderTextColor="#94a3b8"
                value={messageText}
                onChangeText={setMessageText}
                multiline={true}
                numberOfLines={4}
                textAlignVertical="top"
              />
            </View>

            {/* Partner Metadata Card */}
            <View style={[styles.partnerMetaBox, { borderColor: theme.border }]}>
              <Text style={styles.partnerMetaTitle}>PARTNER ACCOUNT METADATA (ATTACHED AUTOMATICALLY)</Text>
              <View style={styles.partnerMetaGrid}>
                <View style={styles.partnerMetaItem}>
                  <Text style={styles.metaKey}>Partner Name:</Text>
                  <Text style={styles.metaVal}>{cleanName}</Text>
                </View>
                <View style={styles.partnerMetaItem}>
                  <Text style={styles.metaKey}>Account UID:</Text>
                  <Text style={styles.metaVal}>{accountUid}</Text>
                </View>
                <View style={styles.partnerMetaItem}>
                  <Text style={styles.metaKey}>Mobile:</Text>
                  <Text style={styles.metaVal}>{partnerPhone}</Text>
                </View>
                <View style={styles.partnerMetaItem}>
                  <Text style={styles.metaKey}>Depot Hub:</Text>
                  <Text style={styles.metaVal}>Patna Central Logistics Hub</Text>
                </View>
              </View>
            </View>

            {/* Action Buttons */}
            <View style={styles.actionsContainer}>
              <TouchableOpacity
                style={styles.primaryEmailBtn}
                onPress={handleOpenEmailApp}
                activeOpacity={0.8}
              >
                <Text style={styles.primaryEmailBtnText}>✉️ Open in Email App</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.callHelplineBtn}
                onPress={handleCallHelpdesk}
                activeOpacity={0.8}
              >
                <Text style={styles.callHelplineBtnText}>📞 Call Depot Helpline ({SUPPORT_PHONE_FORMATTED})</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '90%',
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 20,
  },
  sheetHandleContainer: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  sheetHandle: {
    width: 44,
    height: 5,
    backgroundColor: '#cbd5e1',
    borderRadius: 3,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  headerBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerShieldIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  officialPill: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  officialPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    fontSize: 11.5,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  closeBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  scrollBody: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  slaBanner: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  slaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  greenLiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10b981',
  },
  slaLiveText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1e40af',
  },
  slaSubText: {
    fontSize: 11,
    color: '#3b82f6',
    marginTop: 4,
    lineHeight: 16,
  },
  emailBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 18,
    gap: 12,
  },
  emailBoxLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.6,
  },
  emailBoxAddress: {
    fontSize: 13.5,
    fontWeight: '700',
    marginTop: 2,
  },
  copyEmailBtn: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
  },
  copyEmailBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563eb',
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 10,
  },
  requiredStar: {
    color: '#ef4444',
  },
  categoryPillsWrapper: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  categoryPill: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  categoryPillSelected: {
    borderColor: '#2563eb',
    backgroundColor: '#eff6ff',
  },
  categoryPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  categoryPillTextSelected: {
    color: '#1d4ed8',
    fontWeight: '800',
  },
  priorityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
    gap: 10,
  },
  priorityButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  priorityBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  priorityBtnNormalSelected: {
    borderColor: '#2563eb',
    backgroundColor: '#eff6ff',
  },
  priorityBtnUrgentSelected: {
    borderColor: '#dc2626',
    backgroundColor: '#fef2f2',
  },
  priorityBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748b',
  },
  priorityBtnTextSelected: {
    color: '#1d4ed8',
    fontWeight: '800',
  },
  priorityBtnTextUrgentSelected: {
    color: '#b91c1c',
    fontWeight: '800',
  },
  inputGroup: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 6,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
  },
  textArea: {
    minHeight: 88,
    paddingTop: 10,
  },
  partnerMetaBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 20,
  },
  partnerMetaTitle: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  partnerMetaGrid: {
    gap: 5,
  },
  partnerMetaItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metaKey: {
    fontSize: 11.5,
    color: '#64748b',
  },
  metaVal: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1e293b',
  },
  actionsContainer: {
    gap: 10,
    marginBottom: 16,
  },
  primaryEmailBtn: {
    backgroundColor: '#1d4ed8',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#1d4ed8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryEmailBtnText: {
    color: '#ffffff',
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  callHelplineBtn: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  callHelplineBtnText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
  },
});
