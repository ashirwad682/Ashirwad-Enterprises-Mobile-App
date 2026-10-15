import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  RefreshControl,
  TouchableOpacity,
  TextInput,
  Linking,
  Animated,
  Share,
  Dimensions,
  Easing,
  Platform,
  Keyboard,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { formatCurrency, formatDate } from '@ashirwad/utils';
import { ordersApi, supabase } from '@ashirwad/api';
import { useAuth } from '@ashirwad/auth';
import {
  deliveryRescheduleService,
  DeliveryScheduleResult,
  DeliveryRevision,
} from '../services/DeliveryRescheduleService';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Color Tokens & Gradients
const PRIMARY_ORANGE = '#FF671F';
const EMERALD_GREEN = '#10B981';
const DEEP_NAVY = '#004B93';
const SLATE_DARK = '#0B1120';
const CARD_DARK = '#131D31';

interface DeliveryLogItem {
  id: string;
  order_id: string;
  event_type: string;
  event_details: any;
  created_at: string;
}

interface DeliveryPartnerInfo {
  id: string;
  name: string;
  mobile_number?: string;
  email?: string;
  profile_photo_url?: string;
  assigned_area?: string;
  vehicle_number?: string;
}

interface DestinationAddress {
  id?: string;
  address_line?: string;
  district?: string;
  state?: string;
  pincode?: string;
  is_default?: boolean;
}

interface OrderItemEntry {
  product_id?: string;
  product_name?: string;
  name?: string;
  quantity?: number;
  qty?: number;
  unit_price?: number;
  price?: number;
  line_total?: number;
}

interface MilestoneStage {
  key: string;
  label: string;
  desc: string;
  icon: string;
  rank: number;
  completed: boolean;
  isCurrent: boolean;
  reachedAt: string | null;
  displayDate: string;
  displayTime: string;
  statusBadgeText: string;
}

export const TrackOrderScreen: React.FC<{ route: any; navigation: any }> = ({
  route,
  navigation,
}) => {
  const { theme, isDark } = useTheme();
  const { user } = useAuth();
  const initialOrderId = route.params?.orderId || '';

  // Order state
  const [currentOrderId, setCurrentOrderId] = useState<string>(initialOrderId);

  // Sync currentOrderId whenever route params change
  useEffect(() => {
    if (route.params?.orderId && route.params.orderId !== currentOrderId) {
      setCurrentOrderId(route.params.orderId);
    }
  }, [route.params?.orderId]);

  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date>(new Date());
  const [copiedToast, setCopiedToast] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [showSearchBox, setShowSearchBox] = useState(false);

  // User's recent orders for quick switching
  const [recentOrders, setRecentOrders] = useState<any[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(false);

  // Accordion sections
  const [itemsExpanded, setItemsExpanded] = useState(true);
  const [receiptExpanded, setReceiptExpanded] = useState(false);

  // User-Only Automatic Rescheduling Engine states
  const [liveTick, setLiveTick] = useState(0);
  const [rescheduleExpanded, setRescheduleExpanded] = useState(true);

  // Continuous automatic deadline evaluation timer (checks every 25 seconds)
  useEffect(() => {
    const timer = setInterval(() => {
      setLiveTick((t) => t + 1);
    }, 25000);
    return () => clearInterval(timer);
  }, []);

  // ================= ANIMATIONS =================
  // 1. Double Breathing Halo around active node
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const pulseOpacity = useRef(new Animated.Value(0.7)).current;

  // 2. Animated Courier / Vehicle bobbing up and down
  const bobAnim = useRef(new Animated.Value(0)).current;

  // 3. Shimmer / Glowing pulse on active card border
  const glowAnim = useRef(new Animated.Value(0.4)).current;

  // 4. Smooth animated journey progress bar (0 to 1)
  const journeyProgressAnim = useRef(new Animated.Value(0)).current;

  // 5. Screen entrance slide & fade
  const screenFadeAnim = useRef(new Animated.Value(0)).current;
  const screenSlideAnim = useRef(new Animated.Value(16)).current;

  const scrollRef = useRef<ScrollView>(null);

  // Continuous looping animations
  useEffect(() => {
    // Pulse animation for active milestone node
    const pulseLoop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.45,
            duration: 1200,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1200,
            easing: Easing.in(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(pulseOpacity, {
            toValue: 0.15,
            duration: 1200,
            useNativeDriver: true,
          }),
          Animated.timing(pulseOpacity, {
            toValue: 0.7,
            duration: 1200,
            useNativeDriver: true,
          }),
        ]),
      ])
    );

    // Bouncing vehicle animation
    const bobLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bobAnim, {
          toValue: -5,
          duration: 700,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(bobAnim, {
          toValue: 3,
          duration: 700,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );

    // Glow loop for active stage border
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, {
          toValue: 0.95,
          duration: 1000,
          useNativeDriver: false,
        }),
        Animated.timing(glowAnim, {
          toValue: 0.35,
          duration: 1000,
          useNativeDriver: false,
        }),
      ])
    );

    pulseLoop.start();
    bobLoop.start();
    glowLoop.start();

    return () => {
      pulseLoop.stop();
      bobLoop.stop();
      glowLoop.stop();
    };
  }, [pulseAnim, pulseOpacity, bobAnim, glowAnim]);

  // Entrance animation on mount
  useEffect(() => {
    Animated.parallel([
      Animated.timing(screenFadeAnim, {
        toValue: 1,
        duration: 350,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(screenSlideAnim, {
        toValue: 0,
        duration: 350,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [screenFadeAnim, screenSlideAnim]);

  // Helper to parse any date/time safely into UTC ms
  const toTimestampMs = useCallback((val?: string | number | Date | null): number | null => {
    if (!val) return null;
    if (typeof val === 'number') return isNaN(val) ? null : val;
    if (val instanceof Date) return isNaN(val.getTime()) ? null : val.getTime();
    let str = String(val).trim();
    if (!str) return null;
    if (str.includes(' ') && !str.includes('T')) {
      str = str.replace(' ', 'T');
    }
    if (!str.endsWith('Z') && !/[+-]\d{2}(:\d{2})?$/.test(str)) {
      str = str + 'Z';
    }
    const d = new Date(str);
    return isNaN(d.getTime()) ? null : d.getTime();
  }, []);

  // Format Date and Time helper with full precision and timezone safety
  const formatDateTimeDetails = useCallback((val?: string | number | Date | null) => {
    if (!val) return { date: '', time: '', full: '' };
    try {
      let d: Date;
      if (val instanceof Date) {
        d = val;
      } else if (typeof val === 'number') {
        d = new Date(val);
      } else {
        let str = String(val).trim();
        if (!str) return { date: '', time: '', full: '' };
        if (str.includes(' ') && !str.includes('T')) {
          str = str.replace(' ', 'T');
        }
        if (!str.endsWith('Z') && !/[+-]\d{2}(:\d{2})?$/.test(str)) {
          str = str + 'Z';
        }
        d = new Date(str);
      }
      if (isNaN(d.getTime())) return { date: '', time: '', full: '' };

      const dateStr = d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      const timeStr = d.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });

      return {
        date: dateStr,
        time: timeStr,
        full: `${dateStr} • ${timeStr}`,
      };
    } catch {
      return { date: '', time: '', full: '' };
    }
  }, []);

  // Format clean order reference code
  const formatOrderReference = useCallback((orderData: any) => {
    if (!orderData?.id) return 'ORDER';
    const isPickup = Boolean(orderData.pickup_order) || orderData.shipping_method === 'pickup_drive';
    const isExpress =
      orderData.shipping_method === 'express' ||
      (!isPickup && Number(orderData.shipping_fee || 0) > 0);
    let prefix = 'SD-';
    if (isPickup) prefix = 'PD-';
    else if (isExpress) prefix = 'EX-';
    return `${prefix}${orderData.id.slice(0, 8).toUpperCase()}`;
  }, []);

  // Fetch recent orders for user
  const fetchRecentOrders = useCallback(async () => {
    if (!user?.id) {
      setRecentOrders([]);
      setLoadingRecent(false);
      return;
    }
    try {
      setLoadingRecent(true);
      const { data, error } = await supabase
        .from('orders')
        .select('id, created_at, total_amount, status, delivery_status, shipping_method, shipping_fee, pickup_order')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(10);

      if (data && Array.isArray(data)) {
        setRecentOrders(data);
        if (!currentOrderId && data.length > 0) {
          const inProgressOrder =
            data.find(
              (o: any) =>
                (o.delivery_status && o.delivery_status !== 'delivered') ||
                (o.status && o.status !== 'Delivered' && o.status !== 'Cancelled')
            ) || data[0];
          setCurrentOrderId(inProgressOrder.id);
        }
      }
    } catch (err) {
      console.warn('Failed to load recent orders:', err);
    } finally {
      setLoadingRecent(false);
    }
  }, [user?.id, currentOrderId]);

  // Main order loader from database
  const loadOrderDetails = useCallback(
    async (targetId: string): Promise<boolean> => {
      if (!targetId) {
        setLoading(false);
        setRefreshing(false);
        return false;
      }

      setSearchError('');
      try {
        const data = await ordersApi.getProgress(targetId);
        if (data && data.id) {
          if (data.delivery_partner_id && !data.delivery_partner) {
            try {
              const { data: partnerRow } = await supabase
                .from('delivery_partners')
                .select('id, name, mobile_number, email, profile_photo_url, assigned_area, vehicle_number')
                .eq('id', data.delivery_partner_id)
                .maybeSingle();
              if (partnerRow) data.delivery_partner = partnerRow;
            } catch (_) {}
          }
          if (!data.delivery_address && data.user_id) {
            try {
              const { data: addrRow } = await supabase
                .from('addresses')
                .select('*')
                .eq('user_id', data.user_id)
                .order('is_default', { ascending: false })
                .limit(1)
                .maybeSingle();
              if (addrRow) data.delivery_address = addrRow;
            } catch (_) {}
          }
          if (!data.approved_at && data.user_id && data.id) {
            try {
              const shortId = data.id.slice(0, 8).toUpperCase();
              const { data: notifData } = await supabase
                .from('notifications')
                .select('created_at, message')
                .eq('user_id', data.user_id)
                .ilike('message', `%${shortId}%`)
                .ilike('message', '%approved%')
                .order('created_at', { ascending: true })
                .limit(1)
                .maybeSingle();

              if (notifData?.created_at) {
                data.approved_at = notifData.created_at;
              }
            } catch (_) {}
          }
          setOrder(data);
          setCurrentOrderId(data.id);
          setLastSyncTime(new Date());
          setRecentOrders((prev) => {
            if (prev.some((o) => o.id === data.id)) return prev;
            return [data, ...prev];
          });
          return true;
        } else {
          setSearchError(`No order found matching "${targetId}".`);
          return false;
        }
      } catch (err: any) {
        console.error('Error fetching order tracking:', err);
        setSearchError('Failed to fetch tracking data. Please check connection.');
        return false;
      } finally {
        setLoading(false);
        setRefreshing(false);
        setSearchLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchRecentOrders();
  }, [fetchRecentOrders]);

  useEffect(() => {
    if (currentOrderId) {
      loadOrderDetails(currentOrderId);
    } else {
      setLoading(false);
    }
  }, [currentOrderId, loadOrderDetails]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [order?.id]);

  // Real-time Supabase Subscription for immediate live sync
  useEffect(() => {
    if (!order?.id) return;

    const channelName = `order_tracker_live_${order.id}_${Date.now()}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `id=eq.${order.id}`,
        },
        (payload) => {
          if (payload.new) {
            setLastSyncTime(new Date());
            loadOrderDetails(order.id);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'delivery_logs',
          filter: `order_id=eq.${order.id}`,
        },
        () => {
          loadOrderDetails(order.id);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [order?.id, loadOrderDetails]);

  // Handle Search Execution
  const handleExecuteSearch = async (customQuery?: string) => {
    const q = (customQuery || searchQuery).trim();
    if (!q) {
      setSearchError('Please enter an Order ID or reference code.');
      return;
    }
    setSearchLoading(true);
    setSearchError('');
    const success = await loadOrderDetails(q);
    if (success) {
      Keyboard.dismiss();
      setSearchQuery('');
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  };

  // Direct Phone Dialer
  const handleCallPartner = async (phone?: string) => {
    if (!phone) {
      Alert.alert('Unavailable', 'Phone number is not available for this delivery partner.');
      return;
    }
    const cleanDigits = phone.replace(/[^0-9]/g, '');
    const formattedPhone = cleanDigits.length === 10 ? `+91${cleanDigits}` : phone.replace(/[^0-9+]/g, '');
    const telUrl = `tel:${formattedPhone}`;

    try {
      const canOpen = await Linking.canOpenURL(telUrl);
      if (canOpen) {
        await Linking.openURL(telUrl);
      } else {
        // Fallback for iOS Simulator or devices without cellular telephony
        Alert.alert(
          'Direct Call Initiated',
          `On a physical phone, this opens the dialer to call your delivery courier.\n\n(Simulated Dialing: ${formattedPhone})`,
          [{ text: 'Dismiss', style: 'cancel' }]
        );
      }
    } catch {
      Alert.alert(
        'Direct Call Initiated',
        `On a physical phone, this opens the dialer to call your delivery courier.\n\n(Simulated Dialing: ${formattedPhone})`,
        [{ text: 'Dismiss', style: 'cancel' }]
      );
    }
  };

  // Direct SMS / Message Partner
  const handleMessagePartner = async (phone?: string) => {
    if (!phone) {
      Alert.alert('Unavailable', 'Phone number is not available for messaging.');
      return;
    }
    const cleanDigits = phone.replace(/[^0-9]/g, '');
    const formattedPhone = cleanDigits.length === 10 ? `+91${cleanDigits}` : phone.replace(/[^0-9+]/g, '');
    const smsUrl = `sms:${formattedPhone}`;

    try {
      const canOpen = await Linking.canOpenURL(smsUrl);
      if (canOpen) {
        await Linking.openURL(smsUrl);
      } else {
        // Fallback for iOS Simulator
        Alert.alert(
          'SMS Initiated',
          `On a physical phone, this opens the SMS Messages app to message your courier.\n\n(Simulated SMS: ${formattedPhone})`,
          [{ text: 'Dismiss', style: 'cancel' }]
        );
      }
    } catch {
      Alert.alert(
        'SMS Initiated',
        `On a physical phone, this opens the SMS Messages app to message your courier.\n\n(Simulated SMS: ${formattedPhone})`,
        [{ text: 'Dismiss', style: 'cancel' }]
      );
    }
  };

  // Share Tracking Summary
  const handleShareTracking = async () => {
    if (!order) return;
    try {
      const ref = formatOrderReference(order);
      const msg = `⚡ Live Order Tracking - Ashirwad Enterprises\nOrder Ref: ${ref}\nStatus: ${(order.delivery_status || order.status || 'In Transit').toUpperCase()}\nAmount: ₹${Number(order.total_amount || 0).toLocaleString('en-IN')}\nTrack anytime on the Ashirwad App!`;
      await Share.share({ message: msg });
    } catch (_) {}
  };

  // Copy Order ID toast
  const handleCopyOrderId = () => {
    if (!order?.id) return;
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2000);
  };

  // Map raw log event_type to standardized status key
  const mapLogToStageKey = (eventType = ''): string | null => {
    if (!eventType) return null;
    const lower = eventType.toLowerCase().trim();
    if (lower === 'placed' || lower === 'pending' || lower === 'order_created' || lower === 'status_pending') return 'pending';
    if (lower === 'approved' || lower === 'status_approved' || lower === 'manager_approved') return 'approved';
    if (lower === 'assigned' || lower === 'status_assigned' || lower === 'partner_assigned') return 'assigned';
    if (lower === 'packed' || lower === 'status_packed' || lower === 'order_packed' || lower === 'warehouse_packed') return 'packed';
    if (lower === 'dispatched' || lower === 'status_dispatched' || lower === 'delivery_dispatched' || lower === 'hub_dispatched') return 'dispatched';
    if (lower === 'out_for_delivery' || lower === 'status_out_for_delivery' || lower === 'delivery_started') return 'out_for_delivery';
    if (lower === 'delivered' || lower === 'status_delivered' || lower === 'delivery_completed' || lower === 'handover_completed') return 'delivered';
    if (lower.startsWith('status_')) return lower.replace('status_', '');
    return lower;
  };

  // ================= USER-ONLY AUTOMATIC DELIVERY RESCHEDULING ENGINE =================
  const deliverySchedule: DeliveryScheduleResult | null = useMemo(() => {
    if (!order) return null;
    return deliveryRescheduleService.computeDeliverySchedule(order, new Date());
  }, [order, liveTick]);

  // Dispatch apology push notification when a new revision occurs on an active order
  useEffect(() => {
    if (order && deliverySchedule?.isRescheduled && !deliverySchedule.isDelivered && !deliverySchedule.isCancelled) {
      deliveryRescheduleService.checkAndNotifyUserReschedules([order]);
    }
  }, [order?.id, deliverySchedule?.revisionCount, deliverySchedule?.isRescheduled]);

  // Unified expectedDelivery details for ETA card & status metrics
  const expectedDelivery = useMemo(() => {
    if (!order || !deliverySchedule) {
      return {
        dateFormatted: '—',
        timeFormatted: 'by 6:00 PM',
        fullLabel: 'Estimated: 3–5 business days',
        methodLabel: 'Standard Delivery',
        isExpress: false,
        isPickup: false,
        deliveryHours: '10:00 AM – 6:00 PM',
        isRescheduled: false,
        revisionCount: 0,
      };
    }

    const isPickup = deliverySchedule.shippingMethod === 'pickup';
    const isExpress = deliverySchedule.shippingMethod === 'express';
    const activeDeadline = deliverySchedule.currentEstimate;

    return {
      dateFormatted: activeDeadline.dateFormatted,
      timeFormatted: activeDeadline.timeFormatted,
      fullLabel: activeDeadline.fullFormatted,
      methodLabel: deliverySchedule.methodLabel,
      isExpress,
      isPickup,
      deliveryHours: isPickup
        ? '9:00 AM – 9:00 PM'
        : isExpress
        ? '10:00 AM – 9:00 PM'
        : '10:00 AM – 6:00 PM',
      isRescheduled: deliverySchedule.isRescheduled,
      revisionCount: deliverySchedule.revisionCount,
    };
  }, [order, deliverySchedule]);

  // Compute 7 Milestone Stages with Strict Chronological Real Timestamps
  const milestones: MilestoneStage[] = useMemo(() => {
    if (!order) return [];

    const deliveryStatus = (order.delivery_status || '').toLowerCase().replace(/[-\s]+/g, '_');
    const orderStatus = (order.status || '').toLowerCase();
    const isCancelled = orderStatus === 'cancelled';

    const STATUS_MAP: Record<string, number> = {
      pending: 0,
      approved: 1,
      confirmed: 1,
      assigned: 2,
      packed: 3,
      dispatched: 4,
      out_for_delivery: 5,
      delivered: 6,
    };

    let currentRank = 0;
    if (deliveryStatus && STATUS_MAP[deliveryStatus] !== undefined) {
      currentRank = STATUS_MAP[deliveryStatus];
      if (deliveryStatus === 'pending') {
        if (order.delivery_partner_id || order.assigned_at) {
          currentRank = 2;
        } else if (orderStatus === 'approved' || orderStatus === 'confirmed') {
          currentRank = 1;
        }
      }
    } else if (orderStatus === 'delivered') {
      currentRank = 6;
    } else if (orderStatus === 'dispatched') {
      currentRank = 4;
    } else if (orderStatus === 'packed') {
      currentRank = 3;
    } else if (order.delivery_partner_id || order.assigned_at) {
      currentRank = 2;
    } else if (orderStatus === 'approved' || orderStatus === 'confirmed') {
      currentRank = 1;
    }

    const logs: DeliveryLogItem[] = Array.isArray(order.delivery_logs) ? order.delivery_logs : [];
    const partnerName = order.delivery_partner?.name || null;

    const findEarliestLogTime = (stageKey: string): string | null => {
      const matching = logs
        .filter((l) => {
          const direct = mapLogToStageKey(l.event_type);
          if (direct === stageKey) return true;
          const fromDetail = mapLogToStageKey(l.event_details?.status);
          return fromDetail === stageKey;
        })
        .map((l) => {
          const detailTime = l.event_details && (l.event_details.updated_at || l.event_details.timestamp);
          const raw = detailTime || l.created_at;
          const ms = toTimestampMs(raw);
          return { raw, ms };
        })
        .filter((item): item is { raw: string; ms: number } => item.ms !== null);

      if (matching.length === 0) return null;
      matching.sort((a, b) => a.ms - b.ms);
      return matching[0].raw;
    };

    const placedTime = findEarliestLogTime('pending') || order.created_at || null;
    const assignedTime = findEarliestLogTime('assigned') || order.assigned_at || null;
    const approvedLogTime = findEarliestLogTime('approved');
    const isOrderApproved =
      !isCancelled &&
      (currentRank >= 1 ||
        orderStatus === 'approved' ||
        orderStatus === 'confirmed' ||
        Boolean(order.delivery_partner_id) ||
        Boolean(order.assigned_at));

    const approvedTime =
      approvedLogTime ||
      order.approved_at ||
      (isOrderApproved && (orderStatus === 'approved' || orderStatus === 'confirmed')
        ? order.updated_at
        : null) ||
      (isOrderApproved &&
      order.updated_at &&
      toTimestampMs(order.updated_at)! >= toTimestampMs(placedTime)! &&
      (!assignedTime || toTimestampMs(order.updated_at)! <= toTimestampMs(assignedTime)!)
        ? order.updated_at
        : null) ||
      null;

    const packedTime = findEarliestLogTime('packed') || null;
    const dispatchedTime = findEarliestLogTime('dispatched') || null;
    const outForDeliveryTime = findEarliestLogTime('out_for_delivery') || null;
    const deliveredTime = findEarliestLogTime('delivered') || order.delivered_at || null;

    const definitions = [
      {
        key: 'pending',
        rank: 0,
        label: 'Order Placed',
        desc: 'Order created and registered with warehouse system',
        icon: '📝',
        reachedAt: placedTime,
      },
      {
        key: 'approved',
        rank: 1,
        label: 'Approved',
        desc: 'Validated & confirmed by PepsiCo Distributor',
        icon: '✅',
        reachedAt: approvedTime,
      },
      {
        key: 'assigned',
        rank: 2,
        label: 'Driver Assigned',
        desc: partnerName
          ? `Allocated to ${partnerName} for doorstep fulfillment`
          : 'Assigned to authorized delivery courier',
        icon: '👤',
        reachedAt: assignedTime,
      },
      {
        key: 'packed',
        rank: 3,
        label: 'Packed & Sealed',
        desc: 'Inventory picked, quality-checked, and safely boxed',
        icon: '📦',
        reachedAt: packedTime,
      },
      {
        key: 'dispatched',
        rank: 4,
        label: 'Dispatched from Hub',
        desc: 'Departed central logistics depot en route to destination',
        icon: '🚚',
        reachedAt: dispatchedTime,
      },
      {
        key: 'out_for_delivery',
        rank: 5,
        label: 'Out for Delivery',
        desc: partnerName
          ? `${partnerName} is navigating to your registered doorstep`
          : 'Delivery courier is currently en route to your location',
        icon: '🛵',
        reachedAt: outForDeliveryTime,
      },
      {
        key: 'delivered',
        rank: 6,
        label: (order.status || '').toLowerCase() === 'delivered' || (order.delivery_status || '').toLowerCase() === 'delivered'
          ? 'Delivered Successfully'
          : `Expected Delivery: ${expectedDelivery.dateFormatted}`,
        desc: (order.status || '').toLowerCase() === 'delivered' || (order.delivery_status || '').toLowerCase() === 'delivered'
          ? 'OTP confirmed, goods handed over & receipt acknowledged'
          : `Scheduled arrival: ${expectedDelivery.dateFormatted} ${expectedDelivery.timeFormatted} (${expectedDelivery.deliveryHours})`,
        icon: (order.status || '').toLowerCase() === 'delivered' || (order.delivery_status || '').toLowerCase() === 'delivered' ? '🎉' : '⏱️',
        reachedAt: deliveredTime,
      },
    ];

    return definitions.map((def) => {
      const isCompleted = !isCancelled && currentRank >= def.rank;
      const isCurrent = !isCancelled && currentRank === def.rank;
      const timeDetails = formatDateTimeDetails(def.reachedAt);

      let statusBadgeText = 'Upcoming';
      if (isCancelled) {
        statusBadgeText = 'Cancelled';
      } else if (isCurrent) {
        statusBadgeText = def.rank === 6 ? 'Completed' : 'Active Now';
      } else if (isCompleted) {
        statusBadgeText = 'Completed';
      }

      return {
        ...def,
        completed: isCompleted,
        isCurrent,
        displayDate: timeDetails.date,
        displayTime: timeDetails.time,
        statusBadgeText,
      };
    });
  }, [order, formatDateTimeDetails, toTimestampMs]);

  // Compute active rank (0 - 6) and trigger smooth progress bar animation
  const activeMilestoneIndex = useMemo(() => {
    const idx = milestones.findIndex((m) => m.isCurrent);
    if (idx !== -1) return idx;
    const completedStages = milestones.filter((m) => m.completed);
    return completedStages.length > 0 ? completedStages.length - 1 : 0;
  }, [milestones]);

  useEffect(() => {
    if (milestones.length > 0) {
      const progressFraction = Math.max(0, Math.min(1, activeMilestoneIndex / (milestones.length - 1)));
      Animated.timing(journeyProgressAnim, {
        toValue: progressFraction,
        duration: 900,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    }
  }, [activeMilestoneIndex, milestones.length, journeyProgressAnim]);

  const orderStatus = (order?.status || '').toLowerCase().trim();
  const deliveryStatus = (order?.delivery_status || '').toLowerCase().trim();

  const isCancelled = orderStatus === 'cancelled';
  const isDelivered = orderStatus === 'delivered' || deliveryStatus === 'delivered';

  const isApproved =
    !isCancelled &&
    (orderStatus === 'approved' ||
      orderStatus === 'confirmed' ||
      orderStatus === 'packed' ||
      orderStatus === 'dispatched' ||
      orderStatus === 'delivered' ||
      (deliveryStatus !== '' && deliveryStatus !== 'pending') ||
      Boolean(order?.delivery_partner_id) ||
      Boolean(order?.assigned_at) ||
      Boolean(order?.approved_by_manager_id) ||
      (Array.isArray(order?.delivery_logs) &&
        order.delivery_logs.some((l: any) => {
          const type = (l?.event_type || '').toLowerCase();
          return (
            type === 'approved' ||
            type === 'assigned' ||
            type === 'status_packed' ||
            type === 'status_dispatched' ||
            type === 'status_out_for_delivery' ||
            type === 'status_delivered'
          );
        })));

  const deliveryPartner: DeliveryPartnerInfo | null = order?.delivery_partner || null;
  const destinationAddress: DestinationAddress | null = order?.delivery_address || null;
  const orderItems: OrderItemEntry[] = Array.isArray(order?.items) ? order.items : [];

  if (loading) {
    return (
      <View style={[styles.centerLoading, { backgroundColor: isDark ? SLATE_DARK : '#F8FAFC' }]}>
        <View style={styles.loadingGlowBox}>
          <ActivityIndicator size="large" color={PRIMARY_ORANGE} />
          <Text style={[styles.loadingTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
            Connecting to Live Tracking
          </Text>
          <Text style={[styles.loadingSubtitle, { color: isDark ? '#94A3B8' : '#64748B' }]}>
            Syncing order records & live courier dispatch events...
          </Text>
        </View>
      </View>
    );
  }

  // Dynamic status details
  const getStatusDisplayInfo = () => {
    if (isCancelled) {
      return {
        title: 'Order Cancelled',
        tag: 'CANCELLED',
        badgeBg: '#FEE2E2',
        badgeBorder: '#FCA5A5',
        badgeColor: '#B91C1C',
        etaText: 'This shipment has been cancelled by customer or admin.',
        etaSub: 'No delivery scheduled',
        icon: '✕',
      };
    }
    if (isDelivered) {
      const deliveredDetails = order?.delivered_at ? formatDateTimeDetails(order.delivered_at) : null;
      return {
        title: 'Successfully Delivered',
        tag: 'DELIVERED',
        badgeBg: '#DCFCE7',
        badgeBorder: '#86EFAC',
        badgeColor: '#15803D',
        etaText: 'Delivered & signed off with OTP verification.',
        etaSub: deliveredDetails?.full ? `Delivered on ${deliveredDetails.full}` : 'Confirmed Delivery Receipt',
        icon: '✓',
      };
    }
    // User-Side Automatic Rescheduled Alert
    if (deliverySchedule?.isRescheduled) {
      return {
        title: `Rescheduled Delivery Window (Rev #${deliverySchedule.revisionCount})`,
        tag: `REVISED: ${deliverySchedule.currentEstimate.dateFormatted.toUpperCase()}`,
        badgeBg: '#FFF7ED',
        badgeBorder: '#FDBA74',
        badgeColor: '#C2410C',
        etaText: `Revised Delivery: ${deliverySchedule.currentEstimate.fullFormatted}`,
        etaSub: `Original: ${deliverySchedule.originalEstimate.fullFormatted} • Extended due to operational conditions`,
        icon: '⏱️',
      };
    }
    if (deliveryStatus === 'out_for_delivery') {
      return {
        title: 'Courier En Route',
        tag: 'OUT FOR DELIVERY',
        badgeBg: '#FFEDD5',
        badgeBorder: '#FDBA74',
        badgeColor: '#C2410C',
        etaText: 'Expected Delivery: Today by 5:00 PM',
        etaSub: `Normal Delivery Hours: ${expectedDelivery.deliveryHours} • Courier En Route`,
        icon: '🛵',
      };
    }
    if (deliveryStatus === 'dispatched' || orderStatus === 'dispatched') {
      return {
        title: 'In Transit from Central Depot',
        tag: 'DISPATCHED',
        badgeBg: '#EFF6FF',
        badgeBorder: '#93C5FD',
        badgeColor: '#1D4ED8',
        etaText: `Expected Delivery: ${expectedDelivery.dateFormatted} ${expectedDelivery.timeFormatted}`,
        etaSub: `Normal Delivery Hours: ${expectedDelivery.deliveryHours} • Route In Transit`,
        icon: '🚚',
      };
    }
    if (deliveryStatus === 'packed' || orderStatus === 'packed') {
      return {
        title: 'Goods Packed & Verified',
        tag: 'PACKED & READY',
        badgeBg: '#F3E8FF',
        badgeBorder: '#D8B4FE',
        badgeColor: '#7E22CE',
        etaText: `Expected Delivery: ${expectedDelivery.dateFormatted} ${expectedDelivery.timeFormatted}`,
        etaSub: `Normal Delivery Hours: ${expectedDelivery.deliveryHours} • Ready for Courier Handover`,
        icon: '📦',
      };
    }
    if (isApproved) {
      return {
        title: 'Confirmed by PepsiCo Hub',
        tag: 'APPROVED & QUEUED',
        badgeBg: '#E0F2FE',
        badgeBorder: '#7DD3FC',
        badgeColor: '#0369A1',
        etaText: `Expected Delivery: ${expectedDelivery.dateFormatted} ${expectedDelivery.timeFormatted}`,
        etaSub: `Normal Delivery Hours: ${expectedDelivery.deliveryHours} • ${expectedDelivery.methodLabel}`,
        icon: '✅',
      };
    }
    return {
      title: 'Order Under Review',
      tag: 'AWAITING APPROVAL',
      badgeBg: '#FEF3C7',
      badgeBorder: '#FCD34D',
      badgeColor: '#B45309',
      etaText: `Estimated Delivery: ${expectedDelivery.dateFormatted} ${expectedDelivery.timeFormatted}`,
      etaSub: `Normal Delivery Hours: ${expectedDelivery.deliveryHours} • Awaiting Hub Approval`,
      icon: '⏳',
    };
  };

  const statusInfo = getStatusDisplayInfo();

  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: isDark ? SLATE_DARK : '#F6F8FC',
          opacity: screenFadeAnim,
          transform: [{ translateY: screenSlideAnim }],
        },
      ]}
    >
      {/* ================= 1. EXECUTIVE TOP APP BAR ================= */}
      <View
        style={[
          styles.topBar,
          {
            backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
            borderBottomColor: isDark ? '#1E293B' : '#E2E8F0',
          },
        ]}
      >
        <TouchableOpacity
          style={[styles.backPillBtn, { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }]}
          onPress={() => {
            if (navigation.canGoBack()) navigation.goBack();
            else navigation.navigate('Orders');
          }}
          activeOpacity={0.7}
        >
          <Text style={[styles.backPillText, { color: isDark ? '#F8FAFC' : '#0F172A' }]}>
            ← Back
          </Text>
        </TouchableOpacity>

        {/* Live Telemetry Radar Pill */}
        <View style={[styles.radarPill, { backgroundColor: isDark ? '#064E3B' : '#ECFDF5' }]}>
          <View style={styles.radarDot} />
          <Text style={[styles.radarPillText, { color: EMERALD_GREEN }]}>
            LIVE GPS TRACKING
          </Text>
        </View>

        <View style={styles.topActionsRow}>
          <TouchableOpacity
            style={[styles.iconActionBtn, { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }]}
            onPress={() => setShowSearchBox((prev) => !prev)}
            activeOpacity={0.7}
          >
            <Text style={styles.iconActionGlyph}>{showSearchBox ? '✕' : '🔍'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.iconActionBtn, { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }]}
            onPress={handleShareTracking}
            activeOpacity={0.7}
          >
            <Text style={styles.iconActionGlyph}>↗</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scrollContainer}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardShouldPersistTaps="handled"
        overScrollMode="always"

        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={PRIMARY_ORANGE}
            colors={[PRIMARY_ORANGE]}
            onRefresh={() => {
              setRefreshing(true);
              if (currentOrderId) loadOrderDetails(currentOrderId);
              fetchRecentOrders();
            }}
          />
        }
      >
        {/* ================= 2. COLLAPSIBLE ORDER SEARCH MODAL/DRAWER ================= */}
        {showSearchBox && (
          <View
            style={[
              styles.searchDrawerCard,
              {
                backgroundColor: isDark ? CARD_DARK : '#FFFFFF',
                borderColor: PRIMARY_ORANGE,
              },
            ]}
          >
            <View style={styles.searchHeaderRow}>
              <Text style={[styles.searchDrawerTitle, { color: isDark ? '#F8FAFC' : '#0F172A' }]}>
                Switch / Locate Any Order
              </Text>
              <Text style={[styles.searchDrawerSub, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                Enter full UUID or reference code (e.g. EX-E89DB55E)
              </Text>
            </View>

            <View style={styles.searchInputRow}>
              <TextInput
                style={[
                  styles.searchInputField,
                  {
                    backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
                    color: isDark ? '#FFFFFF' : '#0F172A',
                    borderColor: isDark ? '#334155' : '#CBD5E1',
                  },
                ]}
                placeholder="Paste Order ID or Code..."
                placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onSubmitEditing={() => handleExecuteSearch()}
                returnKeyType="search"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity
                style={[styles.searchSubmitBtn, { backgroundColor: PRIMARY_ORANGE }]}
                onPress={() => handleExecuteSearch()}
                activeOpacity={0.8}
                disabled={searchLoading}
              >
                {searchLoading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.searchSubmitBtnText}>Track</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Quick Suggestion Chips */}
            {recentOrders.length > 0 && (
              <View style={styles.searchSuggestionsRow}>
                <Text style={[styles.searchSuggestionsLabel, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                  Recent:
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {recentOrders.slice(0, 4).map((item) => {
                    const code = formatOrderReference(item);
                    return (
                      <TouchableOpacity
                        key={item.id}
                        style={[
                          styles.searchSuggestionChip,
                          {
                            backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
                            borderColor:
                              item.id === currentOrderId
                                ? PRIMARY_ORANGE
                                : isDark
                                ? '#334155'
                                : '#CBD5E1',
                          },
                        ]}
                        onPress={() => {
                          setSearchQuery(code);
                          handleExecuteSearch(code);
                        }}
                      >
                        <Text
                          style={[
                            styles.searchSuggestionChipText,
                            {
                              color:
                                item.id === currentOrderId
                                  ? PRIMARY_ORANGE
                                  : isDark
                                  ? '#E2E8F0'
                                  : '#334155',
                            },
                          ]}
                        >
                          {code}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {searchError ? (
              <Text style={styles.searchErrorNotice}>⚠️ {searchError}</Text>
            ) : null}
          </View>
        )}


        {order ? (
          <>
            {/* ================= 4. HERO LIVE ORDER STATUS CARD ================= */}
            <View
              style={[
                styles.heroContainer,
                {
                  backgroundColor: isDark ? CARD_DARK : '#FFFFFF',
                  borderColor: isDark ? '#1E293B' : '#E2E8F0',
                },
              ]}
            >
              {/* Gradient Accent Bar at Top of Hero */}
              <View style={styles.heroAccentBar} />

              <View style={styles.heroInnerPadding}>
                {/* Reference + Live Badge Row */}
                <View style={styles.heroTopMetaRow}>
                  <TouchableOpacity
                    style={[
                      styles.orderRefPill,
                      { backgroundColor: isDark ? '#0F172A' : '#F1F5F9' },
                    ]}
                    onPress={handleCopyOrderId}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.orderRefPrefix}>REF:</Text>
                    <Text
                      style={[
                        styles.orderRefValue,
                        { color: isDark ? '#FFFFFF' : '#0F172A' },
                      ]}
                    >
                      {formatOrderReference(order)}
                    </Text>
                    <Text style={styles.orderRefCopyGlyph}>
                      {copiedToast ? ' ✓ Copied' : ' 📋'}
                    </Text>
                  </TouchableOpacity>

                  <View
                    style={[
                      styles.heroStatusPill,
                      {
                        backgroundColor: statusInfo.badgeBg,
                        borderColor: statusInfo.badgeBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.heroStatusText, { color: statusInfo.badgeColor }]}>
                      {statusInfo.icon} {statusInfo.tag}
                    </Text>
                  </View>
                </View>

                {/* Hero Main Headline */}
                <Text
                  style={[
                    styles.heroMainHeadline,
                    { color: isDark ? '#F8FAFC' : '#0F172A' },
                  ]}
                >
                  {statusInfo.title}
                </Text>

                {/* Dynamic ETA Banner with Animated Vehicle */}
                <View
                  style={[
                    styles.etaBannerCard,
                    {
                      backgroundColor: deliverySchedule?.isRescheduled
                        ? isDark ? '#2A1805' : '#FFF7ED'
                        : isDark ? '#0F172A' : '#FFF7ED',
                      borderColor: deliverySchedule?.isRescheduled
                        ? isDark ? '#B45309' : '#FDBA74'
                        : isDark ? '#334155' : '#FFEDD5',
                    },
                  ]}
                >
                  <Animated.View
                    style={[
                      styles.etaVehicleIconWrapper,
                      {
                        backgroundColor: deliverySchedule?.isRescheduled
                          ? isDark ? '#78350F' : '#FFEDD5'
                          : isDark ? '#1E293B' : '#FFEDD5',
                        transform: [{ translateY: bobAnim }],
                      },
                    ]}
                  >
                    <Text style={styles.etaVehicleGlyph}>
                      {isDelivered
                        ? '🎁'
                        : deliverySchedule?.isRescheduled
                        ? '⏱️'
                        : deliveryStatus === 'out_for_delivery'
                        ? '🛵'
                        : '🚚'}
                    </Text>
                  </Animated.View>
                  <View style={styles.etaTextCol}>
                    {deliverySchedule?.isRescheduled && !isDelivered && !isCancelled && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3, flexWrap: 'wrap' }}>
                        <View style={styles.rescheduledBadgeMini}>
                          <Text style={styles.rescheduledBadgeMiniText}>
                            REVISED SCHEDULE (REV #{deliverySchedule.revisionCount})
                          </Text>
                        </View>
                        <Text style={[styles.originalPreservedText, { color: isDark ? '#94A3B8' : '#78716C' }]}>
                          Orig: {deliverySchedule.originalEstimate.fullFormatted}
                        </Text>
                      </View>
                    )}
                    <Text
                      style={[
                        styles.etaTitleText,
                        { color: isDark ? '#FDBA74' : '#C2410C' },
                      ]}
                    >
                      {statusInfo.etaText}
                    </Text>
                    <Text
                      style={[
                        styles.etaSyncMetaText,
                        { color: isDark ? '#94A3B8' : '#78716C' },
                      ]}
                    >
                      {statusInfo.etaSub || `Live status updated at ${formatDateTimeDetails(lastSyncTime).time}`}
                    </Text>
                  </View>
                </View>

                {/* 4-Column Quick Metrics Grid */}
                <View style={styles.metricsGrid}>
                  <View
                    style={[
                      styles.metricTile,
                      { backgroundColor: isDark ? '#0F172A' : '#F8FAFC' },
                    ]}
                  >
                    <Text style={styles.metricLabel}>TOTAL VALUE</Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={[styles.metricValueBold, { color: PRIMARY_ORANGE }]}
                    >
                      {formatCurrency(order.total_amount || 0)}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.metricTile,
                      { backgroundColor: isDark ? '#0F172A' : '#F8FAFC' },
                    ]}
                  >
                    <Text style={styles.metricLabel}>PACKAGED</Text>
                    <Text
                      style={[
                        styles.metricValue,
                        { color: isDark ? '#E2E8F0' : '#1E293B' },
                      ]}
                    >
                      {orderItems.length || 1} {orderItems.length === 1 ? 'Item' : 'Items'}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.metricTile,
                      { backgroundColor: isDark ? '#0F172A' : '#F8FAFC' },
                    ]}
                  >
                    <Text style={styles.metricLabel}>PAYMENT</Text>
                    <Text
                      style={[
                        styles.metricValue,
                        { color: isDark ? '#E2E8F0' : '#1E293B' },
                      ]}
                    >
                      {(order.payment_method || 'Prepaid').toUpperCase()}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.metricTile,
                      { backgroundColor: isDark ? '#0F172A' : '#F8FAFC' },
                    ]}
                  >
                    <Text style={styles.metricLabel}>SHIPPING</Text>
                    <Text
                      style={[
                        styles.metricValue,
                        { color: isDark ? '#E2E8F0' : '#1E293B' },
                      ]}
                    >
                      {order.shipping_method?.includes('express')
                        ? '⚡ Express'
                        : order.pickup_order
                        ? '🏢 Pickup'
                        : '🚚 Standard'}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* ================= 4.5 USER-ONLY DELAY APOLOGY & REVISED SCHEDULE CARD ================= */}
            {deliverySchedule?.isRescheduled && (
              <View
                style={[
                  styles.rescheduleCard,
                  {
                    backgroundColor: isDark ? '#1C1917' : '#FFFBEB',
                    borderColor: isDark ? '#B45309' : '#FCD34D',
                  },
                ]}
              >
                {/* Header */}
                <View style={styles.rescheduleHeaderRow}>
                  <View style={styles.rescheduleIconCircle}>
                    <Text style={{ fontSize: 22 }}>📢</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={[styles.rescheduleTitle, { color: isDark ? '#FDE68A' : '#92400E' }]}>
                        Customer Apology & Schedule Notice
                      </Text>
                      <View style={styles.userOnlyPill}>
                        <Text style={styles.userOnlyPillText}>USER ONLY</Text>
                      </View>
                    </View>
                    <Text style={[styles.rescheduleSubtitle, { color: isDark ? '#D6D3D1' : '#B45309' }]}>
                      Automatic delivery revision • {deliverySchedule.methodLabel}
                    </Text>
                  </View>
                </View>

                {/* Apology Quote Box */}
                <View
                  style={[
                    styles.apologyQuoteBox,
                    {
                      backgroundColor: isDark ? '#292524' : '#FEF3C7',
                      borderColor: isDark ? '#78350F' : '#FCD34D',
                    },
                  ]}
                >
                  <Text style={[styles.apologyQuoteText, { color: isDark ? '#FEF08A' : '#78350F' }]}>
                    "{deliverySchedule.latestApologyMessage}"
                  </Text>
                </View>

                {/* Side-by-Side Comparison */}
                <View style={styles.scheduleComparisonRow}>
                  <View
                    style={[
                      styles.scheduleCompBox,
                      {
                        backgroundColor: isDark ? '#292524' : '#FFFFFF',
                        borderColor: isDark ? '#44403C' : '#E5E7EB',
                      },
                    ]}
                  >
                    <Text style={styles.scheduleCompLabel}>ORIGINAL TARGET (PRESERVED)</Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={[styles.scheduleCompValue, { color: isDark ? '#94A3B8' : '#64748B' }]}
                    >
                      {deliverySchedule.originalEstimate.fullFormatted}
                    </Text>
                    <Text style={[styles.scheduleCompMeta, { color: isDark ? '#78716C' : '#94A3B8' }]}>
                      Immutable baseline
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.scheduleCompBox,
                      {
                        backgroundColor: isDark ? '#2A1805' : '#FFF7ED',
                        borderColor: isDark ? '#B45309' : '#FDBA74',
                      },
                    ]}
                  >
                    <Text style={[styles.scheduleCompLabel, { color: '#C2410C' }]}>
                      {isDelivered ? 'DELIVERED AT' : 'CURRENT REVISED DEADLINE'}
                    </Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={[styles.scheduleCompValueBold, { color: PRIMARY_ORANGE }]}
                    >
                      {isDelivered && deliverySchedule.deliveredDetails
                        ? deliverySchedule.deliveredDetails.full
                        : deliverySchedule.currentEstimate.fullFormatted}
                    </Text>
                    <Text style={[styles.scheduleCompMeta, { color: '#EA580C' }]}>
                      {isDelivered
                        ? 'Handshake completed'
                        : `Rev #${deliverySchedule.revisionCount} (${deliverySchedule.shippingMethod === 'express' ? 'Next Day 9:00 PM' : '+2 Days'})`}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* ================= 4.6 COMPLETE DELIVERY TIMELINE & REVISION HISTORY (USER ONLY) ================= */}
            <View
              style={[
                styles.timelineCard,
                {
                  backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                  borderColor: isDark ? '#1E293B' : '#E2E8F0',
                },
              ]}
            >
              <View style={styles.timelineHeader}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={[styles.timelineMainTitle, { color: isDark ? '#F8FAFC' : BrandColors.navy }]}>
                      Delivery Timeline & Revision History
                    </Text>
                    <View style={styles.auditShieldBadge}>
                      <Text style={styles.auditShieldText}>AUDIT VERIFIED</Text>
                    </View>
                  </View>
                  <Text style={[styles.timelineSubText, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                    Chronological audit trail • Original schedule permanently retained
                  </Text>
                </View>
                {deliverySchedule && deliverySchedule.revisions.length > 2 && (
                  <TouchableOpacity
                    onPress={() => setRescheduleExpanded(!rescheduleExpanded)}
                    style={styles.expandTimelineBtn}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: PRIMARY_ORANGE }}>
                      {rescheduleExpanded ? 'Compact ▲' : 'All (' + (deliverySchedule.revisions.length + 1) + ') ▼'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Step-by-Step Chronological Trail */}
              <View style={styles.timelineStepContainer}>
                {/* 1. Original Estimated Delivery (Never Overwritten) */}
                <View style={styles.timelineStepRow}>
                  <View style={styles.timelineStepIconCol}>
                    <View style={[styles.timelineStepDot, { backgroundColor: '#3B82F6' }]}>
                      <Text style={{ fontSize: 10, color: '#FFFFFF', fontWeight: '900' }}>0</Text>
                    </View>
                    {(deliverySchedule?.revisions.length || isDelivered) ? (
                      <View style={[styles.timelineStepLine, { backgroundColor: isDark ? '#334155' : '#CBD5E1' }]} />
                    ) : null}
                  </View>
                  <View style={styles.timelineStepContent}>
                    <View style={styles.timelineStepHeaderRow}>
                      <Text style={[styles.timelineStepTitle, { color: isDark ? '#E2E8F0' : '#1E293B' }]}>
                        Original Estimated Delivery
                      </Text>
                      <View style={[styles.revisionTag, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                        <Text style={[styles.revisionTagText, { color: '#1D4ED8' }]}>ORIGINAL TARGET</Text>
                      </View>
                    </View>
                    <Text style={[styles.timelineStepTime, { color: isDark ? '#93C5FD' : '#2563EB' }]}>
                      {deliverySchedule?.originalEstimate.fullFormatted || expectedDelivery.fullLabel}
                    </Text>
                    <Text style={[styles.timelineStepDesc, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                      Initial {deliverySchedule?.methodLabel || 'order'} estimated schedule established at order placement. Preserved permanently for auditing.
                    </Text>
                  </View>
                </View>

                {/* 2. Revisions Trail (First Revised Delivery, Second Revised Delivery, ...) */}
                {deliverySchedule?.revisions.map((rev, index) => {
                  const isLast = index === (deliverySchedule?.revisions.length || 0) - 1;
                  const isCurrentActive = rev.isCurrent && !isDelivered;

                  return (
                    <View key={`deliv-rev-step-${rev.revisionNumber}`} style={styles.timelineStepRow}>
                      <View style={styles.timelineStepIconCol}>
                        <View
                          style={[
                            styles.timelineStepDot,
                            {
                              backgroundColor: isCurrentActive ? PRIMARY_ORANGE : '#F59E0B',
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 10, color: '#FFFFFF', fontWeight: '900' }}>
                            {rev.revisionNumber}
                          </Text>
                        </View>
                        {(!isLast || isDelivered) ? (
                          <View style={[styles.timelineStepLine, { backgroundColor: isDark ? '#334155' : '#CBD5E1' }]} />
                        ) : null}
                      </View>
                      <View style={styles.timelineStepContent}>
                        <View style={styles.timelineStepHeaderRow}>
                          <Text style={[styles.timelineStepTitle, { color: isDark ? '#E2E8F0' : '#1E293B' }]}>
                            {rev.label}
                          </Text>
                          <View
                            style={[
                              styles.revisionTag,
                              isCurrentActive
                                ? { backgroundColor: '#FFF7ED', borderColor: '#FDBA74' }
                                : {
                                    backgroundColor: isDark ? '#334155' : '#F1F5F9',
                                    borderColor: isDark ? '#475569' : '#E2E8F0',
                                  },
                            ]}
                          >
                            <Text
                              style={[
                                styles.revisionTagText,
                                {
                                  color: isCurrentActive
                                    ? '#C2410C'
                                    : isDark
                                    ? '#94A3B8'
                                    : '#64748B',
                                },
                              ]}
                            >
                              {isCurrentActive ? 'CURRENT ACTIVE DEADLINE' : 'SUPERSEDED'}
                            </Text>
                          </View>
                        </View>
                        <Text
                          style={[
                            styles.timelineStepTime,
                            {
                              color: isCurrentActive
                                ? PRIMARY_ORANGE
                                : isDark
                                ? '#CBD5E1'
                                : '#475569',
                              fontWeight: isCurrentActive ? '800' : '600',
                            },
                          ]}
                        >
                          {rev.revisedDeadline.fullFormatted}
                        </Text>
                        <Text style={[styles.timelineStepDesc, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                          {deliverySchedule.shippingMethod === 'express'
                            ? 'Prior deadline exceeded • Extended to next day at 9:00 PM'
                            : 'Prior deadline exceeded • Extended by 2 days from latest active date'}
                        </Text>
                      </View>
                    </View>
                  );
                })}

                {/* 3. Final Step: Successfully Delivered (Stops continuous rescheduling) */}
                {isDelivered && (
                  <View style={styles.timelineStepRow}>
                    <View style={styles.timelineStepIconCol}>
                      <View style={[styles.timelineStepDot, { backgroundColor: '#10B981' }]}>
                        <Text style={{ fontSize: 11, color: '#FFFFFF', fontWeight: '900' }}>✓</Text>
                      </View>
                    </View>
                    <View style={styles.timelineStepContent}>
                      <View style={styles.timelineStepHeaderRow}>
                        <Text style={[styles.timelineStepTitle, { color: '#059669' }]}>
                          Successfully Delivered
                        </Text>
                        <View style={[styles.revisionTag, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
                          <Text style={[styles.revisionTagText, { color: '#047857' }]}>FINAL STATUS</Text>
                        </View>
                      </View>
                      <Text style={[styles.timelineStepTime, { color: '#059669', fontWeight: '800' }]}>
                        {deliverySchedule?.deliveredDetails?.full || 'Confirmed Delivery Receipt'}
                      </Text>
                      <Text style={[styles.timelineStepDesc, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                        Automatic rescheduling stopped. Full delivery timeline and all revision records permanently archived for audit.
                      </Text>
                    </View>
                  </View>
                )}

                {/* If on schedule with no revisions yet */}
                {!deliverySchedule?.isRescheduled && !isDelivered && !isCancelled && (
                  <View style={styles.onScheduleNote}>
                    <Text style={{ fontSize: 16 }}>⏱️</Text>
                    <Text style={[styles.onScheduleNoteText, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                      Shipment is currently on schedule for {deliverySchedule?.originalEstimate.fullFormatted || expectedDelivery.fullLabel}. The continuous rescheduling engine is monitoring transit conditions.
                    </Text>
                  </View>
                )}
              </View>

              {/* Separation & Security Guarantee */}
              <View style={[styles.auditFooter, { borderTopColor: isDark ? '#1E293B' : '#F1F5F9' }]}>
                <Text style={styles.auditFooterIcon}>🛡️</Text>
                <Text style={[styles.auditFooterText, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                  Customer-Only Privacy: Rescheduled delivery timelines and apology notices are displayed exclusively on your user account. Delivery partners operate under standard dispatch manifests.
                </Text>
              </View>
            </View>

            {/* ================= AWAITING CONFIRMATION STATE ================= */}
            {!isCancelled && !isApproved && (
              <View
                style={[
                  styles.awaitingCard,
                  {
                    backgroundColor: isDark ? '#292524' : '#FFFBEB',
                    borderColor: isDark ? '#78350F' : '#FCD34D',
                  },
                ]}
              >
                <View style={styles.awaitingTopRow}>
                  <Text style={styles.awaitingHourglassIcon}>⏳</Text>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.awaitingTitle,
                        { color: isDark ? '#FBBF24' : '#D97706' },
                      ]}
                    >
                      Order Awaiting Distributor Verification
                    </Text>
                    <Text
                      style={[
                        styles.awaitingBody,
                        { color: isDark ? '#FDE68A' : '#B45309' },
                      ]}
                    >
                      Your order has been recorded into the warehouse ERP and is queued for manager review. Live GPS route and fulfillment tracking will activate as soon as confirmation is granted.
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* ================= ORDER CANCELLED STATE ================= */}
            {isCancelled && (
              <View
                style={[
                  styles.cancelledCard,
                  {
                    backgroundColor: isDark ? '#450A0A' : '#FEE2E2',
                    borderColor: isDark ? '#991B1B' : '#FCA5A5',
                  },
                ]}
              >
                <Text style={styles.cancelledIcon}>❌</Text>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.cancelledTitle,
                      { color: isDark ? '#F87171' : '#B91C1C' },
                    ]}
                  >
                    Shipment Cancelled
                  </Text>
                  <Text
                    style={[
                      styles.cancelledBody,
                      { color: isDark ? '#FCA5A5' : '#7F1D1D' },
                    ]}
                  >
                    This order transaction has been cancelled. For queries or refund assistance, contact Ashirwad Enterprises priority wholesale support.
                  </Text>
                </View>
              </View>
            )}

            {/* ================= 5. THE ANIMATED FULFILLMENT JOURNEY ================= */}
            {!isCancelled && isApproved && (
              <View
                style={[
                  styles.journeyMasterCard,
                  {
                    backgroundColor: isDark ? CARD_DARK : '#FFFFFF',
                    borderColor: isDark ? '#1E293B' : '#E2E8F0',
                  },
                ]}
              >
                {/* Journey Card Header */}
                <View style={styles.journeyHeaderRow}>
                  <View>
                    <Text
                      style={[
                        styles.journeyMasterTitle,
                        { color: isDark ? '#F8FAFC' : '#0F172A' },
                      ]}
                    >
                      Live Fulfillment Journey
                    </Text>
                    <Text
                      style={[
                        styles.journeyMasterSub,
                        { color: isDark ? '#94A3B8' : '#64748B' },
                      ]}
                    >
                      Real-time animated dispatch & milestone pipeline
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.verifiedBadgePill,
                      { backgroundColor: isDark ? '#064E3B' : '#ECFDF5' },
                    ]}
                  >
                    <Text style={[styles.verifiedBadgeText, { color: EMERALD_GREEN }]}>
                      ✓ Live Verified
                    </Text>
                  </View>
                </View>

                {/* --- HORIZONTAL STEPPER OVERVIEW WITH ANIMATED FILL --- */}
                <View
                  style={[
                    styles.stepperSummaryBox,
                    {
                      backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
                      borderColor: isDark ? '#1E293B' : '#E2E8F0',
                    },
                  ]}
                >
                  {/* Background Track Line */}
                  <View
                    style={[
                      styles.stepperTrackBg,
                      { backgroundColor: isDark ? '#334155' : '#E2E8F0' },
                    ]}
                  />

                  {/* Animated Foreground Fill Line */}
                  <Animated.View
                    style={[
                      styles.stepperTrackFill,
                      {
                        width: journeyProgressAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: ['0%', '100%'],
                        }),
                        backgroundColor: PRIMARY_ORANGE,
                      },
                    ]}
                  />

                  {/* 7 Mini Step Dots */}
                  <View style={styles.stepperNodesRow}>
                    {milestones.map((st, sIdx) => {
                      const isNodeDone = st.completed;
                      const isNodeCur = st.isCurrent;

                      return (
                        <View key={st.key} style={styles.miniStepCol}>
                          <View
                            style={[
                              styles.miniStepCircle,
                              {
                                backgroundColor: isNodeCur
                                  ? PRIMARY_ORANGE
                                  : isNodeDone
                                  ? EMERALD_GREEN
                                  : isDark
                                  ? '#1E293B'
                                  : '#E2E8F0',
                                borderColor: isNodeCur
                                  ? '#FFF'
                                  : isNodeDone
                                  ? '#86EFAC'
                                  : isDark
                                  ? '#475569'
                                  : '#CBD5E1',
                              },
                            ]}
                          >
                            <Text style={styles.miniStepIconText}>
                              {isNodeDone && !isNodeCur ? '✓' : st.icon}
                            </Text>
                          </View>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.miniStepLabel,
                              {
                                color: isNodeCur
                                  ? PRIMARY_ORANGE
                                  : isNodeDone
                                  ? isDark
                                    ? '#E2E8F0'
                                    : '#1E293B'
                                  : isDark
                                  ? '#64748B'
                                  : '#94A3B8',
                                fontWeight: isNodeCur ? '800' : '500',
                              },
                            ]}
                          >
                            {st.label.split(' ')[0]}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>

                {/* --- VERTICAL DETAILED ANIMATED MILESTONE PIPELINE --- */}
                <View style={styles.timelineVerticalList}>
                  {milestones.map((stage, idx) => {
                    const isLast = idx === milestones.length - 1;

                    return (
                      <View key={stage.key} style={styles.timelineStageRow}>
                        {/* LEFT COLUMN: Node + Connector Beam */}
                        <View style={styles.nodeColumn}>
                          {/* Animated Halo on Active Stage */}
                          {stage.isCurrent && (
                            <>
                              <Animated.View
                                style={[
                                  styles.activeHaloRing,
                                  {
                                    borderColor: PRIMARY_ORANGE,
                                    opacity: pulseOpacity,
                                    transform: [{ scale: pulseAnim }],
                                  },
                                ]}
                              />
                              <View style={[styles.activeInnerRing, { backgroundColor: '#FFEDD5' }]} />
                            </>
                          )}

                          {/* Node Icon Circle */}
                          <View
                            style={[
                              styles.nodeCircle,
                              {
                                backgroundColor: stage.isCurrent
                                  ? PRIMARY_ORANGE
                                  : stage.completed
                                  ? EMERALD_GREEN
                                  : isDark
                                  ? '#1E293B'
                                  : '#F1F5F9',
                                borderColor: stage.isCurrent
                                  ? PRIMARY_ORANGE
                                  : stage.completed
                                  ? EMERALD_GREEN
                                  : isDark
                                  ? '#334155'
                                  : '#CBD5E1',
                              },
                            ]}
                          >
                            <Text style={styles.nodeGlyph}>
                              {stage.completed && !stage.isCurrent ? '✓' : stage.icon}
                            </Text>
                          </View>

                          {/* Connector Line between stages */}
                          {!isLast && (
                            <View
                              style={[
                                styles.connectorLine,
                                {
                                  backgroundColor: stage.completed
                                    ? EMERALD_GREEN
                                    : isDark
                                    ? '#334155'
                                    : '#E2E8F0',
                                },
                              ]}
                            />
                          )}
                        </View>

                        {/* RIGHT COLUMN: Milestone Card */}
                        <View
                          style={[
                            styles.milestoneCard,
                            {
                              backgroundColor: stage.isCurrent
                                ? isDark
                                  ? '#1A2438'
                                  : '#FFF8F2'
                                : stage.completed
                                ? isDark
                                  ? '#111C2E'
                                  : '#FAFCFF'
                                : isDark
                                ? '#0F172A'
                                : '#F8FAFC',
                              borderColor: stage.isCurrent
                                ? PRIMARY_ORANGE
                                : stage.completed
                                ? isDark
                                  ? '#1E3A5F'
                                  : '#E0E7FF'
                                : isDark
                                ? '#1E293B'
                                : '#F1F5F9',
                            },
                          ]}
                        >
                          {/* Stage Title + Status Pill */}
                          <View style={styles.stageTitleRow}>
                            <View style={styles.stageTitleLeft}>
                              <Text
                                style={[
                                  styles.stageTitleText,
                                  {
                                    color: stage.isCurrent
                                      ? PRIMARY_ORANGE
                                      : stage.completed
                                      ? isDark
                                        ? '#FFFFFF'
                                        : '#0F172A'
                                      : isDark
                                      ? '#64748B'
                                      : '#94A3B8',
                                  },
                                ]}
                              >
                                {stage.label}
                              </Text>
                              {stage.isCurrent && (
                                <Animated.View
                                  style={[
                                    styles.liveBadgeWrapper,
                                    { transform: [{ translateY: bobAnim }] },
                                  ]}
                                >
                                  <Text style={styles.liveVehicleIcon}>
                                    {stage.key === 'out_for_delivery'
                                      ? '🛵 IN TRANSIT'
                                      : stage.key === 'dispatched'
                                      ? '🚚 ON HIGHWAY'
                                      : '⚡ ACTIVE'}
                                  </Text>
                                </Animated.View>
                              )}
                            </View>

                            <View
                              style={[
                                styles.stageStatusPill,
                                {
                                  backgroundColor: stage.isCurrent
                                    ? '#FFEDD5'
                                    : stage.completed
                                    ? '#DCFCE7'
                                    : isDark
                                    ? '#1E293B'
                                    : '#F1F5F9',
                                  borderColor: stage.isCurrent
                                    ? '#FDBA74'
                                    : stage.completed
                                    ? '#86EFAC'
                                    : isDark
                                    ? '#334155'
                                    : '#E2E8F0',
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.stageStatusPillText,
                                  {
                                    color: stage.isCurrent
                                      ? '#C2410C'
                                      : stage.completed
                                      ? '#15803D'
                                      : isDark
                                      ? '#64748B'
                                      : '#94A3B8',
                                  },
                                ]}
                              >
                                {stage.statusBadgeText}
                              </Text>
                            </View>
                          </View>

                          {/* EXACT DATE & TIME BADGE (STRICTLY FROM DATABASE) */}
                          {stage.reachedAt ? (
                            <View
                              style={[
                                styles.dateTimeChipRow,
                                {
                                  backgroundColor: isDark ? '#0B1120' : '#FFFFFF',
                                  borderColor: stage.isCurrent
                                    ? PRIMARY_ORANGE
                                    : isDark
                                    ? '#1E293B'
                                    : '#E2E8F0',
                                },
                              ]}
                            >
                              <View style={styles.dateTimeBadgeGroup}>
                                <Text style={styles.dateTimeGlyph}>📅</Text>
                                <Text
                                  style={[
                                    styles.dateTimeText,
                                    { color: isDark ? '#F1F5F9' : '#0F172A' },
                                  ]}
                                >
                                  {stage.displayDate}
                                </Text>
                              </View>

                              <View
                                style={[
                                  styles.dateTimeDivider,
                                  { backgroundColor: isDark ? '#334155' : '#E2E8F0' },
                                ]}
                              />

                              <View style={styles.dateTimeBadgeGroup}>
                                <Text style={styles.dateTimeGlyph}>⏰</Text>
                                <Text
                                  style={[
                                    styles.dateTimeText,
                                    {
                                      color: stage.isCurrent
                                        ? PRIMARY_ORANGE
                                        : isDark
                                        ? '#F1F5F9'
                                        : '#0F172A',
                                      fontWeight: '700',
                                    },
                                  ]}
                                >
                                  {stage.displayTime}
                                </Text>
                              </View>
                            </View>
                          ) : null}

                          {/* Stage Narrative Description */}
                          <Text
                            style={[
                              styles.stageDescText,
                              { color: isDark ? '#94A3B8' : '#475569' },
                            ]}
                          >
                            {stage.desc}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

            {/* ================= 6. ASSIGNED DELIVERY EXECUTIVE CARD ================= */}
            {deliveryPartner && !isCancelled && isApproved && (
              <View
                style={[
                  styles.partnerMasterCard,
                  {
                    backgroundColor: isDark ? CARD_DARK : '#FFFFFF',
                    borderColor: isDark ? '#1E293B' : '#E2E8F0',
                  },
                ]}
              >
                <View style={styles.partnerTopLayout}>
                  <View style={styles.partnerAvatarCircle}>
                    <Text style={styles.partnerAvatarInitial}>
                      {(deliveryPartner.name || 'D').charAt(0).toUpperCase()}
                    </Text>
                    <View style={styles.partnerVerifiedDot}>
                      <Text style={styles.partnerVerifiedCheck}>✓</Text>
                    </View>
                  </View>

                  <View style={styles.partnerMetaCol}>
                    <View style={styles.partnerNameRow}>
                      <Text
                        style={[
                          styles.partnerNameTitle,
                          { color: isDark ? '#FFFFFF' : '#0F172A' },
                        ]}
                      >
                        {deliveryPartner.name}
                      </Text>
                      <View style={styles.verifiedPartnerPill}>
                        <Text style={styles.verifiedPartnerPillText}>Verified Courier</Text>
                      </View>
                    </View>
                    <Text
                      style={[
                        styles.partnerHubText,
                        { color: isDark ? '#94A3B8' : '#64748B' },
                      ]}
                    >
                      📍 {deliveryPartner.assigned_area || 'Patna Central Hub'} Logistics Fleet
                    </Text>
                    {deliveryPartner.vehicle_number ? (
                      <View style={styles.vehiclePlatePill}>
                        <Text style={styles.vehiclePlateText}>
                          🚗 Vehicle: {deliveryPartner.vehicle_number}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                {/* Call & Message Action Buttons */}
                {deliveryPartner.mobile_number && (
                  <View style={styles.partnerActionsRow}>
                    <TouchableOpacity
                      style={[styles.partnerCallBtn, { backgroundColor: PRIMARY_ORANGE }]}
                      onPress={() => handleCallPartner(deliveryPartner.mobile_number)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.partnerCallBtnText}>
                        📞 Call Courier
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.partnerMsgBtn,
                        {
                          backgroundColor: isDark ? '#0F172A' : '#F1F5F9',
                          borderColor: isDark ? '#334155' : '#CBD5E1',
                        },
                      ]}
                      onPress={() => handleMessagePartner(deliveryPartner.mobile_number)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.partnerMsgBtnText,
                          { color: isDark ? '#FFFFFF' : '#0F172A' },
                        ]}
                      >
                        💬 SMS
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                <Text style={[styles.partnerPrivacyNote, { color: isDark ? '#64748B' : '#94A3B8' }]}>
                  🛡️ Contact calls are encrypted and monitored for wholesale logistics safety.
                </Text>
              </View>
            )}

            {/* ================= 7. ROUTE & DESTINATION HUB CARD ================= */}
            <View
              style={[
                styles.routeCard,
                {
                  backgroundColor: isDark ? CARD_DARK : '#FFFFFF',
                  borderColor: isDark ? '#1E293B' : '#E2E8F0',
                },
              ]}
            >
              <View style={styles.routeHeaderRow}>
                <Text style={styles.routeHeaderIcon}>🗺️</Text>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.routeHeaderTitle,
                      { color: isDark ? '#FFFFFF' : '#0F172A' },
                    ]}
                  >
                    Logistics Route & Delivery Hub
                  </Text>
                  <Text
                    style={[
                      styles.routeHeaderSub,
                      { color: isDark ? '#94A3B8' : '#64748B' },
                    ]}
                  >
                    Origin warehouse to verified merchant delivery gate
                  </Text>
                </View>
              </View>

              <View style={styles.routePointsContainer}>
                {/* Origin */}
                <View style={styles.routePointRow}>
                  <View style={styles.routePointIconCol}>
                    <View style={[styles.routePointDot, { backgroundColor: DEEP_NAVY }]} />
                    <View
                      style={[
                        styles.routePointLine,
                        { backgroundColor: isDark ? '#334155' : '#E2E8F0' },
                      ]}
                    />
                  </View>
                  <View style={styles.routePointTextCol}>
                    <Text style={styles.routePointLabel}>ORIGIN WAREHOUSE</Text>
                    <Text
                      style={[
                        styles.routePointName,
                        { color: isDark ? '#FFFFFF' : '#0F172A' },
                      ]}
                    >
                      Ashirwad Central Logistics & Cold Storage
                    </Text>
                    <Text
                      style={[
                        styles.routePointSub,
                        { color: isDark ? '#94A3B8' : '#64748B' },
                      ]}
                    >
                      Patna Industrial Area, Bihar
                    </Text>
                  </View>
                </View>

                {/* Destination */}
                <View style={styles.routePointRow}>
                  <View style={styles.routePointIconCol}>
                    <View style={[styles.routePointDot, { backgroundColor: PRIMARY_ORANGE }]} />
                  </View>
                  <View style={styles.routePointTextCol}>
                    <Text style={styles.routePointLabel}>DESTINATION GATE</Text>
                    <Text
                      style={[
                        styles.routePointName,
                        { color: isDark ? '#FFFFFF' : '#0F172A' },
                      ]}
                    >
                      {destinationAddress?.address_line || 'Main Registered Business Gate'}
                    </Text>
                    <Text
                      style={[
                        styles.routePointSub,
                        { color: isDark ? '#94A3B8' : '#64748B' },
                      ]}
                    >
                      {destinationAddress?.district ? `${destinationAddress.district}, ` : ''}
                      {destinationAddress?.state || 'Bihar'} - {destinationAddress?.pincode || '800008'}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* ================= 8. ORDER ITEMS BREAKDOWN (COLLAPSIBLE) ================= */}
            {orderItems.length > 0 && (
              <View
                style={[
                  styles.accordionMasterCard,
                  {
                    backgroundColor: isDark ? CARD_DARK : '#FFFFFF',
                    borderColor: isDark ? '#1E293B' : '#E2E8F0',
                  },
                ]}
              >
                <TouchableOpacity
                  style={styles.accordionHeaderBtn}
                  onPress={() => setItemsExpanded((prev) => !prev)}
                  activeOpacity={0.7}
                >
                  <View style={styles.accordionHeaderLeft}>
                    <Text style={styles.accordionHeaderIcon}>📦</Text>
                    <View>
                      <Text
                        style={[
                          styles.accordionHeaderTitle,
                          { color: isDark ? '#FFFFFF' : '#0F172A' },
                        ]}
                      >
                        Packaged Items ({orderItems.length})
                      </Text>
                      <Text
                        style={[
                          styles.accordionHeaderSub,
                          { color: isDark ? '#94A3B8' : '#64748B' },
                        ]}
                      >
                        Wholesale verified inventory
                      </Text>
                    </View>
                  </View>
                  <View
                    style={[
                      styles.chevronPill,
                      { backgroundColor: isDark ? '#0F172A' : '#F1F5F9' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chevronText,
                        { color: isDark ? '#FFFFFF' : '#0F172A' },
                      ]}
                    >
                      {itemsExpanded ? '▲ Hide' : '▼ View'}
                    </Text>
                  </View>
                </TouchableOpacity>

                {itemsExpanded && (
                  <View style={styles.accordionBodyContent}>
                    {orderItems.map((item, idx) => {
                      const itemName = item.product_name || item.name || 'Product Item';
                      const itemQty = item.quantity || item.qty || 1;
                      const itemPrice = Number(item.unit_price || item.price || 0);
                      const itemTotal = Number(item.line_total || itemPrice * itemQty);

                      return (
                        <View
                          key={idx}
                          style={[
                            styles.itemEntryRow,
                            {
                              borderBottomColor: isDark ? '#1E293B' : '#F1F5F9',
                              borderBottomWidth: idx === orderItems.length - 1 ? 0 : 1,
                            },
                          ]}
                        >
                          <View style={styles.itemMetaCol}>
                            <Text
                              style={[
                                styles.itemNameText,
                                { color: isDark ? '#FFFFFF' : '#0F172A' },
                              ]}
                            >
                              {itemName}
                            </Text>
                            <Text
                              style={[
                                styles.itemQtyRateText,
                                { color: isDark ? '#94A3B8' : '#64748B' },
                              ]}
                            >
                              Quantity: {itemQty} Units × {formatCurrency(itemPrice)}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.itemTotalAmount,
                              { color: isDark ? '#FFFFFF' : '#0F172A' },
                            ]}
                          >
                            {formatCurrency(itemTotal)}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            )}

            {/* ================= 9. INVOICE & TAX SUMMARY (COLLAPSIBLE) ================= */}
            <View
              style={[
                styles.accordionMasterCard,
                {
                  backgroundColor: isDark ? CARD_DARK : '#FFFFFF',
                  borderColor: isDark ? '#1E293B' : '#E2E8F0',
                },
              ]}
            >
              <TouchableOpacity
                style={styles.accordionHeaderBtn}
                onPress={() => setReceiptExpanded((prev) => !prev)}
                activeOpacity={0.7}
              >
                <View style={styles.accordionHeaderLeft}>
                  <Text style={styles.accordionHeaderIcon}>🧾</Text>
                  <View>
                    <Text
                      style={[
                        styles.accordionHeaderTitle,
                        { color: isDark ? '#FFFFFF' : '#0F172A' },
                      ]}
                    >
                      Invoice & Financial Breakdown
                    </Text>
                    <Text
                      style={[
                        styles.accordionHeaderSub,
                        { color: isDark ? '#94A3B8' : '#64748B' },
                      ]}
                    >
                      GST, logistics charge & payable total
                    </Text>
                  </View>
                </View>
                <View
                  style={[
                    styles.chevronPill,
                    { backgroundColor: isDark ? '#0F172A' : '#F1F5F9' },
                  ]}
                >
                  <Text
                    style={[
                      styles.chevronText,
                      { color: isDark ? '#FFFFFF' : '#0F172A' },
                    ]}
                  >
                    {receiptExpanded ? '▲ Hide' : '▼ View'}
                  </Text>
                </View>
              </TouchableOpacity>

              {receiptExpanded && (
                <View style={styles.accordionBodyContent}>
                  <View style={styles.invoiceLineRow}>
                    <Text
                      style={[
                        styles.invoiceLabel,
                        { color: isDark ? '#94A3B8' : '#64748B' },
                      ]}
                    >
                      Order Placed Timestamp
                    </Text>
                    <Text
                      style={[
                        styles.invoiceVal,
                        { color: isDark ? '#FFFFFF' : '#0F172A' },
                      ]}
                    >
                      {formatDateTimeDetails(order.created_at).full}
                    </Text>
                  </View>

                  {order.subtotal ? (
                    <View style={styles.invoiceLineRow}>
                      <Text
                        style={[
                          styles.invoiceLabel,
                          { color: isDark ? '#94A3B8' : '#64748B' },
                        ]}
                      >
                        Subtotal (Excl. Tax)
                      </Text>
                      <Text
                        style={[
                          styles.invoiceVal,
                          { color: isDark ? '#FFFFFF' : '#0F172A' },
                        ]}
                      >
                        {formatCurrency(order.subtotal)}
                      </Text>
                    </View>
                  ) : null}

                  {Number(order.discount_total || 0) > 0 && (
                    <View style={styles.invoiceLineRow}>
                      <Text style={[styles.invoiceLabel, { color: EMERALD_GREEN }]}>
                        Special Volume Discount
                      </Text>
                      <Text style={[styles.invoiceVal, { color: EMERALD_GREEN }]}>
                        - {formatCurrency(order.discount_total)}
                      </Text>
                    </View>
                  )}

                  {Number(order.gst_amount || 0) > 0 && (
                    <View style={styles.invoiceLineRow}>
                      <Text
                        style={[
                          styles.invoiceLabel,
                          { color: isDark ? '#94A3B8' : '#64748B' },
                        ]}
                      >
                        GST (Central + State Tax)
                      </Text>
                      <Text
                        style={[
                          styles.invoiceVal,
                          { color: isDark ? '#FFFFFF' : '#0F172A' },
                        ]}
                      >
                        {formatCurrency(order.gst_amount)}
                      </Text>
                    </View>
                  )}

                  <View style={styles.invoiceLineRow}>
                    <Text
                      style={[
                        styles.invoiceLabel,
                        { color: isDark ? '#94A3B8' : '#64748B' },
                      ]}
                    >
                      Logistics / Delivery Surcharge
                    </Text>
                    <Text
                      style={[
                        styles.invoiceVal,
                        { color: isDark ? '#FFFFFF' : '#0F172A' },
                      ]}
                    >
                      {Number(order.shipping_fee || 0) > 0
                        ? formatCurrency(order.shipping_fee)
                        : 'FREE EXPRESS'}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.invoiceTotalDividerRow,
                      { borderTopColor: isDark ? '#334155' : '#E2E8F0' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.invoiceGrandTotalLabel,
                        { color: isDark ? '#FFFFFF' : '#0F172A' },
                      ]}
                    >
                      Grand Total Amount
                    </Text>
                    <Text style={[styles.invoiceGrandTotalValue, { color: PRIMARY_ORANGE }]}>
                      {formatCurrency(order.total_amount || 0)}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </>
        ) : (
          /* ================= EMPTY STATE ================= */
          <View
            style={[
              styles.emptyOrderBox,
              {
                backgroundColor: isDark ? CARD_DARK : '#FFFFFF',
                borderColor: isDark ? '#1E293B' : '#E2E8F0',
              },
            ]}
          >
            <Text style={styles.emptyOrderIcon}>🔍</Text>
            <Text
              style={[
                styles.emptyOrderTitle,
                { color: isDark ? '#FFFFFF' : '#0F172A' },
              ]}
            >
              No Shipment Selected
            </Text>
            <Text
              style={[
                styles.emptyOrderSub,
                { color: isDark ? '#94A3B8' : '#64748B' },
              ]}
            >
              Please enter an Order ID or tap any order from the top selector carousel to monitor real-time tracking.
            </Text>
          </View>
        )}

        {/* BOTTOM SPACING */}
        <View style={{ height: 60 }} />
      </ScrollView>
    </Animated.View>
  );
};

// ================= STYLESHEET =================
const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingGlowBox: {
    padding: 32,
    alignItems: 'center',
    borderRadius: 24,
  },
  loadingTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 18,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  loadingSubtitle: {
    fontSize: 13,
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 260,
  },

  // 1. Top Bar
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backPillBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
  backPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  radarPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    gap: 6,
  },
  radarDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: EMERALD_GREEN,
  },
  radarPillText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  topActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconActionGlyph: {
    fontSize: 15,
  },

  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },

  // 2. Search Drawer Card
  searchDrawerCard: {
    padding: 16,
    borderRadius: 20,
    borderWidth: 1.5,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  searchHeaderRow: {
    marginBottom: 12,
  },
  searchDrawerTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  searchDrawerSub: {
    fontSize: 12,
    marginTop: 2,
  },
  searchInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  searchInputField: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 13,
  },
  searchSubmitBtn: {
    height: 44,
    paddingHorizontal: 20,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchSubmitBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  searchErrorNotice: {
    marginTop: 8,
    fontSize: 12,
    color: '#EF4444',
    fontWeight: '600',
  },
  searchSuggestionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 8,
  },
  searchSuggestionsLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  searchSuggestionChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    marginRight: 6,
  },
  searchSuggestionChipText: {
    fontSize: 11,
    fontWeight: '700',
  },

  // 3. Quick Switch Carousel
  quickSwitchWrapper: {
    marginBottom: 16,
  },
  quickSwitchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  quickSwitchTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  quickSwitchCount: {
    fontSize: 11,
    fontWeight: '700',
  },
  quickSwitchScroll: {
    gap: 10,
    paddingRight: 10,
  },
  quickSwitchCard: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    minWidth: 150,
  },
  quickSwitchCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  quickSwitchRef: {
    fontSize: 13,
    fontWeight: '800',
  },
  selectedPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  quickSwitchCardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  quickSwitchAmount: {
    fontSize: 12,
    fontWeight: '800',
  },
  quickSwitchStatus: {
    fontSize: 10,
    fontWeight: '700',
  },

  // 4. Hero Live Order Card
  heroContainer: {
    borderRadius: 24,
    borderWidth: 1.5,
    overflow: 'hidden',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 4,
  },
  heroAccentBar: {
    height: 5,
    backgroundColor: PRIMARY_ORANGE,
    width: '100%',
  },
  heroInnerPadding: {
    padding: 18,
  },
  heroTopMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  orderRefPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 14,
    gap: 4,
  },
  orderRefPrefix: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
  },
  orderRefValue: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  orderRefCopyGlyph: {
    fontSize: 11,
    color: PRIMARY_ORANGE,
    fontWeight: '700',
  },
  heroStatusPill: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  heroStatusText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  heroMainHeadline: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.4,
    marginBottom: 14,
  },
  etaBannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 18,
    borderWidth: 1.2,
    marginBottom: 16,
    gap: 12,
  },
  etaVehicleIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFEDD5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  etaVehicleGlyph: {
    fontSize: 22,
  },
  etaTextCol: {
    flex: 1,
  },
  etaTitleText: {
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 18,
  },
  etaSyncMetaText: {
    fontSize: 11,
    marginTop: 2,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  metricTile: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 14,
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  metricValueBold: {
    fontSize: 12,
    fontWeight: '900',
  },
  metricValue: {
    fontSize: 11,
    fontWeight: '700',
  },

  // Awaiting & Cancelled Cards
  awaitingCard: {
    padding: 16,
    borderRadius: 20,
    borderWidth: 1.5,
    marginBottom: 16,
  },
  awaitingTopRow: {
    flexDirection: 'row',
    gap: 12,
  },
  awaitingHourglassIcon: {
    fontSize: 24,
  },
  awaitingTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  awaitingBody: {
    fontSize: 12,
    lineHeight: 17,
  },
  cancelledCard: {
    flexDirection: 'row',
    padding: 16,
    borderRadius: 20,
    borderWidth: 1.5,
    marginBottom: 16,
    gap: 12,
  },
  cancelledIcon: {
    fontSize: 24,
  },
  cancelledTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  cancelledBody: {
    fontSize: 12,
    lineHeight: 17,
  },

  // 5. The Animated Fulfillment Journey
  journeyMasterCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 18,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 3,
  },
  journeyHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    gap: 8,
  },
  journeyMasterTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.3,
    flexShrink: 1,
  },
  journeyMasterSub: {
    fontSize: 12,
    marginTop: 2,
  },
  verifiedBadgePill: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 14,
    flexShrink: 0,
  },
  verifiedBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },

  // Stepper Overview Box
  stepperSummaryBox: {
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 10,
    marginBottom: 20,
    position: 'relative',
  },
  stepperTrackBg: {
    position: 'absolute',
    top: 26,
    left: 24,
    right: 24,
    height: 3,
    borderRadius: 2,
  },
  stepperTrackFill: {
    position: 'absolute',
    top: 26,
    left: 24,
    height: 3,
    borderRadius: 2,
  },
  stepperNodesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  miniStepCol: {
    alignItems: 'center',
    width: (SCREEN_WIDTH - 84) / 7,
  },
  miniStepCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
    zIndex: 2,
  },
  miniStepIconText: {
    fontSize: 11,
    color: '#FFFFFF',
    fontWeight: '800',
  },
  miniStepLabel: {
    fontSize: 8,
    textAlign: 'center',
  },

  // Vertical Detailed Timeline
  timelineVerticalList: {
    marginTop: 4,
  },
  timelineStageRow: {
    flexDirection: 'row',
    marginBottom: 14,
  },
  nodeColumn: {
    alignItems: 'center',
    width: 44,
    marginRight: 10,
    position: 'relative',
  },
  activeHaloRing: {
    position: 'absolute',
    top: -6,
    left: 0,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    zIndex: 1,
  },
  activeInnerRing: {
    position: 'absolute',
    top: -2,
    left: 4,
    width: 36,
    height: 36,
    borderRadius: 18,
    zIndex: 1,
  },
  nodeCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
  },
  nodeGlyph: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '800',
  },
  connectorLine: {
    width: 2.5,
    flex: 1,
    marginVertical: 4,
    borderRadius: 2,
  },
  milestoneCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1.2,
    padding: 14,
  },
  stageTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  stageTitleLeft: {
    flex: 1,
    marginRight: 8,
  },
  stageTitleText: {
    fontSize: 15,
    fontWeight: '800',
  },
  liveBadgeWrapper: {
    marginTop: 3,
  },
  liveVehicleIcon: {
    fontSize: 10,
    fontWeight: '800',
    color: PRIMARY_ORANGE,
    letterSpacing: 0.4,
  },
  stageStatusPill: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  stageStatusPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  dateTimeChipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  dateTimeBadgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dateTimeGlyph: {
    fontSize: 12,
  },
  dateTimeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  dateTimeDivider: {
    width: 1,
    height: 12,
    marginHorizontal: 8,
  },
  stageDescText: {
    fontSize: 12,
    lineHeight: 17,
  },

  // 6. Delivery Executive Card
  partnerMasterCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 18,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  partnerTopLayout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
  },
  partnerAvatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: PRIMARY_ORANGE,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  partnerAvatarInitial: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  partnerVerifiedDot: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: EMERALD_GREEN,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  partnerVerifiedCheck: {
    fontSize: 10,
    color: '#FFFFFF',
    fontWeight: '900',
  },
  partnerMetaCol: {
    flex: 1,
  },
  partnerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  partnerNameTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  verifiedPartnerPill: {
    backgroundColor: '#DCFCE7',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  verifiedPartnerPillText: {
    fontSize: 10,
    color: '#15803D',
    fontWeight: '800',
  },
  partnerHubText: {
    fontSize: 12,
    marginTop: 2,
  },
  vehiclePlatePill: {
    marginTop: 4,
    alignSelf: 'flex-start',
    backgroundColor: '#F1F5F9',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  vehiclePlateText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  partnerActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  partnerCallBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  partnerCallBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  partnerMsgBtn: {
    width: 74,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  partnerMsgBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  partnerPrivacyNote: {
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 15,
  },

  // 7. Route Card
  routeCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 18,
    marginBottom: 16,
  },
  routeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  routeHeaderIcon: {
    fontSize: 22,
  },
  routeHeaderTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  routeHeaderSub: {
    fontSize: 12,
    marginTop: 2,
  },
  routePointsContainer: {
    paddingLeft: 4,
  },
  routePointRow: {
    flexDirection: 'row',
  },
  routePointIconCol: {
    width: 24,
    alignItems: 'center',
  },
  routePointDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginTop: 2,
  },
  routePointLine: {
    width: 2,
    height: 42,
    marginVertical: 2,
  },
  routePointTextCol: {
    flex: 1,
    paddingLeft: 10,
    paddingBottom: 14,
  },
  routePointLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  routePointName: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  routePointSub: {
    fontSize: 12,
    marginTop: 2,
  },

  // 8 & 9. Accordions (Items & Invoice)
  accordionMasterCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    overflow: 'hidden',
    marginBottom: 16,
  },
  accordionHeaderBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 18,
  },
  accordionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  accordionHeaderIcon: {
    fontSize: 22,
  },
  accordionHeaderTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  accordionHeaderSub: {
    fontSize: 12,
    marginTop: 2,
  },
  chevronPill: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  chevronText: {
    fontSize: 11,
    fontWeight: '700',
  },
  accordionBodyContent: {
    paddingHorizontal: 18,
    paddingBottom: 16,
  },
  itemEntryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  itemMetaCol: {
    flex: 1,
    marginRight: 10,
  },
  itemNameText: {
    fontSize: 14,
    fontWeight: '700',
  },
  itemQtyRateText: {
    fontSize: 12,
    marginTop: 2,
  },
  itemTotalAmount: {
    fontSize: 14,
    fontWeight: '800',
  },
  invoiceLineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  invoiceLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  invoiceVal: {
    fontSize: 13,
    fontWeight: '700',
  },
  invoiceTotalDividerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    marginTop: 6,
    borderTopWidth: 1.2,
  },
  invoiceGrandTotalLabel: {
    fontSize: 16,
    fontWeight: '900',
  },
  invoiceGrandTotalValue: {
    fontSize: 20,
    fontWeight: '900',
  },

  // Empty Box
  emptyOrderBox: {
    padding: 32,
    borderRadius: 24,
    borderWidth: 1.5,
    alignItems: 'center',
    marginVertical: 20,
  },
  emptyOrderIcon: {
    fontSize: 36,
    marginBottom: 12,
  },
  emptyOrderTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 6,
  },
  emptyOrderSub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },

  // Rescheduled Mini Badges inside Hero Card
  rescheduledBadgeMini: {
    backgroundColor: '#FFEDD5',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FDBA74',
  },
  rescheduledBadgeMiniText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#C2410C',
    letterSpacing: 0.3,
  },
  originalPreservedText: {
    fontSize: 10,
    fontWeight: '600',
    textDecorationLine: 'line-through',
  },


  // Rescheduled Notice & Customer Apology Card
  rescheduleCard: {
    padding: 16,
    borderRadius: 20,
    borderWidth: 1.5,
    marginBottom: 16,
    shadowColor: '#B45309',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  rescheduleHeaderRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  rescheduleIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  rescheduleTitle: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  userOnlyPill: {
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  userOnlyPillText: {
    fontSize: 8.5,
    fontWeight: '900',
    color: '#B91C1C',
    letterSpacing: 0.5,
  },
  rescheduleSubtitle: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
  apologyQuoteBox: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 14,
  },
  apologyQuoteText: {
    fontSize: 12.5,
    lineHeight: 19,
    fontWeight: '600',
    fontStyle: 'italic',
  },
  scheduleComparisonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  scheduleCompBox: {
    flex: 1,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  scheduleCompLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  scheduleCompValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  scheduleCompValueBold: {
    fontSize: 14,
    fontWeight: '900',
  },
  scheduleCompMeta: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 3,
  },

  // Complete Delivery Timeline & Revision History Card
  timelineCard: {
    padding: 16,
    borderRadius: 20,
    borderWidth: 1.2,
    marginBottom: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  timelineHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  timelineMainTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  auditShieldBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  auditShieldText: {
    fontSize: 8.5,
    fontWeight: '900',
    color: '#047857',
    letterSpacing: 0.4,
  },
  timelineSubText: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 3,
  },
  expandTimelineBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  timelineStepContainer: {
    paddingLeft: 4,
  },
  timelineStepRow: {
    flexDirection: 'row',
    minHeight: 64,
  },
  timelineStepIconCol: {
    width: 28,
    alignItems: 'center',
    marginRight: 12,
  },
  timelineStepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineStepLine: {
    width: 2,
    flex: 1,
    marginVertical: 4,
  },
  timelineStepContent: {
    flex: 1,
    paddingBottom: 16,
  },
  timelineStepHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 2,
  },
  timelineStepTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  revisionTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  revisionTagText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  timelineStepTime: {
    fontSize: 12.5,
    marginTop: 1,
  },
  timelineStepDesc: {
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  onScheduleNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    marginVertical: 4,
  },
  onScheduleNoteText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '500',
  },
  auditFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  auditFooterIcon: {
    fontSize: 14,
  },
  auditFooterText: {
    flex: 1,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '500',
  },
});
