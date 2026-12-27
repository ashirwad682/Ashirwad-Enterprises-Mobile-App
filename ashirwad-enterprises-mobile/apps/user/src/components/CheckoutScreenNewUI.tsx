import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Image,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
  useWindowDimensions,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAndroidSystemInsets } from '../utils/responsive';
import {
  formatCurrency,
  formatSlabRuleText,
  isOfferEligibleForUser,
  isOfferPremiumOnly,
} from '@ashirwad/utils';

const DEFAULT_PRODUCT_IMAGE =
  'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60';

export interface CheckoutScreenNewUIProps {
  // User & Territory
  cleanName: string;
  userPhone?: string;
  isPremium: boolean;
  effectiveUser: any;
  isBihar: boolean;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  district: string;

  // Express & Shipping
  shippingMethod: 'standard' | 'express' | 'pickup_drive' | null;
  onSelectShippingMethod: (method: 'standard' | 'express' | 'pickup_drive') => void;
  expressServiceable: boolean | null;
  expressCheckLoading: boolean;
  expressCheckMessage: string;
  estimatedDeliveryLabel: string;

  // Stock Reservation Lock
  activeLockId: string | null;
  lockSecondsLeft: number;
  formattedLockTime: string;

  // Wallet & Payment
  walletBalance: number;
  useWallet: boolean;
  onToggleUseWallet: () => void;
  walletDeduction: number;
  remainingPayable: number;
  isFullyPaidByWallet: boolean;
  isPartiallyPaidByWallet: boolean;
  paymentMethod: 'cod' | 'online' | null;
  onSelectPaymentMethod: (method: 'cod' | 'online') => void;
  codAcknowledged: boolean;
  onToggleCodAcknowledged: () => void;

  // Items & Offers
  resolvedItems: any[];
  onSelectProductDetail: (item: any) => void;
  effectiveAdminOffer: any;
  adminOfferSavings: number;
  eligibleItemsCount: number;

  // Coupon
  coupon: string;
  onChangeCoupon: (code: string) => void;
  couponDiscount: number;
  couponDetails: any;
  couponFeedback: { type: 'success' | 'error'; message: string } | null;
  applyingCoupon: boolean;
  onApplyCoupon: () => void;
  onRemoveCoupon: () => void;

  // Pricing Summary
  rawSubtotal: number;
  totalSlabSavings: number;
  shippingFee: number;
  gstAmount: number;
  orderTotal: number;

  // Action State
  isFormComplete: boolean;
  isButtonLoading: boolean;
  checkingStock: boolean;
  paymentProcessing: boolean;
  validationStatusText: string;
  onPlaceOrder: () => void;

  // Delivery Pin
  deliveryLatitude?: number | null;
  deliveryLongitude?: number | null;

  // Verification / Approval Gate
  canOrder?: boolean;
  refreshingVerification?: boolean;
  onRefreshVerification?: () => void;
  onOpenProfile?: () => void;
}

export const CheckoutScreenNewUI: React.FC<CheckoutScreenNewUIProps> = ({
  cleanName,
  userPhone,
  isPremium,
  effectiveUser,
  isBihar,
  addressLine,
  city,
  state,
  pincode,
  district,
  shippingMethod,
  onSelectShippingMethod,
  expressServiceable,
  expressCheckLoading,
  expressCheckMessage,
  estimatedDeliveryLabel,
  activeLockId,
  lockSecondsLeft,
  formattedLockTime,
  walletBalance,
  useWallet,
  onToggleUseWallet,
  walletDeduction,
  remainingPayable,
  isFullyPaidByWallet,
  isPartiallyPaidByWallet,
  paymentMethod,
  onSelectPaymentMethod,
  codAcknowledged,
  onToggleCodAcknowledged,
  resolvedItems,
  onSelectProductDetail,
  effectiveAdminOffer,
  adminOfferSavings,
  eligibleItemsCount,
  coupon,
  onChangeCoupon,
  couponDiscount,
  couponDetails,
  couponFeedback,
  applyingCoupon,
  onApplyCoupon,
  onRemoveCoupon,
  rawSubtotal,
  totalSlabSavings,
  shippingFee,
  gstAmount,
  orderTotal,
  isFormComplete,
  isButtonLoading,
  checkingStock,
  paymentProcessing,
  validationStatusText,
  onPlaceOrder,
  deliveryLatitude,
  deliveryLongitude,
  canOrder = true,
  refreshingVerification = false,
  onRefreshVerification,
  onOpenProfile,
}) => {
  const { isDark } = useTheme();
  const { width } = useWindowDimensions();
  const androidInsets = useAndroidSystemInsets();
  const isAndroid = Platform.OS === 'android';
  const isCompact = width < 380;

  const [itemsExpanded, setItemsExpanded] = useState(true);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const couponCardYRef = useRef<number>(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setIsKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setIsKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const surface = isDark ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.94)';
  const surfaceSoft = isDark ? 'rgba(30, 41, 59, 0.72)' : '#f8fafc';
  const borderCol = isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(203, 213, 225, 0.75)';
  const inkPrimary = isDark ? '#f8fafc' : '#0f172a';
  const inkMuted = isDark ? '#94a3b8' : '#64748b';
  const accentBlue = '#004b93';
  const accentGreen = '#15803d';
  const accentOrange = '#ea580c';

  const totalDiscounts = totalSlabSavings + adminOfferSavings + couponDiscount;
  const deliveryReady = Boolean(shippingMethod && (isBihar || shippingMethod === 'pickup_drive'));
  const paymentReady = Boolean(
    isFullyPaidByWallet || (paymentMethod && (paymentMethod !== 'cod' || codAcknowledged))
  );
  const totalUnitQty = resolvedItems.reduce((sum, i) => sum + Number(i.qty || 1), 0);

  if (canOrder === false) {
    return (
      <View style={[styles.root, styles.blockedRoot]}>
        <View
          style={[
            styles.blockedCard,
            {
              backgroundColor: surface,
              borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#fde68a',
            },
          ]}
        >
          <View
            style={[
              styles.blockedIconBox,
              {
                backgroundColor: isDark ? 'rgba(245, 158, 11, 0.16)' : '#fffbeb',
                borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#fcd34d',
              },
            ]}
          >
            <Text style={{ fontSize: 30 }}>⏳</Text>
          </View>

          <View
            style={[
              styles.blockedBadge,
              {
                backgroundColor: isDark ? 'rgba(245, 158, 11, 0.18)' : '#fef3c7',
                borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#fde68a',
              },
            ]}
          >
            <Text style={[styles.blockedBadgeText, { color: isDark ? '#fbbf24' : '#b45309' }]}>
              AWAITING VERIFICATION • PENDING APPROVAL
            </Text>
          </View>

          <Text style={[styles.blockedTitle, { color: inkPrimary }]}>
            Ordering temporarily unavailable
          </Text>
          <Text style={[styles.blockedDesc, { color: inkMuted }]}>
            Once your profile is verified by the Authorized Ashirwad Enterprises team, you will be able to place orders and access checkout from this dashboard. You will receive an email confirmation once approved.
          </Text>

          <View style={styles.blockedActions}>
            {onRefreshVerification && (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={onRefreshVerification}
                disabled={refreshingVerification}
                style={styles.blockedPrimaryBtn}
              >
                {refreshingVerification ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.blockedPrimaryText}>↻ Check Approval Status</Text>
                )}
              </TouchableOpacity>
            )}
            {onOpenProfile && (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={onOpenProfile}
                style={[
                  styles.blockedSecondaryBtn,
                  {
                    backgroundColor: surfaceSoft,
                    borderColor: borderCol,
                  },
                ]}
              >
                <Text style={[styles.blockedSecondaryText, { color: inkPrimary }]}>
                  View Profile & KYC ›
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 92 : 0}
    >
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isKeyboardVisible && { paddingBottom: 44 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* ─── Compact Step Readiness Bar ─── */}
        <View style={[styles.stepperCard, { backgroundColor: surface, borderColor: borderCol }]}>
          <View style={styles.stepItem}>
            <View style={[styles.stepDot, deliveryReady ? styles.stepDotDone : styles.stepDotActive]}>
              <Text style={styles.stepDotText}>{deliveryReady ? '✓' : '1'}</Text>
            </View>
            <Text style={[styles.stepLabel, { color: deliveryReady ? accentGreen : inkPrimary }]}>
              Delivery
            </Text>
          </View>

          <View style={[styles.stepConnector, { backgroundColor: deliveryReady ? '#22c55e' : borderCol }]} />

          <View style={styles.stepItem}>
            <View
              style={[
                styles.stepDot,
                paymentReady ? styles.stepDotDone : deliveryReady ? styles.stepDotActive : styles.stepDotPending,
              ]}
            >
              <Text style={[styles.stepDotText, !paymentReady && !deliveryReady && { color: inkMuted }]}>
                {paymentReady ? '✓' : '2'}
              </Text>
            </View>
            <Text style={[styles.stepLabel, { color: paymentReady ? accentGreen : inkPrimary }]}>
              Payment
            </Text>
          </View>

          <View style={[styles.stepConnector, { backgroundColor: isFormComplete ? '#22c55e' : borderCol }]} />

          <View style={styles.stepItem}>
            <View style={[styles.stepDot, isFormComplete ? styles.stepDotDone : styles.stepDotPending]}>
              <Text style={[styles.stepDotText, !isFormComplete && { color: inkMuted }]}>
                {isFormComplete ? '✓' : '3'}
              </Text>
            </View>
            <Text style={[styles.stepLabel, { color: isFormComplete ? accentGreen : inkMuted }]}>
              Confirm
            </Text>
          </View>
        </View>

        {/* ─── Live 2-Minute Stock Lock Banner ─── */}
        {Boolean(activeLockId && lockSecondsLeft > 0) && (
          <View style={[styles.lockBanner, { borderColor: isDark ? '#b45309' : '#fed7aa' }]}>
            <View style={styles.lockLeft}>
              <Text style={{ fontSize: 16 }}>🔒</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.lockTitle}>Inventory Hold Active</Text>
                <Text style={styles.lockSub} numberOfLines={1}>
                  Stock locked exclusively during checkout
                </Text>
              </View>
            </View>
            <View style={styles.lockPill}>
              <Text style={styles.lockTimer}>{formattedLockTime}</Text>
            </View>
          </View>
        )}

        {/* ─── 1. Compact Address & Region Card ─── */}
        <View style={[styles.card, { backgroundColor: surface, borderColor: borderCol }]}>
          <View style={styles.cardTopRow}>
            <View style={styles.cardTitleWrap}>
              <View style={[styles.iconBadge, { backgroundColor: isDark ? '#1e3a8a' : '#eff6ff' }]}>
                <Text style={{ fontSize: 14 }}>{shippingMethod === 'pickup_drive' ? '🏬' : '📍'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: inkPrimary }]}>
                  {shippingMethod === 'pickup_drive' ? 'Patna Central Depot Pickup' : cleanName || 'Partner Store'}
                </Text>
                <Text style={[styles.cardSub, { color: inkMuted }]} numberOfLines={2}>
                  {shippingMethod === 'pickup_drive'
                    ? 'Self-pickup directly from Ashirwad Central Warehouse (Zero freight)'
                    : `${addressLine}, ${city}, ${state} - ${pincode}`}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.statusBadge,
                !isBihar && shippingMethod !== 'pickup_drive'
                  ? { backgroundColor: '#fee2e2' }
                  : shippingMethod === 'express' && expressServiceable
                    ? { backgroundColor: '#dcfce7' }
                    : { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  !isBihar && shippingMethod !== 'pickup_drive'
                    ? { color: '#dc2626' }
                    : shippingMethod === 'express' && expressServiceable
                      ? { color: '#166534' }
                      : { color: isDark ? '#cbd5e1' : '#475569' },
                ]}
              >
                {shippingMethod === 'pickup_drive'
                  ? 'DEPOT READY'
                  : !isBihar
                    ? 'OUT OF BIHAR'
                    : expressCheckLoading
                      ? 'CHECKING...'
                      : shippingMethod === 'express' && expressServiceable
                        ? '⚡ 24H READY'
                        : 'BIHAR ACTIVE'}
              </Text>
            </View>
          </View>

          {shippingMethod !== 'pickup_drive' && (
            <View style={[styles.addressMetaBar, { backgroundColor: surfaceSoft, borderColor: borderCol }]}>
              <Text style={[styles.addressPhone, { color: inkPrimary }]}>
                {userPhone ? (userPhone.startsWith('+91') ? userPhone : `+91 ${userPhone}`) : 'Registered Partner'}
              </Text>
              <Text style={[styles.addressDot, { color: inkMuted }]}>•</Text>
              <Text style={[styles.addressServiceNote, { color: !isBihar ? '#dc2626' : inkMuted }]} numberOfLines={1}>
                {expressCheckLoading
                  ? 'Verifying express hub...'
                  : !isBihar
                    ? 'Deliveries currently limited to Bihar (use Self-Pickup)'
                    : expressServiceable
                      ? `Express eligible in ${district || city}`
                      : expressCheckMessage || 'Standard 3–5 day route active'}
              </Text>
            </View>
          )}
          {shippingMethod !== 'pickup_drive' && Boolean(deliveryLatitude && deliveryLongitude) && (
            <View style={{ marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#047857' }}>
                📍 Doorstep Pin Linked: {Number(deliveryLatitude).toFixed(5)}, {Number(deliveryLongitude).toFixed(5)}
              </Text>
            </View>
          )}
        </View>

        {/* ─── 2. Fast 3-Column Delivery Speed Selector ─── */}
        <View style={[styles.card, { backgroundColor: surface, borderColor: borderCol }]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: inkPrimary }]}>Delivery Speed</Text>
            <View style={[styles.estPill, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }]}>
              <Text
            style={[styles.estPillText, isAndroid && isCompact && { fontSize: 10 }, { color: inkPrimary }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
          >
            Est: {estimatedDeliveryLabel}
          </Text>
            </View>
          </View>

          <View style={styles.speedGrid}>
            {/* Standard */}
            <TouchableOpacity
              onPress={() => isBihar && onSelectShippingMethod('standard')}
              disabled={!isBihar}
              activeOpacity={0.82}
              style={[
                styles.speedTile,
                {
                  backgroundColor:
                    shippingMethod === 'standard'
                      ? isDark
                        ? 'rgba(0, 75, 147, 0.25)'
                        : '#eff6ff'
                      : surfaceSoft,
                  borderColor: shippingMethod === 'standard' ? accentBlue : borderCol,
                },
                !isBihar && styles.tileDisabled,
              ]}
            >
              <View style={styles.speedTileTop}>
                <Text style={{ fontSize: 15 }}>🚚</Text>
                <View style={[styles.miniRadio, shippingMethod === 'standard' && styles.miniRadioActive]}>
                  {shippingMethod === 'standard' && <View style={styles.miniRadioDot} />}
                </View>
              </View>
              <Text
                style={[styles.speedTitle, isAndroid && isCompact && { fontSize: 11.5 }, { color: inkPrimary }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
              >
                Standard
              </Text>
              <Text style={[styles.speedMeta, { color: inkMuted }]} numberOfLines={1}>
                3–5 Days
              </Text>
              <Text style={[styles.speedPrice, { color: accentGreen }]}>FREE</Text>
            </TouchableOpacity>

            {/* Express */}
            <TouchableOpacity
              onPress={() => isBihar && expressServiceable && onSelectShippingMethod('express')}
              disabled={!isBihar || !expressServiceable}
              activeOpacity={0.82}
              style={[
                styles.speedTile,
                {
                  backgroundColor:
                    shippingMethod === 'express'
                      ? isDark
                        ? 'rgba(234, 88, 12, 0.2)'
                        : '#fff7ed'
                      : surfaceSoft,
                  borderColor: shippingMethod === 'express' ? accentOrange : borderCol,
                },
                (!isBihar || !expressServiceable) && styles.tileDisabled,
              ]}
            >
              <View style={styles.speedTileTop}>
                <Text style={{ fontSize: 15 }}>⚡</Text>
                <View
                  style={[
                    styles.miniRadio,
                    shippingMethod === 'express' && { borderColor: accentOrange, backgroundColor: accentOrange },
                  ]}
                >
                  {shippingMethod === 'express' && <View style={styles.miniRadioDot} />}
                </View>
              </View>
              <Text
                style={[styles.speedTitle, isAndroid && isCompact && { fontSize: 11.5 }, { color: inkPrimary }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
              >
                Express 24H
              </Text>
              <Text
                style={[
                  styles.speedMeta,
                  { color: expressCheckLoading ? inkMuted : expressServiceable ? accentGreen : '#dc2626' },
                ]}
                numberOfLines={1}
              >
                {expressCheckLoading ? 'Checking' : expressServiceable ? 'Next-Day' : 'Unavailable'}
              </Text>
              <Text style={[styles.speedPrice, { color: isPremium ? accentGreen : inkPrimary }]} numberOfLines={1}>
                {isPremium ? 'FREE VIP' : '₹500'}
              </Text>
            </TouchableOpacity>

            {/* Self Pickup */}
            <TouchableOpacity
              onPress={() => isBihar && onSelectShippingMethod('pickup_drive')}
              disabled={!isBihar}
              activeOpacity={0.82}
              style={[
                styles.speedTile,
                {
                  backgroundColor:
                    shippingMethod === 'pickup_drive'
                      ? isDark
                        ? 'rgba(0, 75, 147, 0.25)'
                        : '#eff6ff'
                      : surfaceSoft,
                  borderColor: shippingMethod === 'pickup_drive' ? accentBlue : borderCol,
                },
                !isBihar && styles.tileDisabled,
              ]}
            >
              <View style={styles.speedTileTop}>
                <Text style={{ fontSize: 15 }}>🏬</Text>
                <View style={[styles.miniRadio, shippingMethod === 'pickup_drive' && styles.miniRadioActive]}>
                  {shippingMethod === 'pickup_drive' && <View style={styles.miniRadioDot} />}
                </View>
              </View>
              <Text
                style={[styles.speedTitle, isAndroid && isCompact && { fontSize: 11.5 }, { color: inkPrimary }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
              >
                Self Pickup
              </Text>
              <Text style={[styles.speedMeta, { color: inkMuted }]} numberOfLines={1}>
                Patna Hub
              </Text>
              <Text style={[styles.speedPrice, { color: accentGreen }]}>FREE</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ─── 3. Wallet & Payment Method Deck ─── */}
        <View style={[styles.card, { backgroundColor: surface, borderColor: borderCol }]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: inkPrimary }]}>Payment & Wallet</Text>
            <View style={styles.shieldPill}>
              <Text style={styles.shieldText}>🛡️ 256-BIT SECURE</Text>
            </View>
          </View>

          {walletBalance > 0 && (
            <TouchableOpacity
              onPress={onToggleUseWallet}
              activeOpacity={0.84}
              style={[
                styles.walletStrip,
                {
                  backgroundColor: useWallet
                    ? isDark
                      ? 'rgba(22, 163, 74, 0.16)'
                      : '#f0fdf4'
                    : surfaceSoft,
                  borderColor: useWallet ? '#22c55e' : borderCol,
                },
              ]}
            >
              <View style={styles.walletStripLeft}>
                <View style={styles.walletChip}>
                  <Text style={{ fontSize: 15 }}>💰</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.walletTitle, { color: inkPrimary }]}>
                    Ashirwad Wallet ({formatCurrency(walletBalance)})
                  </Text>
                  <Text style={[styles.walletSub, { color: useWallet ? accentGreen : inkMuted }]}>
                    {useWallet
                      ? isFullyPaidByWallet
                        ? `Covers full order (${formatCurrency(orderTotal)})`
                        : `Applying ${formatCurrency(walletDeduction)} • Pay ${formatCurrency(remainingPayable)} below`
                      : 'Tap to deduct available balance from order'}
                  </Text>
                </View>
              </View>
              <View style={[styles.walletActionPill, useWallet && styles.walletActionPillActive]}>
                <Text style={[styles.walletActionText, useWallet && { color: '#ffffff' }]}>
                  {useWallet ? '✓ Applied' : 'Apply'}
                </Text>
              </View>
            </TouchableOpacity>
          )}

          {isFullyPaidByWallet ? (
            <View style={styles.fullWalletBox}>
              <Text style={styles.fullWalletTitle}>✓ Instant 1-Tap Wallet Settlement Ready</Text>
              <Text style={styles.fullWalletSub}>
                No gateway redirect needed. Order confirms immediately using wallet credit.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              <View style={[styles.paymentGrid, isCompact && { flexDirection: 'column' }]}>
                {/* Prepaid Online */}
                <TouchableOpacity
                  onPress={() => onSelectPaymentMethod('online')}
                  activeOpacity={0.84}
                  style={[
                    styles.paymentCard,
                    {
                      backgroundColor:
                        paymentMethod === 'online'
                          ? isDark
                            ? 'rgba(0, 75, 147, 0.25)'
                            : '#eff6ff'
                          : surfaceSoft,
                      borderColor: paymentMethod === 'online' ? accentBlue : borderCol,
                    },
                  ]}
                >
                  <View style={styles.paymentTopRow}>
                    <View style={styles.fastestPill}>
                      <Text style={styles.fastestText}>⚡ FASTEST</Text>
                    </View>
                    <View style={[styles.miniRadio, paymentMethod === 'online' && styles.miniRadioActive]}>
                      {paymentMethod === 'online' && <View style={styles.miniRadioDot} />}
                    </View>
                  </View>
                  <Text style={[styles.paymentName, { color: inkPrimary }]}>Online Pay</Text>
                  <Text style={[styles.paymentHint, { color: inkMuted }]}>
                    UPI, Cards, NetBanking • 2-min stock lock
                  </Text>
                  {isPartiallyPaidByWallet && (
                    <Text style={styles.paymentDueChip}>{formatCurrency(remainingPayable)} due</Text>
                  )}
                </TouchableOpacity>

                {/* Cash on Delivery */}
                <TouchableOpacity
                  onPress={() => onSelectPaymentMethod('cod')}
                  activeOpacity={0.84}
                  style={[
                    styles.paymentCard,
                    {
                      backgroundColor:
                        paymentMethod === 'cod'
                          ? isDark
                            ? 'rgba(0, 75, 147, 0.25)'
                            : '#eff6ff'
                          : surfaceSoft,
                      borderColor: paymentMethod === 'cod' ? accentBlue : borderCol,
                    },
                  ]}
                >
                  <View style={styles.paymentTopRow}>
                    <View style={styles.codTag}>
                      <Text style={styles.codTagText}>CASH</Text>
                    </View>
                    <View style={[styles.miniRadio, paymentMethod === 'cod' && styles.miniRadioActive]}>
                      {paymentMethod === 'cod' && <View style={styles.miniRadioDot} />}
                    </View>
                  </View>
                  <Text style={[styles.paymentName, { color: inkPrimary }]}>Cash on Delivery</Text>
                  <Text style={[styles.paymentHint, { color: inkMuted }]}>
                    Pay driver at your store upon arrival
                  </Text>
                </TouchableOpacity>
              </View>

              {paymentMethod === 'cod' && (
                <TouchableOpacity
                  onPress={onToggleCodAcknowledged}
                  activeOpacity={0.85}
                  style={[
                    styles.codAgreeBox,
                    {
                      backgroundColor: isDark ? 'rgba(217, 119, 6, 0.14)' : '#fffbeb',
                      borderColor: codAcknowledged ? '#16a34a' : '#f59e0b',
                    },
                  ]}
                >
                  <View style={[styles.checkbox, codAcknowledged && styles.checkboxActive]}>
                    {codAcknowledged && <Text style={styles.checkboxTick}>✓</Text>}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.codAgreeTitle, { color: isDark ? '#fde68a' : '#92400e' }]}>
                      Commercial COD Acceptance Policy
                    </Text>
                    <Text style={[styles.codAgreeSub, { color: isDark ? '#fef3c7' : '#78350f' }]}>
                      {isPartiallyPaidByWallet
                        ? `${formatCurrency(walletDeduction)} deducted from wallet now. I agree to pay remaining ${formatCurrency(remainingPayable)} in cash at delivery.`
                        : `I agree to accept this wholesale consignment and pay ${formatCurrency(remainingPayable)} upon delivery.`}
                    </Text>
                  </View>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* ─── 4. Promo & Coupon Quick Bar ─── */}
        <View
          onLayout={(e) => {
            couponCardYRef.current = e.nativeEvent.layout.y;
          }}
          style={[styles.card, { backgroundColor: surface, borderColor: borderCol }]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: inkPrimary }]}>
              Offers & Coupons
            </Text>
            {isKeyboardVisible && (
              <TouchableOpacity
                onPress={() => Keyboard.dismiss()}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={[styles.doneKbChip, { backgroundColor: surfaceSoft, borderColor: borderCol }]}
              >
                <Text style={[styles.doneKbText, { color: accentBlue }]}>Done</Text>
              </TouchableOpacity>
            )}
          </View>

          {Boolean(
            effectiveAdminOffer &&
              isOfferEligibleForUser(effectiveAdminOffer, effectiveUser) &&
              adminOfferSavings > 0
          ) && (
            <View style={styles.offerAppliedPill}>
              <Text style={{ fontSize: 15 }}>{isOfferPremiumOnly(effectiveAdminOffer) ? '👑' : '🏷️'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.offerTitle} numberOfLines={1}>
                  {effectiveAdminOffer?.title || 'Wholesale Promo'} Applied
                </Text>
                <Text style={styles.offerSub} numberOfLines={1}>
                  On {eligibleItemsCount} eligible non-slab {eligibleItemsCount === 1 ? 'item' : 'items'}
                </Text>
              </View>
              <Text style={styles.offerSave}>-{formatCurrency(adminOfferSavings)}</Text>
            </View>
          )}

          <View style={styles.couponRow}>
            <TextInput
              placeholder="ENTER PROMO CODE"
              placeholderTextColor={inkMuted}
              value={coupon}
              onChangeText={(t) => onChangeCoupon(t.toUpperCase())}
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="done"
              blurOnSubmit={true}
              onFocus={() => {
                setTimeout(() => {
                  scrollRef.current?.scrollTo({
                    y: Math.max(0, couponCardYRef.current - 18),
                    animated: true,
                  });
                }, 140);
              }}
              onSubmitEditing={() => {
                Keyboard.dismiss();
                if (coupon.trim() && !applyingCoupon) {
                  onApplyCoupon();
                }
              }}
              style={[
                styles.couponInput,
                {
                  backgroundColor: surfaceSoft,
                  borderColor: borderCol,
                  color: inkPrimary,
                },
              ]}
            />
            <TouchableOpacity
              onPress={() => {
                Keyboard.dismiss();
                onApplyCoupon();
              }}
              disabled={applyingCoupon || !coupon.trim()}
              activeOpacity={0.82}
              style={[
                styles.couponBtn,
                {
                  backgroundColor: !coupon.trim()
                    ? isDark
                      ? '#334155'
                      : '#cbd5e1'
                    : accentBlue,
                },
              ]}
            >
              {applyingCoupon ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.couponBtnText}>Apply</Text>
              )}
            </TouchableOpacity>
          </View>

          {couponFeedback && (
            <View
              style={[
                styles.couponAlert,
                {
                  backgroundColor:
                    couponFeedback.type === 'error'
                      ? isDark
                        ? 'rgba(239, 68, 68, 0.16)'
                        : '#fef2f2'
                      : isDark
                        ? 'rgba(34, 197, 94, 0.16)'
                        : '#f0fdf4',
                  borderColor: couponFeedback.type === 'error' ? '#fecaca' : '#bbf7d0',
                },
              ]}
            >
              <Text
                style={[
                  styles.couponAlertText,
                  { color: couponFeedback.type === 'error' ? '#dc2626' : '#15803d' },
                ]}
              >
                {couponFeedback.message}
              </Text>
              {couponDiscount > 0 && (
                <TouchableOpacity onPress={onRemoveCoupon} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={styles.couponRemove}>Remove</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* ─── 5. Order Items Review (Collapsible) ─── */}
        <View style={[styles.card, { backgroundColor: surface, borderColor: borderCol }]}>
          <TouchableOpacity
            onPress={() => setItemsExpanded((prev) => !prev)}
            activeOpacity={0.8}
            style={styles.itemsHeader}
          >
            <View>
              <Text style={[styles.sectionTitle, { color: inkPrimary }]}>
                Order Items ({resolvedItems.length} SKUs · {totalUnitQty} Units)
              </Text>
              <Text style={[styles.cardSub, { color: inkMuted }]}>
                Tap any product to inspect MRP & bulk slab
              </Text>
            </View>
            <View style={[styles.collapsePill, { backgroundColor: surfaceSoft, borderColor: borderCol }]}>
              <Text style={[styles.collapseText, { color: inkPrimary }]}>
                {itemsExpanded ? 'Hide ▲' : 'Show ▼'}
              </Text>
            </View>
          </TouchableOpacity>

          {itemsExpanded && (
            <View style={{ marginTop: 10, gap: 10 }}>
              {resolvedItems.map((item: any, idx: number) => (
                <TouchableOpacity
                  key={item.product_id || idx}
                  onPress={() => onSelectProductDetail(item)}
                  activeOpacity={0.82}
                  style={[styles.itemCard, { backgroundColor: surfaceSoft, borderColor: borderCol }]}
                >
                  <Image
                    source={{
                      uri:
                        item.image_url ||
                        item.image ||
                        item.product?.image_url ||
                        DEFAULT_PRODUCT_IMAGE,
                    }}
                    style={styles.itemThumb}
                    resizeMode="contain"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemName, { color: inkPrimary }]} numberOfLines={1}>
                      {item.product_name}
                    </Text>
                    <Text style={[styles.itemQtyLine, { color: inkMuted }]}>
                      {item.qty} × {formatCurrency(item.price)}
                      {item.mrp > 0 ? ` • MRP ₹${item.mrp}` : ''}
                    </Text>
                    {item.hasActiveSlab && (
                      <View style={styles.slabChip}>
                        <Text style={styles.slabChipText} numberOfLines={1}>
                          🎉 {item.slabRule || formatSlabRuleText(item.slab)} (-₹{Number(item.slabDiscount || 0).toLocaleString()})
                        </Text>
                      </View>
                    )}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    {item.hasActiveSlab && (
                      <Text style={styles.itemStrike}>₹{Number(item.rawTotal || 0).toLocaleString()}</Text>
                    )}
                    <Text style={[styles.itemTotal, { color: inkPrimary }]}>
                      ₹{Number(item.hasActiveSlab ? item.totalAfter : item.rawTotal).toLocaleString()}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* ─── 6. Transparent Bill Breakdown ─── */}
        <View style={[styles.card, { backgroundColor: surface, borderColor: borderCol }]}>
          <Text style={[styles.sectionTitle, { color: inkPrimary, marginBottom: 10 }]}>
            Bill Summary
          </Text>

          <View style={styles.billRow}>
            <Text style={[styles.billLabel, { color: inkMuted }]}>Gross Subtotal</Text>
            <Text style={[styles.billVal, { color: inkPrimary }]}>{formatCurrency(rawSubtotal)}</Text>
          </View>

          {totalSlabSavings > 0 && (
            <View style={styles.billRow}>
              <Text style={[styles.billLabel, { color: accentOrange }]}>Bulk Slab Discount</Text>
              <Text style={[styles.billVal, { color: accentOrange }]}>-{formatCurrency(totalSlabSavings)}</Text>
            </View>
          )}

          {adminOfferSavings > 0 && (
            <View style={styles.billRow}>
              <Text style={[styles.billLabel, { color: accentGreen }]}>Admin Promo Offer</Text>
              <Text style={[styles.billVal, { color: accentGreen }]}>-{formatCurrency(adminOfferSavings)}</Text>
            </View>
          )}

          {couponDiscount > 0 && (
            <View style={styles.billRow}>
              <Text style={[styles.billLabel, { color: '#7c3aed' }]}>
                Coupon ({couponDetails?.code || coupon})
              </Text>
              <Text style={[styles.billVal, { color: '#7c3aed' }]}>-{formatCurrency(couponDiscount)}</Text>
            </View>
          )}

          <View style={styles.billRow}>
            <Text style={[styles.billLabel, { color: inkMuted }]}>Delivery Charge</Text>
            <Text style={[styles.billVal, { color: shippingFee === 0 ? accentGreen : inkPrimary }]}>
              {shippingMethod === 'express' ? (isPremium ? 'FREE (VIP)' : '₹500.00') : 'FREE'}
            </Text>
          </View>

          <View style={styles.billRow}>
            <Text style={[styles.billLabel, { color: inkMuted }]}>GST (5% Wholesale Tax)</Text>
            <Text style={[styles.billVal, { color: inkPrimary }]}>{formatCurrency(gstAmount)}</Text>
          </View>

          {useWallet && walletDeduction > 0 && (
            <View style={styles.billRow}>
              <Text style={[styles.billLabel, { color: '#d97706' }]}>Wallet Applied</Text>
              <Text style={[styles.billVal, { color: '#d97706' }]}>-{formatCurrency(walletDeduction)}</Text>
            </View>
          )}

          {totalDiscounts > 0 && (
            <View style={styles.savingsBanner}>
              <Text style={styles.savingsBannerLabel}>Total Wholesale Savings</Text>
              <Text style={styles.savingsBannerVal}>-{formatCurrency(totalDiscounts)}</Text>
            </View>
          )}

          <View style={[styles.billDivider, { backgroundColor: borderCol }]} />

          <View style={styles.grandRow}>
            <View>
              <Text style={[styles.grandLabel, { color: inkPrimary }]}>
                {isFullyPaidByWallet
                  ? 'Net Payable Now'
                  : isPartiallyPaidByWallet
                    ? 'Remaining Payable'
                    : 'Total Payable'}
              </Text>
              <Text style={[styles.grandNote, { color: inkMuted }]}>
                Inclusive of discounts & 5% GST
              </Text>
            </View>
            <Text style={[styles.grandVal, { color: isFullyPaidByWallet ? accentGreen : accentBlue }]}>
              {formatCurrency(remainingPayable)}
            </Text>
          </View>
        </View>

        <View style={{ height: isAndroid ? 116 + androidInsets.bottom : 112 }} />
      </ScrollView>

      {/* ─── Fast Sticky Bottom Order Dock (hidden while keyboard is active so inputs stay unobstructed) ─── */}
      {!isKeyboardVisible && (
        <View
          style={[
            styles.bottomDock,
            isAndroid && {
              paddingBottom: Math.max(14, androidInsets.bottom + 10),
              gap: isCompact ? 8 : 12,
            },
            { backgroundColor: surface, borderTopColor: borderCol },
          ]}
        >
          <View style={[styles.dockLeft, isAndroid && { minWidth: isCompact ? 76 : 92, flexShrink: 1 }]}>
            <Text style={[styles.dockLabel, { color: inkMuted }]} numberOfLines={1}>
              {isFullyPaidByWallet ? 'WALLET PAID' : 'TO PAY'}
            </Text>
            <Text
              style={[styles.dockAmount, isAndroid && isCompact && { fontSize: 15.5 }, { color: inkPrimary }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {formatCurrency(remainingPayable)}
            </Text>
            {totalDiscounts > 0 && (
              <Text style={styles.dockSaved} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                Saved {formatCurrency(totalDiscounts)}
              </Text>
            )}
          </View>

          <TouchableOpacity
            onPress={onPlaceOrder}
            disabled={!isFormComplete || isButtonLoading}
            activeOpacity={0.9}
            style={[
              styles.ctaBtn,
              isAndroid && isCompact && { paddingHorizontal: 10 },
              isFullyPaidByWallet && { backgroundColor: '#15803d' },
              !isFormComplete && !isButtonLoading && { backgroundColor: isDark ? '#334155' : '#94a3b8' },
            ]}
          >
            {isButtonLoading ? (
              <View style={styles.ctaLoadingRow}>
                <ActivityIndicator size="small" color="#ffffff" />
                <Text style={styles.ctaLoadingText} numberOfLines={1}>
                  {checkingStock
                    ? 'Checking stock…'
                    : paymentProcessing
                      ? 'Locking 2-min hold…'
                      : validationStatusText || 'Placing order…'}
                </Text>
              </View>
            ) : (
              <View style={styles.ctaContentRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.ctaTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                    {isFullyPaidByWallet ? 'CONFIRM ORDER' : 'PLACE ORDER'}
                  </Text>
                  <Text style={styles.ctaSub} numberOfLines={1}>
                    {!isFormComplete
                      ? !shippingMethod
                        ? 'Select delivery speed'
                        : !isFullyPaidByWallet && !paymentMethod
                          ? 'Select payment method'
                          : 'Confirm details above'
                      : isFullyPaidByWallet
                        ? '100% Wallet • Instant'
                        : paymentMethod === 'online'
                          ? 'Razorpay Prepaid • 2-Min Hold'
                          : 'Cash on Delivery • Verified'}
                  </Text>
                </View>
                <View style={styles.ctaArrow}>
                  <Text style={styles.ctaArrowText}>→</Text>
                </View>
              </View>
            )}
          </TouchableOpacity>
        </View>
      )}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 10,
    gap: 12,
  },
  stepperCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: {
    backgroundColor: '#004b93',
  },
  stepDotDone: {
    backgroundColor: '#16a34a',
  },
  stepDotPending: {
    backgroundColor: 'rgba(148, 163, 184, 0.25)',
  },
  stepDotText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  stepLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  stepConnector: {
    flex: 1,
    height: 2,
    marginHorizontal: 8,
    borderRadius: 1,
  },
  lockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 10,
  },
  lockLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lockTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#9a3412',
  },
  lockSub: {
    fontSize: 11,
    color: '#c2410c',
    fontWeight: '500',
  },
  lockPill: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  lockTimer: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardTitleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 2,
  },
  cardSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  addressMetaBar: {
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addressPhone: {
    fontSize: 11,
    fontWeight: '700',
  },
  addressDot: {
    fontSize: 11,
  },
  addressServiceNote: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  estPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  estPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  speedGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  speedTile: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 10,
  },
  tileDisabled: {
    opacity: 0.48,
  },
  speedTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  speedTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  speedMeta: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
  speedPrice: {
    fontSize: 12,
    fontWeight: '900',
    marginTop: 5,
  },
  miniRadio: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniRadioActive: {
    borderColor: '#004b93',
    backgroundColor: '#004b93',
  },
  miniRadioDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#ffffff',
  },
  shieldPill: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  shieldText: {
    color: '#15803d',
    fontSize: 10,
    fontWeight: '800',
  },
  walletStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    marginBottom: 10,
    gap: 8,
  },
  walletStripLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  walletChip: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  walletSub: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  walletActionPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: 'rgba(0, 75, 147, 0.1)',
  },
  walletActionPillActive: {
    backgroundColor: '#16a34a',
  },
  walletActionText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#004b93',
  },
  fullWalletBox: {
    backgroundColor: '#ecfdf5',
    borderColor: '#86efac',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  fullWalletTitle: {
    color: '#166534',
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
  },
  fullWalletSub: {
    color: '#15803d',
    fontSize: 11,
    lineHeight: 15,
  },
  paymentGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  paymentCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 11,
  },
  paymentTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  fastestPill: {
    backgroundColor: '#dbeafe',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  fastestText: {
    color: '#1d4ed8',
    fontSize: 9,
    fontWeight: '900',
  },
  codTag: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  codTagText: {
    color: '#b45309',
    fontSize: 9,
    fontWeight: '900',
  },
  paymentName: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
  },
  paymentHint: {
    fontSize: 11,
    lineHeight: 14,
  },
  paymentDueChip: {
    marginTop: 5,
    fontSize: 11,
    fontWeight: '800',
    color: '#004b93',
  },
  codAgreeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 11,
    borderRadius: 12,
    borderWidth: 1.2,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#d97706',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    backgroundColor: '#ffffff',
  },
  checkboxActive: {
    backgroundColor: '#16a34a',
    borderColor: '#16a34a',
  },
  checkboxTick: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
  },
  codAgreeTitle: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 2,
  },
  codAgreeSub: {
    fontSize: 11,
    lineHeight: 15,
  },
  offerAppliedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
  },
  offerTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#166534',
  },
  offerSub: {
    fontSize: 10,
    color: '#15803d',
  },
  offerSave: {
    fontSize: 13,
    fontWeight: '900',
    color: '#15803d',
  },
  couponRow: {
    flexDirection: 'row',
    gap: 8,
  },
  couponInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  couponBtn: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  couponBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  couponAlert: {
    marginTop: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  couponAlertText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
  },
  couponRemove: {
    fontSize: 11,
    fontWeight: '800',
    color: '#dc2626',
  },
  itemsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  collapsePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  collapseText: {
    fontSize: 11,
    fontWeight: '700',
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  itemThumb: {
    width: 44,
    height: 44,
    borderRadius: 9,
    backgroundColor: '#ffffff',
  },
  itemName: {
    fontSize: 13,
    fontWeight: '700',
  },
  itemQtyLine: {
    fontSize: 11,
    marginTop: 2,
  },
  slabChip: {
    marginTop: 4,
    backgroundColor: '#fff7ed',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  slabChipText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#c2410c',
  },
  itemStrike: {
    fontSize: 11,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
  },
  itemTotal: {
    fontSize: 13,
    fontWeight: '800',
  },
  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  billLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  billVal: {
    fontSize: 12,
    fontWeight: '700',
  },
  savingsBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 4,
    marginBottom: 4,
  },
  savingsBannerLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#15803d',
  },
  savingsBannerVal: {
    fontSize: 13,
    fontWeight: '900',
    color: '#15803d',
  },
  billDivider: {
    height: 1,
    marginVertical: 9,
  },
  grandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  grandLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  grandNote: {
    fontSize: 10,
    marginTop: 1,
  },
  grandVal: {
    fontSize: 18,
    fontWeight: '900',
  },
  bottomDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#0f172a',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
    elevation: 10,
  },
  dockLeft: {
    minWidth: 96,
  },
  dockLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  dockAmount: {
    fontSize: 17,
    fontWeight: '900',
  },
  dockSaved: {
    fontSize: 10,
    fontWeight: '700',
    color: '#16a34a',
  },
  ctaBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#004b93',
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  ctaLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  ctaLoadingText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
    flexShrink: 1,
  },
  ctaContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ctaTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  ctaSub: {
    color: 'rgba(255, 255, 255, 0.84)',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
  ctaArrow: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaArrowText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
  },
  doneKbChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  doneKbText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  blockedRoot: {
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 24,
  },
  blockedCard: {
    borderRadius: 22,
    borderWidth: 1.2,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#d97706',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  blockedIconBox: {
    width: 64,
    height: 64,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  blockedBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: 12,
  },
  blockedBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  blockedTitle: {
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 8,
  },
  blockedDesc: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 20,
  },
  blockedActions: {
    width: '100%',
    gap: 10,
  },
  blockedPrimaryBtn: {
    height: 46,
    borderRadius: 13,
    backgroundColor: '#ea580c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockedPrimaryText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
  blockedSecondaryBtn: {
    height: 44,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockedSecondaryText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
