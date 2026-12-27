import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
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
const APP_VERSION = '3.0.0';

interface InquiryCategory {
  id: string;
  icon: string;
  shortLabel: string;
  label: string;
  subjectPrefix: string;
  sampleHint: string;
}

const INQUIRY_CATEGORIES: InquiryCategory[] = [
  {
    id: 'orders',
    icon: '📦',
    shortLabel: 'Orders & Delivery',
    label: 'Orders & Delivery',
    subjectPrefix: 'Order & Dispatch Support',
    sampleHint: 'Dispatch delay, route status, or crate quantity verification',
  },
  {
    id: 'payments',
    icon: '💳',
    shortLabel: 'Payment & Wallet',
    label: 'Payment & Wallet',
    subjectPrefix: 'Payment & Wallet Ledger Inquiry',
    sampleHint: 'Razorpay settlement, refund trace, or wallet balance update',
  },
  {
    id: 'billing',
    icon: '🧾',
    shortLabel: 'GST Tax Invoice',
    label: 'GST Tax Invoice',
    subjectPrefix: 'GST Tax Invoice Request',
    sampleHint: 'Invoice PDF copy, GSTIN update, or credit note query',
  },
  {
    id: 'kyc',
    icon: '🛡️',
    shortLabel: 'KYC & Compliance',
    label: 'KYC & Document Verification',
    subjectPrefix: 'KYC Verification Assistance',
    sampleHint: 'Aadhaar, PAN, or GST certificate approval status check',
  },
  {
    id: 'premium',
    icon: '👑',
    shortLabel: 'VIP Premium',
    label: 'VIP Premium Account',
    subjectPrefix: 'VIP Partner Membership Support',
    sampleHint: 'Priority dispatch slots, VIP slab pricing, or renewal support',
  },
  {
    id: 'general',
    icon: '💬',
    shortLabel: 'General Wholesale',
    label: 'General Wholesale',
    subjectPrefix: 'Wholesale Commercial Inquiry',
    sampleHint: 'Bulk stock inquiry, onboarding, or depot operations question',
  },
];

function createTicketReference(): string {
  return `ASHR-TKT-${Math.floor(100000 + Math.random() * 900000)}`;
}

function getFormattedIstTimestamp(): string {
  try {
    return new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return new Date().toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}

export const AshirwadEmailSupportModal: React.FC<EmailSupportModalProps> = ({
  visible,
  onClose,
  user,
  defaultCategory = 'orders',
  defaultOrderId = '',
}) => {
  const { isDark } = useTheme();

  const [selectedCategory, setSelectedCategory] = useState<string>(defaultCategory);
  const [priority, setPriority] = useState<'Normal' | 'Urgent'>('Normal');
  const [orderId, setOrderId] = useState<string>(defaultOrderId);
  const [subjectText, setSubjectText] = useState<string>('');
  const [messageText, setMessageText] = useState<string>('');
  const [ticketRef, setTicketRef] = useState<string>(() => createTicketReference());
  const [focusedField, setFocusedField] = useState<'order' | 'subject' | 'message' | null>(null);
  const [showEmailPreview, setShowEmailPreview] = useState<boolean>(false);
  const [openingEmail, setOpeningEmail] = useState<boolean>(false);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setSelectedCategory(defaultCategory || 'orders');
    if (defaultOrderId) {
      setOrderId(defaultOrderId);
    }
    setTicketRef(createTicketReference());
    setActionBanner(null);
  }, [visible, defaultCategory, defaultOrderId]);

  const cleanName = cleanCustomerName(user?.full_name || 'Authorized Partner');
  const accountUid = user?.id
    ? 'PEP-USR-' + user.id.replace(/-/g, '').slice(0, 8).toUpperCase()
    : 'PEP-USR-PARTNER';
  const partnerPhone = user?.phone || 'Not provided';
  const partnerEmail = user?.email || 'Not provided';

  const categoryObj = useMemo(
    () => INQUIRY_CATEGORIES.find((c) => c.id === selectedCategory) || INQUIRY_CATEGORIES[0],
    [selectedCategory]
  );

  const palette = useMemo(
    () => ({
      backdrop: 'rgba(15, 23, 42, 0.72)',
      sheetBg: isDark ? '#0b1220' : '#f1f5f9',
      headerBg: isDark ? '#0f172a' : '#ffffff',
      cardBg: isDark ? '#131c31' : '#ffffff',
      cardAltBg: isDark ? '#0f172a' : '#f8fafc',
      inputBg: isDark ? '#0b1220' : '#f8fafc',
      inputFocusBg: isDark ? '#111b30' : '#ffffff',
      border: isDark ? '#243247' : '#e2e8f0',
      inputBorder: isDark ? '#334155' : '#cbd5e1',
      textPrimary: isDark ? '#f8fafc' : '#0f172a',
      textSecondary: isDark ? '#cbd5e1' : '#475569',
      textMuted: isDark ? '#94a3b8' : '#64748b',
      accent: '#1d4ed8',
      accentLight: isDark ? 'rgba(37, 99, 235, 0.16)' : '#eff6ff',
      accentBorder: isDark ? '#3b82f6' : '#93c5fd',
    }),
    [isDark]
  );

  const buildEmailPayload = () => {
    const timestamp = getFormattedIstTimestamp();
    const orderPart = orderId.trim() ? ` [Order ${orderId.trim()}]` : '';
    const customSubject = subjectText.trim()
      ? subjectText.trim()
      : `${categoryObj.subjectPrefix}${orderPart} - ${cleanName} (${accountUid})`;

    const emailSubject = `[Wholesale Support] [${priority.toUpperCase()}] ${customSubject}`;

    const bodyLines = [
      'ASHIRWAD ENTERPRISES — WHOLESALE HELPDESK',
      'COMMERCIAL SUPPORT & DISPATCH INQUIRY',
      '==================================================',
      '',
      `Ticket Reference : ${ticketRef}`,
      `Category         : ${categoryObj.icon} ${categoryObj.label}`,
      `Urgency Level    : ${priority === 'Urgent' ? 'URGENT DISPATCH (Within 1 hr)' : 'NORMAL PRIORITY (Within 4 hrs)'}`,
      `Related Order ID : ${orderId.trim() || 'Not specified'}`,
      `Subject          : ${customSubject}`,
      `Submitted At     : ${timestamp} IST`,
      '',
      '--- ISSUE DESCRIPTION & INQUIRY DETAILS ---',
      messageText.trim()
        ? messageText.trim()
        : `Requesting wholesale support assistance under ${categoryObj.label}.${
            orderId.trim() ? ` Order Reference: ${orderId.trim()}.` : ''
          }`,
      '',
      '--- PARTNER ACCOUNT METADATA ---',
      `Partner Name     : ${cleanName}`,
      `Account UID      : ${accountUid}`,
      `Registered Mobile: ${partnerPhone}`,
      `Registered Email : ${partnerEmail}`,
      'Distribution Hub : Patna Central Logistics Hub, Bihar',
      `App / Platform   : Ashirwad Connect v${APP_VERSION} (${Platform.OS.toUpperCase()})`,
      '',
      '==================================================',
      'Ashirwad Enterprises Central Logistics Helpdesk',
      `Helpline: ${SUPPORT_PHONE_FORMATTED} (8:00 AM - 9:00 PM IST)`,
    ];

    return {
      emailSubject,
      emailBody: bodyLines.join('\n'),
    };
  };

  const tryOpenDirectUrl = async (url: string): Promise<boolean> => {
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      return false;
    }
  };

  const handleOpenEmailApp = async () => {
    if (openingEmail) return;
    setOpeningEmail(true);
    setActionBanner(null);

    try {
      const { emailSubject, emailBody } = buildEmailPayload();
      const encodedTo = encodeURIComponent(SUPPORT_EMAIL);
      const encodedSubject = encodeURIComponent(emailSubject);
      const encodedBody = encodeURIComponent(emailBody);

      // 1. Primary native mailto URI with all prefilled fields (direct openURL without strict canOpenURL blocking)
      const mailtoUrl = `mailto:${SUPPORT_EMAIL}?subject=${encodedSubject}&body=${encodedBody}`;
      const openedMailto = await tryOpenDirectUrl(mailtoUrl);
      if (openedMailto) {
        onClose();
        return;
      }

      // 2. Fallback checks for popular installed clients (Gmail / Outlook)
      const gmailUrl = `googlegmail://co?to=${encodedTo}&subject=${encodedSubject}&body=${encodedBody}`;
      if (await tryOpenDirectUrl(gmailUrl)) {
        onClose();
        return;
      }

      const outlookUrl = `ms-outlook://compose?to=${encodedTo}&subject=${encodedSubject}&body=${encodedBody}`;
      if (await tryOpenDirectUrl(outlookUrl)) {
        onClose();
        return;
      }

      // 3. Final graceful fallback (e.g., iOS Simulator or device with zero email apps configured)
      fallbackPrompt(emailSubject, emailBody);
    } finally {
      setOpeningEmail(false);
    }
  };

  const fallbackPrompt = (subj: string, body: string) => {
    Alert.alert(
      'No Email App Configured',
      `No email client could be launched directly on this device.\n\nYou can share/copy your complete ticket draft (including all fields) to paste in any email app, or call our helpline.\n\nRecipient: ${SUPPORT_EMAIL}`,
      [
        {
          text: 'Share / Copy Draft',
          onPress: () => {
            Share.share(
              {
                title: subj,
                message: `To: ${SUPPORT_EMAIL}\nSubject: ${subj}\n\n${body}`,
              },
              { subject: subj }
            ).catch(() => {});
          },
        },
        {
          text: 'Call Helpline',
          onPress: handleCallHelpdesk,
        },
        { text: 'Close', style: 'cancel' },
      ]
    );
  };

  const handleShareDraft = async () => {
    const { emailSubject, emailBody } = buildEmailPayload();
    try {
      await Share.share(
        {
          title: emailSubject,
          message: `To: ${SUPPORT_EMAIL}\nSubject: ${emailSubject}\n\n${emailBody}`,
        },
        { subject: emailSubject }
      );
    } catch {
      setActionBanner('Unable to open share sheet on this device.');
    }
  };

  const handleShareSupportAddress = async () => {
    try {
      await Share.share({
        title: 'Ashirwad Enterprises Official Support Email',
        message: SUPPORT_EMAIL,
      });
      setActionBanner('Support email ready to copy or send.');
    } catch {
      Alert.alert('Official Wholesale Support Email', SUPPORT_EMAIL);
    }
  };

  const handleCallHelpdesk = () => {
    Linking.openURL(`tel:${SUPPORT_PHONE}`).catch(() => {
      Alert.alert(
        'Depot Helpline Desk',
        `Direct Helpline: ${SUPPORT_PHONE_FORMATTED}\nOperating Hours: 8:00 AM – 9:00 PM IST`
      );
    });
  };

  const handleClearForm = () => {
    setOrderId('');
    setSubjectText('');
    setMessageText('');
    setPriority('Normal');
    setSelectedCategory(defaultCategory || 'orders');
    setTicketRef(createTicketReference());
    setActionBanner('Form fields reset to defaults.');
  };

  const { emailSubject, emailBody } = buildEmailPayload();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.modalBackdrop, { backgroundColor: palette.backdrop }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.modalSheet, { backgroundColor: palette.sheetBg }]}>
          {/* Top Bar & Safe Header */}
          <View
            style={[
              styles.headerCard,
              {
                backgroundColor: palette.headerBg,
                borderBottomColor: palette.border,
              },
            ]}
          >
            <View style={styles.sheetHandleContainer}>
              <View style={[styles.sheetHandle, { backgroundColor: isDark ? '#334155' : '#cbd5e1' }]} />
            </View>

            <View style={styles.headerRow}>
              <View style={[styles.headerCrest, { backgroundColor: palette.accentLight, borderColor: palette.accentBorder }]}>
                <Text style={styles.headerCrestEmoji}>🛡️</Text>
              </View>

              <View style={styles.headerTextCol}>
                <View style={styles.headerTitleWrap}>
                  <Text style={[styles.headerTitle, { color: palette.textPrimary }]} numberOfLines={1}>
                    Wholesale Email Support
                  </Text>
                  <View style={styles.officialPill}>
                    <Text style={styles.officialPillText}>OFFICIAL</Text>
                  </View>
                </View>
                <Text style={[styles.headerSubtitle, { color: palette.textMuted }]} numberOfLines={1}>
                  Ashirwad Central Logistics Helpdesk • {ticketRef}
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.closeBtn, { backgroundColor: palette.cardAltBg, borderColor: palette.border }]}
                onPress={onClose}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityLabel="Close Email Support"
              >
                <Text style={[styles.closeBtnText, { color: palette.textSecondary }]}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Status & Desk Strip */}
            <View
              style={[
                styles.card,
                { backgroundColor: palette.cardBg, borderColor: palette.border },
              ]}
            >
              <View style={styles.slaTopRow}>
                <View style={styles.slaLivePill}>
                  <View style={styles.greenLiveDot} />
                  <Text style={styles.slaLiveText}>DESK LIVE • 8 AM – 9 PM IST</Text>
                </View>
                <View style={[styles.slaTimeBadge, { backgroundColor: palette.accentLight }]}>
                  <Text style={[styles.slaTimeText, { color: palette.accent }]}>2–4 hr SLA</Text>
                </View>
              </View>

              <View
                style={[
                  styles.deskAddressRow,
                  { backgroundColor: palette.cardAltBg, borderColor: palette.border },
                ]}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.deskAddressLabel, { color: palette.textMuted }]}>
                    RECIPIENT SUPPORT DESK
                  </Text>
                  <Text
                    style={[styles.deskAddressVal, { color: palette.textPrimary }]}
                    numberOfLines={1}
                    ellipsizeMode="middle"
                  >
                    {SUPPORT_EMAIL}
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.deskActionBtn, { borderColor: palette.accentBorder, backgroundColor: palette.cardBg }]}
                  onPress={handleShareSupportAddress}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.deskActionBtnText, { color: palette.accent }]}>Copy / Share</Text>
                </TouchableOpacity>
              </View>

              {actionBanner && (
                <Text style={[styles.feedbackNote, { color: palette.accent }]}>{actionBanner}</Text>
              )}
            </View>

            {/* Card 1: Category & Urgency Level */}
            <View
              style={[
                styles.card,
                { backgroundColor: palette.cardBg, borderColor: palette.border },
              ]}
            >
              <View style={styles.cardHeaderRow}>
                <View>
                  <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
                    1. Inquiry Classification
                  </Text>
                  <Text style={[styles.cardHint, { color: palette.textMuted }]}>
                    Routes your ticket to the right depot specialist
                  </Text>
                </View>
                {(orderId.length > 0 || subjectText.length > 0 || messageText.length > 0) && (
                  <TouchableOpacity onPress={handleClearForm} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Text style={[styles.resetText, { color: palette.accent }]}>Reset</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.categoryGrid}>
                {INQUIRY_CATEGORIES.map((cat) => {
                  const isSelected = selectedCategory === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        styles.categoryChip,
                        {
                          backgroundColor: isSelected ? palette.accentLight : palette.cardAltBg,
                          borderColor: isSelected ? '#2563eb' : palette.border,
                        },
                      ]}
                      onPress={() => setSelectedCategory(cat.id)}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.categoryChipEmoji}>{cat.icon}</Text>
                      <Text
                        style={[
                          styles.categoryChipText,
                          { color: isSelected ? '#1d4ed8' : palette.textSecondary },
                          isSelected && styles.categoryChipTextSelected,
                        ]}
                        numberOfLines={1}
                      >
                        {cat.shortLabel}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={[styles.divider, { backgroundColor: palette.border }]} />

              <Text style={[styles.subLabel, { color: palette.textPrimary }]}>Urgency Level</Text>
              <View style={styles.urgencySegmentRow}>
                <TouchableOpacity
                  style={[
                    styles.urgencyCardBtn,
                    {
                      backgroundColor: priority === 'Normal' ? palette.accentLight : palette.cardAltBg,
                      borderColor: priority === 'Normal' ? '#2563eb' : palette.border,
                    },
                  ]}
                  onPress={() => setPriority('Normal')}
                  activeOpacity={0.8}
                >
                  <View style={styles.urgencyTopLine}>
                    <View style={[styles.urgencyDot, { backgroundColor: '#2563eb' }]} />
                    <Text
                      style={[
                        styles.urgencyBtnTitle,
                        { color: priority === 'Normal' ? '#1d4ed8' : palette.textPrimary },
                      ]}
                    >
                      Normal Priority
                    </Text>
                  </View>
                  <Text style={[styles.urgencyBtnSub, { color: palette.textMuted }]}>
                    Standard Queue (2–4 hrs)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.urgencyCardBtn,
                    {
                      backgroundColor:
                        priority === 'Urgent'
                          ? isDark
                            ? 'rgba(220, 38, 38, 0.16)'
                            : '#fef2f2'
                          : palette.cardAltBg,
                      borderColor: priority === 'Urgent' ? '#dc2626' : palette.border,
                    },
                  ]}
                  onPress={() => setPriority('Urgent')}
                  activeOpacity={0.8}
                >
                  <View style={styles.urgencyTopLine}>
                    <View style={[styles.urgencyDot, { backgroundColor: '#dc2626' }]} />
                    <Text
                      style={[
                        styles.urgencyBtnTitle,
                        { color: priority === 'Urgent' ? '#dc2626' : palette.textPrimary },
                      ]}
                    >
                      Urgent Dispatch
                    </Text>
                  </View>
                  <Text style={[styles.urgencyBtnSub, { color: palette.textMuted }]}>
                    Priority Escalation (&lt;1 hr)
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Card 2: Form Fields */}
            <View
              style={[
                styles.card,
                { backgroundColor: palette.cardBg, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.cardTitle, { color: palette.textPrimary, marginBottom: 4 }]}>
                2. Dispatch & Ticket Details
              </Text>
              <Text style={[styles.cardHint, { color: palette.textMuted, marginBottom: 14 }]}>
                All fields below are packaged straight into your email draft
              </Text>

              {/* Related Order ID */}
              <View style={styles.inputGroup}>
                <View style={styles.labelRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                    Related Order ID
                  </Text>
                  <Text style={[styles.optionalBadge, { color: palette.textMuted }]}>Optional</Text>
                </View>
                <View
                  style={[
                    styles.inputShell,
                    {
                      backgroundColor: focusedField === 'order' ? palette.inputFocusBg : palette.inputBg,
                      borderColor: focusedField === 'order' ? '#2563eb' : palette.inputBorder,
                    },
                  ]}
                >
                  <Text style={[styles.inputPrefix, { color: palette.textMuted }]}>#</Text>
                  <TextInput
                    style={[styles.textInputFlex, { color: palette.textPrimary }]}
                    placeholder="e.g. ORD-6045 or 8921"
                    placeholderTextColor="#94a3b8"
                    value={orderId}
                    onChangeText={setOrderId}
                    onFocus={() => setFocusedField('order')}
                    onBlur={() => setFocusedField(null)}
                    autoCapitalize="characters"
                  />
                  {orderId.length > 0 && (
                    <TouchableOpacity onPress={() => setOrderId('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Text style={{ color: '#94a3b8', fontSize: 13, fontWeight: '700' }}>✕</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {/* Subject */}
              <View style={styles.inputGroup}>
                <View style={styles.labelRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                    Subject
                  </Text>
                  <TouchableOpacity
                    onPress={() =>
                      setSubjectText(
                        `${categoryObj.subjectPrefix}${orderId.trim() ? ` (#${orderId.trim()})` : ''}`
                      )
                    }
                  >
                    <Text style={[styles.autoFillLink, { color: palette.accent }]}>Auto-fill title</Text>
                  </TouchableOpacity>
                </View>
                <View
                  style={[
                    styles.inputShell,
                    {
                      backgroundColor: focusedField === 'subject' ? palette.inputFocusBg : palette.inputBg,
                      borderColor: focusedField === 'subject' ? '#2563eb' : palette.inputBorder,
                    },
                  ]}
                >
                  <TextInput
                    style={[styles.textInputFlex, { color: palette.textPrimary }]}
                    placeholder={`e.g. ${categoryObj.subjectPrefix}`}
                    placeholderTextColor="#94a3b8"
                    value={subjectText}
                    onChangeText={setSubjectText}
                    onFocus={() => setFocusedField('subject')}
                    onBlur={() => setFocusedField(null)}
                  />
                  {subjectText.length > 0 && (
                    <TouchableOpacity onPress={() => setSubjectText('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Text style={{ color: '#94a3b8', fontSize: 13, fontWeight: '700' }}>✕</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {/* Description */}
              <View style={[styles.inputGroup, { marginBottom: 0 }]}>
                <View style={styles.labelRow}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                    Issue Description & Inquiry Details
                  </Text>
                  <Text style={[styles.optionalBadge, { color: palette.textMuted }]}>
                    {messageText.length} chars
                  </Text>
                </View>
                <View
                  style={[
                    styles.inputShell,
                    styles.textAreaShell,
                    {
                      backgroundColor: focusedField === 'message' ? palette.inputFocusBg : palette.inputBg,
                      borderColor: focusedField === 'message' ? '#2563eb' : palette.inputBorder,
                    },
                  ]}
                >
                  <TextInput
                    style={[styles.textInputFlex, styles.textAreaInput, { color: palette.textPrimary }]}
                    placeholder={`Describe crates quantity, invoice number, or query (${categoryObj.sampleHint})...`}
                    placeholderTextColor="#94a3b8"
                    value={messageText}
                    onChangeText={setMessageText}
                    onFocus={() => setFocusedField('message')}
                    onBlur={() => setFocusedField(null)}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                  />
                </View>
              </View>
            </View>

            {/* Card 3: Attached Partner Dossier & Payload Preview */}
            <View
              style={[
                styles.card,
                { backgroundColor: palette.cardBg, borderColor: palette.border },
              ]}
            >
              <View style={styles.cardHeaderRow}>
                <View>
                  <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
                    3. Partner Account Dossier
                  </Text>
                  <Text style={[styles.cardHint, { color: palette.textMuted }]}>
                    Automatically included in the outgoing email
                  </Text>
                </View>
                <View style={styles.autoTag}>
                  <Text style={styles.autoTagText}>AUTO-ATTACHED</Text>
                </View>
              </View>

              <View style={[styles.metaTable, { backgroundColor: palette.cardAltBg, borderColor: palette.border }]}>
                <View style={styles.metaRow}>
                  <Text style={[styles.metaKey, { color: palette.textMuted }]}>Partner Name</Text>
                  <Text style={[styles.metaVal, { color: palette.textPrimary }]} numberOfLines={1}>
                    {cleanName}
                  </Text>
                </View>
                <View style={[styles.metaSep, { backgroundColor: palette.border }]} />
                <View style={styles.metaRow}>
                  <Text style={[styles.metaKey, { color: palette.textMuted }]}>Account UID</Text>
                  <Text style={[styles.metaVal, styles.monoText, { color: palette.textPrimary }]}>
                    {accountUid}
                  </Text>
                </View>
                <View style={[styles.metaSep, { backgroundColor: palette.border }]} />
                <View style={styles.metaRow}>
                  <Text style={[styles.metaKey, { color: palette.textMuted }]}>Registered Mobile</Text>
                  <Text style={[styles.metaVal, { color: palette.textPrimary }]}>{partnerPhone}</Text>
                </View>
                <View style={[styles.metaSep, { backgroundColor: palette.border }]} />
                <View style={styles.metaRow}>
                  <Text style={[styles.metaKey, { color: palette.textMuted }]}>Registered Email</Text>
                  <Text style={[styles.metaVal, { color: palette.textPrimary }]} numberOfLines={1}>
                    {partnerEmail}
                  </Text>
                </View>
                <View style={[styles.metaSep, { backgroundColor: palette.border }]} />
                <View style={styles.metaRow}>
                  <Text style={[styles.metaKey, { color: palette.textMuted }]}>Depot Hub</Text>
                  <Text style={[styles.metaVal, { color: palette.textPrimary }]}>
                    Patna Central Logistics Hub
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.previewToggleBtn, { borderColor: palette.border, backgroundColor: palette.cardAltBg }]}
                onPress={() => setShowEmailPreview((prev) => !prev)}
                activeOpacity={0.75}
              >
                <Text style={[styles.previewToggleText, { color: palette.accent }]}>
                  {showEmailPreview ? '▲ Hide Email Draft Preview' : '▼ Preview Exact Email Content'}
                </Text>
              </TouchableOpacity>

              {showEmailPreview && (
                <View style={[styles.previewBox, { backgroundColor: palette.inputBg, borderColor: palette.border }]}>
                  <Text style={[styles.previewSubj, { color: palette.textPrimary }]}>
                    Subject: {emailSubject}
                  </Text>
                  <Text style={[styles.previewBody, { color: palette.textSecondary }]}>
                    {emailBody}
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>

          {/* Docked Bottom Action Footer */}
          <View
            style={[
              styles.footerBar,
              {
                backgroundColor: palette.headerBg,
                borderTopColor: palette.border,
              },
            ]}
          >
            <TouchableOpacity
              style={styles.primaryEmailBtn}
              onPress={handleOpenEmailApp}
              disabled={openingEmail}
              activeOpacity={0.85}
            >
              {openingEmail ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <View style={styles.primaryEmailBtnContent}>
                  <Text style={styles.primaryEmailBtnTitle}>✉️  Open in Email App</Text>
                  <Text style={styles.primaryEmailBtnSub}>
                    Opens immediately with all form & account data pre-filled
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <View style={styles.secondaryActionsRow}>
              <TouchableOpacity
                style={[
                  styles.secondaryBtn,
                  styles.callHelplineBtn,
                  { backgroundColor: palette.cardAltBg, borderColor: palette.border },
                ]}
                onPress={handleCallHelpdesk}
                activeOpacity={0.8}
              >
                <Text style={[styles.secondaryBtnText, { color: palette.textPrimary }]}>
                  📞 Call Helpline ({SUPPORT_PHONE_FORMATTED})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.secondaryBtn,
                  styles.shareDraftBtn,
                  { backgroundColor: palette.accentLight, borderColor: palette.accentBorder },
                ]}
                onPress={handleShareDraft}
                activeOpacity={0.8}
              >
                <Text style={[styles.secondaryBtnText, { color: palette.accent }]}>📤 Share</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '94%',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
    elevation: 24,
  },
  headerCard: {
    borderBottomWidth: 1,
    paddingBottom: 14,
  },
  sheetHandleContainer: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 8,
  },
  sheetHandle: {
    width: 42,
    height: 4.5,
    borderRadius: 3,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    gap: 12,
  },
  headerCrest: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerCrestEmoji: {
    fontSize: 20,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.3,
    flexShrink: 1,
  },
  officialPill: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    flexShrink: 0,
  },
  officialPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#047857',
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  scrollView: {
    flexShrink: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 20,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  slaTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  slaLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  greenLiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10b981',
  },
  slaLiveText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.4,
  },
  slaTimeBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  slaTimeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  deskAddressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  deskAddressLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  deskAddressVal: {
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 2,
  },
  deskActionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
    flexShrink: 0,
  },
  deskActionBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  feedbackNote: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 8,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  cardTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  cardHint: {
    fontSize: 11.5,
    marginTop: 2,
  },
  resetText: {
    fontSize: 12,
    fontWeight: '700',
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 11,
    borderRadius: 12,
    borderWidth: 1.2,
  },
  categoryChipEmoji: {
    fontSize: 13.5,
  },
  categoryChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  categoryChipTextSelected: {
    fontWeight: '800',
  },
  divider: {
    height: 1,
    marginVertical: 14,
  },
  subLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    marginBottom: 9,
  },
  urgencySegmentRow: {
    flexDirection: 'row',
    gap: 10,
  },
  urgencyCardBtn: {
    flex: 1,
    borderWidth: 1.3,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 11,
  },
  urgencyTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  urgencyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  urgencyBtnTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  urgencyBtnSub: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 3,
    paddingLeft: 14,
  },
  inputGroup: {
    marginBottom: 14,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  optionalBadge: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  autoFillLink: {
    fontSize: 11,
    fontWeight: '700',
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.3,
    borderRadius: 13,
    paddingHorizontal: 12,
    minHeight: 44,
    gap: 6,
  },
  textAreaShell: {
    alignItems: 'flex-start',
    paddingVertical: 10,
    minHeight: 110,
  },
  inputPrefix: {
    fontSize: 14,
    fontWeight: '800',
  },
  textInputFlex: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
    paddingVertical: Platform.OS === 'ios' ? 9 : 6,
  },
  textAreaInput: {
    minHeight: 90,
    paddingVertical: 0,
    lineHeight: 19,
  },
  autoTag: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
  },
  autoTagText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#047857',
    letterSpacing: 0.4,
  },
  metaTable: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    gap: 12,
  },
  metaSep: {
    height: 1,
    opacity: 0.65,
  },
  metaKey: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  metaVal: {
    fontSize: 11.5,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'right',
  },
  monoText: {
    fontVariant: ['tabular-nums'],
  },
  previewToggleBtn: {
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 11,
    paddingVertical: 9,
    alignItems: 'center',
  },
  previewToggleText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  previewBox: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  previewSubj: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  previewBody: {
    fontSize: 11,
    lineHeight: 16,
  },
  footerBar: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 30 : 16,
    gap: 9,
  },
  primaryEmailBtn: {
    backgroundColor: '#1d4ed8',
    borderRadius: 15,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1d4ed8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 5,
  },
  primaryEmailBtnContent: {
    alignItems: 'center',
  },
  primaryEmailBtnTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  primaryEmailBtnSub: {
    color: '#dbeafe',
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 2,
  },
  secondaryActionsRow: {
    flexDirection: 'row',
    gap: 9,
  },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callHelplineBtn: {
    flex: 2.3,
  },
  shareDraftBtn: {
    flex: 1,
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
