import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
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
  AppState,
  Modal,
  ActivityIndicator,
  NativeModules,
  NativeEventEmitter,
  PermissionsAndroid,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { chatbotApi, premiumApi } from '@ashirwad/api';
import {
  isCustomerPremium,
  cleanCustomerName,
  getExactFestivalContext,
  toKolkataDateStr,
} from '@ashirwad/utils';
import * as FileSystem from 'expo-file-system';
import { AshirwadFestiveLogo } from './AshirwadFestiveLogo';
import { BlurredAmbientBackground } from './BlurredAmbientBackground';
import {
  AshirwadRazorpayModal,
  RazorpayModalOptions,
  RazorpayPaymentSuccessData,
  RazorpayPaymentErrorData,
} from './AshirwadRazorpayModal';
import { useAndroidSystemInsets } from '../utils/responsive';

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

export interface ProfileDataItem {
  fullName?: string;
  email?: string;
  phone?: string;
  accountUid?: string;
  memberSince?: string;
  kycStatus?: string;
  tierLabel?: string;
  isPremium?: boolean;
  walletBalance?: number;
  totalOrders?: number;
  totalSpent?: number;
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
  profileData?: ProfileDataItem | null;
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
  const { user, updateUser } = useAuth();
  const androidInsets = useAndroidSystemInsets();
  const isAndroid = Platform.OS === 'android';
  const isVip = isCustomerPremium(user);

  const userKey = user?.id || 'guest';

  // Live reactive festival detection in IST (`Asia/Kolkata`) — strictly ON the exact festival day(s) ONLY
  const [festivalDateKey, setFestivalDateKey] = useState(() => toKolkataDateStr(new Date()));
  const [isReadingGreeting, setIsReadingGreeting] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [isListeningComposer, setIsListeningComposer] = useState(false);
  const [isListeningVoiceModal, setIsListeningVoiceModal] = useState(false);
  const [isVoiceMuted, setIsVoiceMuted] = useState(false);
  const [isHandsFreeLoop, setIsHandsFreeLoop] = useState(true);
  const [micAudioLevel, setMicAudioLevel] = useState(0);
  const [voiceTurns, setVoiceTurns] = useState<Array<{ id: string; question: string; replyMsg: ChatMessage }>>([]);
  const [voiceSpokenQuestion, setVoiceSpokenQuestion] = useState('');
  const [voiceBotMsg, setVoiceBotMsg] = useState<ChatMessage | null>(null);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [voicePromptInput, setVoicePromptInput] = useState('');
  const [voiceReplyText, setVoiceReplyText] = useState('');
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [upgradingPremium, setUpgradingPremium] = useState(false);
  const [showRazorpayModal, setShowRazorpayModal] = useState(false);
  const [razorpayOptions, setRazorpayOptions] = useState<RazorpayModalOptions | null>(null);
  const readingTimerRef = useRef<any>(null);
  const silenceAutoTimerRef = useRef<any>(null);
  const handsFreeResumeTimerRef = useRef<any>(null);
  const listenTargetRef = useRef<'composer' | 'voice_modal' | null>(null);
  const liveTranscriptRef = useRef<string>('');
  const autoSubmittedForSessionRef = useRef<boolean>(false);
  const voiceModalOpenRef = useRef<boolean>(false);
  const handsFreeLoopRef = useRef<boolean>(true);
  const speakingOriginRef = useRef<'voice_modal' | 'text_chat' | null>(null);
  const handleSendRef = useRef<any>(null);
  const handleVoiceSubmitRef = useRef<any>(null);
  const startVoiceCaptureRef = useRef<any>(null);

  useEffect(() => {
    voiceModalOpenRef.current = isVoiceModalOpen;
  }, [isVoiceModalOpen]);

  useEffect(() => {
    handsFreeLoopRef.current = isHandsFreeLoop;
  }, [isHandsFreeLoop]);

  const syncFestivalContext = useCallback(() => {
    const nextDateKey = toKolkataDateStr(new Date());
    setFestivalDateKey((prev) => (prev === nextDateKey ? prev : nextDateKey));
  }, []);

  useEffect(() => {
    syncFestivalContext();
    const timer = setInterval(syncFestivalContext, 60000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncFestivalContext();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [syncFestivalContext]);

  // Strict exact-day festival resolver: never returns active before or after the festival day
  const activeFestival = useMemo(() => {
    try {
      const ctx = getExactFestivalContext(new Date());
      return ctx.isFestivalToday && ctx.festival ? ctx.festival : null;
    } catch {
      return null;
    }
  }, [festivalDateKey]);

  const cleanUserFullName = useMemo(() => {
    const cleaned = cleanCustomerName(user?.full_name);
    if (cleaned) return cleaned.toUpperCase();
    return user?.email ? String(user.email).split('@')[0].toUpperCase() : 'PARTNER';
  }, [user?.full_name, user?.email]);

  const getWelcomeQuickActions = useCallback(() => {
    const baseFollowUps = isVip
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
        ];
    if (activeFestival && Array.isArray(activeFestival.quickActions) && activeFestival.quickActions.length > 0) {
      return [...activeFestival.quickActions.slice(0, 2), ...baseFollowUps.slice(0, 2)];
    }
    return baseFollowUps;
  }, [isVip, activeFestival]);

  // Helper to build default initial welcome message
  const createDefaultWelcomeMsg = (): ChatMessage => ({
    id: 'welcome_card',
    sender: 'bot',
    text: `Welcome to **Ashirwad Enterprises** wholesale portal.\nI'm your **Ashirwad Enterprises Assistant**.\n\nI am here to provide you with complete solutions regarding our company, wholesale catalog, and website operations. I am always ready to assist you with any query.\n\n**How can I help you today?**`,
    time: 'Just now',
    followUps: getWelcomeQuickActions(),
  });

  const prepareTextForSpeech = useCallback((rawText: string): string => {
    if (!rawText) return '';
    return rawText
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/#{1,6}\s*/g, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/[`*_~]/g, '')
      .replace(/₹\s*([\d,]+(?:\.\d+)?)/g, '$1 rupees')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
      .replace(/[•\-]{1,}\s*/g, '. ')
      .replace(/\n+/g, '. ')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, 1400);
  }, []);

  const stopSpeechPlayback = useCallback(() => {
    if (readingTimerRef.current) clearTimeout(readingTimerRef.current);
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      } else {
        NativeModules?.AshirwadVoiceModule?.stopSpeaking?.();
      }
    } catch (_) {}
    setIsReadingGreeting(false);
    setSpeakingMsgId(null);
  }, []);

  const speakTextAloud = useCallback(
    (rawText: string, msgId: string) => {
      const cleanSpeech = prepareTextForSpeech(rawText);
      if (!cleanSpeech) return;

      if (speakingMsgId === msgId) {
        stopSpeechPlayback();
        return;
      }

      stopSpeechPlayback();
      setSpeakingMsgId(msgId);
      speakingOriginRef.current = msgId.startsWith('voice_') ? 'voice_modal' : 'text_chat';
      if (msgId === 'welcome') setIsReadingGreeting(true);

      let spokenByNative = false;
      try {
        if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const utter = new SpeechSynthesisUtterance(cleanSpeech);
          utter.lang = 'en-IN';
          utter.onend = () => {
            setSpeakingMsgId(null);
            setIsReadingGreeting(false);
          };
          utter.onerror = () => {
            setSpeakingMsgId(null);
            setIsReadingGreeting(false);
          };
          window.speechSynthesis.speak(utter);
          spokenByNative = true;
        } else if (NativeModules?.AshirwadVoiceModule?.speak) {
          NativeModules.AshirwadVoiceModule.speak(cleanSpeech, 'en-IN');
          spokenByNative = true;
        }
      } catch (_) {}

      if (!spokenByNative) {
        if (readingTimerRef.current) clearTimeout(readingTimerRef.current);
        readingTimerRef.current = setTimeout(() => {
          setSpeakingMsgId(null);
          setIsReadingGreeting(false);
        }, 3500);
      }
    },
    [prepareTextForSpeech, speakingMsgId, stopSpeechPlayback]
  );

  const handleToggleReadGreeting = () => {
    if (isReadingGreeting || speakingMsgId === 'welcome') {
      stopSpeechPlayback();
      return;
    }
    const festivalLine = activeFestival?.wish
      ? `${String(activeFestival.wish).replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\s]+/u, '')} `
      : '';
    const speechText = `${getTimeOfDayGreeting(cleanUserFullName).replace('👋 ', '')} ${festivalLine}Welcome to Ashirwad Enterprises wholesale portal. I am your Ashirwad Enterprises Assistant. How can I help you today?`;
    speakTextAloud(speechText, 'welcome');
  };

  useEffect(() => {
    return () => {
      if (readingTimerRef.current) clearTimeout(readingTimerRef.current);
      try {
        NativeModules?.AshirwadVoiceModule?.stopSpeaking?.();
        NativeModules?.AshirwadVoiceModule?.stopListening?.();
      } catch (_) {}
    };
  }, []);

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
    } else if (clean.includes('profile')) {
      navigation.navigate('Profile');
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

  // Official Razorpay Gateway VIP Partner Upgrade directly inside Chatbot
  const handleBuyPremiumWithRazorpay = async () => {
    const activeUserId = user?.id;
    if (!activeUserId) {
      Alert.alert('Sign In Required', 'Please log in with your distributor account to upgrade to B2B VIP Premium.');
      return;
    }
    if (isVip) {
      Alert.alert('Already Active', 'Your account already holds an active VIP Premium Partnership.');
      return;
    }
    setIsVoiceModalOpen(false);
    setUpgradingPremium(true);
    try {
      const order = await premiumApi.createOrder(activeUserId);
      if (!order?.order_id) {
        throw new Error('Could not initialize Razorpay upgrade order.');
      }
      setRazorpayOptions({
        key: order.key_id || 'rzp_test_TRIda2NzWkRfH0',
        amount: order.amount || 99900,
        currency: order.currency || 'INR',
        name: 'Ashirwad Enterprises',
        description: 'B2B VIP Annual Partner Membership (1 Year)',
        image: 'https://pepsico-frontend.vercel.app/ashirwad_logo_icon.png',
        order_id: order.order_id,
        prefill: {
          name: cleanCustomerName(user?.full_name) || cleanUserFullName,
          email: user?.email || '',
          contact: user?.phone || '',
        },
        theme: {
          color: '#ea580c',
        },
      });
      setShowRazorpayModal(true);
    } catch (err: any) {
      Alert.alert('Razorpay Gateway Error', err?.message || 'Unable to launch Razorpay payment gateway.');
    } finally {
      setUpgradingPremium(false);
    }
  };

  const handleRazorpaySuccess = async (payData: RazorpayPaymentSuccessData) => {
    setShowRazorpayModal(false);
    const activeUserId = user?.id;
    if (!activeUserId) return;
    setSending(true);
    try {
      const result = await premiumApi.verifyAndUpgrade({
        userId: activeUserId,
        razorpay_payment_id: payData.razorpay_payment_id,
        razorpay_order_id: payData.razorpay_order_id,
        razorpay_signature: payData.razorpay_signature,
      });

      if (result?.success) {
        const cleanBase = cleanCustomerName(user?.full_name) || cleanUserFullName;
        if (updateUser) {
          updateUser({
            is_premium: true,
            full_name: result.user?.full_name || `${cleanBase} [PREMIUM]`,
          });
        }
        const livePrem = await premiumApi.getPremiumDetails(activeUserId);
        const qrPayload = `https://pepsico-frontend.vercel.app/verify/membership?id=${livePrem.membershipId}&invoice=${livePrem.invoiceNo}&name=${encodeURIComponent(cleanBase)}&uid=${encodeURIComponent(activeUserId)}`;
        const confirmMsg: ChatMessage = {
          id: (Date.now() + 2).toString(),
          sender: 'bot',
          text:
            `🎉 **Welcome to Ashirwad B2B VIP Premium!**\n\n` +
            `Your annual VIP Partner membership has been verified via **Razorpay**.\n\n` +
            `• **Payment ID:** \`${payData.razorpay_payment_id}\`\n` +
            `• **Membership ID:** \`${livePrem.membershipId}\`\n` +
            `• **Express Shipments:** **${livePrem.remainingExpressDeliveries ?? 5} of 5 Free** ready now\n` +
            `• **AI Voice Assistant:** 🟢 **Unlocked 24/7**`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isPremiumQuery: true,
          isCurrentlyPremium: true,
          showQrCard: true,
          premiumData: {
            isPremium: true,
            membershipId: livePrem.membershipId,
            invoiceNum: livePrem.invoiceNo,
            cleanName: cleanBase,
            renewalDate: livePrem.annualRenewalDate || livePrem.renewalDate,
            cycleRenewalDate: livePrem.renewalDate,
            remainingDeliveries: livePrem.remainingExpressDeliveries ?? 5,
            estimatedSavings: livePrem.estimatedWholesaleSavings ?? 0,
            qrImageSrc: `https://api.qrserver.com/v1/create-qr-code/?size=250x250&ecc=M&margin=4&data=${encodeURIComponent(qrPayload)}`,
            verifyUrl: qrPayload,
            price: 999,
          },
          navRoutes: [{ url: '/dashboard/premium', label: 'Open VIP Portal' }],
        };
        setMessages((prev) => [...prev, confirmMsg]);
      } else if (result?.refunded) {
        Alert.alert(
          'Auto-Refund Initiated',
          `Payment was received, but activation encountered a server error. Automatic refund of ₹${result.amount || 999} has been triggered.`
        );
      } else {
        Alert.alert('Verification Failed', result?.error || 'Could not verify Razorpay signature on server.');
      }
    } catch (err: any) {
      Alert.alert('Upgrade Error', err?.message || 'Verification failed after payment.');
    } finally {
      setSending(false);
    }
  };

  const handleRazorpayError = (err: RazorpayPaymentErrorData) => {
    setShowRazorpayModal(false);
    if (err?.description) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          sender: 'bot',
          text: `❌ **VIP Upgrade Payment Not Completed.**\nYour account remains on Standard Tier without any charges. (${err.description})`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    }
  };

  const handleSummarizeConversation = async () => {
    if (messages.length <= 1 || isSummarizing) return;
    setIsSummarizing(true);
    try {
      const historyPayload = messages.map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        content: m.text,
      }));
      const res = await chatbotApi.summarizeConversation({
        history: historyPayload,
        userId: user?.id,
      });
      const userQueries = messages
        .filter((m) => m.sender === 'user')
        .map((m) => m.text)
        .slice(-4);
      const summaryText =
        res?.summary ||
        `### 📝 Conversation Summary (${messages.length} messages)\n\n` +
          `• **Topics Discussed:** ${userQueries.length > 0 ? userQueries.join(' • ') : 'Wholesale portal assistance'}\n` +
          `• **Account Standing:** ${isVip ? '👑 VIP Premium Partner' : '🏢 Standard Account'}\n` +
          `• **Next Recommended Steps:** Review matched orders, apply cart slab tiers, or open **[Orders](/orders)** for GST PDFs.`;

      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          sender: 'bot',
          text: summaryText,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsSummarizing(false);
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
        exactFestival: activeFestival,
      });

      // Extract raw link routes from bot text
      const extractedNav: Array<{ url: string; label: string }> = [];
      const linkRegex = /\[([^\]]+)\]\((\/(?:support|dashboard|verify|products|contact|profile|settings|cart|track|terms|shipping|refund|privacy|orders)[^)\s`]*)\)/g;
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
        profileData: response.profileData || null,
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
      return botMsg;
    } catch {
      const errorMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'bot',
        text: 'I am currently unable to reach the distributor server. Please check your internet connection or reach out to our Patna helpdesk directly at **+91 6204938006**.',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMsg]);
      return errorMsg;
    } finally {
      setSending(false);
    }
  };

  const handleVoicePromptSubmit = async (spokenText?: string) => {
    const query = (spokenText ?? voicePromptInput).trim();
    if (!query || voiceLoading) return;
    setVoicePromptInput('');
    setVoiceSpokenQuestion(query);
    setVoiceLoading(true);
    stopSpeechPlayback();
    try {
      const botRes = await handleSend(query);
      if (botRes?.text) {
        setVoiceBotMsg(botRes);
        setVoiceTurns((prev) => [{ id: botRes.id, question: query, replyMsg: botRes }, ...prev].slice(0, 8));
        const cleanVoice = prepareTextForSpeech(botRes.text);
        setVoiceReplyText(cleanVoice);
        if (!isVoiceMuted) {
          speakTextAloud(botRes.text, `voice_${botRes.id}`);
        }
      }
    } finally {
      setVoiceLoading(false);
    }
  };

  useEffect(() => {
    handleSendRef.current = handleSend;
    handleVoiceSubmitRef.current = handleVoicePromptSubmit;
  });

  const stopVoiceCapture = useCallback(() => {
    if (silenceAutoTimerRef.current) {
      clearTimeout(silenceAutoTimerRef.current);
      silenceAutoTimerRef.current = null;
    }
    if (handsFreeResumeTimerRef.current) {
      clearTimeout(handsFreeResumeTimerRef.current);
      handsFreeResumeTimerRef.current = null;
    }
    try {
      NativeModules?.AshirwadVoiceModule?.stopListening?.();
    } catch (_) {}
    setIsListeningComposer(false);
    setIsListeningVoiceModal(false);
    setMicAudioLevel(0);
  }, []);

  const startVoiceCapture = useCallback(
    async (target: 'composer' | 'voice_modal') => {
      const mod = NativeModules?.AshirwadVoiceModule;
      if (!mod || typeof mod.startListening !== 'function') {
        Alert.alert(
          'Voice Dictation Ready',
          'Microphone recognition requires the latest native build. Tap any suggested chip or type your question.'
        );
        return;
      }

      if (Platform.OS === 'android') {
        try {
          const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
            title: 'Microphone Permission',
            message: 'Allow Ashirwad Enterprises Assistant to listen to your wholesale voice queries.',
            buttonPositive: 'Allow',
            buttonNegative: 'Cancel',
          });
          if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
            Alert.alert('Permission Needed', 'Microphone permission is required to speak your question.');
            return;
          }
        } catch (_) {}
      }

      if (silenceAutoTimerRef.current) {
        clearTimeout(silenceAutoTimerRef.current);
        silenceAutoTimerRef.current = null;
      }
      if (handsFreeResumeTimerRef.current) {
        clearTimeout(handsFreeResumeTimerRef.current);
        handsFreeResumeTimerRef.current = null;
      }
      stopSpeechPlayback();
      liveTranscriptRef.current = '';
      autoSubmittedForSessionRef.current = false;
      listenTargetRef.current = target;
      setMicAudioLevel(0.15);
      if (target === 'composer') {
        setIsListeningComposer(true);
        setIsListeningVoiceModal(false);
      } else {
        setIsListeningVoiceModal(true);
        setIsListeningComposer(false);
        setVoiceSpokenQuestion('');
      }
      mod.startListening('en-IN');
    },
    [stopSpeechPlayback]
  );

  useEffect(() => {
    startVoiceCaptureRef.current = startVoiceCapture;
  }, [startVoiceCapture]);

  // Auto-start listening when VIP Voice Console opens in Hands-Free mode
  useEffect(() => {
    if (isVoiceModalOpen && isVip && isHandsFreeLoop) {
      const t = setTimeout(() => {
        if (voiceModalOpenRef.current && !speakingMsgId && !voiceLoading) {
          startVoiceCaptureRef.current?.('voice_modal');
        }
      }, 420);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [isVoiceModalOpen, isVip]);

  const handleToggleComposerMic = () => {
    if (isListeningComposer) {
      stopVoiceCapture();
      const spoken = liveTranscriptRef.current.trim();
      if (spoken && !autoSubmittedForSessionRef.current) {
        autoSubmittedForSessionRef.current = true;
        setInputText('');
        handleSendRef.current?.(spoken);
      }
      return;
    }
    startVoiceCapture('composer');
  };

  const handleToggleVoiceModalMic = () => {
    if (!isVip) {
      handleBuyPremiumWithRazorpay();
      return;
    }
    if (speakingMsgId) {
      stopSpeechPlayback();
      startVoiceCapture('voice_modal');
      return;
    }
    if (isListeningVoiceModal) {
      stopVoiceCapture();
      const spoken = (liveTranscriptRef.current || voicePromptInput).trim();
      if (spoken && !autoSubmittedForSessionRef.current) {
        autoSubmittedForSessionRef.current = true;
        handleVoiceSubmitRef.current?.(spoken);
      }
      return;
    }
    startVoiceCapture('voice_modal');
  };

  // Subscribe to native iOS/Android Speech Recognition, Mic RMS & TTS events
  useEffect(() => {
    const mod = NativeModules?.AshirwadVoiceModule;
    if (!mod) return;
    const emitter = new NativeEventEmitter(mod);

    const commitAutoSearch = (transcriptText: string, target: 'composer' | 'voice_modal' | null) => {
      const clean = transcriptText.trim();
      if (!clean || autoSubmittedForSessionRef.current) return;
      autoSubmittedForSessionRef.current = true;
      listenTargetRef.current = null;
      if (silenceAutoTimerRef.current) {
        clearTimeout(silenceAutoTimerRef.current);
        silenceAutoTimerRef.current = null;
      }
      try {
        NativeModules?.AshirwadVoiceModule?.stopListening?.();
      } catch (_) {}
      setIsListeningComposer(false);
      setIsListeningVoiceModal(false);
      setMicAudioLevel(0);

      if (target === 'voice_modal' && voiceModalOpenRef.current) {
        setVoicePromptInput('');
        handleVoiceSubmitRef.current?.(clean);
      } else if (target === 'composer') {
        setInputText('');
        handleSendRef.current?.(clean);
      }
    };

    const subResult = emitter.addListener('onSpeechResult', (ev: { transcript?: string; isFinal?: boolean }) => {
      const txt = (ev?.transcript || '').trim();
      if (!txt) return;
      liveTranscriptRef.current = txt;
      const target = listenTargetRef.current;

      if (target === 'voice_modal') {
        setVoicePromptInput(txt);
        setVoiceSpokenQuestion(txt);
      } else if (target === 'composer') {
        setInputText(txt);
      }

      if (ev?.isFinal) {
        commitAutoSearch(txt, target);
      } else if (txt.length >= 2) {
        // Automatic Silence / Pause Detection (~1.6s after user stops speaking -> auto search!)
        if (silenceAutoTimerRef.current) clearTimeout(silenceAutoTimerRef.current);
        silenceAutoTimerRef.current = setTimeout(() => {
          commitAutoSearch(liveTranscriptRef.current, listenTargetRef.current);
        }, 1600);
      }
    });

    const subEnd = emitter.addListener('onSpeechEnd', (ev: { transcript?: string }) => {
      const finalTxt = (ev?.transcript || liveTranscriptRef.current || '').trim();
      const target = listenTargetRef.current;
      if (finalTxt && !autoSubmittedForSessionRef.current) {
        commitAutoSearch(finalTxt, target);
      } else {
        listenTargetRef.current = null;
        setIsListeningComposer(false);
        setIsListeningVoiceModal(false);
        setMicAudioLevel(0);
      }
    });

    const subLevel = emitter.addListener('onAudioLevel', (ev: { level?: number }) => {
      const lvl = Number(ev?.level ?? 0);
      if (!isNaN(lvl)) setMicAudioLevel(Math.max(0.08, Math.min(1, lvl)));
    });

    const subError = emitter.addListener('onSpeechError', (ev: { error?: string }) => {
      const spokenSoFar = liveTranscriptRef.current.trim();
      const target = listenTargetRef.current;
      if (spokenSoFar.length >= 2 && !autoSubmittedForSessionRef.current && /timeout|no match|speech/i.test(ev?.error || '')) {
        commitAutoSearch(spokenSoFar, target);
        return;
      }
      listenTargetRef.current = null;
      if (silenceAutoTimerRef.current) {
        clearTimeout(silenceAutoTimerRef.current);
        silenceAutoTimerRef.current = null;
      }
      setIsListeningComposer(false);
      setIsListeningVoiceModal(false);
      setMicAudioLevel(0);
      if (ev?.error && !/cancel|no speech/i.test(ev.error)) {
        Alert.alert('Voice Recognition', ev.error);
      }
    });

    const subTtsDone = emitter.addListener('onTtsDone', () => {
      const origin = speakingOriginRef.current;
      speakingOriginRef.current = null;
      setSpeakingMsgId(null);
      setIsReadingGreeting(false);

      // Continuous Hands-Free Conversation Loop inside VIP Voice Console
      if (origin === 'voice_modal' && voiceModalOpenRef.current && handsFreeLoopRef.current) {
        if (handsFreeResumeTimerRef.current) clearTimeout(handsFreeResumeTimerRef.current);
        handsFreeResumeTimerRef.current = setTimeout(() => {
          if (voiceModalOpenRef.current && handsFreeLoopRef.current) {
            startVoiceCaptureRef.current?.('voice_modal');
          }
        }, 550);
      }
    });

    return () => {
      if (silenceAutoTimerRef.current) clearTimeout(silenceAutoTimerRef.current);
      if (handsFreeResumeTimerRef.current) clearTimeout(handsFreeResumeTimerRef.current);
      subResult.remove();
      subEnd.remove();
      subLevel.remove();
      subError.remove();
      subTtsDone.remove();
    };
  }, []);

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
              followUps: getWelcomeQuickActions(),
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

  const [inputFocused, setInputFocused] = useState(false);

  return (
    <SafeAreaView
      style={[
        styles.safeArea,
        { backgroundColor: isDark ? '#0b1220' : '#ffffff' },
        isAndroid && {
          paddingTop: androidInsets.top,
          paddingBottom: androidInsets.bottom,
        },
      ]}
    >
      <BlurredAmbientBackground />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.container, { backgroundColor: 'transparent' }]}
      >
        {/* Top Website-Synced Header */}
        <View
          style={[
            styles.header,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.97)',
              borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(226, 232, 240, 0.85)',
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
                style={[
                  styles.headerBackBtn,
                  {
                    backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                    borderColor: isDark ? '#334155' : '#e2e8f0',
                  },
                ]}
                accessibilityLabel="Back"
              >
                <Text style={[styles.headerBackText, { color: isDark ? '#f8fafc' : '#0a1d53' }]}>‹</Text>
              </TouchableOpacity>
            )}
            <View
              style={[
                styles.headerAvatarContainer,
                {
                  backgroundColor: isDark ? '#1e293b' : '#ffffff',
                  borderColor: isDark ? '#ea580c' : '#e2e8f0',
                },
              ]}
            >
              <AshirwadFestiveLogo size={32} shape="circle" backgroundColor="#ffffff" />
              <View style={styles.headerAvatarOnlineDot} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.headerTitleRow}>
                <Text style={[styles.headerTitle, { color: isDark ? '#f8fafc' : '#0a1d53' }]} numberOfLines={1}>
                  Ashirwad Assistant
                </Text>
                <View style={styles.aiBadge}>
                  <Text style={styles.aiBadgeText}>AI</Text>
                </View>
              </View>
              <View style={styles.headerSubtitleRow}>
                <View style={styles.liveDot} />
                <Text
                  style={[styles.headerSubtitle, { color: isDark ? '#94a3b8' : '#475569' }]}
                  numberOfLines={1}
                >
                  Authorized Distributor
                </Text>
                {activeFestival && (
                  <View
                    style={[
                      styles.headerFestivalPill,
                      {
                        backgroundColor: isDark ? 'rgba(234, 88, 12, 0.22)' : '#fef3c7',
                        borderColor: isDark ? 'rgba(251, 146, 60, 0.5)' : '#fdba74',
                      },
                    ]}
                  >
                    <Text style={styles.headerFestivalIcon}>{activeFestival.icon || '✨'}</Text>
                    <Text
                      style={[
                        styles.headerFestivalText,
                        { color: isDark ? '#fed7aa' : '#9a3412' },
                      ]}
                      numberOfLines={1}
                    >
                      {activeFestival.name}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </View>

          <View style={styles.headerRightActions}>
            {/* 1. Summarize Conversation */}
            <TouchableOpacity
              onPress={handleSummarizeConversation}
              disabled={isSummarizing || messages.length <= 1}
              style={[
                styles.headerIconBtn,
                {
                  backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                  borderColor: isDark ? '#334155' : '#e2e8f0',
                  opacity: messages.length <= 1 ? 0.4 : 1,
                },
              ]}
              accessibilityLabel="Summarize Conversation"
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            >
              {isSummarizing ? (
                <ActivityIndicator size="small" color="#ea580c" />
              ) : (
                <Text style={[styles.headerIconText, { color: isDark ? '#cbd5e1' : '#475569', fontSize: 13 }]}>📄</Text>
              )}
            </TouchableOpacity>

            {/* 2. Reset Conversation */}
            <TouchableOpacity
              onPress={handleClearChat}
              style={[
                styles.headerIconBtn,
                {
                  backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                  borderColor: isDark ? '#334155' : '#e2e8f0',
                },
              ]}
              accessibilityLabel="Reset Conversation"
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            >
              <Text style={[styles.headerIconText, { color: isDark ? '#cbd5e1' : '#475569' }]}>↻</Text>
            </TouchableOpacity>

            {/* 3. Voice Assistant Mode (with Crown badge for Standard users) */}
            <TouchableOpacity
              onPress={() => setIsVoiceModalOpen(true)}
              style={[
                styles.headerIconBtn,
                {
                  backgroundColor: isVip
                    ? (isDark ? 'rgba(2, 132, 199, 0.2)' : 'rgba(2, 132, 199, 0.08)')
                    : (isDark ? 'rgba(245, 158, 11, 0.2)' : 'rgba(245, 158, 11, 0.1)'),
                  borderColor: isVip ? 'rgba(2, 132, 199, 0.35)' : 'rgba(245, 158, 11, 0.4)',
                },
              ]}
              accessibilityLabel="Voice Assistant Mode"
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            >
              <Text style={{ fontSize: 13 }}>🎙️</Text>
              {!isVip && (
                <View style={styles.voiceCrownMiniBadge}>
                  <Text style={{ fontSize: 7 }}>👑</Text>
                </View>
              )}
            </TouchableOpacity>

            {isModal && onClose && (
              <TouchableOpacity
                onPress={onClose}
                style={[
                  styles.headerCloseBtn,
                  {
                    backgroundColor: isDark ? '#1e293b' : 'rgba(254, 226, 226, 0.65)',
                    borderColor: isDark ? '#334155' : 'rgba(252, 165, 165, 0.6)',
                  },
                ]}
                accessibilityLabel="Close Chat"
                hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
              >
                <Text style={[styles.headerCloseText, { color: isDark ? '#f8fafc' : '#dc2626' }]}>✕</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

      {/* Messages Scroll View */}
      <ScrollView
        ref={scrollRef}
        style={[styles.messagesList, { backgroundColor: isDark ? 'transparent' : 'rgba(248, 250, 252, 0.6)' }]}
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
            const cleanWishText = activeFestival?.wish
              ? String(activeFestival.wish).replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\s]+/u, '')
              : '';
            const welcomeChips = getWelcomeQuickActions();

            return (
              <View key={m.id} style={styles.welcomeCardWrapper}>
                <View style={styles.welcomeRowWithLogo}>
                  <View
                    style={[
                      styles.welcomeLeftAvatar,
                      {
                        backgroundColor: '#ffffff',
                        borderColor: '#fed7aa',
                      },
                    ]}
                  >
                    <Image
                      source={require('../../assets/ashirwad_logo_icon.png')}
                      style={styles.welcomeLeftAvatarImg}
                      resizeMode="contain"
                    />
                  </View>

                  <View
                    style={[
                      styles.welcomeCard,
                      {
                        flex: 1,
                        backgroundColor: isDark ? 'rgba(15, 23, 42, 0.90)' : '#ffffff',
                        borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(254, 215, 170, 0.9)',
                      },
                    ]}
                  >
                    {/* Top Personalized Greeting & Read Greeting Pill */}
                    <View style={styles.welcomeCardHeader}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text
                          style={[
                            styles.welcomeGreeting,
                            { color: isDark ? '#f8fafc' : '#0a1d53' },
                          ]}
                          numberOfLines={2}
                        >
                          {getTimeOfDayGreeting(cleanUserFullName)}
                        </Text>
                      </View>

                      <TouchableOpacity
                        onPress={handleToggleReadGreeting}
                        activeOpacity={0.78}
                        style={[
                          styles.readGreetingBtn,
                          isReadingGreeting
                            ? { backgroundColor: '#fef2f2', borderColor: '#fca5a5' }
                            : {
                                backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                                borderColor: isDark ? '#334155' : 'rgba(203, 213, 225, 0.85)',
                              },
                        ]}
                      >
                        <Text style={{ fontSize: 11, color: '#ea580c' }}>{isReadingGreeting ? '⏹' : '🔊'}</Text>
                        <Text
                          style={[
                            styles.readGreetingText,
                            { color: isReadingGreeting ? '#dc2626' : isDark ? '#cbd5e1' : '#475569' },
                          ]}
                        >
                          {isReadingGreeting ? 'Stop' : 'Read Greeting'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {/* Partner + Active Festival Badges Row (Matches website screenshot) */}
                    <View style={styles.welcomeBadgesRow}>
                      <View
                        style={[
                          styles.welcomeRoleBadge,
                          isVip
                            ? { backgroundColor: '#d97706', borderColor: '#fbbf24' }
                            : {
                                backgroundColor: isDark ? '#0f172a' : '#f1f5f9',
                                borderColor: isDark ? '#334155' : '#e2e8f0',
                              },
                        ]}
                      >
                        <Text
                          style={[
                            styles.welcomeRoleText,
                            { color: isVip ? '#ffffff' : isDark ? '#cbd5e1' : '#475569' },
                          ]}
                        >
                          {isVip ? '👑 VIP Partner' : '🏢 Wholesale Partner'}
                        </Text>
                      </View>

                      {activeFestival && (
                        <View
                          style={[
                            styles.welcomeFestivalBadge,
                            {
                              backgroundColor: isDark ? 'rgba(234, 88, 12, 0.22)' : '#fef3c7',
                              borderColor: isDark ? 'rgba(251, 146, 60, 0.45)' : '#fdba74',
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 11 }}>{activeFestival.icon || '✨'}</Text>
                          <Text
                            style={[
                              styles.welcomeFestivalBadgeText,
                              { color: isDark ? '#fed7aa' : '#9a3412' },
                            ]}
                          >
                            {activeFestival.name}
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* Website-Matching Structured Body + Strictly Exact-Day Festival Quote */}
                    <View style={{ gap: 8 }}>
                      <Text style={[styles.welcomeBodyText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                        Welcome to{' '}
                        <Text style={{ fontWeight: '800', color: isDark ? '#f8fafc' : '#0a1d53' }}>
                          Ashirwad Enterprises
                        </Text>{' '}
                        wholesale portal.
                      </Text>

                      {activeFestival && Boolean(cleanWishText) && (
                        <View
                          style={[
                            styles.welcomeFestivalQuoteBox,
                            {
                              backgroundColor: isDark
                                ? 'rgba(234, 88, 12, 0.14)'
                                : 'rgba(255, 247, 237, 0.85)',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.welcomeFestivalQuoteText,
                              { color: isDark ? '#fed7aa' : '#9a3412' },
                            ]}
                          >
                            ✨ {cleanWishText}
                          </Text>
                        </View>
                      )}

                      <Text style={[styles.welcomeBodyText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                        I'm your{' '}
                        <Text style={{ fontWeight: '800', color: isDark ? '#f8fafc' : '#0a1d53' }}>
                          Ashirwad Enterprises Assistant
                        </Text>
                        .
                      </Text>

                      <Text style={[styles.welcomeBodyText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                        I am here to provide you with complete solutions regarding our company, wholesale catalog, and website operations. I am always ready to assist you with any query.
                      </Text>

                      <Text
                        style={[
                          styles.welcomeQuestionPrompt,
                          { color: isDark ? '#f8fafc' : '#0a1d53' },
                        ]}
                      >
                        How can I help you today?
                      </Text>
                    </View>

                    {Boolean(welcomeChips.length > 0) && (
                      <View style={styles.welcomeChipsContainer}>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          onPress={() => handleSend('Show my account details and membership status')}
                          style={[
                            styles.welcomeChipBtn,
                            {
                              backgroundColor: isVip ? '#fef3c7' : '#fff7ed',
                              borderColor: isVip ? '#fbbf24' : '#fdba74',
                            },
                          ]}
                        >
                          <Text style={[styles.welcomeChipText, { color: '#9a3412' }]}>
                            {isVip ? '👑 My VIP Account' : '👤 Account & VIP Status'}
                          </Text>
                        </TouchableOpacity>
                        {welcomeChips.slice(0, 3).map((chip, cIdx) => (
                          <TouchableOpacity
                            key={cIdx}
                            activeOpacity={0.8}
                            onPress={() => handleSend(chip)}
                            style={[
                              styles.welcomeChipBtn,
                              {
                                backgroundColor: isDark ? '#0f172a' : '#f8fafc',
                                borderColor: isDark ? '#334155' : '#e2e8f0',
                              },
                            ]}
                          >
                            <Text style={[styles.welcomeChipText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                              💬 {chip}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>
                </View>
              </View>
            );
          }

          return (
            <View
              key={m.id}
              style={[
                styles.messageRowWrapper,
                { alignItems: isUser ? 'flex-end' : 'stretch' },
              ]}
            >
              {isUser ? (
                <>
                  <View style={[styles.messageBubble, styles.userBubble]}>
                    <Text style={[styles.messageText, { color: '#ffffff', fontWeight: '500' }]}>
                      {m.text}
                    </Text>
                  </View>
                  <Text style={[styles.timeLabel, { color: theme.textMuted }]}>
                    {m.time} <Text style={{ color: '#ea580c', fontWeight: '800' }}>✓</Text>
                  </Text>
                </>
              ) : (
                <View style={styles.welcomeRowWithLogo}>
                  <View
                    style={[
                      styles.welcomeLeftAvatar,
                      {
                        backgroundColor: '#ffffff',
                        borderColor: '#fed7aa',
                      },
                    ]}
                  >
                    <Image
                      source={require('../../assets/ashirwad_logo_icon.png')}
                      style={styles.welcomeLeftAvatarImg}
                      resizeMode="contain"
                    />
                  </View>

                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View
                      style={[
                        styles.messageBubble,
                        styles.botBubble,
                        {
                          maxWidth: '100%',
                          backgroundColor: isDark ? 'rgba(15, 23, 42, 0.92)' : '#ffffff',
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(254, 215, 170, 0.9)',
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.botCardTopHeader,
                          { borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(254, 215, 170, 0.45)' },
                        ]}
                      >
                        <Text
                          style={[styles.botSenderTitle, { color: isDark ? '#f8fafc' : '#0a1d53' }]}
                          numberOfLines={1}
                        >
                          Ashirwad Assistant
                        </Text>
                        <View style={styles.aiBadge}>
                          <Text style={styles.aiBadgeText}>AI</Text>
                        </View>
                        <View style={styles.botVerifiedDot} />
                        <View style={{ flex: 1 }} />
                        <TouchableOpacity
                          onPress={() => speakTextAloud(m.text, m.id)}
                          activeOpacity={0.75}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderRadius: 999,
                            borderWidth: 1,
                            marginRight: 6,
                            backgroundColor:
                              speakingMsgId === m.id
                                ? '#fef2f2'
                                : isDark
                                  ? '#1e293b'
                                  : '#f8fafc',
                            borderColor:
                              speakingMsgId === m.id
                                ? '#fca5a5'
                                : isDark
                                  ? '#334155'
                                  : 'rgba(203, 213, 225, 0.85)',
                          }}
                        >
                          <Text style={{ fontSize: 10.5, color: speakingMsgId === m.id ? '#dc2626' : '#ea580c' }}>
                            {speakingMsgId === m.id ? '⏹' : '🔊'}
                          </Text>
                          <Text
                            style={{
                              fontSize: 10,
                              fontWeight: '700',
                              color: speakingMsgId === m.id ? '#dc2626' : isDark ? '#cbd5e1' : '#475569',
                            }}
                          >
                            {speakingMsgId === m.id ? 'Stop' : 'Speak'}
                          </Text>
                        </TouchableOpacity>
                        <Text style={[styles.botHeaderTime, { color: theme.textMuted }]}>{m.time}</Text>
                      </View>

                      {/* Formatted Message Content */}
                      {renderFormattedMessage(m.text)}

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
                              backgroundColor: isDark ? '#0f172a' : '#f8fafc',
                              borderColor: isComingSoon ? '#fdba74' : isDark ? '#334155' : '#e2e8f0',
                            },
                          ]}
                        >
                          <View style={styles.productCardTopRow}>
                            {Boolean(prod.image_url) && (
                              <View style={[styles.productThumbBox, { borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
                                <Image
                                  source={{ uri: prod.image_url }}
                                  style={styles.productThumbImg}
                                  resizeMode="contain"
                                />
                              </View>
                            )}
                            <View style={{ flex: 1, minWidth: 0 }}>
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
                            </View>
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
                  // For standard non-premium users, show Razorpay VIP upgrade card when asking about premium/upgrading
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
                        Supercharge your Ashirwad wholesale business with exclusive VIP privileges:
                      </Text>

                      <View style={styles.upgradeBenefitsList}>
                        <Text style={styles.upgradeBenefitItem}>✓ <Text style={{ fontWeight: '800' }}>5 Free Express Deliveries</Text> loaded every 4 months (15/yr, saves ₹7,500)</Text>
                        <Text style={styles.upgradeBenefitItem}>✓ <Text style={{ fontWeight: '800' }}>24/7 AI Voice Chat Assistant</Text> hands-free ordering & tracking</Text>
                        <Text style={styles.upgradeBenefitItem}>✓ <Text style={{ fontWeight: '800' }}>24-Hour Early Access</Text> to promotional allocations</Text>
                        <Text style={styles.upgradeBenefitItem}>✓ <Text style={{ fontWeight: '800' }}>VIP Priority Logistics</Text> & minimum cancellation rates</Text>
                        <Text style={styles.upgradeBenefitItem}>✓ <Text style={{ fontWeight: '800' }}>Official Scannable QR Pass</Text> & Instant GST Invoices</Text>
                      </View>

                      <TouchableOpacity
                        activeOpacity={0.85}
                        disabled={upgradingPremium}
                        onPress={handleBuyPremiumWithRazorpay}
                        style={[styles.upgradeActionBtn, upgradingPremium && { opacity: 0.7 }]}
                      >
                        <Text style={styles.upgradeActionBtnText}>
                          {upgradingPremium ? '⏳ Opening Razorpay...' : '👑 Buy VIP Premium via Razorpay (₹999/yr)'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )
                )}

                {/* 4.5 Account Details Card (Shows Premium VIP Details OR Standard Account + Razorpay Upgrade) */}
                {Boolean(m.isProfileQuery && m.profileData) && (
                  <View
                    style={[
                      styles.accountSummaryCard,
                      m.profileData!.isPremium ? styles.accountSummaryVipCard : styles.accountSummaryStdCard,
                    ]}
                  >
                    <View style={styles.accountSummaryHeader}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                        <Text style={{ fontSize: 16 }}>{m.profileData!.isPremium ? '👑' : '🏢'}</Text>
                        <Text
                          style={[
                            styles.accountSummaryTitle,
                            { color: m.profileData!.isPremium ? '#92400e' : '#0a1d53' },
                          ]}
                          numberOfLines={1}
                        >
                          {m.profileData!.isPremium ? 'VIP PREMIUM ACCOUNT' : 'STANDARD ACCOUNT'}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.accountTierPill,
                          {
                            backgroundColor: m.profileData!.isPremium ? '#f59e0b' : '#e2e8f0',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.accountTierPillText,
                            { color: m.profileData!.isPremium ? '#ffffff' : '#475569' },
                          ]}
                        >
                          {m.profileData!.isPremium ? 'ACTIVE VIP' : 'STANDARD'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.accountSummaryGrid}>
                      <View style={styles.accountSummaryCell}>
                        <Text style={styles.accountCellLabel}>Holder</Text>
                        <Text style={styles.accountCellVal} numberOfLines={1}>
                          {m.profileData!.fullName || cleanUserFullName}
                        </Text>
                      </View>
                      <View style={styles.accountSummaryCell}>
                        <Text style={styles.accountCellLabel}>Account UID</Text>
                        <Text style={styles.accountCellVal}>{m.profileData!.accountUid || 'ASH-PARTNER'}</Text>
                      </View>
                      <View style={styles.accountSummaryCell}>
                        <Text style={styles.accountCellLabel}>Wallet Balance</Text>
                        <Text style={[styles.accountCellVal, { color: '#059669' }]}>
                          ₹{Number(m.profileData!.walletBalance || 0).toLocaleString('en-IN')}
                        </Text>
                      </View>
                      <View style={styles.accountSummaryCell}>
                        <Text style={styles.accountCellLabel}>Orders Placed</Text>
                        <Text style={styles.accountCellVal}>{m.profileData!.totalOrders ?? 0} Orders</Text>
                      </View>
                      {m.profileData!.isPremium && m.premiumData && (
                        <>
                          <View style={styles.accountSummaryCell}>
                            <Text style={styles.accountCellLabel}>⚡ Express Left</Text>
                            <Text style={[styles.accountCellVal, { color: '#ea580c' }]}>
                              {m.premiumData.remainingDeliveries ?? 5} / 5 Free
                            </Text>
                          </View>
                          <View style={styles.accountSummaryCell}>
                            <Text style={styles.accountCellLabel}>Annual Validity</Text>
                            <Text style={styles.accountCellVal}>{m.premiumData.renewalDate || '365 Days'}</Text>
                          </View>
                        </>
                      )}
                    </View>

                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {m.profileData!.isPremium ? (
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => {
                            if (onClose) onClose();
                            navigation.navigate('PremiumDashboard');
                          }}
                          style={[styles.vipOpenPortalBtn, { flex: 1 }]}
                        >
                          <Text style={styles.vipOpenPortalBtnText}>🏆 Manage VIP Portal ➔</Text>
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          activeOpacity={0.85}
                          disabled={upgradingPremium}
                          onPress={handleBuyPremiumWithRazorpay}
                          style={[styles.upgradeActionBtn, { flex: 1 }]}
                        >
                          <Text style={styles.upgradeActionBtnText}>
                            {upgradingPremium ? '⏳ Launching Razorpay...' : '👑 Buy Premium (₹999 via Razorpay)'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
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
                    </View>

                    {/* Dynamic Contextual Smart Follow-Ups */}
                    {Boolean(m.followUps && m.followUps.length > 0 && idx === messages.length - 1) && (
                      <View style={[styles.followUpsContainer, { paddingLeft: 0, marginTop: 9 }]}>
                        <Text style={[styles.followUpsTitle, { color: isDark ? '#fdba74' : '#9a3412' }]}>
                          Suggested follow-ups
                        </Text>
                        <View style={styles.followUpsWrap}>
                          {m.followUps!.slice(0, 3).map((fText, fIdx) => (
                            <TouchableOpacity
                              key={fIdx}
                              activeOpacity={0.8}
                              onPress={() => handleSend(fText)}
                              style={[
                                styles.followUpPill,
                                {
                                  backgroundColor: isDark ? '#1e293b' : '#fff7ed',
                                  borderColor: isDark ? '#334155' : '#fed7aa',
                                },
                              ]}
                            >
                              <Text style={[styles.followUpPillText, { color: isDark ? '#fdba74' : '#9a3412' }]}>
                                💬 {fText}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    )}
                  </View>
                </View>
              )}
            </View>
          );
        })}

        {/* High-Tech Animated Typing Indicator (Synced with Welcome Card layout) */}
        {sending && (
          <View style={[styles.welcomeRowWithLogo, { marginTop: 4, marginBottom: 10 }]}>
            <View
              style={[
                styles.welcomeLeftAvatar,
                { backgroundColor: '#ffffff', borderColor: '#fed7aa' },
              ]}
            >
              <Image
                source={require('../../assets/ashirwad_logo_icon.png')}
                style={styles.welcomeLeftAvatarImg}
                resizeMode="contain"
              />
            </View>
            <View
              style={[
                styles.typingCard,
                {
                  flex: 1,
                  backgroundColor: isDark ? '#131c31' : '#ffffff',
                  borderColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(254, 215, 170, 0.9)',
                  borderWidth: 1.5,
                  borderRadius: 18,
                },
              ]}
            >
              <View style={styles.typingLogoContainer}>
                <Animated.View
                  style={[
                    styles.typingAuraRing,
                    { borderColor: '#ea580c', transform: [{ rotate: spin }] },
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
                  <Text style={[styles.typingTitle, { color: isDark ? '#fdba74' : '#0a1d53' }]}>
                    Ashirwad Assistant is analyzing
                  </Text>
                  <View style={styles.typingDotsRow}>
                    <View style={[styles.typingDot, { backgroundColor: '#ea580c' }]} />
                    <View style={[styles.typingDot, { backgroundColor: '#f59e0b' }]} />
                    <View style={[styles.typingDot, { backgroundColor: '#10b981' }]} />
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

      {/* Bottom Input Dock (Warm Cream Pill + Mic + Send) */}
      <View
        style={[
          styles.inputBar,
          {
            backgroundColor: isDark ? 'rgba(15, 23, 42, 0.96)' : '#ffffff',
            borderTopColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(226, 232, 240, 0.85)',
          },
        ]}
      >
        <View style={styles.inputInnerWrapper}>
          <TextInput
            placeholder={isListeningComposer ? 'Listening... speak your question' : 'Ask about chips, drinks, order ID, tickets...'}
            placeholderTextColor={isListeningComposer ? '#dc2626' : isDark ? '#64748b' : '#94a3b8'}
            value={inputText}
            onChangeText={setInputText}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            onSubmitEditing={() => handleSend()}
            returnKeyType="send"
            style={[
              styles.textInputField,
              {
                backgroundColor: isDark ? '#1e293b' : '#ffffff',
                color: isDark ? '#f8fafc' : '#0f172a',
                borderColor: isListeningComposer ? '#ef4444' : inputFocused ? '#ea580c' : (isDark ? '#475569' : '#fed7aa'),
              },
            ]}
          />

          {/* Real-Time Voice Dictation Mic Squircle */}
          <TouchableOpacity
            onPress={handleToggleComposerMic}
            style={[
              styles.composerSquircleBtn,
              {
                backgroundColor: isListeningComposer ? '#fee2e2' : isDark ? '#1e293b' : '#f8fafc',
                borderColor: isListeningComposer ? '#ef4444' : isDark ? '#334155' : '#e2e8f0',
              },
            ]}
            activeOpacity={0.75}
            accessibilityLabel={isListeningComposer ? 'Stop Voice Listening' : 'Speak Your Question'}
          >
            <Text style={{ fontSize: 15, color: isListeningComposer ? '#ef4444' : undefined }}>
              {isListeningComposer ? '⏹' : '🎙️'}
            </Text>
          </TouchableOpacity>

          {/* Elevated Orange Send Squircle */}
          <TouchableOpacity
            onPress={() => handleSend()}
            disabled={sending || !inputText.trim()}
            style={[
              styles.sendIconButton,
              {
                backgroundColor: sending || !inputText.trim()
                  ? (isDark ? '#1e293b' : '#f8fafc')
                  : '#ea580c',
                borderColor: sending || !inputText.trim()
                  ? (isDark ? '#334155' : '#e2e8f0')
                  : '#ea580c',
              },
            ]}
            accessibilityLabel="Send Message"
          >
            <Text
              style={[
                styles.sendIconText,
                { color: sending || !inputText.trim() ? '#94a3b8' : '#ffffff' },
              ]}
            >
              ➤
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Voice Chat Assistant / Exclusive Premium Privilege Modal (Exact Website Parity) */}
      <Modal
        visible={isVoiceModalOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => {
          stopVoiceCapture();
          stopSpeechPlayback();
          setIsVoiceModalOpen(false);
        }}
      >
        <SafeAreaView
          style={[
            styles.voiceModalSafe,
            { backgroundColor: isDark ? '#0b1220' : '#ffffff' },
            isAndroid && {
              paddingTop: androidInsets.top,
              paddingBottom: androidInsets.bottom,
            },
          ]}
        >
          {/* Voice Modal Header */}
          <View
            style={[
              styles.voiceModalHeader,
              { borderBottomColor: isDark ? '#1e293b' : '#e2e8f0' },
            ]}
          >
            <TouchableOpacity
              onPress={() => {
                stopVoiceCapture();
                stopSpeechPlayback();
                setIsVoiceModalOpen(false);
              }}
              style={[styles.headerBackBtn, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0' }]}
            >
              <Text style={[styles.headerBackText, { color: isDark ? '#f8fafc' : '#0a1d53' }]}>←</Text>
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
              <View style={[styles.headerAvatarContainer, { width: 34, height: 34, borderRadius: 17, borderColor: '#e2e8f0' }]}>
                <AshirwadFestiveLogo size={26} shape="circle" backgroundColor="#ffffff" />
                <View style={styles.headerAvatarOnlineDot} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Text style={[styles.headerTitle, { fontSize: 14, color: isDark ? '#f8fafc' : '#0a1d53' }]} numberOfLines={1}>
                    Ashirwad Assistant
                  </Text>
                  <View style={styles.aiBadge}>
                    <Text style={styles.aiBadgeText}>AI</Text>
                  </View>
                </View>
                <Text style={{ fontSize: 11, color: '#64748b', fontWeight: '600' }} numberOfLines={1}>
                  {isVip ? '🎙️ 24/7 AI Voice Mode Active • Authorized Distributor' : '👑 Exclusive to Premium Account Holders • Authorized Distributor'}
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {isVip && (
                <>
                  <TouchableOpacity
                    onPress={() => {
                      setIsHandsFreeLoop((prev) => {
                        const next = !prev;
                        if (!next && handsFreeResumeTimerRef.current) {
                          clearTimeout(handsFreeResumeTimerRef.current);
                          handsFreeResumeTimerRef.current = null;
                        }
                        return next;
                      });
                    }}
                    style={[
                      styles.headerCloseBtn,
                      {
                        width: 'auto',
                        paddingHorizontal: 8,
                        backgroundColor: isHandsFreeLoop ? '#ecfdf5' : '#f8fafc',
                        borderColor: isHandsFreeLoop ? '#6ee7b7' : '#e2e8f0',
                      },
                    ]}
                    accessibilityLabel="Toggle Hands-Free Auto-Listen"
                  >
                    <Text
                      style={{
                        fontSize: 10.5,
                        fontWeight: '800',
                        color: isHandsFreeLoop ? '#059669' : '#64748b',
                      }}
                    >
                      {isHandsFreeLoop ? '🔄 Auto' : '✋ Tap'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => {
                      if (!isVoiceMuted) stopSpeechPlayback();
                      setIsVoiceMuted((prev) => !prev);
                    }}
                    style={[
                      styles.headerCloseBtn,
                      {
                        backgroundColor: isVoiceMuted ? '#fef2f2' : '#fff7ed',
                        borderColor: isVoiceMuted ? '#fca5a5' : '#fdba74',
                      },
                    ]}
                    accessibilityLabel={isVoiceMuted ? 'Unmute Voice Output' : 'Mute Voice Output'}
                  >
                    <Text style={{ fontSize: 13 }}>{isVoiceMuted ? '🔇' : '🔊'}</Text>
                  </TouchableOpacity>
                </>
              )}

              <TouchableOpacity
                onPress={() => {
                  stopVoiceCapture();
                  stopSpeechPlayback();
                  setIsVoiceModalOpen(false);
                  if (onClose) onClose();
                }}
                style={[styles.headerCloseBtn, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0' }]}
              >
                <Text style={[styles.headerCloseText, { color: isDark ? '#f8fafc' : '#475569' }]}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>

          {!isVip ? (
            /* Exact Match of Reference Image 2: Exclusive to Premium Account Holders Gate */
            <ScrollView contentContainerStyle={styles.voiceGateContainer}>
              <View style={styles.voicePrivilegePill}>
                <Text style={styles.voicePrivilegePillText}>👑 PREMIUM ACCOUNT PRIVILEGE</Text>
              </View>

              <Text style={[styles.voiceGateTitle, { color: isDark ? '#f8fafc' : '#0a1d53' }]}>
                Exclusive to Premium Account Holders
              </Text>

              <Text style={[styles.voiceGateSubtitle, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                The <Text style={{ fontWeight: '800' }}>24/7 AI Voice Chat Assistant</Text> is an exclusive privilege reserved for verified{' '}
                <Text style={{ fontWeight: '800' }}>Premium B2B Account Holders</Text>. Upgrade your account today to unlock hands-free real-time voice ordering and live telemetry.
              </Text>

              <View
                style={[
                  styles.voiceGateFeatureBox,
                  {
                    backgroundColor: isDark ? '#1e293b' : '#fffdf8',
                    borderColor: isDark ? '#475569' : '#fed7aa',
                  },
                ]}
              >
                <View style={styles.voiceFeatureRow}>
                  <Text style={styles.voiceFeatureIcon}>🎙️</Text>
                  <Text style={[styles.voiceFeatureText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                    <Text style={{ fontWeight: '800', color: isDark ? '#f8fafc' : '#0f172a' }}>Hands-Free Voice Orders:</Text> Speak naturally to query stock & dispatches
                  </Text>
                </View>
                <View style={styles.voiceFeatureRow}>
                  <Text style={styles.voiceFeatureIcon}>⚡</Text>
                  <Text style={[styles.voiceFeatureText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                    <Text style={{ fontWeight: '800', color: isDark ? '#f8fafc' : '#0f172a' }}>Real-Time Neural Speech:</Text> Spoken audio answers without typing
                  </Text>
                </View>
                <View style={styles.voiceFeatureRow}>
                  <Text style={styles.voiceFeatureIcon}>🚚</Text>
                  <Text style={[styles.voiceFeatureText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                    <Text style={{ fontWeight: '800', color: isDark ? '#f8fafc' : '#0f172a' }}>5 Free Express Shipments:</Text> Loaded automatically every 4 months
                  </Text>
                </View>
                <View style={styles.voiceFeatureRow}>
                  <Text style={styles.voiceFeatureIcon}>🏷️</Text>
                  <Text style={[styles.voiceFeatureText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                    <Text style={{ fontWeight: '800', color: isDark ? '#f8fafc' : '#0f172a' }}>Automatic Wholesale Offers:</Text> VIP checkout slab discounts
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                disabled={upgradingPremium}
                onPress={handleBuyPremiumWithRazorpay}
                style={styles.voiceUpgradePrimaryBtn}
              >
                <Text style={styles.voiceUpgradePrimaryBtnText}>
                  {upgradingPremium ? '⏳ Opening Razorpay...' : '👑 Upgrade to Premium Account'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setIsVoiceModalOpen(false)}
                style={[
                  styles.voiceContinueStdBtn,
                  {
                    backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                    borderColor: isDark ? '#334155' : '#e2e8f0',
                  },
                ]}
              >
                <Text style={[styles.voiceContinueStdBtnText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                  💬 Continue with Standard Text Chat
                </Text>
              </TouchableOpacity>
            </ScrollView>
          ) : (
            /* VIP Active AI Voice Console (Hands-Free Auto-Search on Pause + Live Audio Equalizer + Interactive Cards) */
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
              <ScrollView contentContainerStyle={styles.voiceConsoleBody} showsVerticalScrollIndicator={false}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleToggleVoiceModalMic}
                  style={[
                    styles.voiceOrbWrap,
                    isListeningVoiceModal && {
                      borderColor: '#ef4444',
                      backgroundColor: '#fef2f2',
                      borderWidth: 3,
                      transform: [{ scale: 1 + micAudioLevel * 0.14 }],
                    },
                    Boolean(speakingMsgId && speakingMsgId.startsWith('voice_')) && {
                      borderColor: '#ea580c',
                      backgroundColor: '#fff7ed',
                      borderWidth: 3,
                    },
                  ]}
                >
                  <AshirwadFestiveLogo size={78} shape="circle" backgroundColor="#ffffff" />
                </TouchableOpacity>

                {/* Live Audio Waveform Equalizer (Reactive to real voice dB / AI Speech) */}
                {(isListeningVoiceModal || Boolean(speakingMsgId && speakingMsgId.startsWith('voice_'))) && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 22 }}>
                    {[0.45, 0.75, 1, 0.85, 1, 0.7, 0.5].map((mult, bIdx) => {
                      const activeAmp = isListeningVoiceModal ? Math.max(0.25, micAudioLevel) : 0.78;
                      const barH = Math.round(6 + 16 * mult * activeAmp);
                      return (
                        <View
                          key={bIdx}
                          style={{
                            width: 4,
                            height: barH,
                            borderRadius: 2,
                            backgroundColor: isListeningVoiceModal ? '#ef4444' : '#ea580c',
                          }}
                        />
                      );
                    })}
                  </View>
                )}

                <Text
                  style={[
                    styles.voiceConsoleHeadline,
                    {
                      color: isListeningVoiceModal
                        ? '#dc2626'
                        : speakingMsgId
                          ? '#ea580c'
                          : isDark
                            ? '#f8fafc'
                            : '#0a1d53',
                    },
                  ]}
                >
                  {isListeningVoiceModal
                    ? '🎙️ Listening... Auto-searches when you stop speaking'
                    : voiceLoading
                      ? '⏳ Finding your live wholesale answer...'
                      : speakingMsgId
                        ? '🔊 Speaking answer... (Tap seal anytime to ask next)'
                        : `Namaste ${cleanUserFullName}! Tap seal to speak`}
                </Text>

                {Boolean(voiceSpokenQuestion) && (
                  <View
                    style={{
                      alignSelf: 'stretch',
                      backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                      borderRadius: 12,
                      paddingHorizontal: 13,
                      paddingVertical: 9,
                      borderWidth: 1,
                      borderColor: isListeningVoiceModal ? '#fca5a5' : isDark ? '#334155' : '#e2e8f0',
                    }}
                  >
                    <Text style={{ fontSize: 10, fontWeight: '800', color: isListeningVoiceModal ? '#dc2626' : '#64748b', marginBottom: 2 }}>
                      {isListeningVoiceModal ? 'LIVE SPEECH PREVIEW (AUTO-SENDS ON PAUSE)' : 'YOUR QUESTION'}
                    </Text>
                    <Text style={{ fontSize: 13.5, fontWeight: '700', color: isDark ? '#f8fafc' : '#0a1d53' }}>
                      “{voiceSpokenQuestion}”
                    </Text>
                  </View>
                )}

                {Boolean(voiceBotMsg?.text || voiceReplyText) && (
                  <View
                    style={[
                      styles.voiceReplyCard,
                      {
                        backgroundColor: isDark ? '#1e293b' : '#fffdf8',
                        borderColor: isDark ? '#475569' : '#fed7aa',
                      },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                      <Text style={{ fontSize: 10.5, fontWeight: '900', color: '#ea580c', letterSpacing: 0.4 }}>
                        ASHIRWAD AI RESPONSE
                      </Text>
                      <TouchableOpacity
                        onPress={() =>
                          speakTextAloud(
                            voiceBotMsg?.text || voiceReplyText,
                            `voice_${voiceBotMsg?.id || 'reply'}`
                          )
                        }
                        style={{
                          paddingHorizontal: 9,
                          paddingVertical: 4,
                          borderRadius: 999,
                          backgroundColor: speakingMsgId ? '#fef2f2' : '#fff7ed',
                          borderWidth: 1,
                          borderColor: speakingMsgId ? '#fca5a5' : '#fdba74',
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '800', color: speakingMsgId ? '#dc2626' : '#9a3412' }}>
                          {speakingMsgId ? '⏹ Stop Voice' : '🔊 Replay Voice'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {voiceBotMsg?.text ? (
                      renderFormattedMessage(voiceBotMsg.text)
                    ) : (
                      <Text style={[styles.voiceReplyCardText, { color: isDark ? '#f1f5f9' : '#1e293b' }]}>
                        {voiceReplyText}
                      </Text>
                    )}

                    {/* Interactive Product Cards directly inside Voice Mode */}
                    {Boolean(voiceBotMsg?.products && voiceBotMsg.products.length > 0) && (
                      <View style={[styles.productsGrid, { marginTop: 10 }]}>
                        {voiceBotMsg!.products!.slice(0, 2).map((prod) => {
                          const qty = productQuantities[prod.id] || 1;
                          const isAdded = addedProductIds[prod.id];
                          return (
                            <View
                              key={prod.id}
                              style={[
                                styles.productCard,
                                { backgroundColor: isDark ? '#0f172a' : '#ffffff', borderColor: '#e2e8f0' },
                              ]}
                            >
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                <Text style={[styles.productName, { flex: 1, color: isDark ? '#f8fafc' : '#0f172a' }]} numberOfLines={1}>
                                  {prod.name}
                                </Text>
                                <Text style={styles.wholesalePrice}>₹{prod.price}</Text>
                              </View>
                              <View style={styles.productActionRow}>
                                <View style={styles.stepperContainer}>
                                  <TouchableOpacity onPress={() => handleProductQuantity(prod.id, -1, prod.stock ?? 999)} style={styles.stepperBtn}>
                                    <Text style={styles.stepperBtnText}>−</Text>
                                  </TouchableOpacity>
                                  <Text style={styles.stepperQtyText}>{qty}</Text>
                                  <TouchableOpacity onPress={() => handleProductQuantity(prod.id, 1, prod.stock ?? 999)} style={styles.stepperBtn}>
                                    <Text style={styles.stepperBtnText}>+</Text>
                                  </TouchableOpacity>
                                </View>
                                <TouchableOpacity
                                  onPress={() => handleAddProductToCart(prod)}
                                  style={[styles.addToCartBtn, isAdded && styles.addToCartBtnSuccess]}
                                >
                                  <Text style={styles.addToCartBtnText}>{isAdded ? '✓ Added' : '🛒 Add'}</Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    )}

                    {Boolean(voiceBotMsg?.orders?.length) && (
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => {
                          stopVoiceCapture();
                          stopSpeechPlayback();
                          setIsVoiceModalOpen(false);
                          if (onClose) onClose();
                          navigation.navigate('TrackOrder', { orderId: voiceBotMsg!.orders![0].id });
                        }}
                        style={[styles.trackShipmentBtn, { marginTop: 10 }]}
                      >
                        <Text style={styles.trackShipmentBtnText}>🚚 Open Live Tracking ➔</Text>
                      </TouchableOpacity>
                    )}

                    {Boolean(voiceBotMsg?.navRoutes?.length) && (
                      <View style={[styles.navButtonsRow, { marginTop: 10 }]}>
                        {voiceBotMsg!.navRoutes!.slice(0, 2).map((rt, rIdx) => (
                          <TouchableOpacity
                            key={rIdx}
                            onPress={() => {
                              stopVoiceCapture();
                              stopSpeechPlayback();
                              setIsVoiceModalOpen(false);
                              handleNavigate(rt.url);
                            }}
                            style={styles.navRouteBtn}
                          >
                            <Text style={styles.navRouteBtnText}>{rt.label} ➔</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}

                    {Boolean(voiceBotMsg?.followUps?.length) && (
                      <View style={{ marginTop: 10, gap: 6 }}>
                        <Text style={{ fontSize: 10, fontWeight: '800', color: '#9a3412', textTransform: 'uppercase' }}>
                          Next Questions
                        </Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {voiceBotMsg!.followUps!.slice(0, 2).map((fq, fIdx) => (
                            <TouchableOpacity
                              key={fIdx}
                              onPress={() => handleVoicePromptSubmit(fq)}
                              style={[styles.voiceChipBtn, { backgroundColor: '#ffffff', borderColor: '#fdba74', paddingVertical: 5 }]}
                            >
                              <Text style={{ fontSize: 11, fontWeight: '700', color: '#9a3412' }}>💬 {fq}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    )}
                  </View>
                )}

                {voiceTurns.length > 1 && (
                  <View style={{ alignSelf: 'stretch', gap: 6 }}>
                    <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>
                      Recent Voice Queries
                    </Text>
                    {voiceTurns.slice(1, 4).map((turn) => (
                      <TouchableOpacity
                        key={turn.id}
                        activeOpacity={0.8}
                        onPress={() => {
                          setVoiceSpokenQuestion(turn.question);
                          setVoiceBotMsg(turn.replyMsg);
                          setVoiceReplyText(prepareTextForSpeech(turn.replyMsg.text));
                        }}
                        style={{
                          backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                          borderRadius: 10,
                          paddingHorizontal: 11,
                          paddingVertical: 8,
                          borderWidth: 1,
                          borderColor: isDark ? '#334155' : '#e2e8f0',
                        }}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: isDark ? '#f8fafc' : '#0a1d53' }} numberOfLines={1}>
                          “{turn.question}”
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                <View style={styles.voiceQuickChipsWrap}>
                  {[
                    { icon: '📦', label: 'Track Order', query: 'Where is my latest order?' },
                    { icon: '📊', label: 'Check Stock', query: 'Check warehouse inventory and Pepsi stock' },
                    { icon: '💰', label: 'Wholesale Offers', query: 'What offers and slab discounts are available?' },
                    { icon: '📄', label: 'GST Invoices', query: 'Show invoice for my latest order' },
                    { icon: '👤', label: 'Account Status', query: 'Show my account details and VIP status' },
                    { icon: '🏢', label: 'About Hub', query: 'What is Ashirwad Enterprises?' },
                  ].map((chip) => (
                    <TouchableOpacity
                      key={chip.label}
                      activeOpacity={0.8}
                      onPress={() => handleVoicePromptSubmit(chip.query)}
                      style={[
                        styles.voiceChipBtn,
                        { backgroundColor: isDark ? '#1e293b' : '#fff7ed', borderColor: '#fed7aa' },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#fdba74' : '#9a3412' }}>
                        {chip.icon} {chip.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              <View
                style={[
                  styles.inputBar,
                  { backgroundColor: isDark ? '#0f172a' : '#ffffff', borderTopColor: isDark ? '#1e293b' : '#e2e8f0' },
                ]}
              >
                <View style={styles.inputInnerWrapper}>
                  <TextInput
                    placeholder={isListeningVoiceModal ? 'Listening... speak now' : 'Ask or type any question in Voice Mode...'}
                    placeholderTextColor={isListeningVoiceModal ? '#dc2626' : '#94a3b8'}
                    value={voicePromptInput}
                    onChangeText={setVoicePromptInput}
                    onSubmitEditing={() => handleVoicePromptSubmit()}
                    returnKeyType="send"
                    style={[
                      styles.textInputField,
                      {
                        backgroundColor: isDark ? '#1e293b' : '#ffffff',
                        color: isDark ? '#f8fafc' : '#0f172a',
                        borderColor: isListeningVoiceModal ? '#ef4444' : '#fed7aa',
                      },
                    ]}
                  />
                  <TouchableOpacity
                    onPress={handleToggleVoiceModalMic}
                    style={[
                      styles.composerSquircleBtn,
                      {
                        backgroundColor: isListeningVoiceModal ? '#fee2e2' : '#f8fafc',
                        borderColor: isListeningVoiceModal ? '#ef4444' : '#e2e8f0',
                      },
                    ]}
                    accessibilityLabel={isListeningVoiceModal ? 'Stop Listening' : 'Speak Question'}
                  >
                    <Text style={{ fontSize: 15, color: isListeningVoiceModal ? '#dc2626' : undefined }}>
                      {isListeningVoiceModal ? '⏹' : '🎙️'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={voiceLoading || !voicePromptInput.trim()}
                    onPress={() => handleVoicePromptSubmit()}
                    style={[
                      styles.sendIconButton,
                      {
                        backgroundColor: voiceLoading || !voicePromptInput.trim() ? '#f1f5f9' : '#ea580c',
                        borderColor: voiceLoading || !voicePromptInput.trim() ? '#e2e8f0' : '#ea580c',
                      },
                    ]}
                  >
                    <Text style={{ color: voiceLoading || !voicePromptInput.trim() ? '#94a3b8' : '#ffffff', fontWeight: '900', fontSize: 16 }}>
                      ➤
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </KeyboardAvoidingView>
          )}
        </SafeAreaView>
      </Modal>

      {/* Razorpay Payment Gateway Modal for Buying VIP Premium directly in Chatbot */}
      <AshirwadRazorpayModal
        visible={showRazorpayModal}
        options={razorpayOptions}
        onSuccess={handleRazorpaySuccess}
        onError={handleRazorpayError}
        onDismiss={() => setShowRazorpayModal(false)}
      />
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
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
    borderWidth: 1,
  },
  headerBackText: {
    fontSize: 21,
    fontWeight: '700',
    marginTop: -2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headerAvatarContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
    position: 'relative',
    flexShrink: 0,
  },
  headerAvatarOnlineDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: '#10b981',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  headerAvatarLogo: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  aiBadge: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  aiBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  headerSubtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
    flexWrap: 'wrap',
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10b981',
  },
  headerSubtitle: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  headerFestivalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    borderWidth: 1,
  },
  headerFestivalIcon: {
    fontSize: 10,
  },
  headerFestivalText: {
    fontSize: 10,
    fontWeight: '800',
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  headerIconBtn: {
    width: 31,
    height: 31,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  voiceCrownMiniBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#f59e0b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconText: {
    fontSize: 15,
    fontWeight: '800',
  },
  headerCloseBtn: {
    width: 31,
    height: 31,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCloseText: {
    fontSize: 13,
    fontWeight: '800',
  },
  messagesList: {
    flex: 1,
  },
  messagesContent: {
    padding: 12,
    paddingBottom: 24,
  },
  welcomeCardWrapper: {
    marginBottom: 16,
  },
  welcomeRowWithLogo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  welcomeLeftAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    flexShrink: 0,
  },
  welcomeLeftAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  welcomeCardAvatar: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    flexShrink: 0,
  },
  welcomeCardAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  welcomeCard: {
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 14,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  welcomeCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  welcomeGreeting: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    lineHeight: 20,
  },
  readGreetingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  readGreetingText: {
    fontSize: 11,
    fontWeight: '700',
  },
  welcomeBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  welcomeRoleBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 8,
    borderWidth: 1,
  },
  welcomeRoleText: {
    fontSize: 11,
    fontWeight: '800',
  },
  welcomeFestivalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 8,
    borderWidth: 1,
  },
  welcomeFestivalBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  welcomeBodyText: {
    fontSize: 13.5,
    lineHeight: 19.5,
  },
  welcomeFestivalQuoteBox: {
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderLeftWidth: 3,
    borderLeftColor: '#ea580c',
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
  },
  welcomeFestivalQuoteText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '700',
  },
  welcomeQuestionPrompt: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
  },
  welcomeChipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 14,
  },
  welcomeChipBtn: {
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  welcomeChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  messageRowWrapper: {
    marginBottom: 14,
    width: '100%',
  },
  botCardTopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingBottom: 8,
    marginBottom: 8,
    borderBottomWidth: 1,
  },
  botSenderTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  botVerifiedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10b981',
  },
  botHeaderTime: {
    fontSize: 10,
    fontWeight: '600',
  },
  botMiniAvatar: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  botMiniAvatarImg: {
    width: '100%',
    height: '100%',
  },
  messageBubble: {
    maxWidth: '88%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  userBubble: {
    backgroundColor: '#0a1d53',
    borderWidth: 1,
    borderColor: 'rgba(254, 215, 170, 0.45)',
    borderBottomRightRadius: 4,
    shadowColor: '#0a1d53',
    shadowOpacity: 0.16,
  },
  botBubble: {
    borderTopLeftRadius: 6,
    borderBottomLeftRadius: 18,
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
    borderRadius: 16,
    borderWidth: 1.2,
    padding: 11,
  },
  productCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  productThumbBox: {
    width: 54,
    height: 54,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    flexShrink: 0,
  },
  productThumbImg: {
    width: '100%',
    height: '100%',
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
    marginTop: 7,
    paddingLeft: 4,
    gap: 5,
  },
  followUpsTitle: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  followUpsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  followUpPill: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  followUpPillText: {
    fontSize: 11.5,
    fontWeight: '700',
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
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1.2,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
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
    borderWidth: 1.8,
    borderColor: '#2563eb',
    borderStyle: 'dashed',
  },
  typingLogoImg: {
    width: 24,
    height: 24,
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
    fontSize: 12.5,
    fontWeight: '800',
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
    fontSize: 10.5,
    fontWeight: '600',
    color: '#64748b',
  },
  inputBar: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 12 : 18,
    borderTopWidth: 1,
  },
  inputInnerWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  composerSquircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInputField: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    fontSize: 13,
  },
  voiceIconButton: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendIconButton: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendIconText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
  },
  accountSummaryCard: {
    marginTop: 10,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 13,
    gap: 10,
  },
  accountSummaryVipCard: {
    backgroundColor: '#fffdf7',
    borderColor: '#fde047',
  },
  accountSummaryStdCard: {
    backgroundColor: '#f8fafc',
    borderColor: '#cbd5e1',
  },
  accountSummaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  accountSummaryTitle: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  accountTierPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  accountTierPillText: {
    fontSize: 9.5,
    fontWeight: '900',
  },
  accountSummaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#ffffff',
    borderRadius: 11,
    padding: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  accountSummaryCell: {
    width: '50%',
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  accountCellLabel: {
    fontSize: 9.5,
    color: '#64748b',
    fontWeight: '700',
  },
  accountCellVal: {
    fontSize: 11.5,
    color: '#0f172a',
    fontWeight: '800',
    marginTop: 1,
  },
  quickSuiteDrawer: {
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
  },
  quickSuiteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  quickSuiteTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  quickSuiteGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  quickSuiteTile: {
    width: '48.8%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  quickSuiteTileLabel: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  quickSuiteTileDesc: {
    fontSize: 9.5,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 1,
  },
  voiceModalSafe: {
    flex: 1,
  },
  voiceModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  voiceGateContainer: {
    paddingHorizontal: 20,
    paddingVertical: 26,
    alignItems: 'center',
    gap: 14,
  },
  voicePrivilegePill: {
    backgroundColor: '#fef9c3',
    borderWidth: 1,
    borderColor: '#fde047',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
  },
  voicePrivilegePillText: {
    color: '#92400e',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  voiceGateTitle: {
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  voiceGateSubtitle: {
    fontSize: 13.5,
    lineHeight: 20.5,
    textAlign: 'center',
  },
  voiceGateFeatureBox: {
    width: '100%',
    borderWidth: 1.3,
    borderRadius: 16,
    padding: 15,
    gap: 13,
    marginTop: 4,
  },
  voiceFeatureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  voiceFeatureIcon: {
    fontSize: 18,
    width: 24,
    textAlign: 'center',
  },
  voiceFeatureText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18.5,
  },
  voiceUpgradePrimaryBtn: {
    width: '100%',
    backgroundColor: '#ea580c',
    borderRadius: 13,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 4,
  },
  voiceUpgradePrimaryBtnText: {
    color: '#ffffff',
    fontSize: 14.5,
    fontWeight: '900',
  },
  voiceContinueStdBtn: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceContinueStdBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  voiceConsoleBody: {
    padding: 20,
    alignItems: 'center',
    gap: 16,
  },
  voiceOrbWrap: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 2,
    borderColor: '#fed7aa',
    backgroundColor: '#fff7ed',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  voiceConsoleHeadline: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  voiceReplyCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1.3,
    padding: 15,
  },
  voiceReplyCardText: {
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: '500',
  },
  voiceQuickChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  voiceChipBtn: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
});
