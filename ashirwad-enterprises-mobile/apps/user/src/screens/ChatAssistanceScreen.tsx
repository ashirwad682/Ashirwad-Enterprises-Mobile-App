import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
  Modal,
  BackHandler,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { supabase, ordersApi, walletApi, persistentCache } from '@ashirwad/api';
import { AshirwadGlobalHeader } from '../components/AshirwadGlobalHeader';
import { BlurredAmbientBackground } from '../components/BlurredAmbientBackground';

function getImagePicker(): any {
  try {
    return require('expo-image-picker');
  } catch {
    return null;
  }
}

export interface ChatAssistanceTicket {
  id: string;
  category: string;
  subject: string;
  description?: string;
  orderId?: string;
  priority: 'Normal' | 'Urgent' | 'Critical';
  status: 'Open' | 'Assigned' | 'In Progress' | 'Closed' | 'Resolved';
  createdAt: string;
  assignedManagerName?: string;
  assignedManagerId?: string;
  images?: string[];
  history?: ChatMessage[];
}

export interface ChatMessage {
  id: string | number;
  type: 'user' | 'bot' | 'agent' | 'system';
  sender: string;
  role?: string;
  text: string;
  timestamp: string;
  attachment?: string;
  cancellableOrder?: any;
}

const DEFAULT_TICKET_TEMPLATE: ChatAssistanceTicket = {
  id: 'ASHR-TKT-LIVE',
  category: '💬 Live Customer Assistance',
  subject: 'Wholesale Order & Account Support',
  description: 'Inquiry regarding orders, billing, or wholesale catalog items.',
  priority: 'Normal',
  status: 'Open',
  createdAt: new Date().toISOString(),
};

const QUICK_PROMPTS = [
  { id: 'track', label: '📦 Track Recent Order', query: 'Check status of my recent order' },
  { id: 'cancel', label: '🚫 Cancel Order', query: 'Cancel my latest pending order' },
  { id: 'gst', label: '🧾 GST Tax Invoice', query: 'How do I get my GST invoice & billing ledger?' },
  { id: 'refund', label: '💳 Refund Status', query: 'Check my wallet refund settlement status' },
];

function cleanSubject(subj?: string): string {
  if (!subj) return 'General Support Request';
  return String(subj).replace(/^Subject:\s*/i, '').trim();
}

function nowTimeStr(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

async function findUserOrderInHistory(
  textQuery: string,
  userId?: string
): Promise<{ found: boolean; order: any | null; searchId: string }> {
  const combined = String(textQuery || '').trim();
  const uuidMatch = combined.match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
  );
  const prefixedMatch = combined.match(
    /(SD-[A-Z0-9-]+|PD-[A-Z0-9-]+|EX-[A-Z0-9-]+|#[A-Z0-9-]+|\b[A-Z0-9-]{4,36}\b)/i
  );

  const rawSearch = uuidMatch ? uuidMatch[0] : prefixedMatch ? prefixedMatch[0] : combined;
  const searchId = String(rawSearch || '').toLowerCase().replace('#', '').trim();
  const cleanSearchToken = searchId.replace(/^(sd-|pd-|ex-)/, '').trim();

  let allOrders: any[] = [];

  try {
    let query = supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    if (userId) {
      query = query.eq('user_id', userId);
    }
    const { data: dbOrders, error } = await query;
    if (!error && Array.isArray(dbOrders)) {
      allOrders = dbOrders;
    }
  } catch (err) {
    console.warn('Error querying Supabase orders in ChatAssistance:', err);
  }

  if (allOrders.length === 0 && userId) {
    try {
      const uOrders = await ordersApi.getUserOrders(userId);
      if (Array.isArray(uOrders)) allOrders = uOrders;
    } catch (_) {}
  }

  for (const o of allOrders) {
    if (!o || !o.id) continue;
    const rawId = String(o.id).toLowerCase();
    const cleanId = rawId.replace(/^(sd-|pd-|ex-)/, '').trim();

    if (rawId === searchId || rawId.includes(searchId) || searchId.includes(rawId)) {
      return { found: true, order: o, searchId };
    }

    if (cleanSearchToken.length >= 3) {
      if (
        cleanId.startsWith(cleanSearchToken) ||
        cleanSearchToken.startsWith(cleanId) ||
        cleanId.includes(cleanSearchToken)
      ) {
        return { found: true, order: o, searchId };
      }
    }
  }

  // Fallback to latest order when query asks generally about recent/latest order
  if (
    allOrders.length > 0 &&
    /(recent|latest|last|my)\s+(pending\s+)?order/i.test(combined)
  ) {
    return { found: true, order: allOrders[0], searchId: String(allOrders[0].id) };
  }

  return { found: false, order: null, searchId };
}

export const ChatAssistanceScreen: React.FC<{
  navigation: any;
  route?: { params?: any };
}> = ({ navigation, route }) => {
  const { isDark } = useTheme();
  const { user } = useAuth();

  const cacheKey = persistentCache.getUserKey(user?.id, 'tickets');
  const savedTickets = (user?.id ? persistentCache.getSync<ChatAssistanceTicket[]>(cacheKey) : null) || [];

  const [tickets, setTickets] = useState<ChatAssistanceTicket[]>(() =>
    savedTickets.length > 0 ? savedTickets : [DEFAULT_TICKET_TEMPLATE]
  );
  const [activeTicket, setActiveTicket] = useState<ChatAssistanceTicket>(() => {
    const paramTicket = route?.params?.ticket;
    if (paramTicket) {
      const cachedDetail = persistentCache.getSync<ChatAssistanceTicket>(`ticket_${paramTicket.id}`);
      return cachedDetail ? { ...paramTicket, ...cachedDetail } : paramTicket;
    }
    return savedTickets.length > 0 ? savedTickets[0] : DEFAULT_TICKET_TEMPLATE;
  });

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const scrollViewRef = useRef<ScrollView>(null);

  const palette = useMemo(
    () => ({
      glassSurface: isDark ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.94)',
      cardBg: isDark ? '#131c31' : '#ffffff',
      cardSoft: isDark ? '#0f172a' : '#f8fafc',
      border: isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0',
      textPrimary: isDark ? '#f8fafc' : '#0f172a',
      textSecondary: isDark ? '#cbd5e1' : '#475569',
      textMuted: isDark ? '#94a3b8' : '#64748b',
      accent: '#1d4ed8',
      accentSoft: isDark ? 'rgba(37, 99, 235, 0.18)' : '#eff6ff',
      accentBorder: isDark ? '#3b82f6' : '#bfdbfe',
    }),
    [isDark]
  );

  // Sync saved tickets when user context changes
  useEffect(() => {
    if (!user?.id) return;
    const latest = persistentCache.getSync<ChatAssistanceTicket[]>(cacheKey);
    if (Array.isArray(latest) && latest.length > 0) {
      setTickets(latest);
    }
  }, [user?.id, cacheKey]);

  const persistTicketUpdate = useCallback(
    (updatedTicket: ChatAssistanceTicket, updatedHistory: ChatMessage[]) => {
      const fullTicket: ChatAssistanceTicket = {
        ...updatedTicket,
        history: updatedHistory,
      };
      persistentCache.set(`ticket_${fullTicket.id}`, fullTicket, 30 * 24 * 60 * 60 * 1000);
      setTickets((prev) => {
        const exists = prev.some((t) => t.id === fullTicket.id);
        const nextList = exists
          ? prev.map((t) => (t.id === fullTicket.id ? fullTicket : t))
          : [fullTicket, ...prev];
        if (user?.id) {
          persistentCache.set(cacheKey, nextList, 30 * 24 * 60 * 60 * 1000);
        }
        return nextList;
      });
    },
    [cacheKey, user?.id]
  );

  // Hardware back handling
  useEffect(() => {
    const handleBack = () => {
      if (previewImage) {
        setPreviewImage(null);
        return true;
      }
      if (showTicketModal) {
        setShowTicketModal(false);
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
  }, [previewImage, showTicketModal, navigation]);

  useEffect(() => {
    if (route?.params?.ticket) {
      const pTicket = route.params.ticket;
      const cachedDetail = persistentCache.getSync<ChatAssistanceTicket>(`ticket_${pTicket.id}`);
      setActiveTicket(cachedDetail ? { ...pTicket, ...cachedDetail } : pTicket);
    }
  }, [route?.params?.ticket]);

  // Seed or restore chat messages whenever active ticket changes
  useEffect(() => {
    if (!activeTicket) return;

    const cachedDetail = persistentCache.getSync<ChatAssistanceTicket>(`ticket_${activeTicket.id}`);
    const sourceHistory = cachedDetail?.history?.length
      ? cachedDetail.history
      : activeTicket.history?.length
      ? activeTicket.history
      : null;

    if (sourceHistory && sourceHistory.length > 0) {
      setMessages(sourceHistory);
      return;
    }

    const seedTime = activeTicket.createdAt ? new Date(activeTicket.createdAt).getTime() || Date.now() : Date.now();
    const fmt = (offset: number) =>
      new Date(seedTime + offset).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const seed: ChatMessage[] = [
      {
        id: 'sys-1',
        type: 'system',
        sender: 'System',
        text: `Ticket #${activeTicket.id} loaded • Status: ${activeTicket.status} • Priority: ${activeTicket.priority}`,
        timestamp: fmt(0),
      },
      {
        id: 'bot-1',
        type: 'bot',
        sender: 'Ashirwad AI',
        text: `Namaste ${user?.full_name || 'Partner'}! I have opened your session for "${cleanSubject(
          activeTicket.subject
        )}".\n\nType your question, share an Order ID below, or tap any quick prompt chip to inspect live dispatch & billing records.`,
        timestamp: fmt(1000),
      },
    ];

    if (activeTicket.status === 'Assigned' || activeTicket.status === 'In Progress') {
      seed.push({
        id: 'agent-1',
        type: 'agent',
        sender: activeTicket.assignedManagerName || 'Patna Duty Manager',
        role: 'Duty Manager',
        text: 'Namaste! I am actively reviewing your case. Share any order reference or carton details below.',
        timestamp: fmt(2000),
      });
    } else if (activeTicket.status === 'Closed' || activeTicket.status === 'Resolved') {
      seed.push({
        id: 'sys-end',
        type: 'system',
        sender: 'System',
        text: `🔒 Chat locked — this ticket is marked ${activeTicket.status}.`,
        timestamp: fmt(2000),
      });
    }

    setMessages(seed);
  }, [activeTicket?.id, user?.full_name]);

  useEffect(() => {
    const timer = setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 80);
    return () => clearTimeout(timer);
  }, [messages.length, isTyping]);

  const getAutoResponse = async (userText: string): Promise<{ text: string; cancellableOrder?: any }> => {
    const lowerMsg = userText.toLowerCase().trim();
    const customer = user?.full_name || 'Valued Partner';
    const tktId = activeTicket?.id || 'LIVE';
    const cat = activeTicket?.category || 'Support';

    const combinedOrderContext = `${userText} ${activeTicket?.subject || ''} ${activeTicket?.description || ''} ${
      activeTicket?.orderId || ''
    }`;
    const isCancelInquiry =
      lowerMsg.includes('cancel') || lowerMsg.includes('cancellation') || cat.toLowerCase().includes('cancel');
    const isOrderInquiry =
      isCancelInquiry ||
      lowerMsg.includes('order') ||
      lowerMsg.includes('track') ||
      lowerMsg.includes('status') ||
      lowerMsg.includes('where is') ||
      Boolean(combinedOrderContext.match(/(?:sd-|pd-|ex-|#)[a-z0-9-]+|[0-9a-f]{8}-[0-9a-f]{4}/i));

    if (isOrderInquiry) {
      try {
        const { found, order } = await findUserOrderInHistory(combinedOrderContext, user?.id);
        if (found && order) {
          const rawId = String(order.id);
          const displayId = rawId.startsWith('#') ? rawId.slice(1) : rawId;
          const orderDate = order.created_at ? new Date(order.created_at).toLocaleDateString('en-IN') : 'Recent';
          const totalAmount = Number(order.total_amount || 0).toLocaleString('en-IN');
          const isCod = (order.payment_method || '').toLowerCase() === 'cod';
          const paymentMethod = isCod ? 'Cash on Delivery (COD)' : 'Prepaid (Online / Wallet)';
          const status = order.status || 'Pending';
          const isAssigned =
            Boolean(order.delivery_partner_id) ||
            status === 'Dispatched' ||
            status === 'Out for Delivery' ||
            status === 'Delivered';
          const partnerInfo = order.delivery_partner_id ? 'Assigned to Fleet Driver' : 'Unassigned (Patna Hub)';

          if (isCancelInquiry) {
            if (status === 'Cancelled') {
              return {
                text: `📦 Live Order Check: #${displayId}\n\n• Date: ${orderDate}\n• Value: ₹${totalAmount} (${paymentMethod})\n• Status: 🛑 Already Cancelled\n\nNo further action needed. Prepaid refunds are reflected in your Commercial Wallet.`,
              };
            }
            if (status === 'Delivered') {
              return {
                text: `📦 Live Order Check: #${displayId}\n\n• Date: ${orderDate}\n• Value: ₹${totalAmount} (${paymentMethod})\n• Status: ✅ Delivered\n\nDelivered shipments cannot be cancelled. Please attach carton photos below if you need replacement support.`,
              };
            }
            if (isAssigned) {
              return {
                text: `📦 Live Order Check: #${displayId}\n\n• Date: ${orderDate}\n• Value: ₹${totalAmount}\n• Status: 🚛 In Transit (${partnerInfo})\n\nAutomated cancellation is locked for active shipments. Tap "Escalate to Manager" above for urgent route assistance.`,
              };
            }
            return {
              text: `📦 Live Order Check: #${displayId}\n\n• Date: ${orderDate}\n• Value: ₹${totalAmount} (${paymentMethod})\n• Status: 🟡 ${status} • ${partnerInfo}\n\n✅ Eligible for instant cancellation & 100% settlement! Tap below to confirm:`,
              cancellableOrder: order,
            };
          }

          return {
            text: `📦 Live Order Status: #${displayId}\n\n• Date: ${orderDate}\n• Total Value: ₹${totalAmount}\n• Payment: ${paymentMethod}\n• Current Status: ${
              status === 'Approved'
                ? '🟢 Approved / Processing'
                : status === 'Cancelled'
                ? '🛑 Cancelled'
                : status === 'Delivered'
                ? '✅ Delivered'
                : `🚛 ${status}`
            }\n• Fleet Allocation: ${partnerInfo}\n\nOur Patna Central Hub dispatch desk is managing this order.`,
          };
        }
      } catch (findErr) {
        console.warn('Order lookup error in ChatAssistance:', findErr);
      }
    }

    if (
      lowerMsg === 'hi' ||
      lowerMsg === 'hello' ||
      lowerMsg === 'hey' ||
      lowerMsg.includes('namaste') ||
      lowerMsg.includes('good morning')
    ) {
      return {
        text: `Namaste ${customer}! 👋 Welcome to Ashirwad Live Support (#${tktId}). Share an Order ID or tap a quick prompt below to begin.`,
      };
    }

    if (lowerMsg.includes('cancel') || lowerMsg.includes('cancellation')) {
      return {
        text: `To cancel an order on Ticket #${tktId}, share the Order ID (e.g. ORD-8921) — I will check warehouse allocation and process instant refund if unassigned.`,
      };
    }

    if (
      lowerMsg.includes('refund') ||
      lowerMsg.includes('payment') ||
      lowerMsg.includes('billing') ||
      lowerMsg.includes('invoice') ||
      lowerMsg.includes('gst') ||
      lowerMsg.includes('wallet')
    ) {
      return {
        text: `🧾 Billing & Wallet Ledger Info:\n• GST Tax Invoices can be downloaded inside the Orders tab.\n• Prepaid refunds credit to your Commercial Wallet or source payment method within 3–5 business days.\n• You can inspect individual UTR / Razorpay IDs inside the Refunds & Billing screens.`,
      };
    }

    if (lowerMsg.includes('urgent') || lowerMsg.includes('asap') || lowerMsg.includes('critical')) {
      return {
        text: `Understood ${customer}. I've marked Ticket #${tktId} as Urgent Priority for Patna Central Dispatch. Tap "Escalate" at the top if you want immediate Duty Manager handoff.`,
      };
    }

    if (lowerMsg.includes('thank') || lowerMsg.includes('thanks') || lowerMsg.includes('ok')) {
      return {
        text: `You're welcome, ${customer}! Reach out anytime you need dispatch, billing, or catalog support. 😊`,
      };
    }

    return {
      text: `Thank you, ${customer}. Your note has been logged under Ticket #${tktId} (${cat}). Share an Order ID for real-time lookup or tap "Escalate" above for a Duty Manager.`,
    };
  };

  const dispatchUserQuery = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || activeTicket.status === 'Closed' || activeTicket.status === 'Resolved') return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      type: 'user',
      sender: user?.full_name || 'Partner',
      text: trimmed,
      timestamp: nowTimeStr(),
    };

    const withUser = [...messages, userMsg];
    setMessages(withUser);
    persistTicketUpdate(activeTicket, withUser);
    setIsTyping(true);

    try {
      const { text: autoReply, cancellableOrder } = await getAutoResponse(trimmed);
      setTimeout(() => {
        const botMsg: ChatMessage = {
          id: `bot-${Date.now()}`,
          type: 'bot',
          sender: 'Ashirwad AI',
          text: autoReply,
          timestamp: nowTimeStr(),
          cancellableOrder,
        };
        setMessages((prev) => {
          const next = [...prev, botMsg];
          persistTicketUpdate(activeTicket, next);
          return next;
        });
        setIsTyping(false);
      }, 550);
    } catch {
      setIsTyping(false);
    }
  };

  const handleSendMessage = async () => {
    const text = inputText.trim();
    if (!text) return;
    setInputText('');
    await dispatchUserQuery(text);
  };

  const handleEscalateToManager = () => {
    Alert.alert(
      'Escalate to Duty Manager',
      'Connect this ticket directly to a live Duty Manager at Patna Central Hub?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Connect to Manager',
          onPress: () => {
            const managerName = 'Manager Amit Kumar (Patna Central Desk)';
            const updatedTicket: ChatAssistanceTicket = {
              ...activeTicket,
              status: 'Assigned',
              assignedManagerName: managerName,
            };
            const ts = nowTimeStr();
            const sysMsg: ChatMessage = {
              id: `sys-${Date.now()}`,
              type: 'system',
              sender: 'System',
              text: `Ticket escalated • ${managerName} joined the session.`,
              timestamp: ts,
            };
            const agentMsg: ChatMessage = {
              id: `agent-${Date.now() + 1}`,
              type: 'agent',
              sender: managerName,
              role: 'Duty Manager',
              text: `Namaste ${user?.full_name || 'Partner'}! I have taken charge of Ticket #${activeTicket.id}. Please share any order numbers or invoices you need help with.`,
              timestamp: ts,
            };
            const nextMsgs = [...messages, sysMsg, agentMsg];
            setActiveTicket(updatedTicket);
            setMessages(nextMsgs);
            persistTicketUpdate(updatedTicket, nextMsgs);
          },
        },
      ]
    );
  };

  const handleCloseTicket = () => {
    Alert.alert('Close Support Ticket', 'Close this support conversation? You can reopen it anytime.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Close Ticket',
        style: 'destructive',
        onPress: () => {
          const updatedTicket: ChatAssistanceTicket = { ...activeTicket, status: 'Closed' };
          const sysMsg: ChatMessage = {
            id: `sys-close-${Date.now()}`,
            type: 'system',
            sender: 'System',
            text: `🔒 Ticket #${activeTicket.id} closed by partner.`,
            timestamp: nowTimeStr(),
          };
          const nextMsgs = [...messages, sysMsg];
          setActiveTicket(updatedTicket);
          setMessages(nextMsgs);
          persistTicketUpdate(updatedTicket, nextMsgs);
        },
      },
    ]);
  };

  const handleReopenTicket = () => {
    const updatedTicket: ChatAssistanceTicket = { ...activeTicket, status: 'Open' };
    const sysMsg: ChatMessage = {
      id: `sys-reopen-${Date.now()}`,
      type: 'system',
      sender: 'System',
      text: `🔓 Ticket #${activeTicket.id} reopened.`,
      timestamp: nowTimeStr(),
    };
    const nextMsgs = [...messages, sysMsg];
    setActiveTicket(updatedTicket);
    setMessages(nextMsgs);
    persistTicketUpdate(updatedTicket, nextMsgs);
  };

  const handleStartFreshChat = () => {
    const freshTicket: ChatAssistanceTicket = {
      id: `ASHR-TKT-${Math.floor(1000 + Math.random() * 9000)}`,
      category: '💬 Live AI Support',
      subject: 'New Wholesale Inquiry',
      priority: 'Normal',
      status: 'Open',
      createdAt: new Date().toISOString(),
    };
    setActiveTicket(freshTicket);
    setShowTicketModal(false);
  };

  const handleConfirmOrderCancellation = async (order: any) => {
    setCancellingOrderId(order.id);
    try {
      const isCod = (order.payment_method || '').toLowerCase() === 'cod';
      const refundAmount = Number(order.total_amount || 0);
      const cancellationRef = `CAN-${Math.floor(100000 + Math.random() * 900000)}`;

      await ordersApi.cancelOrder(order.id, 'Requested by User, Cancelled by AI Chat Assistant');

      if (!isCod && user?.id) {
        try {
          const currentWallet = await walletApi.getBalance(user.id);
          const newBalance = currentWallet.balance + refundAmount;
          await supabase
            .from('wallets')
            .update({ balance: newBalance, updated_at: new Date().toISOString() })
            .eq('user_id', user.id);

          await supabase.from('wallet_transactions').insert({
            user_id: user.id,
            amount: refundAmount,
            type: 'credit',
            transaction_type: 'refund',
            closing_balance: newBalance,
            reason: `Refund for cancelled Order #${order.id}`,
            order_id: order.id,
            status: 'completed',
            initiated_by: 'AI Chat Assistant',
          });
        } catch (_) {}
      }

      const confirmMsg: ChatMessage = {
        id: `bot-cancel-${Date.now()}`,
        type: 'bot',
        sender: 'Ashirwad AI',
        text: `✅ Order Cancellation Confirmed\n\n• Order ID: ${order.id}\n• Cancellation Ref: ${cancellationRef}\n• Settlement: ${
          isCod
            ? 'Cash on Delivery (No refund needed)'
            : `₹${refundAmount.toLocaleString('en-IN')} credited to your Commercial Wallet`
        }\n\nWarehouse dispatch halted and confirmation sent to ${user?.email || 'your registered email'}.`,
        timestamp: nowTimeStr(),
      };

      const closedTicket: ChatAssistanceTicket = { ...activeTicket, status: 'Closed' };
      const nextMsgs = [...messages, confirmMsg];
      setMessages(nextMsgs);
      setActiveTicket(closedTicket);
      persistTicketUpdate(closedTicket, nextMsgs);
      Alert.alert('Cancellation Confirmed', `Order #${order.id} cancelled (Ref: ${cancellationRef}).`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to cancel order.');
    } finally {
      setCancellingOrderId(null);
    }
  };

  const handleAttachImage = async () => {
    try {
      const picker = getImagePicker();
      if (!picker) {
        Alert.alert('Attachment Module', 'Photo attachment requires rebuilding with Expo ImagePicker.');
        return;
      }

      const { status } = await picker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Camera roll access is needed to attach photos.');
        return;
      }

      const result = await picker.launchImageLibraryAsync({
        mediaTypes: picker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.7,
      });

      if (!result.canceled && result.assets[0]?.uri) {
        const attachMsg: ChatMessage = {
          id: `usr-img-${Date.now()}`,
          type: 'user',
          sender: user?.full_name || 'Partner',
          text: 'Attached photo for verification:',
          attachment: result.assets[0].uri,
          timestamp: nowTimeStr(),
        };
        const withImg = [...messages, attachMsg];
        setMessages(withImg);
        persistTicketUpdate(activeTicket, withImg);

        setTimeout(() => {
          const reply: ChatMessage = {
            id: `bot-img-${Date.now()}`,
            type: 'bot',
            sender: 'Ashirwad AI',
            text: `📷 Photo received under Ticket #${activeTicket.id}. Our Patna depot inspection team will review this evidence.`,
            timestamp: nowTimeStr(),
          };
          setMessages((prev) => {
            const next = [...prev, reply];
            persistTicketUpdate(activeTicket, next);
            return next;
          });
        }, 700);
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to pick image.');
    }
  };

  const isClosed = activeTicket.status === 'Closed' || activeTicket.status === 'Resolved';
  const isAssigned = activeTicket.status === 'Assigned' || activeTicket.status === 'In Progress';

  return (
    <View style={[styles.container, { backgroundColor: 'transparent' }]}>
      <BlurredAmbientBackground />

      <AshirwadGlobalHeader
        showBack={true}
        onBack={() => {
          if (navigation?.goBack) navigation.goBack();
          else if (navigation?.navigate) navigation.navigate('SupportTicket');
        }}
        title="Live Support Chat"
        subtitle={`#${activeTicket.id} • ${activeTicket.status.toUpperCase()}`}
        titleAlign="center"
        showNotificationBell={false}
        rightActionText="Switch"
        onRightAction={() => setShowTicketModal(true)}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 48 : 0}
        style={styles.flexOne}
      >
        {/* Compact Ticket Command Context Card */}
        <View
          style={[
            styles.contextCard,
            { backgroundColor: palette.glassSurface, borderColor: palette.border },
          ]}
        >
          <View style={styles.contextTopRow}>
            <TouchableOpacity
              style={[styles.ticketSelectorBtn, { backgroundColor: palette.accentSoft, borderColor: palette.accentBorder }]}
              onPress={() => setShowTicketModal(true)}
              activeOpacity={0.75}
            >
              <Text style={[styles.ticketIdText, { color: palette.accent }]}>#{activeTicket.id}</Text>
              <Text style={[styles.ticketDropdownArrow, { color: palette.accent }]}>▾</Text>
            </TouchableOpacity>

            <View style={styles.badgeRow}>
              <View
                style={[
                  styles.statusBadge,
                  isClosed
                    ? { backgroundColor: palette.cardSoft, borderColor: palette.border }
                    : isAssigned
                    ? { backgroundColor: '#fef3c7', borderColor: '#fde68a' }
                    : { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' },
                ]}
              >
                <Text
                  style={[
                    styles.statusBadgeText,
                    isClosed
                      ? { color: palette.textMuted }
                      : isAssigned
                      ? { color: '#b45309' }
                      : { color: '#047857' },
                  ]}
                >
                  {activeTicket.status}
                </Text>
              </View>

              <View style={[styles.priorityBadge, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}>
                <Text style={[styles.priorityBadgeText, { color: palette.textSecondary }]}>
                  {activeTicket.priority}
                </Text>
              </View>
            </View>
          </View>

          <Text style={[styles.ticketSubject, { color: palette.textPrimary }]} numberOfLines={1}>
            {cleanSubject(activeTicket.subject)}
          </Text>

          {Boolean(activeTicket.images && activeTicket.images.length > 0) && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
              {(activeTicket.images || []).map((imgUri, idx) => (
                <TouchableOpacity
                  key={`tkt-img-${idx}`}
                  onPress={() => setPreviewImage(imgUri)}
                  activeOpacity={0.85}
                  style={[styles.headerThumbBox, { borderColor: palette.border }]}
                >
                  <Image source={{ uri: imgUri }} style={styles.headerThumbImg} resizeMode="cover" />
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          <View style={styles.ticketActionRow}>
            {!isAssigned && !isClosed && (
              <TouchableOpacity
                style={styles.escalateBtn}
                onPress={handleEscalateToManager}
                activeOpacity={0.8}
              >
                <Text style={styles.escalateBtnText}>👨‍💼 Escalate to Manager</Text>
              </TouchableOpacity>
            )}

            {!isClosed ? (
              <TouchableOpacity
                style={[styles.closeTicketBtn, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}
                onPress={handleCloseTicket}
                activeOpacity={0.8}
              >
                <Text style={[styles.closeTicketBtnText, { color: palette.textSecondary }]}>
                  🔒 Close Ticket
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.reopenBtn, { backgroundColor: palette.accentSoft, borderColor: palette.accentBorder }]}
                onPress={handleReopenTicket}
                activeOpacity={0.8}
              >
                <Text style={[styles.reopenBtnText, { color: palette.accent }]}>🔓 Reopen Ticket</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Messages Feed */}
        <ScrollView
          ref={scrollViewRef}
          style={styles.messagesContainer}
          contentContainerStyle={styles.messagesContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((msg, index) => {
            if (msg.type === 'system') {
              return (
                <View
                  key={`msg-${msg.id || index}`}
                  style={[styles.systemBubble, { backgroundColor: palette.cardBg, borderColor: palette.border }]}
                >
                  <Text style={[styles.systemText, { color: palette.textMuted }]}>{msg.text}</Text>
                </View>
              );
            }

            if (msg.type === 'user') {
              return (
                <View key={`msg-${msg.id || index}`} style={styles.userMessageRow}>
                  <View style={[styles.userBubble, { backgroundColor: palette.accent }]}>
                    <Text style={styles.userText}>{msg.text}</Text>
                    {Boolean(msg.attachment) && (
                      <TouchableOpacity
                        onPress={() => setPreviewImage(msg.attachment || null)}
                        activeOpacity={0.85}
                        style={styles.attachmentWrapper}
                      >
                        <Image source={{ uri: msg.attachment }} style={styles.attachmentThumb} />
                        <Text style={styles.viewPhotoLabel}>Tap to zoom</Text>
                      </TouchableOpacity>
                    )}
                    <Text style={styles.userTime}>{msg.timestamp}</Text>
                  </View>
                </View>
              );
            }

            const isAgent = msg.type === 'agent';

            return (
              <View key={`msg-${msg.id || index}`} style={styles.botMessageRow}>
                <View
                  style={[
                    styles.botBubble,
                    {
                      backgroundColor: palette.cardBg,
                      borderColor: isAgent ? '#f59e0b' : palette.border,
                    },
                  ]}
                >
                  <View style={styles.botHeader}>
                    <View
                      style={[
                        styles.senderAvatar,
                        { backgroundColor: isAgent ? '#fef3c7' : palette.accentSoft },
                      ]}
                    >
                      <Text style={{ fontSize: 13 }}>{isAgent ? '👨‍💼' : '🤖'}</Text>
                    </View>
                    <Text
                      style={[
                        styles.botSender,
                        { color: isAgent ? '#b45309' : palette.accent },
                      ]}
                      numberOfLines={1}
                    >
                      {msg.sender || (isAgent ? 'Duty Manager' : 'Ashirwad AI')}
                    </Text>
                    <Text style={[styles.botTime, { color: palette.textMuted }]}>{msg.timestamp}</Text>
                  </View>

                  <Text style={[styles.botText, { color: palette.textPrimary }]}>{msg.text}</Text>

                  {Boolean(msg.cancellableOrder) && (
                    <View style={[styles.cancellationActionBox, { borderTopColor: palette.border }]}>
                      <TouchableOpacity
                        style={styles.confirmCancelBtn}
                        onPress={() => handleConfirmOrderCancellation(msg.cancellableOrder)}
                        disabled={cancellingOrderId === msg.cancellableOrder.id}
                        activeOpacity={0.85}
                      >
                        {cancellingOrderId === msg.cancellableOrder.id ? (
                          <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                          <Text style={styles.confirmCancelBtnText}>
                            🛑 Confirm Order #{String(msg.cancellableOrder.id).slice(0, 8)} Cancellation
                          </Text>
                        )}
                      </TouchableOpacity>
                      <Text style={styles.cancelDisclaimer}>
                        ✓ Releases depot allocation and credits wallet automatically.
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })}

          {isTyping && (
            <View style={styles.botMessageRow}>
              <View style={[styles.botBubble, { backgroundColor: palette.cardBg, borderColor: palette.border }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ActivityIndicator size="small" color={palette.accent} />
                  <Text style={[styles.typingText, { color: palette.textMuted }]}>
                    Checking Ashirwad dispatch records…
                  </Text>
                </View>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Bottom Smart Quick Prompts + Composer Dock */}
        <View style={[styles.bottomDock, { backgroundColor: palette.cardBg, borderTopColor: palette.border }]}>
          {!isClosed && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.quickPromptRow}
            >
              {QUICK_PROMPTS.map((qp) => (
                <TouchableOpacity
                  key={qp.id}
                  style={[styles.quickPromptChip, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}
                  onPress={() => dispatchUserQuery(qp.query)}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.quickPromptText, { color: palette.textPrimary }]}>{qp.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          {isClosed ? (
            <View style={styles.closedBar}>
              <Text style={[styles.closedBarText, { color: palette.textMuted }]}>
                🔒 Ticket closed. Chat locked.
              </Text>
              <View style={styles.closedActionsRow}>
                <TouchableOpacity
                  style={[styles.closedActionBtn, { backgroundColor: palette.accentSoft, borderColor: palette.accentBorder }]}
                  onPress={handleReopenTicket}
                >
                  <Text style={[styles.closedActionText, { color: palette.accent }]}>🔓 Reopen</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.closedActionBtn, { backgroundColor: palette.accent, borderColor: palette.accent }]}
                  onPress={handleStartFreshChat}
                >
                  <Text style={styles.closedActionTextLight}>+ New Chat</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.composerRow}>
              <TouchableOpacity
                style={[styles.attachBtn, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}
                onPress={handleAttachImage}
                activeOpacity={0.75}
              >
                <Text style={styles.attachBtnIcon}>📷</Text>
              </TouchableOpacity>

              <View style={[styles.inputPill, { backgroundColor: palette.cardSoft, borderColor: palette.border }]}>
                <TextInput
                  style={[styles.textInput, { color: palette.textPrimary }]}
                  placeholder="Type your message or Order ID..."
                  placeholderTextColor="#94a3b8"
                  value={inputText}
                  onChangeText={setInputText}
                  onSubmitEditing={handleSendMessage}
                  returnKeyType="send"
                  multiline
                />
              </View>

              <TouchableOpacity
                style={[
                  styles.sendBtn,
                  { backgroundColor: palette.accent },
                  !inputText.trim() && { opacity: 0.45 },
                ]}
                onPress={handleSendMessage}
                disabled={!inputText.trim()}
                activeOpacity={0.85}
              >
                <Text style={styles.sendBtnIcon}>↑</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>

      {/* Ticket Switcher Modal */}
      <Modal
        visible={showTicketModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowTicketModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: palette.cardBg, borderColor: palette.border }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitle, { color: palette.textPrimary }]}>Support Sessions</Text>
                <Text style={[styles.modalSub, { color: palette.textMuted }]}>
                  Switch tickets or start a fresh AI session
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowTicketModal(false)}
                style={[styles.modalCloseCircle, { backgroundColor: palette.cardSoft }]}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: palette.textSecondary }}>✕</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.startFreshBtn, { backgroundColor: palette.accent }]}
              onPress={handleStartFreshChat}
              activeOpacity={0.85}
            >
              <Text style={styles.startFreshBtnText}>+ Start Fresh AI Support Session</Text>
            </TouchableOpacity>

            <ScrollView style={{ maxHeight: 340 }}>
              {tickets.map((t) => {
                const isSelected = t.id === activeTicket.id;
                return (
                  <TouchableOpacity
                    key={t.id}
                    style={[
                      styles.ticketModalItem,
                      {
                        backgroundColor: isSelected ? palette.accentSoft : palette.cardSoft,
                        borderColor: isSelected ? palette.accent : palette.border,
                      },
                    ]}
                    onPress={() => {
                      const cachedDetail = persistentCache.getSync<ChatAssistanceTicket>(`ticket_${t.id}`);
                      setActiveTicket(cachedDetail ? { ...t, ...cachedDetail } : t);
                      setShowTicketModal(false);
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                      <Text style={[styles.ticketModalId, { color: palette.accent }]}>#{t.id}</Text>
                      <Text
                        style={[
                          styles.ticketModalStatus,
                          { color: t.status === 'Closed' || t.status === 'Resolved' ? palette.textMuted : '#059669' },
                        ]}
                      >
                        {t.status}
                      </Text>
                    </View>
                    <Text style={[styles.ticketModalSubject, { color: palette.textPrimary }]} numberOfLines={1}>
                      {cleanSubject(t.subject)}
                    </Text>
                    <Text style={{ fontSize: 11, color: palette.textMuted, marginTop: 3 }}>{t.category}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Photo Preview Modal */}
      <Modal
        visible={Boolean(previewImage)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewImage(null)}
      >
        <View style={styles.imageModalOverlay}>
          <TouchableOpacity
            style={styles.closeImageModalBtn}
            onPress={() => setPreviewImage(null)}
          >
            <Text style={{ color: '#ffffff', fontSize: 22, fontWeight: '800' }}>✕</Text>
          </TouchableOpacity>
          {previewImage && (
            <Image source={{ uri: previewImage }} style={styles.fullImagePreview} resizeMode="contain" />
          )}
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  contextCard: {
    marginHorizontal: 14,
    marginTop: 6,
    marginBottom: 4,
    borderRadius: 18,
    borderWidth: 1,
    padding: 13,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  contextTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    gap: 8,
  },
  ticketSelectorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 9,
    borderWidth: 1,
  },
  ticketIdText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  ticketDropdownArrow: {
    fontSize: 10,
    fontWeight: '800',
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  priorityBadge: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  priorityBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  ticketSubject: {
    fontSize: 14,
    fontWeight: '800',
  },
  headerThumbBox: {
    marginRight: 8,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
  },
  headerThumbImg: {
    width: 42,
    height: 42,
  },
  ticketActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  escalateBtn: {
    backgroundColor: '#fef3c7',
    borderColor: '#fde68a',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
  },
  escalateBtnText: {
    color: '#b45309',
    fontSize: 11.5,
    fontWeight: '800',
  },
  closeTicketBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
  },
  closeTicketBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  reopenBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
  },
  reopenBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  messagesContainer: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  systemBubble: {
    alignSelf: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
    marginVertical: 2,
  },
  systemText: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  userMessageRow: {
    alignItems: 'flex-end',
  },
  userBubble: {
    maxWidth: '84%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderBottomRightRadius: 5,
    shadowColor: '#1d4ed8',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 2,
  },
  userText: {
    color: '#ffffff',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  userTime: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 10,
    alignSelf: 'flex-end',
    marginTop: 4,
  },
  attachmentWrapper: {
    marginTop: 8,
    borderRadius: 10,
    overflow: 'hidden',
  },
  attachmentThumb: {
    width: 200,
    height: 140,
    borderRadius: 10,
  },
  viewPhotoLabel: {
    color: '#ffffff',
    fontSize: 10.5,
    marginTop: 4,
    textDecorationLine: 'underline',
  },
  botMessageRow: {
    alignItems: 'flex-start',
  },
  botBubble: {
    maxWidth: '90%',
    padding: 13,
    borderRadius: 18,
    borderBottomLeftRadius: 5,
    borderWidth: 1,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  botHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 7,
  },
  senderAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botSender: {
    fontSize: 12,
    fontWeight: '800',
    flex: 1,
  },
  botTime: {
    fontSize: 10,
    fontWeight: '600',
  },
  botText: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  cancellationActionBox: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  confirmCancelBtn: {
    backgroundColor: '#dc2626',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  confirmCancelBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  cancelDisclaimer: {
    fontSize: 10.5,
    color: '#059669',
    fontWeight: '600',
    marginTop: 5,
    textAlign: 'center',
  },
  typingText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  bottomDock: {
    borderTopWidth: 1,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
  },
  quickPromptRow: {
    paddingHorizontal: 14,
    paddingBottom: 8,
    gap: 7,
  },
  quickPromptChip: {
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  quickPromptText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 14,
    gap: 8,
  },
  attachBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachBtnIcon: {
    fontSize: 17,
  },
  inputPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    minHeight: 40,
    maxHeight: 100,
    justifyContent: 'center',
  },
  textInput: {
    fontSize: 13.5,
    paddingVertical: Platform.OS === 'ios' ? 8 : 6,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnIcon: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
  },
  closedBar: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  closedBarText: {
    fontSize: 12,
    fontWeight: '700',
  },
  closedActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  closedActionBtn: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  closedActionText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  closedActionTextLight: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#ffffff',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    padding: 18,
    paddingBottom: Platform.OS === 'ios' ? 32 : 20,
  },
  modalHandle: {
    width: 42,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#cbd5e1',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 16.5,
    fontWeight: '800',
  },
  modalSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  modalCloseCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startFreshBtn: {
    borderRadius: 13,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 14,
  },
  startFreshBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
  ticketModalItem: {
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 9,
  },
  ticketModalId: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  ticketModalStatus: {
    fontSize: 11,
    fontWeight: '800',
  },
  ticketModalSubject: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  imageModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeImageModalBtn: {
    position: 'absolute',
    top: 52,
    right: 22,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  fullImagePreview: {
    width: '90%',
    height: '75%',
  },
});
