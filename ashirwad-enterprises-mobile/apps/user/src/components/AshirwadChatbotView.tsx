import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Image,
  Animated,
  Linking,
  Alert,
  SafeAreaView,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { chatbotApi } from '@ashirwad/api';
import { isCustomerPremium } from '@ashirwad/utils';
import * as FileSystem from 'expo-file-system';

// Global in-memory cache of messages by user ID to guarantee instant, 0-ms preservation across modal open/close
const globalChatMemoryStore: Record<string, ChatMessage[]> = {};

function getChatStoragePath(userId?: string): string {
  const safeId = (userId || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
  const baseDir = FileSystem.documentDirectory || '';
  return `${baseDir}ashirwad_chat_history_${safeId}.json`;
}

async function saveChatHistoryToDisk(userId: string, msgs: ChatMessage[]) {
  try {
    if (!FileSystem.documentDirectory) return;
    const filePath = getChatStoragePath(userId);
    await FileSystem.writeAsStringAsync(filePath, JSON.stringify(msgs));
  } catch (err) {
    // In-memory store continues safely even if file writing fails
  }
}

async function loadChatHistoryFromDisk(userId: string): Promise<ChatMessage[] | null> {
  try {
    if (!FileSystem.documentDirectory) return null;
    const filePath = getChatStoragePath(userId);
    const info = await FileSystem.getInfoAsync(filePath);
    if (info.exists) {
      const content = await FileSystem.readAsStringAsync(filePath);
      if (content) {
        const parsed = JSON.parse(content);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    }
  } catch (err) {
    // Return null on error
  }
  return null;
}

async function clearChatHistoryFromDisk(userId: string) {
  try {
    if (!FileSystem.documentDirectory) return;
    const filePath = getChatStoragePath(userId);
    const info = await FileSystem.getInfoAsync(filePath);
    if (info.exists) {
      await FileSystem.deleteAsync(filePath, { idempotent: true });
    }
  } catch (err) {
    // Ignore error
  }
}

export interface ChatProductItem {
  id: string;
  name: string;
  price: number;
  mrp?: number;
  stock?: number;
  image_url?: string;
  category?: string;
  pack?: string;
  status?: string;
  is_coming_soon?: boolean;
  slabs?: Array<{
    min_quantity: number;
    discount_percentage?: number;
    discount_value?: number;
    discount_type?: 'percent' | 'fixed';
  }>;
}

export interface ChatOrderItem {
  id: string;
  status: string;
  total_amount: number;
  created_at?: string;
  shipping_method?: string;
  payment_method?: string;
  delivery_status?: string;
  delivery_partner_id?: string;
  delivery_partner?: {
    name: string;
    mobile_number: string;
    vehicle_type?: string;
    vehicle_number?: string;
    assigned_area?: string;
  } | null;
  items?: any[];
}

export interface ChatSourceItem {
  title: string;
  category?: string;
  section?: string;
  url?: string;
}

export interface MatchedSettingItem {
  id: string;
  label: string;
  group: string;
  icon?: string;
  tabHash?: string;
  url: string;
}

export interface PremiumDataItem {
  isPremium?: boolean;
  membershipId?: string;
  invoiceNum?: string;
  cleanName?: string;
  renewalDate?: string;
  cycleRenewalDate?: string;
  remainingDeliveries?: number;
  expressUsed?: number;
  estimatedSavings?: number;
  qrImageSrc?: string;
  verifyUrl?: string;
  price?: number;
  walletBalance?: number;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  time: string;
  queryId?: string;
  confidence?: number;
  sources?: ChatSourceItem[];
  matchedSetting?: MatchedSettingItem | null;
  products?: ChatProductItem[];
  orders?: ChatOrderItem[];
  matchedOrder?: ChatOrderItem | null;
  followUps?: string[];
  navRoutes?: Array<{ url: string; label: string }>;
  premiumData?: PremiumDataItem | null;
  isPremiumQuery?: boolean;
  isPremiumCancellationQuery?: boolean;
  isExplainCancelPolicyQuery?: boolean;
  isCurrentlyPremium?: boolean;
  canLearnMore?: boolean;
  isCancellationQuery?: boolean;
  isContactQuery?: boolean;
  isProfileQuery?: boolean;
  isInvoiceQuery?: boolean;
  isCartSummary?: boolean;
  feedbackGiven?: 'helpful' | 'unhelpful';
  showQrCard?: boolean;
}

interface AshirwadChatbotViewProps {
  navigation: any;
  cartItems?: any[];
  cartTotal?: number;
  onAddToCart?: (product: any, qty: number, slab?: any) => void;
  onClose?: () => void;
  isModal?: boolean;
}

function getTimeOfDayGreeting(name?: string): string {
  const hour = new Date().getHours();
  let timeGreeting = 'Good Morning';
  if (hour >= 12 && hour < 17) timeGreeting = 'Good Afternoon';
  else if (hour >= 17) timeGreeting = 'Good Evening';
  return `👋 ${timeGreeting}, ${name || 'Partner'}!`;
}

export function formatDisplayOrderId(order: any): string {
  if (!order) return '';
  const rawId = typeof order === 'string' ? order : String(order.id || '');
  const clean = rawId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const method = typeof order === 'object' ? String(order.shipping_method || '').toLowerCase() : '';
  const prefix = method.includes('standard') ? 'SD' : (method.includes('priority') ? 'PD' : 'EX');

  if (rawId.startsWith('EX-') || rawId.startsWith('SD-') || rawId.startsWith('PD-') || rawId.startsWith('ORD-') || rawId.startsWith('PEP-')) {
    return rawId;
  }

  const part1 = clean.slice(0, 8);
  const part2 = clean.slice(8, 9) || 'E';
  return `${prefix}-${part1}-${part2}`;
}

export const AshirwadChatbotView: React.FC<AshirwadChatbotViewProps> = ({
  navigation,
  cartItems = [],
  cartTotal = 0,
  onAddToCart,
  onClose,
  isModal = true,
}) => {
  const { theme, isDark } = useTheme();
  const { user } = useAuth();
  const isVip = isCustomerPremium(user);

  const userKey = user?.id || 'guest';

  // Helper to build default initial welcome message
  const createDefaultWelcomeMsg = (): ChatMessage => ({
    id: 'welcome_card',
    sender: 'bot',
    text: `Welcome to **Ashirwad Enterprises** wholesale portal.\nI'm your **AI Wholesale Concierge**.\n\nI am here to provide you with complete solutions regarding our wholesale inventory, volume pricing, order tracking, and support.\n\n**How can I help you today?**`,
    time: 'Just now',
    followUps: isVip
      ? [
          'What slab discounts are available for wholesale bulk orders?',
          'Where is my latest order and who is delivering?',
          'Show my VIP QR Pass',
          'How many free express deliveries do I have left?',
        ]
      : [
          'What slab discounts are available for wholesale bulk orders?',
          'Where is my latest order and who is delivering?',
          'What are the VIP Partner membership perks?',
          'How do I change my password in Settings?',
        ],
  });

  // Initialize messages from in-memory cache if available (instant restore on modal re-open)
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    if (globalChatMemoryStore[userKey] && globalChatMemoryStore[userKey].length > 0) {
      return globalChatMemoryStore[userKey];
    }
    return [];
  });
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [productQuantities, setProductQuantities] = useState<Record<string, number>>({});
  const [addedProductIds, setAddedProductIds] = useState<Record<string, boolean>>({});

  // Typing status cycling telemetry text
  const [typingTelemetryIdx, setTypingTelemetryIdx] = useState(0);
  const typingTelemetries = [
    'Analyzing catalog & promotional offers...',
    'Checking warehouse inventory & volume slabs...',
    'Retrieving real-time dispatch routes...',
    'Consulting Ashirwad wholesale policies...',
  ];

  const scrollRef = useRef<any>(null);
  const rotateAnim = useRef(new Animated.Value(0)).current;

  // Restore chat history from disk or initialize fresh welcome greeting
  useEffect(() => {
    let isMounted = true;

    const restoreChat = async () => {
      // 1. If in-memory already has messages, sync and persist
      if (globalChatMemoryStore[userKey] && globalChatMemoryStore[userKey].length > 0) {
        if (isMounted && messages.length === 0) {
          setMessages(globalChatMemoryStore[userKey]);
        }
        return;
      }

      // 2. Try loading persisted messages from disk
      const fromDisk = await loadChatHistoryFromDisk(userKey);
      if (isMounted && fromDisk && fromDisk.length > 0) {
        globalChatMemoryStore[userKey] = fromDisk;
        setMessages(fromDisk);
        return;
      }

      // 3. Fallback: fresh welcome message if no history exists anywhere
      if (isMounted && messages.length === 0) {
        const welcome = createDefaultWelcomeMsg();
        globalChatMemoryStore[userKey] = [welcome];
        setMessages([welcome]);
        saveChatHistoryToDisk(userKey, [welcome]);
      }
    };

    restoreChat();

    return () => {
      isMounted = false;
    };
  }, [userKey]);

  // Automatically persist messages whenever they update
  useEffect(() => {
    if (messages.length > 0) {
      globalChatMemoryStore[userKey] = messages;
      saveChatHistoryToDisk(userKey, messages);
    }
  }, [messages, userKey]);

  // Rotate indicator in typing card
  useEffect(() => {
    if (sending) {
      const loop = Animated.loop(
        Animated.timing(rotateAnim, {
          toValue: 1,
          duration: 3000,
          useNativeDriver: true,
        })
      );
      loop.start();

      const interval = setInterval(() => {
        setTypingTelemetryIdx((prev) => (prev + 1) % typingTelemetries.length);
      }, 1500);

      return () => {
        loop.stop();
        clearInterval(interval);
      };
    }
  }, [sending]);

  useEffect(() => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 150);
  }, [messages, sending]);

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const handleNavigate = (url: string) => {
    if (onClose) onClose();

    const clean = url.trim().toLowerCase();
    if (clean.includes('product')) {
      navigation.navigate('Products');
    } else if (clean.includes('cart')) {
      navigation.navigate('Cart');
    } else if (clean.includes('checkout')) {
      navigation.navigate('Checkout');
    } else if (clean.includes('order')) {
      navigation.navigate('Orders');
    } else if (clean.includes('track')) {
      navigation.navigate('TrackOrder');
    } else if (clean.includes('wallet')) {
      navigation.navigate('Wallet');
    } else if (clean.includes('premium')) {
      navigation.navigate('PremiumDashboard');
    } else if (clean.includes('settings')) {
      let sec: any = 'all';
      if (clean.includes('security') || clean.includes('password') || clean.includes('session')) sec = 'sessions';
      else if (clean.includes('address') || clean.includes('location')) sec = 'addresses';
      else if (clean.includes('profile') || clean.includes('personal') || clean.includes('kyc') || clean.includes('document')) sec = 'personal';
      else if (clean.includes('notif') || clean.includes('sms') || clean.includes('whatsapp')) sec = 'notifications';
      else if (clean.includes('appear') || clean.includes('dark') || clean.includes('theme') || clean.includes('pref')) sec = 'appearance';
      navigation.navigate('Settings', { section: sec });
    } else if (clean.includes('ticket') || clean.includes('support/ticket')) {
      navigation.navigate('SupportTicket');
    } else if (clean.includes('chat') || clean.includes('support/chat')) {
      navigation.navigate('ChatAssistance');
    } else if (clean.includes('shipping')) {
      navigation.navigate('LegalPolicy', { policy: 'shipping' });
    } else if (clean.includes('refund') || clean.includes('return')) {
      navigation.navigate('LegalPolicy', { policy: 'refund' });
    } else if (clean.includes('terms')) {
      navigation.navigate('LegalPolicy', { policy: 'terms' });
    } else if (clean.includes('privacy')) {
      navigation.navigate('LegalPolicy', { policy: 'privacy' });
    } else {
      navigation.navigate('Home');
    }
  };

  const handleSend = async (queryText?: string) => {
    const textToSend = (queryText || inputText).trim();
    if (!textToSend || sending) return;

    const lower = textToSend.toLowerCase();

    // Direct local cart inquiry
    if (lower === 'cart' || lower === 'my cart' || lower === 'view cart' || lower === 'show cart' || lower === 'show my cart') {
      const userMsg: ChatMessage = {
        id: Date.now().toString(),
        sender: 'user',
        text: textToSend,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      const cartSummaryMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'bot',
        text: cartItems.length > 0
          ? `You currently have **${cartItems.length} item(s)** in your cart with a total value of **₹${cartTotal.toLocaleString('en-IN')}**:`
          : `Your wholesale cart is currently empty. You can browse products or use the **Wholesale Catalog** to add items.`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isCartSummary: true,
      };
      setMessages((prev) => [...prev, userMsg, cartSummaryMsg]);
      if (!queryText) setInputText('');
      return;
    }

    // Direct clear chat command
    if (lower.includes('clear chat') || lower.includes('reset chat') || lower.includes('start over')) {
      handleClearChat();
      return;
    }

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      sender: 'user',
      text: textToSend,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!queryText) setInputText('');
    setSending(true);

    try {
      const historyContext = messages.slice(-6).map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        content: m.text,
      }));

      const response = await chatbotApi.sendMessage(user?.id || 'guest', textToSend, {
        user: {
          id: user?.id,
          name: user?.full_name,
          full_name: user?.full_name,
          email: user?.email,
          phone: user?.phone,
          role: user?.role || 'user',
          wallet_balance: user?.wallet_balance,
          is_premium: isVip,
        },
        cart: { itemsCount: cartItems.length, total: cartTotal },
        history: historyContext,
      });

      // Extract raw link routes from bot text
      const extractedNav: Array<{ url: string; label: string }> = [];
      const linkRegex = /\[([^\]]+)\]\((\/(?:support|dashboard|verify|products|contact|profile|settings|cart|track|terms|shipping|refund|privacy)[^)\s`]*)\)/g;
      let match;
      while ((match = linkRegex.exec(response.reply || '')) !== null) {
        const label = match[1].trim();
        const url = match[2].trim();
        if (!extractedNav.some((r) => r.url === url)) {
          extractedNav.push({ url, label });
        }
      }

      // Check if user specifically requested to view / show the VIP QR code, pass, or certificate
      const isShowQrExplicit = (() => {
        const q = textToSend.toLowerCase().trim();
        if (/\b(qr|q\.r)\b/i.test(q)) return true;
        if (/(show|view|open|display|see|where\s*is|scan|get|give)\s*(my|the|this)?\s*(vip|membership)?\s*(pass|card|certificate|accreditation)/i.test(q)) return true;
        if (/^(my\s*)?(vip\s*pass|membership\s*pass|digital\s*accreditation|qr\s*code|my\s*qr|show\s*qr|show\s*this\s*qr)$/i.test(q)) return true;
        return false;
      })();

      const botMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'bot',
        text: response.reply || response.message,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        queryId: response.id || response.queryId,
        confidence: response.confidence,
        sources: response.sources && response.sources.length > 0 ? response.sources : undefined,
        matchedSetting: response.matchedSetting || null,
        products: response.products && response.products.length > 0 ? response.products : undefined,
        orders: response.orders && response.orders.length > 0 ? response.orders : (response.matchedOrder ? [response.matchedOrder] : undefined),
        matchedOrder: response.matchedOrder || null,
        followUps: response.followUps && response.followUps.length > 0 ? response.followUps.slice(0, 3) : undefined,
        navRoutes: extractedNav.length > 0 ? extractedNav : undefined,
        premiumData: response.premiumData || null,
        isPremiumQuery: response.isPremiumQuery,
        isPremiumCancellationQuery: response.isPremiumCancellationQuery,
        isExplainCancelPolicyQuery: response.isExplainCancelPolicyQuery,
        isCurrentlyPremium: response.isCurrentlyPremium ?? isVip,
        canLearnMore: response.canLearnMore,
        isCancellationQuery: response.isCancellationQuery,
        isContactQuery: response.isContactQuery,
        isProfileQuery: response.isProfileQuery,
        isInvoiceQuery: response.isInvoiceQuery,
        isCartSummary: response.isCartSummary,
        showQrCard: isShowQrExplicit || Boolean(response.isQrQuery) || /here\s*is\s*your\s*(qr|pass)|scan\s*this\s*qr/i.test(response.reply || response.message || ''),
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch {
      const errorMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'bot',
        text: 'I am currently unable to reach the distributor server. Please check your internet connection or reach out to our Patna helpdesk directly at **+91 6204938006**.',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setSending(false);
    }
  };

  const handleClearChat = () => {
    Alert.alert(
      'Reset Conversation',
      'Are you sure you want to clear your conversation history with Ashirwad Assistant?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            if (user?.id) {
              await chatbotApi.clearHistory(user.id);
            }
            await clearChatHistoryFromDisk(userKey);
            const freshWelcome: ChatMessage = {
              id: 'welcome_card_' + Date.now(),
              sender: 'bot',
              text: `🧹 **Chat conversation cleared!**\n\nWelcome to **Ashirwad Enterprises** wholesale portal. How can I assist you with inventory, bulk volume slabs, order tracking, or policies today?`,
              time: 'Just now',
              followUps: isVip
                ? [
                    'What slab discounts are available for wholesale bulk orders?',
                    'Where is my latest order and who is delivering?',
                    'Show my VIP QR Pass',
                    'How many free express deliveries do I have left?',
                  ]
                : [
                    'What slab discounts are available for wholesale bulk orders?',
                    'Where is my latest order and who is delivering?',
                    'What are the VIP Partner membership perks?',
                    'How do I change my password in Settings?',
                  ],
            };
            globalChatMemoryStore[userKey] = [freshWelcome];
            setMessages([freshWelcome]);
            saveChatHistoryToDisk(userKey, [freshWelcome]);
          },
        },
      ]
    );
  };

  const handleProductQuantity = (productId: string, delta: number, maxStock = 9999) => {
    setProductQuantities((prev) => {
      const curr = prev[productId] || 1;
      const next = Math.max(1, Math.min(maxStock, curr + delta));
      return { ...prev, [productId]: next };
    });
  };

  const handleAddProductToCart = (prod: ChatProductItem) => {
    const qty = productQuantities[prod.id] || 1;
    const slabs = prod.slabs || [];
    const qualifyingSlab = slabs
      .filter((s) => qty >= Number(s.min_quantity || 0))
      .sort((a, b) => Number(b.min_quantity || 0) - Number(a.min_quantity || 0))[0] || null;

    if (onAddToCart) {
      onAddToCart(prod, qty, qualifyingSlab);
    }

    setAddedProductIds((prev) => ({ ...prev, [prod.id]: true }));
    setTimeout(() => {
      setAddedProductIds((prev) => ({ ...prev, [prod.id]: false }));
    }, 2000);
  };

  const handleFeedback = async (msgId: string, queryId: string | undefined, helpful: boolean) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, feedbackGiven: helpful ? 'helpful' : 'unhelpful' } : m
      )
    );
    if (queryId) {
      await chatbotApi.sendFeedback({
        queryId,
        userId: user?.id,
        helpful,
      });
    }
  };

  // Inline Token Parser for Bold, Code, and Markdown Links
  const renderInlineTokens = (content: string) => {
    if (!content) return null;
    const tokenRegex = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`)/g;
    const parts = content.split(tokenRegex);

    return parts.map((part, pIdx) => {
      if (!part) return null;

      // Link: [Label](/url)
      const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const label = linkMatch[1];
        const url = linkMatch[2];
        return (
          <Text
            key={pIdx}
            onPress={() => handleNavigate(url)}
            style={styles.inlineLinkText}
          >
            {' '}{label} ➔{' '}
          </Text>
        );
      }

      // Bold: **text**
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <Text
            key={pIdx}
            style={[styles.boldText, { color: isDark ? '#f8fafc' : '#0f172a' }]}
          >
            {part.slice(2, -2)}
          </Text>
        );
      }

      // Code: `code`
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <Text
            key={pIdx}
            style={[
              styles.codeText,
              {
                backgroundColor: isDark ? '#334155' : '#f1f5f9',
                color: isDark ? '#f8fafc' : '#0f172a',
              },
            ]}
          >
            {part.slice(1, -1)}
          </Text>
        );
      }

      return (
        <Text key={pIdx} style={{ color: isDark ? '#cbd5e1' : '#334155' }}>
          {part}
        </Text>
      );
    });
  };

  // Formatted Message Renderer (Headers, Bullets, Dividers, Lines)
  const renderFormattedMessage = (text: string) => {
    if (!text) return null;
    const lines = text.split('\n');

    return (
      <View style={styles.formattedContainer}>
        {lines.map((line, lIdx) => {
          const trimmed = line.trim();
          if (!trimmed) return <View key={lIdx} style={{ height: 4 }} />;

          // Divider Check
          if (/^[-*_]{3,}$/.test(trimmed)) {
            return (
              <View
                key={lIdx}
                style={[
                  styles.dividerLine,
                  { backgroundColor: isDark ? '#334155' : '#e2e8f0' },
                ]}
              />
            );
          }

          // Headers
          if (trimmed.startsWith('### ')) {
            return (
              <Text
                key={lIdx}
                style={[styles.header3, { color: isDark ? '#f8fafc' : '#0f172a' }]}
              >
                {renderInlineTokens(trimmed.replace(/^###\s+/, ''))}
              </Text>
            );
          }
          if (trimmed.startsWith('## ')) {
            return (
              <Text
                key={lIdx}
                style={[styles.header2, { color: isDark ? '#f8fafc' : '#0f172a' }]}
              >
                {renderInlineTokens(trimmed.replace(/^##\s+/, ''))}
              </Text>
            );
          }
          if (trimmed.startsWith('# ')) {
            return (
              <Text
                key={lIdx}
                style={[styles.header1, { color: isDark ? '#f8fafc' : '#0f172a' }]}
              >
                {renderInlineTokens(trimmed.replace(/^#\s+/, ''))}
              </Text>
            );
          }

          // Bullets
          const isBullet = trimmed.startsWith('• ') || trimmed.startsWith('* ') || trimmed.startsWith('- ');
          const cleanText = isBullet ? trimmed.replace(/^[•*-]\s+/, '') : trimmed;

          return (
            <View key={lIdx} style={[styles.lineRow, isBullet && styles.bulletRow]}>
              {isBullet && <Text style={styles.bulletDot}>•</Text>}
              <Text style={[styles.bodyText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                {renderInlineTokens(cleanText)}
              </Text>
            </View>
          );
        })}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: isDark ? '#0f172a' : '#ffffff' }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.container, { backgroundColor: isDark ? '#0b1120' : '#ffffff' }]}
      >
        {/* Top Header */}
        <View
          style={[
            styles.header,
            {
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
              borderBottomColor: isDark ? '#1e293b' : '#f1f5f9',
            },
          ]}
        >
          <View style={styles.headerLeft}>
            {!isModal && navigation && (
              <TouchableOpacity
                onPress={() => {
                  if (navigation.canGoBack && navigation.canGoBack()) {
                    navigation.goBack();
                  } else if (navigation.navigate) {
                    navigation.navigate('Home');
                  }
                }}
                style={[styles.headerBackBtn, { backgroundColor: isDark ? '#1e293b' : '#f8fafc' }]}
                accessibilityLabel="Back"
              >
                <Text style={[styles.headerBackText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>←</Text>
              </TouchableOpacity>
            )}
            <View style={styles.headerAvatarContainer}>
            <Image
              source={require('../../assets/ashirwad_logo_icon.png')}
              style={styles.headerAvatarLogo}
              resizeMode="contain"
            />
          </View>
          <View>
            <View style={styles.headerTitleRow}>
              <Text style={[styles.headerTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Ashirwad AI Chatbot 24/7
              </Text>
              <View style={styles.aiBadge}>
                <Text style={styles.aiBadgeText}>AI</Text>
              </View>
            </View>
            <View style={styles.headerSubtitleRow}>
              <View style={styles.liveDot} />
              <Text style={styles.headerSubtitle}>Live • Authorized Concierge</Text>
            </View>
          </View>
        </View>

        <View style={styles.headerRightActions}>
          <TouchableOpacity
            onPress={handleClearChat}
            style={[styles.headerIconBtn, { backgroundColor: isDark ? '#1e293b' : '#f8fafc' }]}
            accessibilityLabel="Clear Conversation"
          >
            <Text style={styles.headerIconText}>🔄</Text>
          </TouchableOpacity>

          {isModal && onClose && (
            <TouchableOpacity
              onPress={onClose}
              style={[styles.headerCloseBtn, { backgroundColor: isDark ? '#334155' : '#fef2f2' }]}
              accessibilityLabel="Close Chat"
            >
              <Text style={[styles.headerCloseText, { color: '#ef4444' }]}>✕</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Messages Scroll View */}
      <ScrollView
        ref={scrollRef}
        style={[styles.messagesList, { backgroundColor: isDark ? '#0b1120' : '#fdfcfa' }]}
        contentContainerStyle={styles.messagesContent}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardShouldPersistTaps="handled"
        overScrollMode="always"
      >
        {messages.map((m, idx) => {
          const isUser = m.sender === 'user';
          const isFirstWelcome = m.id.startsWith('welcome_card');

          if (isFirstWelcome) {
            return (
              <View key={m.id} style={styles.welcomeCardWrapper}>
                <View style={styles.welcomeCardAvatar}>
                  <Image
                    source={require('../../assets/ashirwad_logo_icon.png')}
                    style={styles.welcomeCardAvatarImg}
                    resizeMode="contain"
                  />
                </View>

                <View
                  style={[
                    styles.welcomeCard,
                    {
                      backgroundColor: isDark ? '#1e293b' : '#fffdfa',
                      borderColor: isDark ? '#334155' : '#fed7aa',
                    },
                  ]}
                >
                  <View style={styles.welcomeCardHeader}>
                    <Text style={[styles.welcomeGreeting, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                      {getTimeOfDayGreeting(user?.full_name?.split(' ')[0])}
                    </Text>
                    <Text style={{ fontSize: 16 }}>👑</Text>
                  </View>

                  <View style={styles.welcomeRoleBadge}>
                    <Text style={styles.welcomeRoleText}>
                      {isVip ? '👑 VIP Partner' : '🏢 Wholesale Partner'}
                    </Text>
                  </View>

                  <Text style={[styles.welcomeBodyText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                    Welcome to <Text style={{ fontWeight: '800', color: isDark ? '#f8fafc' : '#0f172a' }}>Ashirwad Enterprises</Text> wholesale portal.
                    {'\n'}I'm your <Text style={{ fontWeight: '800', color: isDark ? '#f8fafc' : '#0f172a' }}>AI Wholesale Concierge</Text>.
                    {'\n\n'}I am here to provide you with complete solutions regarding our wholesale inventory, volume pricing, order tracking, and support.
                    {'\n\n'}
                    <Text style={{ fontWeight: '800', color: isDark ? '#f8fafc' : '#0f172a' }}>
                      How can I help you today?
                    </Text>
                  </Text>

                  {Boolean(m.followUps && m.followUps.length > 0) && (
                    <View style={styles.welcomeChipsContainer}>
                      {m.followUps!.map((chip, cIdx) => (
                        <TouchableOpacity
                          key={cIdx}
                          activeOpacity={0.8}
                          onPress={() => handleSend(chip)}
                          style={[
                            styles.welcomeChipBtn,
                            {
                              backgroundColor: isDark ? '#0f172a' : '#ffffff',
                              borderColor: isDark ? '#334155' : '#fed7aa',
                            },
                          ]}
                        >
                          <Text style={styles.welcomeChipText}>{chip}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            );
          }

          return (
            <View
              key={m.id}
              style={[
                styles.messageRowWrapper,
                { alignItems: isUser ? 'flex-end' : 'flex-start' },
              ]}
            >
              {!isUser && (
                <View style={styles.botMiniAvatar}>
                  <Image
                    source={require('../../assets/ashirwad_logo_icon.png')}
                    style={styles.botMiniAvatarImg}
                    resizeMode="contain"
                  />
                </View>
              )}

              <View
                style={[
                  styles.messageBubble,
                  isUser
                    ? styles.userBubble
                    : [
                        styles.botBubble,
                        {
                          backgroundColor: isDark ? '#1e293b' : '#ffffff',
                          borderColor: isDark ? '#334155' : '#fed7aa',
                        },
                      ],
                ]}
              >
                {/* Formatted Message Content */}
                {isUser ? (
                  <Text style={[styles.messageText, { color: '#ffffff' }]}>
                    {m.text}
                  </Text>
                ) : (
                  renderFormattedMessage(m.text)
                )}

                {/* 1. Direct Settings Section Navigation Card */}
                {Boolean(m.matchedSetting) && (
                  <View style={[styles.settingsCardBox, { backgroundColor: isDark ? '#1e293b' : '#fff7ed', borderColor: isDark ? '#475569' : '#fdba74' }]}>
                    <View style={styles.settingsCardLeft}>
                      <Text style={styles.settingsIcon}>
                        {m.matchedSetting!.icon || '⚙️'}
                      </Text>
                      <View>
                        <Text style={styles.settingsCardTitle}>
                          {m.matchedSetting!.label}
                        </Text>
                        <Text style={styles.settingsCardGroup}>
                          Group: {m.matchedSetting!.group}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => handleNavigate(m.matchedSetting!.url)}
                      style={styles.settingsOpenBtn}
                    >
                      <Text style={styles.settingsOpenBtnText}>Open Settings ➔</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* 2. Interactive Product Cards */}
                {Boolean(m.products && m.products.length > 0) && (
                  <View style={styles.productsGrid}>
                    {m.products!.map((prod) => {
                      const qty = productQuantities[prod.id] || 1;
                      const isAdded = addedProductIds[prod.id];
                      const stockCount = prod.stock ?? 100;
                      const isComingSoon = prod.is_coming_soon || prod.status === 'coming_soon';
                      const isOutOfStock = !isComingSoon && stockCount <= 0;
                      const slabs = prod.slabs || [];

                      return (
                        <View
                          key={prod.id}
                          style={[
                            styles.productCard,
                            {
                              backgroundColor: isDark ? '#0f172a' : '#ffffff',
                              borderColor: isComingSoon ? '#fdba74' : '#fed7aa',
                            },
                          ]}
                        >
                          <View style={styles.productBadgeRow}>
                            <View
                              style={[
                                styles.stockBadge,
                                {
                                  backgroundColor: isComingSoon
                                    ? '#fff7ed'
                                    : isOutOfStock
                                    ? '#fee2e2'
                                    : '#dcfce7',
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.stockBadgeText,
                                  {
                                    color: isComingSoon
                                      ? '#c2410c'
                                      : isOutOfStock
                                      ? '#b91c1c'
                                      : '#15803d',
                                  },
                                ]}
                              >
                                {isComingSoon ? 'Coming Soon' : (isOutOfStock ? 'Out of Stock' : `✓ ${stockCount} in stock`)}
                              </Text>
                            </View>
                            {Boolean(prod.pack) && (
                              <Text style={styles.skuTag}>{prod.pack}</Text>
                            )}
                          </View>

                          <Text
                            style={[styles.productName, { color: isDark ? '#f8fafc' : '#0f172a' }]}
                            numberOfLines={2}
                          >
                            {prod.name}
                          </Text>

                          <View style={styles.priceRow}>
                            <Text style={styles.wholesalePrice}>₹{prod.price}</Text>
                            {Boolean(prod.mrp && prod.mrp > prod.price) && (
                              <Text style={styles.mrpPrice}>₹{prod.mrp}</Text>
                            )}
                          </View>

                          {slabs.length > 0 && (
                            <View
                              style={[
                                styles.slabsBox,
                                { backgroundColor: isDark ? '#1e293b' : '#fff7ed' },
                              ]}
                            >
                              <Text style={styles.slabsHeader}>🏷️ Active Slab Discounts:</Text>
                              {slabs.map((slab, sIdx) => (
                                <Text key={sIdx} style={styles.slabRowText}>
                                  • {slab.min_quantity}+ units: {slab.discount_percentage || slab.discount_value}% OFF
                                </Text>
                              ))}
                            </View>
                          )}

                          <View style={styles.productActionRow}>
                            <View style={styles.stepperContainer}>
                              <TouchableOpacity
                                onPress={() => handleProductQuantity(prod.id, -1, stockCount)}
                                style={styles.stepperBtn}
                              >
                                <Text style={styles.stepperBtnText}>−</Text>
                              </TouchableOpacity>
                              <Text style={styles.stepperQtyText}>{qty}</Text>
                              <TouchableOpacity
                                onPress={() => handleProductQuantity(prod.id, 1, stockCount)}
                                style={styles.stepperBtn}
                              >
                                <Text style={styles.stepperBtnText}>+</Text>
                              </TouchableOpacity>
                            </View>

                            <TouchableOpacity
                              activeOpacity={0.85}
                              onPress={() => handleAddProductToCart(prod)}
                              disabled={isOutOfStock || isComingSoon}
                              style={[
                                styles.addToCartBtn,
                                isAdded && styles.addToCartBtnSuccess,
                                (isOutOfStock || isComingSoon) && styles.addToCartBtnDisabled,
                              ]}
                            >
                              <Text style={styles.addToCartBtnText}>
                                {isAdded ? '✓ Added' : '🛒 Add'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}

                {/* 3. Interactive Order Tracking Cards */}
                {Boolean(m.orders && m.orders.length > 0) && (
                  <View style={styles.ordersListContainer}>
                    {m.orders!.map((order) => {
                      const displayId = formatDisplayOrderId(order);
                      const status = (order.status || 'processing').toLowerCase();
                      const isDelivered = status === 'delivered';
                      const isCancelled = status === 'cancelled';
                      const partner = order.delivery_partner;
                      const hasAssignedDriver = Boolean(order.delivery_partner_id) || Boolean(partner);

                      // 5-Stage Stepper Calculation
                      const isApproved = status === 'approved' || hasAssignedDriver || isDelivered;
                      const isAssigned = hasAssignedDriver || isDelivered;
                      const isDispatched = status.includes('dispatch') || status.includes('transit') || isDelivered;

                      return (
                        <View
                          key={order.id}
                          style={[
                            styles.orderCard,
                            {
                              backgroundColor: isDark ? '#0f172a' : '#ffffff',
                              borderColor: isDark ? '#334155' : '#fed7aa',
                            },
                          ]}
                        >
                          <View style={styles.orderHeaderRow}>
                            <Text style={[styles.orderIdText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                              📦 Order #{displayId}
                            </Text>
                            <View
                              style={[
                                styles.orderStatusBadge,
                                {
                                  backgroundColor: isCancelled
                                    ? '#fee2e2'
                                    : isDelivered
                                    ? '#dcfce7'
                                    : '#fff7ed',
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.orderStatusText,
                                  {
                                    color: isCancelled
                                      ? '#b91c1c'
                                      : isDelivered
                                      ? '#15803d'
                                      : '#c2410c',
                                  },
                                ]}
                              >
                                {order.status || 'Processing'}
                              </Text>
                            </View>
                          </View>

                          {/* 5-Stage Step Progress Bar */}
                          <View style={[styles.stepperBar, { backgroundColor: isDark ? '#1e293b' : '#f8fafc' }]}>
                            <View style={styles.stepItem}>
                              <Text style={styles.stepDotActive}>🟢</Text>
                              <Text style={styles.stepLabelActive}>Placed</Text>
                            </View>
                            <Text style={styles.stepArrow}>➔</Text>
                            <View style={styles.stepItem}>
                              <Text style={isApproved ? styles.stepDotActive : styles.stepDotInactive}>
                                {isApproved ? '🟢' : '⚪'}
                              </Text>
                              <Text style={isApproved ? styles.stepLabelActive : styles.stepLabelInactive}>
                                Approved
                              </Text>
                            </View>
                            <Text style={styles.stepArrow}>➔</Text>
                            <View style={styles.stepItem}>
                              <Text style={isAssigned ? styles.stepDotActive : styles.stepDotInactive}>
                                {isAssigned ? '🚚' : '⚪'}
                              </Text>
                              <Text style={isAssigned ? styles.stepLabelActive : styles.stepLabelInactive}>
                                Assigned
                              </Text>
                            </View>
                            <Text style={styles.stepArrow}>➔</Text>
                            <View style={styles.stepItem}>
                              <Text style={isDispatched ? styles.stepDotActive : styles.stepDotInactive}>
                                {isDispatched ? '📦' : '⚪'}
                              </Text>
                              <Text style={isDispatched ? styles.stepLabelActive : styles.stepLabelInactive}>
                                Dispatch
                              </Text>
                            </View>
                            <Text style={styles.stepArrow}>➔</Text>
                            <View style={styles.stepItem}>
                              <Text style={isDelivered ? styles.stepDotActive : styles.stepDotInactive}>
                                {isDelivered ? '✅' : '⚪'}
                              </Text>
                              <Text style={isDelivered ? styles.stepLabelActive : styles.stepLabelInactive}>
                                Delivery
                              </Text>
                            </View>
                          </View>

                          {/* Fleet Driver Info */}
                          <View style={[styles.driverInfoBox, { backgroundColor: isDark ? '#1e293b' : '#f8fafc' }]}>
                            <View style={styles.driverRow}>
                              <Text style={styles.driverLabel}>Delivery Partner:</Text>
                              <Text style={[styles.driverName, { color: hasAssignedDriver ? '#ea580c' : '#d97706' }]}>
                                {partner ? `🚚 ${partner.name}` : '⏳ Allocation in progress (Patna Hub)'}
                              </Text>
                            </View>
                            {partner && (
                              <>
                                <TouchableOpacity onPress={() => Linking.openURL(`tel:${partner.mobile_number}`)}>
                                  <Text style={styles.driverPhoneLink}>
                                    📞 Call Driver: +91 {partner.mobile_number}
                                  </Text>
                                </TouchableOpacity>
                                {Boolean(partner.vehicle_number) && (
                                  <Text style={styles.driverVehicleText}>
                                    Vehicle: {partner.vehicle_type || 'Commercial'} ({partner.vehicle_number})
                                  </Text>
                                )}
                              </>
                            )}
                          </View>

                          {/* Price & Payment */}
                          <View style={styles.orderSummaryRow}>
                            <Text style={styles.orderTotalText}>
                              Total: <Text style={{ fontWeight: '900', color: isDark ? '#f8fafc' : '#0f172a' }}>₹{Number(order.total_amount || 0).toLocaleString('en-IN')}</Text>
                            </Text>
                            <Text style={styles.orderPaymentText}>{order.payment_method || 'Prepaid'}</Text>
                          </View>

                          {/* Order Action Buttons */}
                          <View style={styles.orderButtonsRow}>
                            <TouchableOpacity
                              activeOpacity={0.85}
                              onPress={() => {
                                if (onClose) onClose();
                                navigation.navigate('TrackOrder', { orderId: order.id });
                              }}
                              style={styles.trackShipmentBtn}
                            >
                              <Text style={styles.trackShipmentBtnText}>🚚 Track Live</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              activeOpacity={0.85}
                              onPress={() => {
                                if (onClose) onClose();
                                navigation.navigate('Orders');
                              }}
                              style={styles.invoiceBtn}
                            >
                              <Text style={styles.invoiceBtnText}>📄 Invoice</Text>
                            </TouchableOpacity>

                            {!hasAssignedDriver && !isCancelled && !isDelivered && (
                              <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={() => {
                                  if (onClose) onClose();
                                  navigation.navigate('SupportTicket', {
                                    prefilledOrderId: order.id,
                                    defaultCategory: 'Order Cancellation',
                                  });
                                }}
                                style={styles.cancelTicketBtn}
                              >
                                <Text style={styles.cancelTicketBtnText}>🎫 Cancel Ticket</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}

                {/* 4. VIP Partner Pass / Upgrade Card */}
                {m.isCurrentlyPremium ? (
                  // ONLY show the QR card if the user asked to show this QR / pass (do not show with every solution)
                  Boolean(m.showQrCard && m.premiumData?.qrImageSrc) && (
                    <View style={styles.vipPartnerCard}>
                      <View style={styles.vipHeaderRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={{ fontSize: 18 }}>👑</Text>
                          <Text style={styles.vipHeaderTitle}>ASHIRWAD VIP PARTNER</Text>
                        </View>
                        <View style={styles.vipVerifiedBadge}>
                          <Text style={styles.vipVerifiedText}>VERIFIED ✓</Text>
                        </View>
                      </View>

                      <View style={styles.vipGrid}>
                        <View style={styles.vipGridItem}>
                          <Text style={styles.vipGridLabel}>Membership ID</Text>
                          <Text style={styles.vipGridVal}>{m.premiumData?.membershipId || 'MEM-VIP'}</Text>
                        </View>
                        <View style={styles.vipGridItem}>
                          <Text style={styles.vipGridLabel}>Annual Validity</Text>
                          <Text style={styles.vipGridVal}>{m.premiumData?.renewalDate || '365 Days'}</Text>
                        </View>
                        <View style={styles.vipGridItem}>
                          <Text style={styles.vipGridLabel}>⚡ Express Balance</Text>
                          <Text style={[styles.vipGridVal, { color: '#ea580c' }]}>
                            {m.premiumData?.remainingDeliveries ?? 5} of 5 Left
                          </Text>
                        </View>
                        <View style={styles.vipGridItem}>
                          <Text style={styles.vipGridLabel}>💰 Savings</Text>
                          <Text style={[styles.vipGridVal, { color: '#16a34a' }]}>
                            ₹{(m.premiumData?.estimatedSavings || 0).toLocaleString('en-IN')} Saved
                          </Text>
                        </View>
                      </View>

                      {Boolean(m.premiumData?.qrImageSrc) && (
                        <View style={styles.qrCodeContainer}>
                          <Image
                            source={{ uri: m.premiumData!.qrImageSrc }}
                            style={styles.qrCodeImage}
                            resizeMode="contain"
                          />
                          <Text style={styles.qrSubtext}>Scan to verify digital accreditation</Text>
                        </View>
                      )}

                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => {
                          if (onClose) onClose();
                          navigation.navigate('PremiumDashboard');
                        }}
                        style={styles.vipOpenPortalBtn}
                      >
                        <Text style={styles.vipOpenPortalBtnText}>🏆 Open VIP Portal ➔</Text>
                      </TouchableOpacity>
                    </View>
                  )
                ) : (
                  // For standard non-premium users, ONLY show upgrade card if they asked about premium / upgrading
                  Boolean(m.isPremiumQuery && !m.isPremiumCancellationQuery) && (
                    <View style={styles.vipUpgradeCard}>
                      <View style={styles.upgradeHeaderRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={{ fontSize: 18 }}>✨</Text>
                          <Text style={styles.upgradeHeaderTitle}>Upgrade to B2B Premium</Text>
                        </View>
                        <View style={styles.upgradePricePill}>
                          <Text style={styles.upgradePriceText}>₹999 / Year</Text>
                        </View>
                      </View>

                      <Text style={styles.upgradeSubtitle}>
                        Supercharge your Ashirwad wholesale business with exclusive logistics benefits & volume privileges:
                      </Text>

                      <View style={styles.upgradeBenefitsList}>
                        <Text style={styles.upgradeBenefitItem}>✓ <Text style={{ fontWeight: '800' }}>5 Free Express Deliveries</Text> loaded every 4 months (15/yr, saves ₹7,500)</Text>
                        <Text style={styles.upgradeBenefitItem}>✓ <Text style={{ fontWeight: '800' }}>24-Hour Early Access</Text> to promotional allocations</Text>
                        <Text style={styles.upgradeBenefitItem}>✓ <Text style={{ fontWeight: '800' }}>VIP Priority Logistics</Text> & minimum cancellation</Text>
                        <Text style={styles.upgradeBenefitItem}>✓ <Text style={{ fontWeight: '800' }}>1-Year Full Validity</Text> across all wholesale orders</Text>
                        <Text style={styles.upgradeBenefitItem}>✓ <Text style={{ fontWeight: '800' }}>Official Scannable QR Pass</Text> & Instant GST Invoices</Text>
                      </View>

                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => {
                          if (onClose) onClose();
                          navigation.navigate('PremiumDashboard');
                        }}
                        style={styles.upgradeActionBtn}
                      >
                        <Text style={styles.upgradeActionBtnText}>👑 Upgrade Account to Premium</Text>
                      </TouchableOpacity>
                    </View>
                  )
                )}

                {/* 5. Wholesale Cart Summary Card */}
                {Boolean(m.isCartSummary) && (
                  <View style={styles.cartSummaryCard}>
                    <View style={styles.cartSummaryHeader}>
                      <Text style={styles.cartSummaryTitle}>🛒 Wholesale Cart</Text>
                      <Text style={styles.cartSummaryCount}>{cartItems.length} items</Text>
                    </View>

                    {cartItems.length === 0 ? (
                      <Text style={styles.cartEmptyText}>Your cart is currently empty.</Text>
                    ) : (
                      <View style={styles.cartItemsList}>
                        {cartItems.slice(0, 4).map((it, cIdx) => (
                          <View key={cIdx} style={styles.cartItemRow}>
                            <Text style={styles.cartItemName} numberOfLines={1}>
                              {it.quantity}x {it.name || it.product_name}
                            </Text>
                            <Text style={styles.cartItemTotal}>
                              ₹{(Number(it.unit_price || it.price || 0) * Number(it.quantity || 1)).toLocaleString('en-IN')}
                            </Text>
                          </View>
                        ))}
                        <View style={styles.cartTotalRow}>
                          <Text style={styles.cartTotalLabel}>Total Amount:</Text>
                          <Text style={styles.cartTotalValue}>₹{cartTotal.toLocaleString('en-IN')}</Text>
                        </View>
                      </View>
                    )}

                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => {
                        if (onClose) onClose();
                        navigation.navigate('Cart');
                      }}
                      style={styles.cartCheckoutBtn}
                    >
                      <Text style={styles.cartCheckoutBtnText}>⚡ View Cart & Checkout ➔</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* 6. Direct Navigation Route Buttons */}
                {Boolean(m.navRoutes && m.navRoutes.length > 0) && (
                  <View style={styles.navRoutesBox}>
                    <Text style={styles.navRoutesLabel}>🚀 Direct Navigation:</Text>
                    <View style={styles.navButtonsRow}>
                      {m.navRoutes!.map((route, rIdx) => (
                        <TouchableOpacity
                          key={rIdx}
                          activeOpacity={0.85}
                          onPress={() => handleNavigate(route.url)}
                          style={styles.navRouteBtn}
                        >
                          <Text style={styles.navRouteBtnText}>
                            {route.label} ➔
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                {/* 7. Verified Source Citations & Match Confidence Pill */}
                {!isUser && (m.sources || m.confidence) && (
                  <View style={styles.sourcesRow}>
                    {m.sources && m.sources.slice(0, 2).map((src, sIdx) => (
                      <TouchableOpacity
                        key={sIdx}
                        activeOpacity={0.7}
                        onPress={() => src.url && handleNavigate(src.url)}
                        style={styles.sourcePill}
                      >
                        <Text style={styles.sourceText}>📚 {src.title}</Text>
                      </TouchableOpacity>
                    ))}
                    {Boolean(m.confidence) && (
                      <View style={styles.confidencePill}>
                        <Text style={styles.confidenceText}>
                          🟢 {Math.round(m.confidence! * 100)}% match
                        </Text>
                      </View>
                    )}
                  </View>
                )}

                {/* 8. Helpfulness Feedback */}
                {!isUser && (
                  <View style={styles.feedbackRow}>
                    <Text style={styles.feedbackPrompt}>
                      {m.feedbackGiven ? '✓ Feedback recorded' : 'Was this helpful?'}
                    </Text>
                    {!m.feedbackGiven && (
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <TouchableOpacity
                          onPress={() => handleFeedback(m.id, m.queryId, true)}
                          style={styles.feedbackBtn}
                        >
                          <Text style={styles.feedbackEmoji}>👍</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleFeedback(m.id, m.queryId, false)}
                          style={styles.feedbackBtn}
                        >
                          <Text style={styles.feedbackEmoji}>👎</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                )}
              </View>

              <Text style={[styles.timeLabel, { color: theme.textMuted }]}>{m.time}</Text>

              {/* Dynamic Contextual Smart Follow-Ups */}
              {Boolean(m.followUps && m.followUps.length > 0 && idx === messages.length - 1) && (
                <View style={styles.followUpsContainer}>
                  <Text style={styles.followUpsTitle}>Suggested follow-ups:</Text>
                  <View style={styles.followUpsWrap}>
                    {m.followUps!.slice(0, 3).map((fText, fIdx) => (
                      <TouchableOpacity
                        key={fIdx}
                        activeOpacity={0.8}
                        onPress={() => handleSend(fText)}
                        style={[
                          styles.followUpPill,
                          {
                            backgroundColor: isDark ? '#1e293b' : '#ffffff',
                            borderColor: isDark ? '#334155' : '#fed7aa',
                          },
                        ]}
                      >
                        <Text style={styles.followUpPillText}>💬 {fText}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}
            </View>
          );
        })}

        {/* High-Tech Animated Typing Indicator */}
        {sending && (
          <View style={styles.typingCardWrapper}>
            <View
              style={[
                styles.typingCard,
                {
                  backgroundColor: isDark ? '#1e293b' : '#fffdfa',
                  borderColor: isDark ? '#334155' : '#fed7aa',
                },
              ]}
            >
              <View style={styles.typingLogoContainer}>
                <Animated.View
                  style={[
                    styles.typingAuraRing,
                    { transform: [{ rotate: spin }] },
                  ]}
                />
                <Image
                  source={require('../../assets/ashirwad_logo_icon.png')}
                  style={styles.typingLogoImg}
                  resizeMode="contain"
                />
              </View>

              <View style={styles.typingTextCol}>
                <View style={styles.typingHeaderRow}>
                  <Text style={styles.typingTitle}>Ashirwad AI is analyzing</Text>
                  <View style={styles.typingDotsRow}>
                    <View style={[styles.typingDot, { backgroundColor: '#f97316' }]} />
                    <View style={[styles.typingDot, { backgroundColor: '#ea580c' }]} />
                    <View style={[styles.typingDot, { backgroundColor: '#dc2626' }]} />
                  </View>
                </View>
                <Text style={styles.typingSubtext}>
                  • {typingTelemetries[typingTelemetryIdx]}
                </Text>
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Bottom Input Bar */}
      <View
        style={[
          styles.inputBar,
          {
            backgroundColor: isDark ? '#0f172a' : '#ffffff',
            borderTopColor: isDark ? '#1e293b' : '#f1f5f9',
          },
        ]}
      >
        <View style={styles.inputInnerWrapper}>
          <TextInput
            placeholder="Ask about inventory, bulk volume slabs, order ID..."
            placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
            value={inputText}
            onChangeText={setInputText}
            onSubmitEditing={() => handleSend()}
            returnKeyType="send"
            style={[
              styles.textInputField,
              {
                backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                color: isDark ? '#f8fafc' : '#0f172a',
                borderColor: isDark ? '#334155' : '#e2e8f0',
              },
            ]}
          />

          {/* AI Voice Assistant / Real-time Dictation Button */}
          <TouchableOpacity
            onPress={() => {
              if (isCustomerPremium(user)) {
                Alert.alert(
                  '🎙️ VIP AI Voice Assistant',
                  'AI Voice Assistant is active with VIP priority routing! You can speak your query or tap any suggested question below.',
                  [
                    { text: 'Check Slabs with Voice', onPress: () => handleSend("What are the wholesale volume slabs for Pepsi 600ml and Lay's?") },
                    { text: 'Track Fleet Delivery', onPress: () => handleSend('What is the live dispatch and delivery status of my latest order?') },
                    { text: 'OK' },
                  ]
                );
              } else {
                Alert.alert(
                  '🎙️ AI Voice Dictation',
                  'Real-time voice dictation mode ready. Upgrade to B2B VIP Annual Partner to unlock full human voice conversational synthesis.',
                  [
                    { text: 'Dictate Order Query', onPress: () => handleSend("Show me today's wholesale promotions and crate discounts.") },
                    { text: 'Cancel', style: 'cancel' },
                  ]
                );
              }
            }}
            style={[
              styles.voiceIconButton,
              {
                backgroundColor: isCustomerPremium(user) ? '#f59e0b' : isDark ? '#334155' : '#f1f5f9',
                borderColor: isCustomerPremium(user) ? '#d97706' : isDark ? '#475569' : '#cbd5e1',
              },
            ]}
            activeOpacity={0.75}
          >
            <Text style={{ fontSize: 16 }}>🎙️</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => handleSend()}
            disabled={sending || !inputText.trim()}
            style={[
              styles.sendIconButton,
              {
                backgroundColor: sending || !inputText.trim() ? '#fdba74' : '#ea580c',
              },
            ]}
          >
            <Text style={styles.sendIconText}>➤</Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  headerBackBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerBackText: {
    fontSize: 16,
    fontWeight: '700',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerAvatarContainer: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  headerAvatarLogo: {
    width: '100%',
    height: '100%',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  aiBadge: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  aiBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '900',
  },
  headerSubtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#22c55e',
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconText: {
    fontSize: 15,
  },
  headerCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCloseText: {
    fontSize: 14,
    fontWeight: '900',
  },
  messagesList: {
    flex: 1,
  },
  messagesContent: {
    padding: 14,
    paddingBottom: 24,
  },
  welcomeCardWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 16,
  },
  welcomeCardAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
    marginTop: 4,
  },
  welcomeCardAvatarImg: {
    width: '100%',
    height: '100%',
  },
  welcomeCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  welcomeCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  welcomeGreeting: {
    fontSize: 15,
    fontWeight: '800',
  },
  welcomeRoleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginTop: 6,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  welcomeRoleText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  welcomeBodyText: {
    fontSize: 13,
    lineHeight: 19,
  },
  welcomeChipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 14,
  },
  welcomeChipBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  welcomeChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#c2410c',
  },
  messageRowWrapper: {
    marginBottom: 14,
    width: '100%',
  },
  botMiniAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#fed7aa',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
    marginBottom: 4,
  },
  botMiniAvatarImg: {
    width: '100%',
    height: '100%',
  },
  messageBubble: {
    maxWidth: '92%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  userBubble: {
    backgroundColor: '#ea580c',
    borderBottomRightRadius: 4,
  },
  botBubble: {
    borderBottomLeftRadius: 4,
    borderWidth: 1.5,
  },
  messageText: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  formattedContainer: {
    gap: 4,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
  },
  bulletRow: {
    paddingLeft: 4,
  },
  bulletDot: {
    color: '#ea580c',
    fontWeight: '900',
    fontSize: 12,
    marginRight: 6,
    marginTop: 1,
  },
  bodyText: {
    fontSize: 13,
    lineHeight: 19,
    flexShrink: 1,
  },
  boldText: {
    fontWeight: '800',
  },
  codeText: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 11.5,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  header1: {
    fontSize: 15,
    fontWeight: '900',
    marginTop: 6,
    marginBottom: 3,
  },
  header2: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 5,
    marginBottom: 2,
  },
  header3: {
    fontSize: 13.5,
    fontWeight: '800',
    marginTop: 4,
    marginBottom: 2,
  },
  dividerLine: {
    height: 1,
    marginVertical: 6,
    width: '100%',
  },
  inlineLinkText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#ea580c',
    textDecorationLine: 'underline',
  },
  settingsCardBox: {
    marginTop: 8,
    padding: 10,
    backgroundColor: '#fff7ed',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#fdba74',
    gap: 8,
    // Note: dark mode override applied inline where rendered
  },
  settingsCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settingsIcon: {
    fontSize: 20,
  },
  settingsCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#9a3412',
  },
  settingsCardGroup: {
    fontSize: 10,
    fontWeight: '700',
    color: '#ea580c',
    textTransform: 'uppercase',
  },
  settingsOpenBtn: {
    backgroundColor: '#ea580c',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  settingsOpenBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800',
  },
  productsGrid: {
    marginTop: 10,
    gap: 10,
  },
  productCard: {
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 10,
  },
  productBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  stockBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  stockBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  skuTag: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#64748b',
  },
  productName: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 4,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  wholesalePrice: {
    fontSize: 15,
    fontWeight: '900',
    color: '#ea580c',
  },
  mrpPrice: {
    fontSize: 11,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
  },
  slabsBox: {
    marginTop: 6,
    padding: 8,
    borderRadius: 8,
    gap: 2,
  },
  slabsHeader: {
    fontSize: 10,
    fontWeight: '800',
    color: '#c2410c',
    marginBottom: 2,
  },
  slabRowText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
  },
  productActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    backgroundColor: '#ffffff',
  },
  stepperBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  stepperBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#334155',
  },
  stepperQtyText: {
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 6,
    color: '#0f172a',
  },
  addToCartBtn: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  addToCartBtnSuccess: {
    backgroundColor: '#16a34a',
  },
  addToCartBtnDisabled: {
    backgroundColor: '#cbd5e1',
  },
  addToCartBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  ordersListContainer: {
    marginTop: 10,
    gap: 8,
  },
  orderCard: {
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 12,
    gap: 8,
  },
  orderHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  orderIdText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  orderStatusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  orderStatusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  stepperBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 6,
    borderRadius: 8,
  },
  stepItem: {
    alignItems: 'center',
    gap: 2,
  },
  stepDotActive: {
    fontSize: 10,
  },
  stepDotInactive: {
    fontSize: 10,
    color: '#cbd5e1',
  },
  stepLabelActive: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#0f172a',
  },
  stepLabelInactive: {
    fontSize: 8.5,
    fontWeight: '600',
    color: '#94a3b8',
  },
  stepArrow: {
    fontSize: 8.5,
    color: '#cbd5e1',
  },
  driverInfoBox: {
    padding: 8,
    borderRadius: 8,
    gap: 3,
  },
  driverRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  driverLabel: {
    fontSize: 10.5,
    color: '#64748b',
  },
  driverName: {
    fontSize: 11,
    fontWeight: '800',
  },
  driverPhoneLink: {
    fontSize: 11,
    fontWeight: '800',
    color: '#ea580c',
  },
  driverVehicleText: {
    fontSize: 10,
    color: '#64748b',
  },
  orderSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderTotalText: {
    fontSize: 11.5,
    color: '#64748b',
  },
  orderPaymentText: {
    fontSize: 11,
    color: '#64748b',
  },
  orderButtonsRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    marginTop: 2,
  },
  trackShipmentBtn: {
    flex: 1,
    backgroundColor: '#ea580c',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  trackShipmentBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  invoiceBtn: {
    flex: 1,
    backgroundColor: '#fff7ed',
    borderWidth: 1.5,
    borderColor: '#fdba74',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  invoiceBtnText: {
    color: '#c2410c',
    fontSize: 11,
    fontWeight: '800',
  },
  cancelTicketBtn: {
    width: '100%',
    backgroundColor: '#fee2e2',
    borderColor: '#fca5a5',
    borderWidth: 1,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelTicketBtnText: {
    color: '#b91c1c',
    fontSize: 11,
    fontWeight: '800',
  },
  vipPartnerCard: {
    marginTop: 8,
    backgroundColor: '#fffdf7',
    borderColor: '#fde047',
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 12,
    gap: 10,
  },
  vipHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#fef08a',
    paddingBottom: 6,
  },
  vipHeaderTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: '#92400e',
  },
  vipVerifiedBadge: {
    backgroundColor: '#059669',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  vipVerifiedText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '800',
  },
  vipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#fffbeb',
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: '#fef3c7',
  },
  vipGridItem: {
    width: '50%',
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  vipGridLabel: {
    fontSize: 9.5,
    color: '#9a3412',
    fontWeight: '700',
  },
  vipGridVal: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 1,
  },
  qrCodeContainer: {
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: '#fef3c7',
    gap: 4,
  },
  qrCodeImage: {
    width: 100,
    height: 100,
  },
  qrSubtext: {
    fontSize: 9,
    color: '#64748b',
  },
  vipOpenPortalBtn: {
    backgroundColor: '#d97706',
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  vipOpenPortalBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800',
  },
  vipUpgradeCard: {
    marginTop: 8,
    backgroundColor: '#fffdf8',
    borderColor: '#f59e0b',
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  upgradeHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  upgradeHeaderTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#7c2d12',
  },
  upgradePricePill: {
    backgroundColor: '#fef3c7',
    borderColor: '#fde68a',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  upgradePriceText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#b45309',
  },
  upgradeSubtitle: {
    fontSize: 11.5,
    color: '#9a3412',
    lineHeight: 16,
  },
  upgradeBenefitsList: {
    gap: 4,
  },
  upgradeBenefitItem: {
    fontSize: 11,
    color: '#78350f',
    lineHeight: 16,
  },
  upgradeActionBtn: {
    backgroundColor: '#b45309',
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  upgradeActionBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  cartSummaryCard: {
    marginTop: 8,
    backgroundColor: '#ffffff',
    borderColor: '#fed7aa',
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 10,
    gap: 6,
  },
  cartSummaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 4,
  },
  cartSummaryTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0f172a',
  },
  cartSummaryCount: {
    fontSize: 10,
    fontWeight: '700',
    color: '#ea580c',
  },
  cartEmptyText: {
    fontSize: 11,
    color: '#64748b',
    paddingVertical: 6,
  },
  cartItemsList: {
    gap: 4,
  },
  cartItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cartItemName: {
    fontSize: 11,
    color: '#334155',
    flex: 1,
    paddingRight: 6,
  },
  cartItemTotal: {
    fontSize: 11,
    fontWeight: '800',
    color: '#ea580c',
  },
  cartTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 4,
    marginTop: 2,
  },
  cartTotalLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  cartTotalValue: {
    fontSize: 13,
    fontWeight: '900',
    color: '#ea580c',
  },
  cartCheckoutBtn: {
    backgroundColor: '#ea580c',
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 4,
  },
  cartCheckoutBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  navRoutesBox: {
    marginTop: 8,
    gap: 5,
  },
  navRoutesLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#c2410c',
    textTransform: 'uppercase',
  },
  navButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  navRouteBtn: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
  },
  navRouteBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  sourcesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(226, 232, 240, 0.7)',
  },
  sourcePill: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  sourceText: {
    fontSize: 9.5,
    color: '#475569',
    fontWeight: '700',
  },
  confidencePill: {
    marginLeft: 'auto',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  confidenceText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#15803d',
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  feedbackPrompt: {
    fontSize: 9.5,
    color: '#94a3b8',
    fontWeight: '600',
  },
  feedbackBtn: {
    padding: 3,
    borderRadius: 4,
  },
  feedbackEmoji: {
    fontSize: 12,
  },
  timeLabel: {
    fontSize: 10,
    marginTop: 3,
    marginHorizontal: 4,
  },
  followUpsContainer: {
    marginTop: 6,
    paddingLeft: 30,
    gap: 4,
  },
  followUpsTitle: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#c2410c',
    textTransform: 'uppercase',
  },
  followUpsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  followUpPill: {
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  followUpPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#c2410c',
  },
  typingCardWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 6,
  },
  typingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  typingLogoContainer: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  typingAuraRing: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#f97316',
  },
  typingLogoImg: {
    width: 26,
    height: 26,
  },
  typingTextCol: {
    gap: 2,
  },
  typingHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  typingTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ea580c',
  },
  typingDotsRow: {
    flexDirection: 'row',
    gap: 3,
    alignItems: 'center',
  },
  typingDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  typingSubtext: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748b',
  },
  inputBar: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 12 : 28,
    borderTopWidth: 1,
  },
  inputInnerWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  textInputField: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontSize: 13,
  },
  voiceIconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  sendIconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  sendIconText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
  },
});
