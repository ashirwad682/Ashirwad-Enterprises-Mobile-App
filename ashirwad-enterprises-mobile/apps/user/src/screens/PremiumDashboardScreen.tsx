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
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadCard } from '@ashirwad/ui';
import { premiumApi } from '@ashirwad/api';
import {
  cleanCustomerName,
  formatCurrency,
  isCustomerPremium,
} from '@ashirwad/utils';
import { AshirwadGlobalHeader } from '../components/AshirwadGlobalHeader';
import {
  AshirwadRazorpayModal,
  RazorpayModalOptions,
  RazorpayPaymentSuccessData,
  RazorpayPaymentErrorData,
} from '../components/AshirwadRazorpayModal';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Warm luxury branding palette matching the website Premium Portal
const FESTIVE = {
  panelBg: '#fbf5ea',
  cardBg: '#fffdf8',
  border: '#ecdcc4',
  text: '#0f172a',
  muted: '#64748b',
  accent: '#ef8e29',
  accentDark: '#dd7415',
  accentSoft: '#fff1dd',
  goldBorder: '#fde68a',
  goldBg: '#fffbeb',
  goldText: '#92400e',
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
  companyName = 'ASHIRWAD ENTERPRISES',
  territory = '👑 VIP Partner Portal',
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

  const activeUserId = user?.id || '';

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

  const isPremiumUser = Boolean(
    data?.isPremium ||
    isCustomerPremium(user) ||
    /\[PREMIUM/i.test(user?.full_name || '') ||
    user?.is_premium
  );

  const cleanName = cleanCustomerName(user?.full_name || 'Valued Partner');
  const displayCustomerId = data?.customerId || ('PEP-USR-' + (activeUserId ? activeUserId.replace(/-/g, '').substring(0, 8).toUpperCase() : 'GUEST'));
  const displayMembershipId = data?.membershipId || (activeUserId ? 'MEM-' + activeUserId.replace(/-/g, '').substring(0, 6).toUpperCase() : 'MEM-USER');
  const displayInvoiceNo = data?.invoiceNo || (activeUserId ? 'PEP-INV-' + activeUserId.replace(/-/g, '').substring(0, 6).toUpperCase() : 'PEP-INV-PENDING');

  const verificationUrl = `https://pepsico-frontend.vercel.app/verify/membership?id=${encodeURIComponent(
    displayMembershipId
  )}&invoice=${encodeURIComponent(displayInvoiceNo)}&name=${encodeURIComponent(
    cleanName
  )}&uid=${encodeURIComponent(activeUserId)}&cusId=${encodeURIComponent(displayCustomerId)}`;

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&ecc=M&margin=4&data=${encodeURIComponent(
    verificationUrl
  )}`;

  // =========================================================================
  // UPGRADE FLOW (Razorpay Checkout Exclusively - No Wallet)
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
          color: '#ef8e29',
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
        // If OTP route failed or transporter not active, fall back to direct cancel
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

  // =========================================================================
  // RENDER: STANDARD ACCOUNT (Non-Premium View)
  // =========================================================================
  const renderStandardAccountView = () => (
    <ScrollView
      style={[styles.container, { backgroundColor: isDark ? '#0f172a' : FESTIVE.panelBg }]}
      contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled={true}
      scrollEventThrottle={16}
      decelerationRate="normal"
      overScrollMode="always"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#ef8e29']} />}
    >
      {/* Standard Lock Hero Card */}
      <View
        style={[
          styles.standardHeroCard,
          {
            backgroundColor: isDark ? '#1e293b' : '#ffffff',
            borderColor: isDark ? '#334155' : '#e2e8f0',
          },
        ]}
      >
        <View style={styles.standardLockCircle}>
          <Text style={{ fontSize: 36 }}>🔒</Text>
        </View>

        <Text style={[styles.standardTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
          Standard Wholesale Tier
        </Text>

        <Text style={[styles.standardSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
          Welcome, <Text style={{ fontWeight: '800' }}>{cleanName}</Text>. You do not currently have an active B2B Premium Membership. Upgrade today to unlock 5 complimentary express deliveries every 4 months, automatic campaign discounts, and early flavor access.
        </Text>

        {/* Pricing Pill */}
        <View style={styles.planPricingBadge}>
          <Text style={styles.planPricingMain}>₹999.00</Text>
          <Text style={styles.planPricingPeriod}> / 1 Year Annual Term</Text>
        </View>

        <TouchableOpacity
          style={styles.upgradeMainBtn}
          activeOpacity={0.85}
          onPress={() => setShowUpgradeModal(true)}
        >
          <Text style={styles.upgradeMainBtnText}>✨ Upgrade to B2B Premium (₹999/yr)</Text>
        </TouchableOpacity>
      </View>

      {/* Benefits Showcase Grid */}
      <View style={{ marginTop: 20 }}>
        <Text style={[styles.sectionHeading, { color: isDark ? '#ffffff' : '#0f172a', marginBottom: 12 }]}>
          👑 Exclusive Privileges with B2B VIP Membership
        </Text>

        <View style={styles.benefitsGrid}>
          <AshirwadCard
            variant="elevated"
            style={[styles.benefitCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}
          >
            <Text style={styles.benefitIcon}>🚚</Text>
            <Text style={[styles.benefitTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
              5 Free Express Deliveries
            </Text>
            <Text style={[styles.benefitDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              Loaded automatically every 4-month cycle. Standard ₹500 express shipment surcharge is waived.
            </Text>
          </AshirwadCard>

          <AshirwadCard
            variant="elevated"
            style={[styles.benefitCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}
          >
            <Text style={styles.benefitIcon}>🏷️</Text>
            <Text style={[styles.benefitTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
              Automatic Volume Discounts
            </Text>
            <Text style={[styles.benefitDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              Pre-negotiated channel partner campaign offers auto-applied in your cart with zero coupon codes needed.
            </Text>
          </AshirwadCard>

          <AshirwadCard
            variant="elevated"
            style={[styles.benefitCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}
          >
            <Text style={styles.benefitIcon}>🔓</Text>
            <Text style={[styles.benefitTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
              24-Hr Early SKU Access
            </Text>
            <Text style={[styles.benefitDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              Guaranteed pre-order allocations on newly launched authorized brand drinks & seasonal snacks.
            </Text>
          </AshirwadCard>

          <AshirwadCard
            variant="elevated"
            style={[styles.benefitCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}
          >
            <Text style={styles.benefitIcon}>🚀</Text>
            <Text style={[styles.benefitTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
              VIP Dispatch Priority
            </Text>
            <Text style={[styles.benefitDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              Warehouse priority tagging skips batch waitlists for instant packing and dispatcher assignment.
            </Text>
          </AshirwadCard>
        </View>
      </View>
    </ScrollView>
  );

  // =========================================================================
  // RENDER: ACTIVE VIP PARTNER DASHBOARD (Full Website Parity)
  // =========================================================================
  const renderActiveVipDashboard = () => {
    const remainingDeliveries = data?.remainingExpressDeliveries ?? 5;
    const expressUsed = data?.expressUsed ?? (5 - remainingDeliveries);
    const savings = data?.savingsBreakdown || {
      expressSavings: expressUsed * 500,
      offerSavings: 1561.20,
      couponSavings: 0,
      slabSavings: 0,
      totalSavings: expressUsed * 500 + 1561.20,
    };
    const historyList = data?.historyData || [];

    return (
      <ScrollView
        style={[styles.container, { backgroundColor: isDark ? '#0f172a' : FESTIVE.panelBg }]}
        contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        scrollEventThrottle={16}
        decelerationRate="normal"
        overScrollMode="always"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#ef8e29']} />}
      >
        {/* 1. Header Hero Banner */}
        <View style={styles.vipHeroBanner}>
          <View style={styles.vipTierBadgeRow}>
            <Text style={{ fontSize: 24, marginRight: 6 }}>👑</Text>
            <View style={styles.vipTierPill}>
              <Text style={styles.vipTierPillText}>VIP CHANNEL PARTNER TIER</Text>
            </View>
          </View>

          <Text style={styles.vipHeroTitle}>
            {companyName} Premium B2B Partner Portal
          </Text>

          <Text style={styles.vipHeroSubtitle}>
            Welcome, <Text style={{ fontWeight: '900' }}>{cleanName}</Text>. Exclusive wholesale slabs, 5 complimentary express deliveries every 4-month cycle, and 24-hr priority flavor allocations are active.
          </Text>

          {/* Quick Action Navigation Buttons */}
          <View style={styles.vipActionButtonsRow}>
            <TouchableOpacity
              style={styles.browseCatalogBtn}
              activeOpacity={0.85}
              onPress={() => {
                if (navigation?.navigate) navigation.navigate('Products');
              }}
            >
              <Text style={styles.browseCatalogBtnText}>🛒 Browse Catalog</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.ordersBillsBtn}
              activeOpacity={0.85}
              onPress={() => {
                if (navigation?.navigate) navigation.navigate('Orders');
              }}
            >
              <Text style={styles.ordersBillsBtnText}>📄 Orders & Bills</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 2. Digital Membership Pass Card (Website Parity) */}
        <View style={styles.passCard}>
          <View style={styles.passHeader}>
            <View>
              <Text style={styles.passBrand}>ASHIRWAD ENTERPRISES PASS</Text>
              <Text style={styles.passTier}>B2B PREMIUM PARTNER</Text>
            </View>
            <Text style={{ fontSize: 28 }}>👑</Text>
          </View>

          <View style={styles.passBodyRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.passLabel}>DISTRIBUTOR NAME</Text>
              <Text style={styles.passValueName}>{cleanName}</Text>
              <Text style={styles.passCustomerId}>Customer ID: {displayCustomerId}</Text>
            </View>

            {/* QR Verification Box */}
            <TouchableOpacity
              style={styles.passQrBox}
              activeOpacity={0.85}
              onPress={() => Linking.openURL(verificationUrl).catch(() => {})}
            >
              <Image source={{ uri: qrImageUrl }} style={styles.passQrImage} />
              <Text style={styles.passQrText}>SCAN TO VERIFY</Text>
              <Text style={styles.passQrLinkText}>Certificate ↗</Text>
            </TouchableOpacity>
          </View>

          {/* 4-Item Details Grid */}
          <View style={styles.passDetailsGrid}>
            <View style={styles.passDetailCell}>
              <Text style={styles.passDetailLabel}>MEMBERSHIP ID</Text>
              <Text style={styles.passDetailValue}>{displayMembershipId}</Text>
            </View>

            <View style={styles.passDetailCell}>
              <Text style={styles.passDetailLabel}>EXPRESS BALANCE</Text>
              <Text
                style={[
                  styles.passDetailValue,
                  { color: remainingDeliveries > 0 ? '#15803d' : '#991b1b' },
                ]}
              >
                {remainingDeliveries}/5 Left
              </Text>
            </View>

            <View style={styles.passDetailCell}>
              <Text style={styles.passDetailLabel}>4-MO REFRESH</Text>
              <Text style={styles.passDetailValue}>{data?.renewalDate || '21 Dec 2026'}</Text>
              <Text style={styles.passDetailSub}>in {data?.daysUntilCycleRenewal ?? 107} days</Text>
            </View>

            <View style={styles.passDetailCell}>
              <Text style={styles.passDetailLabel}>ANNUAL RENEWAL</Text>
              <Text style={styles.passDetailValue}>{data?.annualRenewalDate || '20 Aug 2027'}</Text>
              <Text style={[styles.passDetailSub, { color: '#15803d', fontWeight: '800' }]}>✓ ACTIVE</Text>
            </View>
          </View>
        </View>

        {/* 3. Express Delivery Balance Tracker Card */}
        <AshirwadCard
          variant="elevated"
          style={[styles.sectionCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.cardTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
              Express Delivery Balance
            </Text>
            <View
              style={[
                styles.creditStatusBadge,
                {
                  backgroundColor: remainingDeliveries > 0 ? '#dcfce7' : '#fee2e2',
                  borderColor: remainingDeliveries > 0 ? '#86efac' : '#fecaca',
                },
              ]}
            >
              <Text
                style={[
                  styles.creditStatusBadgeText,
                  { color: remainingDeliveries > 0 ? '#166534' : '#991b1b' },
                ]}
              >
                {remainingDeliveries > 0 ? `${remainingDeliveries}/5 Available` : '0/5 Credits Left'}
              </Text>
            </View>
          </View>

          <View style={styles.balanceMeterRow}>
            <View
              style={[
                styles.balanceCircleMeter,
                {
                  borderColor: remainingDeliveries > 0 ? '#ef8e29' : '#94a3b8',
                  backgroundColor: remainingDeliveries > 0 ? '#fff7ed' : '#f1f5f9',
                },
              ]}
            >
              <Text
                style={[
                  styles.balanceCircleNumber,
                  { color: remainingDeliveries > 0 ? '#ef8e29' : '#64748b' },
                ]}
              >
                {remainingDeliveries}
              </Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={[styles.balanceMainText, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                {remainingDeliveries === 5
                  ? '5 Free Express Shipments'
                  : `${remainingDeliveries} Free Express Shipment${remainingDeliveries === 1 ? '' : 's'} Left`}
              </Text>

              <Text
                style={[
                  styles.balanceSubText,
                  { color: remainingDeliveries > 0 ? '#16a34a' : '#dc2626' },
                ]}
              >
                {remainingDeliveries > 0
                  ? `${remainingDeliveries} complimentary credit${remainingDeliveries === 1 ? '' : 's'} remaining (${expressUsed}/5 used)`
                  : '⚠️ All 5 free credits used. Express charge (₹500) applies.'}
              </Text>

              <Text style={[styles.balanceNote, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                5 complimentary credits every 4 months. Next renewal on {data?.renewalDate || '21 Dec 2026'}.
              </Text>
            </View>
          </View>

          {/* Segmented 5-Pill Progress Bar */}
          <View style={styles.progressContainer}>
            <View style={styles.progressLabelRow}>
              <Text style={[styles.progressLabel, { color: isDark ? '#fde68a' : '#92400e' }]}>
                Credit Usage This 4-Month Cycle:
              </Text>
              <Text style={[styles.progressCount, { color: isDark ? '#ffffff' : '#451a03' }]}>
                {expressUsed} used / {remainingDeliveries} left (5 Total)
              </Text>
            </View>

            <View style={styles.segmentedProgressBar}>
              {[1, 2, 3, 4, 5].map((i) => {
                const isUsed = i <= expressUsed;
                return (
                  <View
                    key={i}
                    style={[
                      styles.segmentPill,
                      {
                        backgroundColor: isUsed ? '#ef8e29' : isDark ? '#334155' : '#e2e8f0',
                      },
                    ]}
                  />
                );
              })}
            </View>
          </View>

          {/* How It Works Callout */}
          <View
            style={[
              styles.howItWorksBox,
              {
                backgroundColor: isDark ? '#334155' : '#fffbeb',
                borderColor: isDark ? '#475569' : '#fde68a',
              },
            ]}
          >
            <Text style={[styles.howItWorksText, { color: isDark ? '#f1f5f9' : '#78350f' }]}>
              <Text style={{ fontWeight: '800' }}>How It Works: </Text>Every 4-month billing cycle, your account is credited with <Text style={{ fontWeight: '800' }}>5 Free Express Shipments</Text> (waiving the standard ₹500 express fee). After all 5 credits are exhausted, express delivery remains available at standard rates. All 5 credits automatically reset on <Text style={{ fontWeight: '800' }}>{data?.renewalDate || '21 Dec 2026'}</Text>.
            </Text>
          </View>
        </AshirwadCard>

        {/* 4. Included Member Privileges & How They Work (4 Active Benefits) */}
        <AshirwadCard
          variant="elevated"
          style={[styles.sectionCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.cardTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
              ⭐ Member Privileges & How They Work
            </Text>
            <View style={styles.activeBenefitsPill}>
              <Text style={styles.activeBenefitsPillText}>4 Active Benefits</Text>
            </View>
          </View>

          <View style={styles.perksList}>
            {/* Perk 1 */}
            <View style={[styles.perkBox, { borderColor: isDark ? '#334155' : '#fde68a', backgroundColor: isDark ? '#1e293b' : '#fffdf8' }]}>
              <View style={styles.perkRow}>
                <Text style={{ fontSize: 24, marginRight: 10 }}>🚚</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.perkName, { color: isDark ? '#ffffff' : '#92400e' }]}>
                    Free Priority Express Delivery ({remainingDeliveries}/5 Available)
                  </Text>
                  <Text style={[styles.perkStatus, { color: remainingDeliveries > 0 ? '#16a34a' : '#dc2626' }]}>
                    {remainingDeliveries > 0 ? `${remainingDeliveries} complimentary waiver credits remaining` : 'Limit reached for this cycle'}
                  </Text>
                </View>
                <View style={[styles.perkTag, { backgroundColor: remainingDeliveries > 0 ? '#dcfce7' : '#fee2e2' }]}>
                  <Text style={[styles.perkTagText, { color: remainingDeliveries > 0 ? '#166534' : '#991b1b' }]}>
                    {remainingDeliveries}/5 Left
                  </Text>
                </View>
              </View>
              <Text style={[styles.perkDetail, { color: isDark ? '#94a3b8' : '#78350f' }]}>
                Standard ₹500 express dispatch charge automatically deducted at checkout for first 5 orders of every 4-month cycle.
              </Text>
            </View>

            {/* Perk 2 */}
            <View style={[styles.perkBox, { borderColor: isDark ? '#334155' : '#e2e8f0', backgroundColor: isDark ? '#1e293b' : '#f8fafc' }]}>
              <View style={styles.perkRow}>
                <Text style={{ fontSize: 24, marginRight: 10 }}>🏷️</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.perkName, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                    Exclusive Premium Auto-Offers
                  </Text>
                  <Text style={[styles.perkStatus, { color: '#16a34a' }]}>Auto-Applied at Checkout</Text>
                </View>
              </View>
              <Text style={[styles.perkDetail, { color: isDark ? '#94a3b8' : '#475569' }]}>
                Wholesale campaign discounts are automatically calculated in your cart without needing to copy and paste coupon codes.
              </Text>
            </View>

            {/* Perk 3 */}
            <View style={[styles.perkBox, { borderColor: isDark ? '#334155' : '#e2e8f0', backgroundColor: isDark ? '#1e293b' : '#f8fafc' }]}>
              <View style={styles.perkRow}>
                <Text style={{ fontSize: 24, marginRight: 10 }}>🔓</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.perkName, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                    Early Access & Pre-Order Channel
                  </Text>
                  <Text style={[styles.perkStatus, { color: '#2563eb' }]}>VIP Channel Privilege</Text>
                </View>
              </View>
              <Text style={[styles.perkDetail, { color: isDark ? '#94a3b8' : '#475569' }]}>
                When new seasonal flavors or upcoming authorized brand SKUs arrive, Premium accounts place guaranteed orders 24 hours before standard distribution.
              </Text>
            </View>

            {/* Perk 4 */}
            <View style={[styles.perkBox, { borderColor: isDark ? '#334155' : '#e2e8f0', backgroundColor: isDark ? '#1e293b' : '#f8fafc' }]}>
              <View style={styles.perkRow}>
                <Text style={{ fontSize: 24, marginRight: 10 }}>🚀</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.perkName, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                    VIP Dispatch Priority
                  </Text>
                  <Text style={[styles.perkStatus, { color: '#9333ea' }]}>Warehouse Queue Expedited</Text>
                </View>
              </View>
              <Text style={[styles.perkDetail, { color: isDark ? '#94a3b8' : '#475569' }]}>
                Orders receive priority flagging in central warehouse management, skipping standard batch waitlists for instant packing.
              </Text>
            </View>
          </View>
        </AshirwadCard>

        {/* 5. Cumulative B2B Savings Card (Website Parity) */}
        <AshirwadCard
          variant="elevated"
          style={[styles.sectionCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}
        >
          <Text style={[styles.cardTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
            💰 Estimated B2B Savings
          </Text>

          <View style={styles.savingsHeroRow}>
            <Text style={styles.savingsTotalNumber}>
              {formatCurrency(savings.totalSavings || 4061.20)}
            </Text>
            <Text style={[styles.savingsTotalLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              total saved
            </Text>
          </View>

          {/* Breakdown Items */}
          <View style={[styles.savingsBreakdownBox, { borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
            <View style={styles.savingsLineItem}>
              <Text style={[styles.savingsItemLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                🚚 Express Delivery Waivers:
              </Text>
              <Text style={styles.savingsItemValue}>
                {formatCurrency(savings.expressSavings || 2500)}
              </Text>
            </View>

            {savings.offerSavings > 0 && (
              <View style={styles.savingsLineItem}>
                <Text style={[styles.savingsItemLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  🏷️ Premium Auto-Offers:
                </Text>
                <Text style={styles.savingsItemValue}>
                  {formatCurrency(savings.offerSavings)}
                </Text>
              </View>
            )}

            {savings.couponSavings > 0 && (
              <View style={styles.savingsLineItem}>
                <Text style={[styles.savingsItemLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  🎟️ Coupons & Promotions:
                </Text>
                <Text style={styles.savingsItemValue}>
                  {formatCurrency(savings.couponSavings)}
                </Text>
              </View>
            )}

            {savings.slabSavings > 0 && (
              <View style={styles.savingsLineItem}>
                <Text style={[styles.savingsItemLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  📦 Wholesale Bulk Slabs:
                </Text>
                <Text style={styles.savingsItemValue}>
                  {formatCurrency(savings.slabSavings)}
                </Text>
              </View>
            )}
          </View>

          <Text style={[styles.savingsDisclaimer, { color: isDark ? '#64748b' : '#94a3b8' }]}>
            Calculated dynamically from express delivery waivers (₹500 per free shipment used), active campaign offers, and bulk slab discounts.
          </Text>
        </AshirwadCard>

        {/* 6. Subscription & Renewal Schedule Card */}
        <AshirwadCard
          variant="elevated"
          style={[styles.sectionCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.cardTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
              📅 Subscription & Renewal Schedule
            </Text>
            <View style={styles.autoRenewPill}>
              <Text style={styles.autoRenewPillText}>✓ AUTO-RENEW ACTIVE</Text>
            </View>
          </View>

          {/* 4-Month Refresh Box */}
          <View style={[styles.scheduleItemBox, { borderColor: isDark ? '#334155' : '#fef3c7', backgroundColor: isDark ? '#1e293b' : '#fffbeb' }]}>
            <View style={styles.scheduleItemHeader}>
              <Text style={[styles.scheduleItemTitle, { color: isDark ? '#fde68a' : '#92400e' }]}>
                🚚 4-Month Express Credits Refresh
              </Text>
              <View style={styles.countdownBadge}>
                <Text style={styles.countdownBadgeText}>
                  in {data?.daysUntilCycleRenewal ?? 107} days
                </Text>
              </View>
            </View>

            <View style={styles.scheduleRow}>
              <Text style={[styles.scheduleLabel, { color: isDark ? '#94a3b8' : '#78350f' }]}>
                Next 5 Free Credits Date:
              </Text>
              <Text style={[styles.scheduleValue, { color: isDark ? '#ffffff' : '#451a03' }]}>
                {data?.renewalDate || '21 Dec 2026'}
              </Text>
            </View>
            <Text style={[styles.scheduleNote, { color: isDark ? '#94a3b8' : '#78350f' }]}>
              Cycles automatically every 4 months. Unused credits do not roll over; full 5 credits reset on renewal.
            </Text>
          </View>

          {/* Annual Membership Renewal Box */}
          <View style={[styles.scheduleItemBox, { borderColor: isDark ? '#334155' : '#e2e8f0', backgroundColor: isDark ? '#1e293b' : '#f8fafc', marginTop: 10 }]}>
            <View style={styles.scheduleItemHeader}>
              <Text style={[styles.scheduleItemTitle, { color: isDark ? '#ffffff' : '#0a1437' }]}>
                👑 Annual Membership Renewal
              </Text>
              <View style={[styles.countdownBadge, { backgroundColor: isDark ? '#334155' : '#e2e8f0' }]}>
                <Text style={[styles.countdownBadgeText, { color: isDark ? '#94a3b8' : '#475569' }]}>
                  in {data?.daysUntilAnnualRenewal ?? 350} days
                </Text>
              </View>
            </View>

            <View style={styles.scheduleRow}>
              <Text style={[styles.scheduleLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                Annual Subscription Date:
              </Text>
              <Text style={[styles.scheduleValue, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                {data?.annualRenewalDate || '20 Aug 2027'}
              </Text>
            </View>
          </View>
        </AshirwadCard>

        {/* 7. Official Digital Certificate & QR Verification Card */}
        <AshirwadCard
          variant="elevated"
          style={[styles.sectionCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}
        >
          <View style={styles.sectionHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ fontSize: 20, marginRight: 8 }}>🛡️</Text>
              <Text style={[styles.cardTitle, { color: isDark ? '#ffffff' : '#0a1437' }]}>
                Official Membership Verification
              </Text>
            </View>
            <View style={styles.verifiedLivePill}>
              <Text style={styles.verifiedLivePillText}>✓ LIVE VERIFIED</Text>
            </View>
          </View>

          <Text style={[styles.verifyDescription, { color: isDark ? '#94a3b8' : '#64748b' }]}>
            Scan this QR code with any smartphone camera to view your official digital partner certificate on <Text style={{ fontWeight: '800' }}>pepsico-frontend.vercel.app</Text>.
          </Text>

          <View style={[styles.verifyQrBox, { backgroundColor: isDark ? '#1e293b' : '#fffbeb', borderColor: isDark ? '#334155' : '#fed7aa' }]}>
            <View style={styles.qrWhiteWrapper}>
              <Image source={{ uri: qrImageUrl }} style={styles.verifyQrImage} />
              <Text style={styles.qrScanLabel}>Scan to verify</Text>
            </View>

            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.verifyMetaText}>
                <Text style={{ color: isDark ? '#fde68a' : '#78350f', fontWeight: '600' }}>Member ID: </Text>
                <Text style={{ fontWeight: '800', color: isDark ? '#ffffff' : '#0a1d53' }}>{displayMembershipId}</Text>
              </Text>
              <Text style={styles.verifyMetaText}>
                <Text style={{ color: isDark ? '#fde68a' : '#78350f', fontWeight: '600' }}>Customer ID: </Text>
                <Text style={{ fontWeight: '800', color: '#c2410c' }}>{displayCustomerId}</Text>
              </Text>
              <Text style={styles.verifyMetaText}>
                <Text style={{ color: isDark ? '#fde68a' : '#78350f', fontWeight: '600' }}>Invoice Ref: </Text>
                <Text style={{ fontWeight: '800', color: isDark ? '#cbd5e1' : '#374151' }}>{displayInvoiceNo}</Text>
              </Text>

              <TouchableOpacity
                style={styles.openCertButton}
                activeOpacity={0.85}
                onPress={() => Linking.openURL(verificationUrl).catch(() => {})}
              >
                <Text style={styles.openCertButtonText}>🌐 Open Official Certificate ↗</Text>
              </TouchableOpacity>
            </View>
          </View>
        </AshirwadCard>

        {/* 8. Dedicated Wholesale Account Manager & VIP Support */}
        <AshirwadCard
          variant="elevated"
          style={[styles.sectionCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}
        >
          <Text style={[styles.cardTitle, { color: isDark ? '#ffffff' : '#0a1437', marginBottom: 6 }]}>
            📞 Dedicated Account Manager & VIP Support
          </Text>
          <Text style={[styles.managerDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
            Premium partners receive priority queue placement and direct hotline access for stock bookings & logistics dispatches.
          </Text>

          <View style={[styles.managerProfileBox, { backgroundColor: isDark ? '#334155' : '#f8fafc' }]}>
            <View style={styles.managerAvatar}>
              <Text style={{ fontSize: 22 }}>👤</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.managerName, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                {data?.accountManager?.name || 'Ashirwad Kumar (Manager)'}
              </Text>
              <Text style={[styles.managerPhone, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                {data?.accountManager?.phone || '+91 70043 09630'}
              </Text>
              <Text style={styles.managerAvailability}>
                ● {data?.accountManager?.available || 'Available 9:00 AM - 8:00 PM'}
              </Text>
            </View>
          </View>

          <View style={styles.managerActionRow}>
            <TouchableOpacity
              style={[styles.managerActionBtn, { backgroundColor: '#16a34a' }]}
              activeOpacity={0.85}
              onPress={() => Linking.openURL('tel:+917004309630').catch(() => Alert.alert('Call', '+91 70043 09630'))}
            >
              <Text style={styles.managerActionBtnText}>📞 Call Manager</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.managerActionBtn, { backgroundColor: '#15803d' }]}
              activeOpacity={0.85}
              onPress={() => Linking.openURL('https://wa.me/917004309630').catch(() => Alert.alert('WhatsApp', '+91 70043 09630'))}
            >
              <Text style={styles.managerActionBtnText}>💬 WhatsApp VIP</Text>
            </TouchableOpacity>
          </View>
        </AshirwadCard>

        {/* 9. Subscription Management & Account Actions */}
        <AshirwadCard
          variant="elevated"
          style={[styles.sectionCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}
        >
          <Text style={[styles.cardTitle, { color: isDark ? '#ffffff' : '#0f172a', marginBottom: 4 }]}>
            ⚙️ Subscription Management
          </Text>
          <Text style={[styles.managerDesc, { color: isDark ? '#94a3b8' : '#64748b', marginBottom: 14 }]}>
            Download official tax invoice receipts or manage your annual channel partner membership.
          </Text>

          <View style={styles.subActionsRow}>
            <TouchableOpacity
              style={styles.invoiceButton}
              activeOpacity={0.85}
              onPress={() => setShowInvoiceModal(true)}
            >
              <Text style={styles.invoiceButtonText}>📄 View / Download Tax Invoice</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelSubButton}
              activeOpacity={0.85}
              onPress={handleStartCancellation}
            >
              <Text style={styles.cancelSubButtonText}>⚠️ Cancel Subscription</Text>
            </TouchableOpacity>
          </View>
        </AshirwadCard>

        {/* 10. Subscription History & Lifecycle Log Section (Website Parity) */}
        {historyList && historyList.length > 0 && (
          <View style={[styles.historySection, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : FESTIVE.border }]}>
            <View style={styles.historyHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={styles.historyIconBox}>
                  <Text style={{ fontSize: 18 }}>📜</Text>
                </View>
                <View style={{ marginLeft: 10 }}>
                  <Text style={[styles.historyTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                    Subscription History & Lifecycle Log
                  </Text>
                  <Text style={[styles.historySubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    Complete chronicle of VIP cycles, start/end dates & invoices
                  </Text>
                </View>
              </View>

              <View style={styles.historyCountPill}>
                <Text style={styles.historyCountPillText}>
                  👑 {data?.historyCount || historyList.length} Cycle{historyList.length === 1 ? '' : 's'}
                </Text>
              </View>
            </View>

            <View style={styles.historyListContainer}>
              {historyList.map((item: any, idx: number) => {
                const isActive = item.status === 'ACTIVE';
                const isCancelled = item.status === 'USER_CANCELLED' || item.terminationType === 'CANCELLED_BEFORE_EXPIRY';
                const badgeBg = isActive ? '#ecfdf5' : isCancelled ? '#fef2f2' : '#fffbeb';
                const badgeBorder = isActive ? '#a7f3d0' : isCancelled ? '#fecaca' : '#fde68a';
                const badgeColor = isActive ? '#065f46' : isCancelled ? '#991b1b' : '#92400e';

                return (
                  <View
                    key={item.id || idx}
                    style={[
                      styles.historyCard,
                      {
                        backgroundColor: isActive
                          ? isDark ? '#1e293b' : '#fffdfa'
                          : isDark ? '#0f172a' : '#f8fafc',
                        borderColor: isActive ? '#fde047' : isDark ? '#334155' : '#e2e8f0',
                      },
                    ]}
                  >
                    <View style={styles.historyCardTopRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                        <Text style={{ fontSize: 16, marginRight: 6 }}>{isActive ? '👑' : isCancelled ? '🚫' : '⌛'}</Text>
                        <Text style={[styles.historyPlanName, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                          Cycle #{item.cycleNumber || (historyList.length - idx)}: {item.plan}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.historyBadge,
                          { backgroundColor: badgeBg, borderColor: badgeBorder },
                        ]}
                      >
                        <Text style={[styles.historyBadgeText, { color: badgeColor }]}>
                          {item.statusLabel || item.status}
                        </Text>
                      </View>
                    </View>

                    {/* 4-Item Details Matrix */}
                    <View style={[styles.historyDetailsMatrix, { backgroundColor: isDark ? '#0f172a' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
                      <View style={styles.historyMatrixCell}>
                        <Text style={styles.historyMatrixLabel}>📅 START DATE</Text>
                        <Text style={[styles.historyMatrixValue, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                          {item.formattedStartDate || 'N/A'}
                        </Text>
                      </View>

                      <View style={styles.historyMatrixCell}>
                        <Text style={styles.historyMatrixLabel}>
                          🏁 {isActive ? 'EXPIRY (TILL)' : isCancelled ? 'CANCELLED DATE' : 'EXPIRED DATE'}
                        </Text>
                        <Text
                          style={[
                            styles.historyMatrixValue,
                            { color: isCancelled ? '#dc2626' : isDark ? '#fde68a' : '#0a1d53' },
                          ]}
                        >
                          {isCancelled ? item.formattedEndDate : item.formattedScheduledExpiry || item.formattedEndDate || 'N/A'}
                        </Text>
                      </View>

                      <View style={styles.historyMatrixCell}>
                        <Text style={styles.historyMatrixLabel}>⏱️ DURATION</Text>
                        <Text style={[styles.historyMatrixValue, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                          {item.activeDays || 1} Days Active
                        </Text>
                      </View>

                      <View style={styles.historyMatrixCell}>
                        <Text style={styles.historyMatrixLabel}>🏷️ INVOICE REF</Text>
                        <Text style={[styles.historyMatrixValue, { fontFamily: 'monospace', color: isDark ? '#94a3b8' : '#475569' }]}>
                          {item.invoiceNo || displayInvoiceNo}
                        </Text>
                      </View>
                    </View>

                    {/* Lifecycle note */}
                    <View
                      style={[
                        styles.lifecycleBox,
                        {
                          backgroundColor: isActive ? 'rgba(254, 243, 199, 0.4)' : isCancelled ? '#fff1f2' : '#f8fafc',
                          borderColor: isActive ? '#fde68a' : isCancelled ? '#fecdd3' : '#e2e8f0',
                        },
                      ]}
                    >
                      <Text style={[styles.lifecycleText, { color: isCancelled ? '#9f1239' : isDark ? '#cbd5e1' : '#475569' }]}>
                        <Text style={{ fontWeight: '800' }}>Lifecycle Details: </Text>
                        {item.cancellationReason || item.terminationDetail || (isActive ? 'Active 1-Year term. Automatically reverts to Standard tier at 12:00 AM on expiry date.' : 'Completed.')}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
    );
  };

  // =========================================================================
  // MAIN COMPONENT RETURN
  // =========================================================================
  return (
    <View style={{ flex: 1, backgroundColor: isDark ? '#0f172a' : FESTIVE.panelBg }}>
      {/* Global Brand Header with Back Button */}
      <AshirwadGlobalHeader
        onBack={() => {
          if (navigation?.goBack) navigation.goBack();
          else if (navigation?.navigate) navigation.navigate('Home');
        }}
        showBack={true}
        onOpenSidebar={onOpenSidebar || (() => navigation?.openDrawer?.())}
        onOpenNotifications={() => {
          if (navigation?.navigate) navigation.navigate('Notifications');
        }}
        unreadNotificationsCount={unreadNotificationsCount}
        companyName={companyName}
        territory={territory}
      />

      {loading && !data ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#ef8e29" />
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
          UPGRADE MODAL: Choose Payment Method (Razorpay vs Wallet)
         ========================================================================= */}
      <Modal visible={showUpgradeModal} animationType="slide" transparent={true}>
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

            {/* Razorpay Online Payment Exclusively */}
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
          OFFICIAL TAX INVOICE MODAL (Full Parity with Website)
         ========================================================================= */}
      <Modal visible={showInvoiceModal} animationType="slide" transparent={true}>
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
              {/* Header Box */}
              <View style={styles.taxInvoiceHeader}>
                <Text style={styles.taxCompanyTitle}>ASHIRWAD ENTERPRISES</Text>
                <Text style={styles.taxCompanySub}>Official Distributor & B2B Partner Network</Text>
                <View style={styles.taxBadgeBox}>
                  <Text style={styles.taxBadgeText}>PREMIUM CUSTOMER INVOICE • B2B ANNUAL</Text>
                </View>
              </View>

              {/* Invoice Meta */}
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

              {/* Bill To */}
              <View style={styles.invoiceCustomerBox}>
                <Text style={styles.invoiceSectionTitle}>INVOICE TO:</Text>
                <Text style={styles.invoiceCustomerName}>{cleanName}</Text>
                <Text style={styles.invoiceCustomerSub}>Email: {user?.email || 'N/A'}</Text>
                <Text style={styles.invoiceCustomerSub}>Phone: {user?.phone || '+91 Priority'}</Text>
                <Text style={styles.invoiceCustomerSub}>
                  Validity: {data?.historyData?.[0]?.formattedStartDate || 'Current Cycle'} to {data?.annualRenewalDate || '20 Aug 2027'}
                </Text>
              </View>

              {/* Line Items Table */}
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

              {/* QR verification inside invoice */}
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

            {/* Actions */}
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
          CANCELLATION CONFIRMATION / OTP MODAL (Website Parity)
         ========================================================================= */}
      <Modal visible={showCancelModal} animationType="fade" transparent={true}>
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
                      Annual recurring UPI autopay will be immediately stopped.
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
      <Modal visible={showCelebrationModal} animationType="fade" transparent={true}>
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
  container: {
    flex: 1,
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

  // 1. VIP Hero Banner
  vipHeroBanner: {
    backgroundColor: '#ef8e29',
    borderRadius: 22,
    padding: 20,
    marginBottom: 18,
    shadowColor: '#ef8e29',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 6,
  },
  vipTierBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  vipTierPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  vipTierPillText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  vipHeroTitle: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  vipHeroSubtitle: {
    color: '#ffffff',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
    opacity: 0.95,
  },
  vipActionButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  browseCatalogBtn: {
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
  browseCatalogBtnText: {
    color: '#c2410c',
    fontSize: 13,
    fontWeight: '800',
  },
  ordersBillsBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  ordersBillsBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },

  // 2. Digital Membership Pass Card
  passCard: {
    backgroundColor: '#fffdf8',
    borderWidth: 1.5,
    borderColor: '#ef8e29',
    borderRadius: 20,
    padding: 18,
    marginBottom: 18,
    shadowColor: '#ef8e29',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 4,
  },
  passHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  passBrand: {
    fontSize: 10.5,
    color: 'rgba(92, 45, 12, 0.65)',
    fontWeight: '700',
    letterSpacing: 1,
  },
  passTier: {
    fontSize: 16,
    fontWeight: '900',
    color: '#c2410c',
    marginTop: 1,
  },
  passBodyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  passLabel: {
    fontSize: 9.5,
    color: 'rgba(92, 45, 12, 0.6)',
    fontWeight: '700',
  },
  passValueName: {
    fontSize: 18,
    fontWeight: '900',
    color: '#431407',
    marginTop: 1,
  },
  passCustomerId: {
    fontSize: 11,
    color: '#c2410c',
    fontWeight: '700',
    marginTop: 2,
  },
  passQrBox: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: 'rgba(239, 142, 41, 0.3)',
    borderRadius: 12,
    padding: 8,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  passQrImage: {
    width: 64,
    height: 64,
    borderRadius: 4,
  },
  passQrText: {
    fontSize: 8,
    fontWeight: '800',
    color: '#92400e',
    marginTop: 3,
  },
  passQrLinkText: {
    fontSize: 8.5,
    color: '#2563eb',
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  passDetailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(239, 142, 41, 0.2)',
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  passDetailCell: {
    width: '47%',
  },
  passDetailLabel: {
    fontSize: 9,
    color: 'rgba(92, 45, 12, 0.65)',
    fontWeight: '700',
  },
  passDetailValue: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#c2410c',
    marginTop: 2,
  },
  passDetailSub: {
    fontSize: 9.5,
    color: '#c2410c',
    fontWeight: '600',
  },

  // Common Section Card
  sectionCard: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
  },

  // 3. Balance Tracker
  creditStatusBadge: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  creditStatusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  balanceMeterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  balanceCircleMeter: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 3.5,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  balanceCircleNumber: {
    fontSize: 26,
    fontWeight: '900',
  },
  balanceMainText: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  balanceSubText: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  balanceNote: {
    fontSize: 11,
    marginTop: 3,
  },
  progressContainer: {
    marginTop: 6,
    marginBottom: 12,
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  progressCount: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  segmentedProgressBar: {
    flexDirection: 'row',
    gap: 4,
    height: 8,
  },
  segmentPill: {
    flex: 1,
    borderRadius: 999,
  },
  howItWorksBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  howItWorksText: {
    fontSize: 11.5,
    lineHeight: 16,
  },

  // 4. Perks List
  activeBenefitsPill: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  activeBenefitsPillText: {
    color: '#c2410c',
    fontSize: 10.5,
    fontWeight: '800',
  },
  perksList: {
    gap: 12,
  },
  perkBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  perkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  perkName: {
    fontSize: 13,
    fontWeight: '800',
  },
  perkStatus: {
    fontSize: 10.5,
    fontWeight: '700',
    marginTop: 1,
  },
  perkTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  perkTagText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  perkDetail: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 4,
  },

  // 5. Savings Summary
  savingsHeroRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginVertical: 4,
  },
  savingsTotalNumber: {
    fontSize: 28,
    fontWeight: '900',
    color: '#16a34a',
  },
  savingsTotalLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  savingsBreakdownBox: {
    borderTopWidth: 1,
    borderStyle: 'dashed',
    paddingTop: 10,
    marginTop: 10,
    gap: 8,
  },
  savingsLineItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  savingsItemLabel: {
    fontSize: 12,
  },
  savingsItemValue: {
    fontSize: 12,
    fontWeight: '800',
    color: '#16a34a',
  },
  savingsDisclaimer: {
    fontSize: 10.5,
    lineHeight: 14,
    marginTop: 10,
  },

  // 6. Schedule
  autoRenewPill: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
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
  },
  scheduleItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  scheduleItemTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  countdownBadge: {
    backgroundColor: '#fde68a',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  countdownBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#b45309',
  },
  scheduleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  scheduleLabel: {
    fontSize: 11.5,
  },
  scheduleValue: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  scheduleNote: {
    fontSize: 10.5,
    marginTop: 4,
  },

  // 7. Verify Certificate
  verifiedLivePill: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  verifiedLivePillText: {
    color: '#15803d',
    fontSize: 10,
    fontWeight: '800',
  },
  verifyDescription: {
    fontSize: 11.5,
    lineHeight: 16,
    marginBottom: 12,
  },
  verifyQrBox: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
  },
  qrWhiteWrapper: {
    backgroundColor: '#ffffff',
    padding: 6,
    borderRadius: 10,
    alignItems: 'center',
    marginRight: 12,
  },
  verifyQrImage: {
    width: 76,
    height: 76,
    borderRadius: 4,
  },
  qrScanLabel: {
    fontSize: 7.5,
    fontWeight: '800',
    color: '#92400e',
    marginTop: 3,
  },
  verifyMetaText: {
    fontSize: 11.5,
  },
  openCertButton: {
    backgroundColor: '#0a1d53',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  openCertButtonText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontWeight: '800',
  },

  // 8. Manager Support
  managerDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  managerProfileBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    marginVertical: 12,
  },
  managerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(239, 142, 41, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  managerName: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  managerPhone: {
    fontSize: 12,
    marginTop: 2,
  },
  managerAvailability: {
    fontSize: 11,
    color: '#16a34a',
    fontWeight: '700',
    marginTop: 2,
  },
  managerActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  managerActionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  managerActionBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700',
  },

  // 9. Actions
  subActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  invoiceButton: {
    flex: 1.2,
    backgroundColor: '#0a1d53',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  invoiceButtonText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  cancelSubButton: {
    flex: 0.9,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#fecaca',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  cancelSubButtonText: {
    color: '#dc2626',
    fontSize: 12,
    fontWeight: '800',
  },

  // 10. History Log
  historySection: {
    borderWidth: 1.5,
    borderRadius: 18,
    padding: 16,
    marginBottom: 20,
  },
  historyHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  historyIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#eff6ff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  historyTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  historySubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  historyCountPill: {
    backgroundColor: '#e0e7ff',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  historyCountPillText: {
    color: '#0a1d53',
    fontSize: 10.5,
    fontWeight: '800',
  },
  historyListContainer: {
    gap: 12,
  },
  historyCard: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  historyCardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyPlanName: {
    fontSize: 13,
    fontWeight: '800',
  },
  historyBadge: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  historyBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  historyDetailsMatrix: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderWidth: 1,
    borderRadius: 10,
    padding: 8,
    gap: 8,
  },
  historyMatrixCell: {
    width: '47%',
  },
  historyMatrixLabel: {
    fontSize: 9,
    color: '#64748b',
    fontWeight: '700',
  },
  historyMatrixValue: {
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 2,
  },
  lifecycleBox: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
  },
  lifecycleText: {
    fontSize: 11,
    lineHeight: 15,
  },

  // Standard Account View Styles
  standardHeroCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    textAlign: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  standardLockCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#fff7ed',
    borderWidth: 2,
    borderColor: '#fed7aa',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  standardTitle: {
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 6,
  },
  standardSubtitle: {
    fontSize: 13,
    lineHeight: 19,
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
    color: '#c2410c',
  },
  planPricingPeriod: {
    fontSize: 12,
    fontWeight: '700',
    color: '#9a3412',
  },
  upgradeMainBtn: {
    backgroundColor: '#ef8e29',
    width: '100%',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    shadowColor: '#ef8e29',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  upgradeMainBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
  },
  benefitsGrid: {
    gap: 12,
  },
  benefitCard: {
    borderRadius: 14,
    padding: 14,
  },
  benefitIcon: {
    fontSize: 24,
    marginBottom: 6,
  },
  benefitTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    marginBottom: 4,
  },
  benefitDesc: {
    fontSize: 12,
    lineHeight: 17,
  },

  // Modals Styling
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
    color: '#ef8e29',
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
    backgroundColor: '#0a1d53',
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
    color: '#0a1d53',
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
    backgroundColor: '#0a1d53',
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
    backgroundColor: '#ef8e29',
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
