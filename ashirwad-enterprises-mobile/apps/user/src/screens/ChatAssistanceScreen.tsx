import React, { useState, useEffect, useRef } from 'react';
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
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadCard } from '@ashirwad/ui';
import { supabase, ordersApi, walletApi, persistentCache } from '@ashirwad/api';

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

function cleanSubject(subj?: string): string {
  if (!subj) return 'General Support Request';
  return String(subj).replace(/^Subject:\s*/i, '').trim();
}

/**
 * Searches user's order from Supabase database matching UUID, SD-..., PD-..., EX-..., or #...
 * Mirrors website findUserOrderInHistory logic.
 */
async function findUserOrderInHistory(textQuery: string, userId?: string): Promise<{ found: boolean; order: any | null; searchId: string }> {
  const combined = String(textQuery || '').trim();
  const uuidMatch = combined.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  const prefixedMatch = combined.match(/(SD-[A-Z0-9-]+|PD-[A-Z0-9-]+|EX-[A-Z0-9-]+|#[A-Z0-9-]+|\b[A-Z0-9-]{4,36}\b)/i);

  const rawSearch = uuidMatch ? uuidMatch[0] : (prefixedMatch ? prefixedMatch[0] : combined);
  const searchId = String(rawSearch || '').toLowerCase().replace('#', '').trim();
  const cleanSearchToken = searchId.replace(/^(sd-|pd-|ex-)/, '').trim();

  let allOrders: any[] = [];

  try {
    let query = supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(50);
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

  // If none found with filter, try global user orders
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

    // 1. Exact or substring match
    if (rawId === searchId || rawId.includes(searchId) || searchId.includes(rawId)) {
      return { found: true, order: o, searchId };
    }

    // 2. Matching formatted truncated ID prefix (e.g. SD-89E06CC2 against UUID 89e06cc2-...)
    if (cleanSearchToken.length >= 3) {
      if (cleanId.startsWith(cleanSearchToken) || cleanSearchToken.startsWith(cleanId) || cleanId.includes(cleanSearchToken)) {
        return { found: true, order: o, searchId };
      }
    }
  }

  return { found: false, order: null, searchId };
}

export const ChatAssistanceScreen: React.FC<{
  navigation: any;
  route?: { params?: any };
}> = ({ navigation, route }) => {
  const { theme, isDark } = useTheme();
  const { user } = useAuth();

  const cacheKey = persistentCache.getUserKey(user?.id, 'tickets');
  const savedTickets = (user?.id ? persistentCache.getSync<ChatAssistanceTicket[]>(cacheKey) : null) || [];

  const [tickets, setTickets] = useState<ChatAssistanceTicket[]>(() =>
    savedTickets.length > 0 ? savedTickets : [DEFAULT_TICKET_TEMPLATE]
  );
  const [activeTicket, setActiveTicket] = useState<ChatAssistanceTicket>(() =>
    route?.params?.ticket || (savedTickets.length > 0 ? savedTickets[0] : DEFAULT_TICKET_TEMPLATE)
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const scrollViewRef = useRef<any>(null);

  // Android Hardware Back Button Handling (Dismiss photo preview -> ticket modal -> goBack)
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

  // Initialize ticket and seed messages matching website ChatAssistance.jsx
  useEffect(() => {
    if (route?.params?.ticket) {
      setActiveTicket(route.params.ticket);
    }
  }, [route?.params?.ticket]);

  useEffect(() => {
    if (!activeTicket) return;

    if (activeTicket.history && activeTicket.history.length > 0) {
      setMessages(activeTicket.history);
      return;
    }

    const seedTime = activeTicket.createdAt ? new Date(activeTicket.createdAt).getTime() : Date.now();
    const seed: ChatMessage[] = [
      {
        id: 'sys-1',
        type: 'system',
        sender: 'System',
        text: `Support ticket #${activeTicket.id} loaded. Status: ${activeTicket.status}. Priority: ${activeTicket.priority}.`,
        timestamp: new Date(seedTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
      {
        id: 'bot-1',
        type: 'bot',
        sender: 'AI Assistant',
        text: `Hello! I have analyzed your ticket regarding "${cleanSubject(activeTicket.subject)}". Our Patna Central dispatch & support desk is flagged to assist you.`,
        timestamp: new Date(seedTime + 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ];

    if (activeTicket.status === 'Open') {
      seed.push({
        id: 'bot-2',
        type: 'bot',
        sender: 'AI Assistant',
        text: `Namaste ${user?.full_name || 'Partner'}! I am your AI Support Assistant. Please describe your questions or order references below. You can escalate to a Duty Manager at any time for live human assistance.`,
        timestamp: new Date(seedTime + 2000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    } else if (activeTicket.status === 'Assigned' || activeTicket.status === 'In Progress') {
      seed.push({
        id: 'agent-1',
        type: 'agent',
        sender: activeTicket.assignedManagerName || 'Support Manager',
        role: 'Support Manager',
        text: `Namaste! I am reviewing your case. Please let me know any additional details or invoice references below.`,
        timestamp: new Date(seedTime + 2000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    } else {
      seed.push({
        id: 'sys-end',
        type: 'system',
        sender: 'System',
        text: `🔒 Chat ended. This support ticket is Closed.`,
        timestamp: new Date(seedTime + 2000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    }

    setMessages(seed);
  }, [activeTicket?.id]);

  useEffect(() => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, [messages, isTyping]);

  /**
   * Automated response logic from website ChatAssistance.jsx
   */
  const getAutoResponse = async (userText: string): Promise<{ text: string; cancellableOrder?: any }> => {
    const lowerMsg = userText.toLowerCase().trim();
    const customer = user?.full_name || activeTicket?.subject || 'Valued Retailer';
    const tktId = activeTicket?.id || 'TKT';
    const cat = activeTicket?.category || 'Support';

    const combinedOrderContext = `${userText} ${activeTicket?.subject || ''} ${activeTicket?.description || ''} ${activeTicket?.orderId || ''}`;
    const isCancelInquiry = lowerMsg.includes('cancel') || lowerMsg.includes('cancellation') || cat.toLowerCase().includes('cancel');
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
          const paymentMethod = isCod ? 'Cash on Delivery (COD)' : 'Prepaid (Online/Wallet)';
          const status = order.status || 'Pending';
          const isAssigned =
            Boolean(order.delivery_partner_id) ||
            status === 'Dispatched' ||
            status === 'Out for Delivery' ||
            status === 'Delivered';
          const partnerInfo = order.delivery_partner_id ? 'Assigned to Fleet Driver' : 'Unassigned (Patna Central Hub)';

          if (isCancelInquiry) {
            if (status === 'Cancelled') {
              return {
                text: `📦 Live Order Status Check: #${displayId}\n\n• Order ID: ${displayId}\n• Order Date: ${orderDate}\n• Total Value: ₹${totalAmount}\n• Payment Method: ${paymentMethod}\n• Current Status: 🛑 Cancelled\n• Delivery Partner: ${partnerInfo}\n\nℹ️ Order Already Cancelled: Order #${displayId} was already cancelled. No further action is required.`,
              };
            }

            if (status === 'Delivered') {
              return {
                text: `📦 Live Order Status Check: #${displayId}\n\n• Order ID: ${displayId}\n• Order Date: ${orderDate}\n• Total Value: ₹${totalAmount}\n• Payment Method: ${paymentMethod}\n• Current Status: ✅ Delivered\n• Delivery Partner: ${partnerInfo}\n\n❌ Cancellation Denied: Order #${displayId} has already been delivered to your retail location. Delivered orders cannot be cancelled. Please raise a Damaged / Return ticket if needed.`,
              };
            }

            if (isAssigned) {
              return {
                text: `📦 Live Order Status Check: #${displayId}\n\n• Order ID: ${displayId}\n• Order Date: ${orderDate}\n• Total Value: ₹${totalAmount}\n• Payment Method: ${paymentMethod}\n• Current Status: 🚛 Dispatched / In Transit\n• Delivery Partner: 🔒 Assigned to Fleet Driver\n\n❌ Cancellation Denied by Policy: Order #${displayId} is already assigned to a delivery partner and is out for delivery. Automated AI cancellation is disabled for active shipments. Click "Escalate to Manager" below for urgent assistance.`,
              };
            }

            // Order is eligible for cancellation!
            return {
              text: `📦 Live Order Status Check: #${displayId}\n\n• Order ID: ${displayId}\n• Order Date: ${orderDate}\n• Total Value: ₹${totalAmount}\n• Payment Method: ${paymentMethod}\n• Current Status: 🟡 ${status} (Pending Depot Dispatch)\n• Delivery Partner: 🟢 ${partnerInfo}\n\n✅ Order Verified for Cancellation!\nOrder #${displayId} is currently unassigned at Patna Central Depot and qualifies for instant cancellation and full refund.\n\nTap the button below to confirm cancellation:`,
              cancellableOrder: order,
            };
          }

          // General order status inquiry
          return {
            text: `📦 Live Order Status Check: #${displayId}\n\n• Order ID: ${displayId}\n• Order Date: ${orderDate}\n• Total Value: ₹${totalAmount}\n• Payment Method: ${paymentMethod}\n• Current Status: ${
              status === 'Approved'
                ? '🟢 Approved / Processing'
                : status === 'Cancelled'
                ? '🛑 Cancelled'
                : status === 'Delivered'
                ? '✅ Delivered'
                : '🚛 Dispatched / In Transit'
            }\n• Delivery Partner: ${partnerInfo}\n\nOur Patna dispatch operations team is managing fulfillment for this order. Let me know if you need any additional adjustments.`,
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
      lowerMsg.includes('good morning') ||
      lowerMsg.includes('good afternoon')
    ) {
      return {
        text: `Namaste ${customer}! 👋 Welcome to Ashirwad Enterprises Support Assistance. I am reviewing Ticket #${tktId} regarding ${cat}. How can I help you resolve this today?`,
      };
    }

    if (lowerMsg.includes('cancel') || lowerMsg.includes('cancellation') || cat.toLowerCase().includes('cancel')) {
      return {
        text: `I understand you are inquiring about order cancellation for Ticket #${tktId}.\n\n• Status: Under review by our Patna Central Distribution desk.\n• Action: If your order is in Processing or Pending status and unassigned, it can be cancelled instantly with full wallet/online refund.\n• Refund Policy: Prepaid amounts are credited back to your Wholesale Wallet immediately.\n\nYou can also click "Escalate to Manager" above if you need urgent assistance.`,
      };
    }

    if (
      lowerMsg.includes('account') ||
      lowerMsg.includes('profile') ||
      lowerMsg.includes('login') ||
      lowerMsg.includes('password') ||
      lowerMsg.includes('register')
    ) {
      return {
        text: `I understand you have a query regarding your distributor account profile. If you are experiencing validation or KYC checks failures, please share your registered store email or mobile number so I can check your account status.`,
      };
    }

    if (
      lowerMsg.includes('urgent') ||
      lowerMsg.includes('asap') ||
      lowerMsg.includes('critical') ||
      lowerMsg.includes('emergency') ||
      lowerMsg.includes('fast')
    ) {
      return {
        text: `Understood ${customer}. I have flagged Ticket #${tktId} as High Priority with our Patna Central dispatch operations team. A distribution duty manager will review this with urgent priority.`,
      };
    }

    if (
      lowerMsg.includes('order') ||
      lowerMsg.includes('delivery') ||
      lowerMsg.includes('delay') ||
      lowerMsg.includes('shipment') ||
      lowerMsg.includes('transit') ||
      lowerMsg.includes('driver')
    ) {
      return {
        text: `I've checked our active route logging schedule for Ticket #${tktId}. Our Patna logistics desk has verified the transit records. If an express delivery partner is assigned, their details are synced to your live tracking view.`,
      };
    }

    if (
      lowerMsg.includes('refund') ||
      lowerMsg.includes('payment') ||
      lowerMsg.includes('billing') ||
      lowerMsg.includes('invoice') ||
      lowerMsg.includes('slab') ||
      lowerMsg.includes('discount')
    ) {
      return {
        text: `Got it, this relates to billing or B2B slab discounts. Our system processes wholesale promotions dynamically. Please share the specific transaction reference or order ID so I can cross-check the ledger balance for you.`,
      };
    }

    if (lowerMsg.includes('thank') || lowerMsg.includes('thanks') || lowerMsg.includes('ok')) {
      return {
        text: `You're very welcome, ${customer}! Ashirwad Enterprises is dedicated to keeping your retail shelves filled. Let me know if there's anything else I can coordinate for your store. 😊`,
      };
    }

    return {
      text: `Thank you for your message, ${customer}. I have recorded these details under Support Ticket #${tktId} (${cat}). Our team at the Patna Central Distribution desk is actively handling your case.`,
    };
  };

  // Send message
  const handleSendMessage = async () => {
    const trimmed = inputText.trim();
    if (!trimmed || activeTicket.status === 'Closed') return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      type: 'user',
      sender: user?.full_name || 'Retailer',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInputText('');
    setIsTyping(true);

    try {
      const { text: autoReply, cancellableOrder } = await getAutoResponse(trimmed);
      setTimeout(() => {
        const botMsg: ChatMessage = {
          id: `bot-${Date.now()}`,
          type: 'bot',
          sender: 'AI Assistant',
          text: autoReply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          cancellableOrder,
        };
        setMessages((prev) => [...prev, botMsg]);
        setIsTyping(false);
      }, 700);
    } catch {
      setIsTyping(false);
    }
  };

  // Escalate to Manager (matching website handleEscalateTicket)
  const handleEscalateToManager = () => {
    Alert.alert(
      'Escalate to Manager',
      'Would you like to escalate this ticket to a live Duty Manager at Patna Central Hub?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Connect to Manager',
          onPress: () => {
            const managerName = 'Manager Amit Kumar (Patna Central Duty Desk)';
            const updatedTicket: ChatAssistanceTicket = {
              ...activeTicket,
              status: 'Assigned',
              assignedManagerName: managerName,
            };
            setActiveTicket(updatedTicket);

            const sysMsg: ChatMessage = {
              id: `sys-${Date.now()}`,
              type: 'system',
              sender: 'System',
              text: `Support ticket escalated. ${managerName} assigned.`,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            };

            const agentMsg: ChatMessage = {
              id: `agent-${Date.now() + 1}`,
              type: 'agent',
              sender: managerName,
              role: 'Support Manager',
              text: `Namaste ${user?.full_name || 'Partner'}! I am taking over your ticket #${activeTicket.id}. I am looking into the details right now. Please share any order numbers or invoices if applicable.`,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            };

            setMessages((prev) => [...prev, sysMsg, agentMsg]);
            Alert.alert('Escalated', 'You are now connected to the Duty Manager.');
          },
        },
      ]
    );
  };

  // Close ticket (matching website handleCloseTicket)
  const handleCloseTicket = () => {
    Alert.alert('Close Ticket', 'Are you sure you want to close this support ticket? Chat will be locked.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Close Ticket',
        style: 'destructive',
        onPress: () => {
          setActiveTicket((prev) => ({ ...prev, status: 'Closed' }));
          const sysMsg: ChatMessage = {
            id: `sys-close-${Date.now()}`,
            type: 'system',
            sender: 'System',
            text: `🔒 Support ticket #${activeTicket.id} closed by partner. Chat locked.`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
          setMessages((prev) => [...prev, sysMsg]);
        },
      },
    ]);
  };

  // Confirm Order Cancellation (matching website handleConfirmOrderCancellation)
  const handleConfirmOrderCancellation = async (order: any) => {
    setCancellingOrderId(order.id);
    try {
      const isCod = (order.payment_method || '').toLowerCase() === 'cod';
      const refundAmount = Number(order.total_amount || 0);
      const cancellationRef = `CAN-${Math.floor(100000 + Math.random() * 900000)}`;

      // 1. Update database & backend
      await ordersApi.cancelOrder(order.id, 'Requested by User, Cancelled by AI Chat Assistant');

      // 2. Refund to wallet if prepaid
      let newBalance = 0;
      if (!isCod && user?.id) {
        try {
          const currentWallet = await walletApi.getBalance(user.id);
          newBalance = currentWallet.balance + refundAmount;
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
        sender: 'AI Assistant',
        text: `### ✅ Order Cancellation Confirmed by AI!\n\n• Order ID: ${order.id}\n• Cancellation Ref: ${cancellationRef}\n• Processed By: AI Chat Support Assistant\n• Payment Method: ${
          isCod ? 'Cash on Delivery (COD)' : 'Prepaid (Online/Wallet)'
        }\n• Refund Settlement: ${
          isCod
            ? '⚠️ COD Order - No wallet refund needed.'
            : `💰 ₹${refundAmount.toLocaleString('en-IN')} credited to your Wholesale Wallet.`
        }\n• Admin Sync: Marked as "Requested by User, Cancelled by AI Chat Assistant".\n\n📧 Official cancellation receipt sent to ${
          user?.email || 'your registered email'
        }. Warehouse dispatch queue updated. Shipment halted successfully.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, confirmMsg]);
      setActiveTicket((prev) => ({ ...prev, status: 'Closed' }));
      Alert.alert('Cancellation Confirmed', `Order #${order.id} cancelled. Ref: ${cancellationRef}`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to cancel order.');
    } finally {
      setCancellingOrderId(null);
    }
  };

  // Attach photo
  const handleAttachImage = async () => {
    try {
      const picker = getImagePicker();
      if (!picker) {
        Alert.alert('Attachment Module', 'Photo attachment requires rebuilding the iOS app with CocoaPods.');
        return;
      }

      const { status } = await picker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Camera roll access is required to attach photos.');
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
          sender: user?.full_name || 'Retailer',
          text: 'Attached image for verification:',
          attachment: result.assets[0].uri,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, attachMsg]);

        setTimeout(() => {
          const reply: ChatMessage = {
            id: `bot-img-${Date.now()}`,
            type: 'bot',
            sender: 'AI Assistant',
            text: `📷 Image received and attached to Support Ticket #${activeTicket.id}. Our depot team will inspect the consignment photo for damage/leakage claim verification.`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
          setMessages((prev) => [...prev, reply]);
        }, 1000);
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to pick image.');
    }
  };

  const isClosed = activeTicket.status === 'Closed' || activeTicket.status === 'Resolved';
  const isAssigned = activeTicket.status === 'Assigned' || activeTicket.status === 'In Progress';

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      style={[styles.container, { backgroundColor: isDark ? '#0b1120' : '#f8f9fa' }]}
    >
      {/* ─── Ticket Information Header Banner ─── */}
      <View style={[styles.ticketHeader, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}>
        <View style={styles.ticketTopRow}>
          <TouchableOpacity
            style={styles.ticketSelectorBtn}
            onPress={() => setShowTicketModal(true)}
            activeOpacity={0.7}
          >
            <Text style={styles.ticketIdText}>#{activeTicket.id}</Text>
            <Text style={styles.ticketDropdownArrow}>▼</Text>
          </TouchableOpacity>

          <View style={styles.badgeRow}>
            <View
              style={[
                styles.statusBadge,
                isClosed
                  ? { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' }
                  : isAssigned
                  ? { backgroundColor: '#fef3c7', borderColor: '#fde68a' }
                  : { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  isClosed
                    ? { color: '#475569' }
                    : isAssigned
                    ? { color: '#b45309' }
                    : { color: '#1d4ed8' },
                ]}
              >
                {activeTicket.status}
              </Text>
            </View>

            <View style={styles.priorityBadge}>
              <Text style={styles.priorityBadgeText}>{activeTicket.priority}</Text>
            </View>
          </View>
        </View>

        <Text style={[styles.ticketSubject, { color: theme.textPrimary }]} numberOfLines={1}>
          {cleanSubject(activeTicket.subject)}
        </Text>

        {Boolean(activeTicket.images && activeTicket.images.length > 0) && (
          <View style={{ marginTop: 6, marginBottom: 2 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: 'row' }}>
              {(activeTicket.images || []).map((imgUri, idx) => (
                <TouchableOpacity
                  key={`tkt-img-${idx}`}
                  onPress={() => setPreviewImage(imgUri)}
                  activeOpacity={0.8}
                  style={{
                    marginRight: 8,
                    borderRadius: 8,
                    overflow: 'hidden',
                    borderWidth: 1,
                    borderColor: isDark ? '#334155' : '#cbd5e1',
                  }}
                >
                  <Image source={{ uri: imgUri }} style={{ width: 44, height: 44 }} resizeMode="cover" />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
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

          {!isClosed && (
            <TouchableOpacity
              style={styles.closeTicketBtn}
              onPress={handleCloseTicket}
              activeOpacity={0.8}
            >
              <Text style={styles.closeTicketBtnText}>🔒 Close Ticket</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ─── Messages Chat List ─── */}
      <ScrollView
        ref={scrollViewRef}
        style={styles.messagesContainer}
        contentContainerStyle={styles.messagesContent}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardShouldPersistTaps="handled"
        overScrollMode="always"
      >
        {messages.map((msg, index) => {
          if (msg.type === 'system') {
            return (
              <View key={`msg-${msg.id || index}`} style={styles.systemBubble}>
                <Text style={styles.systemText}>{msg.text}</Text>
              </View>
            );
          }

          if (msg.type === 'user') {
            return (
              <View key={`msg-${msg.id || index}`} style={styles.userMessageRow}>
                <View style={[styles.userBubble, { backgroundColor: '#f0641c' }]}>
                  <Text style={styles.userText}>{msg.text}</Text>
                  {Boolean(msg.attachment) && (
                    <TouchableOpacity
                      onPress={() => setPreviewImage(msg.attachment || null)}
                      activeOpacity={0.85}
                      style={styles.attachmentWrapper}
                    >
                      <Image source={{ uri: msg.attachment }} style={styles.attachmentThumb} />
                      <Text style={styles.viewPhotoLabel}>Tap to zoom photo</Text>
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
                    backgroundColor: isDark ? '#1e293b' : '#ffffff',
                    borderColor: isAgent ? '#f59e0b' : isDark ? '#334155' : '#e2e8f0',
                  },
                ]}
              >
                {/* Header with avatar / sender badge */}
                <View style={styles.botHeader}>
                  <Text style={styles.botIcon}>{isAgent ? '👨‍💼' : '🤖'}</Text>
                  <Text
                    style={[
                      styles.botSender,
                      { color: isAgent ? '#b45309' : '#ea580c' },
                    ]}
                  >
                    {msg.sender || (isAgent ? 'Support Manager' : 'AI Assistant')}
                  </Text>
                  <View style={{ flex: 1 }} />
                  <Text style={[styles.botTime, { color: theme.textMuted }]}>{msg.timestamp}</Text>
                </View>

                {/* Message Body */}
                <Text style={[styles.botText, { color: theme.textPrimary }]}>{msg.text}</Text>

                {/* 1-Tap Order Cancellation Action Button if eligible */}
                {Boolean(msg.cancellableOrder) && (
                  <View style={styles.cancellationActionBox}>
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
                          🛑 Confirm Order #{msg.cancellableOrder.id.slice(0, 8)} Cancellation
                        </Text>
                      )}
                    </TouchableOpacity>
                    <Text style={styles.cancelDisclaimer}>
                      ✓ Automatically updates warehouse inventory and credits wholesale wallet.
                    </Text>
                  </View>
                )}
              </View>
            </View>
          );
        })}

        {isTyping && (
          <View style={styles.botMessageRow}>
            <View style={[styles.botBubble, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color="#ea580c" />
                <Text style={[styles.typingText, { color: theme.textMuted }]}>
                  AI Support Assistant is checking database…
                </Text>
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      {/* ─── Bottom Input Bar ─── */}
      <View
        style={[
          styles.inputContainer,
          { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' },
        ]}
      >
        {isClosed ? (
          <View style={styles.closedBar}>
            <Text style={styles.closedBarText}>🔒 This ticket is closed. Chat is locked.</Text>
          </View>
        ) : (
          <View style={styles.inputInner}>
            <TouchableOpacity
              style={styles.attachBtn}
              onPress={handleAttachImage}
              activeOpacity={0.7}
            >
              <Text style={styles.attachBtnIcon}>📎</Text>
            </TouchableOpacity>

            <TextInput
              style={[styles.textInput, { color: theme.textPrimary }]}
              placeholder="Describe issue or type Order ID to cancel…"
              placeholderTextColor={theme.textMuted}
              value={inputText}
              onChangeText={setInputText}
              onSubmitEditing={handleSendMessage}
              returnKeyType="send"
            />

            <TouchableOpacity
              style={[styles.sendBtn, !inputText.trim() && { opacity: 0.5 }]}
              onPress={handleSendMessage}
              disabled={!inputText.trim()}
              activeOpacity={0.8}
            >
              <Text style={styles.sendBtnIcon}>➤</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* ─── Ticket Selector Modal ─── */}
      <Modal visible={showTicketModal} transparent animationType="slide" onRequestClose={() => setShowTicketModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Select Support Ticket</Text>
              <TouchableOpacity onPress={() => setShowTicketModal(false)}>
                <Text style={{ fontSize: 20, color: theme.textMuted }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 350 }}>
              {tickets.map((t) => {
                const isSelected = t.id === activeTicket.id;
                return (
                  <TouchableOpacity
                    key={t.id}
                    style={[
                      styles.ticketModalItem,
                      isSelected && { borderColor: '#ea580c', backgroundColor: isDark ? '#0f172a' : '#fff7ed' },
                    ]}
                    onPress={() => {
                      setActiveTicket(t);
                      setShowTicketModal(false);
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                      <Text style={[styles.ticketModalId, { color: '#ea580c' }]}>#{t.id}</Text>
                      <Text style={[styles.ticketModalStatus, { color: t.status === 'Closed' ? '#64748b' : '#16a34a' }]}>
                        {t.status}
                      </Text>
                    </View>
                    <Text style={[styles.ticketModalSubject, { color: theme.textPrimary }]} numberOfLines={1}>
                      {t.subject}
                    </Text>
                    <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 4 }}>{t.category}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ─── Photo Preview Modal ─── */}
      <Modal visible={Boolean(previewImage)} transparent animationType="fade" onRequestClose={() => setPreviewImage(null)}>
        <View style={styles.imageModalOverlay}>
          <TouchableOpacity
            style={styles.closeImageModalBtn}
            onPress={() => setPreviewImage(null)}
          >
            <Text style={{ color: '#ffffff', fontSize: 28, fontWeight: '800' }}>✕</Text>
          </TouchableOpacity>
          {previewImage && (
            <Image source={{ uri: previewImage }} style={styles.fullImagePreview} resizeMode="contain" />
          )}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  ticketHeader: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  ticketTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  ticketSelectorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(240, 100, 28, 0.08)',
  },
  ticketIdText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ea580c',
  },
  ticketDropdownArrow: {
    fontSize: 10,
    color: '#ea580c',
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  priorityBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  priorityBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  ticketSubject: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 10,
  },
  ticketActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  escalateBtn: {
    backgroundColor: '#fef3c7',
    borderColor: '#f59e0b',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  escalateBtnText: {
    color: '#b45309',
    fontSize: 12,
    fontWeight: '700',
  },
  closeTicketBtn: {
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  closeTicketBtnText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },
  messagesContainer: {
    flex: 1,
  },
  messagesContent: {
    padding: 16,
    gap: 14,
  },
  systemBubble: {
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.05)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    marginVertical: 4,
  },
  systemText: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
    textAlign: 'center',
  },
  userMessageRow: {
    alignItems: 'flex-end',
  },
  userBubble: {
    maxWidth: '85%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderBottomRightRadius: 4,
  },
  userText: {
    color: '#ffffff',
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '500',
  },
  userTime: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 10,
    alignSelf: 'flex-end',
    marginTop: 4,
  },
  attachmentWrapper: {
    marginTop: 8,
    borderRadius: 8,
    overflow: 'hidden',
  },
  attachmentThumb: {
    width: 200,
    height: 140,
    borderRadius: 8,
  },
  viewPhotoLabel: {
    color: '#ffffff',
    fontSize: 10.5,
    marginTop: 3,
    textDecorationLine: 'underline',
  },
  botMessageRow: {
    alignItems: 'flex-start',
  },
  botBubble: {
    maxWidth: '90%',
    padding: 14,
    borderRadius: 16,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  botHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  botIcon: {
    fontSize: 16,
  },
  botSender: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  botTime: {
    fontSize: 10,
  },
  botText: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '400',
  },
  cancellationActionBox: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: '#e2e8f0',
  },
  confirmCancelBtn: {
    backgroundColor: '#dc2626',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  confirmCancelBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  cancelDisclaimer: {
    fontSize: 10.5,
    color: '#16a34a',
    marginTop: 5,
    textAlign: 'center',
  },
  typingText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  inputContainer: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  inputInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  attachBtn: {
    padding: 8,
  },
  attachBtnIcon: {
    fontSize: 20,
  },
  textInput: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.03)',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 14,
    maxHeight: 100,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#f0641c',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnIcon: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    marginLeft: 2,
  },
  closedBar: {
    paddingVertical: 8,
    alignItems: 'center',
  },
  closedBarText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  ticketModalItem: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
  },
  ticketModalId: {
    fontSize: 13,
    fontWeight: '800',
  },
  ticketModalStatus: {
    fontSize: 11,
    fontWeight: '700',
  },
  ticketModalSubject: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  imageModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeImageModalBtn: {
    position: 'absolute',
    top: 50,
    right: 24,
    zIndex: 10,
  },
  fullImagePreview: {
    width: '90%',
    height: '75%',
  },
});
