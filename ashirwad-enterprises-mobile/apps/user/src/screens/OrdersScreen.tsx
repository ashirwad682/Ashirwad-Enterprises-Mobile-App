import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  ScrollView,
  Linking,
  Platform,
  Animated,
  BackHandler,
  useWindowDimensions,
} from 'react-native';

// Safe access to native Share
const Share = (require('react-native') as any).Share;
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadButton, AshirwadLiquidBackground } from '@ashirwad/ui';
import { formatCurrency, formatDate, formatDateTime, isCustomerPremium } from '@ashirwad/utils';
import { ordersApi, productsApi, persistentCache } from '@ashirwad/api';
import { Order } from '@ashirwad/types';
import { deliveryRescheduleService } from '../services/DeliveryRescheduleService';
import { getAndroidFloatingNavBottom, useAndroidSystemInsets } from '../utils/responsive';

// Official Seller / Distributor details matching website backend & bill-generator.js
const SELLER_DETAILS = {
  name: 'Ashirwad Enterprises',
  gstin: '10ABCDE1234F1Z5',
  phone: '+91 6204938006',
  email: 'ashirwadenterprisesbihar@gmail.com',
  address: 'Patna, Bihar, India',
  distributorTitle: 'Official Distributor & B2B Partner Network',
};

// Website Status Summary mapping
const statusSummary: Record<string, { title: string; note: string; icon: string }> = {
  Pending: { title: 'Order placed', note: 'Awaiting approval', icon: '•' },
  'Pre-ordered': { title: 'Pre-ordered', note: 'Will be fulfilled once the product launches', icon: '📦' },
  Approved: { title: 'Packed', note: 'Order is being prepared', icon: '✓' },
  Dispatched: { title: 'In transit', note: 'Out for delivery', icon: '↗' },
  Delivered: { title: 'Delivered', note: 'Order delivered successfully', icon: '✔' },
  Cancelled: { title: 'Cancelled', note: 'Order was cancelled', icon: '✕' },
};

// Website Status Pill Styles
const statusStyles: Record<string, { label: string; bg: string; border: string; text: string }> = {
  Pending: {
    label: 'Pending approval',
    bg: '#fef6e4',
    border: '#fbbf24',
    text: '#92400e',
  },
  'Pre-ordered': {
    label: 'Pre-ordered',
    bg: '#f3e8ff',
    border: '#c084fc',
    text: '#6b21a8',
  },
  Approved: {
    label: 'Approved',
    bg: '#e1effe',
    border: '#2563eb',
    text: '#1d4ed8',
  },
  Dispatched: {
    label: 'Dispatched',
    bg: '#e9f8ef',
    border: '#22c55e',
    text: '#166534',
  },
  Delivered: {
    label: 'Delivered',
    bg: '#ecfdf5',
    border: '#10b981',
    text: '#047857',
  },
  Cancelled: {
    label: 'Cancelled',
    bg: '#fef2f2',
    border: '#ef4444',
    text: '#b91c1c',
  },
};

// Website Payment Pill Styles
const paymentStyles: Record<string, { label: string; bg: string; border: string; text: string }> = {
  cod: {
    label: 'Cash on delivery',
    bg: '#fef3c7',
    border: '#fbbf24',
    text: '#92400e',
  },
  prepaid: {
    label: 'Prepaid',
    bg: '#e0f2fe',
    border: '#38bdf8',
    text: '#0369a1',
  },
};

// Compute estimated delivery matching website getEstimatedDelivery
function getEstimatedDelivery(order: Order, rescheduleData?: any): string {
  if (rescheduleData?.isRescheduled && rescheduleData?.currentEstimate?.fullFormatted) {
    return rescheduleData.currentEstimate.fullFormatted;
  }
  if (!order?.created_at) return '—';
  const createdAt = new Date(order.created_at);
  const shippingFee = Number(order.shipping_fee || 0);
  const isExpress =
    order.shipping_method === 'express' ||
    (!Boolean((order as any).pickup_order) && shippingFee > 0) ||
    Boolean((order as any).free_express_applied);

  if (isExpress) {
    const sameDay = createdAt.getHours() < 12;
    const target = new Date(createdAt);
    if (!sameDay) {
      target.setDate(target.getDate() + 1);
    }
    return `${target.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })} by 5:00 PM`;
  }

  const target = new Date(createdAt);
  target.setDate(target.getDate() + 5);
  return `${target.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })} by 5:00 PM`;
}

// Professional Blank Load Skeleton Card aligned with Liquid Glass theme
const OrderSkeletonCard: React.FC<{ isDark: boolean; pulseAnim: any }> = ({
  isDark,
  pulseAnim,
}) => {
  const baseBg = isDark ? 'rgba(30, 41, 59, 0.7)' : 'rgba(255, 255, 255, 0.9)';
  const blockBg = isDark ? '#334155' : '#e2e8f0';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(10, 29, 83, 0.08)';

  return (
    <View
      style={{
        backgroundColor: baseBg,
        borderColor: borderCol,
        borderWidth: 1.2,
        borderRadius: 22,
        padding: 18,
        marginBottom: 16,
        shadowColor: '#0a1d53',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: isDark ? 0.2 : 0.06,
        shadowRadius: 16,
        elevation: 3,
      }}
    >
      {/* Header Row */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <Animated.View style={{ width: '45%', height: 18, borderRadius: 6, backgroundColor: blockBg, opacity: pulseAnim }} />
        <Animated.View style={{ width: 85, height: 26, borderRadius: 13, backgroundColor: blockBg, opacity: pulseAnim }} />
      </View>
      {/* Badges placeholder */}
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
        <Animated.View style={{ width: 75, height: 24, borderRadius: 12, backgroundColor: blockBg, opacity: pulseAnim }} />
        <Animated.View style={{ width: 135, height: 24, borderRadius: 12, backgroundColor: blockBg, opacity: pulseAnim }} />
      </View>
      {/* Current status box placeholder */}
      <Animated.View style={{ width: '100%', height: 74, borderRadius: 14, backgroundColor: blockBg, opacity: pulseAnim, marginBottom: 14 }} />
      {/* Items placeholder */}
      <Animated.View style={{ width: '80%', height: 14, borderRadius: 4, backgroundColor: blockBg, opacity: pulseAnim, marginBottom: 8 }} />
      <Animated.View style={{ width: '60%', height: 14, borderRadius: 4, backgroundColor: blockBg, opacity: pulseAnim, marginBottom: 16 }} />
      {/* Bottom buttons */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Animated.View style={{ flex: 1, height: 42, borderRadius: 12, backgroundColor: blockBg, opacity: pulseAnim }} />
        <Animated.View style={{ flex: 1, height: 42, borderRadius: 12, backgroundColor: blockBg, opacity: pulseAnim }} />
      </View>
    </View>
  );
};

export interface OrdersScreenProps {
  navigation: any;
  searchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
  onRegisterFilterTrigger?: (trigger: () => void) => void;
  onActiveFilterCountChange?: (count: number) => void;
}

export const OrdersScreen: React.FC<OrdersScreenProps> = ({
  navigation,
  searchQuery: searchQueryProp,
  onSearchQueryChange,
  onRegisterFilterTrigger,
  onActiveFilterCountChange,
}) => {
  const { theme, isDark } = useTheme();
  const { user } = useAuth();
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const androidInsets = useAndroidSystemInsets();
  const isAndroid = Platform.OS === 'android';
  const androidNavClearance = isAndroid
    ? getAndroidFloatingNavBottom(androidInsets.bottom, winWidth > winHeight) + 96
    : 170;
  const isVip = isCustomerPremium(user);

  // Instant cached orders initialization - 0ms delay!
  const initialCached = useMemo(() => ordersApi.getCachedUserOrders(user?.id), [user?.id]);
  const [orders, setOrders] = useState<Order[]>(initialCached);
  const [loading, setLoading] = useState(initialCached.length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingBackground, setSyncingBackground] = useState(false);

  // Pulse animation for blank load skeleton cards
  const skeletonPulseAnim = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    if (loading) {
      const animation = Animated.loop(
        Animated.sequence([
          Animated.timing(skeletonPulseAnim, {
            toValue: 0.9,
            duration: 750,
            useNativeDriver: true,
          }),
          Animated.timing(skeletonPulseAnim, {
            toValue: 0.35,
            duration: 750,
            useNativeDriver: true,
          }),
        ])
      );
      animation.start();
      return () => animation.stop();
    }
  }, [loading]);

  // Filters & Search
  const [activeTab, setActiveTab] = useState<'All' | 'Approved' | 'Dispatched' | 'Delivered' | 'Pending'>('All');
  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  const activeSearchQuery = searchQueryProp !== undefined ? searchQueryProp : internalSearchQuery;
  const setSearchQuery = (q: string) => {
    if (onSearchQueryChange) {
      onSearchQueryChange(q);
    } else {
      setInternalSearchQuery(q);
    }
  };
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>({});

  // Status Filter Modal (Triggered by Global Header Filter Icon)
  const [showStatusFilterModal, setShowStatusFilterModal] = useState(false);

  useEffect(() => {
    onRegisterFilterTrigger?.(() => setShowStatusFilterModal(true));
  }, []);

  useEffect(() => {
    onActiveFilterCountChange?.(activeTab === 'All' ? 0 : 1);
  }, [activeTab, onActiveFilterCountChange]);

  const toggleExpandOrder = (orderId: string) => {
    setExpandedOrders((prev) => ({ ...prev, [orderId]: !prev[orderId] }));
  };

  // Invoice Modal State
  const [selectedInvoiceOrder, setSelectedInvoiceOrder] = useState<Order | null>(null);
  const [isInvoiceModalVisible, setIsInvoiceModalVisible] = useState(false);

  // Product catalog cache for resolving missing product names
  const [productNamesMap, setProductNamesMap] = useState<Record<string, string>>({});

  // Hardware and navigation back press handling for open modal dialogs
  useEffect(() => {
    const onBackPress = () => {
      if (isInvoiceModalVisible) {
        setIsInvoiceModalVisible(false);
        return true;
      }
      if (showStatusFilterModal) {
        setShowStatusFilterModal(false);
        return true;
      }
      return false;
    };

    let unregisterNav: (() => void) | undefined;
    if (navigation?.registerBackHandler) {
      unregisterNav = navigation.registerBackHandler(onBackPress);
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => {
      unregisterNav?.();
      sub.remove();
    };
  }, [navigation, isInvoiceModalVisible, showStatusFilterModal]);

  useEffect(() => {
    // Populate product names map from cache (0ms, 0 network egress)
    const cached = persistentCache.getSync<any[]>('products:all');
    if (Array.isArray(cached) && cached.length > 0) {
      const map: Record<string, string> = {};
      cached.forEach((p) => {
        if (p?.id) map[p.id] = p.name;
      });
      setProductNamesMap(map);
    } else {
      productsApi
        .getAll(false)
        .then((products) => {
          if (Array.isArray(products)) {
            const map: Record<string, string> = {};
            products.forEach((p) => {
              if (p?.id) map[p.id] = p.name;
            });
            setProductNamesMap(map);
          }
        })
        .catch(() => {});
    }
  }, []);

  const loadOrders = async (isManualRefresh = false) => {
    if (!user?.id) {
      setOrders([]);
      setLoading(false);
      setRefreshing(false);
      setSyncingBackground(false);
      return;
    }
    if (isManualRefresh) {
      setRefreshing(true);
    } else if (orders.length > 0) {
      setSyncingBackground(true);
    } else {
      setLoading(true);
    }

    try {
      const data = await ordersApi.getUserOrders(user.id, isManualRefresh);
      if (Array.isArray(data)) {
        setOrders(data);
        deliveryRescheduleService.checkAndNotifyUserReschedules(data);
      }
    } catch (err) {
      console.error('Failed to load orders:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setSyncingBackground(false);
    }
  };

  useEffect(() => {
    loadOrders(false);

    // Revalidate on screen focus without aggressive polling
    const unsubscribe = navigation?.addListener?.('focus', () => {
      loadOrders(false);
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [user?.id, navigation]);

  // Tab badge counts
  const counts = useMemo(() => {
    const list = Array.isArray(orders) ? orders : [];
    return {
      All: list.length,
      Approved: list.filter((o) => o.status === 'Approved').length,
      Dispatched: list.filter((o) => o.status === 'Dispatched').length,
      Delivered: list.filter((o) => o.status === 'Delivered').length,
      Pending: list.filter(
        (o) => (o.status as string) === 'Pending' || (o.status as string) === 'Pre-ordered'
      ).length,
    };
  }, [orders]);

  // Filtered & Searched Orders
  const filteredOrders = useMemo(() => {
    let list = Array.isArray(orders) ? [...orders] : [];

    // Filter by tab
    if (activeTab === 'Approved') {
      list = list.filter((o) => o.status === 'Approved');
    } else if (activeTab === 'Dispatched') {
      list = list.filter((o) => o.status === 'Dispatched');
    } else if (activeTab === 'Delivered') {
      list = list.filter((o) => o.status === 'Delivered');
    } else if (activeTab === 'Pending') {
      list = list.filter(
        (o) => (o.status as string) === 'Pending' || (o.status as string) === 'Pre-ordered'
      );
    }

    // Filter by search query
    if (activeSearchQuery.trim()) {
      const q = activeSearchQuery.toLowerCase();
      list = list.filter((o) => {
        const idMatch =
          o.id.toLowerCase().includes(q) ||
          `pep-ord-${o.id.slice(0, 8)}`.toLowerCase().includes(q) ||
          `ex-${o.id.slice(0, 10)}`.toLowerCase().includes(q) ||
          `sd-${o.id.slice(0, 10)}`.toLowerCase().includes(q);
        const itemMatch = (o.items || []).some((i: any) => {
          const name = i.product_name || i.name || productNamesMap[i.product_id] || '';
          return name.toLowerCase().includes(q);
        });
        const statusMatch = (o.status || '').toLowerCase().includes(q);
        return idMatch || itemMatch || statusMatch;
      });
    }

    return list;
  }, [orders, activeTab, activeSearchQuery, productNamesMap]);

  // Copy Order ID with visual feedback & system clipboard
  const handleCopyOrderId = (idToCopy: string, displayId: string) => {
    try {
      const Clipboard = (require('react-native') as any).Clipboard;
      Clipboard?.setString?.(displayId);
    } catch (_) {}
    setCopiedOrderId(idToCopy);
    setTimeout(() => setCopiedOrderId(null), 2500);
  };

  // Open Invoice Modal (Approved / Dispatched / Delivered)
  const handleOpenInvoice = (order: Order) => {
    setSelectedInvoiceOrder(order);
    setIsInvoiceModalVisible(true);
  };

  // Share Invoice via native sheet
  const handleShareInvoice = async (order: Order) => {
    try {
      const invoiceNum = `PEP-ORD-${order.id.slice(0, 8).toUpperCase()}`;
      const url = ordersApi.getInvoiceUrl(order.id);
      const itemsText = (order.items || [])
        .map((i: any) => {
          const name = i.product_name || i.name || productNamesMap[i.product_id] || 'Wholesale Item';
          return `• ${i.quantity || 1}x ${name} - ₹${
            Number(i.unit_price || i.price || 0) * Number(i.quantity || 1)
          }`;
        })
        .join('\n');

      const message = `📄 *Ashirwad Enterprises - Official Tax Invoice*\nInvoice No: ${invoiceNum}\nDate: ${new Date(
        order.created_at
      ).toLocaleDateString('en-IN')}\nStatus: ${
        order.status
      }\n\n*Items Ordered:*\n${itemsText}\n\n*Total Amount:* ₹${order.total_amount}\n\n🔗 View Online Tax Invoice:\n${url}`;

      await Share.share({
        message,
        title: `Tax Invoice ${invoiceNum}`,
      });
    } catch (err) {
      console.warn('Share error:', err);
    }
  };

  // Open Web Invoice in External Browser
  const handleOpenWebInvoice = async (order: Order) => {
    try {
      const url = ordersApi.getInvoiceUrl(order.id);
      const can = await Linking.canOpenURL(url);
      if (can) {
        await Linking.openURL(url);
      }
    } catch (err) {
      console.warn('Cannot open URL:', err);
    }
  };

  // Resolve item title safely
  const getItemName = (item: any) => {
    return (
      item.product_name ||
      item.name ||
      item.title ||
      productNamesMap[item.product_id] ||
      'Wholesale Product'
    );
  };

  // Render individual Redesigned Order Card
  const renderOrderItem = ({ item, index }: { item: Order; index: number }) => {
    const canDownloadBill = ['Approved', 'Dispatched', 'Delivered'].includes(item.status);
    const rawItems = Array.isArray(item.items) ? item.items : [];
    const totalQty = rawItems.reduce(
      (acc: number, curr: any) => acc + Number(curr.quantity || curr.qty || 1),
      0
    );
    const isExpanded = !!expandedOrders[item.id];

    // Compute prefix & display order ID (e.g. EX-3628262E-4D or SD-...)
    const isPickup = Boolean((item as any).pickup_order) || (item.shipping_method as any) === 'pickup_drive';
    const isExpressShipping =
      item.shipping_method === 'express' || (!isPickup && Number(item.shipping_fee || 0) > 0);
    let prefix = 'SD-';
    if (isPickup) prefix = 'PD-';
    else if (isExpressShipping) prefix = 'EX-';
    const cleanId = (item.id || '').replace(/-/g, '').slice(0, 8).toUpperCase();
    const formattedOrderId = `${prefix}${cleanId}`;

    // Delivery reschedule data
    const isOrderDeliveredOrCancelled = ['delivered', 'cancelled'].includes(
      String(item.status || (item as any).delivery_status || '').toLowerCase()
    );
    const rescheduleData = !isOrderDeliveredOrCancelled
      ? deliveryRescheduleService.computeDeliverySchedule(item)
      : null;

    // Delivery estimate calculation (aligned with website screenshot)
    const deliveryEstimate = getEstimatedDelivery(item, rescheduleData);

    // Status details & palette (matching website statusSummary & statusStyles)
    const statusKey = item.status in statusSummary ? item.status : 'Pending';
    const statusDetail = statusSummary[statusKey] || {
      title: 'Order update',
      note: 'Status updated',
      icon: '•',
    };
    const palette = statusStyles[statusKey] || statusStyles.Pending;

    // Payment details
    const paymentKey = (item.payment_method || 'prepaid').toLowerCase();
    const paymentPalette = paymentStyles[paymentKey] || paymentStyles.prepaid;
    const paymentStatusLabel = paymentPalette.label;

    // Free Express Applied rule (from website analysis)
    const isFreeExpressApplied =
      (item.shipping_method === 'express' ||
        String(item.shipping_method || '').toLowerCase().includes('express') ||
        Boolean((item as any).free_express_applied)) &&
      (Number(item.shipping_fee || 0) === 0 || isVip);

    // COD Remaining Amount
    const codRemaining =
      (item as any).remaining_payable_amount !== undefined &&
      (item as any).remaining_payable_amount !== null
        ? Number((item as any).remaining_payable_amount)
        : Math.max(
            0,
            Number(item.total_amount || 0) - Number((item as any).wallet_amount_used || 0)
          );

    return (
      <View
        style={[
          styles.premiumOrderCard,
          {
            backgroundColor: isDark ? 'rgba(30, 41, 59, 0.75)' : '#ffffff',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(10, 29, 83, 0.08)',
            shadowColor: isDark ? '#000000' : '#0a1d53',
          },
        ]}
      >
        {/* Specular top highlight streak (Liquid glass shine) */}
        <View
          style={[
            styles.specularStreak,
            { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.9)' },
          ]}
        />

        {/* 1. Card Top Row: Order ID & Value */}
        <View style={styles.cardTopRow}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={[styles.orderCategoryLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              ORDER ID
            </Text>
            <View style={styles.orderIdCopyRow}>
              <Text
                style={[
                  styles.orderIdHeading,
                  { color: isDark ? '#f8fafc' : BrandColors.navy },
                ]}
                numberOfLines={1}
              >
                {formattedOrderId}
              </Text>
              <TouchableOpacity
                style={[
                  styles.copyPill,
                  {
                    backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(10,29,83,0.05)',
                    borderColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(10,29,83,0.12)',
                  },
                ]}
                onPress={() => handleCopyOrderId(item.id, formattedOrderId)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.copyPillText,
                    { color: copiedOrderId === item.id ? '#10b981' : BrandColors.navy },
                  ]}
                >
                  {copiedOrderId === item.id ? '✓ Copied' : '📋 Copy'}
                </Text>
              </TouchableOpacity>
            </View>
            <Text style={[styles.orderCreatedTimestamp, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              {formatDateTime(item.created_at)}
            </Text>
          </View>

          {/* Right: Order Value */}
          <View style={styles.orderValueCol}>
            <Text style={[styles.orderCategoryLabel, styles.textRight, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              ORDER VALUE
            </Text>
            <Text
              style={[
                styles.orderValueAmount,
                { color: isDark ? '#38bdf8' : BrandColors.navy },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
            >
              {formatCurrency(item.total_amount)}
            </Text>
          </View>
        </View>

        {/* 2. Badges Row (Aligned with Screenshot 3) */}
        <View style={styles.badgesFlowRow}>

          {/* Status Badge (Pre-ordered, Approved, Dispatched, etc.) */}
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: palette.bg,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={[styles.statusPillText, { color: palette.text }]}>
              {palette.label}
            </Text>
          </View>

          {/* ✓ Free Express Applied Badge (Screenshot 3 key feature!) */}
          {isFreeExpressApplied && (
            <View style={styles.freeExpressPill}>
              <Text style={styles.freeExpressPillText}>✓ Free Express Applied</Text>
            </View>
          )}

          {/* Payment Status Badge */}
          <View
            style={[
              styles.paymentMethodPill,
              {
                backgroundColor: paymentPalette.bg,
                borderColor: paymentPalette.border,
              },
            ]}
          >
            <Text style={[styles.paymentMethodPillText, { color: paymentPalette.text }]}>
              {paymentStatusLabel}
            </Text>
          </View>
        </View>

        {/* Rescheduled Delivery Alert Banner (if applicable) */}
        {rescheduleData?.isRescheduled && (
          <View
            style={[
              styles.rescheduleAlertBox,
              {
                backgroundColor: isDark ? '#2a1805' : '#fff7ed',
                borderColor: isDark ? '#b45309' : '#fdba74',
              },
            ]}
          >
            <Text style={{ fontSize: 16 }}>⏱️</Text>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={[styles.rescheduleTitle, { color: isDark ? '#fdba74' : '#c2410c' }]}>
                  Revised Delivery ETA: {rescheduleData.currentEstimate.fullFormatted}
                </Text>
                <View style={styles.rescheduleTagBadge}>
                  <Text style={styles.rescheduleTagText}>REV #{rescheduleData.revisionCount}</Text>
                </View>
              </View>
              <Text style={[styles.rescheduleSubText, { color: isDark ? '#cbd5e1' : '#78716c' }]}>
                Delayed due to operational conditions • Tap Track Order for full apology timeline
              </Text>
            </View>
          </View>
        )}

        {/* 3. CURRENT STATUS Box (Aligned with Screenshot 1) */}
        <View
          style={[
            styles.currentStatusBox,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.65)' : '#f8fafc',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
            },
          ]}
        >
          {/* Status Icon Box (42x42 matching website) */}
          <View
            style={[
              styles.statusIconTile,
              {
                backgroundColor: palette.bg,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={[styles.statusIconChar, { color: palette.text }]}>
              {statusDetail.icon}
            </Text>
          </View>

          {/* Status Details */}
          <View style={styles.statusTextCol}>
            <Text style={[styles.currentStatusHeading, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              CURRENT STATUS
            </Text>
            <Text style={[styles.statusMainTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
              {statusDetail.title}
            </Text>
            <Text style={[styles.statusSubtitleNote, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              {statusDetail.note}
            </Text>

            {/* Estimated delivery line in bold blue */}
            <Text style={[styles.estimatedDeliveryText, { color: isDark ? '#60a5fa' : '#1d4ed8' }]}>
              Estimated delivery: {deliveryEstimate}
            </Text>
          </View>
        </View>

        {/* 4. Products Items Box */}
        <View
          style={[
            styles.productsBox,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.45)' : '#fdfdfd',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0,0,0,0.06)',
            },
          ]}
        >
          <View style={styles.productsBoxHeader}>
            <Text style={[styles.productsBoxTitle, { color: isDark ? '#cbd5e1' : '#475569' }]}>
              📦 Ordered Items ({totalQty} units • {rawItems.length} items)
            </Text>
          </View>

          {(isExpanded || rawItems.length <= 3 ? rawItems : rawItems.slice(0, 3)).map(
            (prodItem: any, idx: number) => {
              const name = getItemName(prodItem);
              const qty = prodItem.quantity || prodItem.qty || 1;
              const unitPrice = Number(prodItem.unit_price || prodItem.price || 0);
              const lineTotal = unitPrice > 0 ? unitPrice * qty : null;

              return (
                <View
                  key={`${item.id}-item-${idx}`}
                  style={[
                    styles.productItemRow,
                    { borderBottomColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)' },
                  ]}
                >
                  <View style={styles.itemDotBullet} />
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text
                      style={[styles.productItemName, { color: isDark ? '#f8fafc' : '#0f172a' }]}
                      numberOfLines={1}
                    >
                      {qty}x {name}
                    </Text>
                    {prodItem.mrp ? (
                      <Text style={[styles.productMrpSub, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                        MRP: ₹{prodItem.mrp}/pc {unitPrice > 0 ? `• Rate: ₹${unitPrice.toFixed(2)}` : ''}
                      </Text>
                    ) : null}
                  </View>
                  {lineTotal ? (
                    <Text
                      style={[styles.productItemLineTotal, { color: isDark ? '#e2e8f0' : '#1e293b' }]}
                    >
                      {formatCurrency(lineTotal)}
                    </Text>
                  ) : null}
                </View>
              );
            }
          )}

          {rawItems.length > 3 && (
            <TouchableOpacity
              style={[
                styles.expandItemsBtn,
                { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(10,29,83,0.04)' },
              ]}
              onPress={() => toggleExpandOrder(item.id)}
              activeOpacity={0.7}
            >
              <Text style={[styles.expandItemsText, { color: isDark ? '#38bdf8' : BrandColors.navy }]}>
                {isExpanded
                  ? '▴ Show fewer items'
                  : `▾ +${rawItems.length - 3} more items (Tap to expand)`}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* 5. Payment Details Box (Aligned with Screenshot 2) */}
        <View
          style={[
            styles.paymentDetailsBox,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.65)' : '#f8fafc',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
            },
          ]}
        >
          <Text style={[styles.paymentDetailsTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
            Payment details
          </Text>

          <View style={styles.paymentInfoGrid}>
            <View style={styles.paymentInfoRow}>
              <Text style={[styles.paymentInfoLabel, { color: isDark ? '#94a3b8' : '#475569' }]}>
                Method:{' '}
                <Text style={[styles.paymentInfoValue, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  {paymentKey === 'cod' ? 'Cash on delivery' : 'Prepaid (online)'}
                </Text>
              </Text>
            </View>

            <View style={styles.paymentInfoRow}>
              <Text style={[styles.paymentInfoLabel, { color: isDark ? '#94a3b8' : '#475569' }]}>
                Amount billed:{' '}
                <Text style={[styles.paymentInfoValueBold, { color: isDark ? '#60a5fa' : '#1d4ed8' }]}>
                  {formatCurrency(item.total_amount)}
                </Text>
              </Text>
            </View>
          </View>

          {/* Wallet deduction row */}
          {Number((item as any).wallet_amount_used || 0) > 0 && (
            <View style={styles.walletDeductionRow}>
              <Text style={styles.walletDeductionText}>
                💰 Wallet deducted: −{formatCurrency((item as any).wallet_amount_used)}
              </Text>
            </View>
          )}

          {/* COD Remaining Banner (Screenshot 2 key feature!) */}
          {paymentKey === 'cod' &&
            item.status !== 'Delivered' &&
            item.status !== 'Cancelled' && (
              <View style={styles.codCalloutBox}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={styles.codCalloutTitle}>💵 CASH TO PAY AT DELIVERY</Text>
                  <Text style={styles.codCalloutSub}>
                    Keep this amount ready for the delivery partner
                  </Text>
                </View>
                <Text style={styles.codCalloutAmount}>{formatCurrency(codRemaining)}</Text>
              </View>
            )}
        </View>

        {/* 6. Card Actions Footer (Tax Invoice & Track Order) */}
        <View style={styles.cardActionsFooter}>
          {canDownloadBill ? (
            <TouchableOpacity
              style={[
                styles.taxInvoiceBtn,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f8fafc',
                  borderColor: isDark ? '#334155' : '#e2e8f0',
                  borderWidth: 1.5,
                },
              ]}
              onPress={() => handleOpenInvoice(item)}
              activeOpacity={0.8}
            >
              <Text style={[styles.taxInvoiceBtnText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                📄 Invoice
              </Text>
              <View
                style={[
                  styles.gstTag,
                  {
                    backgroundColor: isDark ? 'rgba(245, 158, 11, 0.2)' : '#fef3c7',
                    borderColor: isDark ? 'rgba(245, 158, 11, 0.35)' : '#fde68a',
                    borderWidth: 0.5,
                  },
                ]}
              >
                <Text style={[styles.gstTagText, { color: isDark ? '#fcd34d' : '#92400e' }]}>GST</Text>
              </View>
            </TouchableOpacity>
          ) : (
            <View
              style={[
                styles.pendingInvoiceBox,
                {
                  backgroundColor: isDark ? 'rgba(245, 158, 11, 0.1)' : '#fffbeb',
                  borderColor: isDark ? 'rgba(245, 158, 11, 0.25)' : '#fef3c7',
                },
              ]}
            >
              <Text
                style={[
                  styles.pendingInvoiceText,
                  { color: isDark ? '#fcd34d' : '#b45309' },
                ]}
              >
                ⏳ Invoice generated upon distributor approval
              </Text>
            </View>
          )}

          {/* Track Order Button OR Refund Status for Cancelled orders */}
          {item.status === 'Cancelled' ? (
            <TouchableOpacity
              style={[
                styles.trackOrderBtn,
                {
                  borderColor: '#059669',
                  backgroundColor: isDark ? 'rgba(5, 150, 105, 0.15)' : 'rgba(5, 150, 105, 0.08)',
                },
              ]}
              onPress={() => navigation.navigate('Refunds')}
              activeOpacity={0.8}
            >
              <Text style={[styles.trackOrderBtnText, { color: '#059669' }]}>
                🛡️ Refund Status →
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[
                styles.trackOrderBtn,
                {
                  borderColor: BrandColors.saffron,
                  backgroundColor: isDark ? 'rgba(240, 100, 28, 0.12)' : 'rgba(240, 100, 28, 0.06)',
                },
              ]}
              onPress={() => navigation.navigate('TrackOrder', { orderId: item.id })}
              activeOpacity={0.8}
            >
              <Text style={[styles.trackOrderBtnText, { color: BrandColors.saffron }]}>
                Track Order →
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  // Calculate invoice breakdown for selected order matching website bill-generator
  const invoiceData = useMemo(() => {
    if (!selectedInvoiceOrder) return null;
    const order = selectedInvoiceOrder;
    const items = Array.isArray(order.items) ? order.items : [];
    const subtotal = Number(order.subtotal || order.total_amount || 0);
    const discount = Number((order as any).discount_total || order.discount_amount || 0);
    const slabDiscount = Number((order as any).Slab_discount || (order as any).slab_discount || 0);
    const offerDiscount = Number((order as any).offer_discount || 0);
    const couponDiscount = Number((order as any).coupon_discount || 0);
    const shippingFee = Number(order.shipping_fee || 0);
    const gstAmount = Number((order as any).gst_amount || Math.round(subtotal * 0.05 * 100) / 100);
    const totalAmount = Number(order.total_amount || 0);
    const totalSavings = Math.max(discount, slabDiscount + offerDiscount + couponDiscount);
    const cleanUserName =
      user?.full_name?.replace(/ \[PREMIUM(:\d+)?\]/, '') ||
      user?.email?.split('@')[0] ||
      'Ashirwad Retail Partner';

    return {
      order,
      items,
      subtotal,
      discount,
      slabDiscount,
      offerDiscount,
      couponDiscount,
      totalSavings,
      shippingFee,
      gstAmount,
      totalAmount,
      cleanUserName,
      orderRef: `PEP-ORD-${order.id.slice(0, 8).toUpperCase()}`,
      orderDate: new Date(order.created_at).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      orderTime: new Date(order.created_at).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
  }, [selectedInvoiceOrder, user]);

  return (
    <AshirwadLiquidBackground>
      <View style={styles.container}>


        {/* 3. Active Search / Filters Indicator Chips */}
        {(activeTab !== 'All' || activeSearchQuery.trim().length > 0) && (
          <View style={styles.activeFiltersRow}>
            {activeSearchQuery.trim().length > 0 && (
              <TouchableOpacity
                style={styles.activeFilterChip}
                onPress={() => setSearchQuery('')}
                activeOpacity={0.7}
              >
                <Text style={styles.activeFilterChipText}>🔍 "{activeSearchQuery}" ✕</Text>
              </TouchableOpacity>
            )}

            {activeTab !== 'All' && (
              <TouchableOpacity
                style={[styles.activeFilterChip, { backgroundColor: BrandColors.saffron }]}
                onPress={() => setActiveTab('All')}
                activeOpacity={0.7}
              >
                <Text style={styles.activeFilterChipText}>
                  🏷️ {activeTab} ({counts[activeTab]}) ✕
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => {
                setActiveTab('All');
                setSearchQuery('');
              }}
              style={{ paddingHorizontal: 6, paddingVertical: 4 }}
            >
              <Text
                style={{
                  fontSize: 11,
                  color: isDark ? '#94a3b8' : '#64748b',
                  fontWeight: '700',
                  textDecorationLine: 'underline',
                }}
              >
                Reset All
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 4. Main List / Loading Skeletons / Empty State */}
        {loading && orders.length === 0 ? (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.listContent,
              isAndroid && { paddingBottom: androidNavClearance },
            ]}
          >
            <OrderSkeletonCard isDark={isDark} pulseAnim={skeletonPulseAnim} />
            <OrderSkeletonCard isDark={isDark} pulseAnim={skeletonPulseAnim} />
            <OrderSkeletonCard isDark={isDark} pulseAnim={skeletonPulseAnim} />
          </ScrollView>
        ) : filteredOrders.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View
              style={[
                styles.emptyCardBox,
                {
                  backgroundColor: isDark ? 'rgba(30, 41, 59, 0.7)' : '#ffffff',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(10, 29, 83, 0.08)',
                },
              ]}
            >
              <Text style={{ fontSize: 52, marginBottom: 12 }}>📦</Text>
              <Text
                style={[
                  styles.emptyTitle,
                  { color: isDark ? '#f8fafc' : BrandColors.navy },
                ]}
              >
                No Orders Found
              </Text>
              <Text
                style={[
                  styles.emptySubtitle,
                  { color: isDark ? '#94a3b8' : '#64748b' },
                ]}
              >
                {activeSearchQuery
                  ? 'No orders match your search query.'
                  : `You do not have any ${
                      activeTab !== 'All' ? activeTab.toLowerCase() : ''
                    } orders at the moment.`}
              </Text>
              <AshirwadButton
                title="Browse Wholesale Catalog"
                onPress={() => navigation.navigate('Products')}
                variant="primary"
                style={{ marginTop: 22, minWidth: 230 }}
              />
            </View>
          </View>
        ) : (
          <FlatList
            data={filteredOrders}
            keyExtractor={(item) => item.id}
            renderItem={renderOrderItem}
            contentContainerStyle={[
              styles.listContent,
              isAndroid && { paddingBottom: androidNavClearance },
            ]}
            showsVerticalScrollIndicator={false}
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={7}
            updateCellsBatchingPeriod={40}
            removeClippedSubviews={Platform.OS === 'android'}
            nestedScrollEnabled={true}
            scrollEventThrottle={16}
            decelerationRate="normal"
            keyboardShouldPersistTaps="handled"
            overScrollMode="always"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadOrders(true)}
                tintColor={BrandColors.saffron}
                colors={[BrandColors.saffron, BrandColors.navy]}
              />
            }
          />
        )}

        {/* ==================== OFFICIAL TAX INVOICE MODAL ==================== */}
        {invoiceData ? (
          <Modal
            visible={isInvoiceModalVisible}
            animationType="slide"
            presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
            onRequestClose={() => setIsInvoiceModalVisible(false)}
          >
            <View style={styles.modalRoot}>
              {/* Modal Navigation Header */}
              <View style={styles.modalHeaderBar}>
                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => setIsInvoiceModalVisible(false)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.modalCloseBtnText}>✕ Close</Text>
                </TouchableOpacity>

                <Text style={styles.modalHeaderTitle}>Official Tax Invoice</Text>

                <View style={styles.modalHeaderActions}>
                  <TouchableOpacity
                    style={styles.modalHeaderIconBtn}
                    onPress={() => handleShareInvoice(invoiceData.order)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.modalHeaderIconText}>📤 Share</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.modalHeaderIconBtn,
                      { backgroundColor: '#f0641c', borderColor: '#f0641c' },
                    ]}
                    onPress={() => handleOpenWebInvoice(invoiceData.order)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.modalHeaderIconText, { color: '#ffffff' }]}>🌐 PDF</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Invoice Printable Sheet */}
              <ScrollView
                style={styles.modalScroll}
                contentContainerStyle={styles.modalScrollContent}
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.invoiceSheet}>
                  {/* Website Gradient Top Stripe */}
                  <View style={styles.invoiceTopStripe} />

                  {/* Company Branding & Invoice Meta Header */}
                  <View style={styles.invoiceBrandRow}>
                    <View style={styles.invoiceBrandLeft}>
                      <Text style={styles.invoiceBrandTitle}>🥤 {SELLER_DETAILS.name}</Text>
                      <Text style={styles.invoiceBrandSubtitle}>
                        Official Distributor & B2B Partner Network
                      </Text>
                      <View style={styles.premiumPartnerBadge}>
                        <Text style={styles.premiumPartnerText}>👑 B2B PREMIUM PARTNER</Text>
                      </View>
                    </View>

                    <View style={styles.invoiceBrandRight}>
                      <Text style={styles.invoiceTypeHeader}>PREMIUM B2B TAX INVOICE</Text>
                      <Text style={styles.invoiceNumText}>
                        <Text style={{ fontWeight: 'bold' }}>Invoice #:</Text> {invoiceData.orderRef}
                      </Text>
                      <Text style={styles.invoiceDateText}>
                        <Text style={{ fontWeight: 'bold' }}>Date:</Text> {invoiceData.orderDate}
                      </Text>
                      <View style={styles.invoiceVerifiedPill}>
                        <Text style={styles.invoiceVerifiedText}>✓ {invoiceData.order.status}</Text>
                      </View>
                    </View>
                  </View>

                  {/* Details Grid (Seller Details, Bill To, Order Info) */}
                  <View style={styles.invoiceInfoGrid}>
                    {/* Seller Details */}
                    <View style={styles.invoiceInfoCard}>
                      <Text style={styles.invoiceInfoHeading}>📍 SELLER DETAILS</Text>
                      <Text style={styles.invoiceInfoName}>{SELLER_DETAILS.name}</Text>
                      <Text style={styles.invoiceInfoLine}>GSTIN: {SELLER_DETAILS.gstin}</Text>
                      <Text style={styles.invoiceInfoLine}>Phone: {SELLER_DETAILS.phone}</Text>
                      <Text style={styles.invoiceInfoLine}>Email: {SELLER_DETAILS.email}</Text>
                      <Text style={styles.invoiceInfoLine}>Location: {SELLER_DETAILS.address}</Text>
                    </View>

                    {/* Bill To */}
                    <View style={styles.invoiceInfoCard}>
                      <Text style={styles.invoiceInfoHeading}>👤 BILL TO (RETAILER)</Text>
                      <Text style={styles.invoiceInfoName}>{invoiceData.cleanUserName}</Text>
                      <Text style={styles.invoiceInfoLine}>Email: {user?.email || 'N/A'}</Text>
                      <Text style={styles.invoiceInfoLine}>
                        Phone: {user?.phone || SELLER_DETAILS.phone}
                      </Text>
                      <Text style={styles.invoiceInfoLine}>Delivery Hub: Patna, Bihar</Text>
                      <Text style={styles.invoiceInfoLine}>Tier: Active B2B Partner</Text>
                    </View>

                    {/* Order Info */}
                    <View style={styles.invoiceInfoCard}>
                      <Text style={styles.invoiceInfoHeading}>📦 ORDER LOGISTICS</Text>
                      <Text style={styles.invoiceInfoLine}>
                        Order Ref: {invoiceData.orderRef}
                      </Text>
                      <Text style={styles.invoiceInfoLine}>
                        Items Count: {invoiceData.items.length} item(s)
                      </Text>
                      <Text style={styles.invoiceInfoLine}>
                        Payment:{' '}
                        {String(invoiceData.order.payment_method || '').toLowerCase() === 'prepaid'
                          ? 'Prepaid VIP'
                          : 'Cash on Delivery (COD)'}
                      </Text>
                      <Text style={styles.invoiceInfoLine}>
                        Route Dispatch: Patna Central Depot
                      </Text>
                    </View>
                  </View>

                  {/* Products Table (Matching website table-box exactly) */}
                  <View style={styles.invoiceTableBox}>
                    {/* Table Header */}
                    <View style={styles.invoiceTableHeader}>
                      <Text style={[styles.invoiceTh, { flex: 2.2 }]}>ITEM DESCRIPTION</Text>
                      <Text style={[styles.invoiceTh, styles.textCenter, { flex: 0.8 }]}>QTY</Text>
                      <Text style={[styles.invoiceTh, styles.textRight, { flex: 1.2 }]}>RATE</Text>
                      <Text style={[styles.invoiceTh, styles.textRight, { flex: 1.3 }]}>
                        AMOUNT (₹)
                      </Text>
                    </View>

                    {/* Table Rows */}
                    {invoiceData.items.map((prod: any, idx: number) => {
                      const name = getItemName(prod);
                      const qty = Number(prod.quantity || prod.qty || 1);
                      const rate = Number(prod.unit_price || prod.price || 0);
                      const lineSubtotal =
                        rate > 0
                          ? rate * qty
                          : invoiceData.subtotal / (invoiceData.items.length || 1);

                      return (
                        <View key={`inv-row-${idx}`} style={styles.invoiceTableRow}>
                          <View style={{ flex: 2.2 }}>
                            <Text style={styles.invoiceItemTitle}>{name}</Text>
                            {prod.mrp ? (
                              <Text style={styles.invoiceItemMrp}>MRP: ₹{prod.mrp}/pc</Text>
                            ) : null}
                          </View>
                          <Text style={[styles.invoiceItemQty, styles.textCenter, { flex: 0.8 }]}>
                            {qty}
                          </Text>
                          <Text style={[styles.invoiceItemRate, styles.textRight, { flex: 1.2 }]}>
                            ₹{rate > 0 ? rate.toFixed(2) : (lineSubtotal / qty).toFixed(2)}
                          </Text>
                          <Text style={[styles.invoiceItemTotal, styles.textRight, { flex: 1.3 }]}>
                            ₹{lineSubtotal.toFixed(2)}
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  {/* Priority Processing Strip */}
                  <View style={styles.priorityStrip}>
                    <Text style={styles.priorityStripText}>
                      👑 PRIORITY ORDER PROCESSING ACTIVE FOR THIS B2B ACCOUNT
                    </Text>
                  </View>

                  {/* Totals & Calculations Section (Matching website layout & values) */}
                  <View style={styles.invoiceTotalsBox}>
                    <View style={styles.totalLine}>
                      <Text style={styles.totalLineLabel}>Subtotal:</Text>
                      <Text style={styles.totalLineValue}>₹{invoiceData.subtotal.toFixed(2)}</Text>
                    </View>

                    {/* Slab Discount */}
                    {invoiceData.slabDiscount > 0 ? (
                      <View style={styles.totalLine}>
                        <Text style={[styles.totalLineLabel, { color: '#16a34a' }]}>
                          • Volume Slab Discount:
                        </Text>
                        <Text style={[styles.totalLineValue, { color: '#16a34a' }]}>
                          -₹{invoiceData.slabDiscount.toFixed(2)}
                        </Text>
                      </View>
                    ) : null}

                    {/* Offer Discount */}
                    {invoiceData.offerDiscount > 0 ? (
                      <View style={styles.totalLine}>
                        <Text style={[styles.totalLineLabel, { color: '#16a34a' }]}>
                          • Offer / Promo Discount:
                        </Text>
                        <Text style={[styles.totalLineValue, { color: '#16a34a' }]}>
                          -₹{invoiceData.offerDiscount.toFixed(2)}
                        </Text>
                      </View>
                    ) : null}

                    {/* Total Savings Line */}
                    {invoiceData.totalSavings > 0 ? (
                      <View
                        style={[
                          styles.totalLine,
                          { borderTopWidth: 1, borderTopColor: '#ecdcc4', paddingTop: 6 },
                        ]}
                      >
                        <Text style={[styles.totalLineLabel, { fontWeight: '800', color: '#16a34a' }]}>
                          Total Savings:
                        </Text>
                        <Text style={[styles.totalLineValue, { fontWeight: '800', color: '#16a34a' }]}>
                          -₹{invoiceData.totalSavings.toFixed(2)}
                        </Text>
                      </View>
                    ) : null}

                    {/* Shipping Charges */}
                    <View style={styles.totalLine}>
                      <Text style={styles.totalLineLabel}>Shipping / Logistics:</Text>
                      <Text style={[styles.totalLineValue, { color: '#16a34a', fontWeight: 'bold' }]}>
                        {invoiceData.shippingFee === 0
                          ? 'FREE (VIP Distributor Delivery)'
                          : `₹${invoiceData.shippingFee.toFixed(2)}`}
                      </Text>
                    </View>

                    {/* GST 5% */}
                    <View style={styles.totalLine}>
                      <Text style={styles.totalLineLabel}>GST (5%) [CGST 2.5% + SGST 2.5%]:</Text>
                      <Text style={styles.totalLineValue}>₹{invoiceData.gstAmount.toFixed(2)}</Text>
                    </View>

                    {/* Final Total Bar */}
                    <View style={styles.finalTotalBar}>
                      <Text style={styles.finalTotalLabel}>INVOICE TOTAL (INR):</Text>
                      <Text style={styles.finalTotalValue}>₹{invoiceData.totalAmount.toFixed(2)}</Text>
                    </View>
                    <Text style={styles.gstIncludedNote}>
                      Total GST (5%) Included: ₹{invoiceData.gstAmount.toFixed(2)}
                    </Text>
                  </View>

                  {/* Footer Authenticity Seal */}
                  <View style={styles.invoiceFooterBox}>
                    <Text style={styles.invoiceFooterLine}>
                      ✓ This is an electronically generated official B2B Tax Invoice and is valid
                      without physical signature or seal
                    </Text>
                    <Text style={styles.invoiceFooterLine}>
                      ✓ For priority queries, please contact Ashirwad Enterprises Premium B2B Helpdesk
                      (+91 6204938006)
                    </Text>
                    <Text style={styles.invoiceFooterLine}>
                      ✓ Thank you for being a verified {SELLER_DETAILS.name} partner
                    </Text>
                    <Text style={styles.invoiceFooterTimestamp}>
                      Generated on {invoiceData.orderDate} at {invoiceData.orderTime} | ©{' '}
                      {SELLER_DETAILS.name}
                    </Text>
                  </View>

                  {/* Bottom Action Buttons inside invoice */}
                  <View style={styles.modalActionButtons}>
                    <TouchableOpacity
                      style={styles.shareInvoiceBtn}
                      onPress={() => handleShareInvoice(invoiceData.order)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.shareInvoiceBtnText}>📤 Share Invoice Details</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.webInvoiceBtn}
                      onPress={() => handleOpenWebInvoice(invoiceData.order)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.webInvoiceBtnText}>🌐 Open Web Invoice (Print/PDF)</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </ScrollView>
            </View>
          </Modal>
        ) : null}

        {/* ==================== GLOBAL HEADER STATUS FILTER MODAL ==================== */}
        <Modal
          visible={showStatusFilterModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowStatusFilterModal(false)}
        >
          <TouchableOpacity
            style={styles.statusFilterOverlay}
            activeOpacity={1}
            onPress={() => setShowStatusFilterModal(false)}
          >
            <View
              style={[
                styles.statusFilterCard,
                {
                  backgroundColor: isDark ? '#1e293b' : '#ffffff',
                  borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
                },
              ]}
            >
              {/* Modal Header */}
              <View style={styles.statusFilterHeader}>
                <View>
                  <Text
                    style={[
                      styles.statusFilterTitle,
                      { color: isDark ? '#ffffff' : '#0f172a' },
                    ]}
                  >
                    Filter Orders
                  </Text>
                  <Text
                    style={[
                      styles.statusFilterSubtitle,
                      { color: isDark ? '#94a3b8' : '#64748b' },
                    ]}
                  >
                    Select order fulfillment status
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setShowStatusFilterModal(false)}
                  style={[
                    styles.statusFilterCloseBtn,
                    { backgroundColor: isDark ? '#334155' : '#f1f5f9' },
                  ]}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '700',
                      color: isDark ? '#cbd5e1' : '#64748b',
                    }}
                  >
                    ✕
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Status Options */}
              <View style={{ gap: 8, marginTop: 14 }}>
                {[
                  { key: 'All', label: 'All Orders', icon: '📦', count: counts.All },
                  { key: 'Approved', label: 'Approved', icon: '✅', count: counts.Approved },
                  { key: 'Dispatched', label: 'Dispatched', icon: '🚚', count: counts.Dispatched },
                  { key: 'Delivered', label: 'Delivered', icon: '📬', count: counts.Delivered },
                  { key: 'Pending', label: 'Pending / Pre-order', icon: '⏳', count: counts.Pending },
                ].map((item) => {
                  const isSelected = activeTab === item.key;
                  return (
                    <TouchableOpacity
                      key={item.key}
                      style={[
                        styles.statusOptionRow,
                        {
                          backgroundColor: isSelected
                            ? isDark
                              ? 'rgba(240, 100, 28, 0.20)'
                              : 'rgba(254, 215, 170, 0.45)'
                            : isDark
                            ? '#0f172a'
                            : '#f8fafc',
                          borderColor: isSelected
                            ? '#f0641c'
                            : isDark
                            ? 'rgba(255,255,255,0.06)'
                            : 'rgba(0,0,0,0.06)',
                        },
                      ]}
                      onPress={() => {
                        setActiveTab(item.key as any);
                        setShowStatusFilterModal(false);
                      }}
                      activeOpacity={0.7}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <Text style={{ fontSize: 18, marginRight: 10 }}>{item.icon}</Text>
                        <Text
                          style={[
                            styles.statusOptionLabel,
                            {
                              color: isSelected
                                ? '#f0641c'
                                : isDark
                                ? '#ffffff'
                                : '#0f172a',
                              fontWeight: isSelected ? '800' : '600',
                            },
                          ]}
                        >
                          {item.label}
                        </Text>
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View
                          style={[
                            styles.statusOptionBadge,
                            {
                              backgroundColor: isSelected
                                ? '#f0641c'
                                : isDark
                                ? '#334155'
                                : '#e2e8f0',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusOptionBadgeText,
                              {
                                color: isSelected
                                  ? '#ffffff'
                                  : isDark
                                  ? '#94a3b8'
                                  : '#475569',
                              },
                            ]}
                          >
                            {item.count}
                          </Text>
                        </View>
                        {isSelected && (
                          <Text style={{ color: '#f0641c', fontSize: 16, fontWeight: '900' }}>
                            ✓
                          </Text>
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {activeTab !== 'All' && (
                <TouchableOpacity
                  style={styles.resetStatusFilterBtn}
                  onPress={() => {
                    setActiveTab('All');
                    setShowStatusFilterModal(false);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.resetStatusFilterBtnText}>Reset to All Orders</Text>
                </TouchableOpacity>
              )}
            </View>
          </TouchableOpacity>
        </Modal>
      </View>
    </AshirwadLiquidBackground>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  // VIP Partner Executive Banner
  vipPartnerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1.2,
  },
  vipBannerIcon: {
    fontSize: 22,
  },
  vipBannerTitle: {
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  vipBannerSub: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    lineHeight: 15,
  },


  // Active filters row
  activeFiltersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  activeFilterChip: {
    backgroundColor: '#f0641c',
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 12,
  },
  activeFilterChipText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },

  // List content
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 170,
  },

  // Specular Top Shine Line for Liquid Glass Card
  specularStreak: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1.5,
    borderRadius: 1,
    zIndex: 2,
  },

  // Redesigned Premium Order Card
  premiumOrderCard: {
    borderRadius: 22,
    borderWidth: 1.2,
    padding: 18,
    marginBottom: 16,
    position: 'relative',
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.08,
        shadowRadius: 18,
      },
      android: {
        elevation: 4,
      },
    }),
  },

  // 1. Top Row
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  orderCategoryLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  orderIdCopyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
    gap: 8,
  },
  orderIdHeading: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  copyPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 0.8,
  },
  copyPillText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  orderCreatedTimestamp: {
    fontSize: 12,
    marginTop: 4,
    fontWeight: '500',
  },
  orderValueCol: {
    alignItems: 'flex-end',
  },
  orderValueAmount: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.3,
    marginTop: 3,
  },

  // 2. Badges Row (Screenshot 3 alignment)
  badgesFlowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  priorityVipPill: {
    backgroundColor: '#0a1d53',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  priorityVipText: {
    color: '#fbbf24',
    fontSize: 11.5,
    fontWeight: '800',
  },
  statusPill: {
    paddingHorizontal: 13,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '800',
  },

  // ✓ Free Express Applied Pill (Exact Website Style)
  freeExpressPill: {
    backgroundColor: '#dcfce7',
    borderColor: '#86efac',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  freeExpressPillText: {
    color: '#15803d',
    fontSize: 12,
    fontWeight: '800',
  },

  paymentMethodPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  paymentMethodPillText: {
    fontSize: 12,
    fontWeight: '700',
  },

  // Rescheduled alert
  rescheduleAlertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 12,
  },
  rescheduleTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  rescheduleTagBadge: {
    backgroundColor: '#ffedd5',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  rescheduleTagText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#c2410c',
    letterSpacing: 0.3,
  },
  rescheduleSubText: {
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },

  // 3. Current Status Box (Screenshot 1 alignment)
  currentStatusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginTop: 14,
  },
  statusIconTile: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusIconChar: {
    fontSize: 20,
    fontWeight: '900',
  },
  statusTextCol: {
    flex: 1,
  },
  currentStatusHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  statusMainTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  statusSubtitleNote: {
    fontSize: 12,
    marginTop: 2,
  },
  estimatedDeliveryText: {
    fontSize: 12.5,
    fontWeight: '800',
    marginTop: 6,
  },

  // 4. Products Items Box
  productsBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginTop: 12,
  },
  productsBoxHeader: {
    marginBottom: 6,
  },
  productsBoxTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  productItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  itemDotBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: BrandColors.saffron,
    marginRight: 8,
  },
  productItemName: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  productMrpSub: {
    fontSize: 10.5,
    marginTop: 2,
  },
  productItemLineTotal: {
    fontSize: 12,
    fontWeight: '700',
  },
  expandItemsBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginTop: 8,
  },
  expandItemsText: {
    fontSize: 11,
    fontWeight: '800',
  },

  // 5. Payment Details Box (Screenshot 2 alignment)
  paymentDetailsBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginTop: 12,
  },
  paymentDetailsTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 8,
  },
  paymentInfoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  paymentInfoRow: {
    marginRight: 8,
  },
  paymentInfoLabel: {
    fontSize: 12.5,
  },
  paymentInfoValue: {
    fontWeight: '700',
  },
  paymentInfoValueBold: {
    fontWeight: '800',
  },
  walletDeductionRow: {
    marginTop: 8,
  },
  walletDeductionText: {
    color: '#15803d',
    fontSize: 12,
    fontWeight: '700',
  },

  // Amber COD Banner (Exact match with website & Screenshot 2)
  codCalloutBox: {
    backgroundColor: '#fef3c7',
    borderColor: '#fbbf24',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  codCalloutTitle: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#92400e',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  codCalloutSub: {
    fontSize: 11,
    color: '#78350f',
    marginTop: 2,
    fontWeight: '500',
  },
  codCalloutAmount: {
    fontSize: 18,
    fontWeight: '900',
    color: '#b45309',
  },

  // 6. Card Actions Footer
  cardActionsFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
  },
  taxInvoiceBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9.5,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  taxInvoiceBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  gstTag: {
    marginLeft: 6,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  gstTagText: {
    fontSize: 9,
    fontWeight: '900',
  },
  pendingInvoiceBox: {
    flex: 1.2,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingInvoiceText: {
    fontSize: 10.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  trackOrderBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    paddingVertical: 9.5,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  trackOrderBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },

  // Empty state
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 40,
  },
  emptyCardBox: {
    borderRadius: 22,
    borderWidth: 1.2,
    padding: 28,
    alignItems: 'center',
    width: '100%',
    maxWidth: 380,
    shadowColor: '#0a1d53',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 3,
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  emptySubtitle: {
    fontSize: 13,
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 18,
  },

  // ==================== INVOICE MODAL STYLES (MATCHING WEBSITE) ====================
  modalRoot: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  modalHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'ios' ? 52 : 16,
    paddingHorizontal: 14,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#ecdcc4',
  },
  modalCloseBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(0,0,0,0.05)',
    borderRadius: 8,
  },
  modalCloseBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  modalHeaderTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0a1d53',
    flex: 1,
    textAlign: 'center',
    marginHorizontal: 4,
  },
  modalHeaderActions: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  modalHeaderIconBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#fbf5ea',
    borderWidth: 1,
    borderColor: '#ecdcc4',
    borderRadius: 8,
  },
  modalHeaderIconText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0a1d53',
  },
  modalScroll: {
    flex: 1,
  },
  modalScrollContent: {
    padding: 16,
    paddingBottom: 50,
  },
  invoiceSheet: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#ecdcc4',
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#0a1d53',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.08,
        shadowRadius: 18,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  invoiceTopStripe: {
    height: 6,
    backgroundColor: '#f0641c',
  },
  invoiceBrandRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1e4d0',
  },
  invoiceBrandLeft: {
    flex: 1.2,
    marginRight: 10,
  },
  invoiceBrandTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0a1d53',
  },
  invoiceBrandSubtitle: {
    fontSize: 10.5,
    color: '#64748b',
    marginTop: 2,
    fontWeight: '500',
  },
  premiumPartnerBadge: {
    marginTop: 6,
    backgroundColor: '#0a1d53',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  premiumPartnerText: {
    color: '#fbbf24',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  invoiceBrandRight: {
    flex: 1,
    alignItems: 'flex-end',
  },
  invoiceTypeHeader: {
    fontSize: 12,
    fontWeight: '900',
    color: '#f0641c',
    letterSpacing: 0.5,
  },
  invoiceNumText: {
    fontSize: 10.5,
    color: '#334155',
    marginTop: 3,
  },
  invoiceDateText: {
    fontSize: 10.5,
    color: '#334155',
    marginTop: 2,
  },
  invoiceVerifiedPill: {
    marginTop: 4,
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  invoiceVerifiedText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#059669',
  },
  invoiceInfoGrid: {
    padding: 14,
    backgroundColor: '#fbf5ea',
    gap: 10,
  },
  invoiceInfoCard: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#ecdcc4',
  },
  invoiceInfoHeading: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#f0641c',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  invoiceInfoName: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0a1d53',
    marginBottom: 2,
  },
  invoiceInfoLine: {
    fontSize: 10.5,
    color: '#334155',
    marginTop: 1,
  },
  invoiceTableBox: {
    marginHorizontal: 14,
    marginTop: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ecdcc4',
    overflow: 'hidden',
  },
  invoiceTableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f0641c',
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  invoiceTh: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  invoiceTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1e4d0',
    backgroundColor: '#fffdf8',
  },
  invoiceItemTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0a1d53',
  },
  invoiceItemMrp: {
    fontSize: 9.5,
    color: '#64748b',
    marginTop: 1,
  },
  invoiceItemQty: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
  },
  invoiceItemRate: {
    fontSize: 11.5,
    color: '#334155',
  },
  invoiceItemTotal: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0a1d53',
  },
  textCenter: {
    textAlign: 'center',
  },
  textRight: {
    textAlign: 'right',
  },
  priorityStrip: {
    marginHorizontal: 14,
    marginTop: 12,
    backgroundColor: '#0a1d53',
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  priorityStripText: {
    color: '#fbbf24',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  invoiceTotalsBox: {
    marginHorizontal: 14,
    marginTop: 12,
    padding: 14,
    backgroundColor: '#fbf5ea',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ecdcc4',
  },
  totalLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  totalLineLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
  },
  totalLineValue: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0a1d53',
  },
  finalTotalBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f0641c',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginTop: 8,
  },
  finalTotalLabel: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 0.3,
  },
  finalTotalValue: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#ffffff',
  },
  gstIncludedNote: {
    fontSize: 9.5,
    color: '#64748b',
    textAlign: 'right',
    marginTop: 6,
    fontWeight: '500',
  },
  invoiceFooterBox: {
    margin: 14,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#ecdcc4',
    alignItems: 'center',
  },
  invoiceFooterLine: {
    fontSize: 9.5,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 4,
    lineHeight: 13,
  },
  invoiceFooterTimestamp: {
    fontSize: 8.5,
    color: '#94a3b8',
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#f1e4d0',
    textAlign: 'center',
  },
  modalActionButtons: {
    paddingHorizontal: 14,
    paddingBottom: 20,
    gap: 10,
  },
  shareInvoiceBtn: {
    backgroundColor: '#ea580c',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  shareInvoiceBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  webInvoiceBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#f0641c',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  webInvoiceBtnText: {
    color: '#f0641c',
    fontSize: 13,
    fontWeight: '800',
  },

  // Status Filter Modal (Global)
  statusFilterOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  statusFilterCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  statusFilterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 4,
  },
  statusFilterTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  statusFilterSubtitle: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  statusFilterCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.2,
  },
  statusOptionLabel: {
    fontSize: 14,
  },
  statusOptionBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 10,
    minWidth: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusOptionBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  resetStatusFilterBtn: {
    marginTop: 14,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: 'rgba(240, 100, 28, 0.10)',
    borderWidth: 1,
    borderColor: '#f0641c',
  },
  resetStatusFilterBtnText: {
    color: '#f0641c',
    fontSize: 13,
    fontWeight: '800',
  },
});
