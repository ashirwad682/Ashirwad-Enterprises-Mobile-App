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
  Easing,
  Keyboard,
  BackHandler,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { formatCurrency } from '@ashirwad/utils';
import { ordersApi, supabase } from '@ashirwad/api';
import { useAuth } from '@ashirwad/auth';
import {
  deliveryRescheduleService,
  DeliveryScheduleResult,
} from '../services/DeliveryRescheduleService';
import { useResponsiveLayout } from '../utils/responsive';
import { BlurredAmbientBackground } from '../components/BlurredAmbientBackground';
import { AshirwadGlobalHeader } from '../components/AshirwadGlobalHeader';

const PRIMARY_ORANGE = '#FF671F';
const EMERALD_GREEN = '#10B981';
const DEEP_NAVY = '#004B93';
const SLATE_DARK = '#0B1120';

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
  shortLabel: string;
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

export const TrackOrderScreen: React.FC<{
  route: any;
  navigation: any;
  onOpenSidebar?: () => void;
  onOpenNotifications?: () => void;
  unreadNotificationsCount?: number;
  companyName?: string;
}> = ({
  route,
  navigation,
  onOpenSidebar,
  onOpenNotifications,
  unreadNotificationsCount = 0,
  companyName = 'ASHIRWAD ENTERPRISES',
}) => {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const responsive = useResponsiveLayout();
  const initialOrderId = route.params?.orderId || '';

  const [currentOrderId, setCurrentOrderId] = useState<string>(initialOrderId);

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

  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [showSearchBox, setShowSearchBox] = useState(false);

  useEffect(() => {
    const onBackPress = () => {
      if (showSearchBox) {
        setShowSearchBox(false);
        return true;
      }
      return false;
    };
    const unregister = navigation?.registerBackHandler?.(onBackPress);
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => {
      unregister?.();
      sub.remove();
    };
  }, [navigation, showSearchBox]);

  const [recentOrders, setRecentOrders] = useState<any[]>([]);
  const [itemsExpanded, setItemsExpanded] = useState(true);
  const [receiptExpanded, setReceiptExpanded] = useState(false);
  const [liveTick, setLiveTick] = useState(0);
  const [rescheduleExpanded, setRescheduleExpanded] = useState(true);

  useEffect(() => {
    const timer = setInterval(() => {
      setLiveTick((t) => t + 1);
    }, 25000);
    return () => clearInterval(timer);
  }, []);

  // ================= ANIMATIONS =================
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const pulseOpacity = useRef(new Animated.Value(0.7)).current;
  const bobAnim = useRef(new Animated.Value(0)).current;
  const journeyProgressAnim = useRef(new Animated.Value(0)).current;
  const screenFadeAnim = useRef(new Animated.Value(0)).current;
  const screenSlideAnim = useRef(new Animated.Value(14)).current;
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.38,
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
            toValue: 0.72,
            duration: 1200,
            useNativeDriver: true,
          }),
        ]),
      ])
    );

    const bobLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bobAnim, {
          toValue: -4,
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

    pulseLoop.start();
    bobLoop.start();

    return () => {
      pulseLoop.stop();
      bobLoop.stop();
    };
  }, [pulseAnim, pulseOpacity, bobAnim]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(screenFadeAnim, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(screenSlideAnim, {
        toValue: 0,
        duration: 320,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [screenFadeAnim, screenSlideAnim]);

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

  const fetchRecentOrders = useCallback(async () => {
    if (!user?.id) {
      setRecentOrders([]);
      return;
    }
    try {
      const { data } = await supabase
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
    }
  }, [user?.id, currentOrderId]);

  const loadOrderDetails = useCallback(async (targetId: string): Promise<boolean> => {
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
  }, []);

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

  const handleShareTracking = async () => {
    if (!order) return;
    try {
      const ref = formatOrderReference(order);
      const msg = `Live Order Tracking - Ashirwad Enterprises\nOrder Ref: ${ref}\nStatus: ${(order.delivery_status || order.status || 'In Transit').toUpperCase()}\nAmount: ₹${Number(order.total_amount || 0).toLocaleString('en-IN')}\nTrack anytime on the Ashirwad App!`;
      await Share.share({ message: msg });
    } catch (_) {}
  };

  const handleCopyOrderId = () => {
    if (!order?.id) return;
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2000);
  };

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

  const deliverySchedule: DeliveryScheduleResult | null = useMemo(() => {
    if (!order) return null;
    return deliveryRescheduleService.computeDeliverySchedule(order, new Date());
  }, [order, liveTick]);

  useEffect(() => {
    if (order && deliverySchedule?.isRescheduled && !deliverySchedule.isDelivered && !deliverySchedule.isCancelled) {
      deliveryRescheduleService.checkAndNotifyUserReschedules([order]);
    }
  }, [order?.id, deliverySchedule?.revisionCount, deliverySchedule?.isRescheduled]);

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

    const isDoneOrder =
      (order.status || '').toLowerCase() === 'delivered' ||
      (order.delivery_status || '').toLowerCase() === 'delivered';

    const definitions = [
      {
        key: 'pending',
        rank: 0,
        shortLabel: 'Placed',
        label: 'Order Placed',
        desc: 'Order created and registered with warehouse system',
        icon: '📝',
        reachedAt: placedTime,
      },
      {
        key: 'approved',
        rank: 1,
        shortLabel: 'Approved',
        label: 'Approved',
        desc: 'Validated & confirmed by Ashirwad Distributor Hub',
        icon: '✅',
        reachedAt: approvedTime,
      },
      {
        key: 'assigned',
        rank: 2,
        shortLabel: 'Assigned',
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
        shortLabel: 'Packed',
        label: 'Packed & Sealed',
        desc: 'Inventory picked, quality-checked, and safely boxed',
        icon: '📦',
        reachedAt: packedTime,
      },
      {
        key: 'dispatched',
        rank: 4,
        shortLabel: 'Dispatched',
        label: 'Dispatched from Hub',
        desc: 'Departed central logistics depot en route to destination',
        icon: '🚚',
        reachedAt: dispatchedTime,
      },
      {
        key: 'out_for_delivery',
        rank: 5,
        shortLabel: 'En Route',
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
        shortLabel: 'Delivered',
        label: isDoneOrder ? 'Delivered Successfully' : `ETA: ${expectedDelivery.dateFormatted}`,
        desc: isDoneOrder
          ? 'OTP confirmed, goods handed over & receipt acknowledged'
          : `Scheduled arrival: ${expectedDelivery.dateFormatted} ${expectedDelivery.timeFormatted} (${expectedDelivery.deliveryHours})`,
        icon: isDoneOrder ? '🎉' : '⏱️',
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
        statusBadgeText = def.rank === 6 ? 'Completed' : 'Active';
      } else if (isCompleted) {
        statusBadgeText = 'Done';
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
  }, [order, expectedDelivery, formatDateTimeDetails, toTimestampMs]);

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
        duration: 850,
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

  const surfaceBg = isDark ? 'rgba(15, 23, 42, 0.84)' : 'rgba(255, 255, 255, 0.90)';
  const surfaceBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.96)';
  const innerTileBg = isDark ? 'rgba(30, 41, 59, 0.65)' : '#f8fafc';

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: 'transparent' }]}>
        <BlurredAmbientBackground />
        <AshirwadGlobalHeader
          showBack={true}
          onBack={() => {
            if (navigation?.canGoBack?.()) navigation.goBack();
            else navigation?.navigate?.('Orders');
          }}
          onOpenSidebar={onOpenSidebar || (() => navigation?.openDrawer?.())}
          onOpenNotifications={onOpenNotifications || (() => navigation?.navigate?.('Notifications'))}
          unreadNotificationsCount={unreadNotificationsCount}
          title="Track Order"
          subtitle={companyName || 'ASHIRWAD ENTERPRISES'}
          titleAlign="center"
          showNotificationBell={true}
        />
        <View style={styles.centerLoading}>
          <View
            style={[
              styles.loadingGlowBox,
              {
                backgroundColor: surfaceBg,
                borderColor: surfaceBorder,
                borderWidth: 1.2,
              },
            ]}
          >
            <ActivityIndicator size="large" color={PRIMARY_ORANGE} />
            <Text style={[styles.loadingTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
              Connecting to Live Tracking
            </Text>
            <Text style={[styles.loadingSubtitle, { color: isDark ? '#94A3B8' : '#64748B' }]}>
              Syncing order records & live courier dispatch events...
            </Text>
          </View>
        </View>
      </View>
    );
  }

  const getStatusDisplayInfo = () => {
    if (isCancelled) {
      return {
        title: 'Order Cancelled',
        tag: 'CANCELLED',
        accentColor: '#EF4444',
        badgeBg: '#FEE2E2',
        badgeBorder: '#FCA5A5',
        badgeColor: '#B91C1C',
        etaText: 'This shipment has been cancelled.',
        etaSub: 'No active delivery scheduled',
        icon: '✕',
      };
    }
    if (isDelivered) {
      const deliveredDetails = order?.delivered_at ? formatDateTimeDetails(order.delivered_at) : null;
      return {
        title: 'Delivered Successfully',
        tag: 'DELIVERED',
        accentColor: EMERALD_GREEN,
        badgeBg: '#DCFCE7',
        badgeBorder: '#86EFAC',
        badgeColor: '#15803D',
        etaText: 'Handed over with OTP verification.',
        etaSub: deliveredDetails?.full ? `Delivered ${deliveredDetails.full}` : 'Confirmed Delivery Receipt',
        icon: '✓',
      };
    }
    if (deliverySchedule?.isRescheduled) {
      return {
        title: `Rescheduled Window (Rev #${deliverySchedule.revisionCount})`,
        tag: `REVISED: ${deliverySchedule.currentEstimate.dateFormatted.toUpperCase()}`,
        accentColor: PRIMARY_ORANGE,
        badgeBg: '#FFF7ED',
        badgeBorder: '#FDBA74',
        badgeColor: '#C2410C',
        etaText: `Revised Delivery: ${deliverySchedule.currentEstimate.fullFormatted}`,
        etaSub: `Original: ${deliverySchedule.originalEstimate.fullFormatted}`,
        icon: '⏱️',
      };
    }
    if (deliveryStatus === 'out_for_delivery') {
      return {
        title: 'Courier En Route',
        tag: 'OUT FOR DELIVERY',
        accentColor: PRIMARY_ORANGE,
        badgeBg: '#FFEDD5',
        badgeBorder: '#FDBA74',
        badgeColor: '#C2410C',
        etaText: 'Expected Arrival: Today by 5:00 PM',
        etaSub: `Hours: ${expectedDelivery.deliveryHours} • En Route`,
        icon: '🛵',
      };
    }
    if (deliveryStatus === 'dispatched' || orderStatus === 'dispatched') {
      return {
        title: 'In Transit from Hub',
        tag: 'DISPATCHED',
        accentColor: '#2563EB',
        badgeBg: '#EFF6FF',
        badgeBorder: '#93C5FD',
        badgeColor: '#1D4ED8',
        etaText: `ETA: ${expectedDelivery.dateFormatted} ${expectedDelivery.timeFormatted}`,
        etaSub: `Window: ${expectedDelivery.deliveryHours} • In Transit`,
        icon: '🚚',
      };
    }
    if (deliveryStatus === 'packed' || orderStatus === 'packed') {
      return {
        title: 'Goods Packed & Verified',
        tag: 'PACKED',
        accentColor: '#7E22CE',
        badgeBg: '#F3E8FF',
        badgeBorder: '#D8B4FE',
        badgeColor: '#7E22CE',
        etaText: `ETA: ${expectedDelivery.dateFormatted} ${expectedDelivery.timeFormatted}`,
        etaSub: `Ready for Courier Handover • ${expectedDelivery.deliveryHours}`,
        icon: '📦',
      };
    }
    if (isApproved) {
      return {
        title: 'Confirmed by Hub',
        tag: 'APPROVED',
        accentColor: '#0284C7',
        badgeBg: '#E0F2FE',
        badgeBorder: '#7DD3FC',
        badgeColor: '#0369A1',
        etaText: `ETA: ${expectedDelivery.dateFormatted} ${expectedDelivery.timeFormatted}`,
        etaSub: `${expectedDelivery.methodLabel} • ${expectedDelivery.deliveryHours}`,
        icon: '✅',
      };
    }
    return {
      title: 'Order Under Review',
      tag: 'AWAITING APPROVAL',
      accentColor: '#D97706',
      badgeBg: '#FEF3C7',
      badgeBorder: '#FCD34D',
      badgeColor: '#B45309',
      etaText: `Estimated: ${expectedDelivery.dateFormatted} ${expectedDelivery.timeFormatted}`,
      etaSub: `Awaiting Manager Review • ${expectedDelivery.deliveryHours}`,
      icon: '⏳',
    };
  };

  const statusInfo = getStatusDisplayInfo();

  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: 'transparent',
          opacity: screenFadeAnim,
          transform: [{ translateY: screenSlideAnim }],
        },
      ]}
    >
      <BlurredAmbientBackground />

      {/* ================= 1. UNIFIED GLOBAL BRAND HEADER ================= */}
      <AshirwadGlobalHeader
        showBack={true}
        onBack={() => {
          if (navigation?.canGoBack?.()) navigation.goBack();
          else navigation?.navigate?.('Orders');
        }}
        onOpenSidebar={onOpenSidebar || (() => navigation?.openDrawer?.())}
        onOpenNotifications={onOpenNotifications || (() => navigation?.navigate?.('Notifications'))}
        unreadNotificationsCount={unreadNotificationsCount}
        title="Track Order"
        subtitle={companyName || 'ASHIRWAD ENTERPRISES'}
        titleAlign="center"
        showNotificationBell={true}
        showHomeSearchBar={true}
        homeSearchQuery={searchQuery}
        onHomeSearchChange={(q) => {
          setSearchQuery(q);
          if (searchError) setSearchError('');
        }}
        onHomeSearchSubmit={(q) => handleExecuteSearch(q)}
        homeSearchPlaceholder="Find Order ID (e.g. SD-041544A4)..."
        showShareAction={Boolean(order)}
        onShare={handleShareTracking}
      />

      <ScrollView
        ref={scrollRef}
        style={styles.scrollContainer}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: responsive.horizontalPadding },
        ]}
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
        {/* Inline Lookup Error / Loading Feedback (triggered via header Find ID search icon) */}
        {(searchLoading || Boolean(searchError)) && (
          <View
            style={[
              styles.searchDrawerCard,
              {
                padding: 12,
                backgroundColor: surfaceBg,
                borderColor: searchError ? '#fca5a5' : PRIMARY_ORANGE,
              },
            ]}
          >
            {searchLoading ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <ActivityIndicator size="small" color={PRIMARY_ORANGE} />
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: isDark ? '#F8FAFC' : '#0F172A' }}>
                  Searching shipment telemetry…
                </Text>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Text style={[styles.searchErrorNotice, { flex: 1, marginTop: 0 }]}>
                  ⚠️ {searchError}
                </Text>
                <TouchableOpacity onPress={() => setSearchError('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#dc2626' }}>✕</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {/* ================= 3. QUICK ORDER SWITCHER BAR ================= */}
        {recentOrders.length > 1 && (
          <View style={styles.quickSwitchWrapper}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.quickSwitchScroll}
            >
              {recentOrders.slice(0, 8).map((item) => {
                const isSelected = item.id === currentOrderId;
                const code = formatOrderReference(item);
                const statusLabel = (item.delivery_status || item.status || 'Pending')
                  .replace(/_/g, ' ')
                  .toUpperCase();

                return (
                  <TouchableOpacity
                    key={item.id}
                    activeOpacity={0.8}
                    onPress={() => setCurrentOrderId(item.id)}
                    style={[
                      styles.quickSwitchPill,
                      {
                        backgroundColor: isSelected
                          ? PRIMARY_ORANGE
                          : isDark
                          ? 'rgba(15, 23, 42, 0.85)'
                          : 'rgba(255, 255, 255, 0.92)',
                        borderColor: isSelected ? PRIMARY_ORANGE : surfaceBorder,
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.quickSwitchRef,
                        { color: isSelected ? '#FFFFFF' : isDark ? '#F8FAFC' : '#0F172A' },
                      ]}
                    >
                      {code}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.quickSwitchMeta,
                        {
                          color: isSelected
                            ? 'rgba(255,255,255,0.88)'
                            : isDark
                            ? '#94A3B8'
                            : '#64748B',
                        },
                      ]}
                    >
                      {formatCurrency(item.total_amount || 0)} • {statusLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {order ? (
          <>
            {/* ================= 4. HERO LIVE ORDER STATUS CARD ================= */}
            <View
              style={[
                styles.heroContainer,
                {
                  backgroundColor: surfaceBg,
                  borderColor: surfaceBorder,
                },
              ]}
            >
              <View
                style={[
                  styles.heroTopSpecular,
                  { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.18)' : '#ffffff' },
                ]}
              />
              <View
                style={[
                  styles.heroGlowRight,
                  { backgroundColor: isDark ? 'rgba(240, 100, 28, 0.12)' : 'rgba(249, 178, 61, 0.12)' },
                ]}
              />

              <View style={{ padding: responsive.cardPadding }}>
                {/* Reference + Status Pill Row (wraps cleanly on compact phones) */}
                <View style={styles.heroTopMetaRow}>
                  <TouchableOpacity
                    style={[styles.orderRefPill, { backgroundColor: innerTileBg }]}
                    onPress={handleCopyOrderId}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.orderRefPrefix}>REF</Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.orderRefValue, { color: isDark ? '#FFFFFF' : '#0F172A' }]}
                    >
                      {formatOrderReference(order)}
                    </Text>
                    <Text style={styles.orderRefCopyGlyph}>
                      {copiedToast ? '✓' : '📋'}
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
                    <Text
                      numberOfLines={1}
                      style={[styles.heroStatusText, { color: statusInfo.badgeColor }]}
                    >
                      {statusInfo.icon} {statusInfo.tag}
                    </Text>
                  </View>
                </View>

                {/* Hero Headline + Step Counter */}
                <View style={styles.heroHeadlineRow}>
                  <Text
                    style={[
                      styles.heroMainHeadline,
                      {
                        fontSize: responsive.ms(20),
                        color: isDark ? '#F8FAFC' : '#0F172A',
                      },
                    ]}
                  >
                    {statusInfo.title}
                  </Text>
                  {!isCancelled && (
                    <View style={[styles.stepProgressPill, { backgroundColor: innerTileBg }]}>
                      <Text style={[styles.stepProgressText, { color: statusInfo.accentColor }]}>
                        Step {Math.min(activeMilestoneIndex + 1, milestones.length)}/{milestones.length || 7}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Dynamic ETA Banner */}
                <View
                  style={[
                    styles.etaBannerCard,
                    {
                      backgroundColor: deliverySchedule?.isRescheduled
                        ? isDark
                          ? 'rgba(42, 24, 5, 0.85)'
                          : '#FFF7ED'
                        : isDark
                        ? 'rgba(11, 17, 32, 0.72)'
                        : '#FFF7ED',
                      borderColor: deliverySchedule?.isRescheduled
                        ? isDark
                          ? '#B45309'
                          : '#FDBA74'
                        : isDark
                        ? 'rgba(255, 255, 255, 0.1)'
                        : '#FFEDD5',
                    },
                  ]}
                >
                  <Animated.View
                    style={[
                      styles.etaVehicleIconWrapper,
                      {
                        backgroundColor: isDark ? '#1E293B' : '#FFEDD5',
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
                      <View style={styles.revisedTagWrap}>
                        <View style={styles.rescheduledBadgeMini}>
                          <Text style={styles.rescheduledBadgeMiniText}>
                            REVISED (REV #{deliverySchedule.revisionCount})
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.originalPreservedText,
                            { color: isDark ? '#94A3B8' : '#78716C' },
                          ]}
                        >
                          Orig: {deliverySchedule.originalEstimate.fullFormatted}
                        </Text>
                      </View>
                    )}
                    <Text
                      style={[
                        styles.etaTitleText,
                        {
                          fontSize: responsive.ms(13),
                          color: isDark ? '#FDBA74' : '#C2410C',
                        },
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
                      {statusInfo.etaSub || `Synced at ${formatDateTimeDetails(lastSyncTime).time}`}
                    </Text>
                  </View>
                </View>

                {/* Responsive 2x2 Metrics Grid (Zero cramped 4-column overlap!) */}
                <View style={styles.metricsGrid2x2}>
                  <View style={[styles.metricTile2x2, { backgroundColor: innerTileBg, borderColor: surfaceBorder }]}>
                    <Text style={styles.metricLabel}>TOTAL VALUE</Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={[styles.metricValueBold, { color: PRIMARY_ORANGE }]}
                    >
                      {formatCurrency(order.total_amount || 0)}
                    </Text>
                  </View>

                  <View style={[styles.metricTile2x2, { backgroundColor: innerTileBg, borderColor: surfaceBorder }]}>
                    <Text style={styles.metricLabel}>PACKAGED</Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.metricValue, { color: isDark ? '#E2E8F0' : '#0F172A' }]}
                    >
                      {orderItems.length || 1} {orderItems.length === 1 ? 'Item' : 'Items'}
                    </Text>
                  </View>

                  <View style={[styles.metricTile2x2, { backgroundColor: innerTileBg, borderColor: surfaceBorder }]}>
                    <Text style={styles.metricLabel}>PAYMENT</Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.metricValue, { color: isDark ? '#E2E8F0' : '#0F172A' }]}
                    >
                      {(order.payment_method || 'Prepaid').toUpperCase()}
                    </Text>
                  </View>

                  <View style={[styles.metricTile2x2, { backgroundColor: innerTileBg, borderColor: surfaceBorder }]}>
                    <Text style={styles.metricLabel}>DISPATCH MODE</Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.metricValue, { color: isDark ? '#E2E8F0' : '#0F172A' }]}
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

            {/* ================= 4.5 DELAY APOLOGY & REVISED SCHEDULE NOTICE ================= */}
            {deliverySchedule?.isRescheduled && (
              <View
                style={[
                  styles.rescheduleCard,
                  {
                    padding: responsive.cardPadding,
                    backgroundColor: isDark ? '#1C1917' : '#FFFBEB',
                    borderColor: isDark ? '#B45309' : '#FCD34D',
                  },
                ]}
              >
                <View style={styles.rescheduleHeaderRow}>
                  <View style={styles.rescheduleIconCircle}>
                    <Text style={{ fontSize: 20 }}>📢</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.rescheduleTitleWrap}>
                      <Text
                        style={[
                          styles.rescheduleTitle,
                          { color: isDark ? '#FDE68A' : '#92400E' },
                        ]}
                      >
                        Delivery Schedule Notice
                      </Text>
                      <View style={styles.userOnlyPill}>
                        <Text style={styles.userOnlyPillText}>CUSTOMER NOTICE</Text>
                      </View>
                    </View>
                    <Text style={[styles.rescheduleSubtitle, { color: isDark ? '#D6D3D1' : '#B45309' }]}>
                      Automatic revision • {deliverySchedule.methodLabel}
                    </Text>
                  </View>
                </View>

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

                <View
                  style={[
                    styles.scheduleComparisonRow,
                    { flexDirection: responsive.isSmallPhone ? 'column' : 'row' },
                  ]}
                >
                  <View
                    style={[
                      styles.scheduleCompBox,
                      {
                        backgroundColor: isDark ? '#292524' : '#FFFFFF',
                        borderColor: isDark ? '#44403C' : '#E5E7EB',
                      },
                    ]}
                  >
                    <Text style={styles.scheduleCompLabel}>ORIGINAL TARGET</Text>
                    <Text style={[styles.scheduleCompValue, { color: isDark ? '#CBD5E1' : '#475569' }]}>
                      {deliverySchedule.originalEstimate.fullFormatted}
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
                      {isDelivered ? 'DELIVERED AT' : 'REVISED DEADLINE'}
                    </Text>
                    <Text style={[styles.scheduleCompValueBold, { color: PRIMARY_ORANGE }]}>
                      {isDelivered && deliverySchedule.deliveredDetails
                        ? deliverySchedule.deliveredDetails.full
                        : deliverySchedule.currentEstimate.fullFormatted}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* ================= 4.6 COMPLETE DELIVERY TIMELINE & REVISION HISTORY ================= */}
            <View
              style={[
                styles.timelineCard,
                {
                  padding: responsive.cardPadding,
                  backgroundColor: surfaceBg,
                  borderColor: surfaceBorder,
                },
              ]}
            >
              <View
                style={[
                  styles.timelineHeader,
                  { borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9' },
                ]}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <View style={styles.timelineTitleWrap}>
                    <Text
                      style={[
                        styles.timelineMainTitle,
                        { color: isDark ? '#F8FAFC' : BrandColors.navy },
                      ]}
                    >
                      Schedule Audit Trail
                    </Text>
                    <View style={styles.auditShieldBadge}>
                      <Text style={styles.auditShieldText}>VERIFIED</Text>
                    </View>
                  </View>
                  <Text style={[styles.timelineSubText, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                    Original target permanently retained
                  </Text>
                </View>
                {deliverySchedule && deliverySchedule.revisions.length > 0 && (
                  <TouchableOpacity
                    onPress={() => setRescheduleExpanded(!rescheduleExpanded)}
                    style={[styles.expandTimelineBtn, { backgroundColor: innerTileBg }]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: PRIMARY_ORANGE }}>
                      {rescheduleExpanded ? 'Hide ▲' : `All (${deliverySchedule.revisions.length + 1}) ▼`}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.timelineStepContainer}>
                <View style={styles.timelineStepRow}>
                  <View style={styles.timelineStepIconCol}>
                    <View style={[styles.timelineStepDot, { backgroundColor: '#3B82F6' }]}>
                      <Text style={{ fontSize: 10, color: '#FFFFFF', fontWeight: '900' }}>0</Text>
                    </View>
                    {rescheduleExpanded && (deliverySchedule?.revisions.length || isDelivered) ? (
                      <View style={[styles.timelineStepLine, { backgroundColor: isDark ? '#334155' : '#CBD5E1' }]} />
                    ) : null}
                  </View>
                  <View style={styles.timelineStepContent}>
                    <View style={styles.timelineStepHeaderRow}>
                      <Text style={[styles.timelineStepTitle, { color: isDark ? '#E2E8F0' : '#1E293B' }]}>
                        Original Estimate
                      </Text>
                      <View style={[styles.revisionTag, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                        <Text style={[styles.revisionTagText, { color: '#1D4ED8' }]}>BASELINE</Text>
                      </View>
                    </View>
                    <Text style={[styles.timelineStepTime, { color: isDark ? '#93C5FD' : '#2563EB' }]}>
                      {deliverySchedule?.originalEstimate.fullFormatted || expectedDelivery.fullLabel}
                    </Text>
                  </View>
                </View>

                {rescheduleExpanded &&
                  deliverySchedule?.revisions.map((rev, index) => {
                    const isLast = index === (deliverySchedule?.revisions.length || 0) - 1;
                    const isCurrentActive = rev.isCurrent && !isDelivered;

                    return (
                      <View key={`deliv-rev-step-${rev.revisionNumber}`} style={styles.timelineStepRow}>
                        <View style={styles.timelineStepIconCol}>
                          <View
                            style={[
                              styles.timelineStepDot,
                              { backgroundColor: isCurrentActive ? PRIMARY_ORANGE : '#F59E0B' },
                            ]}
                          >
                            <Text style={{ fontSize: 10, color: '#FFFFFF', fontWeight: '900' }}>
                              {rev.revisionNumber}
                            </Text>
                          </View>
                          {!isLast || isDelivered ? (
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
                                {isCurrentActive ? 'ACTIVE' : 'PRIOR'}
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
                        </View>
                      </View>
                    );
                  })}

                {isDelivered && (
                  <View style={styles.timelineStepRow}>
                    <View style={styles.timelineStepIconCol}>
                      <View style={[styles.timelineStepDot, { backgroundColor: EMERALD_GREEN }]}>
                        <Text style={{ fontSize: 11, color: '#FFFFFF', fontWeight: '900' }}>✓</Text>
                      </View>
                    </View>
                    <View style={styles.timelineStepContent}>
                      <View style={styles.timelineStepHeaderRow}>
                        <Text style={[styles.timelineStepTitle, { color: '#059669' }]}>
                          Delivered
                        </Text>
                        <View style={[styles.revisionTag, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
                          <Text style={[styles.revisionTagText, { color: '#047857' }]}>FINAL</Text>
                        </View>
                      </View>
                      <Text style={[styles.timelineStepTime, { color: '#059669', fontWeight: '800' }]}>
                        {deliverySchedule?.deliveredDetails?.full || 'Confirmed Delivery Receipt'}
                      </Text>
                    </View>
                  </View>
                )}
              </View>
            </View>

            {/* ================= AWAITING / CANCELLED BANNERS ================= */}
            {!isCancelled && !isApproved && (
              <View
                style={[
                  styles.awaitingCard,
                  {
                    padding: responsive.cardPadding,
                    backgroundColor: isDark ? '#292524' : '#FFFBEB',
                    borderColor: isDark ? '#78350F' : '#FCD34D',
                  },
                ]}
              >
                <View style={styles.awaitingTopRow}>
                  <Text style={styles.awaitingHourglassIcon}>⏳</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.awaitingTitle, { color: isDark ? '#FBBF24' : '#D97706' }]}>
                      Awaiting Distributor Verification
                    </Text>
                    <Text style={[styles.awaitingBody, { color: isDark ? '#FDE68A' : '#B45309' }]}>
                      Your order is queued for manager review. Live dispatch tracking activates immediately once confirmed.
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {isCancelled && (
              <View
                style={[
                  styles.cancelledCard,
                  {
                    padding: responsive.cardPadding,
                    backgroundColor: isDark ? '#450A0A' : '#FEE2E2',
                    borderColor: isDark ? '#991B1B' : '#FCA5A5',
                  },
                ]}
              >
                <Text style={styles.cancelledIcon}>❌</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cancelledTitle, { color: isDark ? '#F87171' : '#B91C1C' }]}>
                    Shipment Cancelled
                  </Text>
                  <Text style={[styles.cancelledBody, { color: isDark ? '#FCA5A5' : '#7F1D1D' }]}>
                    This order has been cancelled. Contact Ashirwad Enterprises support for refund or reorder queries.
                  </Text>
                </View>
              </View>
            )}

            {/* ================= 5. ANIMATED LIVE FULFILLMENT JOURNEY ================= */}
            {!isCancelled && isApproved && (
              <View
                style={[
                  styles.journeyMasterCard,
                  {
                    padding: responsive.cardPadding,
                    backgroundColor: surfaceBg,
                    borderColor: surfaceBorder,
                  },
                ]}
              >
                <View style={styles.journeyHeaderRow}>
                  <View style={{ flex: 1, marginRight: 10 }}>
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
                      Real-time dispatch & milestone pipeline
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.verifiedBadgePill,
                      { backgroundColor: isDark ? 'rgba(6, 78, 59, 0.8)' : '#ECFDF5' },
                    ]}
                  >
                    <Text style={[styles.verifiedBadgeText, { color: EMERALD_GREEN }]}>
                      ✓ Verified
                    </Text>
                  </View>
                </View>

                {/* Auto-Fit Horizontal 7-Step Rail */}
                <View
                  style={[
                    styles.stepperSummaryBox,
                    {
                      backgroundColor: innerTileBg,
                      borderColor: surfaceBorder,
                    },
                  ]}
                >
                  <View style={styles.stepperRailContainer}>
                    <View
                      style={[
                        styles.stepperTrackBg,
                        { backgroundColor: isDark ? '#334155' : '#E2E8F0' },
                      ]}
                    />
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
                  </View>

                  <View style={styles.stepperNodesRow}>
                    {milestones.map((st) => {
                      const isNodeDone = st.completed;
                      const isNodeCur = st.isCurrent;

                      return (
                        <View key={st.key} style={styles.miniStepColFlex}>
                          <View
                            style={[
                              styles.miniStepCircle,
                              {
                                width: responsive.isSmallPhone ? 22 : 24,
                                height: responsive.isSmallPhone ? 22 : 24,
                                borderRadius: responsive.isSmallPhone ? 11 : 12,
                                backgroundColor: isNodeCur
                                  ? PRIMARY_ORANGE
                                  : isNodeDone
                                  ? EMERALD_GREEN
                                  : isDark
                                  ? '#1E293B'
                                  : '#E2E8F0',
                                borderColor: isNodeCur
                                  ? '#FFFFFF'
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
                            adjustsFontSizeToFit
                            minimumFontScale={0.75}
                            style={[
                              styles.miniStepLabel,
                              {
                                fontSize: responsive.isSmallPhone ? 8 : 9,
                                color: isNodeCur
                                  ? PRIMARY_ORANGE
                                  : isNodeDone
                                  ? isDark
                                    ? '#E2E8F0'
                                    : '#1E293B'
                                  : isDark
                                  ? '#64748B'
                                  : '#94A3B8',
                                fontWeight: isNodeCur ? '800' : '600',
                              },
                            ]}
                          >
                            {st.shortLabel}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>

                {/* Vertical Detailed Animated Pipeline */}
                <View style={styles.timelineVerticalList}>
                  {milestones.map((stage, idx) => {
                    const isLast = idx === milestones.length - 1;

                    return (
                      <View key={stage.key} style={styles.timelineStageRow}>
                        <View
                          style={[
                            styles.nodeColumn,
                            { width: responsive.isSmallPhone ? 36 : 40 },
                          ]}
                        >
                          <View style={styles.nodeOrbWrap}>
                            {stage.isCurrent && (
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
                            )}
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
                          </View>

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

                        <View
                          style={[
                            styles.milestoneCard,
                            {
                              padding: responsive.isSmallPhone ? 12 : 14,
                              backgroundColor: stage.isCurrent
                                ? isDark
                                  ? '#1A2438'
                                  : '#FFF8F2'
                                : stage.completed
                                ? isDark
                                  ? '#111C2E'
                                  : '#FAFCFF'
                                : innerTileBg,
                              borderColor: stage.isCurrent
                                ? PRIMARY_ORANGE
                                : stage.completed
                                ? isDark
                                  ? '#1E3A5F'
                                  : '#DBEAFE'
                                : surfaceBorder,
                            },
                          ]}
                        >
                          <View style={styles.stageTitleRow}>
                            <View style={styles.stageTitleLeft}>
                              <Text
                                style={[
                                  styles.stageTitleText,
                                  {
                                    fontSize: responsive.ms(14),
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
                                      : '⚡ IN PROGRESS'}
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
                                numberOfLines={1}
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

                          {stage.reachedAt ? (
                            <View
                              style={[
                                styles.dateTimeChipRow,
                                {
                                  backgroundColor: isDark ? '#0B1120' : '#FFFFFF',
                                  borderColor: stage.isCurrent
                                    ? PRIMARY_ORANGE
                                    : surfaceBorder,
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
                    padding: responsive.cardPadding,
                    backgroundColor: surfaceBg,
                    borderColor: surfaceBorder,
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
                      📍 {deliveryPartner.assigned_area || 'Patna Central Hub'} Fleet
                    </Text>
                    {deliveryPartner.vehicle_number ? (
                      <View style={styles.vehiclePlatePill}>
                        <Text style={styles.vehiclePlateText}>
                          🚗 {deliveryPartner.vehicle_number}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                {deliveryPartner.mobile_number && (
                  <View style={styles.partnerActionsRow}>
                    <TouchableOpacity
                      style={[styles.partnerCallBtn, { backgroundColor: PRIMARY_ORANGE }]}
                      onPress={() => handleCallPartner(deliveryPartner.mobile_number)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.partnerCallBtnText}>📞 Call Courier</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.partnerMsgBtn,
                        {
                          backgroundColor: innerTileBg,
                          borderColor: surfaceBorder,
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
                  🛡️ Masked logistics contact for verified B2B dispatch safety.
                </Text>
              </View>
            )}

            {/* ================= 7. ROUTE & DESTINATION HUB CARD ================= */}
            <View
              style={[
                styles.routeCard,
                {
                  padding: responsive.cardPadding,
                  backgroundColor: surfaceBg,
                  borderColor: surfaceBorder,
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
                    Logistics Route
                  </Text>
                  <Text
                    style={[
                      styles.routeHeaderSub,
                      { color: isDark ? '#94A3B8' : '#64748B' },
                    ]}
                  >
                    Origin depot to registered merchant gate
                  </Text>
                </View>
              </View>

              <View style={styles.routePointsContainer}>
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
                    <Text style={styles.routePointLabel}>ORIGIN DEPOT</Text>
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

                <View style={styles.routePointRow}>
                  <View style={styles.routePointIconCol}>
                    <View style={[styles.routePointDot, { backgroundColor: PRIMARY_ORANGE }]} />
                  </View>
                  <View style={[styles.routePointTextCol, { paddingBottom: 0 }]}>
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

            {/* ================= 8. ORDER ITEMS BREAKDOWN ================= */}
            {orderItems.length > 0 && (
              <View
                style={[
                  styles.accordionMasterCard,
                  {
                    backgroundColor: surfaceBg,
                    borderColor: surfaceBorder,
                  },
                ]}
              >
                <TouchableOpacity
                  style={[styles.accordionHeaderBtn, { padding: responsive.cardPadding }]}
                  onPress={() => setItemsExpanded((prev) => !prev)}
                  activeOpacity={0.7}
                >
                  <View style={styles.accordionHeaderLeft}>
                    <Text style={styles.accordionHeaderIcon}>📦</Text>
                    <View style={{ flex: 1 }}>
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
                  <View style={[styles.chevronPill, { backgroundColor: innerTileBg }]}>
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
                  <View
                    style={[
                      styles.accordionBodyContent,
                      { paddingHorizontal: responsive.cardPadding },
                    ]}
                  >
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
                              {itemQty} Units × {formatCurrency(itemPrice)}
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

            {/* ================= 9. INVOICE & TAX SUMMARY ================= */}
            <View
              style={[
                styles.accordionMasterCard,
                {
                  backgroundColor: surfaceBg,
                  borderColor: surfaceBorder,
                },
              ]}
            >
              <TouchableOpacity
                style={[styles.accordionHeaderBtn, { padding: responsive.cardPadding }]}
                onPress={() => setReceiptExpanded((prev) => !prev)}
                activeOpacity={0.7}
              >
                <View style={styles.accordionHeaderLeft}>
                  <Text style={styles.accordionHeaderIcon}>🧾</Text>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.accordionHeaderTitle,
                        { color: isDark ? '#FFFFFF' : '#0F172A' },
                      ]}
                    >
                      Invoice & Tax Summary
                    </Text>
                    <Text
                      style={[
                        styles.accordionHeaderSub,
                        { color: isDark ? '#94A3B8' : '#64748B' },
                      ]}
                    >
                      GST, shipping & payable total
                    </Text>
                  </View>
                </View>
                <View style={[styles.chevronPill, { backgroundColor: innerTileBg }]}>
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
                <View
                  style={[
                    styles.accordionBodyContent,
                    { paddingHorizontal: responsive.cardPadding },
                  ]}
                >
                  <View style={styles.invoiceLineRow}>
                    <Text
                      style={[
                        styles.invoiceLabel,
                        { color: isDark ? '#94A3B8' : '#64748B' },
                      ]}
                    >
                      Order Placed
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
                        Volume Discount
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
                        GST Tax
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
                      Shipping Charge
                    </Text>
                    <Text
                      style={[
                        styles.invoiceVal,
                        { color: isDark ? '#FFFFFF' : '#0F172A' },
                      ]}
                    >
                      {Number(order.shipping_fee || 0) > 0
                        ? formatCurrency(order.shipping_fee)
                        : 'FREE'}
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
                      Grand Total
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
          <View
            style={[
              styles.emptyOrderBox,
              {
                backgroundColor: surfaceBg,
                borderColor: surfaceBorder,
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
              Tap the search icon above and enter an Order ID or reference code to view real-time tracking.
            </Text>
          </View>
        )}

        <View style={{ height: 50 }} />
      </ScrollView>
    </Animated.View>
  );
};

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

  // 1. Clean Top Bar
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  circleNavBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  circleBackChevron: {
    fontSize: 22,
    fontWeight: '700',
    marginTop: -2,
  },
  topCenterCol: {
    flex: 1,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  topHeaderTitle: {
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  liveSubtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 1,
  },
  radarDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: EMERALD_GREEN,
  },
  liveSubtitleText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  topActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  consoleToolbarCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 18,
    borderWidth: 1.2,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 12,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  consoleToolbarTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  consolePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 11,
    borderWidth: 1,
  },
  consolePillBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  iconActionGlyph: {
    fontSize: 15,
    fontWeight: '700',
  },

  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 14,
  },

  // 2. Search Drawer Card
  searchDrawerCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  searchHeaderRow: {
    marginBottom: 10,
  },
  searchDrawerTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  searchDrawerSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  searchInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  searchInputField: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  searchSubmitBtn: {
    height: 42,
    paddingHorizontal: 18,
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

  // 3. Quick Switch Pills
  quickSwitchWrapper: {
    marginBottom: 14,
  },
  quickSwitchScroll: {
    gap: 8,
    paddingRight: 8,
  },
  quickSwitchPill: {
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 14,
    borderWidth: 1,
    minWidth: 132,
  },
  quickSwitchRef: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  quickSwitchMeta: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 2,
  },

  // 4. Hero Card (Frosted Liquid Glass New UI Parity)
  heroContainer: {
    borderRadius: 24,
    borderWidth: 1.2,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 14,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 5,
  },
  heroTopSpecular: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1.5,
    opacity: 0.9,
  },
  heroGlowRight: {
    position: 'absolute',
    right: -30,
    top: -30,
    width: 140,
    height: 140,
    borderRadius: 70,
  },
  heroAccentBar: {
    height: 4,
    width: '100%',
  },
  heroTopMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  orderRefPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 12,
    gap: 5,
    flexShrink: 1,
  },
  orderRefPrefix: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  orderRefValue: {
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  orderRefCopyGlyph: {
    fontSize: 11,
    color: PRIMARY_ORANGE,
    fontWeight: '800',
  },
  heroStatusPill: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 1,
  },
  heroStatusText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  heroHeadlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  heroMainHeadline: {
    fontWeight: '900',
    letterSpacing: -0.4,
    flexShrink: 1,
  },
  stepProgressPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  stepProgressText: {
    fontSize: 11,
    fontWeight: '800',
  },
  etaBannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
    gap: 12,
  },
  etaVehicleIconWrapper: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  etaVehicleGlyph: {
    fontSize: 20,
  },
  etaTextCol: {
    flex: 1,
  },
  revisedTagWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 3,
  },
  etaTitleText: {
    fontWeight: '800',
    lineHeight: 18,
  },
  etaSyncMetaText: {
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  metricsGrid2x2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  metricTile2x2: {
    width: '48.6%',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  metricLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.4,
    marginBottom: 3,
  },
  metricValueBold: {
    fontSize: 14,
    fontWeight: '900',
  },
  metricValue: {
    fontSize: 12.5,
    fontWeight: '800',
  },

  // Awaiting & Cancelled Cards
  awaitingCard: {
    borderRadius: 20,
    borderWidth: 1.2,
    marginBottom: 14,
  },
  awaitingTopRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  awaitingHourglassIcon: {
    fontSize: 22,
  },
  awaitingTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    marginBottom: 3,
  },
  awaitingBody: {
    fontSize: 12,
    lineHeight: 17,
  },
  cancelledCard: {
    flexDirection: 'row',
    borderRadius: 20,
    borderWidth: 1.2,
    marginBottom: 14,
    gap: 12,
    alignItems: 'flex-start',
  },
  cancelledIcon: {
    fontSize: 22,
  },
  cancelledTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    marginBottom: 3,
  },
  cancelledBody: {
    fontSize: 12,
    lineHeight: 17,
  },

  // 5. Fulfillment Journey
  journeyMasterCard: {
    borderRadius: 22,
    borderWidth: 1,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  journeyHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    gap: 8,
  },
  journeyMasterTitle: {
    fontSize: 15.5,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  journeyMasterSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  verifiedBadgePill: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    flexShrink: 0,
  },
  verifiedBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },

  // Auto-fit 7-step rail
  stepperSummaryBox: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 6,
    marginBottom: 16,
    position: 'relative',
  },
  stepperRailContainer: {
    position: 'absolute',
    top: 25,
    left: '7.5%',
    right: '7.5%',
    height: 3,
    zIndex: 1,
  },
  stepperTrackBg: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 2,
  },
  stepperTrackFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: 3,
    borderRadius: 2,
  },
  stepperNodesRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    zIndex: 2,
  },
  miniStepColFlex: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 1,
  },
  miniStepCircle: {
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 5,
  },
  miniStepIconText: {
    fontSize: 10.5,
    color: '#FFFFFF',
    fontWeight: '800',
  },
  miniStepLabel: {
    textAlign: 'center',
  },

  // Vertical Timeline
  timelineVerticalList: {
    marginTop: 2,
  },
  timelineStageRow: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  nodeColumn: {
    alignItems: 'center',
    marginRight: 10,
  },
  nodeOrbWrap: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  activeHaloRing: {
    position: 'absolute',
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
  },
  nodeCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  nodeGlyph: {
    fontSize: 13,
    color: '#FFFFFF',
    fontWeight: '800',
  },
  connectorLine: {
    width: 2.5,
    flex: 1,
    marginVertical: 3,
    borderRadius: 2,
  },
  milestoneCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
  },
  stageTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  stageTitleLeft: {
    flex: 1,
    minWidth: 120,
  },
  stageTitleText: {
    fontWeight: '800',
    lineHeight: 19,
  },
  liveBadgeWrapper: {
    marginTop: 2,
  },
  liveVehicleIcon: {
    fontSize: 10,
    fontWeight: '800',
    color: PRIMARY_ORANGE,
    letterSpacing: 0.4,
  },
  stageStatusPill: {
    paddingVertical: 3.5,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
  },
  stageStatusPillText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  dateTimeChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 6,
    alignSelf: 'flex-start',
    gap: 6,
  },
  dateTimeBadgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dateTimeGlyph: {
    fontSize: 11.5,
  },
  dateTimeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  dateTimeDivider: {
    width: 1,
    height: 11,
  },
  stageDescText: {
    fontSize: 12,
    lineHeight: 17,
  },

  // 6. Delivery Partner Card
  partnerMasterCard: {
    borderRadius: 22,
    borderWidth: 1,
    marginBottom: 14,
  },
  partnerTopLayout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  partnerAvatarCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: PRIMARY_ORANGE,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    flexShrink: 0,
  },
  partnerAvatarInitial: {
    fontSize: 20,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  partnerVerifiedDot: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: EMERALD_GREEN,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  partnerVerifiedCheck: {
    fontSize: 9.5,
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
    fontSize: 15.5,
    fontWeight: '800',
  },
  verifiedPartnerPill: {
    backgroundColor: '#DCFCE7',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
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
    height: 42,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  partnerCallBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  partnerMsgBtn: {
    width: 78,
    height: 42,
    borderRadius: 12,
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
    borderRadius: 22,
    borderWidth: 1,
    marginBottom: 14,
  },
  routeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  routeHeaderIcon: {
    fontSize: 20,
  },
  routeHeaderTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  routeHeaderSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  routePointsContainer: {
    paddingLeft: 4,
  },
  routePointRow: {
    flexDirection: 'row',
  },
  routePointIconCol: {
    width: 20,
    alignItems: 'center',
  },
  routePointDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 3,
  },
  routePointLine: {
    width: 2,
    flex: 1,
    minHeight: 34,
    marginVertical: 3,
  },
  routePointTextCol: {
    flex: 1,
    paddingLeft: 10,
    paddingBottom: 14,
  },
  routePointLabel: {
    fontSize: 9.5,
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
    lineHeight: 17,
  },

  // 8 & 9. Accordions
  accordionMasterCard: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 14,
  },
  accordionHeaderBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  accordionHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  accordionHeaderIcon: {
    fontSize: 20,
  },
  accordionHeaderTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  accordionHeaderSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  chevronPill: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    flexShrink: 0,
  },
  chevronText: {
    fontSize: 11,
    fontWeight: '700',
  },
  accordionBodyContent: {
    paddingBottom: 14,
  },
  itemEntryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 12,
  },
  itemMetaCol: {
    flex: 1,
  },
  itemNameText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  itemQtyRateText: {
    fontSize: 11.5,
    marginTop: 2,
  },
  itemTotalAmount: {
    fontSize: 13.5,
    fontWeight: '800',
    flexShrink: 0,
  },
  invoiceLineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    gap: 12,
  },
  invoiceLabel: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
  },
  invoiceVal: {
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'right',
    flexShrink: 1,
  },
  invoiceTotalDividerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    marginTop: 6,
    borderTopWidth: 1,
    gap: 12,
  },
  invoiceGrandTotalLabel: {
    fontSize: 15,
    fontWeight: '900',
  },
  invoiceGrandTotalValue: {
    fontSize: 18,
    fontWeight: '900',
  },

  emptyOrderBox: {
    padding: 28,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    marginVertical: 20,
  },
  emptyOrderIcon: {
    fontSize: 34,
    marginBottom: 10,
  },
  emptyOrderTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    marginBottom: 6,
  },
  emptyOrderSub: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },

  // Rescheduled & Timeline Styles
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
  rescheduleCard: {
    borderRadius: 20,
    borderWidth: 1.2,
    marginBottom: 14,
  },
  rescheduleHeaderRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  rescheduleIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FDE68A',
    flexShrink: 0,
  },
  rescheduleTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  rescheduleTitle: {
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 1,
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
    letterSpacing: 0.4,
  },
  rescheduleSubtitle: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
  apologyQuoteBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  apologyQuoteText: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
    fontStyle: 'italic',
  },
  scheduleComparisonRow: {
    gap: 8,
  },
  scheduleCompBox: {
    flex: 1,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  scheduleCompLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.4,
    marginBottom: 3,
  },
  scheduleCompValue: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  scheduleCompValueBold: {
    fontSize: 13,
    fontWeight: '900',
  },
  timelineCard: {
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 14,
  },
  timelineHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  timelineTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  timelineMainTitle: {
    fontSize: 14.5,
    fontWeight: '800',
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
    marginTop: 2,
  },
  expandTimelineBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    flexShrink: 0,
  },
  timelineStepContainer: {
    paddingLeft: 2,
  },
  timelineStepRow: {
    flexDirection: 'row',
    minHeight: 54,
  },
  timelineStepIconCol: {
    width: 24,
    alignItems: 'center',
    marginRight: 10,
  },
  timelineStepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineStepLine: {
    width: 2,
    flex: 1,
    marginVertical: 3,
  },
  timelineStepContent: {
    flex: 1,
    paddingBottom: 12,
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
    flexShrink: 1,
  },
  revisionTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    flexShrink: 0,
  },
  revisionTagText: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  timelineStepTime: {
    fontSize: 12,
    marginTop: 1,
  },
});
