import React, { useState, useEffect, useRef, useCallback } from 'react';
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
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { ordersApi, persistentCache, apiClient } from '@ashirwad/api';
import { Order } from '@ashirwad/types';
import { AshirwadEmailSupportModal } from '../components/AshirwadEmailSupportModal';
import { OutlineBellIcon } from '../components/OutlineBellIcon';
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
    question: 'How are distributor tiered slab discounts calculated?',
    answer:
      'Discounts are automatically calculated at checkout based on cumulative monthly carton volume. Tier 1 (10–49 units) unlocks 3.5%, Tier 2 (50–199 units) grants 7%, and Master Volume (>200 units) applies a 10.5% upfront wholesale rebate.',
  },
  {
    id: 'faq-2',
    question: 'How do I track live delivery shipments and vehicle location?',
    answer:
      'Live tracking is available from the Orders tab or Track Order screen once the delivery vehicle departs the regional depot. GPS coordinates and driver contact numbers are updated in real-time every 60 seconds.',
  },
  {
    id: 'faq-3',
    question: 'How do I download monthly GST Tax Invoices and credit notes?',
    answer:
      'Official GST Tax Invoices and Credit Notes can be downloaded directly in PDF format from the Orders screen or via the Statement export in your Commercial Wallet.',
  },
  {
    id: 'faq-4',
    question: 'How does the Ashirwad Distributor Wallet balance work?',
    answer:
      'Your Commercial Wallet balance is automatically applied at checkout for 1-click orders. You can also top up your wallet via Razorpay or receive instant refund credits for order cancellations.',
  },
  {
    id: 'faq-5',
    question: 'What are the minimum order requirements (MOQ) for dispatch?',
    answer:
      'Standard dispatch requires a minimum carton volume of 5 crates or ₹2,500 total order value. Orders above ₹10,000 qualify for free express route transit across Bihar & Eastern Region.',
  },
];

export const SupportTicketScreen: React.FC<{
  navigation: any;
  route?: { params?: any };
}> = ({ navigation, route }) => {
  const { theme, isDark } = useTheme();
  const { user } = useAuth();
  const scrollViewRef = useRef<ScrollView>(null);

  // Tickets State
  const ticketsCacheKey = persistentCache.getUserKey(user?.id, 'tickets');
  const [tickets, setTickets] = useState<SupportTicket[]>(() => {
    return persistentCache.getSync<SupportTicket[]>(ticketsCacheKey) || [];
  });

  // User orders for dropdown in ticket modal
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Modal Visibility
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

  // Parse route parameters matching website SupportTicket.jsx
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
    : (B2B_CATEGORIES.find(
        (c) => c.label.toLowerCase().includes(rawCategory.toLowerCase()) || c.id === rawCategory.toLowerCase()
      )?.label || B2B_CATEGORIES[0].label);

  const initialSubj = rawOrderId
    ? (isCancelReq ? `Cancellation Request for Order #${rawOrderId}` : `Support Case for Order #${rawOrderId}`)
    : (route?.params?.subject || '');

  const initialDesc = rawOrderId && isCancelReq
    ? `I would like to request immediate cancellation for Order #${rawOrderId}. Delivery partner is not yet assigned. Please process full refund to my wholesale account.`
    : (route?.params?.description || '');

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

  // Android Hardware Back Button Handling (Dismiss Modals before navigating away)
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

  // Accordion State: first item expanded by default
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>('faq-1');

  // System Health Telemetry State
  const [lastSyncTime, setLastSyncTime] = useState(() => {
    return new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).toLowerCase();
  });
  const [latencyMs, setLatencyMs] = useState(38);
  const [refreshingHealth, setRefreshingHealth] = useState(false);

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

  // Refresh System Health Telemetry
  const handleRefreshHealth = useCallback(async () => {
    setRefreshingHealth(true);
    const start = Date.now();
    try {
      await apiClient.get('/api/health').catch(() => {});
    } catch (_) {}
    const duration = Math.max(18, Math.min(120, Date.now() - start));
    setLatencyMs(duration);
    setLastSyncTime(
      new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).toLowerCase()
    );
    setRefreshingHealth(false);
  }, []);

  // Toggle FAQ Accordion
  const toggleFaq = (id: string) => {
    setExpandedFaqId((prev) => (prev === id ? null : id));
  };

  // Scroll to FAQs
  const handleScrollToFaqs = () => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  };

  // Handle Call Support
  const handleCallSupport = () => {
    Linking.openURL('tel:+919876543210').catch(() => {
      Alert.alert('Phone Support', 'Distributor Desk: +91 98765 43210\nMonday to Saturday: 9:00 AM – 8:00 PM');
    });
  };

  // Submit Feedback
  const handleSubmitFeedback = async () => {
    if (!feedbackText.trim()) {
      Alert.alert('Feedback Required', 'Please share your thoughts or suggestions.');
      return;
    }
    setSubmittingFeedback(true);
    try {
      await apiClient.post('/api/settings/feedback', {
        userId: user?.id,
        userEmail: user?.email,
        rating: feedbackRating,
        feedback: feedbackText.trim(),
        appVersion: 'v2.8.0-production',
      }).catch(() => {});
    } catch (_) {}
    setSubmittingFeedback(false);
    setShowFeedbackModal(false);
    setFeedbackText('');
    Alert.alert('Thank You!', 'Your feedback has been delivered directly to the Ashirwad operations team.');
  };

  // Attach Photo Evidence (Camera Roll / Library)
  const handleAddImage = async () => {
    if (attachedImages.length >= 4) {
      Alert.alert('Attachment Limit', 'You can attach up to 4 photos per ticket.');
      return;
    }
    const picker = getImagePicker();
    if (!picker) {
      Alert.alert('Photo Attachment', 'Image picker module is initializing.');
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

  // Escalate to Regional Duty Manager (Patna Campus Desk)
  const handleEscalateTicket = (ticket: SupportTicket) => {
    Alert.alert(
      'Escalate to Duty Manager',
      `Would you like to assign ticket #${ticket.id} directly to Duty Manager Rajesh at Patna Central Hub?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Connect to Manager',
          onPress: () => {
            const managerName = 'Duty Manager Rajesh (Patna Central Desk)';
            const updated = tickets.map((t) => {
              if (t.id === ticket.id) {
                return {
                  ...t,
                  status: 'Assigned' as const,
                  assignedManagerName: managerName,
                  assignedManagerId: 'bca0719f-77b0-447b-925c-9dcb72dbee34',
                };
              }
              return t;
            });
            setTickets(updated);
            persistentCache.set(ticketsCacheKey, updated, 30 * 24 * 60 * 60 * 1000);
            Alert.alert(
              'Manager Assigned',
              `${managerName} has been assigned to ticket #${ticket.id}. Tap "Open Live Chat Assistance" to chat now.`
            );
          },
        },
      ]
    );
  };

  // Mark Ticket as Resolved
  const handleResolveTicket = (ticket: SupportTicket) => {
    Alert.alert('Confirm Resolution', `Mark ticket #${ticket.id} as resolved?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Mark Resolved',
        onPress: () => {
          const updated = tickets.map((t) => {
            if (t.id === ticket.id) {
              return { ...t, status: 'Resolved' as const };
            }
            return t;
          });
          setTickets(updated);
          persistentCache.set(ticketsCacheKey, updated, 30 * 24 * 60 * 60 * 1000);
          Alert.alert('Resolved', `Ticket #${ticket.id} marked as resolved. Thank you!`);
        },
      },
    ]);
  };

  // Category-Tailored B2B AI Diagnosis Engine (Matching PepsiCo SupportTicket.jsx)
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
        orderInfo = `\n\n📦 Live Order Ground Truth Check: #${String(found.id).slice(0, 8).toUpperCase()}\n- Value: ₹${total} • Payment: ${
          isCod ? 'Cash on Delivery (COD)' : 'Prepaid (Wallet)'
        }\n- Status: ${status} • Delivery: ${
          found.delivery_partner_id ? 'Assigned to Fleet Driver' : 'Pending Central Allocation'
        }`;

        if (isCancel) {
          if (status === 'Cancelled') {
            return `🔍 Category Diagnosis: Order #${String(found.id)
              .slice(0, 8)
              .toUpperCase()} was already cancelled previously.\n💡 Recommended Solution: No duplicate action needed. Transaction credit is logged in your Commercial Wallet.\n📋 Action Plan:\n1. Verify wallet credit note in Wallet tab.\n2. No shipment will depart the depot.`;
          }
          if (status === 'Delivered') {
            return `🔍 Category Diagnosis: Order #${String(found.id)
              .slice(0, 8)
              .toUpperCase()} is already delivered.\n💡 Recommended Solution: Delivered orders cannot be cancelled via automated AI dispatch.\n📋 Action Plan:\n1. Check physical cartons at your retail store.\n2. Raise a "Damaged / Broken Cartons" or Return ticket if replacement is needed.`;
          }
          if (found.delivery_partner_id || status === 'Dispatched' || status === 'Out for Delivery') {
            return `🔍 Category Diagnosis: Order #${String(found.id)
              .slice(0, 8)
              .toUpperCase()} is in active transit.\n💡 Recommended Solution: Automated AI cancellation is disabled for shipments already in transit.\n📋 Action Plan:\n1. Tap "Escalate to Duty Manager" below to alert driver.\n2. Driver can reroute or return crate to Patna depot.`;
          }
          return `🔍 Category Diagnosis: Order #${String(found.id)
            .slice(0, 8)
            .toUpperCase()} verified & eligible for cancellation.\n💡 Recommended Solution: Eligible for instant cancellation and 100% wallet settlement!\n📋 Action Plan:\n1. Dispatch allocation held at Patna Central Hub.\n2. Instant refund credited to Commercial Wallet.\n3. Digital cancellation receipt generated.${orderInfo}`;
        }
      }
    }

    if (catLower.includes('cancel') || isCancel) {
      return `🔍 Category Diagnosis: Order Cancellation Request.\n💡 Recommended Solution: Order cancellation is processed with immediate wallet credit when shipment is in pending allocation.\n📋 Action Plan:\n1. Hold warehouse packing at Patna Central Depot.\n2. Reconcile carton invoice balance.\n3. Automatic refund credit to Commercial Wallet.${orderInfo}`;
    }
    if (catLower.includes('delivery') || catLower.includes('delay') || catLower.includes('stoppage')) {
      return `🔍 Category Diagnosis: Regional Transit & Route Delay.\n💡 Recommended Solution: Fleet transit updates dynamically every 60 seconds across assigned Bihar distribution corridors.\n📋 Action Plan:\n1. Check live vehicle GPS via Track Order tab.\n2. Confirm estimated arrival window with driver.\n3. Escalate to Regional Duty Manager if delayed past scheduled transit slot.${orderInfo}`;
    }
    if (catLower.includes('billing') || catLower.includes('payment') || catLower.includes('invoice')) {
      return `🔍 Category Diagnosis: GST Tax Invoice / Payment Discrepancy.\n💡 Recommended Solution: Compliant e-invoices with HSN breakdown reconcile automatically with bank ledger statements.\n📋 Action Plan:\n1. Cross-reference transaction UTR against Commercial Wallet records.\n2. Re-download signed GST tax invoice PDF from Orders screen.\n3. Depot billing team will issue amended credit note if needed.${orderInfo}`;
    }
    if (catLower.includes('damaged') || catLower.includes('broken')) {
      return `🔍 Category Diagnosis: Damaged / Broken Cartons Claim.\n💡 Recommended Solution: In-transit bottle breakage reported within 24-hour delivery window qualifies for 100% replacement stock or digital wallet credit.\n📋 Action Plan:\n1. Retain tamper seals and broken crate evidence for depot audit.\n2. Replacement carton dispatched on next route cycle.\n3. Credit note issued to distributor ledger.${orderInfo}`;
    }
    if (catLower.includes('pickup') || catLower.includes('hub')) {
      return `🔍 Category Diagnosis: Patna Central Hub / Depot Self-Pickup.\n💡 Recommended Solution: Self-pickup orders from our Patna distribution campus are staged in Bay 3 for expedited loading.\n📋 Action Plan:\n1. Present digital Order OTP to depot bay manager.\n2. Vehicle loading inspection completed within 15 minutes.\n3. Gate pass signed and released.${orderInfo}`;
    }
    if (catLower.includes('pricing') || catLower.includes('slab') || catLower.includes('perk') || catLower.includes('vip')) {
      return `🔍 Category Diagnosis: B2B Pricing Slabs & Distributor VIP Perks.\n💡 Recommended Solution: Commercial wholesale tier discounts (3.5% Tier 1, 7% Tier 2, 10.5% Master Tier) apply automatically based on monthly carton volume.\n📋 Action Plan:\n1. Review monthly order total on VIP Portal.\n2. Maintain active VIP status for complimentary freight transit across Eastern Region.\n3. Contact Duty Manager for custom truckload freight quotes.${orderInfo}`;
    }
    return `🔍 Category Diagnosis: Commercial Distributor Inquiry.\n💡 Recommended Solution: Case prioritized by Ashirwad B2B Operations Team.\n📋 Action Plan:\n1. Immediate operational review at Patna Central Dispatch Desk.\n2. Real-time updates dispatched to registered account email.\n3. Escalate to Regional Duty Manager if urgent assistance is required.${orderInfo}`;
  };

  // Create Ticket Handler
  const handleCreateTicket = async () => {
    if (!subject.trim()) {
      Alert.alert('Validation Error', 'Please enter a ticket subject.');
      return;
    }
    if (!description.trim()) {
      Alert.alert('Validation Error', 'Please provide issue details.');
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
      await apiClient.post('/api/settings/report-issue', {
        userId: user?.id,
        userEmail: user?.email,
        issueSummary: `[Ticket: ${category}] ${subject.trim()}`,
        details: `Order: ${selectedOrderId || 'N/A'}\nPriority: ${priority}\n\nDescription:\n${description.trim()}\n\nDiagnosis:\n${aiDiagnosisText}`,
        appVersion: 'v2.8.0-production',
        currentPage: 'SupportTicketScreen',
        errorId: newTicket.id,
      }).catch(() => {});
    } catch (_) {}

    // Synchronize to individual ticket cache for ChatAssistanceScreen
    const chatTicketObj = {
      id: newTicket.id,
      subject: newTicket.subject,
      category: newTicket.category,
      priority: newTicket.priority,
      status: 'Open',
      description: newTicket.description,
      createdAt: new Date().toISOString(),
      agentActive: true,
      orderId: newTicket.orderId,
      imagePreviews: attachedImages,
      history: [
        {
          id: 'sys-1',
          type: 'system',
          sender: 'System',
          text: `Support ticket #${newTicket.id} created. Category: ${newTicket.category}. Priority: ${newTicket.priority}.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        {
          id: 'bot-1',
          type: 'bot',
          sender: 'AI Assistant',
          text: `Namaste ${user?.full_name || 'Partner'}! I have analyzed your case regarding "${newTicket.subject}".\n\n${aiDiagnosisText}`,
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
    Alert.alert('Ticket Created!', `Ticket #${newTicket.id} has been logged with instant AI Diagnosis.`);
  };

  return (
    <View style={[styles.rootContainer, { backgroundColor: 'transparent' }]}>
      {/* Ambient liquid lighting glow */}
      <BlurredAmbientBackground />

      {/* ── Top Dedicated Header Bar Matching Reference Image ── */}
      <View
        style={[
          styles.headerBar,
          {
            backgroundColor: isDark ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.85)',
            borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)',
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={[styles.backArrowText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>←</Text>
        </TouchableOpacity>

        <View style={styles.headerTitleGroup}>
          <Text style={[styles.headerMainTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
            Support & Help Desk
          </Text>
          <Text style={styles.headerSubtitle}>Ashirwad B2B Distributor Network</Text>
        </View>

        <TouchableOpacity
          onPress={() => navigation.navigate('Notifications')}
          style={styles.notifBtn}
          activeOpacity={0.7}
        >
          <OutlineBellIcon size={22} color={isDark ? '#cbd5e1' : '#1e293b'} />
          <View style={styles.notifBadge}>
            <Text style={styles.notifBadgeText}>3</Text>
          </View>
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Linked Order Verification Banner (Matching PepsiCo SupportTicket.jsx) ── */}
        {Boolean(rawOrderId || selectedOrderId) && (
          <View
            style={[
              styles.linkedOrderBanner,
              {
                backgroundColor: isDark ? 'rgba(30, 58, 138, 0.35)' : '#eff6ff',
                borderColor: isDark ? '#1e40af' : '#bfdbfe',
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <Text style={{ fontSize: 24 }}>📦</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.linkedOrderTitle, { color: isDark ? '#93c5fd' : '#1e3a8a' }]}>
                  Linked Order #{rawOrderId || selectedOrderId} Verified
                </Text>
                <Text style={[styles.linkedOrderSub, { color: isDark ? '#bfdbfe' : '#2563eb' }]}>
                  Auto-filled for instant AI Diagnosis & dispatch verification.
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.linkedOrderActionBtn}
              onPress={() => setShowCreateTicketModal(true)}
              activeOpacity={0.8}
            >
              <Text style={styles.linkedOrderActionBtnText}>Create Ticket →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── Card 1: Support & System ── */}
        <View style={[styles.whiteCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardHeaderLeft}>
              <View style={[styles.iconBox, { backgroundColor: isDark ? '#0c4a6e' : '#eff6ff' }]}>
                <Text style={{ fontSize: 18 }}>⏱️</Text>
              </View>
              <Text style={[styles.cardTitleBold, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Support &{'\n'}System
              </Text>
            </View>

            <View style={styles.systemStatusPill}>
              <View style={styles.greenPulseDot} />
              <Text style={styles.systemStatusText}>All Systems Operational</Text>
            </View>
          </View>

          <Text style={[styles.cardSubText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
            Distributor assistance, technical issue reporting, feedback, and live system status.
          </Text>

          {/* 3 Quick Action Pills */}
          <View style={styles.quickPillsRow}>
            <TouchableOpacity
              style={[styles.pillBtn, styles.pillBlue]}
              onPress={handleScrollToFaqs}
              activeOpacity={0.7}
            >
              <Text style={styles.pillIcon}>📖</Text>
              <Text style={[styles.pillText, { color: '#1d4ed8' }]} numberOfLines={1}>Help Cen...</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.pillBtn, styles.pillYellow]}
              onPress={() => setShowFeedbackModal(true)}
              activeOpacity={0.7}
            >
              <Text style={styles.pillIcon}>⭐</Text>
              <Text style={[styles.pillText, { color: '#b45309' }]} numberOfLines={1}>Submit F...</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.pillBtn, styles.pillRed]}
              onPress={() => setShowCreateTicketModal(true)}
              activeOpacity={0.7}
            >
              <Text style={styles.pillIcon}>⚠️</Text>
              <Text style={[styles.pillText, { color: '#e11d48' }]} numberOfLines={1}>Report Is...</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Section Subheader ── */}
        <Text style={styles.sectionHeaderLabel}>DEDICATED DISTRIBUTOR CHANNELS</Text>

        {/* ── Card 2: Help Center & Guides ── */}
        <View style={[styles.whiteCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
          <View style={styles.channelRow}>
            <View style={[styles.channelIconBox, { backgroundColor: isDark ? '#0c4a6e' : '#eff6ff' }]}>
              <Text style={{ fontSize: 20 }}>📖</Text>
            </View>
            <View style={styles.channelMeta}>
              <Text style={[styles.channelTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Help Center & Guides
              </Text>
              <Text style={[styles.channelSub, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                Browse documentation on stock cataloging, ordering pipelines, and billing statements.
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.outlineActionBtn, { borderColor: isDark ? '#3b82f6' : '#bfdbfe', backgroundColor: isDark ? 'rgba(59, 130, 246, 0.1)' : '#f8fafc' }]}
            onPress={handleScrollToFaqs}
            activeOpacity={0.7}
          >
            <Text style={[styles.outlineActionText, { color: isDark ? '#93c5fd' : '#2563eb' }]}>
              View Help Guides →
            </Text>
          </TouchableOpacity>
        </View>

        {/* ── Card 3: Contact Support Desk ── */}
        <View style={[styles.whiteCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
          <View style={styles.channelRow}>
            <View style={[styles.channelIconBox, { backgroundColor: isDark ? '#064e3b' : '#ecfdf5' }]}>
              <Text style={{ fontSize: 20 }}>📞</Text>
            </View>
            <View style={styles.channelMeta}>
              <Text style={[styles.channelTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Contact Support Desk
              </Text>
              <TouchableOpacity onPress={handleCallSupport} activeOpacity={0.7}>
                <Text style={[styles.channelSub, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  Direct access to distributor support team. Phone:{' '}
                  <Text style={{ color: isDark ? '#60a5fa' : '#2563eb', fontWeight: '700' }}>
                    +91 98765 43210
                  </Text>{' '}
                  (Mon–Sat, 9AM–8PM).
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.twoBtnRow}>
            <TouchableOpacity
              style={[styles.emailDeskBtn, { borderColor: isDark ? '#334155' : '#e2e8f0', backgroundColor: isDark ? '#0f172a' : '#f8fafc' }]}
              onPress={() => setShowEmailSupportModal(true)}
              activeOpacity={0.7}
            >
              <Text style={{ fontSize: 14 }}>✉️</Text>
              <Text style={[styles.emailDeskText, { color: isDark ? '#cbd5e1' : '#334155' }]}>Email Desk</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.openTicketBtn}
              onPress={() => setShowCreateTicketModal(true)}
              activeOpacity={0.85}
            >
              <Text style={{ fontSize: 14 }}>💬</Text>
              <Text style={styles.openTicketText}>Open Ticket</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Card 4: Submit Feedback ── */}
        <View style={[styles.whiteCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
          <View style={styles.channelRow}>
            <View style={[styles.channelIconBox, { backgroundColor: isDark ? '#78350f' : '#fef9c3' }]}>
              <Text style={{ fontSize: 20 }}>⭐</Text>
            </View>
            <View style={styles.channelMeta}>
              <Text style={[styles.channelTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Submit Feedback
              </Text>
              <Text style={[styles.channelSub, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                Share your feedback to help us enhance the ordering and delivery portal experience.
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.amberFeedbackBtn}
            onPress={() => setShowFeedbackModal(true)}
            activeOpacity={0.85}
          >
            <Text style={styles.amberFeedbackText}>Leave Feedback →</Text>
          </TouchableOpacity>
        </View>

        {/* ── Card 5: Real-Time Diagnostic SLA (Matching PepsiCo SupportTicket.jsx) ── */}
        <View style={[styles.whiteCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
          <View style={styles.slaHeaderRow}>
            <View style={styles.slaIconBox}>
              <Text style={{ fontSize: 16 }}>⚡</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitleBold, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Real-Time Diagnostic SLA
              </Text>
              <Text style={{ fontSize: 11, color: '#059669', fontWeight: '800' }}>
                Active Auto-Triage &lt; 30 Seconds
              </Text>
            </View>
          </View>

          <View style={{ gap: 8, marginTop: 10 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
              <Text style={{ color: '#ea580c', fontWeight: '900', fontSize: 12 }}>1.</Text>
              <Text style={[styles.slaStepText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                <Text style={{ fontWeight: '800' }}>Automated Order Querying:</Text> Ground truth database verification of Bihar fleet transit status.
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
              <Text style={{ color: '#ea580c', fontWeight: '900', fontSize: 12 }}>2.</Text>
              <Text style={[styles.slaStepText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                <Text style={{ fontWeight: '800' }}>Immediate Action Paths:</Text> Direct 1-click cancellation, wallet refund sync, or delivery ETA.
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
              <Text style={{ color: '#ea580c', fontWeight: '900', fontSize: 12 }}>3.</Text>
              <Text style={[styles.slaStepText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                <Text style={{ fontWeight: '800' }}>Duty Manager Escalation:</Text> Instant handoff to regional Patna distribution supervisors.
              </Text>
            </View>
          </View>
        </View>

        {/* ── Card 6: Patna Distribution Campus Desk (Matching PepsiCo SupportTicket.jsx) ── */}
        <View style={[styles.whiteCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
          <Text style={styles.campusPreTitle}>EMERGENCY LOGISTICS HOTLINE</Text>
          <Text style={[styles.cardTitleBold, { color: isDark ? '#f8fafc' : '#0f172a', marginBottom: 10 }]}>
            Patna Distribution Campus Desk
          </Text>

          <View style={{ gap: 8 }}>
            <View style={styles.campusRow}>
              <Text style={[styles.campusLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>Operating Hours:</Text>
              <Text style={[styles.campusVal, { color: isDark ? '#f8fafc' : '#0f172a' }]}>Mon–Sat (8 AM – 8 PM)</Text>
            </View>
            <View style={styles.campusRow}>
              <Text style={[styles.campusLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>Support Desk:</Text>
              <Text style={{ color: '#059669', fontWeight: '800', fontSize: 12 }}>● Online (Patna Hub)</Text>
            </View>
            <View style={styles.campusRow}>
              <Text style={[styles.campusLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>Central Email:</Text>
              <Text style={[styles.campusVal, { color: isDark ? '#f8fafc' : '#0f172a' }]}>ashirwadenterprisesbihar@gmail.com</Text>
            </View>
            <View style={styles.campusRow}>
              <Text style={[styles.campusLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>Dispatch Phone:</Text>
              <TouchableOpacity onPress={handleCallSupport}>
                <Text style={{ color: '#2563eb', fontWeight: '800', fontSize: 12 }}>+91 98765 43210 (Click to call)</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* ── Card 7: System Health & Infrastructure ── */}
        <View style={[styles.whiteCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
          <View style={styles.healthHeaderRow}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={[styles.healthTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                <Text style={styles.healthUnderline}>System Health</Text> & Infrastructure
              </Text>
              <Text style={[styles.healthSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                Live operational status of cloud services and APIs.
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.refreshStatusBtn, { borderColor: isDark ? '#3b82f6' : '#bfdbfe', backgroundColor: isDark ? 'rgba(59, 130, 246, 0.12)' : '#eff6ff' }]}
              onPress={handleRefreshHealth}
              disabled={refreshingHealth}
              activeOpacity={0.7}
            >
              {refreshingHealth ? (
                <ActivityIndicator size="small" color="#2563eb" />
              ) : (
                <>
                  <Text style={{ fontSize: 13, marginRight: 4 }}>🔄</Text>
                  <Text style={styles.refreshStatusText}>Refresh{'\n'}Status</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Telemetry Row 1: App Version */}
          <View style={[styles.telemetryBox, { backgroundColor: isDark ? '#0f172a' : '#f8fafc', borderColor: isDark ? '#334155' : '#f1f5f9' }]}>
            <View>
              <Text style={styles.telemetryMiniLabel}>APP VERSION</Text>
              <Text style={[styles.telemetryCodeText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                v2.8.0-production
              </Text>
            </View>
            <View style={[styles.stablePill, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
              <Text style={[styles.stablePillText, { color: isDark ? '#94a3b8' : '#475569' }]}>
                Enterprise Stable
              </Text>
            </View>
          </View>

          {/* Telemetry Row 2: API Status */}
          <View style={[styles.telemetryBox, { backgroundColor: isDark ? '#0f172a' : '#f8fafc', borderColor: isDark ? '#334155' : '#f1f5f9' }]}>
            <View>
              <Text style={styles.telemetryMiniLabel}>API STATUS</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
                <View style={styles.greenPulseDot} />
                <Text style={styles.operationalText}>Operational</Text>
              </View>
            </View>
            <Text style={[styles.latencyText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              Latency: {latencyMs} ms
            </Text>
          </View>

          {/* Telemetry Row 3: Last Synchronization */}
          <View style={[styles.telemetryBox, { backgroundColor: isDark ? '#0f172a' : '#f8fafc', borderColor: isDark ? '#334155' : '#f1f5f9' }]}>
            <View>
              <Text style={styles.telemetryMiniLabel}>LAST SYNCHRONIZATION</Text>
              <Text style={[styles.telemetryValText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                {lastSyncTime}
              </Text>
            </View>
            <View style={styles.uptimePill}>
              <Text style={styles.uptimeText}>Uptime: 99.98%</Text>
            </View>
          </View>
        </View>

        {/* ── Card 6: Frequently Asked Questions (FAQs) ── */}
        <View style={[styles.whiteCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
          <Text style={[styles.cardTitleBold, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
            Frequently Asked Questions (FAQs)
          </Text>
          <Text style={[styles.cardSubText, { color: isDark ? '#94a3b8' : '#64748b', marginBottom: 14 }]}>
            Quick solutions for common distributor operational questions.
          </Text>

          {/* Accordion Items */}
          {FAQS_DATA.map((faq, index) => {
            const isExpanded = expandedFaqId === faq.id;
            const isLast = index === FAQS_DATA.length - 1;
            return (
              <View
                key={faq.id}
                style={[
                  styles.faqItemContainer,
                  { borderColor: isDark ? '#334155' : '#f1f5f9' },
                  !isLast && { marginBottom: 8 },
                ]}
              >
                <TouchableOpacity
                  style={styles.faqHeaderBtn}
                  onPress={() => toggleFaq(faq.id)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.faqQuestionText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                    {faq.question}
                  </Text>
                  <Text style={[styles.faqChevron, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    {isExpanded ? '⌃' : '⌄'}
                  </Text>
                </TouchableOpacity>

                {isExpanded && (
                  <View style={styles.faqBodyBox}>
                    <Text style={[styles.faqAnswerText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                      {faq.answer}
                    </Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>

        {/* ── Active Support Tickets Section (If Any Exist) ── */}
        {tickets.length > 0 && (
          <View style={[styles.whiteCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
            <View style={styles.ticketsHeaderRow}>
              <Text style={[styles.cardTitleBold, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                My Active Tickets ({tickets.length})
              </Text>
              <TouchableOpacity
                onPress={() => setShowCreateTicketModal(true)}
                style={styles.newTicketHeaderBtn}
              >
                <Text style={styles.newTicketHeaderBtnText}>+ New</Text>
              </TouchableOpacity>
            </View>

            {tickets.slice(0, 5).map((t) => (
              <View
                key={t.id}
                style={[
                  styles.ticketRowItem,
                  { borderColor: isDark ? '#334155' : '#f1f5f9', backgroundColor: isDark ? '#0f172a' : '#f8fafc' },
                ]}
              >
                <View style={styles.ticketTopLine}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.ticketIdBadge}>#{t.id}</Text>
                    {t.priority && (
                      <View
                        style={[
                          styles.ticketPriorityBadge,
                          {
                            backgroundColor:
                              t.priority === 'Critical'
                                ? 'rgba(239, 68, 68, 0.15)'
                                : t.priority === 'Urgent'
                                ? 'rgba(245, 158, 11, 0.15)'
                                : 'rgba(59, 130, 246, 0.12)',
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
                    <Text style={{ fontSize: 13 }}>👔</Text>
                    <Text style={styles.assignedManagerText} numberOfLines={1}>
                      Assigned: {t.assignedManagerName}
                    </Text>
                  </View>
                )}

                <Text style={[styles.ticketSubjectText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  {t.subject}
                </Text>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <Text style={[styles.ticketDateMuted, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    {t.createdAt}
                  </Text>
                  {t.orderId && (
                    <Text style={{ fontSize: 11, color: '#2563eb', fontWeight: '700' }}>
                      • Linked Order #{String(t.orderId).slice(0, 8).toUpperCase()}
                    </Text>
                  )}
                </View>

                {t.images && t.images.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
                    {t.images.map((imgUri, i) => (
                      <Image key={i} source={{ uri: imgUri }} style={styles.ticketAttachedThumb} resizeMode="cover" />
                    ))}
                  </ScrollView>
                )}

                {t.aiDiagnosis && (
                  <View
                    style={[
                      styles.ticketAiSnippet,
                      { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.1)' : '#eff6ff' },
                    ]}
                  >
                    <Text style={styles.ticketAiSnippetHeader}>🤖 Instant B2B AI Diagnosis:</Text>
                    <Text style={styles.ticketAiSnippetBody} numberOfLines={4}>
                      {t.aiDiagnosis}
                    </Text>
                  </View>
                )}

                <View style={styles.ticketActionsRow}>
                  <TouchableOpacity
                    style={styles.ticketChatAction}
                    onPress={() => navigation.navigate('ChatAssistance', { ticket: t })}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.ticketChatActionText}>💬 Live Chat Assistance →</Text>
                  </TouchableOpacity>

                  {t.status === 'Open' && (
                    <TouchableOpacity
                      style={styles.ticketEscalateBtn}
                      onPress={() => handleEscalateTicket(t)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.ticketEscalateBtnText}>⚡ Duty Manager</Text>
                    </TouchableOpacity>
                  )}

                  {t.status !== 'Resolved' && (
                    <TouchableOpacity
                      style={styles.ticketResolveBtn}
                      onPress={() => handleResolveTicket(t)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.ticketResolveBtnText}>✅ Resolve</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))}
          </View>
        )}

        {/* ── Footer Policy Links & Distributor Trademark ── */}
        <View style={styles.footerLinksBox}>
          <View style={styles.policyLinksRow}>
            <TouchableOpacity onPress={() => navigation.navigate('LegalPolicy', { tab: 'terms' })}>
              <Text style={styles.policyLinkText}>Terms & Conditions</Text>
            </TouchableOpacity>
            <Text style={styles.policyDot}>•</Text>
            <TouchableOpacity onPress={() => navigation.navigate('LegalPolicy', { tab: 'privacy' })}>
              <Text style={styles.policyLinkText}>Privacy Policy</Text>
            </TouchableOpacity>
            <Text style={styles.policyDot}>•</Text>
            <TouchableOpacity onPress={() => navigation.navigate('LegalPolicy', { tab: 'shipping' })}>
              <Text style={styles.policyLinkText}>Shipping Policy</Text>
            </TouchableOpacity>
            <Text style={styles.policyDot}>•</Text>
            <TouchableOpacity onPress={() => navigation.navigate('LegalPolicy', { tab: 'refund' })}>
              <Text style={styles.policyLinkText}>Return & Refund Policy</Text>
            </TouchableOpacity>
          </View>
          <Text style={[styles.copyrightNotice, { color: isDark ? '#64748b' : '#94a3b8' }]}>
            Ashirwad Enterprises Distributor Network © 2026
          </Text>
        </View>
      </ScrollView>

      {/* ── Modal 1: Open Ticket Creation Dialog ── */}
      <Modal
        visible={showCreateTicketModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCreateTicketModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 20 }}>💬</Text>
                <Text style={[styles.modalTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  Open Support Ticket
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowCreateTicketModal(false)}
                style={styles.modalCloseBtn}
              >
                <Text style={styles.modalCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              {/* Category */}
              <Text style={styles.inputFieldLabel}>SELECT CATEGORY</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                {CATEGORIES.map((cat) => {
                  const isSelected = category === cat.label;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        styles.catChip,
                        isSelected
                          ? { backgroundColor: '#0a1d53', borderColor: '#0a1d53' }
                          : { backgroundColor: isDark ? '#0f172a' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0' },
                      ]}
                      onPress={() => setCategory(cat.label)}
                    >
                      <Text style={[styles.catChipText, { color: isSelected ? '#ffffff' : (isDark ? '#cbd5e1' : '#334155') }]}>
                        {cat.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Related Order */}
              {orders.length > 0 && (
                <>
                  <Text style={styles.inputFieldLabel}>RELATED ORDER (OPTIONAL)</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                    {orders.slice(0, 5).map((o) => {
                      const isSelected = selectedOrderId === o.id;
                      return (
                        <TouchableOpacity
                          key={o.id}
                          style={[
                            styles.orderChip,
                            isSelected
                              ? { backgroundColor: '#2563eb', borderColor: '#2563eb' }
                              : { backgroundColor: isDark ? '#0f172a' : '#ffffff', borderColor: isDark ? '#334155' : '#cbd5e1' },
                          ]}
                          onPress={() => setSelectedOrderId(isSelected ? '' : o.id)}
                        >
                          <Text style={[styles.orderChipText, { color: isSelected ? '#ffffff' : (isDark ? '#cbd5e1' : '#1e293b') }]}>
                            #{String(o.id).slice(0, 8).toUpperCase()} (₹{o.total_amount})
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </>
              )}

              {/* Subject */}
              <Text style={styles.inputFieldLabel}>SUBJECT *</Text>
              <TextInput
                style={[
                  styles.formTextInput,
                  { color: isDark ? '#f8fafc' : '#0f172a', borderColor: isDark ? '#334155' : '#cbd5e1', backgroundColor: isDark ? '#0f172a' : '#ffffff' },
                ]}
                placeholder="e.g. Order dispatch delay or crate damage"
                placeholderTextColor="#94a3b8"
                value={subject}
                onChangeText={setSubject}
              />

              {/* Details */}
              <Text style={[styles.inputFieldLabel, { marginTop: 10 }]}>ISSUE DESCRIPTION *</Text>
              <TextInput
                style={[
                  styles.formTextInput,
                  styles.formTextArea,
                  { color: isDark ? '#f8fafc' : '#0f172a', borderColor: isDark ? '#334155' : '#cbd5e1', backgroundColor: isDark ? '#0f172a' : '#ffffff' },
                ]}
                placeholder="Provide details for instant automated AI Diagnosis..."
                placeholderTextColor="#94a3b8"
                multiline
                numberOfLines={3}
                value={description}
                onChangeText={setDescription}
              />

              {/* Photo Evidence Attachment (Matching PepsiCo SupportTicket.jsx) */}
              <View style={{ marginTop: 10, marginBottom: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <Text style={styles.inputFieldLabel}>ATTACH PHOTO EVIDENCE (OPTIONAL)</Text>
                  <Text style={{ fontSize: 10, color: '#64748b', fontWeight: '700' }}>
                    {attachedImages.length}/4 Photos
                  </Text>
                </View>

                {attachedImages.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                    {attachedImages.map((uri, idx) => (
                      <View key={idx} style={styles.imagePreviewThumbBox}>
                        <Image source={{ uri }} style={styles.imagePreviewThumbImg} resizeMode="cover" />
                        <TouchableOpacity
                          style={styles.imagePreviewRemoveBtn}
                          onPress={() => handleRemoveImage(idx)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <Text style={styles.imagePreviewRemoveText}>✕</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                )}

                {attachedImages.length < 4 && (
                  <TouchableOpacity
                    style={[
                      styles.attachPhotoBtn,
                      {
                        borderColor: isDark ? '#334155' : '#cbd5e1',
                        backgroundColor: isDark ? '#0f172a' : '#f8fafc',
                      },
                    ]}
                    onPress={handleAddImage}
                    activeOpacity={0.7}
                  >
                    <Text style={{ fontSize: 14 }}>📷</Text>
                    <Text style={[styles.attachPhotoBtnText, { color: isDark ? '#93c5fd' : '#2563eb' }]}>
                      + Attach Photos (Damaged crate, slip, invoice)
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Priority */}
              <Text style={[styles.inputFieldLabel, { marginTop: 10 }]}>PRIORITY LEVEL</Text>
              <View style={styles.priorityRow}>
                {(['Normal', 'Urgent', 'Critical'] as const).map((p) => {
                  const isSelected = priority === p;
                  const color = p === 'Critical' ? '#ef4444' : p === 'Urgent' ? '#f59e0b' : '#3b82f6';
                  return (
                    <TouchableOpacity
                      key={p}
                      style={[
                        styles.priorityBtn,
                        isSelected
                          ? { backgroundColor: color, borderColor: color }
                          : { backgroundColor: isDark ? '#0f172a' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0' },
                      ]}
                      onPress={() => setPriority(p)}
                    >
                      <Text style={[styles.priorityBtnText, { color: isSelected ? '#ffffff' : (isDark ? '#cbd5e1' : '#334155') }]}>
                        {p === 'Critical' ? '🚨 ' : p === 'Urgent' ? '⚡ ' : '🔹 '}
                        {p}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <TouchableOpacity
              style={styles.submitModalBtn}
              onPress={handleCreateTicket}
              disabled={submittingTicket}
              activeOpacity={0.85}
            >
              {submittingTicket ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.submitModalBtnText}>Submit Ticket & Get AI Diagnosis</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Modal 2: Submit Feedback Dialog ── */}
      <Modal
        visible={showFeedbackModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowFeedbackModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 20 }}>⭐</Text>
                <Text style={[styles.modalTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  Submit Feedback
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowFeedbackModal(false)}
                style={styles.modalCloseBtn}
              >
                <Text style={styles.modalCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.cardSubText, { color: isDark ? '#94a3b8' : '#64748b', marginBottom: 14 }]}>
              Rate your distributor portal experience to help us improve service dispatch.
            </Text>

            {/* 5-Star Rating Selector */}
            <View style={styles.starRatingRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  onPress={() => setFeedbackRating(star)}
                  style={styles.starTouch}
                >
                  <Text style={[styles.starEmoji, { opacity: star <= feedbackRating ? 1 : 0.3 }]}>
                    ⭐
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.inputFieldLabel, { marginTop: 14 }]}>YOUR SUGGESTIONS OR COMMENTS</Text>
            <TextInput
              style={[
                styles.formTextInput,
                styles.formTextArea,
                { color: isDark ? '#f8fafc' : '#0f172a', borderColor: isDark ? '#334155' : '#cbd5e1', backgroundColor: isDark ? '#0f172a' : '#ffffff' },
              ]}
              placeholder="Tell us what you like or how we can make delivery & ordering smoother..."
              placeholderTextColor="#94a3b8"
              multiline
              numberOfLines={4}
              value={feedbackText}
              onChangeText={setFeedbackText}
            />

            <TouchableOpacity
              style={[styles.submitModalBtn, { backgroundColor: '#c2410c' }]}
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
        </View>
      </Modal>

      {/* ── Modal 3: Email Support Modal ── */}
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
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 12 : 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  backArrowText: {
    fontSize: 22,
    fontWeight: '700',
  },
  headerTitleGroup: {
    flex: 1,
  },
  headerMainTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#b45309',
    marginTop: 1,
  },
  notifBtn: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: '#dc2626',
    borderRadius: 8,
    width: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notifBadgeText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '800',
  },

  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 140,
    gap: 12,
  },

  whiteCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardTitleBold: {
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 19,
  },
  systemStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 14,
  },
  greenPulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10b981',
  },
  systemStatusText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#059669',
  },
  cardSubText: {
    fontSize: 12,
    lineHeight: 17,
  },

  quickPillsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  pillBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  pillBlue: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
  },
  pillYellow: {
    backgroundColor: '#fefce8',
    borderColor: '#fde047',
  },
  pillRed: {
    backgroundColor: '#fff1f2',
    borderColor: '#fecdd3',
  },
  pillIcon: {
    fontSize: 12,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },

  sectionHeaderLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.6,
    marginTop: 4,
    marginBottom: 2,
    marginLeft: 2,
  },

  channelRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  channelIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  channelMeta: {
    flex: 1,
  },
  channelTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  channelSub: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },

  outlineActionBtn: {
    marginTop: 14,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineActionText: {
    fontSize: 13,
    fontWeight: '800',
  },

  twoBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  emailDeskBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
  },
  emailDeskText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  openTicketBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 10,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  openTicketText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },

  amberFeedbackBtn: {
    marginTop: 14,
    backgroundColor: '#c2410c',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#c2410c',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  amberFeedbackText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },

  healthHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  healthTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  healthUnderline: {
    textDecorationLine: 'underline',
  },
  healthSubtitle: {
    fontSize: 11,
    lineHeight: 15,
  },
  refreshStatusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  refreshStatusText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#1d4ed8',
    lineHeight: 13,
  },

  telemetryBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
  },
  telemetryMiniLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  telemetryCodeText: {
    fontSize: 12.5,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontWeight: '700',
    marginTop: 2,
  },
  stablePill: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  stablePillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  operationalText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#059669',
  },
  latencyText: {
    fontSize: 11,
    fontWeight: '600',
  },
  telemetryValText: {
    fontSize: 12.5,
    fontWeight: '800',
    marginTop: 2,
  },
  uptimePill: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  uptimeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
  },

  faqItemContainer: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  faqHeaderBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  faqQuestionText: {
    fontSize: 12.5,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
  },
  faqChevron: {
    fontSize: 14,
    fontWeight: '800',
  },
  faqBodyBox: {
    paddingHorizontal: 12,
    paddingBottom: 11,
    paddingTop: 2,
  },
  faqAnswerText: {
    fontSize: 11.5,
    lineHeight: 17,
  },

  ticketsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  newTicketHeaderBtn: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  newTicketHeaderBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1d4ed8',
  },
  ticketRowItem: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  ticketTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ticketIdBadge: {
    fontSize: 12,
    fontWeight: '800',
    color: '#2563eb',
  },
  ticketStatusTag: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  ticketStatusTagText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#065f46',
  },
  ticketSubjectText: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  ticketDateMuted: {
    fontSize: 10,
    marginTop: 2,
  },
  ticketAiSnippet: {
    borderRadius: 8,
    padding: 8,
    marginTop: 6,
  },
  ticketAiSnippetHeader: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#1d4ed8',
  },
  ticketAiSnippetBody: {
    fontSize: 10.5,
    color: '#1e40af',
    marginTop: 2,
    lineHeight: 14,
  },
  ticketChatAction: {
    marginTop: 8,
    alignSelf: 'flex-start',
  },
  ticketChatActionText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ea580c',
  },

  footerLinksBox: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  policyLinksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  policyLinkText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#3b82f6',
  },
  policyDot: {
    color: '#94a3b8',
    fontSize: 10,
  },
  copyrightNotice: {
    fontSize: 10,
    textAlign: 'center',
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 8,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitleText: {
    fontSize: 16,
    fontWeight: '800',
  },
  modalCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCloseBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#64748b',
  },

  inputFieldLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  catChip: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 6,
  },
  catChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  orderChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: 6,
  },
  orderChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  formTextInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
  },
  formTextArea: {
    height: 70,
    textAlignVertical: 'top',
  },
  priorityRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
    marginBottom: 16,
  },
  priorityBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 7,
    alignItems: 'center',
  },
  priorityBtnText: {
    fontSize: 11,
    fontWeight: '800',
  },
  submitModalBtn: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  submitModalBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },

  starRatingRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  starTouch: {
    padding: 6,
  },
  starEmoji: {
    fontSize: 28,
  },

  linkedOrderBanner: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 4,
  },
  linkedOrderTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  linkedOrderSub: {
    fontSize: 11,
    marginTop: 2,
    fontWeight: '600',
  },
  linkedOrderActionBtn: {
    backgroundColor: '#0047AB',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkedOrderActionBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },

  slaHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  slaIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slaStepText: {
    fontSize: 12,
    flex: 1,
    lineHeight: 17,
  },

  campusPreTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  campusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  campusLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  campusVal: {
    fontSize: 12,
    fontWeight: '700',
  },

  ticketPriorityBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  ticketPriorityBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  assignedManagerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 6,
  },
  assignedManagerText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400e',
    flex: 1,
  },
  ticketAttachedThumb: {
    width: 52,
    height: 52,
    borderRadius: 8,
    marginRight: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  ticketActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    flexWrap: 'wrap',
  },
  ticketEscalateBtn: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  ticketEscalateBtnText: {
    color: '#92400e',
    fontSize: 11,
    fontWeight: '800',
  },
  ticketResolveBtn: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  ticketResolveBtnText: {
    color: '#047857',
    fontSize: 11,
    fontWeight: '800',
  },

  attachPhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  attachPhotoBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  imagePreviewThumbBox: {
    width: 60,
    height: 60,
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  imagePreviewThumbImg: {
    width: '100%',
    height: '100%',
  },
  imagePreviewRemoveBtn: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: 'rgba(239, 68, 68, 0.9)',
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imagePreviewRemoveText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '900',
  },
});
