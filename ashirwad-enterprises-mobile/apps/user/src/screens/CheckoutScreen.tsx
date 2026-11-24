import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
  Linking,
  Animated,
  Easing,
  Image,
  Share,
  Platform,
  Dimensions,
  BackHandler,
} from 'react-native';
const PanResponder = (require('react-native') as any).PanResponder || {
  create: () => ({ panHandlers: {} }),
};
import * as FileSystem from 'expo-file-system';
import { jsPDF } from 'jspdf';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import {
  formatCurrency,
  formatSlabRuleText,
  isCustomerPremium,
  cleanCustomerName,
  isOfferEligibleForUser,
  isOfferPremiumOnly,
  deriveBrand,
  parseProductMetadata,
  isSlabActive,
} from '@ashirwad/utils';
import {
  ordersApi,
  addressesApi,
  walletApi,
  couponsApi,
  offersApi,
  expressLocationsApi,
  paymentsApi,
} from '@ashirwad/api';
import { AshirwadRazorpayModal, RazorpayModalOptions, RazorpayPaymentSuccessData } from '../components/AshirwadRazorpayModal';
import { AshirwadGlobalHeader } from '../components/AshirwadGlobalHeader';

const DEFAULT_PRODUCT_IMAGE =
  'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60';

export interface OrderSuccessData {
  orderId: string;
  formattedOrderId: string;
  orderNumber: string;
  placedAt: string;
  items: Array<{
    product_id: string;
    product_name: string;
    qty: number;
    price: number;
    rawTotal: number;
    totalAfter: number;
    slab?: any;
    image_url?: string;
    category?: string;
    mrp?: number;
  }>;
  pricing: {
    subtotal: number;
    totalSlabSavings: number;
    adminOfferSavings: number;
    couponDiscount: number;
    couponCode?: string;
    gstAmount: number;
    shippingFee: number;
    shippingMethod: string;
    orderTotal: number;
    walletDeduction: number;
    remainingPayable: number;
  };
  payment: {
    method: 'online' | 'wallet' | 'cod';
    isOnline: boolean;
    isWalletOnly: boolean;
    isCod: boolean;
    status: 'paid' | 'pending';
    razorpayPaymentId?: string;
    razorpayOrderId?: string;
    amountPaidOnline: number;
    walletAmountUsed: number;
  };
  shippingAddress: {
    fullName: string;
    phone: string;
    addressLine: string;
    city: string;
    state: string;
    pincode: string;
  };
}

interface StockIssue {
  product_id: string;
  name: string;
  requested: number;
  available: number;
  status: 'out_of_stock' | 'insufficient' | string;
}

function calculateAdminOfferSavings(offer: any, items: any[], subtotal: number, isUserPremium?: boolean) {
  if (!offer || subtotal <= 0) return { savings: 0, eligibleCount: 0 };
  if (isOfferPremiumOnly(offer) && !isUserPremium) {
    return { savings: 0, eligibleCount: 0 };
  }
  const minAmount = Number(offer.minimum_amount ?? offer.minimumAmount ?? 0);
  if (subtotal < minAmount) return { savings: 0, eligibleCount: 0 };

  const targetProductId = offer.product_id || offer.productId || null;

  const eligibleItems = items.filter((item) => {
    if (targetProductId && String(item.product_id) !== String(targetProductId)) {
      return false;
    }
    if (item.hasActiveSlab) {
      return false;
    }
    return true;
  });

  if (eligibleItems.length === 0) return { savings: 0, eligibleCount: 0 };

  const eligibleTotal = eligibleItems.reduce((acc, i) => acc + Number(i.rawTotal || 0), 0);
  const discType = String(offer.discount_type || offer.discountType || 'percent').toLowerCase();
  const discVal = Number(offer.discount_value ?? offer.discountValue ?? 0);

  let savings = 0;
  if (discType === 'percent' || discType === 'percentage') {
    savings = Math.round(eligibleTotal * (discVal / 100) * 100) / 100;
  } else {
    const totalQty = eligibleItems.reduce((acc, i) => acc + Number(i.quantity || i.qty || 0), 0);
    savings = Math.round(discVal * totalQty * 100) / 100;
  }

  return { savings, eligibleCount: eligibleItems.length };
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// ─── Layer 3: Premium Star & Sparkle Celebration Elements ───
// Strictly Stars, Sparkles, and Micro Glowing Particles (No flowers or floral items)
const SPARKLE_BURST_ITEMS = [
  { symbol: '✦', color: '#f59e0b', size: 16 },
  { symbol: '✧', color: '#10b981', size: 15 },
  { symbol: '✨', color: '#ea580c', size: 17 },
  { symbol: '★', color: '#d97706', size: 14 },
  { symbol: '✦', color: '#2563eb', size: 16 },
  { symbol: '✧', color: '#f59e0b', size: 15 },
  { symbol: '✨', color: '#10b981', size: 18 },
  { symbol: '★', color: '#ea580c', size: 14 },
  { symbol: '✦', color: '#d97706', size: 16 },
  { symbol: '✧', color: '#3b82f6', size: 15 },
  { symbol: '✨', color: '#f59e0b', size: 17 },
  { symbol: '★', color: '#10b981', size: 14 },
];

interface AmbientParticleItem {
  id: number;
  type: 'symbol' | 'dot';
  symbol?: string;
  color: string;
  xPercent: number;
  yPos: number;
  size: number;
  duration: number;
  delay: number;
  driftY: number;
}

const AMBIENT_PARTICLES: AmbientParticleItem[] = [
  // Upper hero sparkle aura
  { id: 1, type: 'symbol', symbol: '✦', color: '#f59e0b', xPercent: 18, yPos: 38, size: 16, duration: 2200, delay: 0, driftY: -10 },
  { id: 2, type: 'symbol', symbol: '✧', color: '#10b981', xPercent: 82, yPos: 48, size: 15, duration: 2600, delay: 200, driftY: 8 },
  { id: 3, type: 'symbol', symbol: '✨', color: '#ea580c', xPercent: 28, yPos: 90, size: 16, duration: 2400, delay: 400, driftY: -8 },
  { id: 4, type: 'symbol', symbol: '★', color: '#d97706', xPercent: 74, yPos: 105, size: 13, duration: 2800, delay: 150, driftY: 10 },
  { id: 5, type: 'dot', color: '#f59e0b', xPercent: 12, yPos: 125, size: 5, duration: 2100, delay: 300, driftY: -12 },
  { id: 6, type: 'dot', color: '#10b981', xPercent: 88, yPos: 135, size: 6, duration: 2500, delay: 500, driftY: 12 },

  // Mid section sparkles (along side gutters and reference card)
  { id: 7, type: 'symbol', symbol: '✦', color: '#3b82f6', xPercent: 8, yPos: 175, size: 15, duration: 2700, delay: 250, driftY: -8 },
  { id: 8, type: 'symbol', symbol: '✧', color: '#f59e0b', xPercent: 92, yPos: 190, size: 14, duration: 2300, delay: 350, driftY: 9 },
  { id: 9, type: 'symbol', symbol: '✨', color: '#10b981', xPercent: 50, yPos: 150, size: 15, duration: 2900, delay: 600, driftY: -6 },
  { id: 10, type: 'dot', color: '#ea580c', xPercent: 15, yPos: 235, size: 5, duration: 2200, delay: 450, driftY: 10 },
  { id: 11, type: 'dot', color: '#3b82f6', xPercent: 86, yPos: 250, size: 5, duration: 2400, delay: 100, driftY: -10 },
  { id: 12, type: 'symbol', symbol: '★', color: '#f59e0b', xPercent: 6, yPos: 305, size: 13, duration: 2600, delay: 300, driftY: 8 },

  // Lower section subtle light particles
  { id: 13, type: 'symbol', symbol: '✦', color: '#10b981', xPercent: 94, yPos: 335, size: 14, duration: 2800, delay: 200, driftY: -9 },
  { id: 14, type: 'symbol', symbol: '✧', color: '#ea580c', xPercent: 10, yPos: 405, size: 13, duration: 2500, delay: 550, driftY: 11 },
  { id: 15, type: 'dot', color: '#10b981', xPercent: 90, yPos: 435, size: 5, duration: 2300, delay: 150, driftY: -8 },
  { id: 16, type: 'symbol', symbol: '✨', color: '#f59e0b', xPercent: 8, yPos: 495, size: 14, duration: 2700, delay: 400, driftY: 10 },
  { id: 17, type: 'symbol', symbol: '✦', color: '#3b82f6', xPercent: 92, yPos: 525, size: 14, duration: 2900, delay: 350, driftY: -10 },
  { id: 18, type: 'dot', color: '#f59e0b', xPercent: 14, yPos: 575, size: 5, duration: 2400, delay: 250, driftY: 8 },
];

const AmbientSparkleParticle: React.FC<{ item: AmbientParticleItem; active: boolean }> = ({
  item,
  active,
}) => {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, {
          toValue: 1,
          duration: item.duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(anim, {
          toValue: 0,
          duration: item.duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    const timer = setTimeout(() => {
      loop.start();
    }, item.delay);

    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, [active, anim, item.delay, item.duration]);

  const opacity = anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.25, 0.85, 0.3],
  });

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, item.driftY],
  });

  const scale = anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.75, 1.2, 0.8],
  });

  const left = (SCREEN_WIDTH * item.xPercent) / 100 - item.size / 2;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ambientParticleItem,
        {
          left,
          top: item.yPos,
          transform: [{ translateY }, { scale }],
          opacity,
        },
      ]}
    >
      {item.type === 'symbol' ? (
        <Text
          style={{
            fontSize: item.size,
            color: item.color,
            fontWeight: '700',
            textShadowColor: item.color,
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: 6,
          }}
        >
          {item.symbol}
        </Text>
      ) : (
        <View
          style={{
            width: item.size,
            height: item.size,
            borderRadius: item.size / 2,
            backgroundColor: item.color,
            shadowColor: item.color,
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.8,
            shadowRadius: 4,
            elevation: 2,
          }}
        />
      )}
    </Animated.View>
  );
};

// ─── Layer 2 & 3: Ambient Glow & Sparkle Celebration Background ───
const PremiumSparklesCelebrationBackground: React.FC<{ active: boolean }> = ({ active }) => {
  const glowPulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowPulse, {
          toValue: 1,
          duration: 3000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(glowPulse, {
          toValue: 0,
          duration: 3000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [active, glowPulse]);

  if (!active) return null;

  const glowScale = glowPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1.25],
  });

  const glowOpacity = glowPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.65, 0.35],
  });

  return (
    <View style={styles.sparkleBackgroundContainer} pointerEvents="none">
      {/* Layer 2: Soft Ambient Radial Glow Halo Behind Hero */}
      <Animated.View
        style={[
          styles.ambientGlowHaloOuter,
          {
            transform: [{ scale: glowScale }],
            opacity: glowOpacity,
          },
        ]}
      />
      <View style={styles.ambientGlowHaloInner} />

      {/* Layer 3: Animated Stars + Sparkles + Small Glowing Particles */}
      {AMBIENT_PARTICLES.map((particle) => (
        <AmbientSparkleParticle
          key={`sparkle-${particle.id}`}
          item={particle}
          active={active}
        />
      ))}
    </View>
  );
};

// ─── Layer 4: Order Success Checkmark & Sparkle Pop ───
const SuccessSparkleCheckmark: React.FC<{ active: boolean }> = ({ active }) => {
  const checkScale = useRef(new Animated.Value(0.2)).current;
  const rippleScale = useRef(new Animated.Value(0.8)).current;
  const rippleOpacity = useRef(new Animated.Value(0)).current;
  const burstAnim = useRef(new Animated.Value(0)).current;

  const triggerBurst = () => {
    checkScale.setValue(0.3);
    rippleScale.setValue(0.8);
    rippleOpacity.setValue(0.7);
    burstAnim.setValue(0);

    Animated.parallel([
      Animated.spring(checkScale, {
        toValue: 1,
        friction: 5,
        tension: 110,
        useNativeDriver: true,
      }),
      Animated.timing(rippleScale, {
        toValue: 2.1,
        duration: 1100,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(rippleOpacity, {
        toValue: 0,
        duration: 1100,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(burstAnim, {
        toValue: 1,
        duration: 1500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  };

  useEffect(() => {
    if (active) {
      triggerBurst();
    }
  }, [active]);

  return (
    <View style={styles.sparkleBurstCenterWrap}>
      {/* 12 Radial Stars & Sparkle Particles (No flowers) */}
      {SPARKLE_BURST_ITEMS.map((item, index) => {
        const angle = (index * 360 / SPARKLE_BURST_ITEMS.length) * (Math.PI / 180);
        const distance = 58 + (index % 3) * 20;
        const targetX = Math.cos(angle) * distance;
        const targetY = Math.sin(angle) * distance;
        const rotDir = index % 2 === 0 ? 1 : -1;

        const translateX = burstAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [0, targetX],
        });
        const translateY = burstAnim.interpolate({
          inputRange: [0, 0.45, 1],
          outputRange: [0, targetY, targetY + 22],
        });
        const scale = burstAnim.interpolate({
          inputRange: [0, 0.2, 0.75, 1],
          outputRange: [0.1, 1.35, 0.9, 0],
        });
        const opacity = burstAnim.interpolate({
          inputRange: [0, 0.08, 0.7, 1],
          outputRange: [0, 1, 0.85, 0],
        });
        const rotate = burstAnim.interpolate({
          inputRange: [0, 1],
          outputRange: ['0deg', `${rotDir * 240}deg`],
        });

        return (
          <Animated.View
            key={`sparkle-burst-${index}`}
            pointerEvents="none"
            style={[
              styles.radialSparkleWrap,
              {
                transform: [{ translateX }, { translateY }, { scale }, { rotate }],
                opacity,
              },
            ]}
          >
            <Text
              style={{
                fontSize: item.size,
                color: item.color,
                fontWeight: '900',
                textShadowColor: item.color,
                textShadowOffset: { width: 0, height: 0 },
                textShadowRadius: 6,
              }}
            >
              {item.symbol}
            </Text>
          </Animated.View>
        );
      })}

      {/* Outer Glow Wave Ripple Ring */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.sparkleCheckRippleRing,
          {
            transform: [{ scale: rippleScale }],
            opacity: rippleOpacity,
          },
        ]}
      />

      {/* Spring Pop Green Checkmark */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={triggerBurst}
        style={styles.sparkleCheckTouchTarget}
      >
        <Animated.View
          style={[
            styles.successCheckOuterRing,
            { transform: [{ scale: checkScale }] },
          ]}
        >
          <View style={styles.successCheckCircle}>
            <Text style={styles.successCheckIcon}>✓</Text>
          </View>
        </Animated.View>
      </TouchableOpacity>
    </View>
  );
};

// ─── Executive Vector Icon Components for Checkout Action Button ───
const VectorSecurityLock: React.FC<{ size?: number; color?: string }> = ({ size = 18, color = '#ffffff' }) => {
  const scale = size / 18;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: 10 * scale,
          height: 8 * scale,
          borderTopLeftRadius: 5 * scale,
          borderTopRightRadius: 5 * scale,
          borderWidth: 1.8 * scale,
          borderColor: color,
          borderBottomWidth: 0,
          marginBottom: -1 * scale,
        }}
      />
      <View
        style={{
          width: 14 * scale,
          height: 10 * scale,
          borderRadius: 3 * scale,
          backgroundColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: 2.4 * scale,
            height: 2.4 * scale,
            borderRadius: 1.2 * scale,
            backgroundColor: '#ea580c',
          }}
        />
        <View
          style={{
            width: 1.4 * scale,
            height: 2.5 * scale,
            backgroundColor: '#ea580c',
            borderBottomLeftRadius: 0.6 * scale,
            borderBottomRightRadius: 0.6 * scale,
          }}
        />
      </View>
    </View>
  );
};

const VectorWallet: React.FC<{ size?: number; color?: string }> = ({ size = 18, color = '#ffffff' }) => {
  const scale = size / 18;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: 15 * scale,
          height: 11 * scale,
          borderRadius: 3 * scale,
          borderWidth: 1.8 * scale,
          borderColor: color,
          justifyContent: 'center',
          alignItems: 'flex-end',
          paddingRight: 1 * scale,
        }}
      >
        <View
          style={{
            width: 4.5 * scale,
            height: 4 * scale,
            backgroundColor: color,
            borderTopLeftRadius: 1.5 * scale,
            borderBottomLeftRadius: 1.5 * scale,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: 1.4 * scale,
              height: 1.4 * scale,
              borderRadius: 0.7 * scale,
              backgroundColor: '#16a34a',
            }}
          />
        </View>
      </View>
    </View>
  );
};

const VectorExpressBox: React.FC<{ size?: number; color?: string }> = ({ size = 18, color = '#ffffff' }) => {
  const scale = size / 18;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: 14 * scale,
          height: 13 * scale,
          borderRadius: 2.5 * scale,
          backgroundColor: 'rgba(255, 255, 255, 0.25)',
          borderWidth: 1.8 * scale,
          borderColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            position: 'absolute',
            width: 3 * scale,
            height: '100%',
            backgroundColor: color,
            opacity: 0.85,
          }}
        />
        <View
          style={{
            position: 'absolute',
            height: 2.5 * scale,
            width: '100%',
            backgroundColor: color,
            opacity: 0.85,
          }}
        />
      </View>
    </View>
  );
};

// ─── High-Tech Vector Logistics Pipeline Nodes ───
const VectorDepotNode: React.FC<{ beaconPulse: any }> = ({ beaconPulse }) => {
  return (
    <View style={styles.depotNodeContainer}>
      <View style={styles.depotAntennaWrap}>
        <View style={styles.depotAntennaMast} />
        <Animated.View style={[styles.depotAntennaBeacon, { opacity: beaconPulse }]} />
      </View>
      <View style={styles.depotBuildingBody}>
        <View style={styles.depotRoofGable} />
        <View style={styles.depotBaysRow}>
          <View style={styles.depotBayShutter} />
          <View style={[styles.depotBayShutter, styles.depotBayShutterActive]} />
        </View>
      </View>
      <Text style={styles.pipelineNodeLabel} numberOfLines={1}>DEPOT</Text>
    </View>
  );
};

const VectorStoreNode: React.FC = () => {
  return (
    <View style={styles.storeNodeContainer}>
      <View style={styles.storeCanopyWrap}>
        <View style={[styles.storeCanopySegment, { backgroundColor: '#ffffff' }]} />
        <View style={[styles.storeCanopySegment, { backgroundColor: '#f97316' }]} />
        <View style={[styles.storeCanopySegment, { backgroundColor: '#ffffff' }]} />
        <View style={[styles.storeCanopySegment, { backgroundColor: '#f97316' }]} />
      </View>
      <View style={styles.storeFacade}>
        <View style={styles.storeEntrancePortal} />
      </View>
      <Text style={styles.pipelineNodeLabel} numberOfLines={1}>HUB</Text>
    </View>
  );
};

const VectorLogisticsTruck: React.FC = () => {
  return (
    <View style={styles.truckCompositeWrap}>
      <View style={styles.truckThrusterTail}>
        <View style={styles.truckThrusterLineUpper} />
        <View style={styles.truckThrusterLineLower} />
      </View>

      <View style={styles.truckBodyCluster}>
        <View style={styles.truckCargoBox}>
          <View style={styles.truckCargoDoorSeam} />
          <View style={styles.truckCargoEmblemDot} />
        </View>

        <View style={styles.truckCabinBox}>
          <View style={styles.truckCabinWindshield} />
          <View style={styles.truckCabinHeadlight} />
        </View>

        <View style={styles.truckWheelsTrack}>
          <View style={[styles.truckWheelTire, styles.truckWheelRear]}>
            <View style={styles.truckWheelHub} />
          </View>
          <View style={[styles.truckWheelTire, styles.truckWheelFront]}>
            <View style={styles.truckWheelHub} />
          </View>
        </View>
      </View>
    </View>
  );
};

export const CheckoutScreen: React.FC<{
  navigation: any;
  route: any;
  onOpenSidebar?: () => void;
  unreadNotificationsCount?: number;
  companyName?: string;
  territory?: string;
}> = ({
  navigation,
  route,
  onOpenSidebar,
  unreadNotificationsCount = 0,
  companyName,
  territory,
}) => {
    const { theme, isDark } = useTheme();
    const { user } = useAuth();
    const {
      items = [],
      summary = { grandTotal: 0, subtotal: 0, rawSubtotal: 0, discountTotal: 0, shippingFee: 0 },
      shippingMethod: initialShippingMethod = null,
      couponCode: initialCoupon = '',
      adminOffer: initialAdminOffer = null,
      adminOfferSavings: initialAdminOfferSavings = 0,
    } = route.params || {};

    // Delivery & payment selections
    const [shippingMethod, setShippingMethod] = useState<'standard' | 'express' | 'pickup_drive' | null>(
      initialShippingMethod || 'standard'
    );
    const [paymentMethod, setPaymentMethod] = useState<'cod' | 'online' | null>(null);
    const [codAcknowledged, setCodAcknowledged] = useState(false);
    const scrollRef = useRef<ScrollView>(null);

    // Address & profile state
    const [addressLine, setAddressLine] = useState(user?.shop_address || 'Main Road, Patna City');
    const [city, setCity] = useState('Patna');
    const [state, setState] = useState('Bihar');
    const [pincode, setPincode] = useState('800008');
    const [district, setDistrict] = useState('');
    const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
    const [loadingAddr, setLoadingAddr] = useState(true);

    // Express serviceability (API-driven)
    const [expressServiceable, setExpressServiceable] = useState<boolean | null>(null);
    const [expressCheckLoading, setExpressCheckLoading] = useState(false);
    const [expressCheckMessage, setExpressCheckMessage] = useState('');

    // Wallet State
    const [walletBalance, setWalletBalance] = useState(0);
    const [useWallet, setUseWallet] = useState(false);
    const [walletAmountToUse, setWalletAmountToUse] = useState(0);

    // Coupons
    const [coupon, setCoupon] = useState(initialCoupon);
    const [couponDiscount, setCouponDiscount] = useState(0);
    const [couponDetails, setCouponDetails] = useState<any | null>(null);
    const [couponFeedback, setCouponFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
    const [applyingCoupon, setApplyingCoupon] = useState(false);

    // Admin Offers from database
    const [adminOffers, setAdminOffers] = useState<any[]>(initialAdminOffer ? [initialAdminOffer] : []);

    // Stock Validation & Temporary Lock State
    const [checkingStock, setCheckingStock] = useState(false);
    const [stockIssues, setStockIssues] = useState<StockIssue[]>([]);
    const [showStockModal, setShowStockModal] = useState(false);

    // Product Details Modal State
    const [selectedProductDetail, setSelectedProductDetail] = useState<any | null>(null);

    // 2-Minute Temporary Stock Lock State
    const [activeLockId, setActiveLockId] = useState<string | null>(null);
    const [lockExpiresAt, setLockExpiresAt] = useState<number | null>(null);
    const [lockSecondsLeft, setLockSecondsLeft] = useState<number>(0);
    const activeLockIdRef = useRef<string | null>(null);
    activeLockIdRef.current = activeLockId;

    // Order submission
    const [submitting, setSubmitting] = useState(false);

    // Razorpay Checkout Modal State
    const [showRazorpayModal, setShowRazorpayModal] = useState(false);
    const [razorpayOptions, setRazorpayOptions] = useState<RazorpayModalOptions | null>(null);
    const [paymentProcessing, setPaymentProcessing] = useState(false);

    // Order Success Modal & Receipt Printing State
    const [showOrderSuccessModal, setShowOrderSuccessModal] = useState(false);
    const [orderSuccessData, setOrderSuccessData] = useState<OrderSuccessData | null>(null);
    const [isGeneratingReceipt, setIsGeneratingReceipt] = useState(false);

    // Drag-to-dismiss gesture for Order Success Modal
    const successSheetTranslateY = useRef(new Animated.Value(0)).current;

    const handleCloseSuccessModal = () => {
      Animated.timing(successSheetTranslateY, {
        toValue: SCREEN_HEIGHT,
        duration: 240,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }).start(() => {
        setShowOrderSuccessModal(false);
        successSheetTranslateY.setValue(0);
        navigation.navigate('Orders');
      });
    };

    const successPanResponder = useRef(
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gestureState) => {
          return Math.abs(gestureState.dy) > 3;
        },
        onPanResponderMove: (_, gestureState) => {
          if (gestureState.dy > 0) {
            successSheetTranslateY.setValue(gestureState.dy);
          } else {
            // Subtle resistance when dragging upwards
            successSheetTranslateY.setValue(gestureState.dy * 0.15);
          }
        },
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dy > 95 || gestureState.vy > 0.6) {
            handleCloseSuccessModal();
          } else {
            Animated.spring(successSheetTranslateY, {
              toValue: 0,
              friction: 7,
              tension: 90,
              useNativeDriver: true,
            }).start();
          }
        },
      })
    ).current;

    useEffect(() => {
      if (showOrderSuccessModal) {
        successSheetTranslateY.setValue(0);
      }
    }, [showOrderSuccessModal, successSheetTranslateY]);

    // Animated Delivery Vehicle Validation Pipeline State
    const [showVehicleLoader, setShowVehicleLoader] = useState(false);
    const [validationStage, setValidationStage] = useState<1 | 2 | 3>(1);
    const [validationStatusText, setValidationStatusText] = useState('Checking order details & delivery eligibility...');

    const isButtonLoading = Boolean(submitting || checkingStock || paymentProcessing || showVehicleLoader);

    // ── Hardware & Navigation Back Handler (Checkout Safety Interceptor) ──
    useEffect(() => {
      const handleCheckoutBack = () => {
        // 1. If Order Success Modal is open, back navigates to Orders!
        if (showOrderSuccessModal && orderSuccessData) {
          handleCloseSuccessModal();
          return true;
        }
        // 2. If Payment / Order Submission is actively processing, block back to prevent orphaned/duplicate payments
        if (submitting || paymentProcessing || showVehicleLoader) {
          Alert.alert(
            'Order Processing in Progress',
            'Please wait while your order and payment are being securely confirmed. Do not close or navigate away.',
            [{ text: 'OK' }]
          );
          return true;
        }
        // 3. If Razorpay modal is open, confirm before dismissing
        if (showRazorpayModal) {
          Alert.alert(
            'Cancel Payment Session?',
            'Are you sure you want to cancel the active online payment session?',
            [
              { text: 'Keep Paying', style: 'cancel' },
              {
                text: 'Yes, Cancel',
                style: 'destructive',
                onPress: () => setShowRazorpayModal(false),
              },
            ]
          );
          return true;
        }
        // 4. Close sub-modals if open
        if (selectedProductDetail) {
          setSelectedProductDetail(null);
          return true;
        }
        if (showStockModal) {
          setShowStockModal(false);
          return true;
        }
        // 5. Default: let navigation go back to previous screen (Cart)
        return false;
      };

      // Register with App.tsx navigation stack
      let unregisterNav: (() => void) | undefined;
      if (navigation?.registerBackHandler) {
        unregisterNav = navigation.registerBackHandler(handleCheckoutBack);
      }

      // Register with native Android BackHandler
      const subscription = BackHandler.addEventListener('hardwareBackPress', handleCheckoutBack);

      return () => {
        if (unregisterNav) unregisterNav();
        subscription.remove();
      };
    }, [
      showOrderSuccessModal,
      orderSuccessData,
      submitting,
      paymentProcessing,
      showVehicleLoader,
      showRazorpayModal,
      selectedProductDetail,
      showStockModal,
      navigation,
    ]);

    // Animation values for interactive button and delivery truck
    const btnScale = useRef(new Animated.Value(1)).current;
    const truckProgress = useRef(new Animated.Value(0)).current;
    const truckBob = useRef(new Animated.Value(0)).current;
    const radarPulse = useRef(new Animated.Value(0)).current;
    const shimmerSweep = useRef(new Animated.Value(0)).current;
    const arrowNudge = useRef(new Animated.Value(0)).current;
    const beaconPulse = useRef(new Animated.Value(0.4)).current;
    const [trackAvailableWidth, setTrackAvailableWidth] = useState(120);

    const handlePressIn = () => {
      Animated.spring(btnScale, {
        toValue: 0.96,
        useNativeDriver: true,
        speed: 50,
        bounciness: 4,
      }).start();
    };

    const handlePressOut = () => {
      Animated.spring(btnScale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 40,
        bounciness: 8,
      }).start();
    };

    // Continuous luxury shimmer sweep and idle arrow nudge
    useEffect(() => {
      const shimmerAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(shimmerSweep, {
            toValue: 1,
            duration: 2200,
            easing: Easing.bezier(0.4, 0, 0.2, 1),
            useNativeDriver: true,
          }),
          Animated.delay(1600),
          Animated.timing(shimmerSweep, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ])
      );

      const arrowAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(arrowNudge, {
            toValue: 3.5,
            duration: 750,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(arrowNudge, {
            toValue: 0,
            duration: 750,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ])
      );

      shimmerAnimation.start();
      arrowAnimation.start();

      return () => {
        shimmerAnimation.stop();
        arrowAnimation.stop();
      };
    }, []);

    // Continuous high-tech dispatch pipeline animations while button is loading/processing
    useEffect(() => {
      if (!isButtonLoading) {
        truckProgress.setValue(0);
        truckBob.setValue(0);
        radarPulse.setValue(0);
        beaconPulse.setValue(0.4);
        return;
      }

      const driveAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(truckProgress, {
            toValue: 1,
            duration: 1750,
            easing: Easing.bezier(0.25, 0.1, 0.25, 1),
            useNativeDriver: true,
          }),
          Animated.timing(truckProgress, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ])
      );

      const bobAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(truckBob, {
            toValue: -1.5,
            duration: 130,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
          Animated.timing(truckBob, {
            toValue: 1,
            duration: 130,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
        ])
      );

      const radarAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(radarPulse, {
            toValue: 1,
            duration: 1200,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(radarPulse, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ])
      );

      const beaconAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(beaconPulse, {
            toValue: 1,
            duration: 450,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(beaconPulse, {
            toValue: 0.35,
            duration: 450,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      );

      driveAnimation.start();
      bobAnimation.start();
      radarAnimation.start();
      beaconAnimation.start();

      return () => {
        driveAnimation.stop();
        bobAnimation.stop();
        radarAnimation.stop();
        beaconAnimation.stop();
      };
    }, [isButtonLoading]);

    const isPremium = isCustomerPremium(user);
    const cleanName = cleanCustomerName(user?.full_name);

    // Release any active stock lock when leaving the screen or unmounting
    useEffect(() => {
      return () => {
        if (activeLockIdRef.current) {
          paymentsApi.releaseStockLock(activeLockIdRef.current).catch(() => { });
          activeLockIdRef.current = null;
        }
      };
    }, []);

    // Release lock immediately if user navigates back to cart
    useEffect(() => {
      if (!navigation || typeof navigation.addListener !== 'function') return;
      const unsubscribe = navigation.addListener('beforeRemove', () => {
        if (activeLockIdRef.current) {
          paymentsApi.releaseStockLock(activeLockIdRef.current).catch(() => { });
          activeLockIdRef.current = null;
        }
      });
      return unsubscribe;
    }, [navigation]);

    // 2-Minute Lock countdown timer — immediately releases reserved stock upon expiry
    useEffect(() => {
      if (!activeLockId || !lockExpiresAt) {
        setLockSecondsLeft(0);
        return;
      }

      const interval = setInterval(() => {
        const now = Date.now();
        const remainingSeconds = Math.max(0, Math.ceil((lockExpiresAt - now) / 1000));
        setLockSecondsLeft(remainingSeconds);

        if (remainingSeconds <= 0) {
          clearInterval(interval);
          // Lock has expired: immediately release on backend so other users can buy
          const expiredLockId = activeLockIdRef.current || activeLockId;
          setActiveLockId(null);
          setLockExpiresAt(null);
          setLockSecondsLeft(0);
          setPaymentProcessing(false);
          setSubmitting(false);
          if (expiredLockId) {
            paymentsApi.releaseStockLock(expiredLockId).catch(() => { });
          }
          if (showRazorpayModal) {
            setShowRazorpayModal(false);
            Alert.alert(
              'Stock Reservation Expired ⏱️',
              'Your 2-minute inventory reservation has expired. The locked product quantity has been immediately released and made available to other buyers. Please click "Place Order" again to re-reserve stock and complete your purchase.'
            );
          }
        }
      }, 1000);

      return () => clearInterval(interval);
    }, [activeLockId, lockExpiresAt, showRazorpayModal]);

    // Estimated delivery calculation
    const estimatedDeliveryLabel = useMemo(() => {
      const d = new Date();
      if (shippingMethod === 'express') {
        d.setDate(d.getDate() + 1);
      } else {
        d.setDate(d.getDate() + 4);
      }
      return d.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      });
    }, [shippingMethod]);

    // Fetch initial addresses and wallet
    useEffect(() => {
      if (user?.id) {
        setLoadingAddr(true);
        addressesApi
          .getUserAddresses(user.id)
          .then((addrs) => {
            setSavedAddresses(addrs);
            if (addrs.length > 0) {
              const def = addrs.find((a: any) => a.is_default) || addrs[0];
              setAddressLine(def.address_line);
              setCity(def.city);
              setState(def.state);
              setPincode(def.pincode);
              setDistrict(def.district || '');
            }
          })
          .catch(() => { })
          .finally(() => setLoadingAddr(false));

        const fetchWallet = (walletApi as any).getBalance || (walletApi as any).getWallet;
        if (typeof fetchWallet === 'function') {
          fetchWallet.call(walletApi, user.id)
            .then((w: any) => {
              const bal = Number(w?.balance || 0);
              setWalletBalance(bal);
              if (bal > 0) {
                setUseWallet(true);
                setWalletAmountToUse(bal);
              }
            })
            .catch(() => { });
        }
      } else {
        setLoadingAddr(false);
      }
    }, [user?.id]);

    // Offers fetching
    useEffect(() => {
      offersApi
        .getAll(user?.id)
        .then((data) => {
          if (Array.isArray(data) && data.length > 0) {
            setAdminOffers((prev) => {
              const map = new Map<string, any>();
              if (initialAdminOffer) map.set(initialAdminOffer.id || 'initial', initialAdminOffer);
              for (const off of data) {
                map.set(off.id || String(Math.random()), off);
              }
              return Array.from(map.values());
            });
          }
        })
        .catch((e) => console.warn('Checkout offers fetch error:', e));
    }, [user?.id, initialAdminOffer]);

    // Express Delivery Serviceability Check (API-driven)
    useEffect(() => {
      const pin = String(pincode || '').trim();
      const addrState = String(state || '').trim();
      const addrDistrict = String(district || city || '').trim();

      const isBihar = addrState.toLowerCase() === 'bihar';
      if (!isBihar && addrState.length > 0) {
        setExpressServiceable(false);
        setExpressCheckMessage('Delivery services are currently available only within Bihar.');
        setExpressCheckLoading(false);
        if (shippingMethod) setShippingMethod(null);
        return;
      }

      if (pin.length !== 6) {
        setExpressServiceable(null);
        setExpressCheckMessage('');
        setExpressCheckLoading(false);
        return;
      }

      let cancelled = false;
      setExpressCheckLoading(true);

      expressLocationsApi
        .check({ pincode: pin, state: addrState, district: addrDistrict })
        .then((result) => {
          if (!cancelled) {
            setExpressServiceable(result.eligible);
            setExpressCheckMessage(result.message);
            if (!result.eligible && shippingMethod === 'express') {
              setShippingMethod(null);
            }
          }
        })
        .catch(() => {
          if (!cancelled) {
            setExpressServiceable(false);
            setExpressCheckMessage('Unable to verify Express Delivery availability.');
          }
        })
        .finally(() => {
          if (!cancelled) setExpressCheckLoading(false);
        });

      return () => { cancelled = true; };
    }, [pincode, state, district, city]);

    // Items normalization
    const resolvedItems = useMemo(() => {
      return items.map((item: any) => {
        const qty = Number(item.quantity || item.qty || 1);
        const price = Number(item.price || item.base_price || item.unit_price || 0);
        const mrp = Number(item.mrp || 0);
        const rawTotal = Number(item.rawTotal || (price * qty));
        let slab = item.slab || null;
        let slabDiscount = Number(item.slabDiscount || item.slab_discount || 0);
        if (slab && !isSlabActive(slab)) {
          slab = null;
          slabDiscount = 0;
        }
        const totalAfter = Number(item.totalAfter != null && slabDiscount > 0 ? item.totalAfter : Math.max(0, rawTotal - slabDiscount));
        const hasActiveSlab = Boolean(slabDiscount > 0 && slab && isSlabActive(slab));

        return {
          ...item,
          price,
          mrp,
          qty,
          rawTotal,
          slab,
          slabDiscount,
          totalAfter,
          hasActiveSlab,
        };
      });
    }, [items]);

    const rawSubtotal = useMemo(
      () => resolvedItems.reduce((acc: number, i: any) => acc + i.rawTotal, 0),
      [resolvedItems]
    );

    const totalSlabSavings = useMemo(
      () => resolvedItems.reduce((acc: number, i: any) => acc + i.slabDiscount, 0),
      [resolvedItems]
    );

    const subtotalAfterSlabs = Math.max(0, rawSubtotal - totalSlabSavings);

    const effectiveUser = useMemo(() => (user ? { ...user, is_premium: isPremium } : user), [user, isPremium]);

    const eligibleAdminOffers = useMemo(() => {
      return adminOffers.filter((off) => isOfferEligibleForUser(off, effectiveUser));
    }, [adminOffers, effectiveUser]);

    const activeAdminOffer = useMemo(() => {
      if (!eligibleAdminOffers.length) return null;
      let best: { offer: any; savings: number; eligibleCount: number } | null = null;
      let maxSavings = 0;
      for (const off of eligibleAdminOffers) {
        const { savings, eligibleCount } = calculateAdminOfferSavings(
          off,
          resolvedItems,
          subtotalAfterSlabs,
          isPremium
        );
        if (savings > maxSavings) {
          maxSavings = savings;
          best = { offer: off, savings, eligibleCount };
        }
      }
      if (!best && eligibleAdminOffers.length > 0) {
        const first = eligibleAdminOffers[0];
        const minAmount = Number(first.minimum_amount ?? first.minimumAmount ?? 0);
        const { eligibleCount } = calculateAdminOfferSavings(first, resolvedItems, subtotalAfterSlabs, isPremium);
        if (subtotalAfterSlabs >= minAmount && (!isOfferPremiumOnly(first) || isPremium)) {
          best = { offer: first, savings: 0, eligibleCount };
        }
      }
      return best;
    }, [eligibleAdminOffers, resolvedItems, subtotalAfterSlabs, isPremium]);

    const safeInitialOffer = (initialAdminOffer && isOfferEligibleForUser(initialAdminOffer, effectiveUser)) ? initialAdminOffer : null;
    const safeInitialSavings = safeInitialOffer ? Number(initialAdminOfferSavings || (summary as any).adminOfferSavings || 0) : 0;

    const effectiveAdminOffer = activeAdminOffer?.offer || safeInitialOffer || (eligibleAdminOffers.length > 0 ? eligibleAdminOffers[0] : null);
    const adminOfferSavings = (activeAdminOffer && activeAdminOffer.savings > 0)
      ? activeAdminOffer.savings
      : safeInitialSavings;
    const eligibleItemsCount = activeAdminOffer?.eligibleCount ?? resolvedItems.filter((i: any) => !i.hasActiveSlab).length;
    const subtotalAfterDiscount = Math.max(0, subtotalAfterSlabs - adminOfferSavings - couponDiscount);

    const shippingFee =
      shippingMethod === 'express'
        ? isPremium
          ? 0
          : 500
        : 0;

    const gstAmount = Math.round(subtotalAfterDiscount * 0.05 * 100) / 100;
    const grandTotal = subtotalAfterDiscount + shippingFee + gstAmount;
    const orderTotal = grandTotal;

    // Wallet deduction calculation
    const effectiveWalletCap = walletAmountToUse > 0 ? walletAmountToUse : walletBalance;
    const walletDeduction = useWallet ? Math.min(walletBalance, orderTotal, effectiveWalletCap) : 0;
    const remainingPayable = Math.max(0, Math.round((orderTotal - walletDeduction) * 100) / 100);

    const isFullyPaidByWallet = Boolean(useWallet && walletDeduction > 0 && remainingPayable <= 0);
    const isPartiallyPaidByWallet = Boolean(useWallet && walletDeduction > 0 && remainingPayable > 0);

    const applyCouponCode = async () => {
      const normalizedCode = coupon.trim().toUpperCase();
      if (!normalizedCode) {
        setCouponFeedback({ type: 'error', message: 'Enter a coupon code first.' });
        return;
      }
      setCoupon(normalizedCode);
      setApplyingCoupon(true);
      setCouponFeedback(null);
      try {
        const res: any = await couponsApi.validateCoupon(normalizedCode, subtotalAfterSlabs, user?.id);
        if (res.valid) {
          const discountVal = Number(res.discount || 0);
          setCouponDiscount(discountVal);
          setCouponDetails(res.coupon || { code: normalizedCode });
          setCouponFeedback({
            type: 'success',
            message: res.message || `Coupon ${normalizedCode} applied! Saved ₹${discountVal}`,
          });
        } else {
          setCouponDiscount(0);
          setCouponDetails(null);
          let message = res.message || 'Coupon not applicable to this order.';
          if (res.reason === 'MIN_AMOUNT_NOT_MET') {
            message = `This coupon requires a minimum order of ₹${Number(res.minimumAmount || 0).toFixed(2)}.`;
          } else if (res.reason === 'NOT_FOUND') {
            message = 'Coupon not recognized. Please check the code.';
          } else if (res.reason === 'COUPON_ALREADY_USED') {
            message = 'You have already used this coupon. Each coupon can only be used once per user.';
          } else if (res.reason === 'EXPIRED') {
            message = 'This coupon has expired.';
          }
          setCouponFeedback({ type: 'error', message });
        }
      } catch (err: any) {
        setCouponDiscount(0);
        setCouponDetails(null);
        setCouponFeedback({ type: 'error', message: err?.message || 'Failed to validate coupon.' });
      } finally {
        setApplyingCoupon(false);
      }
    };

    const removeCoupon = () => {
      setCoupon('');
      setCouponDiscount(0);
      setCouponDetails(null);
      setCouponFeedback(null);
    };

    // Helper to format remaining lock time (e.g. 01:52)
    const formattedLockTime = useMemo(() => {
      const mins = Math.floor(lockSecondsLeft / 60);
      const secs = lockSecondsLeft % 60;
      return `0${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }, [lockSecondsLeft]);

    // Main Initiate Order Function with Fresh Stock Validation & Animated Delivery Vehicle
    const handleInitiateOrder = async () => {
      if (user?.is_verified === false) {
        Alert.alert(
          'Account Verification Pending',
          'Your wholesale account is awaiting verification by Ashirwad Enterprises. Order placement will be unlocked once your account has been verified by the distributor.'
        );
        return;
      }

      if (!shippingMethod) {
        Alert.alert('Delivery Method Required', 'Please select a delivery method to proceed.');
        return;
      }

      if (!addressLine && shippingMethod !== 'pickup_drive') {
        Alert.alert('Delivery Address Required', 'Please provide your store delivery address.');
        return;
      }

      // If remaining payable > 0, payment method is strictly required
      if (!isFullyPaidByWallet && !paymentMethod) {
        Alert.alert(
          'Payment Method Required',
          isPartiallyPaidByWallet
            ? `Please select a payment method to pay the remaining ${formatCurrency(remainingPayable)}.`
            : 'Please select a payment method to proceed.'
        );
        return;
      }

      if (paymentMethod === 'cod' && !codAcknowledged) {
        Alert.alert(
          'COD Policy Agreement Required',
          'Please review and check the agreement to the Cash on Delivery terms before placing the order.'
        );
        return;
      }

      // 🚚 Step 1: START ANIMATED DELIVERY VEHICLE VALIDATION FLOW
      setShowVehicleLoader(true);
      setValidationStage(1);
      setValidationStatusText('Checking order details & delivery eligibility...');

      // Smooth visual delay for stage 1
      await new Promise((resolve) => setTimeout(resolve, 550));

      // 🚚 Step 2: FRESH REAL-TIME STOCK VALIDATION
      setValidationStage(2);
      setValidationStatusText('Verifying real-time warehouse inventory...');
      setCheckingStock(true);
      try {
        const stockCheckItems = resolvedItems.map((i: any) => ({
          product_id: i.product_id,
          quantity: i.qty,
        }));

        const stockResult = await paymentsApi.checkStock(stockCheckItems, activeLockId || undefined);

        if (!stockResult.ok && stockResult.issues && stockResult.issues.length > 0) {
          setShowVehicleLoader(false);
          setStockIssues(stockResult.issues);
          setShowStockModal(true);
          setCheckingStock(false);
          return;
        }
      } catch (err: any) {
        console.warn('Live stock check warning:', err);
      } finally {
        setCheckingStock(false);
      }

      // 🚚 Step 3: ROUTING ACCORDING TO SELECTED PAYMENT METHOD
      setValidationStage(3);

      // If fully covered by wallet: execute immediately
      if (isFullyPaidByWallet) {
        setValidationStatusText('Authorizing wallet settlement & placing order...');
        await new Promise((resolve) => setTimeout(resolve, 450));
        setShowVehicleLoader(false);
        await executeOrderPlacement({ provider: 'wallet', payment_status: 'paid' });
        return;
      }

      // If COD: execute immediately with cash pending
      if (paymentMethod === 'cod') {
        setValidationStatusText('Confirming Cash on Delivery wholesale consignment...');
        await new Promise((resolve) => setTimeout(resolve, 500));
        setShowVehicleLoader(false);
        await executeOrderPlacement(null);
        return;
      }

      // If Prepaid Online: acquire 2-minute temporary lock and open Razorpay
      setValidationStatusText('Securing 2-minute exclusive inventory hold...');
      await handleStartPrepaidWithLock();
    };

    // 4 & 5: Prepaid Order Temporary 2-Minute Stock Lock
    const handleStartPrepaidWithLock = async () => {
      const amountToChargeOnline = remainingPayable;
      if (amountToChargeOnline <= 0) {
        setShowVehicleLoader(false);
        await executeOrderPlacement({ provider: 'wallet', payment_status: 'paid' });
        return;
      }

      setPaymentProcessing(true);

      try {
        const stockCheckItems = resolvedItems.map((i: any) => ({
          product_id: i.product_id,
          quantity: i.qty,
        }));

        // Acquire atomic 2-minute lock on backend
        let lockId: string | null = null;
        try {
          const lockRes = await paymentsApi.lockStock(user?.id || 'guest', stockCheckItems, 120);

          if (!lockRes.ok) {
            if (lockRes.issues && lockRes.issues.length > 0) {
              setShowVehicleLoader(false);
              setStockIssues(lockRes.issues);
              setShowStockModal(true);
              setPaymentProcessing(false);
              return;
            }
            // Non-issue response (e.g. server restart): run fallback live stock check
            console.warn('[STOCK LOCK] Lock request non-ok, running fallback checkStock:', lockRes.error);
            const fallbackCheck = await paymentsApi.checkStock(stockCheckItems);
            if (fallbackCheck && !fallbackCheck.ok && fallbackCheck.issues?.length > 0) {
              setShowVehicleLoader(false);
              setStockIssues(fallbackCheck.issues);
              setShowStockModal(true);
              setPaymentProcessing(false);
              return;
            }
          } else {
            lockId = lockRes.lockId || null;
            if (lockId) {
              setActiveLockId(lockId);
              setLockExpiresAt(lockRes.expiresAt || (Date.now() + 120000));
              setLockSecondsLeft(120);
            }
          }
        } catch (lockErr: any) {
          console.warn('[STOCK LOCK] Exception during lock, falling back to checkStock:', lockErr);
          const fallbackCheck = await paymentsApi.checkStock(stockCheckItems);
          if (fallbackCheck && !fallbackCheck.ok && fallbackCheck.issues?.length > 0) {
            setShowVehicleLoader(false);
            setStockIssues(fallbackCheck.issues);
            setShowStockModal(true);
            setPaymentProcessing(false);
            return;
          }
        }

        // Create Razorpay order on backend in parallel with config
        setValidationStatusText('Connecting to secured Razorpay gateway...');
        const [config, order] = await Promise.all([
          paymentsApi.getPaymentConfig(),
          paymentsApi.createRazorpayOrder(amountToChargeOnline),
        ]);

        if (!order?.id) {
          // Release lock if order creation failed
          if (lockId) {
            await paymentsApi.releaseStockLock(lockId);
            setActiveLockId(null);
          }
          throw new Error('Could not create Razorpay order on server.');
        }

        setRazorpayOptions({
          key: config.key_id,
          amount: order.amount,
          currency: order.currency || 'INR',
          name: 'Ashirwad Enterprises',
          description: isPartiallyPaidByWallet
            ? `Balance Payment: ₹${amountToChargeOnline.toFixed(2)} (₹${walletDeduction.toFixed(2)} via Wallet)`
            : 'Official Commercial Wholesale Order Payment',
          image: 'https://pepsico-frontend.vercel.app/ashirwad_logo_icon.png',
          order_id: order.id,
          prefill: {
            name: cleanName || user?.full_name || 'Retail Partner',
            email: user?.email || '',
            contact: user?.phone || '',
          },
          notes: {
            distributor: 'Ashirwad Enterprises',
            user_id: user?.id || '',
            lock_id: lockId || '',
            gross_order_total: orderTotal.toString(),
            wallet_deduction: walletDeduction.toString(),
            online_paid_amount: amountToChargeOnline.toString(),
          },
          method: {
            upi: true,
            card: true,
            netbanking: true,
            wallet: false,
            paylater: false,
            emi: false,
          },
          theme: {
            color: '#ff671f',
            backdrop_color: 'rgba(0,0,0,0.6)',
          },
        });

        setShowVehicleLoader(false);
        setShowRazorpayModal(true);
      } catch (err: any) {
        setShowVehicleLoader(false);
        if (activeLockId) {
          await paymentsApi.releaseStockLock(activeLockId);
          setActiveLockId(null);
        }
        Alert.alert(
          'Payment Initiation Failed',
          err?.message || 'Could not initiate Razorpay payment. Please check your internet connection and try again.'
        );
      } finally {
        setShowVehicleLoader(false);
        setPaymentProcessing(false);
      }
    };

    // Generate & Print / Share B2B Payment Receipt PDF (A4 format matching website standard)
    const handlePrintReceipt = async (data: OrderSuccessData) => {
      if (isGeneratingReceipt) return;
      setIsGeneratingReceipt(true);
      try {
        const doc = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a4',
        });

        const distTitle = 'ASHIRWAD ENTERPRISES';
        const orderNum = data.orderNumber || (data.orderId || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase();

        // 1. Executive Top Header Banner (Deep Navy)
        doc.setFillColor(0, 45, 98);
        doc.rect(0, 0, 210, 36, 'F');

        doc.setTextColor(255, 255, 255);
        doc.setFontSize(16);
        doc.setFont('helvetica', 'bold');
        doc.text(distTitle, 14, 14);

        doc.setFontSize(8.5);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(147, 197, 253);
        doc.text('Authorized PepsiCo Distributor • Central Wholesale Depot', 14, 19.5);

        doc.setFontSize(7);
        doc.setTextColor(203, 213, 225);
        doc.text('GSTIN: 10AABCA1234F1Z9  |  CIN: U51909BR2020PTC048123', 14, 25);

        // Top Right Header
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(251, 191, 36);
        doc.text('OFFICIAL PAYMENT RECEIPT', 196, 13, { align: 'right' });

        doc.setFontSize(12);
        doc.setTextColor(255, 255, 255);
        doc.text(`#${orderNum}`, 196, 19, { align: 'right' });

        doc.setFontSize(7.5);
        doc.setTextColor(147, 197, 253);
        doc.text(
          data.payment.isOnline
            ? 'ONLINE PAYMENT CONFIRMED'
            : data.payment.isWalletOnly
              ? 'WALLET PAID'
              : 'CASH ON DELIVERY',
          196,
          25,
          { align: 'right' }
        );

        // Gold Accent Divider Line
        doc.setFillColor(240, 138, 37);
        doc.rect(0, 36, 210, 2.5, 'F');

        // 2. Receipt & Customer Metadata
        doc.setTextColor(100, 116, 139);
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.text('BILLED & DELIVERED TO', 14, 46);
        doc.text('PAYMENT & ORDER METADATA', 110, 46);

        doc.setDrawColor(226, 232, 240);
        doc.line(14, 48, 100, 48);
        doc.line(110, 48, 196, 48);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(30, 41, 59);

        doc.text(`Customer:       ${(data.shippingAddress.fullName || 'Authorized Merchant').slice(0, 30)}`, 14, 54);
        doc.text(`Phone:             ${data.shippingAddress.phone || 'N/A'}`, 14, 60);
        doc.text(`Address:         ${(data.shippingAddress.addressLine || '').slice(0, 35)}`, 14, 66);
        doc.text(`Location:        ${data.shippingAddress.city || 'Patna'}, ${data.shippingAddress.state || 'Bihar'} - ${data.shippingAddress.pincode || '800008'}`, 14, 72);

        doc.text(`Date & Time:   ${data.placedAt}`, 110, 54);
        doc.text(
          `Method:           ${data.payment.isOnline ? 'Online (Razorpay Gateway)' : data.payment.isWalletOnly ? 'Ashirwad Wallet' : 'Cash on Delivery'}`,
          110,
          60
        );
        doc.text(`Status:             ${data.payment.status === 'paid' ? 'PAID & SETTLED' : 'PENDING ON DELIVERY'}`, 110, 66);
        if (data.payment.razorpayPaymentId) {
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(0, 75, 147);
          doc.text(`Razorpay ID:   ${data.payment.razorpayPaymentId}`, 110, 72);
        } else {
          doc.text(`Shipping:        ${data.pricing.shippingMethod === 'express' ? 'Express Dispatch' : 'Standard Delivery'}`, 110, 72);
        }

        // 3. Products Table
        let tableY = 80;
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(15, 23, 42);
        doc.text(`ORDERED PRODUCTS (${data.items.length} Items)`, 14, tableY);

        tableY += 4;
        doc.setFillColor(241, 245, 249);
        doc.rect(14, tableY, 182, 7.5, 'F');

        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(71, 85, 105);
        doc.text('PRODUCT / DESCRIPTION', 18, tableY + 5);
        doc.text('QTY', 110, tableY + 5);
        doc.text('UNIT RATE', 130, tableY + 5);
        doc.text('SAVINGS', 156, tableY + 5);
        doc.text('TOTAL (INR)', 191, tableY + 5, { align: 'right' });

        tableY += 7.5;

        data.items.forEach((item, i) => {
          if (tableY > 250) {
            doc.addPage();
            tableY = 20;
            doc.setFillColor(241, 245, 249);
            doc.rect(14, tableY, 182, 7.5, 'F');
            doc.setFontSize(7.5);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(71, 85, 105);
            doc.text('PRODUCT / DESCRIPTION', 18, tableY + 5);
            doc.text('QTY', 110, tableY + 5);
            doc.text('UNIT RATE', 130, tableY + 5);
            doc.text('SAVINGS', 156, tableY + 5);
            doc.text('TOTAL (INR)', 191, tableY + 5, { align: 'right' });
            tableY += 7.5;
          }

          if (i % 2 === 1) {
            doc.setFillColor(248, 250, 252);
            doc.rect(14, tableY, 182, 7, 'F');
          }
          doc.setDrawColor(241, 245, 249);
          doc.line(14, tableY + 7, 196, tableY + 7);

          const savings = Math.max(0, Number(item.rawTotal || 0) - Number(item.totalAfter || 0));

          doc.setFontSize(7.5);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(15, 23, 42);
          doc.text((item.product_name || 'PepsiCo Product').slice(0, 48), 18, tableY + 4.8);

          doc.setFont('helvetica', 'normal');
          doc.setTextColor(71, 85, 105);
          doc.text(`${item.qty}`, 110, tableY + 4.8);
          doc.text(`INR ${Number(item.price || 0).toFixed(2)}`, 130, tableY + 4.8);

          if (savings > 0) {
            doc.setTextColor(22, 163, 74);
            doc.text(`-INR ${savings.toFixed(2)}`, 156, tableY + 4.8);
          } else {
            doc.setTextColor(148, 163, 184);
            doc.text('—', 156, tableY + 4.8);
          }

          doc.setFont('helvetica', 'bold');
          doc.setTextColor(15, 23, 42);
          doc.text(`INR ${Number(item.totalAfter || item.rawTotal || 0).toFixed(2)}`, 191, tableY + 4.8, { align: 'right' });

          tableY += 7;
        });

        // 4. Financial Summary Grid
        tableY += 4;
        if (tableY > 230) {
          doc.addPage();
          tableY = 20;
        }

        doc.setDrawColor(203, 213, 225);
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(110, tableY, 86, 46, 2, 2, 'FD');

        let summaryY = tableY + 5;
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(71, 85, 105);

        doc.text('Subtotal:', 114, summaryY);
        doc.text(`INR ${Number(data.pricing.subtotal || 0).toFixed(2)}`, 192, summaryY, { align: 'right' });
        summaryY += 5;

        if (data.pricing.totalSlabSavings > 0) {
          doc.setTextColor(22, 163, 74);
          doc.text('Volume Slab Savings:', 114, summaryY);
          doc.text(`-INR ${Number(data.pricing.totalSlabSavings || 0).toFixed(2)}`, 192, summaryY, { align: 'right' });
          summaryY += 5;
        }

        if (data.pricing.couponDiscount > 0) {
          doc.setTextColor(124, 58, 237);
          doc.text(`Coupon (${data.pricing.couponCode || 'PROMO'}):`, 114, summaryY);
          doc.text(`-INR ${Number(data.pricing.couponDiscount || 0).toFixed(2)}`, 192, summaryY, { align: 'right' });
          summaryY += 5;
        }

        doc.setTextColor(71, 85, 105);
        doc.text('GST / Tax (5% Included):', 114, summaryY);
        doc.text(`INR ${Number(data.pricing.gstAmount || 0).toFixed(2)}`, 192, summaryY, { align: 'right' });
        summaryY += 5;

        doc.text('Shipping & Logistics:', 114, summaryY);
        doc.text(data.pricing.shippingFee === 0 ? 'FREE' : `INR ${Number(data.pricing.shippingFee || 0).toFixed(2)}`, 192, summaryY, { align: 'right' });
        summaryY += 6;

        doc.setDrawColor(0, 75, 147);
        doc.line(114, summaryY - 2, 192, summaryY - 2);

        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0, 75, 147);
        doc.text('TOTAL PAID:', 114, summaryY + 2);
        doc.text(
          `INR ${Number(data.pricing.orderTotal || 0).toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`,
          192,
          summaryY + 2,
          { align: 'right' }
        );

        // 5. Digital Verification Seal Box
        tableY = Math.max(tableY + 52, summaryY + 14);
        if (tableY > 255) {
          doc.addPage();
          tableY = 20;
        }

        doc.setDrawColor(203, 213, 225);
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(14, tableY, 182, 22, 2, 2, 'FD');

        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0, 75, 147);
        doc.text('OFFICIAL ELECTRONIC PAYMENT RECEIPT & TAX INVOICE', 19, tableY + 5.5);

        doc.setFontSize(6.5);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 116, 139);
        doc.text(
          'Generated electronically pursuant to Information Technology Act 2000. Verified by Ashirwad Enterprises Central Billing Depo.',
          19,
          tableY + 10.5
        );
        doc.text(
          `Order Ref: #${orderNum}  |  Payment Ref: ${data.payment.razorpayPaymentId || 'N/A'}  |  Support: +91 6204938006  |  depo@ashirwadenterprises.com`,
          19,
          tableY + 15.5
        );

        // Base64 extraction
        let base64Data: string;
        try {
          const uri = doc.output('datauristring');
          base64Data = uri.includes(',') ? uri.split(',')[1] : uri;
        } catch {
          const arrayBuffer = doc.output('arraybuffer');
          const bytes = new Uint8Array(arrayBuffer);
          let binary = '';
          for (let i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          base64Data = (global as any).btoa ? (global as any).btoa(binary) : '';
        }

        const filename = `Ashirwad_Payment_Receipt_${orderNum}.pdf`;
        const fileUri = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}${filename}`;

        await FileSystem.writeAsStringAsync(fileUri, base64Data, {
          encoding: FileSystem.EncodingType.Base64,
        });

        // Share / Print sheet
        await Share.share(
          Platform.OS === 'ios'
            ? {
              url: fileUri,
              title: `Ashirwad Enterprises Payment Receipt #${orderNum}`,
            }
            : {
              title: `Ashirwad Enterprises Payment Receipt #${orderNum}`,
              message: `Official Payment Receipt for Wholesale Order #${orderNum} (${formatCurrency(data.pricing.orderTotal)}). Download PDF: ${fileUri}`,
            }
        );
      } catch (err: any) {
        console.warn('PDF receipt export error:', err);
        Alert.alert(
          'Receipt Generation',
          'Could not generate PDF receipt directly on this device. Your order has been placed and verified successfully.'
        );
      } finally {
        setIsGeneratingReceipt(false);
      }
    };

    // Payment Successful: Backend verifies & commits order, releases lock
    const handleRazorpaySuccess = async (response: RazorpayPaymentSuccessData) => {
      setShowRazorpayModal(false);
      setSubmitting(true);

      try {
        const serverPayload = {
          user_id: user?.id,
          lock_id: activeLockId || undefined,
          items: resolvedItems.map((i: any) => ({
            product_id: i.product_id,
            product_name: i.product_name,
            quantity: i.qty,
            unit_price: i.price,
            line_total: i.totalAfter,
            slab: i.slab,
          })),
          total_amount: orderTotal,
          subtotal: rawSubtotal,
          discount_amount: totalSlabSavings + adminOfferSavings + couponDiscount,
          discount_total: totalSlabSavings + adminOfferSavings + couponDiscount,
          slab_discount: totalSlabSavings,
          offer_discount: adminOfferSavings,
          coupon_discount: couponDiscount,
          gst_amount: gstAmount,
          shipping_fee: shippingFee,
          shipping_method: shippingMethod,
          payment_method: 'prepaid',
          payment_status: 'paid',
          coupon_code: couponDiscount > 0 ? coupon : undefined,
          offer_id: adminOfferSavings > 0 ? (effectiveAdminOffer?.id || null) : null,
          ...(walletDeduction > 0 && {
            wallet_amount_used: walletDeduction,
            remaining_payable_amount: 0,
          }),
          shipping_address: {
            full_name: cleanName,
            phone: user?.phone || '',
            address_line: addressLine,
            city,
            state,
            pincode,
          },
        };

        const verifyRes = await paymentsApi.verifyAndCreateOrder(response, serverPayload, 'razorpay');
        setActiveLockId(null);
        setLockExpiresAt(null);

        // Auto-refund handling
        if (verifyRes?.refunded) {
          const refundAmt = Number(verifyRes.amount || remainingPayable);
          const refundId = verifyRes.razorpay_refund_id || 'Pending Processing';
          const payId = verifyRes.razorpay_payment_id || response.razorpay_payment_id;
          const refundStatus = (verifyRes.refund_status || 'Initiated').toUpperCase();
          const reason = verifyRes.reason || 'Requested stock or validation unavailable';
          const timeline = verifyRes.refund_timeline || '3–5 working days';

          Alert.alert(
            'Payment Received — Auto-Refund Initiated ⚠️',
            `Your payment was received, but the order could not be confirmed (${reason}).\n\n` +
            `• Refund Amount: ₹${refundAmt.toFixed(2)}\n` +
            `• Razorpay Payment ID: ${payId}\n` +
            `• Refund ID: ${refundId}\n` +
            `• Refund Status: ${refundStatus}\n` +
            `• Processing Timeline: Typically ${timeline} for your bank to credit funds back to your source account.\n\n` +
            `No stock was deducted and your funds are protected. A payment & refund confirmation has been logged.`,
            [
              { text: 'Dismiss', style: 'cancel', onPress: () => setSubmitting(false) },
              {
                text: 'View Refund Status',
                onPress: () => {
                  setSubmitting(false);
                  navigation?.navigate?.('Refunds');
                },
              },
            ]
          );
          return;
        }

        const createdOrder = Array.isArray(verifyRes) ? verifyRes[0] : (verifyRes?.order || verifyRes);
        const createdOrderId = createdOrder?.id || response.razorpay_order_id || `ORD-${Date.now()}`;
        const formattedOrderId = (createdOrderId || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase();

        if (typeof (route?.params as any)?.onClearCart === 'function') {
          (route?.params as any).onClearCart();
        }

        const successObj: OrderSuccessData = {
          orderId: createdOrderId,
          formattedOrderId: `#${formattedOrderId}`,
          orderNumber: formattedOrderId,
          placedAt: new Date().toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          }),
          items: resolvedItems.map((item: any) => ({
            product_id: item.product_id,
            product_name: item.product_name,
            qty: item.qty,
            price: item.price,
            rawTotal: item.rawTotal,
            totalAfter: item.totalAfter,
            slab: item.slab,
            image_url: item.image_url || item.image || item.product?.image_url,
            category: item.category,
            mrp: item.mrp,
          })),
          pricing: {
            subtotal: rawSubtotal,
            totalSlabSavings,
            adminOfferSavings,
            couponDiscount,
            couponCode: couponDiscount > 0 ? (couponDetails?.code || coupon) : undefined,
            gstAmount,
            shippingFee,
            shippingMethod: shippingMethod || 'standard',
            orderTotal,
            walletDeduction,
            remainingPayable,
          },
          payment: {
            method: 'online',
            isOnline: true,
            isWalletOnly: false,
            isCod: false,
            status: 'paid',
            razorpayPaymentId: response.razorpay_payment_id,
            razorpayOrderId: response.razorpay_order_id,
            amountPaidOnline: remainingPayable,
            walletAmountUsed: walletDeduction,
          },
          shippingAddress: {
            fullName: cleanName,
            phone: user?.phone || '',
            addressLine,
            city,
            state,
            pincode,
          },
        };

        setOrderSuccessData(successObj);
        setShowOrderSuccessModal(true);
      } catch (err: any) {
        if (activeLockId) {
          await paymentsApi.releaseStockLock(activeLockId);
          setActiveLockId(null);
        }
        const errData = err?.response?.data || {};
        if (errData?.refunded) {
          const refundAmt = Number(errData.amount || remainingPayable);
          Alert.alert(
            'Payment Received — Auto-Refund Initiated ⚠️',
            `Payment of ₹${refundAmt.toFixed(2)} received but order could not be committed. Auto-refund initiated to your account within 3–5 working days.`,
            [
              { text: 'Dismiss', style: 'cancel' },
              {
                text: 'View Refund Status',
                onPress: () => {
                  navigation?.navigate?.('Refunds');
                },
              },
            ]
          );
          return;
        }
        Alert.alert(
          'Payment Verification Failed ⛔',
          `Your payment was captured by Razorpay (${response.razorpay_payment_id}), but order confirmation could not be verified: ${errData.error || err?.message || 'Verification rejected'}.\n\nPlease contact distributor support with Payment ID: ${response.razorpay_payment_id}.`,
          [
            { text: 'Call Support', onPress: () => Linking.openURL('tel:+917004309630') },
            { text: 'OK' }
          ]
        );
      } finally {
        setSubmitting(false);
      }
    };

    // Payment Failed or Dismissed: Immediately release temporary lock
    const handleRazorpayError = async (error: any) => {
      setShowRazorpayModal(false);
      setPaymentProcessing(false);
      setSubmitting(false);
      const lockToRelease = activeLockIdRef.current || activeLockId;
      if (lockToRelease) {
        await paymentsApi.releaseStockLock(lockToRelease).catch(() => { });
        setActiveLockId(null);
        setLockExpiresAt(null);
        setLockSecondsLeft(0);
      }
      Alert.alert(
        'Payment Failed',
        error?.description || 'The payment could not be processed. Your temporarily reserved stock has been immediately released and returned to the warehouse pool. Click "Place Order" to start a new payment attempt.'
      );
    };

    const handleRazorpayDismiss = async () => {
      setShowRazorpayModal(false);
      setPaymentProcessing(false);
      setSubmitting(false);
      const lockToRelease = activeLockIdRef.current || activeLockId;
      if (lockToRelease) {
        await paymentsApi.releaseStockLock(lockToRelease).catch(() => { });
        setActiveLockId(null);
        setLockExpiresAt(null);
        setLockSecondsLeft(0);
      }
      Alert.alert(
        'Payment Cancelled',
        'The payment session was cancelled. Your temporary stock reservation has been immediately released and made available to other buyers. Click "Place Order" when you are ready to try again.'
      );
    };

    const executeOrderPlacement = async (paymentInfo: any | null) => {
      setSubmitting(true);
      try {
        const isOnline = paymentMethod === 'online';
        const isWalletOnly = isFullyPaidByWallet || paymentInfo?.provider === 'wallet';

        const orderPayload: any = {
          user_id: user?.id,
          items: resolvedItems.map((i: any) => ({
            product_id: i.product_id,
            product_name: i.product_name,
            quantity: i.qty,
            unit_price: i.price,
            line_total: i.totalAfter,
            slab: i.slab,
          })),
          total_amount: orderTotal,
          subtotal: rawSubtotal,
          discount_amount: totalSlabSavings + adminOfferSavings + couponDiscount,
          discount_total: totalSlabSavings + adminOfferSavings + couponDiscount,
          slab_discount: totalSlabSavings,
          offer_discount: adminOfferSavings,
          coupon_discount: couponDiscount,
          gst_amount: gstAmount,
          shipping_fee: shippingFee,
          shipping_method: shippingMethod,
          payment_method: (isOnline || isWalletOnly) ? 'prepaid' : 'COD',
          payment_status: (isWalletOnly || (isOnline && paymentInfo)) ? 'paid' : 'pending',
          payment_info: paymentInfo || (isWalletOnly ? { provider: 'wallet', method: 'wallet', status: 'paid' } : undefined),
          coupon_code: couponDiscount > 0 ? coupon : undefined,
          offer_id: adminOfferSavings > 0 ? (effectiveAdminOffer?.id || null) : null,
          ...(walletDeduction > 0 && {
            wallet_amount_used: walletDeduction,
            remaining_payable_amount: isWalletOnly ? 0 : remainingPayable,
          }),
          shipping_address: {
            full_name: cleanName,
            phone: user?.phone || '',
            address_line: addressLine,
            city,
            state,
            pincode,
          },
        };

        const result = await ordersApi.createOrder(orderPayload);
        const createdOrder = Array.isArray(result) ? result[0] : (result?.order || result);
        const createdOrderId = createdOrder?.id || result?.id || `ORD-${Date.now()}`;
        const formattedOrderId = (createdOrderId || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase();

        if (!result || (!result.id && !result.order?.id && !createdOrder?.id)) {
          throw new Error('Order creation could not be verified by backend. Please check network and try again.');
        }

        if (typeof (route?.params as any)?.onClearCart === 'function') {
          (route?.params as any).onClearCart();
        }

        const successObj: OrderSuccessData = {
          orderId: createdOrderId,
          formattedOrderId: `#${formattedOrderId}`,
          orderNumber: formattedOrderId,
          placedAt: new Date().toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          }),
          items: resolvedItems.map((item: any) => ({
            product_id: item.product_id,
            product_name: item.product_name,
            qty: item.qty,
            price: item.price,
            rawTotal: item.rawTotal,
            totalAfter: item.totalAfter,
            slab: item.slab,
            image_url: item.image_url || item.image || item.product?.image_url,
            category: item.category,
            mrp: item.mrp,
          })),
          pricing: {
            subtotal: rawSubtotal,
            totalSlabSavings,
            adminOfferSavings,
            couponDiscount,
            couponCode: couponDiscount > 0 ? (couponDetails?.code || coupon) : undefined,
            gstAmount,
            shippingFee,
            shippingMethod: shippingMethod || 'standard',
            orderTotal,
            walletDeduction,
            remainingPayable,
          },
          payment: {
            method: isWalletOnly ? 'wallet' : 'cod',
            isOnline: false,
            isWalletOnly,
            isCod: !isWalletOnly && paymentMethod === 'cod',
            status: isWalletOnly ? 'paid' : 'pending',
            amountPaidOnline: 0,
            walletAmountUsed: walletDeduction,
          },
          shippingAddress: {
            fullName: cleanName,
            phone: user?.phone || '',
            addressLine,
            city,
            state,
            pincode,
          },
        };

        setOrderSuccessData(successObj);
        setShowOrderSuccessModal(true);
      } catch (err: any) {
        const errBody = err?.response?.data || {};
        if (errBody?.error === 'INSUFFICIENT_STOCK') {
          Alert.alert(
            'Insufficient Stock',
            errBody.message || 'One or more items in your cart exceed available stock. Please update quantities.'
          );
        } else {
          Alert.alert('Order Placement Failed', err?.message || 'Failed to place order. Please try again.');
        }
      } finally {
        setSubmitting(false);
      }
    };

    const isBihar = String(state || '').trim().toLowerCase() === 'bihar';
    const isFormComplete = Boolean(
      shippingMethod &&
      (isFullyPaidByWallet || (paymentMethod && (paymentMethod !== 'cod' || codAcknowledged))) &&
      (isBihar || shippingMethod === 'pickup_drive')
    );

    return (
      <View style={[styles.screenWrapper, { backgroundColor: 'transparent' }]}>
        {/* ─── Universal Brand Global Header ─── */}
        <AshirwadGlobalHeader
          onBack={() => navigation.goBack()}
          showBack={true}
          onOpenSidebar={onOpenSidebar || (() => navigation?.openDrawer?.())}
          onOpenNotifications={() => navigation?.navigate?.('Notifications')}
          unreadNotificationsCount={unreadNotificationsCount}
          companyName={companyName || 'ASHIRWAD ENTERPRISES'}
          territory="Checkout"
        />

        <ScrollView
          ref={scrollRef}
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* ─── Active 2-Minute Stock Reservation Banner ─── */}
          {Boolean(activeLockId && lockSecondsLeft > 0) && (
            <View style={styles.stockLockTimerBanner}>
              <View style={styles.stockLockIconBox}>
                <Text style={{ fontSize: 20 }}>⏱️</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.stockLockHeaderRow}>
                  <Text style={styles.stockLockTitle}>Inventory Reserved For You</Text>
                  <View style={styles.stockLockTimerPill}>
                    <Text style={styles.stockLockTimerText}>🔒 {formattedLockTime}</Text>
                  </View>
                </View>
                <Text style={styles.stockLockSub}>
                  Your order items are temporarily locked for 2 minutes to prevent overselling. Please complete payment before the timer expires.
                </Text>
              </View>
            </View>
          )}

          {/* ─── 1. Shipping Address Card ─── */}
          <View style={styles.modernCard}>
            <View style={styles.cardHeader}>
              <View style={styles.cardTitleGroup}>
                <View>
                  <Text style={styles.cardMainHeading}>
                    {shippingMethod === 'pickup_drive' ? 'Pickup Location' : 'Delivery Address'}
                  </Text>
                  <Text style={styles.cardSubHeading}>Commercial destination for dispatch</Text>
                </View>
              </View>
              <View style={styles.verifiedTag}>
                <Text style={styles.verifiedTagText}>AUTO-SYNCED</Text>
              </View>
            </View>

            {shippingMethod === 'pickup_drive' ? (
              <View style={styles.pickupCallout}>
                <Text style={styles.pickupCalloutTitle}>🏬 Self-Pickup from Central Depot</Text>
                <Text style={styles.pickupCalloutText}>
                  No shipping address required. You can pick up this consignment directly from our Patna Wholesale Depot after order processing.
                </Text>
              </View>
            ) : (
              <View style={styles.addressDisplayBox}>
                <View style={styles.addressHeaderRow}>
                  <Text style={styles.recipientName}>{cleanName}</Text>
                  <Text style={styles.recipientPhone}>
                    {user?.phone ? (user.phone.startsWith('+91') ? user.phone : `+91 ${user.phone}`) : 'No phone provided'}
                  </Text>
                </View>
                <Text style={styles.addressLineText}>
                  {addressLine}, {city}, {state} - {pincode}
                </Text>

                {/* Serviceability indicator */}
                <View style={styles.serviceabilityRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.serviceStatusLabel}>State & Express Serviceability</Text>
                    <Text style={styles.serviceStatusDetail}>
                      {expressCheckLoading
                        ? 'Validating pincode with dispatch hub...'
                        : !isBihar
                          ? 'Deliveries are currently limited to Bihar region.'
                          : shippingMethod === 'express'
                            ? expressServiceable
                              ? `Live Dispatch Available in ${district || city}`
                              : expressCheckMessage || 'Express not available at this pincode.'
                            : 'Standard 3-5 day shipping active.'}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.serviceStatusPill,
                      !isBihar
                        ? { backgroundColor: '#fee2e2' }
                        : (shippingMethod === 'express' && expressServiceable)
                          ? { backgroundColor: '#dcfce7' }
                          : { backgroundColor: '#f1f5f9' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.serviceStatusPillText,
                        !isBihar
                          ? { color: '#dc2626' }
                          : (shippingMethod === 'express' && expressServiceable)
                            ? { color: '#166534' }
                            : { color: '#475569' },
                      ]}
                    >
                      {!isBihar ? 'Out of Region' : shippingMethod === 'express' ? (expressServiceable ? 'Express Ready' : 'Standard Only') : 'Serviceable'}
                    </Text>
                  </View>
                </View>
              </View>
            )}
          </View>

          {/* ─── 2. Delivery Method Card ─── */}
          <View style={styles.modernCard}>
            <View style={styles.cardHeader}>
              <View style={styles.cardTitleGroup}>
                <View>
                  <Text style={styles.cardMainHeading}>Delivery Method</Text>
                  <Text style={styles.cardSubHeading}>Choose distribution speed</Text>
                </View>
              </View>
              {shippingMethod && (
                <View style={styles.selectedCheckPill}>
                  <Text style={styles.selectedCheckText}>✓ Selected</Text>
                </View>
              )}
            </View>

            <View style={styles.optionsStack}>
              {/* Standard Delivery */}
              <TouchableOpacity
                onPress={() => isBihar && setShippingMethod('standard')}
                disabled={!isBihar}
                activeOpacity={0.8}
                style={[
                  styles.methodOptionBox,
                  shippingMethod === 'standard' ? styles.methodOptionActive : styles.methodOptionNormal,
                  !isBihar && styles.methodOptionDisabled,
                ]}
              >
                <View style={styles.methodRadioCol}>
                  <View style={[styles.radioCircle, shippingMethod === 'standard' && styles.radioCircleActive]}>
                    {shippingMethod === 'standard' && <View style={styles.radioDot} />}
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.methodTitleRow}>
                    <Text style={styles.methodNameText}>Standard Commercial</Text>
                    <View style={styles.freeBadge}>
                      <Text style={styles.freeBadgeText}>FREE</Text>
                    </View>
                  </View>
                  <Text style={styles.methodDescText}>Consolidated bulk delivery in 3–5 business days</Text>
                </View>
              </TouchableOpacity>

              {/* Express Delivery */}
              <TouchableOpacity
                onPress={() => isBihar && expressServiceable && setShippingMethod('express')}
                disabled={!isBihar || !expressServiceable}
                activeOpacity={0.8}
                style={[
                  styles.methodOptionBox,
                  shippingMethod === 'express' ? styles.methodOptionActive : styles.methodOptionNormal,
                  (!isBihar || !expressServiceable) && styles.methodOptionDisabled,
                ]}
              >
                <View style={styles.methodRadioCol}>
                  <View style={[styles.radioCircle, shippingMethod === 'express' && styles.radioCircleActive]}>
                    {shippingMethod === 'express' && <View style={styles.radioDot} />}
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.methodTitleRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.methodNameText}>Express Priority</Text>
                      <View style={styles.lightningBadge}>
                        <Text style={styles.lightningBadgeText}>⚡ 24H</Text>
                      </View>
                    </View>
                    <Text style={[styles.methodPriceText, isPremium && { color: '#16a34a' }]}>
                      {isPremium ? 'FREE (VIP)' : '₹500.00'}
                    </Text>
                  </View>
                  <Text style={styles.methodDescText}>Same-day or next morning priority truck dispatch</Text>

                  {expressCheckLoading ? (
                    <Text style={styles.expressServiceText}>Checking availability...</Text>
                  ) : expressServiceable ? (
                    <Text style={[styles.expressServiceText, { color: '#16a34a' }]}>
                      ✓ Fast delivery available for {pincode}
                    </Text>
                  ) : (
                    <Text style={[styles.expressServiceText, { color: '#dc2626' }]}>
                      ✕ Not available for this pincode
                    </Text>
                  )}
                </View>
              </TouchableOpacity>

              {/* Pickup & Drive */}
              <TouchableOpacity
                onPress={() => isBihar && setShippingMethod('pickup_drive')}
                disabled={!isBihar}
                activeOpacity={0.8}
                style={[
                  styles.methodOptionBox,
                  shippingMethod === 'pickup_drive' ? styles.methodOptionActive : styles.methodOptionNormal,
                  !isBihar && styles.methodOptionDisabled,
                ]}
              >
                <View style={styles.methodRadioCol}>
                  <View style={[styles.radioCircle, shippingMethod === 'pickup_drive' && styles.radioCircleActive]}>
                    {shippingMethod === 'pickup_drive' && <View style={styles.radioDot} />}
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.methodTitleRow}>
                    <Text style={styles.methodNameText}>Pickup & Drive (Self)</Text>
                    <View style={styles.freeBadge}>
                      <Text style={styles.freeBadgeText}>FREE</Text>
                    </View>
                  </View>
                  <Text style={styles.methodDescText}>Pick up directly from nearest Ashirwad warehouse</Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>

          {/* ─── 3. Payment Method & Wallet Card ─── */}
          <View style={styles.modernCard}>
            <View style={styles.cardHeader}>
              <View style={styles.cardTitleGroup}>
                <View>
                  <Text style={styles.cardMainHeading}>Payment Details</Text>
                  <Text style={styles.cardSubHeading}>Wallet, Online UPI & COD</Text>
                </View>
              </View>
              <View style={styles.secureTrustPill}>
                <Text style={styles.secureTrustText}>🛡️ 100% SECURE</Text>
              </View>
            </View>

            {/* Ashirwad Wallet Balance Integration Box */}
            {walletBalance > 0 && (
              <View style={styles.walletIntegrationCard}>
                <View style={styles.walletHeaderPart}>
                  <View style={styles.walletIconCircle}>
                    <Text style={{ fontSize: 18 }}>💰</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.walletHeading}>Ashirwad Business Wallet</Text>
                    <Text style={styles.walletBalanceSub}>
                      Available Funds: <Text style={styles.walletBalanceBold}>{formatCurrency(walletBalance)}</Text>
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => {
                      const nextUse = !useWallet;
                      setUseWallet(nextUse);
                      if (nextUse) {
                        setWalletAmountToUse(Math.min(walletBalance, orderTotal));
                      }
                    }}
                    activeOpacity={0.8}
                    style={[styles.walletToggleBtn, useWallet && styles.walletToggleBtnActive]}
                  >
                    <Text style={[styles.walletToggleBtnText, useWallet && styles.walletToggleBtnTextActive]}>
                      {useWallet ? '✓ Applied' : '+ Use Balance'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {useWallet && (
                  <View style={styles.walletAppliedAlert}>
                    <Text style={styles.walletAppliedText}>
                      {isFullyPaidByWallet
                        ? `🎉 Your wallet covers the entire order of ${formatCurrency(orderTotal)}! No external payment needed.`
                        : `💰 ${formatCurrency(walletDeduction)} applied from wallet. Please select a payment method below for the remaining ${formatCurrency(remainingPayable)}.`}
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* 100% Paid by Wallet State */}
            {isFullyPaidByWallet ? (
              <View style={styles.walletFullyPaidCard}>
                <Text style={styles.walletFullyPaidTitle}>✓ Ready for Instant Confirmation</Text>
                <Text style={styles.walletFullyPaidSub}>
                  Your order will be instantly debited from your Ashirwad Wallet upon clicking Place Order.
                </Text>
              </View>
            ) : (
              <View style={styles.paymentMethodsStack}>
                {/* Online Payment (Prepaid via Razorpay) */}
                <TouchableOpacity
                  onPress={() => setPaymentMethod('online')}
                  activeOpacity={0.8}
                  style={[
                    styles.paymentOptionBox,
                    paymentMethod === 'online' ? styles.paymentOptionActive : styles.paymentOptionNormal,
                  ]}
                >
                  <View style={styles.methodRadioCol}>
                    <View style={[styles.radioCircle, paymentMethod === 'online' && styles.radioCircleActive]}>
                      {paymentMethod === 'online' && <View style={styles.radioDot} />}
                    </View>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.methodTitleRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, flexWrap: 'wrap' }}>
                        <Text style={styles.methodNameText}>Online Payment (Prepaid)</Text>
                        <View style={styles.onlineBadge}>
                          <Text style={styles.onlineBadgeText}>⚡ FASTEST</Text>
                        </View>
                      </View>
                      {isPartiallyPaidByWallet && (
                        <Text style={styles.paymentDueText}>
                          {formatCurrency(remainingPayable)}
                        </Text>
                      )}
                    </View>
                    <Text style={styles.methodDescText}>Instant UPI, NetBanking, RuPay & Corporate Cards</Text>
                    <View style={styles.paymentTrustRow}>
                      <View style={styles.trustMiniPill}>
                        <Text style={styles.trustMiniPillText}>🔒 2-Min Stock Lock</Text>
                      </View>
                      <View style={styles.trustMiniPill}>
                        <Text style={styles.trustMiniPillText}>⚡ Auto-Verified</Text>
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>

                {/* Cash on Delivery (COD) */}
                <View
                  style={[
                    styles.paymentOptionBox,
                    paymentMethod === 'cod' ? styles.paymentOptionActive : styles.paymentOptionNormal,
                    { flexDirection: 'column', gap: 12 },
                  ]}
                >
                  <TouchableOpacity
                    onPress={() => setPaymentMethod('cod')}
                    activeOpacity={0.8}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
                  >
                    <View style={styles.methodRadioCol}>
                      <View style={[styles.radioCircle, paymentMethod === 'cod' && styles.radioCircleActive]}>
                        {paymentMethod === 'cod' && <View style={styles.radioDot} />}
                      </View>
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.methodTitleRow}>
                        <Text style={styles.methodNameText}>Cash on Delivery (COD)</Text>
                        <View style={styles.codBadge}>
                          <Text style={styles.codBadgeText}>COD</Text>
                        </View>
                      </View>
                      <Text style={styles.methodDescText}>Pay driver upon delivery at your commercial store</Text>
                    </View>
                  </TouchableOpacity>

                  {/* COD Agreement Box */}
                  {paymentMethod === 'cod' && (
                    <View style={styles.codTermsCard}>
                      <Text style={styles.codTermsTitle}>⚠️ Commercial COD Terms</Text>
                      <Text style={styles.codTermsText}>
                        {isPartiallyPaidByWallet
                          ? `₹${walletDeduction.toFixed(2)} will be debited from wallet now. You must pay the remaining ${formatCurrency(remainingPayable)} in cash upon physical delivery. Repeated COD refusal leads to wholesale account deactivation.`
                          : 'Wholesale consignments require guaranteed acceptance. Failure to pay upon physical arrival leads to immediate account deactivation.'}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setCodAcknowledged(!codAcknowledged)}
                        activeOpacity={0.8}
                        style={styles.codCheckboxRow}
                      >
                        <View style={[styles.customCheckbox, codAcknowledged && styles.customCheckboxChecked]}>
                          {codAcknowledged && <Text style={{ color: '#fff', fontSize: 11, fontWeight: '900' }}>✓</Text>}
                        </View>
                        <Text style={styles.codCheckboxLabel}>
                          I agree to pay {formatCurrency(remainingPayable)} in cash upon delivery.
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            )}
          </View>

          {/* ─── 4. Order Items & Bulk Slabs Summary ─── */}
          <View style={styles.modernCard}>
            <View style={styles.orderSummaryHeaderRow}>
              <Text style={[styles.orderSummaryMainTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                Order Summary
              </Text>
              <Text style={[styles.orderSummaryEstDeliveryLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                Est. Delivery:{' '}
                <Text style={[styles.orderSummaryEstDeliveryBold, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  {estimatedDeliveryLabel}
                </Text>
              </Text>
            </View>

            {/* Active Admin Promo Banner - Only displayed when offer is actually applied to the order */}
            {Boolean(effectiveAdminOffer && isOfferEligibleForUser(effectiveAdminOffer, effectiveUser) && adminOfferSavings > 0) && (
              <View style={styles.adminOfferCard}>
                <View style={styles.adminOfferIconCircle}>
                  <Text style={{ fontSize: 18 }}>{isOfferPremiumOnly(effectiveAdminOffer) ? '👑' : '🏷️'}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.adminOfferHeaderRow}>
                    <Text style={styles.adminOfferBadge}>
                      {isOfferPremiumOnly(effectiveAdminOffer) ? 'VIP PROMO APPLIED' : 'SPECIAL PROMO'}
                    </Text>
                    <Text style={styles.adminOfferSavingsText}>
                      Save {formatCurrency(adminOfferSavings)}
                    </Text>
                  </View>
                  <Text style={styles.adminOfferTitleText}>
                    {effectiveAdminOffer?.title || 'Wholesale Promo'} (
                    {effectiveAdminOffer?.discount_type === 'percent'
                      ? `${effectiveAdminOffer?.discount_value}% OFF`
                      : `₹${effectiveAdminOffer?.discount_value} OFF`}
                    )
                  </Text>
                  <Text style={styles.adminOfferDescText}>
                    ✓ Applied on products without slab offers ({eligibleItemsCount} eligible {eligibleItemsCount === 1 ? 'item' : 'items'})
                  </Text>
                </View>
              </View>
            )}

            {/* Items Breakdown */}
            <View style={styles.itemsListContainer}>
              {resolvedItems.map((item: any, idx: number) => (
                <View key={item.product_id || idx} style={styles.itemRowWrapper}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setSelectedProductDetail(item)}
                    style={[
                      styles.itemImageWrapper,
                      {
                        backgroundColor: isDark ? '#1e293b' : '#ffffff',
                        borderColor: isDark ? '#334155' : '#e2e8f0',
                      },
                    ]}
                    accessibilityLabel={`View details for ${item.product_name}`}
                  >
                    <Image
                      source={{
                        uri:
                          item.image_url ||
                          item.image ||
                          item.product?.image_url ||
                          DEFAULT_PRODUCT_IMAGE,
                      }}
                      style={styles.itemProductImage}
                      resizeMode="contain"
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setSelectedProductDetail(item)}
                    style={{ flex: 1, paddingRight: 8 }}
                  >
                    <Text style={[styles.itemTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]} numberOfLines={1}>
                      {item.product_name}
                    </Text>
                    <Text style={[styles.itemMetaText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                      Qty: {item.qty} × {formatCurrency(item.price)}
                      {item.mrp > 0 ? ` (MRP ₹${item.mrp})` : ''}
                    </Text>

                    {/* Bulk Slab Discount Callout */}
                    {item.hasActiveSlab && (
                      <View style={styles.slabHighlightCard}>
                        <Text style={styles.slabRuleText}>
                          🎉 Bulk Tier: {item.slabRule || formatSlabRuleText(item.slab)}
                        </Text>
                        <Text style={styles.slabDetailsText}>
                          Regular: ₹{item.rawTotal.toLocaleString()} → <Text style={{ color: '#16a34a', fontWeight: '800' }}>Save ₹{item.slabDiscount.toLocaleString()}</Text>
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>

                  <View style={styles.itemPriceCol}>
                    {item.hasActiveSlab ? (
                      <>
                        <Text style={styles.itemPriceStrike}>₹{item.rawTotal.toLocaleString()}</Text>
                        <Text style={styles.itemPriceFinal}>₹{item.totalAfter.toLocaleString()}</Text>
                      </>
                    ) : (
                      <Text style={styles.itemPriceFinal}>₹{item.rawTotal.toLocaleString()}</Text>
                    )}
                  </View>
                </View>
              ))}
            </View>

            {/* Coupon Code Section (Matching Web Checkout & Screenshot) */}
            <View style={styles.couponContainer}>
              <Text style={[styles.couponLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                COUPON CODE
              </Text>
              <View style={styles.couponInputGroup}>
                <TextInput
                  placeholder="ENTER CODE"
                  placeholderTextColor={isDark ? '#64748b' : '#9ca3af'}
                  value={coupon}
                  onChangeText={(text) => {
                    setCoupon(text.toUpperCase());
                    if (couponFeedback) setCouponFeedback(null);
                  }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  style={[
                    styles.couponInput,
                    {
                      backgroundColor: isDark ? '#1e293b' : '#ffffff',
                      borderColor: isDark ? '#334155' : '#d1d5db',
                      color: isDark ? '#f8fafc' : '#0f172a',
                    },
                  ]}
                />
                <TouchableOpacity
                  onPress={applyCouponCode}
                  disabled={applyingCoupon || !coupon.trim()}
                  activeOpacity={0.8}
                  style={[
                    styles.couponApplyBtn,
                    {
                      backgroundColor: applyingCoupon
                        ? '#9ca3af'
                        : !coupon.trim()
                          ? isDark ? '#334155' : '#64748b'
                          : isDark ? '#334155' : '#475569',
                    },
                  ]}
                >
                  {applyingCoupon ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Text style={styles.couponApplyBtnText}>Apply</Text>
                  )}
                </TouchableOpacity>
              </View>

              {/* Inline Feedback Alert matching Web Checkout */}
              {couponFeedback && (
                <View
                  style={[
                    styles.couponFeedbackBox,
                    couponFeedback.type === 'error'
                      ? {
                        backgroundColor: isDark ? 'rgba(239, 68, 68, 0.15)' : '#fef2f2',
                        borderColor: isDark ? '#7f1d1d' : '#fecaca',
                      }
                      : {
                        backgroundColor: isDark ? 'rgba(34, 197, 94, 0.15)' : '#f0fdf4',
                        borderColor: isDark ? '#14532d' : '#bbf7d0',
                      },
                  ]}
                >
                  <Text
                    style={[
                      styles.couponFeedbackText,
                      {
                        color:
                          couponFeedback.type === 'error'
                            ? isDark ? '#fca5a5' : '#991b1b'
                            : isDark ? '#86efac' : '#166534',
                      },
                    ]}
                  >
                    {couponFeedback.message}
                  </Text>
                  {couponDiscount > 0 && (
                    <TouchableOpacity
                      onPress={removeCoupon}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Text style={[styles.couponRemoveText, { color: isDark ? '#fca5a5' : '#dc2626' }]}>
                        Remove ✕
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {/* Horizontal divider below coupon section as shown in screenshot */}
              <View style={[styles.couponDivider, { backgroundColor: isDark ? '#334155' : '#e5e7eb' }]} />
            </View>

            {/* Pricing Ledger Breakdown */}
            <View style={styles.ledgerSection}>
              <View style={styles.ledgerRow}>
                <Text style={styles.ledgerLabel}>Gross Subtotal</Text>
                <Text style={styles.ledgerValue}>{formatCurrency(rawSubtotal)}</Text>
              </View>

              {totalSlabSavings > 0 && (
                <View style={styles.ledgerRow}>
                  <Text style={[styles.ledgerLabel, { color: '#ea580c' }]}>Bulk Slab Discount</Text>
                  <Text style={[styles.ledgerValue, { color: '#ea580c' }]}>-{formatCurrency(totalSlabSavings)}</Text>
                </View>
              )}

              {adminOfferSavings > 0 && (
                <View style={styles.ledgerRow}>
                  <Text style={[styles.ledgerLabel, { color: '#16a34a' }]}>Offer Promo Savings</Text>
                  <Text style={[styles.ledgerValue, { color: '#16a34a' }]}>-{formatCurrency(adminOfferSavings)}</Text>
                </View>
              )}

              {couponDiscount > 0 && (
                <View style={styles.ledgerRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[styles.ledgerLabel, { color: '#7c3aed' }]}>Coupon Discount</Text>
                    <Text style={{ fontSize: 11, color: isDark ? '#a78bfa' : '#6b7280', fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      ({couponDetails?.code || coupon})
                    </Text>
                  </View>
                  <Text style={[styles.ledgerValue, { color: '#7c3aed' }]}>-{formatCurrency(couponDiscount)}</Text>
                </View>
              )}

              {(totalSlabSavings > 0 || adminOfferSavings > 0 || couponDiscount > 0) && (
                <View style={styles.totalSavingsHighlight}>
                  <Text style={styles.totalSavingsHighlightLabel}>Total Wholesale Savings</Text>
                  <Text style={styles.totalSavingsHighlightVal}>
                    -{formatCurrency(totalSlabSavings + adminOfferSavings + couponDiscount)}
                  </Text>
                </View>
              )}

              <View style={styles.ledgerRow}>
                <Text style={styles.ledgerLabel}>Shipping / Logistics</Text>
                <Text style={[styles.ledgerValue, shippingFee === 0 && { color: '#16a34a' }]}>
                  {shippingMethod === 'express' ? (isPremium ? 'FREE (VIP)' : '₹500.00') : 'FREE'}
                </Text>
              </View>

              <View style={styles.ledgerRow}>
                <Text style={styles.ledgerLabel}>GST (5% on products)</Text>
                <Text style={styles.ledgerValue}>{formatCurrency(gstAmount)}</Text>
              </View>

              {useWallet && walletDeduction > 0 && (
                <View style={styles.ledgerRow}>
                  <Text style={[styles.ledgerLabel, { color: '#d97706' }]}>Wallet Deduction</Text>
                  <Text style={[styles.ledgerValue, { color: '#d97706' }]}>-{formatCurrency(walletDeduction)}</Text>
                </View>
              )}

              <View style={styles.dividerLine} />

              <View style={styles.grandTotalRow}>
                <View>
                  <Text style={styles.grandTotalLabel}>
                    {isFullyPaidByWallet ? 'Net Balance Due' : isPartiallyPaidByWallet ? 'Remaining Amount Payable' : 'Total Amount Payable'}
                  </Text>
                  <Text style={styles.taxInclusiveNote}>Includes all wholesale discounts & 5% GST</Text>
                </View>
                <Text style={[styles.grandTotalValue, isFullyPaidByWallet && { color: '#16a34a' }]}>
                  {formatCurrency(remainingPayable)}
                </Text>
              </View>
            </View>
          </View>

          <View style={{ height: 100 }} />
        </ScrollView>

        {/* ─── Fixed Bottom Action Bar ─── */}
        <View style={styles.fixedBottomBar}>
          <View style={styles.bottomPriceSummary}>
            <Text style={styles.bottomPriceSub}>FINAL PAYABLE</Text>
            <Text style={styles.bottomPriceVal}>{formatCurrency(remainingPayable)}</Text>
          </View>

          <Animated.View style={{ flex: 1, transform: [{ scale: btnScale }] }}>
            <TouchableOpacity
              onPress={handleInitiateOrder}
              onPressIn={handlePressIn}
              onPressOut={handlePressOut}
              disabled={!isFormComplete || isButtonLoading}
              activeOpacity={0.92}
              style={[
                styles.primaryOrderBtn,
                isFullyPaidByWallet && styles.primaryOrderBtnWallet,
                !isFormComplete && !isButtonLoading && styles.primaryOrderBtnDisabled,
                isButtonLoading && styles.primaryOrderBtnLoadingActive,
              ]}
            >
              {/* Ambient Gloss / Shimmer Sheen Layer */}
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.btnShimmerSheen,
                  {
                    transform: [
                      { rotate: '25deg' },
                      {
                        translateX: shimmerSweep.interpolate({
                          inputRange: [0, 1],
                          outputRange: [-100, 320],
                        }),
                      },
                    ],
                  },
                ]}
              />

              {isButtonLoading ? (
                <View style={styles.truckBtnLoadingContainer}>
                  {/* ─── Moving Delivery Track Across Button ─── */}
                  <View style={styles.truckBtnTrackRow}>
                    {/* High-Tech Vector Warehouse Depot */}
                    <VectorDepotNode beaconPulse={beaconPulse} />

                    {/* Modern Illuminated Transit Corridor Track */}
                    <View
                      style={styles.truckBtnRoadway}
                      onLayout={(e) => {
                        const w = e.nativeEvent.layout.width;
                        if (w > 30) setTrackAvailableWidth(w - 32);
                      }}
                    >
                      {/* Glowing Waypoint Rail */}
                      <View style={styles.truckBtnTrackRail}>
                        <View style={styles.truckBtnTrackRailCenterLine} />
                        <View style={styles.truckBtnWaypointsRow}>
                          <View style={styles.truckBtnWaypointDot} />
                          <View style={styles.truckBtnWaypointDot} />
                          <View style={styles.truckBtnWaypointDot} />
                          <View style={styles.truckBtnWaypointDot} />
                          <View style={styles.truckBtnWaypointDot} />
                        </View>
                      </View>

                      {/* Animated Vector Transporter */}
                      <Animated.View
                        style={[
                          styles.truckBtnAnimatedTruck,
                          {
                            transform: [
                              {
                                translateX: truckProgress.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [0, trackAvailableWidth],
                                }),
                              },
                              { translateY: truckBob },
                            ],
                          },
                        ]}
                      >
                        <VectorLogisticsTruck />
                      </Animated.View>
                    </View>

                    {/* High-Tech Vector Retail Store / Hub */}
                    <VectorStoreNode />
                  </View>

                  {/* ─── Dynamic Live Status Telemetry Row ─── */}
                  <View style={styles.truckBtnStatusRow}>
                    <View style={styles.radarBeaconContainer}>
                      <Animated.View
                        style={[
                          styles.radarBeaconWave,
                          {
                            transform: [
                              {
                                scale: radarPulse.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [0.8, 2.2],
                                }),
                              },
                            ],
                            opacity: radarPulse.interpolate({
                              inputRange: [0, 0.7, 1],
                              outputRange: [0.85, 0.4, 0],
                            }),
                          },
                        ]}
                      />
                      <View style={styles.radarBeaconCore} />
                    </View>

                    <Text style={styles.truckBtnStatusText} numberOfLines={1}>
                      {checkingStock
                        ? 'Verifying warehouse stock…'
                        : paymentProcessing
                          ? 'Securing 2-minute inventory hold…'
                          : validationStatusText || 'Placing wholesale order…'}
                    </Text>

                    <View style={styles.pipelinePillBadge}>
                      <View style={styles.pipelinePillDot} />
                      <Text style={styles.pipelinePillText}>256-BIT</Text>
                    </View>
                  </View>
                </View>
              ) : (
                <View style={styles.orderBtnInner}>
                  <View style={styles.orderBtnIconBadge}>
                    {isFullyPaidByWallet ? (
                      <VectorWallet size={18} color="#ffffff" />
                    ) : paymentMethod === 'cod' ? (
                      <VectorExpressBox size={18} color="#ffffff" />
                    ) : (
                      <VectorSecurityLock size={18} color="#ffffff" />
                    )}
                  </View>
                  <View style={styles.orderBtnContent}>
                    <Text style={styles.primaryOrderBtnText}>
                      {isFullyPaidByWallet ? 'CONFIRM ORDER' : 'PLACE ORDER'}
                    </Text>
                    <Text style={styles.primaryOrderBtnSub} numberOfLines={1}>
                      {!isFormComplete
                        ? (!shippingMethod
                          ? 'Select Delivery Method'
                          : !isFullyPaidByWallet && !paymentMethod
                            ? 'Select Payment Method'
                            : 'Complete Details Above')
                        : isFullyPaidByWallet
                          ? '100% Wallet Deducted · Instant'
                          : paymentMethod === 'online'
                            ? 'Prepaid · 2-Min Guaranteed Hold'
                            : 'Cash on Delivery · Verified'}
                    </Text>
                  </View>
                  <View style={styles.orderBtnArrowPill}>
                    <Animated.Text
                      style={[
                        styles.orderBtnArrowIcon,
                        { transform: [{ translateX: arrowNudge }] },
                      ]}
                    >
                      →
                    </Animated.Text>
                  </View>
                </View>
              )}
            </TouchableOpacity>
          </Animated.View>
        </View>

        {/* ─── Real-Time Insufficient Stock Warning Modal ─── */}
        <Modal
          visible={showStockModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowStockModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.stockModalContent}>
              <View style={styles.stockModalHeader}>
                <View style={styles.stockModalIconBox}>
                  <Text style={{ fontSize: 24 }}>⚠️</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stockModalTitle}>Insufficient Stock Available</Text>
                  <Text style={styles.stockModalSubtitle}>
                    Recent purchases by other retail partners updated the live inventory.
                  </Text>
                </View>
              </View>

              <ScrollView style={styles.stockIssuesList} showsVerticalScrollIndicator={false}>
                {stockIssues.map((issue, idx) => (
                  <View key={issue.product_id || idx} style={styles.issueCard}>
                    <View style={styles.issueCardTop}>
                      <Text style={styles.issueProductName} numberOfLines={1}>{issue.name}</Text>
                      <View style={[styles.issueStatusTag, issue.available === 0 ? { backgroundColor: '#fee2e2' } : { backgroundColor: '#fef3c7' }]}>
                        <Text style={[styles.issueStatusText, issue.available === 0 ? { color: '#dc2626' } : { color: '#b45309' }]}>
                          {issue.available === 0 ? 'Out of Stock' : 'Low Stock'}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.issueQtyRow}>
                      <Text style={styles.issueQtyLabel}>Requested: <Text style={{ color: '#dc2626', fontWeight: '800' }}>{issue.requested} units</Text></Text>
                      <Text style={styles.issueQtyLabel}>Currently Available: <Text style={{ color: '#16a34a', fontWeight: '800' }}>{issue.available} units</Text></Text>
                    </View>
                    <Text style={styles.issueHelpText}>
                      Please reduce your ordered quantity to {issue.available} units or fewer before placing your order.
                    </Text>
                  </View>
                ))}
              </ScrollView>

              <View style={styles.stockModalActions}>
                <TouchableOpacity
                  onPress={() => {
                    setShowStockModal(false);
                    navigation.goBack(); // Back to Cart
                  }}
                  activeOpacity={0.8}
                  style={styles.modalCartBtn}
                >
                  <Text style={styles.modalCartBtnText}>← Return to Cart to Update</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setShowStockModal(false)}
                  activeOpacity={0.8}
                  style={styles.modalCloseBtn}
                >
                  <Text style={styles.modalCloseBtnText}>Dismiss</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* ─── High-End Product Details Modal (Opened on tapping product image) ─── */}
        <Modal
          visible={Boolean(selectedProductDetail)}
          transparent
          animationType="slide"
          onRequestClose={() => setSelectedProductDetail(null)}
        >
          <View style={styles.detailModalBackdrop}>
            <TouchableOpacity
              style={StyleSheet.absoluteFillObject}
              activeOpacity={1}
              onPress={() => setSelectedProductDetail(null)}
            />

            {selectedProductDetail && (() => {
              const item = selectedProductDetail;
              const meta = item.meta || parseProductMetadata(item.description || item.product?.description);
              const brand = deriveBrand(item.product_name || item.name || '');
              const unitPrice = Number(item.price || item.unit_price || item.base_price || 0);
              const mrp = Number(item.mrp || 0);
              const qty = Number(item.qty || item.quantity || 1);
              const total = Number(item.totalAfter || item.rawTotal || (unitPrice * qty));
              const rawTotal = Number(item.rawTotal || (unitPrice * qty));
              const slabDiscount = Number(item.slabDiscount || 0);
              const marginAmount = Math.max(0, mrp - unitPrice);
              const marginPercent = mrp > 0 ? Math.round((marginAmount / mrp) * 100) : 0;
              const unitsPerCase =
                meta.specifications?.['Units per Case'] ||
                meta.specifications?.['units_per_case'] ||
                item.units_per_case ||
                item.product?.units_per_case ||
                item.description?.match(/(\d+)\s*(?:pieces|pcs|pack|units|bottles per case)/i)?.[0] ||
                '24 Pieces';

              // Subtitle description line matching products catalog style:
              // "7UP Revive isotonic drink | MRP: ₹25 | 1 Unit = 24 Pieces"
              let descriptionLine = meta.description || item.description || '';
              if (!descriptionLine || descriptionLine.startsWith('{')) {
                descriptionLine = `${item.product_name} | MRP: ₹${mrp > 0 ? mrp : 25} | 1 Unit = ${unitsPerCase}`;
              } else if (!descriptionLine.includes('MRP:') && !descriptionLine.includes('1 Unit =')) {
                descriptionLine = `${descriptionLine} | MRP: ₹${mrp > 0 ? mrp : 25} | 1 Unit = ${unitsPerCase}`;
              }

              const itemImageUri =
                item.image_url ||
                item.image ||
                item.product?.image_url ||
                DEFAULT_PRODUCT_IMAGE;

              return (
                <View
                  style={[
                    styles.detailModalContainer,
                    { backgroundColor: isDark ? '#0f172a' : '#ffffff' },
                  ]}
                >
                  {/* Floating Close Button */}
                  <TouchableOpacity
                    style={[
                      styles.modalCircularCloseBtn,
                      { backgroundColor: isDark ? '#334155' : '#f1f5f9' },
                    ]}
                    onPress={() => setSelectedProductDetail(null)}
                    activeOpacity={0.7}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  >
                    <Text style={[styles.modalCircularCloseText, { color: isDark ? '#f8fafc' : '#475569' }]}>✕</Text>
                  </TouchableOpacity>

                  <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 36 }}
                  >
                    {/* Hero Product Image Card */}
                    <View
                      style={[
                        styles.modalHeroImageCard,
                        {
                          backgroundColor: isDark ? '#1e293b' : '#fffaf5',
                          borderColor: isDark ? '#334155' : '#fed7aa',
                        },
                      ]}
                    >
                      <Image
                        source={{ uri: itemImageUri }}
                        style={styles.modalHeroImage}
                        resizeMode="contain"
                      />
                    </View>

                    {/* Thumbnail Image Box (Matching Products Screen and Screenshot) */}
                    <View style={styles.thumbnailWrapper}>
                      <View style={[styles.thumbnailBox, { backgroundColor: isDark ? '#1e293b' : '#f8fafc' }]}>
                        <Image
                          source={{ uri: itemImageUri }}
                          style={styles.thumbnailImage}
                          resizeMode="contain"
                        />
                      </View>
                    </View>

                    {/* Brand & Category Row */}
                    <View style={styles.modalCategoryRow}>
                      <View
                        style={[
                          styles.modalBrandBadge,
                          { backgroundColor: isDark ? '#334155' : '#f1f5f9' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.modalBrandBadgeText,
                            { color: isDark ? '#f8fafc' : '#334155' },
                          ]}
                        >
                          {brand}
                        </Text>
                      </View>
                      <Text style={[styles.modalCategoryDot, { color: isDark ? '#64748b' : '#cbd5e1' }]}>•</Text>
                      <Text style={[styles.modalCategoryName, { color: theme.textMuted }]}>
                        {item.category || item.product?.category || 'Beverages'}
                      </Text>
                      <View style={styles.modalStockPill}>
                        <View style={styles.modalStockDot} />
                        <Text style={styles.modalStockPillText}>IN STOCK & ALLOCATED</Text>
                      </View>
                    </View>

                    {/* Large Bold Product Title */}
                    <Text style={[styles.modalProductTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                      {item.product_name}
                    </Text>

                    {/* Subtitle Description Line */}
                    <Text style={[styles.modalDescriptionText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                      {descriptionLine}
                    </Text>

                    {/* Subtle Divider Line */}
                    <View style={[styles.modalDivider, { backgroundColor: isDark ? '#334155' : '#f1f5f9' }]} />

                    {/* Wholesale Pricing & Margin Grid */}
                    <View
                      style={[
                        styles.modalPriceGridCard,
                        {
                          backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                          borderColor: isDark ? '#334155' : '#e2e8f0',
                        },
                      ]}
                    >
                      <View style={styles.modalPriceCol}>
                        <Text style={styles.modalPriceLabel}>WHOLESALE RATE</Text>
                        <Text style={[styles.modalPriceVal, { color: '#ea580c' }]}>
                          {formatCurrency(unitPrice)}
                        </Text>
                        <Text style={styles.modalPriceSub}>per case/unit</Text>
                      </View>

                      <View style={styles.modalPriceDivider} />

                      <View style={styles.modalPriceCol}>
                        <Text style={styles.modalPriceLabel}>RETAIL MRP</Text>
                        <Text style={[styles.modalPriceVal, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                          {mrp > 0 ? formatCurrency(mrp) : 'N/A'}
                        </Text>
                        <Text style={styles.modalPriceSub}>suggested</Text>
                      </View>

                      {marginAmount > 0 && (
                        <>
                          <View style={styles.modalPriceDivider} />
                          <View style={styles.modalPriceCol}>
                            <Text style={styles.modalPriceLabel}>EST. MARGIN</Text>
                            <Text style={[styles.modalPriceVal, { color: '#16a34a' }]}>
                              {marginPercent}%
                            </Text>
                            <Text style={[styles.modalPriceSub, { color: '#16a34a' }]}>
                              +{formatCurrency(marginAmount)}
                            </Text>
                          </View>
                        </>
                      )}
                    </View>

                    {/* Current Order Summary Card for this Item */}
                    <View
                      style={[
                        styles.modalOrderSummaryCard,
                        {
                          backgroundColor: isDark ? 'rgba(234, 88, 12, 0.12)' : '#fff7ed',
                          borderColor: isDark ? 'rgba(234, 88, 12, 0.35)' : '#ffedd5',
                        },
                      ]}
                    >
                      <View style={styles.modalOrderSummaryHeader}>
                        <Text style={[styles.modalOrderSummaryTitle, { color: isDark ? '#fb923c' : '#9a3412' }]}>
                          🛒 Current Checkout Line Item
                        </Text>
                        <View style={styles.modalOrderQtyBadge}>
                          <Text style={styles.modalOrderQtyText}>Qty: {qty}</Text>
                        </View>
                      </View>

                      <View style={styles.modalOrderDetailsRow}>
                        <Text style={[styles.modalOrderLabel, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                          Subtotal ({qty} × {formatCurrency(unitPrice)}):
                        </Text>
                        <Text style={[styles.modalOrderVal, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                          {formatCurrency(rawTotal)}
                        </Text>
                      </View>

                      {slabDiscount > 0 && (
                        <View style={styles.modalOrderDetailsRow}>
                          <Text style={[styles.modalOrderLabel, { color: '#16a34a', fontWeight: '700' }]}>
                            🎉 Volume Slab Savings:
                          </Text>
                          <Text style={[styles.modalOrderVal, { color: '#16a34a', fontWeight: '800' }]}>
                            -{formatCurrency(slabDiscount)}
                          </Text>
                        </View>
                      )}

                      <View style={[styles.modalOrderDetailsRow, { borderTopWidth: 1, borderTopColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)', paddingTop: 8, marginTop: 4 }]}>
                        <Text style={[styles.modalOrderTotalLabel, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                          Line Total:
                        </Text>
                        <Text style={[styles.modalOrderTotalVal, { color: '#ea580c' }]}>
                          {formatCurrency(total)}
                        </Text>
                      </View>
                    </View>

                    {/* Slab Discount Tier Information if available */}
                    {item.hasActiveSlab && (
                      <View
                        style={[
                          styles.modalSlabCard,
                          {
                            backgroundColor: isDark ? 'rgba(22, 163, 74, 0.12)' : '#f0fdf4',
                            borderColor: isDark ? 'rgba(22, 163, 74, 0.35)' : '#bbf7d0',
                          },
                        ]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          <Text style={{ fontSize: 15 }}>🏷️</Text>
                          <Text style={[styles.modalSlabTitle, { color: '#166534' }]}>
                            Wholesale Slab Applied
                          </Text>
                        </View>
                        <Text style={[styles.modalSlabRule, { color: '#15803d' }]}>
                          {item.slabRule || formatSlabRuleText(item.slab)}
                        </Text>
                      </View>
                    )}

                    {/* Done / Close Button */}
                    <TouchableOpacity
                      style={[styles.modalDoneBtn, { backgroundColor: '#ea580c' }]}
                      onPress={() => setSelectedProductDetail(null)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.modalDoneBtnText}>Done</Text>
                    </TouchableOpacity>
                  </ScrollView>
                </View>
              );
            })()}
          </View>
        </Modal>

        {/* ─── Official Razorpay Payment Modal ─── */}
        <AshirwadRazorpayModal
          visible={showRazorpayModal}
          options={razorpayOptions}
          onSuccess={handleRazorpaySuccess}
          onError={handleRazorpayError}
          onDismiss={handleRazorpayDismiss}
        />

        {/* ─── Order Placed Successfully Full Details & Receipt Modal ─── */}
        <Modal
          visible={showOrderSuccessModal && Boolean(orderSuccessData)}
          transparent
          animationType="slide"
          onRequestClose={handleCloseSuccessModal}
        >
          <View style={styles.orderSuccessBackdrop}>
            <TouchableOpacity
              style={StyleSheet.absoluteFillObject}
              activeOpacity={1}
              onPress={handleCloseSuccessModal}
            />
            <Animated.View
              style={[
                styles.orderSuccessContainer,
                {
                  transform: [{ translateY: successSheetTranslateY }],
                },
              ]}
            >
              {/* Top Drag Handle with PanResponder Gesture */}
              <View
                {...successPanResponder.panHandlers}
                style={styles.orderSuccessDragZone}
              >
                <View style={styles.orderSuccessDragHandle} />
              </View>

              {/* Layer 2 & 3: Ambient Glow & Stars/Sparkles Background */}
              <PremiumSparklesCelebrationBackground active={showOrderSuccessModal && Boolean(orderSuccessData)} />

              <ScrollView
                style={styles.orderSuccessScrollView}
                contentContainerStyle={styles.orderSuccessScrollContent}
                showsVerticalScrollIndicator={false}
              >
                {orderSuccessData && (
                  <>
                    {/* Layer 4: Hero Checkmark with Stars & Sparkles Pop */}
                    <View style={styles.orderSuccessHero}>
                      <SuccessSparkleCheckmark active={showOrderSuccessModal && Boolean(orderSuccessData)} />
                      <Text style={styles.orderSuccessTitle}>
                        Order Placed Successfully! 🎉
                      </Text>
                      <Text style={styles.orderSuccessSubtitle}>
                        Your wholesale order <Text style={styles.orderSuccessIdHighlight}>{orderSuccessData.formattedOrderId}</Text> has been verified and registered for central depot dispatch.
                      </Text>
                    </View>

                    {/* Badges Bar (Order Reference, Payment Method, Delivery Status) */}
                    <View style={styles.orderSuccessBadgesRow}>
                      <View style={styles.badgeTopRow}>
                        <Text style={styles.badgeSectionLabel}>ORDER REFERENCE</Text>
                        <Text style={styles.badgeOrderNumText}>
                          {orderSuccessData.formattedOrderId}
                        </Text>
                      </View>

                      <View style={styles.badgePillGroup}>
                        <View
                          style={[
                            styles.orderStatusPill,
                            orderSuccessData.payment.status === 'paid'
                              ? styles.statusPillPaid
                              : styles.statusPillPending,
                          ]}
                        >
                          <Text
                            style={[
                              styles.orderStatusPillText,
                              orderSuccessData.payment.status === 'paid'
                                ? styles.statusPillPaidText
                                : styles.statusPillPendingText,
                            ]}
                          >
                            {orderSuccessData.payment.status === 'paid'
                              ? (orderSuccessData.payment.isOnline ? '✓ Paid Online' : '✓ Paid (Wallet)')
                              : '💵 Cash on Delivery'}
                          </Text>
                        </View>

                        <View style={styles.orderDeliveryPill}>
                          <Text style={styles.orderDeliveryPillText}>
                            {orderSuccessData.pricing.shippingMethod === 'express'
                              ? '⚡ Express Dispatch'
                              : orderSuccessData.pricing.shippingMethod === 'pickup_drive'
                                ? '🏬 Self Pickup'
                                : '📦 Standard Transit'}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Print / Download Payment Receipt Card (Light, Professional & Crisp) */}
                    <View style={styles.receiptActionCardLight}>
                      <View style={styles.receiptActionHeader}>
                        <View style={styles.receiptIconBoxLight}>
                          <Text style={{ fontSize: 22 }}>🖨️</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.receiptActionTitleLight}>
                            {orderSuccessData.payment.isOnline ? 'Payment Receipt & Tax Invoice' : 'Wholesale Order Confirmation Slip'}
                          </Text>
                          <Text style={styles.receiptActionSubLight}>
                            {orderSuccessData.payment.isOnline
                              ? 'Includes Razorpay transaction proof, GSTIN tax breakdown & itemized invoice.'
                              : 'Official B2B order record with pricing summary & warehouse delivery slip.'}
                          </Text>
                        </View>
                      </View>

                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => handlePrintReceipt(orderSuccessData)}
                        disabled={isGeneratingReceipt}
                        style={styles.receiptPrintBtnLight}
                      >
                        {isGeneratingReceipt ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <ActivityIndicator size="small" color="#ffffff" />
                            <Text style={styles.receiptPrintBtnTextLight}>Preparing Official PDF...</Text>
                          </View>
                        ) : (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Text style={{ fontSize: 16 }}>📄</Text>
                            <Text style={styles.receiptPrintBtnTextLight}>
                              Print / Download Payment Receipt (PDF)
                            </Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    </View>

                    {/* Payment Details Section */}
                    <View style={styles.sectionBoxLight}>
                      <View style={styles.sectionHeaderRow}>
                        <View style={styles.sectionHeaderIconWrap}>
                          <Text style={{ fontSize: 14 }}>💳</Text>
                        </View>
                        <Text style={styles.sectionHeaderTitleLight}>Payment Details</Text>
                      </View>

                      <View style={styles.detailRow}>
                        <Text style={styles.detailRowLabel}>Payment Method</Text>
                        <Text style={styles.detailRowVal}>
                          {orderSuccessData.payment.isOnline
                            ? 'Online Prepaid (Razorpay)'
                            : orderSuccessData.payment.isWalletOnly
                              ? 'Ashirwad Wallet (100%)'
                              : 'Cash on Delivery (COD)'}
                        </Text>
                      </View>

                      <View style={styles.detailRow}>
                        <Text style={styles.detailRowLabel}>Payment Status</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <View
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: 4,
                              backgroundColor: orderSuccessData.payment.status === 'paid' ? '#16a34a' : '#ea580c',
                            }}
                          />
                          <Text
                            style={[
                              styles.detailRowVal,
                              {
                                color: orderSuccessData.payment.status === 'paid' ? '#16a34a' : '#ea580c',
                                fontWeight: '800',
                              },
                            ]}
                          >
                            {orderSuccessData.payment.status === 'paid' ? 'PAID & SETTLED' : 'PENDING ON DELIVERY'}
                          </Text>
                        </View>
                      </View>

                      {orderSuccessData.payment.amountPaidOnline > 0 && (
                        <View style={styles.detailRow}>
                          <Text style={styles.detailRowLabel}>Online Amount Paid</Text>
                          <Text style={[styles.detailRowVal, { color: '#16a34a', fontWeight: '800' }]}>
                            {formatCurrency(orderSuccessData.payment.amountPaidOnline)}
                          </Text>
                        </View>
                      )}

                      {orderSuccessData.payment.walletAmountUsed > 0 && (
                        <View style={styles.detailRow}>
                          <Text style={styles.detailRowLabel}>Wallet Amount Used</Text>
                          <Text style={[styles.detailRowVal, { color: '#0284c7', fontWeight: '700' }]}>
                            -{formatCurrency(orderSuccessData.payment.walletAmountUsed)}
                          </Text>
                        </View>
                      )}

                      {orderSuccessData.payment.isCod && orderSuccessData.pricing.remainingPayable > 0 && (
                        <View style={styles.detailRow}>
                          <Text style={styles.detailRowLabel}>Cash Due on Delivery</Text>
                          <Text style={[styles.detailRowVal, { color: '#ea580c', fontWeight: '800' }]}>
                            {formatCurrency(orderSuccessData.pricing.remainingPayable)}
                          </Text>
                        </View>
                      )}

                      {orderSuccessData.payment.razorpayPaymentId && (
                        <View style={styles.detailRow}>
                          <Text style={styles.detailRowLabel}>Razorpay Payment ID</Text>
                          <View style={styles.codeSnippetBoxLight}>
                            <Text style={styles.codeSnippetTextLight}>
                              {orderSuccessData.payment.razorpayPaymentId}
                            </Text>
                          </View>
                        </View>
                      )}

                      {orderSuccessData.payment.razorpayOrderId && (
                        <View style={styles.detailRow}>
                          <Text style={styles.detailRowLabel}>Razorpay Order ID</Text>
                          <View style={styles.codeSnippetBoxLight}>
                            <Text style={styles.codeSnippetTextLight}>
                              {orderSuccessData.payment.razorpayOrderId}
                            </Text>
                          </View>
                        </View>
                      )}

                      <View style={styles.detailRow}>
                        <Text style={styles.detailRowLabel}>Transaction Time</Text>
                        <Text style={[styles.detailRowVal, { color: '#475569' }]}>
                          {orderSuccessData.placedAt}
                        </Text>
                      </View>
                    </View>

                    {/* Ordered Products Section */}
                    <View style={styles.sectionBoxLight}>
                      <View style={styles.sectionHeaderRow}>
                        <View style={styles.sectionHeaderIconWrap}>
                          <Text style={{ fontSize: 14 }}>📦</Text>
                        </View>
                        <Text style={styles.sectionHeaderTitleLight}>
                          Ordered Products ({orderSuccessData.items.length})
                        </Text>
                      </View>

                      {orderSuccessData.items.map((item, idx) => {
                        const savings = Math.max(0, item.rawTotal - item.totalAfter);
                        return (
                          <View
                            key={item.product_id || idx}
                            style={[
                              styles.successProductRow,
                              idx < orderSuccessData.items.length - 1 && {
                                borderBottomWidth: 1,
                                borderBottomColor: '#f1f5f9',
                              },
                            ]}
                          >
                            <View style={styles.successProductImgWrap}>
                              <Image
                                source={{
                                  uri: item.image_url || DEFAULT_PRODUCT_IMAGE,
                                }}
                                style={styles.successProductImg}
                                resizeMode="contain"
                              />
                            </View>
                            <View style={{ flex: 1, paddingRight: 8 }}>
                              <Text style={styles.successProductNameLight} numberOfLines={2}>
                                {item.product_name}
                              </Text>
                              <Text style={styles.successProductMetaLight}>
                                Qty: {item.qty} × {formatCurrency(item.price)}
                                {item.mrp && item.mrp > 0 ? ` (MRP ₹${item.mrp})` : ''}
                              </Text>

                              {savings > 0 && (
                                <View style={styles.successSlabChipLight}>
                                  <Text style={styles.successSlabChipTextLight}>
                                    🏷️ Bulk Tier Applied • Saved {formatCurrency(savings)}
                                  </Text>
                                </View>
                              )}
                            </View>

                            <View style={{ alignItems: 'flex-end' }}>
                              {savings > 0 && (
                                <Text style={styles.successProductPriceStrike}>
                                  {formatCurrency(item.rawTotal)}
                                </Text>
                              )}
                              <Text style={styles.successProductFinalPriceLight}>
                                {formatCurrency(item.totalAfter)}
                              </Text>
                            </View>
                          </View>
                        );
                      })}
                    </View>

                    {/* Delivery Destination Card */}
                    <View style={styles.sectionBoxLight}>
                      <View style={styles.sectionHeaderRow}>
                        <View style={styles.sectionHeaderIconWrap}>
                          <Text style={{ fontSize: 14 }}>📍</Text>
                        </View>
                        <Text style={styles.sectionHeaderTitleLight}>Delivery Destination</Text>
                      </View>

                      <Text style={styles.addressRecipientNameLight}>
                        {orderSuccessData.shippingAddress.fullName || 'Authorized Merchant'}
                      </Text>
                      <Text style={styles.addressPhoneTextLight}>
                        📞 {orderSuccessData.shippingAddress.phone || 'N/A'}
                      </Text>
                      <Text style={styles.addressBodyTextLight}>
                        {orderSuccessData.shippingAddress.addressLine}
                      </Text>
                      <Text style={styles.addressBodyTextLight}>
                        {orderSuccessData.shippingAddress.city}, {orderSuccessData.shippingAddress.state} - {orderSuccessData.shippingAddress.pincode}
                      </Text>

                      <View style={styles.etaCalloutBoxLight}>
                        <Text style={styles.etaCalloutTextLight}>
                          {orderSuccessData.pricing.shippingMethod === 'express'
                            ? '⚡ Fast Track: Expected Delivery within 24–48 Hours'
                            : orderSuccessData.pricing.shippingMethod === 'pickup_drive'
                              ? '🏬 Ready for warehouse dock pickup upon distributor approval'
                              : '🚚 Standard Commercial Dispatch (3–5 Business Days)'}
                        </Text>
                      </View>
                    </View>

                    {/* Financial Ledger Breakdown */}
                    <View style={styles.sectionBoxLight}>
                      <View style={styles.sectionHeaderRow}>
                        <View style={styles.sectionHeaderIconWrap}>
                          <Text style={{ fontSize: 14 }}>🧾</Text>
                        </View>
                        <Text style={styles.sectionHeaderTitleLight}>Order Financial Summary</Text>
                      </View>

                      <View style={styles.detailRow}>
                        <Text style={styles.detailRowLabel}>Subtotal</Text>
                        <Text style={styles.detailRowVal}>
                          {formatCurrency(orderSuccessData.pricing.subtotal)}
                        </Text>
                      </View>

                      {orderSuccessData.pricing.totalSlabSavings > 0 && (
                        <View style={styles.detailRow}>
                          <Text style={[styles.detailRowLabel, { color: '#16a34a' }]}>
                            Volume Slab Savings
                          </Text>
                          <Text style={[styles.detailRowVal, { color: '#16a34a' }]}>
                            -{formatCurrency(orderSuccessData.pricing.totalSlabSavings)}
                          </Text>
                        </View>
                      )}

                      {orderSuccessData.pricing.adminOfferSavings > 0 && (
                        <View style={styles.detailRow}>
                          <Text style={[styles.detailRowLabel, { color: '#16a34a' }]}>
                            Offer Promo Savings
                          </Text>
                          <Text style={[styles.detailRowVal, { color: '#16a34a' }]}>
                            -{formatCurrency(orderSuccessData.pricing.adminOfferSavings)}
                          </Text>
                        </View>
                      )}

                      {orderSuccessData.pricing.couponDiscount > 0 && (
                        <View style={styles.detailRow}>
                          <Text style={[styles.detailRowLabel, { color: '#7c3aed' }]}>
                            Coupon Discount ({orderSuccessData.pricing.couponCode || 'PROMO'})
                          </Text>
                          <Text style={[styles.detailRowVal, { color: '#7c3aed' }]}>
                            -{formatCurrency(orderSuccessData.pricing.couponDiscount)}
                          </Text>
                        </View>
                      )}

                      <View style={styles.detailRow}>
                        <Text style={styles.detailRowLabel}>Tax (GST 5% Included)</Text>
                        <Text style={styles.detailRowVal}>
                          {formatCurrency(orderSuccessData.pricing.gstAmount)}
                        </Text>
                      </View>

                      <View style={styles.detailRow}>
                        <Text style={styles.detailRowLabel}>Shipping & Logistics</Text>
                        <Text
                          style={[
                            styles.detailRowVal,
                            orderSuccessData.pricing.shippingFee === 0 && { color: '#16a34a' },
                          ]}
                        >
                          {orderSuccessData.pricing.shippingFee === 0 ? 'FREE' : formatCurrency(orderSuccessData.pricing.shippingFee)}
                        </Text>
                      </View>

                      {orderSuccessData.pricing.walletDeduction > 0 && (
                        <View style={styles.detailRow}>
                          <Text style={styles.detailRowLabel}>Wallet Balance Used</Text>
                          <Text style={[styles.detailRowVal, { color: '#0284c7' }]}>
                            -{formatCurrency(orderSuccessData.pricing.walletDeduction)}
                          </Text>
                        </View>
                      )}

                      <View style={styles.ledgerTotalRowLight}>
                        <Text style={styles.ledgerTotalLabelLight}>Total Order Amount</Text>
                        <Text style={styles.ledgerTotalValLight}>
                          {formatCurrency(orderSuccessData.pricing.orderTotal)}
                        </Text>
                      </View>
                    </View>

                    {/* Navigation Actions Footer */}
                    <View style={styles.successActionsContainer}>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => {
                          const oid = orderSuccessData.orderId;
                          setShowOrderSuccessModal(false);
                          navigation.navigate('TrackOrder', { orderId: oid });
                        }}
                        style={styles.successTrackBtnLight}
                      >
                        <Text style={styles.successTrackBtnTextLight}>Track Order 🚚</Text>
                      </TouchableOpacity>

                      <View style={styles.successSecondaryActionsRow}>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          onPress={() => {
                            setShowOrderSuccessModal(false);
                            navigation.navigate('Orders');
                          }}
                          style={styles.successSecondaryBtnLight}
                        >
                          <Text style={styles.successSecondaryBtnTextLight}>View All Orders</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          activeOpacity={0.8}
                          onPress={() => {
                            setShowOrderSuccessModal(false);
                            navigation.navigate('Products');
                          }}
                          style={styles.successSecondaryBtnOutline}
                        >
                          <Text style={styles.successSecondaryBtnOutlineText}>Continue Shopping</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </>
                )}
              </ScrollView>
            </Animated.View>
          </View>
        </Modal>
      </View>
    );
  };

const styles = StyleSheet.create({
  screenWrapper: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 24,
    gap: 16,
  },
  stockLockTimerBanner: {
    flexDirection: 'row',
    backgroundColor: '#eff6ff',
    borderWidth: 1.5,
    borderColor: '#93c5fd',
    borderRadius: 14,
    padding: 14,
    gap: 12,
    alignItems: 'flex-start',
  },
  stockLockIconBox: {
    marginTop: 2,
  },
  stockLockHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  stockLockTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#1e3a8a',
  },
  stockLockTimerPill: {
    backgroundColor: '#10b981',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  stockLockTimerText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  stockLockSub: {
    fontSize: 11.5,
    lineHeight: 16,
    color: '#1e40af',
  },
  modernCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  orderSummaryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  orderSummaryMainTitle: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  orderSummaryEstDeliveryLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  orderSummaryEstDeliveryBold: {
    fontWeight: '800',
  },
  cardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  cardIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardMainHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  cardSubHeading: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  verifiedTag: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  verifiedTagText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.4,
  },
  selectedCheckPill: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  selectedCheckText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#16a34a',
  },
  secureTrustPill: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  secureTrustText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.4,
  },
  pickupCallout: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    borderRadius: 12,
    padding: 12,
  },
  pickupCalloutTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#9a3412',
    marginBottom: 4,
  },
  pickupCalloutText: {
    fontSize: 11.5,
    color: '#c2410c',
    lineHeight: 16,
  },
  addressDisplayBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  addressHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  recipientName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  recipientPhone: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ea580c',
  },
  addressLineText: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 18,
    marginBottom: 10,
  },
  serviceabilityRow: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  serviceStatusLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748b',
    textTransform: 'uppercase',
  },
  serviceStatusDetail: {
    fontSize: 11.5,
    color: '#334155',
    fontWeight: '600',
    marginTop: 2,
  },
  serviceStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  serviceStatusPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  optionsStack: {
    gap: 10,
  },
  methodOptionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 12,
  },
  methodOptionNormal: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
  },
  methodOptionActive: {
    backgroundColor: '#fff7ed',
    borderColor: '#ea580c',
  },
  methodOptionDisabled: {
    opacity: 0.5,
    backgroundColor: '#f8fafc',
  },
  methodRadioCol: {
    justifyContent: 'center',
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  radioCircleActive: {
    borderColor: '#ea580c',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#ea580c',
  },
  methodTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  methodNameText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0f172a',
  },
  freeBadge: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  freeBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#166534',
  },
  lightningBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  lightningBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#b45309',
  },
  methodPriceText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  methodDescText: {
    fontSize: 11.5,
    color: '#64748b',
    lineHeight: 16,
  },
  expressServiceText: {
    fontSize: 10.5,
    fontWeight: '700',
    marginTop: 4,
  },
  walletIntegrationCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 12,
  },
  walletHeaderPart: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  walletIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletHeading: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  walletBalanceSub: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 1,
  },
  walletBalanceBold: {
    fontWeight: '800',
    color: '#0f172a',
  },
  walletToggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  walletToggleBtnActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  walletToggleBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#334155',
  },
  walletToggleBtnTextActive: {
    color: '#ffffff',
  },
  walletAppliedAlert: {
    marginTop: 10,
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#ecfdf5',
  },
  walletAppliedText: {
    fontSize: 11.5,
    color: '#065f46',
    fontWeight: '600',
    lineHeight: 16,
  },
  walletFullyPaidCard: {
    backgroundColor: '#ecfdf5',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  walletFullyPaidTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#065f46',
    marginBottom: 3,
  },
  walletFullyPaidSub: {
    fontSize: 11.5,
    color: '#047857',
    lineHeight: 16,
  },
  paymentMethodsStack: {
    gap: 10,
  },
  paymentOptionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 12,
  },
  paymentOptionNormal: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
  },
  paymentOptionActive: {
    backgroundColor: '#fff7ed',
    borderColor: '#ea580c',
  },
  onlineBadge: {
    backgroundColor: '#ffedd5',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#fed7aa',
  },
  onlineBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#c2410c',
    letterSpacing: 0.3,
  },
  codBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  codBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#475569',
  },
  paymentDueText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  paymentTrustRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
  },
  trustMiniPill: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  trustMiniPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
  },
  codTermsCard: {
    backgroundColor: '#fffbeb',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#fef3c7',
  },
  codTermsTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400e',
    marginBottom: 4,
  },
  codTermsText: {
    fontSize: 11,
    color: '#78350f',
    lineHeight: 15,
    marginBottom: 8,
  },
  codCheckboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customCheckbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#94a3b8',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  customCheckboxChecked: {
    backgroundColor: '#ea580c',
    borderColor: '#ea580c',
  },
  codCheckboxLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1e293b',
    flex: 1,
  },
  adminOfferCard: {
    flexDirection: 'row',
    backgroundColor: '#f0fdf4',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    gap: 10,
    marginBottom: 12,
  },
  adminOfferIconCircle: {
    marginTop: 2,
  },
  adminOfferHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  adminOfferBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: '#16a34a',
    letterSpacing: 0.4,
  },
  adminOfferSavingsText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#15803d',
  },
  adminOfferTitleText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0f172a',
  },
  adminOfferDescText: {
    fontSize: 11,
    color: '#166534',
    marginTop: 2,
  },
  itemsListContainer: {
    gap: 12,
    marginBottom: 14,
  },
  itemRowWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  itemAvatar: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  itemAvatarText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ea580c',
  },
  itemTitleText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  itemMetaText: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 2,
  },
  slabHighlightCard: {
    backgroundColor: '#f0fdf4',
    borderRadius: 6,
    padding: 6,
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#dcfce7',
  },
  slabRuleText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#166534',
  },
  slabDetailsText: {
    fontSize: 10,
    color: '#475569',
    marginTop: 1,
  },
  itemPriceCol: {
    alignItems: 'flex-end',
  },
  itemPriceStrike: {
    fontSize: 11,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
  },
  itemPriceFinal: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  couponContainer: {
    marginBottom: 8,
  },
  couponLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  couponInputGroup: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  couponInput: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
    fontWeight: '600',
  },
  couponApplyBtn: {
    paddingHorizontal: 20,
    height: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  couponApplyBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  couponFeedbackBox: {
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  couponFeedbackText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  couponRemoveText: {
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 8,
  },
  couponDivider: {
    height: 1,
    marginTop: 18,
    marginBottom: 10,
  },
  ledgerSection: {
    gap: 8,
  },
  ledgerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ledgerLabel: {
    fontSize: 12.5,
    color: '#64748b',
    fontWeight: '600',
  },
  ledgerValue: {
    fontSize: 12.5,
    color: '#0f172a',
    fontWeight: '700',
  },
  totalSavingsHighlight: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    padding: 8,
    borderRadius: 8,
    marginVertical: 2,
  },
  totalSavingsHighlightLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#065f46',
  },
  totalSavingsHighlightVal: {
    fontSize: 13,
    fontWeight: '900',
    color: '#065f46',
  },
  dividerLine: {
    height: 1,
    backgroundColor: '#e2e8f0',
    marginVertical: 6,
  },
  grandTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  grandTotalLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  taxInclusiveNote: {
    fontSize: 10,
    color: '#94a3b8',
    marginTop: 1,
  },
  grandTotalValue: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0f172a',
  },
  fixedBottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 24 : 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 8,
  },
  bottomPriceSummary: {
    minWidth: 100,
  },
  bottomPriceSub: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.4,
  },
  bottomPriceVal: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0f172a',
  },
  primaryOrderBtn: {
    flex: 1,
    height: 54,
    borderRadius: 16,
    backgroundColor: '#ea580c', // Ashirwad brand royal saffron / flame orange - NO BLUE
    borderWidth: 1.5,
    borderColor: '#fb923c',
    borderTopColor: 'rgba(255, 255, 255, 0.45)',
    borderBottomColor: 'rgba(0, 0, 0, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    overflow: 'hidden',
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.42,
    shadowRadius: 12,
    elevation: 8,
  },
  primaryOrderBtnWallet: {
    backgroundColor: '#16a34a',
    borderColor: '#4ade80',
    borderTopColor: 'rgba(255, 255, 255, 0.5)',
    shadowColor: '#16a34a',
  },
  primaryOrderBtnDisabled: {
    backgroundColor: '#94a3b8',
    borderColor: '#cbd5e1',
    borderTopColor: '#e2e8f0',
    shadowOpacity: 0,
    elevation: 0,
  },
  btnShimmerSheen: {
    position: 'absolute',
    top: -30,
    bottom: -30,
    width: 60,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    zIndex: 1,
  },
  orderBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    zIndex: 2,
  },
  orderBtnIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderBtnContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  primaryOrderBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  primaryOrderBtnSub: {
    color: 'rgba(255, 255, 255, 0.95)',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1.5,
    letterSpacing: 0.2,
  },
  orderBtnArrowPill: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderBtnArrowIcon: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
  },
  primaryOrderBtnLoadingActive: {
    height: 60,
    backgroundColor: '#ea580c',
    borderColor: '#fed7aa',
    borderWidth: 1.5,
    borderTopColor: 'rgba(255, 255, 255, 0.5)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.48,
    shadowRadius: 14,
    elevation: 10,
  },
  truckBtnLoadingContainer: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  truckBtnTrackRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    height: 29,
  },
  depotNodeContainer: {
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  depotAntennaWrap: {
    alignItems: 'center',
    height: 6,
    marginBottom: 1,
  },
  depotAntennaMast: {
    width: 1.5,
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: 0.5,
  },
  depotAntennaBeacon: {
    position: 'absolute',
    top: -1,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#fef08a',
  },
  depotBuildingBody: {
    width: 23,
    height: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 2,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    padding: 1.5,
    justifyContent: 'flex-end',
  },
  depotRoofGable: {
    position: 'absolute',
    top: -3,
    left: 2,
    right: 2,
    height: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  depotBaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 2,
  },
  depotBayShutter: {
    flex: 1,
    height: 5.5,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    borderRadius: 1,
  },
  depotBayShutterActive: {
    backgroundColor: '#86efac',
    opacity: 0.95,
  },
  storeNodeContainer: {
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeCanopyWrap: {
    width: 23,
    height: 4,
    flexDirection: 'row',
    borderRadius: 1,
    overflow: 'hidden',
    marginBottom: 1,
  },
  storeCanopySegment: {
    flex: 1,
    height: '100%',
  },
  storeFacade: {
    width: 23,
    height: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 2,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 1,
  },
  storeEntrancePortal: {
    width: 7.5,
    height: 6.5,
    backgroundColor: '#38bdf8',
    opacity: 0.9,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  pipelineNodeLabel: {
    fontSize: 7,
    fontWeight: '900',
    color: 'rgba(255, 255, 255, 0.95)',
    letterSpacing: 0.4,
    textAlign: 'center',
    width: 32,
    marginTop: 1,
  },
  truckBtnRoadway: {
    flex: 1,
    height: 24,
    marginHorizontal: 5,
    justifyContent: 'center',
    position: 'relative',
  },
  truckBtnTrackRail: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  truckBtnTrackRailCenterLine: {
    position: 'absolute',
    left: 4,
    right: 4,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  truckBtnWaypointsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  truckBtnWaypointDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
  },
  truckBtnAnimatedTruck: {
    position: 'absolute',
    left: 0,
    top: 4,
    zIndex: 10,
  },
  truckCompositeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  truckThrusterTail: {
    alignItems: 'flex-end',
    marginRight: 2,
  },
  truckThrusterLineUpper: {
    width: 8,
    height: 1.5,
    borderRadius: 0.75,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    marginBottom: 2,
  },
  truckThrusterLineLower: {
    width: 5,
    height: 1.5,
    borderRadius: 0.75,
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
  },
  truckBodyCluster: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    position: 'relative',
    height: 16,
  },
  truckCargoBox: {
    width: 16,
    height: 11,
    backgroundColor: '#ffffff',
    borderRadius: 2,
    borderWidth: 0.75,
    borderColor: 'rgba(0, 0, 0, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 1,
  },
  truckCargoDoorSeam: {
    position: 'absolute',
    right: 2.5,
    top: 1,
    bottom: 1,
    width: 0.75,
    backgroundColor: '#cbd5e1',
  },
  truckCargoEmblemDot: {
    width: 2.5,
    height: 2.5,
    borderRadius: 1.25,
    backgroundColor: '#ea580c',
  },
  truckCabinBox: {
    width: 8.5,
    height: 8.5,
    backgroundColor: '#f1f5f9',
    borderTopRightRadius: 2.5,
    borderBottomRightRadius: 1,
    borderWidth: 0.75,
    borderColor: 'rgba(0, 0, 0, 0.15)',
    marginLeft: 0.5,
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    padding: 1,
  },
  truckCabinWindshield: {
    width: 4.5,
    height: 3.5,
    backgroundColor: '#38bdf8',
    borderTopRightRadius: 1.5,
    borderBottomLeftRadius: 1,
  },
  truckCabinHeadlight: {
    position: 'absolute',
    right: 0.5,
    bottom: 1,
    width: 2,
    height: 1.5,
    borderRadius: 0.75,
    backgroundColor: '#fef08a',
  },
  truckWheelsTrack: {
    position: 'absolute',
    bottom: -2,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 1.5,
  },
  truckWheelTire: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.5,
    borderColor: '#cbd5e1',
  },
  truckWheelRear: {
    marginLeft: 1,
  },
  truckWheelFront: {
    marginRight: 0.5,
  },
  truckWheelHub: {
    width: 1.6,
    height: 1.6,
    borderRadius: 0.8,
    backgroundColor: '#e2e8f0',
  },
  truckBtnStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 4,
    marginTop: 2,
  },
  radarBeaconContainer: {
    width: 12,
    height: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radarBeaconWave: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#86efac',
  },
  radarBeaconCore: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#4ade80',
    shadowColor: '#4ade80',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 3,
  },
  truckBtnStatusText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.25,
    flex: 1,
    marginHorizontal: 6,
  },
  pipelinePillBadge: {
    backgroundColor: 'rgba(0, 0, 0, 0.24)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  pipelinePillDot: {
    width: 3.5,
    height: 3.5,
    borderRadius: 1.75,
    backgroundColor: '#86efac',
  },
  pipelinePillText: {
    fontSize: 8,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 0.4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  stockModalContent: {
    width: '100%',
    maxHeight: '80%',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
  },
  stockModalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 16,
  },
  stockModalIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stockModalTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
  },
  stockModalSubtitle: {
    fontSize: 12,
    color: '#64748b',
    lineHeight: 16,
    marginTop: 2,
  },
  stockIssuesList: {
    maxHeight: 260,
    marginBottom: 16,
  },
  issueCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
  },
  issueCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  issueProductName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0f172a',
    flex: 1,
  },
  issueStatusTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginLeft: 8,
  },
  issueStatusText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  issueQtyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  issueQtyLabel: {
    fontSize: 12,
    color: '#475569',
  },
  issueHelpText: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 4,
    lineHeight: 15,
  },
  stockModalActions: {
    gap: 8,
  },
  modalCartBtn: {
    height: 46,
    borderRadius: 12,
    backgroundColor: '#ea580c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCartBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
  modalCloseBtn: {
    height: 42,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseBtnText: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '700',
  },
  // Item Thumbnail in list
  itemImageWrapper: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  itemProductImage: {
    width: 44,
    height: 44,
  },
  itemImageZoomIconBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 8,
    paddingHorizontal: 2.5,
    paddingVertical: 1,
  },

  // Product Details Modal
  detailModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  detailModalContainer: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    paddingTop: 8,
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 20,
  },
  modalCircularCloseBtn: {
    position: 'absolute',
    top: 14,
    right: 16,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  modalCircularCloseText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#475569',
  },
  modalHeroImageCard: {
    width: '100%',
    height: 190,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#fed7aa',
    backgroundColor: '#fffaf5',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    marginBottom: 16,
  },
  modalHeroImage: {
    width: '100%',
    height: '100%',
  },
  thumbnailWrapper: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  thumbnailBox: {
    width: 52,
    height: 52,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#38bdf8',
    backgroundColor: '#f8fafc',
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnailImage: {
    width: '100%',
    height: '100%',
  },
  modalCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  modalBrandBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  modalBrandBadgeText: {
    color: '#334155',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  modalCategoryDot: {
    color: '#cbd5e1',
    fontWeight: '800',
  },
  modalCategoryName: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  modalStockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginLeft: 'auto',
  },
  modalStockDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16a34a',
    marginRight: 4,
  },
  modalStockPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#166534',
    letterSpacing: 0.3,
  },
  modalProductTitle: {
    fontSize: 24,
    fontWeight: '900',
    lineHeight: 30,
    marginBottom: 4,
  },
  modalDescriptionText: {
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 4,
    marginBottom: 8,
  },
  modalDivider: {
    height: 1,
    marginVertical: 8,
  },
  modalPriceGridCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    marginBottom: 16,
  },
  modalPriceCol: {
    alignItems: 'center',
    flex: 1,
  },
  modalPriceLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  modalPriceVal: {
    fontSize: 16,
    fontWeight: '900',
  },
  modalPriceSub: {
    fontSize: 10,
    color: '#94a3b8',
    marginTop: 1,
  },
  modalPriceDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#e2e8f0',
  },
  modalOrderSummaryCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ffedd5',
    backgroundColor: '#fff7ed',
    marginBottom: 14,
  },
  modalOrderSummaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modalOrderSummaryTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  modalOrderQtyBadge: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 12,
  },
  modalOrderQtyText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  modalOrderDetailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  modalOrderLabel: {
    fontSize: 12,
  },
  modalOrderVal: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  modalOrderTotalLabel: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  modalOrderTotalVal: {
    fontSize: 16,
    fontWeight: '900',
  },
  modalSlabCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    backgroundColor: '#f0fdf4',
    marginBottom: 14,
  },
  modalSlabTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  modalSlabRule: {
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 16,
  },
  modalDoneBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: '#ea580c',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  modalDoneBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  orderSuccessBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  orderSuccessContainer: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '92%',
    paddingBottom: Platform.OS === 'ios' ? 24 : 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 20,
  },
  orderSuccessDragZone: {
    width: '100%',
    paddingTop: 12,
    paddingBottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderSuccessDragHandle: {
    width: 48,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#cbd5e1',
    alignSelf: 'center',
  },
  orderSuccessScrollView: {
    width: '100%',
  },
  orderSuccessScrollContent: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 28,
    gap: 16,
  },
  // Layer 2 & 3: Ambient Stars, Sparkles & Soft Glow
  sparkleBackgroundContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    zIndex: 0,
  },
  ambientGlowHaloOuter: {
    position: 'absolute',
    top: 15,
    alignSelf: 'center',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(16, 185, 129, 0.07)',
  },
  ambientGlowHaloInner: {
    position: 'absolute',
    top: 45,
    alignSelf: 'center',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(245, 158, 11, 0.05)',
  },
  ambientParticleItem: {
    position: 'absolute',
  },
  // Layer 4: Checkmark Sparkle Burst & Ripple
  sparkleBurstCenterWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    position: 'relative',
    width: 100,
    height: 100,
  },
  sparkleCheckTouchTarget: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  radialSparkleWrap: {
    position: 'absolute',
    zIndex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    width: 32,
    height: 32,
  },
  sparkleCheckRippleRing: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: '#34d399',
    backgroundColor: 'rgba(52, 211, 153, 0.15)',
    zIndex: 0,
  },
  orderSuccessHero: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  successCheckOuterRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#ecfdf5',
    borderWidth: 2,
    borderColor: '#a7f3d0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successCheckCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#10b981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  successCheckIcon: {
    color: '#ffffff',
    fontSize: 30,
    fontWeight: '900',
  },
  orderSuccessTitle: {
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    color: '#0f172a',
    marginBottom: 6,
  },
  orderSuccessSubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    color: '#64748b',
    paddingHorizontal: 12,
  },
  orderSuccessIdHighlight: {
    color: '#2563eb',
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  orderSuccessBadgesRow: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  badgeTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#edf2f7',
  },
  badgeSectionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 0.8,
  },
  badgeOrderNumText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#1e40af',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    letterSpacing: 0.5,
  },
  badgePillGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  orderStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusPillPaid: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  statusPillPaidText: {
    color: '#059669',
  },
  statusPillPending: {
    backgroundColor: '#fff7ed',
    borderColor: '#fed7aa',
  },
  statusPillPendingText: {
    color: '#ea580c',
  },
  orderStatusPillText: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  orderDeliveryPill: {
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
  },
  orderDeliveryPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284c7',
  },
  // Clean, High-Trust Light Blue Receipt Card
  receiptActionCardLight: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#f0f7ff',
    borderWidth: 1.5,
    borderColor: '#bfdbfe',
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  receiptActionCard: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#f0f7ff',
    borderWidth: 1.5,
    borderColor: '#bfdbfe',
  },
  receiptActionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  receiptIconBoxLight: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#dbeafe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#dbeafe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptActionTitleLight: {
    color: '#1e3a8a',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 3,
  },
  receiptActionTitle: {
    color: '#1e3a8a',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 3,
  },
  receiptActionSubLight: {
    color: '#475569',
    fontSize: 11.5,
    lineHeight: 16,
  },
  receiptActionSub: {
    color: '#475569',
    fontSize: 11.5,
    lineHeight: 16,
  },
  receiptPrintBtnLight: {
    backgroundColor: '#2563eb',
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  receiptPrintBtn: {
    backgroundColor: '#2563eb',
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptPrintBtnTextLight: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  receiptPrintBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  // Crisp White Section Box
  sectionBoxLight: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  sectionBox: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionHeaderIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 7,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeaderTitleLight: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1e293b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sectionHeaderTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1e293b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  // Balanced Detail Rows with Proper Spacing
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  detailRowLabel: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '500',
    color: '#64748b',
    marginRight: 12,
  },
  detailRowVal: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'right',
  },
  codeSnippetBoxLight: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  codeSnippetBox: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  codeSnippetTextLight: {
    fontSize: 11.5,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    color: '#0284c7',
  },
  codeSnippetText: {
    fontSize: 11.5,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    color: '#0284c7',
  },
  // Product List
  successProductRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  successProductImgWrap: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  successProductImg: {
    width: 44,
    height: 44,
  },
  successProductNameLight: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 3,
  },
  successProductName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 3,
  },
  successProductMetaLight: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#64748b',
  },
  successProductMeta: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#64748b',
  },
  successSlabChipLight: {
    alignSelf: 'flex-start',
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    marginTop: 4,
  },
  successSlabChip: {
    alignSelf: 'flex-start',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    marginTop: 4,
  },
  successSlabChipTextLight: {
    color: '#059669',
    fontSize: 10,
    fontWeight: '700',
  },
  successSlabChipText: {
    color: '#059669',
    fontSize: 10,
    fontWeight: '700',
  },
  successProductPriceStrike: {
    fontSize: 11,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
  },
  successProductFinalPriceLight: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  successProductFinalPrice: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  // Address
  addressRecipientNameLight: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 2,
  },
  addressRecipientName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 2,
  },
  addressPhoneTextLight: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#2563eb',
    marginBottom: 6,
  },
  addressPhoneText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#2563eb',
    marginBottom: 6,
  },
  addressBodyTextLight: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 18,
  },
  addressBodyText: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 18,
  },
  etaCalloutBoxLight: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  etaCalloutBox: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  etaCalloutTextLight: {
    color: '#1e40af',
    fontSize: 11.5,
    fontWeight: '700',
  },
  etaCalloutText: {
    color: '#1e40af',
    fontSize: 11.5,
    fontWeight: '700',
  },
  // Financial Ledger
  ledgerTotalRowLight: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    marginTop: 6,
    borderTopWidth: 1.5,
    borderTopColor: '#e2e8f0',
  },
  ledgerTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    marginTop: 6,
    borderTopWidth: 1.5,
    borderTopColor: '#e2e8f0',
  },
  ledgerTotalLabelLight: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  ledgerTotalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  ledgerTotalValLight: {
    fontSize: 20,
    fontWeight: '900',
    color: '#16a34a',
  },
  ledgerTotalVal: {
    fontSize: 20,
    fontWeight: '900',
    color: '#16a34a',
  },
  // Bottom Buttons
  successActionsContainer: {
    marginTop: 4,
    gap: 10,
  },
  successTrackBtnLight: {
    backgroundColor: '#ea580c',
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  successTrackBtn: {
    backgroundColor: '#ea580c',
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTrackBtnTextLight: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  successTrackBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  successSecondaryActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  successSecondaryBtnLight: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successSecondaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successSecondaryBtnTextLight: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
  },
  successSecondaryBtnText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
  },
  successSecondaryBtnOutline: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#ea580c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successSecondaryBtnOutlineText: {
    color: '#ea580c',
    fontSize: 13,
    fontWeight: '700',
  },
});
