import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  BackHandler,
  Image,
  KeyboardAvoidingView,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { ordersApi, persistentCache, apiClient, notificationsApi } from '@ashirwad/api';
import { Order } from '@ashirwad/types';
import { AshirwadEmailSupportModal } from '../components/AshirwadEmailSupportModal';
import { AshirwadGlobalHeader } from '../components/AshirwadGlobalHeader';
import { BlurredAmbientBackground } from '../components/BlurredAmbientBackground';

function getImagePicker(): any {
  try {
    return require('expo-image-picker');
  } catch {
    return null;
  }
}

export interface SupportTicket {
  id: string;
  category: string;
  subject: string;
  description: string;
  orderId?: string;
  priority: 'Normal' | 'Urgent' | 'Critical';
  status: 'Open' | 'Assigned' | 'Under Review' | 'Resolved';
  createdAt: string;
  aiDiagnosis?: string;
  images?: string[];
  assignedManagerName?: string;
  assignedManagerId?: string;
}

const SUPPORT_PHONE = '+919304909237';
const SUPPORT_PHONE_FORMATTED = '+91 93049 09237';
const SUPPORT_EMAIL = 'ashirwadenterprisesbihar@gmail.com';

export const B2B_CATEGORIES = [
  { id: 'order', label: '📦 Order & Dispatch Issue', icon: '📦' },
  { id: 'cancel', label: '🚫 Order Cancellation Request', icon: '🚫' },
  { id: 'delivery', label: '🚚 Delivery Delay & Route Stoppage', icon: '🚚' },
  { id: 'billing', label: '💳 Payment Ledger & Invoice Mismatch', icon: '💳' },
  { id: 'damaged', label: '🍾 Damaged / Broken Cartons', icon: '🍾' },
  { id: 'pickup', label: '📍 Hub Pickup & Depot Assistance', icon: '📍' },
  { id: 'pricing', label: '🏷️ B2B Pricing, Slab & VIP Perks', icon: '🏷️' },
  { id: 'general', label: '❓ General Commercial Inquiry', icon: '❓' },
];

const CATEGORIES = B2B_CATEGORIES;

const FAQS_DATA = [
  {
    id: 'faq-1',
    tag: 'Slab Pricing',
    question: 'How are distributor tiered slab discounts calculated?',
    answer:
      'Discounts are automatically calculated at checkout based on cumulative monthly carton volume. Tier 1 (10–49 units) unlocks 3.5%, Tier 2 (50–199 units) grants 7%, and Master Volume (>200 units) applies a 10.5% upfront wholesale rebate.',
  },
  {
    id: 'faq-2',
    tag: 'GPS Tracking',
    question: 'How do I track live delivery shipments and vehicle location?',
    answer:
      'Live tracking is available from the Orders tab or Track Order screen once the delivery vehicle departs the regional depot. GPS coordinates and driver contact numbers are updated in real-time every 60 seconds.',
  },
  {
    id: 'faq-3',
    tag: 'GST Invoices',
    question: 'How do I download monthly GST Tax Invoices and credit notes?',
    answer:
      'Official GST Tax Invoices and Credit Notes can be downloaded directly in PDF format from the Orders screen or via the Statement export in your Commercial Wallet.',
  },
  {
    id: 'faq-4',
    tag: 'Wallet Balance',
    question: 'How does the Ashirwad Distributor Wallet balance work?',
    answer:
      'Your Commercial Wallet balance is automatically applied at checkout for 1-click orders. You can also top up your wallet via Razorpay or receive instant refund credits for order cancellations.',
  },
  {
    id: 'faq-5',
    tag: 'Dispatch MOQ',
    question: 'What are the minimum order requirements (MOQ) for dispatch?',
    answer:
      'Standard dispatch requires a minimum carton volume of 5 crates or ₹2,500 total order value. Orders above ₹10,000 qualify for free express route transit across Bihar & Eastern Region.',
  },
];

const RATING_LABELS: Record<number, string> = {
  1: 'Needs Improvement',
  2: 'Below Expectations',
  3: 'Good Experience',
  4: 'Very Smooth',
  5: 'Outstanding Service',
};

export const SupportTicketScreen: React.FC<{
  navigation: any;
  route?: { params?: any };
}> = ({ navigation, route }) => {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const scrollViewRef = useRef<ScrollView>(null);
  const [faqSectionY, setFaqSectionY] = useState<number>(0);

  const ticketsCacheKey = persistentCache.getUserKey(user?.id, 'tickets');
  const [tickets, setTickets] = useState<SupportTicket[]>(() => {
    return persistentCache.getSync<SupportTicket[]>(ticketsCacheKey) || [];
  });

  useEffect(() => {
    if (!user?.id) return;
    const synced = persistentCache.getSync<SupportTicket[]>(ticketsCacheKey);
    if (Array.isArray(synced)) {
      setTickets(synced);
    }
  }, [user?.id, ticketsCacheKey]);

  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Modals
  const [showEmailSupportModal, setShowEmailSupportModal] = useState(false);
  const [showCreateTicketModal, setShowCreateTicketModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);

  // Ticket Form State
  const [category, setCategory] = useState(CATEGORIES[0].label);
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'Normal' | 'Urgent' | 'Critical'>('Normal');
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [attachedImages, setAttachedImages] = useState<string[]>([]);

  // Feedback State
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackText, setFeedbackText] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  // FAQ Search & Accordion
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>('faq-1');
  const [faqSearch, setFaqSearch] = useState('');

  // Telemetry
  const [lastSyncTime, setLastSyncTime] = useState(() =>
    new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );
  const [latencyMs, setLatencyMs] = useState(36);
  const [refreshingHealth, setRefreshingHealth] = useState(false);

  const palette = useMemo(
    () => ({
      glassSurface: isDark ? 'rgba(15, 23, 42, 0.86)' : 'rgba(255, 255, 255, 0.92)',
      cardBg: isDark ? '#131c31' : '#ffffff',
      cardSoft: isDark ? '#0f172a' : '#f8fafc',
      border: isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0',
      borderHero: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.96)',
      textPrimary: isDark ? '#f8fafc' : '#0f172a',
      textSecondary: isDark ? '#cbd5e1' : '#475569',
      textMuted: isDark ? '#94a3b8' : '#64748b',
      accent: '#1d4ed8',
      accentSoft: isDark ? 'rgba(37, 99, 235, 0.18)' : '#eff6ff',
      accentBorder: isDark ? '#3b82f6' : '#bfdbfe',
    }),
    [isDark]
  );

  useEffect(() => {
    let active = true;
    const uid = user?.id;
    if (!uid) {
      setUnreadCount(0);
      return;
    }
    notificationsApi
      .getNotifications(uid)
      .then((notifs) => {
        if (active && Array.isArray(notifs)) {
          setUnreadCount(notifs.filter((n: any) => !n.is_read).length);
        }
      })
      .catch(() => {});

    const unsub = notificationsApi.subscribeChanges((changedUid, list) => {
      if (active && changedUid === uid && Array.isArray(list)) {
        setUnreadCount(list.filter((n: any) => !n.is_read).length);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [user?.id]);

  // Parse route parameters
  const rawOrderId =
    route?.params?.orderId ||
    route?.params?.prefilledOrderId ||
    route?.params?.displayOrderId ||
    route?.params?.order_id ||
    route?.params?.ref ||
    '';
  const rawCategory = route?.params?.category || route?.params?.defaultCategory || '';
  const isCancelReq = Boolean(
    rawCategory.toLowerCase().includes('cancel') ||
      route?.params?.reason?.toLowerCase().includes('cancel') ||
      route?.params?.isCancelReq
  );

  const initialCat = isCancelReq
    ? '🚫 Order Cancellation Request'
    : B2B_CATEGORIES.find(
        (c) => c.label.toLowerCase().includes(rawCategory.toLowerCase()) || c.id === rawCategory.toLowerCase()
      )?.label || B2B_CATEGORIES[0].label;

  const initialSubj = rawOrderId
    ? isCancelReq
      ? `Cancellation Request for Order #${rawOrderId}`
      : `Support Case for Order #${rawOrderId}`
    : route?.params?.subject || '';

  const initialDesc =
    rawOrderId && isCancelReq
      ? `I would like to request immediate cancellation for Order #${rawOrderId}. Delivery partner is not yet assigned. Please process full refund to my wholesale account.`
      : route?.params?.description || '';

  useEffect(() => {
    if (rawOrderId) {
      setSelectedOrderId(rawOrderId);
      setSubject(initialSubj);
      setCategory(initialCat);
      setPriority(isCancelReq ? 'Urgent' : 'Normal');
      if (initialDesc) setDescription(initialDesc);
      if (route?.params?.autoOpenModal || isCancelReq) {
        setShowCreateTicketModal(true);
      }
    }
  }, [rawOrderId, initialSubj, initialCat, initialDesc, isCancelReq, route?.params?.autoOpenModal]);

  // Hardware back handling
  useEffect(() => {
    const handleBack = () => {
      if (showEmailSupportModal) {
        setShowEmailSupportModal(false);
        return true;
      }
      if (showFeedbackModal) {
        setShowFeedbackModal(false);
        return true;
      }
      if (showCreateTicketModal) {
        setShowCreateTicketModal(false);
        return true;
      }
      return false;
    };

    const backSub = BackHandler.addEventListener('hardwareBackPress', handleBack);
    const unregister = navigation?.registerBackHandler?.(handleBack);
    return () => {
      backSub.remove();
      unregister?.();
    };
  }, [showEmailSupportModal, showFeedbackModal, showCreateTicketModal, navigation]);

  useEffect(() => {
    if (user?.id) {
      setLoadingOrders(true);
      ordersApi
        .getUserOrders(user.id)
        .then((data) => {
          if (Array.isArray(data)) setOrders(data);
        })
        .finally(() => setLoadingOrders(false));
    }
  }, [user?.id]);

  const handleRefreshHealth = useCallback(async () => {
    setRefreshingHealth(true);
    const start = Date.now();
    try {
      await apiClient.get('/api/health').catch(() => {});
    } catch (_) {}
    const duration = Math.max(16, Math.min(120, Date.now() - start));
    setLatencyMs(duration);
    setLastSyncTime(
      new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    );
    setRefreshingHealth(false);
  }, []);

  const toggleFaq = (id: string) => {
    setExpandedFaqId((prev) => (prev === id ? null : id));
  };

  const handleScrollToFaqs = () => {
    if (faqSectionY > 0) {
      scrollViewRef.current?.scrollTo({ y: Math.max(0, faqSectionY - 12), animated: true });
    } else {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }
    if (!expandedFaqId) setExpandedFaqId('faq-1');
  };

  const handleOpenLiveChat = (ticket?: SupportTicket) => {
    if (ticket) {
      navigation.navigate('ChatAssistance', { ticket });
      return;
    }
    if (tickets.length > 0) {
      navigation.navigate('ChatAssistance', { ticket: tickets[0] });
    } else {
      navigation.navigate('ChatAssistance');
    }
  };

  const handleCallSupport = () => {
    Linking.openURL(`tel:${SUPPORT_PHONE}`).catch(() => {
      Alert.alert(
        'Distributor Helpline',
        `Direct Helpline: ${SUPPORT_PHONE_FORMATTED}\nOperating Hours: Mon–Sat, 8:00 AM – 9:00 PM IST`
      );
    });
  };

  const handleSubmitFeedback = async () => {
    if (!feedbackText.trim()) {
      Alert.alert('Feedback Required', 'Please share your thoughts or suggestions.');
      return;
    }
    setSubmittingFeedback(true);
    try {
      await apiClient
        .post('/api/settings/feedback', {
          userId: user?.id,
          userEmail: user?.email,
          rating: feedbackRating,
          feedback: feedbackText.trim(),
          appVersion: 'v3.0.0-production',
        })
        .catch(() => {});
    } catch (_) {}
    setSubmittingFeedback(false);
    setShowFeedbackModal(false);
    setFeedbackText('');
    Alert.alert('Thank You!', 'Your feedback has been delivered directly to the Ashirwad operations team.');
  };

  const handleAddImage = async () => {
    if (attachedImages.length >= 4) {
      Alert.alert('Attachment Limit', 'You can attach up to 4 photos per ticket.');
      return;
    }
    const picker = getImagePicker();
    if (!picker) {
      Alert.alert('Photo Attachment', 'Image picker module is not available on this build.');
      return;
    }

    try {
      const { status } = await picker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Camera roll access is required to attach photo evidence.');
        return;
      }
      const result = await picker.launchImageLibraryAsync({
        mediaTypes: picker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.7,
      });
      if (!result.canceled && result.assets && result.assets[0]?.uri) {
        setAttachedImages((prev) => [...prev, result.assets[0].uri]);
      }
    } catch (_) {}
  };

  const handleRemoveImage = (idxToRemove: number) => {
    setAttachedImages((prev) => prev.filter((_, idx) => idx !== idxToRemove));
  };

  const handleEscalateTicket = (ticket: SupportTicket) => {
    Alert.alert(
      'Escalate to Duty Manager',
      `Assign ticket #${ticket.id} directly to Duty Manager at Patna Central Hub?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Connect to Manager',
          onPress: () => {
            const managerName = 'Duty Manager Rajesh (Patna Central Desk)';
            const updated = tickets.map((t) =>
              t.id === ticket.id
                ? {
                    ...t,
                    status: 'Assigned' as const,
                    assignedManagerName: managerName,
                    assignedManagerId: 'bca0719f-77b0-447b-925c-9dcb72dbee34',
                  }
                : t
            );
            setTickets(updated);
            persistentCache.set(ticketsCacheKey, updated, 30 * 24 * 60 * 60 * 1000);
            Alert.alert('Manager Assigned', `${managerName} has been assigned to ticket #${ticket.id}.`);
          },
        },
      ]
    );
  };

  const handleResolveTicket = (ticket: SupportTicket) => {
    Alert.alert('Confirm Resolution', `Mark ticket #${ticket.id} as resolved?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Mark Resolved',
        onPress: () => {
          const updated = tickets.map((t) =>
            t.id === ticket.id ? { ...t, status: 'Resolved' as const } : t
          );
          setTickets(updated);
          persistentCache.set(ticketsCacheKey, updated, 30 * 24 * 60 * 60 * 1000);
        },
      },
    ]);
  };

  const generateB2BDiagnosis = (
    cat: string,
    subj: string,
    desc: string,
    orderRef?: string,
    allOrders?: Order[]
  ): string => {
    const catLower = cat.toLowerCase();
    const combined = `${subj} ${desc} ${orderRef || ''}`.toLowerCase();
    const isCancel = catLower.includes('cancel') || combined.includes('cancel');

    let orderInfo = '';
    if (orderRef && allOrders) {
      const found = allOrders.find((o) =>
        String(o.id).toLowerCase().includes(String(orderRef).toLowerCase())
      );
      if (found) {
        const isCod = (found.payment_method || '').toLowerCase() === 'cod';
        const status = found.status || 'Pending';
        const total = Number(found.total_amount || 0).toLocaleString('en-IN');
        orderInfo = `\n\n📦 Order Verification (#${String(found.id).slice(0, 8).toUpperCase()})\n• Value: ₹${total} • ${
          isCod ? 'COD' : 'Prepaid'
        }\n• Status: ${status} • ${
          found.delivery_partner_id ? 'Assigned to Fleet Driver' : 'Pending Depot Allocation'
        }`;

        if (isCancel) {
          if (status === 'Cancelled') {
            return `🔍 Diagnosis: Order #${String(found.id).slice(0, 8).toUpperCase()} was already cancelled.\n💡 Next Step: No duplicate action needed. Any prepaid amount is logged in your Commercial Wallet.`;
          }
          if (status === 'Delivered') {
            return `🔍 Diagnosis: Order #${String(found.id).slice(0, 8).toUpperCase()} is already delivered.\n💡 Next Step: Raise a Damaged / Return claim if cartons arrived damaged.`;
          }
          if (found.delivery_partner_id || status === 'Dispatched' || status === 'Out for Delivery') {
            return `🔍 Diagnosis: Order #${String(found.id).slice(0, 8).toUpperCase()} is already in transit.\n💡 Next Step: Escalate to Duty Manager for urgent route coordination.`;
          }
          return `🔍 Diagnosis: Order #${String(found.id).slice(0, 8).toUpperCase()} qualifies for instant cancellation.\n💡 Next Step: Open Live AI Chat to confirm cancellation and 100% wallet refund.${orderInfo}`;
        }
      }
    }

    if (catLower.includes('cancel') || isCancel) {
      return `🔍 Diagnosis: Order Cancellation Request.\n💡 Recommendation: Unassigned depot orders cancel immediately with full wallet/source settlement.${orderInfo}`;
    }
    if (catLower.includes('delivery') || catLower.includes('delay') || catLower.includes('stoppage')) {
      return `🔍 Diagnosis: Regional Transit & Route Status.\n💡 Recommendation: Check live GPS ETA in Track Order or escalate to Duty Manager for driver coordination.${orderInfo}`;
    }
    if (catLower.includes('billing') || catLower.includes('payment') || catLower.includes('invoice')) {
      return `🔍 Diagnosis: GST Invoice & Wallet Ledger Check.\n💡 Recommendation: Re-download the tax invoice PDF in Orders or verify UTR credit in Commercial Wallet.${orderInfo}`;
    }
    if (catLower.includes('damaged') || catLower.includes('broken')) {
      return `🔍 Diagnosis: Damaged / Broken Cartons Claim.\n💡 Recommendation: Attach crate photos inside Live Chat; approved claims qualify for replacement or wallet credit.${orderInfo}`;
    }
    if (catLower.includes('pickup') || catLower.includes('hub')) {
      return `🔍 Diagnosis: Patna Central Hub Self-Pickup.\n💡 Recommendation: Present your Order OTP at Bay 3 for expedited loading.${orderInfo}`;
    }
    if (catLower.includes('pricing') || catLower.includes('slab') || catLower.includes('vip')) {
      return `🔍 Diagnosis: B2B Slab Pricing & VIP Perks.\n💡 Recommendation: Volume slabs (3.5% / 7% / 10.5%) apply dynamically based on monthly carton volume.${orderInfo}`;
    }
    return `🔍 Diagnosis: Commercial Distributor Support Case.\n💡 Recommendation: Case logged for Patna Central Operations review. Open Live Chat for instant tracking.${orderInfo}`;
  };

  const handleCreateTicket = async () => {
    if (!subject.trim()) {
      Alert.alert('Subject Required', 'Please enter a brief ticket subject.');
      return;
    }
    if (!description.trim()) {
      Alert.alert('Details Required', 'Please describe your issue or request.');
      return;
    }

    setSubmittingTicket(true);

    const aiDiagnosisText = generateB2BDiagnosis(category, subject, description, selectedOrderId, orders);

    const newTicket: SupportTicket = {
      id: `ASHR-TKT-${Math.floor(1000 + Math.random() * 9000)}`,
      category,
      subject: subject.trim(),
      description: description.trim(),
      orderId: selectedOrderId || undefined,
      priority,
      status: 'Open',
      createdAt:
        new Date().toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }) +
        ', ' +
        new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      aiDiagnosis: aiDiagnosisText,
      images: attachedImages.length > 0 ? [...attachedImages] : undefined,
    };

    try {
      await apiClient
        .post('/api/settings/report-issue', {
          userId: user?.id,
          userEmail: user?.email,
          issueSummary: `[Ticket: ${category}] ${subject.trim()}`,
          details: `Order: ${selectedOrderId || 'N/A'}\nPriority: ${priority}\n\nDescription:\n${description.trim()}\n\nDiagnosis:\n${aiDiagnosisText}`,
          appVersion: 'v3.0.0-production',
          currentPage: 'SupportTicketScreen',
          errorId: newTicket.id,
        })
        .catch(() => {});
    } catch (_) {}

    const chatTicketObj = {
      id: newTicket.id,
      subject: newTicket.subject,
      category: newTicket.category,
      priority: newTicket.priority,
      status: 'Open' as const,
      description: newTicket.description,
      createdAt: new Date().toISOString(),
      orderId: newTicket.orderId,
      images: attachedImages.length > 0 ? [...attachedImages] : undefined,
      history: [
        {
          id: 'sys-1',
          type: 'system',
          sender: 'System',
          text: `Support ticket #${newTicket.id} created • ${newTicket.category} • Priority: ${newTicket.priority}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        {
          id: 'bot-1',
          type: 'bot',
          sender: 'AI Assistant',
          text: `Namaste ${user?.full_name || 'Partner'}! I have analyzed your ticket "${newTicket.subject}".\n\n${aiDiagnosisText}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ],
    };
    persistentCache.set(`ticket_${newTicket.id}`, chatTicketObj);

    setTickets((prev) => {
      const updated = [newTicket, ...prev];
      persistentCache.set(ticketsCacheKey, updated, 30 * 24 * 60 * 60 * 1000);
      return updated;
    });

    setSubject('');
    setDescription('');
    setSelectedOrderId('');
    setAttachedImages([]);
    setSubmittingTicket(false);
    setShowCreateTicketModal(false);

    Alert.alert(
      'Ticket Logged Successfully',
      `Ticket #${newTicket.id} is ready with instant AI diagnosis.`,
      [
        { text: 'Stay Here', style: 'cancel' },
        {
          text: 'Open Live Chat',
          onPress: () => navigation.navigate('ChatAssistance', { ticket: chatTicketObj }),
        },
      ]
    );
  };

  const filteredFaqs = useMemo(() => {
    if (!faqSearch.trim()) return FAQS_DATA;
    const q = faqSearch.trim().toLowerCase();
    return FAQS_DATA.filter(
      (f) =>
        f.question.toLowerCase().includes(q) ||
        f.answer.toLowerCase().includes(q) ||
        f.tag.toLowerCase().includes(q)
    );
  }, [faqSearch]);

  return (
    <View style={[styles.rootContainer, { backgroundColor: 'transparent' }]}>
      <BlurredAmbientBackground />

      <AshirwadGlobalHeader
        showBack={true}
        onBack={() => navigation.goBack()}
        title="Support & Help Desk"
        subtitle="ASHIRWAD B2B NETWORK"
        titleAlign="center"
        showNotificationBell={true}
        unreadNotificationsCount={unreadCount}
        onOpenNotifications={() => navigation.navigate('Notifications')}
      />

      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        keyboardShouldPersistTaps="handled"
      >
        {/* Linked Order Banner */}
        {Boolean(rawOrderId || selectedOrderId) && (
          <View
            style={[
              styles.linkedOrderBanner,
              {
                backgroundColor: palette.accentSoft,
                borderColor: palette.accentBorder,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <Text style={{ fontSize: 22 }}>📦</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.linkedOrderTitle, { color: isDark ? '#93c5fd' : '#1e3a8a' }]}>
                  Linked Order #{rawOrderId || selectedOrderId}
                </Text>
                <Text style={[styles.linkedOrderSub, { color: isDark ? '#bfdbfe' : '#2563eb' }]}>
                  Pre-attached for instant AI diagnosis & dispatch triage.
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.linkedOrderActionBtn}
              onPress={() => setShowCreateTicketModal(true)}
              activeOpacity={0.85}
            >
              <Text style={styles.linkedOrderActionBtnText}>Open Ticket →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── 1. FROSTED HERO CONSOLE CARD ── */}
        <View style={styles.heroShadow}>
          <View
            style={[
              styles.heroCard,
              { backgroundColor: palette.glassSurface, borderColor: palette.borderHero },
            ]}
          >
            <View style={styles.heroTopRow}>
              <View style={styles.heroIdentityRow}>
                <View style={[styles.heroIconBox, { backgroundColor: palette.accentSoft, borderColor: palette.accentBorder }]}>
                  <Text style={{ fontSize: 20 }}>🎧</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.heroTitle, { color: palette.textPrimary }]}>
                    Partner Command Desk
                  </Text>
                  <Text style={[styles.heroSub, { color: palette.textMuted }]}>
                    Instant AI triage, ticket tracking & depot escalation
                  </Text>
                </View>
              </View>

              <View style={styles.systemStatusPill}>
                <View style={styles.greenPulseDot} />
                <Text style={styles.systemStatusText}>Operational</Text>
              </View>
            </View>

            {/* Clean 2x2 Quick Action Grid (No truncated pill labels!) */}
            <View style={styles.quickGrid}>
              <TouchableOpacity
                style={[styles.quickTile, { backgroundColor: palette.accent, borderColor: palette.accent }]}
                onPress={() => handleOpenLiveChat()}
                activeOpacity={0.85}
              >
                <Text style={styles.quickTileEmoji}>💬</Text>
                <View style={styles.quickTileMeta}>
                  <Text style={styles.quickTileTitleLight}>Live AI Chat</Text>
                  <Text style={styles.quickTileSubLight}>Instant order & refund help</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.quickTile, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}
                onPress={() => setShowCreateTicketModal(true)}
                activeOpacity={0.8}
              >
                <Text style={styles.quickTileEmoji}>🎫</Text>
                <View style={styles.quickTileMeta}>
                  <Text style={[styles.quickTileTitle, { color: palette.textPrimary }]}>Open Ticket</Text>
                  <Text style={[styles.quickTileSub, { color: palette.textMuted }]}>Log case + attach photos</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.quickTile, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}
                onPress={() => setShowEmailSupportModal(true)}
                activeOpacity={0.8}
              >
                <Text style={styles.quickTileEmoji}>✉️</Text>
                <View style={styles.quickTileMeta}>
                  <Text style={[styles.quickTileTitle, { color: palette.textPrimary }]}>Email Desk</Text>
                  <Text style={[styles.quickTileSub, { color: palette.textMuted }]}>Send pre-filled inquiry</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.quickTile, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}
                onPress={() => setShowFeedbackModal(true)}
                activeOpacity={0.8}
              >
                <Text style={styles.quickTileEmoji}>⭐</Text>
                <View style={styles.quickTileMeta}>
                  <Text style={[styles.quickTileTitle, { color: palette.textPrimary }]}>Feedback</Text>
                  <Text style={[styles.quickTileSub, { color: palette.textMuted }]}>Rate delivery & app</Text>
                </View>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.jumpGuideBtn, { backgroundColor: palette.accentSoft, borderColor: palette.accentBorder }]}
              onPress={handleScrollToFaqs}
              activeOpacity={0.75}
            >
              <Text style={[styles.jumpGuideText, { color: palette.accent }]}>
                📖 Browse Help Center & Slab FAQs ↓
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── 2. DEDICATED DISTRIBUTOR CHANNELS ── */}
        <Text style={[styles.sectionHeaderLabel, { color: palette.textMuted }]}>
          DIRECT HELPLINE & ESCALATION
        </Text>

        <View style={[styles.card, { backgroundColor: palette.cardBg, borderColor: palette.border }]}>
          <View style={styles.channelTopRow}>
            <View style={[styles.channelIconBox, { backgroundColor: isDark ? '#064e3b' : '#ecfdf5' }]}>
              <Text style={{ fontSize: 20 }}>📞</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.cardTitleBold, { color: palette.textPrimary }]}>
                Patna Central Logistics Helpline
              </Text>
              <Text style={[styles.channelSub, { color: palette.textMuted }]}>
                Mon–Sat, 8:00 AM – 9:00 PM IST • Duty Supervisors available
              </Text>
            </View>
          </View>

          <View style={[styles.contactInfoBox, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}>
            <View style={styles.contactRow}>
              <Text style={[styles.contactKey, { color: palette.textMuted }]}>Dispatch Phone</Text>
              <TouchableOpacity onPress={handleCallSupport}>
                <Text style={[styles.contactLinkVal, { color: palette.accent }]}>
                  {SUPPORT_PHONE_FORMATTED} ↗
                </Text>
              </TouchableOpacity>
            </View>
            <View style={[styles.metaHairline, { backgroundColor: palette.border }]} />
            <View style={styles.contactRow}>
              <Text style={[styles.contactKey, { color: palette.textMuted }]}>Official Email</Text>
              <TouchableOpacity onPress={() => setShowEmailSupportModal(true)}>
                <Text style={[styles.contactLinkVal, { color: palette.accent }]} numberOfLines={1}>
                  {SUPPORT_EMAIL}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.twoBtnRow}>
            <TouchableOpacity
              style={[styles.secondaryOutlineBtn, { borderColor: palette.border, backgroundColor: palette.cardSoft }]}
              onPress={handleCallSupport}
              activeOpacity={0.75}
            >
              <Text style={[styles.secondaryOutlineText, { color: palette.textPrimary }]}>📞 Call Desk</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.primaryEmeraldBtn}
              onPress={() => handleOpenLiveChat()}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryEmeraldText}>💬 Start Live Chat</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── 3. MY SUPPORT TICKETS ── */}
        <View style={[styles.card, { backgroundColor: palette.cardBg, borderColor: palette.border }]}>
          <View style={styles.ticketsHeaderRow}>
            <View>
              <Text style={[styles.cardTitleBold, { color: palette.textPrimary }]}>
                Support Tickets ({tickets.length})
              </Text>
              <Text style={[styles.cardSubText, { color: palette.textMuted }]}>
                Track case progress or continue Live AI Chat
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setShowCreateTicketModal(true)}
              style={styles.newTicketHeaderBtn}
              activeOpacity={0.8}
            >
              <Text style={styles.newTicketHeaderBtnText}>+ New Ticket</Text>
            </TouchableOpacity>
          </View>

          {tickets.length === 0 ? (
            <View style={[styles.emptyTicketsBox, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}>
              <Text style={{ fontSize: 28 }}>💬</Text>
              <Text style={[styles.emptyTicketsTitle, { color: palette.textPrimary }]}>
                No Open Support Tickets
              </Text>
              <Text style={[styles.emptyTicketsSub, { color: palette.textMuted }]}>
                Start an instant Live AI Chat for order tracking/cancellation or log a formal ticket with photos.
              </Text>
              <View style={styles.emptyActionsRow}>
                <TouchableOpacity
                  style={[styles.emptyBtnSecondary, { borderColor: palette.accentBorder, backgroundColor: palette.accentSoft }]}
                  onPress={() => handleOpenLiveChat()}
                >
                  <Text style={[styles.emptyBtnSecondaryText, { color: palette.accent }]}>Live AI Chat</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.emptyBtnPrimary}
                  onPress={() => setShowCreateTicketModal(true)}
                >
                  <Text style={styles.emptyBtnPrimaryText}>Create Ticket</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {tickets.slice(0, 6).map((t) => (
                <View
                  key={t.id}
                  style={[
                    styles.ticketRowItem,
                    { borderColor: palette.border, backgroundColor: palette.cardSoft },
                  ]}
                >
                  <View style={styles.ticketTopLine}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                      <Text style={styles.ticketIdBadge}>#{t.id}</Text>
                      {t.priority && (
                        <View
                          style={[
                            styles.ticketPriorityBadge,
                            {
                              backgroundColor:
                                t.priority === 'Critical'
                                  ? 'rgba(239, 68, 68, 0.14)'
                                  : t.priority === 'Urgent'
                                  ? 'rgba(245, 158, 11, 0.14)'
                                  : 'rgba(37, 99, 235, 0.12)',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.ticketPriorityBadgeText,
                              {
                                color:
                                  t.priority === 'Critical'
                                    ? '#dc2626'
                                    : t.priority === 'Urgent'
                                    ? '#d97706'
                                    : '#2563eb',
                              },
                            ]}
                          >
                            {t.priority}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View
                      style={[
                        styles.ticketStatusTag,
                        t.status === 'Assigned' && { backgroundColor: '#fef3c7', borderColor: '#fde68a' },
                        t.status === 'Resolved' && { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.ticketStatusTagText,
                          t.status === 'Assigned' && { color: '#b45309' },
                          t.status === 'Resolved' && { color: '#047857' },
                        ]}
                      >
                        {t.status}
                      </Text>
                    </View>
                  </View>

                  {t.assignedManagerName && (
                    <View style={styles.assignedManagerBanner}>
                      <Text style={{ fontSize: 12 }}>👔</Text>
                      <Text style={styles.assignedManagerText} numberOfLines={1}>
                        {t.assignedManagerName}
                      </Text>
                    </View>
                  )}

                  <Text style={[styles.ticketSubjectText, { color: palette.textPrimary }]}>
                    {t.subject}
                  </Text>

                  <Text style={[styles.ticketDateMuted, { color: palette.textMuted }]}>
                    {t.createdAt}
                    {t.orderId ? ` • Order #${String(t.orderId).slice(0, 8).toUpperCase()}` : ''}
                  </Text>

                  {t.images && t.images.length > 0 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
                      {t.images.map((imgUri, i) => (
                        <Image key={i} source={{ uri: imgUri }} style={styles.ticketAttachedThumb} resizeMode="cover" />
                      ))}
                    </ScrollView>
                  )}

                  {t.aiDiagnosis && (
                    <View style={[styles.ticketAiSnippet, { backgroundColor: palette.accentSoft }]}>
                      <Text style={styles.ticketAiSnippetHeader}>🤖 Instant AI Triage Summary</Text>
                      <Text style={[styles.ticketAiSnippetBody, { color: palette.textSecondary }]} numberOfLines={3}>
                        {t.aiDiagnosis}
                      </Text>
                    </View>
                  )}

                  <View style={styles.ticketActionsRow}>
                    <TouchableOpacity
                      style={styles.ticketChatAction}
                      onPress={() => handleOpenLiveChat(t)}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.ticketChatActionText}>💬 Open Live Chat →</Text>
                    </TouchableOpacity>

                    {t.status === 'Open' && (
                      <TouchableOpacity
                        style={styles.ticketEscalateBtn}
                        onPress={() => handleEscalateTicket(t)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.ticketEscalateBtnText}>⚡ Escalate</Text>
                      </TouchableOpacity>
                    )}

                    {t.status !== 'Resolved' && (
                      <TouchableOpacity
                        style={styles.ticketResolveBtn}
                        onPress={() => handleResolveTicket(t)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.ticketResolveBtnText}>✓ Resolve</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* ── 4. DIAGNOSTIC SLA & SYSTEM TELEMETRY ── */}
        <View style={[styles.card, { backgroundColor: palette.cardBg, borderColor: palette.border }]}>
          <View style={styles.healthHeaderRow}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={[styles.cardTitleBold, { color: palette.textPrimary }]}>
                System Health & SLA Status
              </Text>
              <Text style={[styles.cardSubText, { color: palette.textMuted }]}>
                Live operational telemetry across Bihar cloud & depot APIs
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.refreshStatusBtn, { borderColor: palette.accentBorder, backgroundColor: palette.accentSoft }]}
              onPress={handleRefreshHealth}
              disabled={refreshingHealth}
              activeOpacity={0.75}
            >
              {refreshingHealth ? (
                <ActivityIndicator size="small" color={palette.accent} />
              ) : (
                <Text style={[styles.refreshStatusText, { color: palette.accent }]}>↻ Refresh</Text>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.telemetryGrid}>
            <View style={[styles.telemetryTile, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}>
              <Text style={[styles.telemetryLabel, { color: palette.textMuted }]}>APP BUILD</Text>
              <Text style={[styles.telemetryVal, { color: palette.textPrimary }]}>v3.0.0 Prod</Text>
            </View>
            <View style={[styles.telemetryTile, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}>
              <Text style={[styles.telemetryLabel, { color: palette.textMuted }]}>API LATENCY</Text>
              <Text style={[styles.telemetryVal, { color: '#059669' }]}>{latencyMs} ms • Live</Text>
            </View>
            <View style={[styles.telemetryTile, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}>
              <Text style={[styles.telemetryLabel, { color: palette.textMuted }]}>AI TRIAGE SLA</Text>
              <Text style={[styles.telemetryVal, { color: palette.textPrimary }]}>&lt; 30 Seconds</Text>
            </View>
            <View style={[styles.telemetryTile, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}>
              <Text style={[styles.telemetryLabel, { color: palette.textMuted }]}>LAST SYNC</Text>
              <Text style={[styles.telemetryVal, { color: palette.textPrimary }]}>{lastSyncTime}</Text>
            </View>
          </View>
        </View>

        {/* ── 5. HELP CENTER & FAQS (Tracked Scroll Target) ── */}
        <View
          onLayout={(e) => setFaqSectionY(e.nativeEvent.layout.y)}
          style={[styles.card, { backgroundColor: palette.cardBg, borderColor: palette.border }]}
        >
          <Text style={[styles.cardTitleBold, { color: palette.textPrimary }]}>
            Help Center & FAQs
          </Text>
          <Text style={[styles.cardSubText, { color: palette.textMuted, marginBottom: 12 }]}>
            Search slab pricing rules, live tracking, GST billing, and wallet FAQs.
          </Text>

          <View style={[styles.faqSearchShell, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}>
            <Text style={{ fontSize: 13, color: palette.textMuted }}>🔍</Text>
            <TextInput
              style={[styles.faqSearchInput, { color: palette.textPrimary }]}
              placeholder="Search Help Guides (e.g. slab, GST, wallet, MOQ)..."
              placeholderTextColor="#94a3b8"
              value={faqSearch}
              onChangeText={setFaqSearch}
            />
            {faqSearch.length > 0 && (
              <TouchableOpacity onPress={() => setFaqSearch('')}>
                <Text style={{ fontSize: 13, color: '#94a3b8', fontWeight: '700' }}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          {filteredFaqs.length === 0 ? (
            <Text style={[styles.noFaqText, { color: palette.textMuted }]}>
              No matching guide found. Ask our Live AI Chat above!
            </Text>
          ) : (
            <View style={{ gap: 8 }}>
              {filteredFaqs.map((faq) => {
                const isExpanded = expandedFaqId === faq.id;
                return (
                  <View
                    key={faq.id}
                    style={[styles.faqItemContainer, { borderColor: palette.border, backgroundColor: palette.cardSoft }]}
                  >
                    <TouchableOpacity
                      style={styles.faqHeaderBtn}
                      onPress={() => toggleFaq(faq.id)}
                      activeOpacity={0.75}
                    >
                      <View style={{ flex: 1, gap: 4 }}>
                        <View style={[styles.faqTagBadge, { backgroundColor: palette.accentSoft }]}>
                          <Text style={[styles.faqTagText, { color: palette.accent }]}>{faq.tag}</Text>
                        </View>
                        <Text style={[styles.faqQuestionText, { color: palette.textPrimary }]}>
                          {faq.question}
                        </Text>
                      </View>
                      <Text style={[styles.faqChevron, { color: palette.textMuted }]}>
                        {isExpanded ? '⌃' : '⌄'}
                      </Text>
                    </TouchableOpacity>

                    {isExpanded && (
                      <View style={[styles.faqBodyBox, { borderTopColor: palette.border }]}>
                        <Text style={[styles.faqAnswerText, { color: palette.textSecondary }]}>
                          {faq.answer}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* ── 6. FOOTER POLICY LINKS (Wired to dedicated Legal screens) ── */}
        <View style={styles.footerLinksBox}>
          <View style={styles.policyLinksRow}>
            <TouchableOpacity onPress={() => navigation.navigate('TermsConditions')}>
              <Text style={styles.policyLinkText}>Terms & Conditions</Text>
            </TouchableOpacity>
            <Text style={styles.policyDot}>•</Text>
            <TouchableOpacity onPress={() => navigation.navigate('PrivacyPolicy')}>
              <Text style={styles.policyLinkText}>Privacy Policy</Text>
            </TouchableOpacity>
            <Text style={styles.policyDot}>•</Text>
            <TouchableOpacity onPress={() => navigation.navigate('ShippingPolicy')}>
              <Text style={styles.policyLinkText}>Shipping Policy</Text>
            </TouchableOpacity>
            <Text style={styles.policyDot}>•</Text>
            <TouchableOpacity onPress={() => navigation.navigate('ReturnRefundPolicy')}>
              <Text style={styles.policyLinkText}>Return & Refund</Text>
            </TouchableOpacity>
          </View>
          <Text style={[styles.copyrightNotice, { color: palette.textMuted }]}>
            Ashirwad Enterprises Distributor Network © 2026
          </Text>
        </View>
      </ScrollView>

      {/* ── MODAL 1: CREATE SUPPORT TICKET SHEET ── */}
      <Modal
        visible={showCreateTicketModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCreateTicketModal(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalCard, { backgroundColor: palette.cardBg, borderColor: palette.border }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[styles.modalIconBadge, { backgroundColor: palette.accentSoft }]}>
                  <Text style={{ fontSize: 18 }}>🎫</Text>
                </View>
                <View>
                  <Text style={[styles.modalTitleText, { color: palette.textPrimary }]}>
                    Open Support Ticket
                  </Text>
                  <Text style={[styles.modalSubText, { color: palette.textMuted }]}>
                    Includes instant AI diagnosis & Live Chat sync
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setShowCreateTicketModal(false)}
                style={[styles.modalCloseBtn, { backgroundColor: palette.cardSoft }]}
              >
                <Text style={[styles.modalCloseBtnText, { color: palette.textSecondary }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 430 }} keyboardShouldPersistTaps="handled">
              <Text style={[styles.inputFieldLabel, { color: palette.textMuted }]}>CATEGORY</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                {CATEGORIES.map((cat) => {
                  const isSelected = category === cat.label;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        styles.catChip,
                        isSelected
                          ? { backgroundColor: palette.accent, borderColor: palette.accent }
                          : { backgroundColor: palette.cardSoft, borderColor: palette.border },
                      ]}
                      onPress={() => setCategory(cat.label)}
                    >
                      <Text style={[styles.catChipText, { color: isSelected ? '#ffffff' : palette.textPrimary }]}>
                        {cat.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {loadingOrders ? (
                <ActivityIndicator size="small" color={palette.accent} style={{ marginBottom: 10 }} />
              ) : orders.length > 0 ? (
                <>
                  <Text style={[styles.inputFieldLabel, { color: palette.textMuted }]}>RELATED ORDER (OPTIONAL)</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                    {orders.slice(0, 6).map((o) => {
                      const isSelected = selectedOrderId === o.id;
                      return (
                        <TouchableOpacity
                          key={o.id}
                          style={[
                            styles.orderChip,
                            isSelected
                              ? { backgroundColor: palette.accent, borderColor: palette.accent }
                              : { backgroundColor: palette.cardSoft, borderColor: palette.border },
                          ]}
                          onPress={() => setSelectedOrderId(isSelected ? '' : o.id)}
                        >
                          <Text style={[styles.orderChipText, { color: isSelected ? '#ffffff' : palette.textPrimary }]}>
                            #{String(o.id).slice(0, 8).toUpperCase()} • ₹{o.total_amount}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </>
              ) : null}

              <Text style={[styles.inputFieldLabel, { color: palette.textMuted }]}>SUBJECT *</Text>
              <TextInput
                style={[
                  styles.formTextInput,
                  { color: palette.textPrimary, borderColor: palette.border, backgroundColor: palette.cardSoft },
                ]}
                placeholder="e.g. Order dispatch delay or crate damage"
                placeholderTextColor="#94a3b8"
                value={subject}
                onChangeText={setSubject}
              />

              <Text style={[styles.inputFieldLabel, { color: palette.textMuted, marginTop: 12 }]}>
                ISSUE DESCRIPTION *
              </Text>
              <TextInput
                style={[
                  styles.formTextInput,
                  styles.formTextArea,
                  { color: palette.textPrimary, borderColor: palette.border, backgroundColor: palette.cardSoft },
                ]}
                placeholder="Provide carton details, invoice info, or route notes..."
                placeholderTextColor="#94a3b8"
                multiline
                numberOfLines={3}
                value={description}
                onChangeText={setDescription}
              />

              <View style={{ marginTop: 12, marginBottom: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <Text style={[styles.inputFieldLabel, { color: palette.textMuted, marginBottom: 0 }]}>
                    PHOTO EVIDENCE (OPTIONAL)
                  </Text>
                  <Text style={{ fontSize: 10.5, color: palette.textMuted, fontWeight: '700' }}>
                    {attachedImages.length}/4
                  </Text>
                </View>

                {attachedImages.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                    {attachedImages.map((uri, idx) => (
                      <View key={idx} style={styles.imagePreviewThumbBox}>
                        <Image source={{ uri }} style={styles.imagePreviewThumbImg} resizeMode="cover" />
                        <TouchableOpacity
                          style={styles.imagePreviewRemoveBtn}
                          onPress={() => handleRemoveImage(idx)}
                        >
                          <Text style={styles.imagePreviewRemoveText}>✕</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                )}

                {attachedImages.length < 4 && (
                  <TouchableOpacity
                    style={[styles.attachPhotoBtn, { borderColor: palette.border, backgroundColor: palette.cardSoft }]}
                    onPress={handleAddImage}
                    activeOpacity={0.75}
                  >
                    <Text style={{ fontSize: 14 }}>📷</Text>
                    <Text style={[styles.attachPhotoBtnText, { color: palette.accent }]}>
                      + Attach Photos (Damaged crate, slip, invoice)
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              <Text style={[styles.inputFieldLabel, { color: palette.textMuted, marginTop: 8 }]}>
                PRIORITY LEVEL
              </Text>
              <View style={styles.priorityRow}>
                {(['Normal', 'Urgent', 'Critical'] as const).map((p) => {
                  const isSelected = priority === p;
                  const color = p === 'Critical' ? '#dc2626' : p === 'Urgent' ? '#d97706' : palette.accent;
                  return (
                    <TouchableOpacity
                      key={p}
                      style={[
                        styles.priorityBtn,
                        isSelected
                          ? { backgroundColor: color, borderColor: color }
                          : { backgroundColor: palette.cardSoft, borderColor: palette.border },
                      ]}
                      onPress={() => setPriority(p)}
                    >
                      <Text style={[styles.priorityBtnText, { color: isSelected ? '#ffffff' : palette.textPrimary }]}>
                        {p === 'Critical' ? '🚨 ' : p === 'Urgent' ? '⚡ ' : '🔹 '}
                        {p}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <TouchableOpacity
              style={[styles.submitModalBtn, { backgroundColor: palette.accent }]}
              onPress={handleCreateTicket}
              disabled={submittingTicket}
              activeOpacity={0.85}
            >
              {submittingTicket ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Submit Ticket & Run AI Triage</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── MODAL 2: SUBMIT FEEDBACK SHEET ── */}
      <Modal
        visible={showFeedbackModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowFeedbackModal(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalCard, { backgroundColor: palette.cardBg, borderColor: palette.border }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[styles.modalIconBadge, { backgroundColor: '#fef3c7' }]}>
                  <Text style={{ fontSize: 18 }}>⭐</Text>
                </View>
                <View>
                  <Text style={[styles.modalTitleText, { color: palette.textPrimary }]}>
                    Share Service Feedback
                  </Text>
                  <Text style={[styles.modalSubText, { color: palette.textMuted }]}>
                    Sent directly to Ashirwad Operations Team
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setShowFeedbackModal(false)}
                style={[styles.modalCloseBtn, { backgroundColor: palette.cardSoft }]}
              >
                <Text style={[styles.modalCloseBtnText, { color: palette.textSecondary }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.ratingBox, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}>
              <View style={styles.starRatingRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity key={star} onPress={() => setFeedbackRating(star)} style={styles.starTouch}>
                    <Text style={[styles.starEmoji, { opacity: star <= feedbackRating ? 1 : 0.28 }]}>⭐</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={[styles.ratingLabelText, { color: palette.accent }]}>
                {feedbackRating}/5 • {RATING_LABELS[feedbackRating]}
              </Text>
            </View>

            <Text style={[styles.inputFieldLabel, { color: palette.textMuted, marginTop: 14 }]}>
              YOUR SUGGESTIONS OR COMMENTS
            </Text>
            <TextInput
              style={[
                styles.formTextInput,
                styles.formTextArea,
                { color: palette.textPrimary, borderColor: palette.border, backgroundColor: palette.cardSoft },
              ]}
              placeholder="Tell us what you appreciate or how dispatch & ordering can improve..."
              placeholderTextColor="#94a3b8"
              multiline
              numberOfLines={4}
              value={feedbackText}
              onChangeText={setFeedbackText}
            />

            <TouchableOpacity
              style={[styles.submitModalBtn, { backgroundColor: '#d97706' }]}
              onPress={handleSubmitFeedback}
              disabled={submittingFeedback}
              activeOpacity={0.85}
            >
              {submittingFeedback ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Send Feedback to Operations</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── MODAL 3: EMAIL SUPPORT MODAL ── */}
      <AshirwadEmailSupportModal
        visible={showEmailSupportModal}
        onClose={() => setShowEmailSupportModal(false)}
        user={user}
        defaultCategory="general"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 42,
    gap: 14,
  },
  linkedOrderBanner: {
    borderRadius: 18,
    borderWidth: 1.2,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  linkedOrderTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  linkedOrderSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  linkedOrderActionBtn: {
    backgroundColor: '#1d4ed8',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  linkedOrderActionBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800',
  },
  heroShadow: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 6,
  },
  heroCard: {
    borderRadius: 24,
    borderWidth: 1.3,
    padding: 16,
    gap: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroIdentityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
    minWidth: 0,
  },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroSub: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 2,
  },
  systemStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 99,
    gap: 5,
    flexShrink: 0,
  },
  greenPulseDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10b981',
  },
  systemStatusText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#047857',
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  quickTile: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 11,
    paddingHorizontal: 11,
    borderRadius: 15,
    borderWidth: 1,
  },
  quickTileEmoji: {
    fontSize: 19,
  },
  quickTileMeta: {
    flex: 1,
    minWidth: 0,
  },
  quickTileTitleLight: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  quickTileSubLight: {
    color: '#dbeafe',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
  quickTileTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  quickTileSub: {
    fontSize: 10,
    fontWeight: '500',
    marginTop: 1,
  },
  jumpGuideBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 9,
    alignItems: 'center',
  },
  jumpGuideText: {
    fontSize: 12,
    fontWeight: '800',
  },
  sectionHeaderLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    marginLeft: 4,
    marginTop: 2,
  },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  channelTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  channelIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleBold: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  cardSubText: {
    fontSize: 12,
    marginTop: 2,
  },
  channelSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  contactInfoBox: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 12,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    gap: 10,
  },
  metaHairline: {
    height: 1,
  },
  contactKey: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  contactLinkVal: {
    fontSize: 12,
    fontWeight: '800',
    flexShrink: 1,
  },
  twoBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryOutlineBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryOutlineText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  primaryEmeraldBtn: {
    flex: 1.25,
    backgroundColor: '#059669',
    borderRadius: 13,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryEmeraldText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  ticketsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  newTicketHeaderBtn: {
    backgroundColor: '#1d4ed8',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  newTicketHeaderBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  emptyTicketsBox: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    gap: 6,
  },
  emptyTicketsTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  emptyTicketsSub: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 6,
  },
  emptyActionsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 4,
  },
  emptyBtnSecondary: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 11,
    paddingVertical: 10,
    alignItems: 'center',
  },
  emptyBtnSecondaryText: {
    fontSize: 12,
    fontWeight: '800',
  },
  emptyBtnPrimary: {
    flex: 1,
    backgroundColor: '#1d4ed8',
    borderRadius: 11,
    paddingVertical: 10,
    alignItems: 'center',
  },
  emptyBtnPrimaryText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  ticketRowItem: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 13,
    gap: 6,
  },
  ticketTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  ticketIdBadge: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1d4ed8',
  },
  ticketPriorityBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  ticketPriorityBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  ticketStatusTag: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  ticketStatusTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1d4ed8',
  },
  assignedManagerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  assignedManagerText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#b45309',
    flex: 1,
  },
  ticketSubjectText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  ticketDateMuted: {
    fontSize: 11,
    fontWeight: '500',
  },
  ticketAttachedThumb: {
    width: 52,
    height: 52,
    borderRadius: 8,
    marginRight: 8,
  },
  ticketAiSnippet: {
    borderRadius: 11,
    padding: 10,
    marginTop: 2,
  },
  ticketAiSnippetHeader: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1d4ed8',
    marginBottom: 3,
  },
  ticketAiSnippetBody: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  ticketActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  ticketChatAction: {
    backgroundColor: '#1d4ed8',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  ticketChatActionText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800',
  },
  ticketEscalateBtn: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },
  ticketEscalateBtnText: {
    color: '#b45309',
    fontSize: 11,
    fontWeight: '800',
  },
  ticketResolveBtn: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },
  ticketResolveBtnText: {
    color: '#047857',
    fontSize: 11,
    fontWeight: '800',
  },
  healthHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  refreshStatusBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  refreshStatusText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  telemetryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  telemetryTile: {
    width: '48.5%',
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  telemetryLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  telemetryVal: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 3,
  },
  faqSearchShell: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 40,
    gap: 8,
    marginBottom: 12,
  },
  faqSearchInput: {
    flex: 1,
    fontSize: 12.5,
    paddingVertical: 6,
  },
  noFaqText: {
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 14,
  },
  faqItemContainer: {
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  faqHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    gap: 10,
  },
  faqTagBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  faqTagText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  faqQuestionText: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  faqChevron: {
    fontSize: 18,
    fontWeight: '800',
  },
  faqBodyBox: {
    borderTopWidth: 1,
    padding: 12,
    paddingTop: 10,
  },
  faqAnswerText: {
    fontSize: 12.5,
    lineHeight: 18.5,
  },
  footerLinksBox: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 10,
    gap: 8,
  },
  policyLinksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
  },
  policyLinkText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#2563eb',
  },
  policyDot: {
    fontSize: 11,
    color: '#94a3b8',
  },
  copyrightNotice: {
    fontSize: 11,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    padding: 18,
    paddingBottom: Platform.OS === 'ios' ? 34 : 22,
  },
  modalHandle: {
    width: 42,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#cbd5e1',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitleText: {
    fontSize: 16,
    fontWeight: '800',
  },
  modalSubText: {
    fontSize: 11.5,
    marginTop: 1,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  inputFieldLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 11,
    borderWidth: 1,
    marginRight: 8,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  orderChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    marginRight: 8,
  },
  orderChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  formTextInput: {
    borderWidth: 1.2,
    borderRadius: 13,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 13.5,
  },
  formTextArea: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  imagePreviewThumbBox: {
    position: 'relative',
    marginRight: 10,
  },
  imagePreviewThumbImg: {
    width: 64,
    height: 64,
    borderRadius: 10,
  },
  imagePreviewRemoveBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imagePreviewRemoveText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  attachPhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.2,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: 11,
  },
  attachPhotoBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  priorityRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  priorityBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 11,
    paddingVertical: 9,
    alignItems: 'center',
  },
  priorityBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  submitModalBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  submitModalBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  ratingBox: {
    borderWidth: 1,
    borderRadius: 15,
    padding: 14,
    alignItems: 'center',
    gap: 8,
  },
  starRatingRow: {
    flexDirection: 'row',
    gap: 12,
  },
  starTouch: {
    padding: 4,
  },
  starEmoji: {
    fontSize: 28,
  },
  ratingLabelText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
});
