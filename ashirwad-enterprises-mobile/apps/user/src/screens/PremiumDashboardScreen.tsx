import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  Alert,
  Modal,
  Image,
  RefreshControl,
  Share,
  TextInput,
  Dimensions,
  Platform,
  StatusBar,
  BackHandler,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { premiumApi, notificationsApi } from '@ashirwad/api';
import {
  cleanCustomerName,
  formatCurrency,
  isCustomerPremium,
} from '@ashirwad/utils';
import { BlurredAmbientBackground } from '../components/BlurredAmbientBackground';
import { OutlineBellIcon } from '../components/OutlineBellIcon';
import { AshirwadGlobalHeader } from '../components/AshirwadGlobalHeader';
import {
  AshirwadRazorpayModal,
  RazorpayModalOptions,
  RazorpayPaymentSuccessData,
  RazorpayPaymentErrorData,
} from '../components/AshirwadRazorpayModal';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Warm luxury branding palette matching the B2B VIP Portal
const PALETTE = {
  primary: '#ea580c',
  primaryDark: '#c2410c',
  primaryLight: '#fff7ed',
  amber: '#d97706',
  amberBg: '#fef3c7',
  amberBorder: '#fde68a',
  green: '#16a34a',
  greenBg: '#dcfce7',
  greenBorder: '#86efac',
  blue: '#2563eb',
  purple: '#9333ea',
  red: '#dc2626',
  redBg: '#fee2e2',
  redBorder: '#fecaca',
  navy: '#0f172a',
  textDark: '#0f172a',
  textMuted: '#64748b',
  textLight: '#94a3b8',
  cardBgLight: 'rgba(255, 255, 255, 0.88)',
  cardBgDark: 'rgba(30, 41, 59, 0.85)',
  cardBorderLight: 'rgba(255, 255, 255, 0.95)',
  cardBorderDark: 'rgba(51, 65, 85, 0.7)',
  glassInnerBgLight: 'rgba(248, 250, 252, 0.8)',
  glassInnerBgDark: 'rgba(15, 23, 42, 0.65)',
};

export const PremiumDashboardScreen: React.FC<{
  navigation?: any;
  onOpenSidebar?: () => void;
  unreadNotificationsCount?: number;
  companyName?: string;
  territory?: string;
}> = ({
  navigation,
  onOpenSidebar,
  unreadNotificationsCount = 0,
  companyName = 'ASHIRWAD ENTERPRISES B2B',
  territory = 'VIP Partner Portal',
}) => {
  const { theme, isDark } = useTheme();
  const { user, updateUser } = useAuth();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Upgrade Modal & Razorpay State
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [showRazorpayModal, setShowRazorpayModal] = useState(false);
  const [razorpayOptions, setRazorpayOptions] = useState<RazorpayModalOptions | null>(null);

  // Invoice Modal State
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);

  // Cancellation Modal & OTP State
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelStep, setCancelStep] = useState<'confirm' | 'otp'>('confirm');
  const [cancelOtp, setCancelOtp] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');

  // Success Celebration Modal
  const [showCelebrationModal, setShowCelebrationModal] = useState(false);
  const [celebrationDetails, setCelebrationDetails] = useState<any>(null);

  // Unread Notifications Count
  const [unreadCount, setUnreadCount] = useState<number>(unreadNotificationsCount || 0);

  const activeUserId = user?.id || '';

  useEffect(() => {
    setUnreadCount(unreadNotificationsCount || 0);
  }, [unreadNotificationsCount]);

  useEffect(() => {
    let isMounted = true;
    if (activeUserId) {
      notificationsApi
        .getNotifications(activeUserId)
        .then((notifs) => {
          if (!isMounted) return;
          if (Array.isArray(notifs)) {
            const unread = notifs.filter((n: any) => !n.is_read).length;
            setUnreadCount(unread);
          }
        })
        .catch(() => {});
    }
    return () => {
      isMounted = false;
    };
  }, [activeUserId]);

  const loadPremiumData = useCallback(async (isRefresh = false) => {
    if (!isRefresh) setLoading(true);
    try {
      const res = await premiumApi.getPremiumDetails(activeUserId);
      setData(res);
    } catch (err) {
      console.warn('Failed to load premium details in mobile screen:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeUserId]);

  useEffect(() => {
    loadPremiumData();
  }, [loadPremiumData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadPremiumData(true);
  };

  // Hardware and navigation back press handling for open modal dialogs
  useEffect(() => {
    const onBackPress = () => {
      if (showCancelModal) {
        setShowCancelModal(false);
        return true;
      }
      if (showUpgradeModal) {
        setShowUpgradeModal(false);
        return true;
      }
      if (showInvoiceModal) {
        setShowInvoiceModal(false);
        return true;
      }
      if (showCelebrationModal) {
        setShowCelebrationModal(false);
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
  }, [
    navigation,
    showCancelModal,
    showUpgradeModal,
    showInvoiceModal,
    showCelebrationModal,
  ]);

  const isPremiumUser = Boolean(
    data?.isPremium ||
    isCustomerPremium(user) ||
    /\[PREMIUM/i.test(user?.full_name || '') ||
    user?.is_premium
  );

  const cleanName = cleanCustomerName(user?.full_name || 'Ashirwad Test Retailer');
  const distributorTitle = data?.distributorTitle || 'Authorized';
  const supportEmail = data?.accountManager?.email || 'ashirwadenterprisesbihar@gmail.com';
  const supportPhone = data?.accountManager?.phone || '+91 6204938006';
  const activeSubItem = (data?.historyData || []).find((s: any) => s.status === 'ACTIVE');
  const displayCustomerId = data?.customerId || ('PEP-USR-' + (activeUserId ? activeUserId.replace(/-/g, '').substring(0, 8).toUpperCase() : 'DEVUSER0'));
  const displayMembershipId = activeSubItem?.membershipId || data?.membershipId || (activeUserId ? 'B2B-' + activeUserId.replace(/-/g, '').substring(0, 6).toUpperCase() : 'B2B-631151');
  const displayInvoiceNo = activeSubItem?.invoiceNo || data?.invoiceNo || (activeUserId ? 'PEP-INV-' + activeUserId.replace(/-/g, '').substring(0, 6).toUpperCase() : 'PEP-252-DEV05E');
  const issuedDateParam = (activeSubItem?.startDate || data?.startDateIso || '2026-08-21').split('T')[0];
  const expiresDateParam = (activeSubItem?.scheduledExpiryDate || data?.annualExpiryIso || '2027-08-20').split('T')[0];

  const verificationUrl = `https://pepsico-frontend.vercel.app/verify/membership?id=${encodeURIComponent(
    displayMembershipId
  )}&invoice=${encodeURIComponent(displayInvoiceNo)}&name=${encodeURIComponent(
    cleanName
  )}&uid=${encodeURIComponent(activeUserId)}&cusId=${encodeURIComponent(displayCustomerId)}&issued=${encodeURIComponent(
    issuedDateParam
  )}&expires=${encodeURIComponent(expiresDateParam)}`;

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&ecc=M&margin=4&data=${encodeURIComponent(
    verificationUrl
  )}`;

  // =========================================================================
  // UPGRADE FLOW (Razorpay Checkout Exclusively)
  // =========================================================================
  const handleInitiateRazorpay = async () => {
    setShowUpgradeModal(false);
    setUpgrading(true);

    try {
      const order = await premiumApi.createOrder(activeUserId);
      if (!order?.order_id) {
        throw new Error('Could not create Razorpay upgrade order.');
      }

      setRazorpayOptions({
        key: order.key_id || 'rzp_test_TRIda2NzWkRfH0',
        amount: order.amount || 99900,
        currency: order.currency || 'INR',
        name: 'Ashirwad Enterprises',
        description: 'PepsiCo B2B VIP Annual Partner (1 Year)',
        image: 'https://pepsico-frontend.vercel.app/ashirwad_logo_icon.png',
        order_id: order.order_id,
        prefill: {
          name: cleanName,
          email: user?.email || '',
          contact: user?.phone || '',
        },
        theme: {
          color: '#ea580c',
        },
      });
      setShowRazorpayModal(true);
    } catch (err: any) {
      Alert.alert('Payment Gateway Error', err?.message || 'Could not initiate Razorpay checkout');
    } finally {
      setUpgrading(false);
    }
  };

  const handleRazorpaySuccess = async (payData: RazorpayPaymentSuccessData) => {
    setShowRazorpayModal(false);
    setLoading(true);

    try {
      const result = await premiumApi.verifyAndUpgrade({
        userId: activeUserId,
        razorpay_payment_id: payData.razorpay_payment_id,
        razorpay_order_id: payData.razorpay_order_id,
        razorpay_signature: payData.razorpay_signature,
      });

      if (result?.success) {
        if (updateUser) {
          updateUser({
            is_premium: true,
            full_name: result.user?.full_name || `${cleanName} [PREMIUM]`,
          });
        }
        setCelebrationDetails({
          paymentId: payData.razorpay_payment_id,
          orderId: payData.razorpay_order_id,
          invoiceNumber: result.invoiceNumber || displayInvoiceNo,
          membershipId: displayMembershipId,
        });
        setShowCelebrationModal(true);
        await loadPremiumData(true);
      } else if (result?.refunded) {
        Alert.alert(
          'Premium Upgrade Auto-Refunded ⚠️',
          `Payment verified but applying membership encountered a system issue.\nAn automatic refund of ₹${result.amount || 999} has been triggered.`
        );
      } else {
        Alert.alert('Upgrade Verification Failed', result?.error || 'Could not verify payment on server.');
      }
    } catch (verifyErr: any) {
      Alert.alert('Verification Error', verifyErr?.message || 'Payment received but verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRazorpayError = (err: RazorpayPaymentErrorData) => {
    setShowRazorpayModal(false);
    if (err.description) {
      Alert.alert('Payment Not Completed', err.description);
    }
  };

  // =========================================================================
  // CANCELLATION FLOW (OTP or Direct)
  // =========================================================================
  const handleStartCancellation = () => {
    setCancelError('');
    setCancelStep('confirm');
    setCancelOtp('');
    setShowCancelModal(true);
  };

  const handleRequestCancelOtp = async () => {
    setCancelling(true);
    setCancelError('');
    try {
      const res = await premiumApi.requestCancelOtp(activeUserId);
      if (res.success) {
        setMaskedEmail(res.maskedEmail || user?.email || 'your registered email');
        setCancelStep('otp');
      } else {
        Alert.alert(
          'Confirm Cancellation',
          'Would you like to cancel your B2B Premium Membership directly?',
          [
            { text: 'Keep Benefits', style: 'cancel' },
            {
              text: 'Cancel Membership',
              style: 'destructive',
              onPress: handleConfirmDirectCancel,
            },
          ]
        );
      }
    } catch (err: any) {
      setCancelError(err?.message || 'Could not send cancellation OTP.');
    } finally {
      setCancelling(false);
    }
  };

  const handleVerifyCancelOtp = async () => {
    if (!cancelOtp || cancelOtp.trim().length !== 6) {
      setCancelError('Please enter the 6-digit verification code sent to your email.');
      return;
    }

    setCancelling(true);
    setCancelError('');
    try {
      const res = await premiumApi.verifyCancelOtp(activeUserId, cancelOtp.trim());
      if (res.success) {
        setShowCancelModal(false);
        if (updateUser) {
          updateUser({
            is_premium: false,
            full_name: cleanName,
          });
        }
        Alert.alert(
          'Membership Cancelled',
          'Your B2B VIP Premium Membership has been cancelled. Your account has returned to the Standard tier.'
        );
        await loadPremiumData(true);
      } else {
        setCancelError(res.error || 'Incorrect code. Please try again.');
      }
    } catch (err: any) {
      setCancelError(err?.message || 'Failed to verify code.');
    } finally {
      setCancelling(false);
    }
  };

  const handleConfirmDirectCancel = async () => {
    setCancelling(true);
    try {
      const res = await premiumApi.cancelSubscription(activeUserId);
      if (res.success) {
        setShowCancelModal(false);
        if (updateUser) {
          updateUser({
            is_premium: false,
            full_name: cleanName,
          });
        }
        Alert.alert(
          'Subscription Cancelled',
          'Your B2B VIP Premium Membership has been cancelled and auto-renew stopped.'
        );
        await loadPremiumData(true);
      } else {
        Alert.alert('Cancellation Error', res.error || 'Could not cancel membership.');
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not cancel membership.');
    } finally {
      setCancelling(false);
    }
  };

  // =========================================================================
  // SHARE / PRINT TAX INVOICE
  // =========================================================================
  const handleShareInvoice = async () => {
    try {
      await Share.share({
        title: `Ashirwad Enterprises Premium Invoice - ${displayInvoiceNo}`,
        message: `📄 Ashirwad Enterprises Official Tax Invoice\nInvoice: ${displayInvoiceNo}\nCustomer ID: ${displayCustomerId}\nMember ID: ${displayMembershipId}\nPlan: B2B VIP Annual Partner (₹999.00)\nVerify: ${verificationUrl}`,
      });
    } catch (_) {}
  };

  const renderTopHeader = () => (
    <AshirwadGlobalHeader
      showBack={true}
      onBack={() => {
        if (navigation?.goBack) navigation.goBack();
        else if (navigation?.navigate) navigation.navigate('Profile');
      }}
      title="VIP Partner Portal"
      onOpenNotifications={() => {
        if (navigation?.navigate) navigation.navigate('Notifications');
      }}
      unreadNotificationsCount={unreadCount}
      showNotificationBell={true}
    />
  );

  // =========================================================================
  // RENDER: STANDARD ACCOUNT (Non-Premium View)
  // =========================================================================
  const renderStandardAccountView = () => (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#ea580c']} />}
    >
      <View
        style={[
          styles.glassCard,
          styles.standardHeroCard,
          {
            backgroundColor: isDark ? PALETTE.cardBgDark : PALETTE.cardBgLight,
            borderColor: isDark ? PALETTE.cardBorderDark : PALETTE.cardBorderLight,
          },
        ]}
      >
        <View style={styles.standardLockCircle}>
          <Text style={{ fontSize: 34 }}>🔒</Text>
        </View>

        <Text style={[styles.standardTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
          Standard Wholesale Tier
        </Text>

        <Text style={[styles.standardSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
          Welcome, <Text style={{ fontWeight: '800' }}>{cleanName}</Text>. Upgrade your commercial account to unlock 5 complimentary express deliveries every month, automatic wholesale volume slabs, and VIP priority dispatch.
        </Text>

        <View style={styles.planPricingBadge}>
          <Text style={styles.planPricingMain}>₹999.00</Text>
          <Text style={styles.planPricingPeriod}> / 1 Year Annual Term</Text>
        </View>

        <TouchableOpacity
          style={styles.upgradeMainBtn}
          activeOpacity={0.85}
          onPress={() => setShowUpgradeModal(true)}
        >
          <Text style={styles.upgradeMainBtnText}>✨ Upgrade to B2B VIP Premium (₹999/yr)</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );

  // =========================================================================
  // RENDER: ACTIVE VIP PARTNER DASHBOARD (Matches media_1795451753732_837fcd0f.jpg)
  // =========================================================================
  const renderActiveVipDashboard = () => {
    const remainingDeliveries = data?.remainingExpressDeliveries ?? 5;
    const expressUsed = data?.expressUsed ?? (5 - remainingDeliveries);
    const savings = data?.savingsBreakdown || {
      expressSavings: expressUsed * 500,
      offerSavings: 0,
      couponSavings: 0,
      slabSavings: 0,
      totalSavings: expressUsed * 500,
    };
    const historyList = Array.isArray(data?.historyData) && data.historyData.length > 0
      ? data.historyData
      : [
          {
            id: 'CYCLE-1',
            cycleNumber: 1,
            plan: 'PepsiCo B2B VIP Annual Partner',
            amount: '999.00',
            status: 'ACTIVE',
            statusLabel: `Active (Expires ${data?.annualRenewalDate || '21 Aug 2027'} at 12:00 AM)`,
            formattedStartDate: '21 Aug 2026',
            formattedScheduledExpiry: data?.annualRenewalDate || '21 Aug 2027',
            activeDays: 1,
            invoiceNo: displayInvoiceNo,
          },
        ];

    const cardBg = isDark ? PALETTE.cardBgDark : PALETTE.cardBgLight;
    const cardBorder = isDark ? PALETTE.cardBorderDark : PALETTE.cardBorderLight;
    const innerBg = isDark ? PALETTE.glassInnerBgDark : PALETTE.glassInnerBgLight;

    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#ea580c']} />}
      >
        {/* =========================================================================
            HERO BANNER: Warm Radiant Orange Gradient Card (Matches Website Image)
           ========================================================================= */}
        <View style={styles.heroBannerCard}>
          <View style={styles.heroWatermark} pointerEvents="none">
            <Text style={styles.heroWatermarkText}>👑</Text>
          </View>

          <View style={styles.heroTierBadge}>
            <Text style={styles.heroTierDot}>👑</Text>
            <Text style={styles.heroTierText}>VIP CHANNEL PARTNER TIER</Text>
          </View>

          <Text style={styles.heroTitle}>
            {distributorTitle} Premium B2B Partner Portal
          </Text>

          <Text style={styles.heroDescription}>
            Welcome, <Text style={{ fontWeight: '900' }}>{cleanName}</Text>. Exclusive wholesale slabs, 5 complimentary express deliveries every 4-month cycle, and 24-hr priority flavor allocations are active.
          </Text>

          <View style={styles.heroButtonsRow}>
            <TouchableOpacity
              style={styles.heroBrowseBtn}
              activeOpacity={0.85}
              onPress={() => navigation?.navigate?.('Products')}
            >
              <Text style={styles.heroBrowseBtnText}>🛒 Browse Catalog</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.heroClaimBtn}
              activeOpacity={0.85}
              onPress={() => navigation?.navigate?.('Orders')}
            >
              <Text style={styles.heroClaimBtnText}>📄 Orders & Bills</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* =========================================================================
            CARD 1: DIGITAL MEMBERSHIP PASS CARD (Matches Website Image)
           ========================================================================= */}
        <View style={[styles.glassCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
          <View style={styles.certTopRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <View style={styles.certVipLabelRow}>
                <Text style={{ fontSize: 13, marginRight: 4 }}>👑</Text>
                <Text style={styles.certVipLabelText}>{distributorTitle.toUpperCase()} PASS</Text>
              </View>
              <Text style={[styles.certPartnerTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                B2B PREMIUM PARTNER
              </Text>
              <Text style={styles.certMetaLabel}>DISTRIBUTOR NAME</Text>
              <Text style={[styles.certPartnerName, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                {cleanName.toUpperCase()}
              </Text>
              <Text style={styles.certCustomerIdText}>
                Customer ID: {displayCustomerId}
              </Text>
            </View>

            {/* QR Verification Box */}
            <TouchableOpacity
              style={styles.certQrSquircle}
              activeOpacity={0.85}
              onPress={() => Linking.openURL(verificationUrl).catch(() => {})}
            >
              <Image source={{ uri: qrImageUrl }} style={styles.certQrImage} />
              <Text style={styles.certQrLabel}>SCAN TO VERIFY</Text>
              <Text style={styles.certQrLink}>Open Certificate ↗</Text>
            </TouchableOpacity>
          </View>

          {/* 4-Metric Details Grid */}
          <View style={[styles.certGridBox, { backgroundColor: innerBg, borderColor: isDark ? '#334155' : '#f1f5f9' }]}>
            <View style={styles.certGridCell}>
              <Text style={styles.certGridLabel}>MEMBERSHIP ID</Text>
              <Text style={styles.certGridValueRed}>{displayMembershipId}</Text>
            </View>

            <View style={styles.certGridCell}>
              <Text style={styles.certGridLabel}>EXPRESS BALANCE</Text>
              <Text style={[styles.certGridValueGreen, remainingDeliveries === 0 && { color: '#dc2626' }]}>
                {remainingDeliveries}/5 Credits Left
              </Text>
            </View>

            <View style={[styles.certGridCell, { marginTop: 10 }]}>
              <Text style={styles.certGridLabel}>4-MO REFRESH</Text>
              <Text style={[styles.certGridValueDark, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                {data?.renewalDate || '21 Apr 2027'}
              </Text>
              <Text style={styles.certGridSubtext}>
                in {data?.daysUntilCycleRenewal ?? 117} days
              </Text>
            </View>

            <View style={[styles.certGridCell, { marginTop: 10 }]}>
              <Text style={styles.certGridLabel}>ANNUAL RENEWAL</Text>
              <Text style={[styles.certGridValueDark, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                {data?.annualRenewalDate || '21 Aug 2027'}
              </Text>
              <Text style={styles.certGridActiveTag}>✓ ACTIVE</Text>
            </View>
          </View>
        </View>

        {/* =========================================================================
            CARD 2: EXPRESS DELIVERY BALANCE CARD (Matches Website Image)
           ========================================================================= */}
        <View style={[styles.glassCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
          <View style={styles.sectionHeaderBetween}>
            <Text style={[styles.sectionCardTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
              Express Delivery Balance
            </Text>
            <View style={[styles.greenPillTag, remainingDeliveries === 0 && { backgroundColor: '#fee2e2', borderColor: '#fecaca' }]}>
              <Text style={[styles.greenPillTagText, remainingDeliveries === 0 && { color: '#991b1b' }]}>
                {remainingDeliveries > 0 ? `${remainingDeliveries}/5 Available` : '0/5 Credits Left'}
              </Text>
            </View>
          </View>

          <View style={styles.balanceBodyRow}>
            <View style={[styles.balanceCircleBadge, remainingDeliveries === 0 && { borderColor: '#94a3b8', backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }]}>
              <Text style={[styles.balanceCircleNumber, remainingDeliveries === 0 && { color: '#64748b' }]}>
                {remainingDeliveries}
              </Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={[styles.balanceMainTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                {remainingDeliveries === 5
                  ? '5 Free Express Shipments'
                  : `${remainingDeliveries} Free Express Shipment${remainingDeliveries === 1 ? '' : 's'} Left`}
              </Text>
              {remainingDeliveries > 0 ? (
                <Text style={styles.balanceSubHighlight}>
                  {remainingDeliveries} complimentary credit{remainingDeliveries === 1 ? '' : 's'} remaining ({expressUsed}/5 used)
                </Text>
              ) : (
                <Text style={[styles.balanceSubHighlight, { color: '#dc2626' }]}>
                  All 5 free credits used. Standard ₹500 express fee applies.
                </Text>
              )}
              <Text style={styles.balanceNoticeText}>
                5 complimentary credits every 4 months. Next renewal on {data?.renewalDate || '21 Apr 2027'}.
              </Text>
            </View>
          </View>
        </View>

        {/* =========================================================================
            CARD 3: ESTIMATED B2B SAVINGS CARD (All 4 Dynamic Website Rows)
           ========================================================================= */}
        <View style={[styles.glassCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
          <View style={styles.sectionHeaderBetween}>
            <Text style={[styles.sectionCardTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
              Estimated B2B Savings
            </Text>
            <Text style={{ fontSize: 18 }}>💵</Text>
          </View>

          <View style={styles.savingsAmountRow}>
            <Text style={styles.savingsNumber}>
              {formatCurrency(savings.totalSavings || 0)}
            </Text>
            <Text style={styles.savingsLabel}>total saved</Text>
          </View>

          <View style={[styles.savingsBreakdownRow, { backgroundColor: innerBg, borderColor: isDark ? '#334155' : '#f1f5f9' }]}>
            <Text style={[styles.savingsBreakdownLabel, { color: isDark ? '#cbd5e1' : '#475569' }]}>
              🚚 Express Delivery Waivers:
            </Text>
            <Text style={styles.savingsBreakdownValue}>
              {formatCurrency(savings.expressSavings || 0)}
            </Text>
          </View>

          {Number(savings.offerSavings || 0) > 0 && (
            <View style={[styles.savingsBreakdownRow, { backgroundColor: innerBg, borderColor: isDark ? '#334155' : '#f1f5f9' }]}>
              <Text style={[styles.savingsBreakdownLabel, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                🏷️ Premium Auto-Offers:
              </Text>
              <Text style={styles.savingsBreakdownValue}>
                {formatCurrency(savings.offerSavings)}
              </Text>
            </View>
          )}

          {Number(savings.couponSavings || 0) > 0 && (
            <View style={[styles.savingsBreakdownRow, { backgroundColor: innerBg, borderColor: isDark ? '#334155' : '#f1f5f9' }]}>
              <Text style={[styles.savingsBreakdownLabel, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                🎟️ Coupons & Promotions:
              </Text>
              <Text style={styles.savingsBreakdownValue}>
                {formatCurrency(savings.couponSavings)}
              </Text>
            </View>
          )}

          {Number(savings.slabSavings || 0) > 0 && (
            <View style={[styles.savingsBreakdownRow, { backgroundColor: innerBg, borderColor: isDark ? '#334155' : '#f1f5f9' }]}>
              <Text style={[styles.savingsBreakdownLabel, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                📦 Wholesale Bulk Slabs:
              </Text>
              <Text style={styles.savingsBreakdownValue}>
                {formatCurrency(savings.slabSavings)}
              </Text>
            </View>
          )}

          <Text style={styles.savingsFooterNotice}>
            Calculated dynamically from express delivery waivers (₹500 per free shipment used), active campaign offers, and wholesale slab discounts.
          </Text>
        </View>

        {/* =========================================================================
            CARD 4: AUTHORIZED MEMBER PRIVILEGES & HOW THEY WORK (5 Active Benefits)
           ========================================================================= */}
        <View style={[styles.glassCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
          <View style={styles.sectionHeaderBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 6 }}>
              <Text style={{ fontSize: 14, marginRight: 5 }}>👑</Text>
              <Text style={[styles.sectionHeadingUppercase, { color: isDark ? '#fde68a' : '#92400e' }]}>
                {distributorTitle.toUpperCase()} MEMBER PRIVILEGES & HOW THEY WORK
              </Text>
            </View>
            <View style={styles.orangePillTag}>
              <Text style={styles.orangePillTagText}>5 ACTIVE BENEFITS</Text>
            </View>
          </View>

          {/* Privilege 1: Free Priority Express Delivery */}
          <View style={[styles.privilegeCard, { backgroundColor: innerBg, borderColor: isDark ? '#334155' : '#fed7aa' }]}>
            <View style={styles.privilegeTopRow}>
              <Text style={styles.privilegeEmoji}>🚚</Text>
              <View style={{ flex: 1, paddingRight: 6 }}>
                <Text style={[styles.privilegeTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  Free Priority Express Delivery ({remainingDeliveries}/5 Available)
                </Text>
                <Text style={[styles.privilegeStatusSub, remainingDeliveries === 0 && { color: '#dc2626' }]}>
                  {remainingDeliveries > 0
                    ? `${remainingDeliveries} complimentary waiver credit${remainingDeliveries === 1 ? '' : 's'} remaining`
                    : 'Limit reached for this 4-month cycle'}
                </Text>
              </View>
              <View style={[styles.greenPillTag, remainingDeliveries === 0 && { backgroundColor: '#fee2e2', borderColor: '#fecaca' }]}>
                <Text style={[styles.greenPillTagText, remainingDeliveries === 0 && { color: '#991b1b' }]}>
                  {remainingDeliveries}/5 Left
                </Text>
              </View>
            </View>

            <View style={styles.privilegeProgressContainer}>
              <View style={styles.privilegeProgressLabelRow}>
                <Text style={[styles.privilegeProgressLabel, { color: isDark ? '#fde68a' : '#92400e' }]}>
                  Credit Usage This 4-Month Cycle:
                </Text>
                <Text style={[styles.privilegeProgressValue, { color: isDark ? '#ffffff' : '#451a03' }]}>
                  {expressUsed} used / {remainingDeliveries} left (5 Total)
                </Text>
              </View>

              <View style={styles.segmentedBar}>
                {[1, 2, 3, 4, 5].map((i) => {
                  const isUsed = i <= expressUsed;
                  return (
                    <View
                      key={i}
                      style={[
                        styles.segmentBarPill,
                        { backgroundColor: isUsed ? '#ef8e29' : isDark ? '#334155' : '#e2e8f0' },
                      ]}
                    />
                  );
                })}
              </View>
            </View>

            <View style={[styles.howItWorksBox, { backgroundColor: isDark ? 'rgba(254, 243, 199, 0.08)' : '#fffbeb', borderColor: isDark ? '#475569' : '#fde68a' }]}>
              <Text style={[styles.howItWorksText, { color: isDark ? '#cbd5e1' : '#78350f' }]}>
                <Text style={{ fontWeight: '800' }}>How It Works: </Text>
                Every 4-month billing cycle, your account is credited with <Text style={{ fontWeight: '800' }}>5 Free Express Shipments</Text> (waiving the standard ₹500 express fee). After all 5 credits are exhausted, express delivery remains available at the standard ₹500 fee. All 5 credits automatically renew on <Text style={{ fontWeight: '800' }}>{data?.renewalDate || '21 Apr 2027'}</Text>.
              </Text>
            </View>
          </View>

          {/* Privilege 2: Exclusive Premium Auto-Offers */}
          <View style={[styles.privilegeCard, { backgroundColor: innerBg, borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
            <View style={styles.privilegeTopRow}>
              <Text style={styles.privilegeEmoji}>🏷️</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.privilegeTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  Exclusive Premium Auto-Offers
                </Text>
                <Text style={[styles.privilegeStatusSub, { color: PALETTE.green }]}>
                  Auto-Applied at Checkout
                </Text>
              </View>
            </View>
            <View style={[styles.howItWorksBox, { backgroundColor: isDark ? 'rgba(241, 245, 249, 0.05)' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
              <Text style={[styles.howItWorksText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                <Text style={{ fontWeight: '800' }}>How It Works: </Text>
                Premium partners receive pre-negotiated wholesale campaign discounts automatically calculated in cart without needing to manually copy and paste promotional coupons.
              </Text>
            </View>
          </View>

          {/* Privilege 3: Early Access & Pre-Order Channel */}
          <View style={[styles.privilegeCard, { backgroundColor: innerBg, borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
            <View style={styles.privilegeTopRow}>
              <Text style={styles.privilegeEmoji}>🔓</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.privilegeTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  Early Access & Pre-Order Channel
                </Text>
                <Text style={[styles.privilegeStatusSub, { color: PALETTE.blue }]}>
                  VIP Channel Privilege
                </Text>
              </View>
            </View>
            <View style={[styles.howItWorksBox, { backgroundColor: isDark ? 'rgba(241, 245, 249, 0.05)' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
              <Text style={[styles.howItWorksText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                <Text style={{ fontWeight: '800' }}>How It Works: </Text>
                When new seasonal flavors or upcoming {distributorTitle} SKUs are announced, Premium accounts can place guaranteed pre-orders before general release, securing priority stock allocations.
              </Text>
            </View>
          </View>

          {/* Privilege 4: VIP Dispatch Priority */}
          <View style={[styles.privilegeCard, { backgroundColor: innerBg, borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
            <View style={styles.privilegeTopRow}>
              <Text style={styles.privilegeEmoji}>🚀</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.privilegeTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  VIP Dispatch Priority
                </Text>
                <Text style={[styles.privilegeStatusSub, { color: PALETTE.purple }]}>
                  Warehouse Queue Expedited
                </Text>
              </View>
            </View>
            <View style={[styles.howItWorksBox, { backgroundColor: isDark ? 'rgba(241, 245, 249, 0.05)' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
              <Text style={[styles.howItWorksText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                <Text style={{ fontWeight: '800' }}>How It Works: </Text>
                Your orders receive instant priority tagging in the central warehouse management system, skipping standard batch waitlists for packaging and dispatcher assignment.
              </Text>
            </View>
          </View>

          {/* Privilege 5: 24/7 AI Voice Chat Assistant */}
          <View style={[styles.privilegeCard, { backgroundColor: innerBg, borderColor: isDark ? '#334155' : '#fed7aa' }]}>
            <View style={styles.privilegeTopRow}>
              <Text style={styles.privilegeEmoji}>🎙️</Text>
              <View style={{ flex: 1, paddingRight: 6 }}>
                <Text style={[styles.privilegeTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  24/7 AI Voice Chat Assistant (Hands-Free Voice Mode)
                </Text>
                <Text style={[styles.privilegeStatusSub, { color: '#059669' }]}>
                  ✓ Unlimited VIP Voice Access Active
                </Text>
              </View>
              <View style={styles.goldBadge}>
                <Text style={styles.goldBadgeText}>👑 Premium Exclusive</Text>
              </View>
            </View>
            <View style={[styles.howItWorksBox, { backgroundColor: isDark ? 'rgba(254, 243, 199, 0.08)' : '#fff7ed', borderColor: isDark ? '#475569' : '#fed7aa' }]}>
              <Text style={[styles.howItWorksText, { color: isDark ? '#cbd5e1' : '#7c2d12' }]}>
                <Text style={{ fontWeight: '800' }}>How It Works: </Text>
                Premium account holders enjoy exclusive access to the 24/7 AI Voice Chat Assistant. Converse naturally with real-time neural speech recognition in Hindi and English. Tap the mic or speak to check live warehouse stock levels, query invoices, track delivery dispatches, and dictate wholesale orders hands-free. Non-premium accounts are restricted to text-only mode.
              </Text>
            </View>
          </View>
        </View>

        {/* =========================================================================
            CARD 5: SUBSCRIPTION & RENEWAL SCHEDULE (Matches Website Image)
           ========================================================================= */}
        <View style={[styles.glassCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
          <View style={styles.sectionHeaderBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ fontSize: 15, marginRight: 6 }}>📅</Text>
              <Text style={[styles.sectionHeadingUppercase, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                SUBSCRIPTION & RENEWAL SCHEDULE
              </Text>
            </View>
            <View style={styles.autoRenewPill}>
              <Text style={styles.autoRenewPillText}>✓ AUTO-RENEW ACTIVE</Text>
            </View>
          </View>

          {/* 4-Month Express Credits Refresh */}
          <View style={[styles.scheduleItemBox, { backgroundColor: isDark ? 'rgba(254, 243, 199, 0.08)' : '#fffbeb', borderColor: isDark ? '#475569' : '#fef3c7' }]}>
            <View style={styles.scheduleItemHeader}>
              <Text style={[styles.scheduleItemTitle, { color: isDark ? '#fde68a' : '#92400e' }]}>
                🚚 4-Month Express Credits Refresh
              </Text>
              <View style={styles.scheduleBadgeGold}>
                <Text style={styles.scheduleBadgeGoldText}>
                  in {data?.daysUntilCycleRenewal ?? 117} days
                </Text>
              </View>
            </View>

            <View style={styles.scheduleDetailRow}>
              <Text style={[styles.scheduleDetailLabel, { color: isDark ? '#cbd5e1' : '#78350f' }]}>
                Next 5 Free Credits Date:{' '}
                <Text style={{ fontWeight: '800', color: isDark ? '#ffffff' : '#451a03' }}>
                  {data?.renewalDate || '21 Apr 2027'}
                </Text>
              </Text>
            </View>
            <Text style={[styles.scheduleDetailSub, { color: isDark ? '#94a3b8' : '#78350f' }]}>
              Cycles automatically every 4 months. Unused credits do not roll over; full 5 credits reset on renewal.
            </Text>
          </View>

          {/* Annual Membership Renewal */}
          <View style={[styles.scheduleItemBox, { backgroundColor: isDark ? 'rgba(241, 245, 249, 0.05)' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0', marginTop: 10 }]}>
            <View style={styles.scheduleItemHeader}>
              <Text style={[styles.scheduleItemTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                👑 Annual Membership Renewal
              </Text>
              <View style={styles.scheduleBadgeGray}>
                <Text style={styles.scheduleBadgeGrayText}>
                  in {data?.daysUntilAnnualRenewal ?? 239} days
                </Text>
              </View>
            </View>

            <View style={styles.scheduleDetailRow}>
              <Text style={[styles.scheduleDetailLabel, { color: isDark ? '#cbd5e1' : '#64748b' }]}>
                Annual Subscription Date:{' '}
                <Text style={{ fontWeight: '800', color: isDark ? '#ffffff' : '#0f172a' }}>
                  {data?.annualRenewalDate || '21 Aug 2027'}
                </Text>
              </Text>
            </View>
          </View>
        </View>

        {/* =========================================================================
            CARD 6: OFFICIAL MEMBERSHIP VERIFICATION (Matches Website Domain & Fields)
           ========================================================================= */}
        <View style={[styles.glassCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
          <View style={styles.sectionHeaderBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ fontSize: 16, marginRight: 6 }}>🛡️</Text>
              <Text style={[styles.sectionHeadingUppercase, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                OFFICIAL MEMBERSHIP VERIFICATION
              </Text>
            </View>
            <View style={styles.liveVerifierBadge}>
              <Text style={styles.liveVerifierBadgeText}>✓ LIVE VERIFIED</Text>
            </View>
          </View>

          <Text style={[styles.verificationDescText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
            Scan this QR code with any smartphone camera to view your tamper-proof digital partner certificate on{' '}
            <Text style={{ fontWeight: '800', color: isDark ? '#ffffff' : '#0f172a' }}>
              pepsico-frontend.vercel.app
            </Text>.
          </Text>

          <View style={styles.verifyCenteredQrContainer}>
            <View style={styles.verifyQrBox}>
              <Image source={{ uri: qrImageUrl }} style={styles.verifyQrImage} />
              <Text style={styles.verifyQrTag}>SCAN TO VERIFY</Text>
            </View>
          </View>

          <View style={[styles.verifyDetailsBox, { backgroundColor: innerBg, borderColor: isDark ? '#334155' : '#f1f5f9' }]}>
            <View style={styles.verifyDetailRow}>
              <Text style={styles.verifyDetailLabel}>MEMBER ID:</Text>
              <Text style={styles.verifyDetailValueRed}>{displayMembershipId}</Text>
            </View>

            <View style={styles.verifyDetailRow}>
              <Text style={styles.verifyDetailLabel}>CUSTOMER ID:</Text>
              <Text style={styles.verifyDetailValueOrange}>{displayCustomerId}</Text>
            </View>

            <View style={styles.verifyDetailRow}>
              <Text style={styles.verifyDetailLabel}>INVOICE REF:</Text>
              <Text style={[styles.verifyDetailValueMono, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                {displayInvoiceNo}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.openCertButton}
            activeOpacity={0.85}
            onPress={() => Linking.openURL(verificationUrl).catch(() => {})}
          >
            <Text style={styles.openCertButtonText}>🌐 Open Official Certificate ↗</Text>
          </TouchableOpacity>
        </View>

        {/* =========================================================================
            CARD 7: VIP CHANNEL SUPPORT (Matches Live Support Contact)
           ========================================================================= */}
        <View style={[styles.glassCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
            <Text style={{ fontSize: 16, marginRight: 6 }}>📞</Text>
            <Text style={[styles.sectionHeadingUppercase, { color: isDark ? '#ffffff' : '#0f172a' }]}>
              VIP CHANNEL SUPPORT
            </Text>
          </View>

          <Text style={[styles.vipSupportDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
            Premium partners receive priority queue placement for logistics coordination.
          </Text>

          <TouchableOpacity
            style={[styles.supportChannelRow, { backgroundColor: innerBg, borderColor: isDark ? '#334155' : '#e2e8f0' }]}
            activeOpacity={0.8}
            onPress={() => Linking.openURL(`mailto:${supportEmail}`).catch(() => {})}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.supportChannelLabel}>SUPPORT CHANNEL</Text>
              <Text style={[styles.supportChannelValue, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                {supportEmail}
              </Text>
            </View>
            <Text style={{ fontSize: 20 }}>✉️</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.supportChannelRow, { backgroundColor: innerBg, borderColor: isDark ? '#334155' : '#e2e8f0', marginTop: 8 }]}
            activeOpacity={0.8}
            onPress={() => Linking.openURL(`tel:${supportPhone.replace(/[^+\d]/g, '')}`).catch(() => {})}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.supportChannelLabel}>VIP PRIORITY LINE</Text>
              <Text style={[styles.supportChannelValue, { color: PALETTE.primary }]}>
                {supportPhone} (VIP Priority)
              </Text>
            </View>
            <Text style={{ fontSize: 20 }}>📞</Text>
          </TouchableOpacity>
        </View>

        {/* =========================================================================
            CARD 8: SUBSCRIPTION MANAGEMENT
           ========================================================================= */}
        <View style={[styles.glassCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
            <Text style={{ fontSize: 16, marginRight: 6 }}>⚙️</Text>
            <Text style={[styles.sectionCardTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
              Subscription Management
            </Text>
          </View>

          <Text style={[styles.vipSupportDesc, { color: isDark ? '#94a3b8' : '#64748b', marginBottom: 12 }]}>
            Download official tax receipts or manage your annual channel partner membership.
          </Text>

          <TouchableOpacity
            style={styles.downloadInvoiceBtn}
            activeOpacity={0.85}
            onPress={() => setShowInvoiceModal(true)}
          >
            <Text style={styles.downloadInvoiceBtnText}>📄 Download Premium Invoice (PDF)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cancelSubLinkBtn}
            activeOpacity={0.7}
            onPress={handleStartCancellation}
          >
            <Text style={styles.cancelSubLinkText}>⚠️ Cancel Subscription</Text>
          </TouchableOpacity>
        </View>

        {/* =========================================================================
            CARD 9: SUBSCRIPTION HISTORY & LIFECYCLE LOG (All Cycles Dynamic)
           ========================================================================= */}
        <View style={[styles.glassCard, { backgroundColor: cardBg, borderColor: cardBorder, marginBottom: 24 }]}>
          <View style={styles.sectionHeaderBetween}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ fontSize: 16, marginRight: 6 }}>📜</Text>
                <Text style={[styles.sectionHeadingUppercase, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  SUBSCRIPTION HISTORY & LIFECYCLE LOG
                </Text>
              </View>
              <Text style={[styles.historySubheader, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                Complete chronicle of VIP cycles, start/end dates, and termination reasons.
              </Text>
            </View>
            <View style={styles.historyCountPill}>
              <Text style={styles.historyCountPillText}>
                👑 Enrolled: {historyList.length} {historyList.length === 1 ? 'Time' : 'Times'}
              </Text>
            </View>
          </View>

          {historyList.map((item: any, idx: number) => {
            const isActive = item.status === 'ACTIVE';
            const isCancelled = item.status === 'USER_CANCELLED' || item.terminationType === 'CANCELLED_BEFORE_EXPIRY';
            return (
              <View
                key={item.id || String(idx)}
                style={[
                  styles.historyCycleCard,
                  {
                    backgroundColor: innerBg,
                    borderColor: isActive ? '#fde047' : isCancelled ? '#fecaca' : '#cbd5e1',
                  },
                ]}
              >
                <Text style={[styles.historyCycleTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  {isActive ? '👑 ' : isCancelled ? '🚫 ' : '⌛ '}
                  Cycle #{item.cycleNumber || (historyList.length - idx)}: {item.plan || 'PepsiCo B2B VIP Annual Partner'} • ₹{item.amount || '999.00'} / Year
                </Text>

                <View
                  style={[
                    styles.historyActivePill,
                    !isActive && {
                      backgroundColor: isCancelled ? '#fef2f2' : '#fffbeb',
                      borderColor: isCancelled ? '#fecaca' : '#fde68a',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.historyActivePillText,
                      !isActive && { color: isCancelled ? '#991b1b' : '#92400e' },
                    ]}
                  >
                    ● {item.statusLabel || item.status}
                  </Text>
                </View>

                <View style={[styles.historyMatrix, { backgroundColor: isDark ? '#0f172a' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
                  <View style={styles.historyMatrixCell}>
                    <Text style={styles.historyMatrixLabel}>📅 START DATE (FROM)</Text>
                    <Text style={[styles.historyMatrixVal, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                      {item.formattedStartDate || 'N/A'}
                    </Text>
                  </View>

                  <View style={styles.historyMatrixCell}>
                    <Text style={styles.historyMatrixLabel}>
                      🏁 {isActive ? 'SCHEDULED EXPIRY (TILL)' : isCancelled ? 'CANCELLED DATE' : 'EXPIRED DATE'}
                    </Text>
                    <Text style={[styles.historyMatrixVal, { color: isCancelled ? '#dc2626' : (isDark ? '#ffffff' : '#0f172a') }]}>
                      {isCancelled ? (item.formattedEndDate || 'Cancelled') : (item.formattedScheduledExpiry || item.formattedEndDate || '—')}
                    </Text>
                  </View>

                  <View style={[styles.historyMatrixCell, { marginTop: 8 }]}>
                    <Text style={styles.historyMatrixLabel}>⏱️ ACTIVE DURATION</Text>
                    <Text style={[styles.historyMatrixVal, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                      {item.activeDays ?? 1} {item.activeDays === 1 ? 'Day' : 'Days'}
                    </Text>
                  </View>

                  <View style={[styles.historyMatrixCell, { marginTop: 8 }]}>
                    <Text style={styles.historyMatrixLabel}>🏷️ INVOICE REF</Text>
                    <Text style={[styles.historyMatrixVal, { color: PALETTE.primary, fontFamily: 'monospace' }]}>
                      {item.invoiceNo || displayInvoiceNo}
                    </Text>
                  </View>
                </View>

                <View style={[styles.historyNoticeBox, { backgroundColor: isDark ? 'rgba(254, 243, 199, 0.08)' : (isActive ? '#fffbeb' : '#f8fafc'), borderColor: isDark ? '#475569' : '#fef3c7' }]}>
                  <Text style={[styles.historyNoticeText, { color: isDark ? '#cbd5e1' : '#78350f' }]}>
                    {isActive ? 'ℹ️ ' : '⚠️ '}
                    Lifecycle Details: {item.cancellationReason || item.terminationDetail || '365-Day VIP Period Active. Automatically reverts to Standard tier at 12:00 AM on expiry date.'}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
    );
  };

  // =========================================================================
  // MAIN COMPONENT RETURN
  // =========================================================================
  return (
    <View style={styles.rootContainer}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} translucent backgroundColor="transparent" />
      {/* Ambient Liquid Frosted Glass Background */}
      <BlurredAmbientBackground />

      {/* Top Custom Header */}
      {renderTopHeader()}

      {loading && !data ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#ea580c" />
          <Text style={[styles.loadingText, { color: isDark ? '#ffffff' : '#92400e' }]}>
            Preparing VIP Partner Portal…
          </Text>
          <Text style={[styles.loadingSub, { color: isDark ? '#94a3b8' : '#b45309' }]}>
            Synchronizing exclusive commercial tier benefits & express allowances
          </Text>
        </View>
      ) : isPremiumUser ? (
        renderActiveVipDashboard()
      ) : (
        renderStandardAccountView()
      )}

      {/* =========================================================================
          UPGRADE MODAL: Choose Payment Method (Razorpay)
         ========================================================================= */}
      <Modal
        visible={showUpgradeModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowUpgradeModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ fontSize: 24, marginRight: 8 }}>👑</Text>
                <Text style={[styles.modalTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  Upgrade to B2B VIP Premium
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowUpgradeModal(false)}>
                <Text style={{ fontSize: 20, color: '#94a3b8' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              Annual membership fee is ₹999.00 (Base ₹846.61 + 18% GST ₹152.39). Complete payment via Razorpay secure checkout:
            </Text>

            <TouchableOpacity
              style={styles.paymentMethodOption}
              activeOpacity={0.85}
              onPress={handleInitiateRazorpay}
              disabled={upgrading}
            >
              <View style={styles.payOptionIconCircle}>
                <Text style={{ fontSize: 22 }}>⚡</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.payOptionTitle}>Razorpay Online Checkout</Text>
                <Text style={styles.payOptionSubtitle}>UPI, Google Pay, PhonePe, Cards, NetBanking</Text>
              </View>
              <Text style={styles.payOptionPrice}>₹999</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.upgradeMainBtn, { marginTop: 14 }]}
              activeOpacity={0.85}
              onPress={handleInitiateRazorpay}
              disabled={upgrading}
            >
              <Text style={styles.upgradeMainBtnText}>
                {upgrading ? 'Connecting to Razorpay...' : '⚡ Pay ₹999 with Razorpay →'}
              </Text>
            </TouchableOpacity>

            <View style={styles.securityNoteBox}>
              <Text style={{ fontSize: 13, marginRight: 6 }}>🔒</Text>
              <Text style={styles.securityNoteText}>
                Secured by 256-bit SSL encryption. Auto-refund protection applies if upgrade verification does not succeed.
              </Text>
            </View>
          </View>
        </View>
      </Modal>

      {/* =========================================================================
          RAZORPAY CHECKOUT MODAL
         ========================================================================= */}
      <AshirwadRazorpayModal
        visible={showRazorpayModal}
        options={razorpayOptions}
        onSuccess={handleRazorpaySuccess}
        onError={handleRazorpayError}
        onDismiss={() => setShowRazorpayModal(false)}
      />

      {/* =========================================================================
          OFFICIAL TAX INVOICE MODAL
         ========================================================================= */}
      <Modal
        visible={showInvoiceModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowInvoiceModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.invoiceModalCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}>
            <View style={styles.invoiceModalTopBar}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ fontSize: 20, marginRight: 6 }}>📄</Text>
                <Text style={[styles.invoiceModalTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  Premium Tax Invoice
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowInvoiceModal(false)}>
                <Text style={{ fontSize: 22, color: '#94a3b8' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
              <View style={styles.taxInvoiceHeader}>
                <Text style={styles.taxCompanyTitle}>ASHIRWAD ENTERPRISES</Text>
                <Text style={styles.taxCompanySub}>Official Distributor & B2B Partner Network</Text>
                <View style={styles.taxBadgeBox}>
                  <Text style={styles.taxBadgeText}>PREMIUM CUSTOMER INVOICE • B2B ANNUAL</Text>
                </View>
              </View>

              <View style={styles.invoiceMetaGrid}>
                <View>
                  <Text style={styles.invoiceMetaLabel}>INVOICE NO</Text>
                  <Text style={styles.invoiceMetaVal}>{displayInvoiceNo}</Text>
                </View>
                <View>
                  <Text style={styles.invoiceMetaLabel}>MEMBERSHIP ID</Text>
                  <Text style={styles.invoiceMetaVal}>{displayMembershipId}</Text>
                </View>
                <View>
                  <Text style={styles.invoiceMetaLabel}>CUSTOMER ID</Text>
                  <Text style={styles.invoiceMetaVal}>{displayCustomerId}</Text>
                </View>
                <View>
                  <Text style={styles.invoiceMetaLabel}>STATUS</Text>
                  <Text style={[styles.invoiceMetaVal, { color: '#16a34a', fontWeight: '800' }]}>ACTIVE</Text>
                </View>
              </View>

              <View style={styles.invoiceCustomerBox}>
                <Text style={styles.invoiceSectionTitle}>INVOICE TO:</Text>
                <Text style={styles.invoiceCustomerName}>{cleanName}</Text>
                <Text style={styles.invoiceCustomerSub}>Email: {user?.email || 'N/A'}</Text>
                <Text style={styles.invoiceCustomerSub}>Phone: {user?.phone || '+91 Priority'}</Text>
                <Text style={styles.invoiceCustomerSub}>
                  Validity: {data?.historyData?.[0]?.formattedStartDate || 'Current Cycle'} to {data?.annualRenewalDate || '21 Aug 2027'}
                </Text>
              </View>

              <View style={styles.invoiceTable}>
                <View style={styles.invoiceTableRowHeader}>
                  <Text style={[styles.invoiceTableCol1, { fontWeight: '800' }]}>Description</Text>
                  <Text style={[styles.invoiceTableCol2, { fontWeight: '800' }]}>Amount</Text>
                </View>
                <View style={styles.invoiceTableRow}>
                  <Text style={styles.invoiceTableCol1}>B2B Annual VIP Membership</Text>
                  <Text style={styles.invoiceTableCol2}>₹846.61</Text>
                </View>
                <View style={styles.invoiceTableRow}>
                  <Text style={styles.invoiceTableCol1}>Goods & Services Tax (GST) @ 18%</Text>
                  <Text style={styles.invoiceTableCol2}>₹152.39</Text>
                </View>
                <View style={[styles.invoiceTableRow, { borderTopWidth: 1.5, borderColor: '#0f172a' }]}>
                  <Text style={[styles.invoiceTableCol1, { fontWeight: '900', color: '#0f172a' }]}>
                    Total Paid (Inclusive of GST):
                  </Text>
                  <Text style={[styles.invoiceTableCol2, { fontWeight: '900', color: '#0f172a', fontSize: 15 }]}>
                    ₹999.00
                  </Text>
                </View>
              </View>

              <View style={styles.invoiceQrFooter}>
                <Image source={{ uri: qrImageUrl }} style={{ width: 70, height: 70, borderRadius: 6 }} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.invoiceQrVerifyTitle}>Tamper-Proof Verification</Text>
                  <Text style={styles.invoiceQrVerifySub}>
                    This is an electronically generated tax invoice verifiable at pepsico-frontend.vercel.app.
                  </Text>
                </View>
              </View>
            </ScrollView>

            <View style={styles.invoiceModalActionsRow}>
              <TouchableOpacity
                style={styles.shareInvoiceBtn}
                activeOpacity={0.85}
                onPress={handleShareInvoice}
              >
                <Text style={styles.shareInvoiceBtnText}>📤 Share / Print Invoice</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.closeInvoiceBtn}
                activeOpacity={0.85}
                onPress={() => setShowInvoiceModal(false)}
              >
                <Text style={styles.closeInvoiceBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* =========================================================================
          CANCELLATION CONFIRMATION / OTP MODAL
         ========================================================================= */}
      <Modal
        visible={showCancelModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowCancelModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.cancelModalCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}>
            <View style={styles.cancelHeaderRow}>
              <View style={styles.cancelWarningIconCircle}>
                <Text style={{ fontSize: 22 }}>⚠️</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={[styles.cancelModalTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  Cancel Premium Membership?
                </Text>
                <Text style={[styles.cancelModalSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  Please review the benefits you will lose upon cancellation.
                </Text>
              </View>
            </View>

            {cancelStep === 'confirm' ? (
              <View style={styles.cancelContent}>
                <View style={[styles.revokedBenefitsBox, { backgroundColor: isDark ? '#0f172a' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
                  <View style={styles.revokedBenefitRow}>
                    <Text style={{ color: '#dc2626', fontWeight: '800', marginRight: 6 }}>✕</Text>
                    <Text style={[styles.revokedBenefitText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                      5 Free Express Deliveries per 4-month cycle will be forfeited.
                    </Text>
                  </View>
                  <View style={styles.revokedBenefitRow}>
                    <Text style={{ color: '#dc2626', fontWeight: '800', marginRight: 6 }}>✕</Text>
                    <Text style={[styles.revokedBenefitText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                      Pre-order privileges for new brand SKUs will be disabled.
                    </Text>
                  </View>
                  <View style={styles.revokedBenefitRow}>
                    <Text style={{ color: '#dc2626', fontWeight: '800', marginRight: 6 }}>✕</Text>
                    <Text style={[styles.revokedBenefitText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                      Automated catalog campaign discounts at checkout will end.
                    </Text>
                  </View>
                  <View style={styles.revokedBenefitRow}>
                    <Text style={{ color: '#16a34a', fontWeight: '800', marginRight: 6 }}>✓</Text>
                    <Text style={[styles.revokedBenefitText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                      Annual recurring renewal will be immediately stopped.
                    </Text>
                  </View>
                </View>

                <View style={styles.nonRefundNoticeBox}>
                  <Text style={styles.nonRefundNoticeText}>
                    🚫 <Text style={{ fontWeight: '800' }}>Non-Refundable Policy: </Text>As per B2B Terms, the subscription fee (₹999.00) is strictly non-refundable upon cancellation.
                  </Text>
                </View>

                {cancelError ? <Text style={styles.cancelErrorText}>{cancelError}</Text> : null}

                <View style={styles.cancelButtonsRow}>
                  <TouchableOpacity
                    style={styles.keepBenefitsBtn}
                    onPress={() => setShowCancelModal(false)}
                    disabled={cancelling}
                  >
                    <Text style={styles.keepBenefitsBtnText}>Keep My Benefits</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.confirmCancelBtn}
                    onPress={handleRequestCancelOtp}
                    disabled={cancelling}
                  >
                    <Text style={styles.confirmCancelBtnText}>
                      {cancelling ? 'Sending Code...' : 'Proceed to Cancel'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={styles.cancelContent}>
                <Text style={[styles.otpInstructionText, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  Enter the 6-digit security OTP sent to <Text style={{ fontWeight: '800' }}>{maskedEmail}</Text>:
                </Text>

                <TextInput
                  style={[styles.otpTextInput, { color: isDark ? '#ffffff' : '#0f172a', borderColor: isDark ? '#334155' : '#cbd5e1' }]}
                  value={cancelOtp}
                  onChangeText={setCancelOtp}
                  placeholder="e.g. 524183"
                  placeholderTextColor="#94a3b8"
                  keyboardType="number-pad"
                  maxLength={6}
                />

                {cancelError ? <Text style={styles.cancelErrorText}>{cancelError}</Text> : null}

                <View style={styles.cancelButtonsRow}>
                  <TouchableOpacity
                    style={styles.keepBenefitsBtn}
                    onPress={() => setCancelStep('confirm')}
                    disabled={cancelling}
                  >
                    <Text style={styles.keepBenefitsBtnText}>Back</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.confirmCancelBtn, { backgroundColor: '#dc2626' }]}
                    onPress={handleVerifyCancelOtp}
                    disabled={cancelling}
                  >
                    <Text style={styles.confirmCancelBtnText}>
                      {cancelling ? 'Verifying...' : 'Confirm Cancellation'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* =========================================================================
          CELEBRATION SUCCESS MODAL
         ========================================================================= */}
      <Modal
        visible={showCelebrationModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowCelebrationModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.celebrationCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}>
            <View style={styles.celebrationCrownCircle}>
              <Text style={{ fontSize: 36 }}>👑</Text>
            </View>

            <Text style={[styles.celebrationTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
              Premium Upgrade Activated!
            </Text>

            <Text style={[styles.celebrationSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              Welcome to Ashirwad Enterprises B2B VIP Platinum Partner status. Your 5 free express deliveries and wholesale volume discounts are now active.
            </Text>

            <View style={[styles.celebrationMetaBox, { backgroundColor: isDark ? '#0f172a' : '#f8fafc' }]}>
              <Text style={styles.celebrationMetaItem}>
                <Text style={{ fontWeight: '700' }}>Payment ID: </Text>{celebrationDetails?.paymentId}
              </Text>
              <Text style={styles.celebrationMetaItem}>
                <Text style={{ fontWeight: '700' }}>Membership ID: </Text>{celebrationDetails?.membershipId}
              </Text>
              <Text style={styles.celebrationMetaItem}>
                <Text style={{ fontWeight: '700' }}>Invoice Ref: </Text>{celebrationDetails?.invoiceNumber}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.openDashboardCelebrationBtn}
              activeOpacity={0.85}
              onPress={() => setShowCelebrationModal(false)}
            >
              <Text style={styles.openDashboardCelebrationBtnText}>👑 Explore VIP Portal</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

// =========================================================================
// STYLES
// =========================================================================
const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingTop: 4,
    paddingBottom: 140,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 14,
  },
  loadingSub: {
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
    maxWidth: 300,
  },

  // -------------------------------------------------------------------------
  // TOP CUSTOM HEADER
  // -------------------------------------------------------------------------
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 10 : 12,
    marginTop: 0,
    paddingBottom: 10,
    minHeight: 56,
  },
  headerBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  headerBackBtnText: {
    fontSize: 22,
    fontWeight: '600',
    marginTop: -2,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleText: {
    fontSize: 16.5,
    lineHeight: 22,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  headerVipPill: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginLeft: 6,
  },
  headerVipPillText: {
    color: '#b45309',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  headerSubtitleText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  headerNotifBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
    position: 'relative',
  },
  headerNotifBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: '#ef4444',
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  headerNotifBadgeText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '800',
  },

  // -------------------------------------------------------------------------
  // HERO BANNER (Warm Radiant Orange Gradient Card)
  // -------------------------------------------------------------------------
  heroBannerCard: {
    backgroundColor: '#ea580c',
    borderRadius: 22,
    padding: 18,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 6,
  },
  heroWatermark: {
    position: 'absolute',
    right: -14,
    bottom: -32,
    opacity: 0.12,
  },
  heroWatermarkText: {
    fontSize: 150,
    color: '#ffffff',
    fontWeight: '900',
  },
  heroTierBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'flex-start',
    marginBottom: 10,
  },
  heroTierDot: {
    color: '#ffffff',
    fontSize: 8,
    marginRight: 6,
  },
  heroTierText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  heroTitle: {
    color: '#ffffff',
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: -0.3,
    lineHeight: 27,
  },
  heroDescription: {
    color: '#ffffff',
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 8,
    opacity: 0.95,
  },
  heroButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  heroBrowseBtn: {
    backgroundColor: '#ffffff',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  heroBrowseBtnText: {
    color: '#ea580c',
    fontSize: 13,
    fontWeight: '800',
  },
  heroClaimBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  heroClaimBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },

  // -------------------------------------------------------------------------
  // COMMON FROSTED GLASS CARD
  // -------------------------------------------------------------------------
  glassCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  sectionHeaderBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  sectionHeadingUppercase: {
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },

  // -------------------------------------------------------------------------
  // CARD 1: MEMBERSHIP CERTIFICATE
  // -------------------------------------------------------------------------
  certTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  certVipLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  certVipLabelText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#d97706',
    letterSpacing: 0.6,
  },
  certPartnerTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.2,
    marginTop: 1,
  },
  certMetaLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#94a3b8',
    letterSpacing: 0.6,
    marginTop: 6,
  },
  certPartnerName: {
    fontSize: 14.5,
    fontWeight: '900',
    marginTop: 1,
  },
  certCustomerIdText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#ea580c',
    marginTop: 2,
  },
  certQrSquircle: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    padding: 8,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  certQrImage: {
    width: 60,
    height: 60,
    borderRadius: 6,
  },
  certQrLabel: {
    fontSize: 7.5,
    fontWeight: '700',
    color: '#64748b',
    marginTop: 4,
  },
  certQrLink: {
    fontSize: 8,
    fontWeight: '800',
    color: '#2563eb',
    marginTop: 1,
  },
  certGridBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  certGridCell: {
    width: '50%',
  },
  certGridLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  certGridValueRed: {
    fontSize: 13,
    fontWeight: '900',
    color: '#dc2626',
    marginTop: 2,
  },
  certGridValueGreen: {
    fontSize: 13,
    fontWeight: '900',
    color: '#16a34a',
    marginTop: 2,
  },
  certGridValueDark: {
    fontSize: 12.5,
    fontWeight: '800',
    marginTop: 2,
  },
  certGridSubtext: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 1,
  },
  certGridActiveTag: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#16a34a',
    marginTop: 1,
  },

  // -------------------------------------------------------------------------
  // CARD 2: BALANCE TRACKER
  // -------------------------------------------------------------------------
  greenPillTag: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  greenPillTagText: {
    color: '#15803d',
    fontSize: 11,
    fontWeight: '800',
  },
  balanceBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  balanceCircleBadge: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2.5,
    borderColor: '#fdba74',
    backgroundColor: '#fff7ed',
    justifyContent: 'center',
    alignItems: 'center',
  },
  balanceCircleNumber: {
    fontSize: 24,
    fontWeight: '900',
    color: '#ea580c',
  },
  balanceMainTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  balanceSubHighlight: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#16a34a',
    marginTop: 2,
  },
  balanceNoticeText: {
    fontSize: 11,
    color: '#64748b',
    lineHeight: 15,
    marginTop: 4,
  },

  // -------------------------------------------------------------------------
  // CARD 3: SAVINGS
  // -------------------------------------------------------------------------
  savingsAmountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginVertical: 4,
  },
  savingsNumber: {
    fontSize: 26,
    fontWeight: '900',
    color: '#16a34a',
  },
  savingsLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  savingsBreakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 8,
  },
  savingsBreakdownLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  savingsBreakdownValue: {
    fontSize: 12,
    fontWeight: '800',
    color: '#16a34a',
  },
  savingsFooterNotice: {
    fontSize: 10.5,
    color: '#94a3b8',
    lineHeight: 15,
    marginTop: 10,
  },

  // -------------------------------------------------------------------------
  // CARD 4: PRIVILEGES LIST (5 Active Benefits)
  // -------------------------------------------------------------------------
  orangePillTag: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  orangePillTagText: {
    color: '#ea580c',
    fontSize: 10,
    fontWeight: '800',
  },
  privilegeCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginTop: 10,
  },
  privilegeTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  privilegeEmoji: {
    fontSize: 22,
    marginRight: 10,
    marginTop: 1,
  },
  privilegeTitle: {
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 18,
  },
  privilegeStatusSub: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  privilegeProgressContainer: {
    marginTop: 6,
    marginBottom: 8,
  },
  privilegeProgressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  privilegeProgressLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  privilegeProgressValue: {
    fontSize: 11,
    fontWeight: '800',
  },
  segmentedBar: {
    flexDirection: 'row',
    gap: 4,
    height: 7,
  },
  segmentBarPill: {
    flex: 1,
    borderRadius: 999,
  },
  howItWorksBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginTop: 4,
  },
  howItWorksText: {
    fontSize: 11.5,
    lineHeight: 16.5,
  },
  goldBadge: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  goldBadgeText: {
    color: '#92400e',
    fontSize: 9.5,
    fontWeight: '800',
  },

  // -------------------------------------------------------------------------
  // CARD 5: SCHEDULE
  // -------------------------------------------------------------------------
  autoRenewPill: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  autoRenewPillText: {
    color: '#15803d',
    fontSize: 10,
    fontWeight: '800',
  },
  scheduleItemBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 4,
  },
  scheduleItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  scheduleItemTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  scheduleBadgeGold: {
    backgroundColor: '#fde68a',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  scheduleBadgeGoldText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#b45309',
  },
  scheduleBadgeGray: {
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  scheduleBadgeGrayText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#475569',
  },
  scheduleDetailRow: {
    marginTop: 3,
  },
  scheduleDetailLabel: {
    fontSize: 11.5,
  },
  scheduleDetailSub: {
    fontSize: 10.5,
    marginTop: 3,
  },

  // -------------------------------------------------------------------------
  // CARD 6: VERIFY
  // -------------------------------------------------------------------------
  liveVerifierBadge: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  liveVerifierBadgeText: {
    color: '#15803d',
    fontSize: 10,
    fontWeight: '800',
  },
  verificationDescText: {
    fontSize: 11.5,
    lineHeight: 16,
    marginBottom: 12,
  },
  verifyCenteredQrContainer: {
    alignItems: 'center',
    marginBottom: 12,
  },
  verifyQrBox: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 3,
  },
  verifyQrImage: {
    width: 84,
    height: 84,
    borderRadius: 6,
  },
  verifyQrTag: {
    fontSize: 8,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.8,
    marginTop: 4,
  },
  verifyDetailsBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 6,
    marginBottom: 12,
  },
  verifyDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  verifyDetailLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  verifyDetailValueRed: {
    fontSize: 12,
    fontWeight: '800',
    color: '#dc2626',
  },
  verifyDetailValueOrange: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ea580c',
  },
  verifyDetailValueMono: {
    fontSize: 11.5,
    fontWeight: '800',
    fontFamily: 'monospace',
  },
  openCertButton: {
    backgroundColor: '#0f172a',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  openCertButtonText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },

  // -------------------------------------------------------------------------
  // CARD 7: VIP SUPPORT
  // -------------------------------------------------------------------------
  vipSupportDesc: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 2,
  },
  supportChannelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  supportChannelLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  supportChannelValue: {
    fontSize: 12.5,
    fontWeight: '800',
    marginTop: 2,
  },

  // -------------------------------------------------------------------------
  // CARD 8: SUBSCRIPTION MANAGEMENT
  // -------------------------------------------------------------------------
  downloadInvoiceBtn: {
    backgroundColor: '#0f172a',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  downloadInvoiceBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  cancelSubLinkBtn: {
    marginTop: 12,
    alignItems: 'center',
    paddingVertical: 6,
  },
  cancelSubLinkText: {
    color: '#dc2626',
    fontSize: 12,
    fontWeight: '700',
  },

  // -------------------------------------------------------------------------
  // CARD 9: SUBSCRIPTION HISTORY & LIFECYCLE
  // -------------------------------------------------------------------------
  historySubheader: {
    fontSize: 10.5,
    lineHeight: 14,
    marginTop: 2,
  },
  historyCountPill: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  historyCountPillText: {
    color: '#2563eb',
    fontSize: 10,
    fontWeight: '800',
  },
  historyCycleCard: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
    marginTop: 12,
  },
  historyCycleTitle: {
    fontSize: 13,
    fontWeight: '900',
  },
  historyActivePill: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignSelf: 'flex-start',
    marginTop: 6,
  },
  historyActivePillText: {
    color: '#15803d',
    fontSize: 10.5,
    fontWeight: '800',
  },
  historyMatrix: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
  },
  historyMatrixCell: {
    width: '50%',
  },
  historyMatrixLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748b',
  },
  historyMatrixVal: {
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 2,
  },
  historyNoticeBox: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
    marginTop: 10,
  },
  historyNoticeText: {
    fontSize: 10.5,
    lineHeight: 14,
  },

  // -------------------------------------------------------------------------
  // STANDARD ACCOUNT TIER
  // -------------------------------------------------------------------------
  standardHeroCard: {
    alignItems: 'center',
    padding: 24,
    marginTop: 10,
  },
  standardLockCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#fff7ed',
    borderWidth: 2,
    borderColor: '#fed7aa',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  standardTitle: {
    fontSize: 19,
    fontWeight: '900',
    marginBottom: 6,
  },
  standardSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
    marginBottom: 16,
  },
  planPricingBadge: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fdba74',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 16,
  },
  planPricingMain: {
    fontSize: 20,
    fontWeight: '900',
    color: '#ea580c',
  },
  planPricingPeriod: {
    fontSize: 12,
    fontWeight: '700',
    color: '#9a3412',
  },
  upgradeMainBtn: {
    backgroundColor: '#ea580c',
    width: '100%',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  upgradeMainBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },

  // -------------------------------------------------------------------------
  // MODALS
  // -------------------------------------------------------------------------
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  modalSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    marginBottom: 16,
  },
  paymentMethodOption: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    padding: 12,
  },
  payOptionIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#fff7ed',
    justifyContent: 'center',
    alignItems: 'center',
  },
  payOptionTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0f172a',
  },
  payOptionSubtitle: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  payOptionPrice: {
    fontSize: 15,
    fontWeight: '900',
    color: '#ea580c',
  },
  securityNoteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    marginTop: 16,
  },
  securityNoteText: {
    fontSize: 11,
    color: '#64748b',
    flex: 1,
    lineHeight: 15,
  },

  // Invoice Modal
  invoiceModalCard: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 20,
    padding: 18,
    maxHeight: '90%',
  },
  invoiceModalTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderColor: '#e2e8f0',
  },
  invoiceModalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  taxInvoiceHeader: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    marginBottom: 12,
  },
  taxCompanyTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  taxCompanySub: {
    color: '#cbd5e1',
    fontSize: 10,
    marginTop: 2,
  },
  taxBadgeBox: {
    backgroundColor: 'rgba(251, 191, 36, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    marginTop: 8,
  },
  taxBadgeText: {
    color: '#fbbf24',
    fontSize: 9.5,
    fontWeight: '800',
  },
  invoiceMetaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    gap: 10,
    marginBottom: 12,
  },
  invoiceMetaLabel: {
    fontSize: 9,
    color: '#64748b',
    fontWeight: '700',
  },
  invoiceMetaVal: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 1,
  },
  invoiceCustomerBox: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  invoiceSectionTitle: {
    fontSize: 9.5,
    color: '#64748b',
    fontWeight: '800',
    marginBottom: 4,
  },
  invoiceCustomerName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  invoiceCustomerSub: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  invoiceTable: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 12,
  },
  invoiceTableRowHeader: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    padding: 8,
  },
  invoiceTableRow: {
    flexDirection: 'row',
    padding: 8,
    borderTopWidth: 1,
    borderColor: '#f1f5f9',
  },
  invoiceTableCol1: {
    flex: 1,
    fontSize: 11.5,
    color: '#334155',
  },
  invoiceTableCol2: {
    width: 80,
    textAlign: 'right',
    fontSize: 11.5,
    color: '#334155',
    fontWeight: '700',
  },
  invoiceQrFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fffbeb',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  invoiceQrVerifyTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#92400e',
  },
  invoiceQrVerifySub: {
    fontSize: 10,
    color: '#78350f',
    marginTop: 2,
    lineHeight: 14,
  },
  invoiceModalActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: '#e2e8f0',
  },
  shareInvoiceBtn: {
    flex: 1.4,
    backgroundColor: '#0f172a',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  shareInvoiceBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  closeInvoiceBtn: {
    flex: 0.8,
    backgroundColor: '#f1f5f9',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  closeInvoiceBtnText: {
    color: '#475569',
    fontSize: 12.5,
    fontWeight: '700',
  },

  // Cancel Modal
  cancelModalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    padding: 20,
  },
  cancelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  cancelWarningIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#fee2e2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelModalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  cancelModalSubtitle: {
    fontSize: 11.5,
    marginTop: 2,
  },
  cancelContent: {
    marginTop: 4,
  },
  revokedBenefitsBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  revokedBenefitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  revokedBenefitText: {
    fontSize: 11.5,
    lineHeight: 16,
    flex: 1,
  },
  nonRefundNoticeBox: {
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  nonRefundNoticeText: {
    color: '#9f1239',
    fontSize: 11,
    lineHeight: 15,
  },
  cancelErrorText: {
    color: '#dc2626',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 8,
  },
  cancelButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  keepBenefitsBtn: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  keepBenefitsBtnText: {
    color: '#334155',
    fontSize: 12.5,
    fontWeight: '700',
  },
  confirmCancelBtn: {
    flex: 1,
    backgroundColor: '#dc2626',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  confirmCancelBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  otpInstructionText: {
    fontSize: 13,
    marginBottom: 12,
    lineHeight: 18,
  },
  otpTextInput: {
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 12,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 6,
    fontFamily: 'monospace',
    marginBottom: 10,
  },

  // Celebration Modal
  celebrationCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  celebrationCrownCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#fef3c7',
    borderWidth: 2,
    borderColor: '#f59e0b',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  celebrationTitle: {
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 6,
  },
  celebrationSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
    marginBottom: 16,
  },
  celebrationMetaBox: {
    width: '100%',
    borderRadius: 12,
    padding: 12,
    gap: 4,
    marginBottom: 18,
  },
  celebrationMetaItem: {
    fontSize: 11.5,
    color: '#475569',
  },
  openDashboardCelebrationBtn: {
    backgroundColor: '#ea580c',
    width: '100%',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  openDashboardCelebrationBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
});
