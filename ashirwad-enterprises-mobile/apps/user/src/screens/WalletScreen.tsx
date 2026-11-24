import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Modal,
  SafeAreaView,
  Share,
  Platform,
  Dimensions,
  Linking,
  BackHandler,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadCard } from '@ashirwad/ui';
import { cleanCustomerName } from '@ashirwad/utils';
import { walletApi, persistentCache } from '@ashirwad/api';
import { WalletTransaction, WalletData } from '@ashirwad/types';
import { AshirwadRazorpayModal, RazorpayModalOptions, RazorpayPaymentSuccessData } from '../components/AshirwadRazorpayModal';
import { BlurredAmbientBackground } from '../components/BlurredAmbientBackground';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ── Currency Formatter matching website (en-IN 2 decimals) ─────────────────────
const fmt = (n: number | string | undefined | null) =>
  `₹${parseFloat(String(n || 0)).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

// ── Transaction Categories matching website UserWallet.jsx ───────────────────
const txTypeLabel: Record<string, string> = {
  refund: 'Refund',
  cashback: 'Cashback',
  reward: 'Reward',
  manual_credit: 'Store Credit',
  adjustment: 'Adjustment',
  promotional: 'Promotional',
  purchase: 'Order Payment',
  manual_debit: 'Deducted',
  welcome_bonus: 'Welcome Bonus',
  topup: 'Wallet Top-Up',
};

const txTypeColor: Record<string, string> = {
  refund: '#059669',
  cashback: '#059669',
  reward: '#ea580c',
  manual_credit: '#ea580c',
  adjustment: '#d97706',
  promotional: '#db2777',
  purchase: '#dc2626',
  manual_debit: '#dc2626',
  welcome_bonus: '#059669',
  topup: '#4f46e5',
};

const txTypeIcon: Record<string, string> = {
  refund: '↩️',
  cashback: '💰',
  reward: '🎁',
  manual_credit: '🏪',
  adjustment: '⚙️',
  promotional: '🎉',
  purchase: '🛒',
  manual_debit: '➖',
  welcome_bonus: '🎊',
  topup: '➕',
};

function getTxTypeDetails(tx: WalletTransaction) {
  const reasonText = (tx.reason || tx.description || '').toLowerCase();
  const isTopup =
    tx.transaction_type === 'topup' ||
    reasonText.includes('top-up') ||
    reasonText.includes('topup') ||
    reasonText.includes('razorpay');

  if (isTopup) {
    return { label: 'Wallet Top-Up', icon: '➕', color: '#4f46e5' };
  }
  const t = tx.transaction_type || (tx.type === 'debit' ? 'purchase' : 'manual_credit');
  return {
    label: txTypeLabel[t] || t.replace(/_/g, ' '),
    icon: txTypeIcon[t] || '💳',
    color: txTypeColor[t] || '#64748b',
  };
}

// ── Quick Select Amounts matching website UserWallet.jsx ─────────────────────
const QUICK_AMOUNTS = [100, 200, 500, 1000, 2000, 5000];

export const WalletScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme, isDark } = useTheme();
  const { user } = useAuth();

  // State with instant 0ms cached initialization
  const cachedWallet = persistentCache.getSync<WalletData>(persistentCache.getUserKey(user?.id, 'wallet_metrics'));
  const cachedTxs = persistentCache.getSync<WalletTransaction[]>(persistentCache.getUserKey(user?.id, 'wallet_transactions'));

  const [wallet, setWallet] = useState<WalletData | null>(() => cachedWallet || null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>(() => cachedTxs || []);
  const [loading, setLoading] = useState(() => !cachedWallet);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filter tabs: 'all' | 'credit' | 'debit'
  const [filter, setFilter] = useState<'all' | 'credit' | 'debit'>('all');

  // Top Up Modal State
  const [showTopupModal, setShowTopupModal] = useState(false);
  const [topupAmount, setTopupAmount] = useState('1000');
  const [topupSubmitting, setTopupSubmitting] = useState(false);
  const [topupError, setTopupError] = useState('');
  const [topupSuccess, setTopupSuccess] = useState('');

  // Executive Statement Modal State
  const [showStatementModal, setShowStatementModal] = useState(false);
  const [statementPeriod, setStatementPeriod] = useState<'7d' | '30d' | 'all'>('30d');

  // Official Razorpay Gateway Modal
  const [showRazorpayModal, setShowRazorpayModal] = useState(false);
  const [razorpayOptions, setRazorpayOptions] = useState<RazorpayModalOptions | null>(null);

  // Hardware and navigation back press handling for open modal dialogs
  useEffect(() => {
    const onBackPress = () => {
      if (showTopupModal) {
        setShowTopupModal(false);
        return true;
      }
      if (showStatementModal) {
        setShowStatementModal(false);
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
  }, [navigation, showTopupModal, showStatementModal]);

  // Load wallet metrics + transactions
  const loadWalletData = useCallback(async (forceRefresh = false) => {
    if (!user?.id) {
      setWallet(null);
      setTransactions([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      setError(null);
      const [walletMetrics, txs] = await Promise.all([
        walletApi.getWallet(user.id, forceRefresh).catch(() => ({
          balance: 0,
          total_cashback: 0,
          total_refunds: 0,
          total_spent: 0,
          pending_credits: 0,
        })),
        walletApi.getTransactions(user.id, forceRefresh).catch(() => []),
      ]);

      if (walletMetrics) {
        setWallet(walletMetrics);
      }

      const safeTxs = Array.isArray(txs)
        ? txs
        : Array.isArray((txs as any)?.transactions)
        ? (txs as any).transactions
        : [];
      setTransactions(safeTxs);
    } catch (err: any) {
      console.warn('Failed to load wallet data:', err);
      setError(err?.message || 'Failed to load wallet data');
      if (!wallet) setTransactions([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadWalletData(false);
  }, [loadWalletData]);

  // Filtered transactions based on active tab
  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (filter === 'credit') return tx.type === 'credit';
      if (filter === 'debit') return tx.type === 'debit';
      return true;
    });
  }, [transactions, filter]);

  // Statement filtered transactions
  const statementTransactions = useMemo(() => {
    if (statementPeriod === 'all') return transactions;
    const now = Date.now();
    const days = statementPeriod === '7d' ? 7 : 30;
    const cutoff = now - days * 24 * 60 * 60 * 1000;
    return transactions.filter((tx) => new Date(tx.created_at).getTime() >= cutoff);
  }, [transactions, statementPeriod]);

  // Statement computations
  const statementStats = useMemo(() => {
    let credits = 0;
    let debits = 0;
    for (const tx of statementTransactions) {
      if (tx.type === 'credit') credits += Number(tx.amount || 0);
      else if (tx.type === 'debit') debits += Number(tx.amount || 0);
    }
    return {
      credits,
      debits,
      net: credits - debits,
      count: statementTransactions.length,
    };
  }, [statementTransactions]);

  // Initiate Razorpay Order for Wallet Top-Up
  const handleInitiateTopup = async () => {
    const amt = parseFloat(topupAmount);
    if (!amt || amt < 10) {
      setTopupError('Minimum top-up is ₹10.');
      return;
    }
    if (amt > 100000) {
      setTopupError('Maximum top-up is ₹1,00,000 per transaction.');
      return;
    }
    if (!user?.id) {
      Alert.alert('Error', 'User session not found. Please log in.');
      return;
    }

    setTopupSubmitting(true);
    setTopupError('');

    try {
      const order = await walletApi.createTopupOrder(amt, user.id);
      if (!order?.order_id) {
        throw new Error('Failed to create Razorpay payment order on server.');
      }

      setRazorpayOptions({
        key: order.key_id,
        amount: order.amount,
        currency: order.currency || 'INR',
        name: 'Ashirwad Enterprises',
        description: `Wallet Top-Up — ${fmt(amt)}`,
        order_id: order.order_id,
        prefill: {
          name: cleanCustomerName(user.full_name) || 'Commercial Partner',
          email: user.email || '',
          contact: user.phone || '',
        },
        theme: { color: '#004b93' },
        config: {
          display: {
            hide: [
              { method: 'wallet' },
              { method: 'emi' },
              { method: 'paylater' },
            ],
            preferences: { show_default_blocks: true },
          },
        },
      });

      setShowTopupModal(false);
      setShowRazorpayModal(true);
    } catch (err: any) {
      setTopupError(err?.message || 'Could not initiate Razorpay checkout.');
    } finally {
      setTopupSubmitting(false);
    }
  };

  // Handle Razorpay Payment Success -> Backend HMAC Signature Verification
  const handleRazorpaySuccess = async (data: RazorpayPaymentSuccessData) => {
    setShowRazorpayModal(false);
    setLoading(true);

    try {
      const verifyRes = await walletApi.verifyTopup({
        razorpay_payment_id: data.razorpay_payment_id,
        razorpay_order_id: data.razorpay_order_id,
        razorpay_signature: data.razorpay_signature,
        amount: razorpayOptions?.amount || 0,
        userId: user?.id,
      });

      if (verifyRes?.success) {
        setTopupSuccess(
          `✅ ${fmt(verifyRes.credited)} successfully added to your wallet! New balance: ${fmt(verifyRes.new_balance)}`
        );
        setTopupAmount('1000');
        await loadWalletData();
      } else if (verifyRes?.already_credited) {
        Alert.alert(
          'Payment Already Credited',
          `This payment (${data.razorpay_payment_id}) has already been credited to your wallet.\n\nCurrent Balance: ${fmt(verifyRes.new_balance)}`
        );
        await loadWalletData();
      } else if (verifyRes?.refunded) {
        const refundAmt = Number(verifyRes.amount || ((razorpayOptions?.amount || 0) / 100));
        const refundId = verifyRes.razorpay_refund_id || 'Pending Processing';
        const refundStatus = (verifyRes.refund_status || 'Initiated').toUpperCase();
        const timeline = verifyRes.refund_timeline || '3–5 working days';

        Alert.alert(
          'Top-Up Auto-Refund Initiated ⚠️',
          `Your payment was captured by Razorpay, but wallet crediting could not be completed (${verifyRes.reason || 'Processing failure'}).\n\n` +
          `• Refund Amount: ${fmt(refundAmt)}\n` +
          `• Payment ID: ${data.razorpay_payment_id}\n` +
          `• Refund ID: ${refundId}\n` +
          `• Status: ${refundStatus}\n` +
          `• Timeline: Typically ${timeline} for your bank to credit funds back to your source account.\n\n` +
          `Wallet balance was NOT updated. Funds are protected and returning to your account.`,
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
      } else {
        Alert.alert(
          'Verification Notice ⚠️',
          `Payment was captured (ID: ${data.razorpay_payment_id}), but backend verification could not confirm the transaction: ${verifyRes?.error || 'Rejected by server'}.\n\n` +
          `• Wallet balance was NOT updated.\n` +
          `• If funds were deducted by your bank, they will be reconciled or refunded within typically 3–5 working days.`
        );
      }
    } catch (err: any) {
      const errData = err?.response?.data || {};
      if (errData?.refunded) {
        const refundAmt = Number(errData.amount || ((razorpayOptions?.amount || 0) / 100));
        const refundId = errData.razorpay_refund_id || 'Pending Processing';
        const refundStatus = (errData.refund_status || 'Initiated').toUpperCase();
        const timeline = errData.refund_timeline || '3–5 working days';

        Alert.alert(
          'Top-Up Auto-Refund Initiated ⚠️',
          `Your payment was received, but wallet crediting failed. An auto-refund has been initiated.\n\n` +
          `• Refund Amount: ${fmt(refundAmt)}\n` +
          `• Payment ID: ${data.razorpay_payment_id}\n` +
          `• Refund ID: ${refundId}\n` +
          `• Status: ${refundStatus}\n` +
          `• Timeline: Typically ${timeline} for bank processing.`,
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
      } else {
        Alert.alert(
          'Verification Failed ⛔',
          `Payment was captured (ID: ${data.razorpay_payment_id}) but backend verification failed: ${errData?.error || err?.message || 'Server error'}.\n\n` +
          `• Wallet balance was NOT updated.\n` +
          `• If funds were debited from your bank account, they will be automatically reconciled or refunded within typically 3–5 working days according to banking processing timelines.\n\n` +
          `Please contact distributor support with Payment ID: ${data.razorpay_payment_id}.`,
          [
            { text: 'Call Support', onPress: () => Linking.openURL('tel:+917004309630') },
            { text: 'OK' }
          ]
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRazorpayError = (err: any) => {
    setShowRazorpayModal(false);
    Alert.alert(
      'Payment Incomplete',
      err?.description || 'The payment could not be processed. No funds were deducted.'
    );
  };

  const handleRazorpayDismiss = () => {
    setShowRazorpayModal(false);
    Alert.alert(
      'Payment Cancelled',
      'You closed the Razorpay payment session. Your account was not charged.'
    );
  };

  // Export / Share Statement text report
  const handleShareStatement = async () => {
    try {
      const userName = cleanCustomerName(user?.full_name) || 'Valued Commercial Partner';
      const userEmail = user?.email || 'N/A';
      const dateStr = new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

      let text = `========================================\n`;
      text += `   ASHIRWAD ENTERPRISES - B2B WALLET    \n`;
      text += `       OFFICIAL ACCOUNT STATEMENT       \n`;
      text += `========================================\n`;
      text += `Customer: ${userName}\n`;
      text += `Email: ${userEmail}\n`;
      text += `Generated: ${dateStr}\n`;
      text += `Statement Period: ${statementPeriod === '7d' ? 'Last 7 Days' : statementPeriod === '30d' ? 'Last 30 Days' : 'All Time'}\n`;
      text += `Current Balance: ${fmt(wallet?.balance)}\n`;
      text += `Total Inflow (Credits): ${fmt(statementStats.credits)}\n`;
      text += `Total Outflow (Debits): ${fmt(statementStats.debits)}\n`;
      text += `Net Change: ${fmt(statementStats.net)}\n`;
      text += `Transactions Count: ${statementStats.count}\n\n`;
      text += `---------------- ITEMISED TRANSACTIONS ----------------\n`;

      if (statementTransactions.length === 0) {
        text += `No transactions during this period.\n`;
      } else {
        statementTransactions.forEach((tx, idx) => {
          const dt = tx.created_at
            ? new Date(tx.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
            : 'N/A';
          const typeSign = tx.type === 'credit' ? '+' : '-';
          const reason = tx.reason || tx.description || 'Transaction';
          text += `${idx + 1}. [${dt}] ${typeSign}${fmt(tx.amount)} | ${reason} | Bal: ${fmt(tx.closing_balance)}\n`;
          if (tx.order_id) text += `   Ref Order: #${tx.order_id.slice(0, 8).toUpperCase()}\n`;
          if (tx.payment_reference) text += `   Razorpay Ref: ${tx.payment_reference}\n`;
        });
      }

      text += `\n========================================\n`;
      text += `Ashirwad Enterprises · Authorized PepsiCo Network\n`;
      text += `Patna, Bihar, India · GSTIN: 10ABCDE1234F1Z5\n`;
      text += `========================================\n`;

      await Share.share({
        title: 'Ashirwad Enterprises Wallet Statement',
        message: text,
      });
    } catch (err: any) {
      console.warn('Share error:', err);
    }
  };

  return (
    <View style={[styles.safeArea, { backgroundColor: 'transparent' }]}>
      {/* ── Soft Ambient Background Glow Matching Reference ── */}
      <BlurredAmbientBackground />

      <ScrollView
        style={[styles.container, { backgroundColor: 'transparent' }]}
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
            onRefresh={() => {
              setRefreshing(true);
              loadWalletData(true);
            }}
            tintColor={theme.primary}
          />
        }
      >
        {/* ── Top Header Navigation Bar: 3 Horizontal Pills (Matches Reference Image) ── */}
        <View style={styles.topHeaderBar}>
          {/* Dashboard Back Pill */}
          <TouchableOpacity
            style={[
              styles.headerPillBtn,
              { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' },
            ]}
            onPress={() => navigation.navigate('Home')}
            activeOpacity={0.7}
          >
            <Text style={[styles.headerPillArrow, { color: theme.textPrimary }]}>←</Text>
            <Text style={[styles.headerPillText, { color: theme.textPrimary }]}>Dashboard</Text>
          </TouchableOpacity>

          {/* Commercial Wallet Active Pill */}
          <View
            style={[
              styles.headerPillActive,
              {
                backgroundColor: isDark ? 'rgba(37, 99, 235, 0.15)' : '#eff6ff',
                borderColor: isDark ? '#3b82f6' : '#93c5fd',
              },
            ]}
          >
            <Text style={styles.headerPillActiveIcon}>💳</Text>
            <Text style={[styles.headerPillActiveText, { color: isDark ? '#93c5fd' : '#1d4ed8' }]}>
              Commercial Wallet
            </Text>
          </View>

          {/* Statement Button Pill */}
          <TouchableOpacity
            style={[
              styles.headerPillBtn,
              { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' },
            ]}
            onPress={() => setShowStatementModal(true)}
            activeOpacity={0.7}
          >
            <Text style={styles.headerPillDocIcon}>📄</Text>
            <Text style={[styles.headerPillText, { color: theme.textPrimary }]}>Statement</Text>
          </TouchableOpacity>
        </View>

        {/* ── Success Notification Banner ── */}
        {!!topupSuccess && (
          <View style={styles.successBanner}>
            <View style={styles.successContent}>
              <Text style={styles.successIcon}>🎉</Text>
              <Text style={styles.successText}>{topupSuccess}</Text>
            </View>
            <TouchableOpacity onPress={() => setTopupSuccess('')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Text style={styles.closeSuccessText}>✕</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── Error Notification Banner ── */}
        {!!error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>⚠️ {error}</Text>
            <TouchableOpacity onPress={() => loadWalletData(true)} style={styles.retryBtn}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── Executive Metal Balance Card (Exact Reference Image Styling) ── */}
        <View style={styles.metalCardWrapper}>
          <View style={styles.metalCard}>
            {/* Ambient Glow Orbs */}
            <View style={styles.ambientGlowTopRight} />
            <View style={styles.ambientGlowBottomLeft} />

            {/* Card Header: Realistic EMV Chip & Brand Badge */}
            <View style={styles.cardHeaderRow}>
              {/* Gold EMV Chip & NFC */}
              <View style={styles.chipNfcRow}>
                <View style={styles.emvChip}>
                  <View style={styles.emvChipCore}>
                    <View style={styles.emvLineH} />
                    <View style={styles.emvLineV} />
                  </View>
                </View>
                <Text style={styles.nfcIcon}>📡</Text>
              </View>

              {/* Ashirwad Commercial Pay Brand Pill with Red Dot */}
              <View style={styles.brandPill}>
                <View style={styles.brandRedDot} />
                <Text style={styles.brandPillText}>ASHIRWAD COMMERCIAL PAY</Text>
              </View>
            </View>

            {/* Available Wallet Balance */}
            <View style={styles.balanceSection}>
              <Text style={styles.balanceLabel}>AVAILABLE WALLET BALANCE</Text>
              {loading && !wallet ? (
                <ActivityIndicator size="large" color="#ffffff" style={{ marginVertical: 12 }} />
              ) : (
                <Text style={styles.balanceAmountText}>{fmt(wallet?.balance)}</Text>
              )}

              {/* Full-width Frosted Glass "+ Add Money to Wallet" Button */}
              <TouchableOpacity
                style={styles.addMoneyGlassBtn}
                onPress={() => {
                  setShowTopupModal(true);
                  setTopupError('');
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.addMoneyPlusIcon}>+</Text>
                <Text style={styles.addMoneyBtnLabel}>Add Money to Wallet</Text>
              </TouchableOpacity>
            </View>

            {/* Card Footer Stacked Details matching reference image */}
            <View style={styles.cardFooterStacked}>
              <View style={styles.verifiedRow}>
                <View style={styles.activeGreenDot} />
                <Text style={styles.verifiedText}>Verified Commercial Partner</Text>
              </View>
              <View style={styles.autoDeductRow}>
                <Text style={styles.lightningIcon}>⚡</Text>
                <Text style={styles.autoDeductText}>Instant 1-Click Auto-Deduction</Text>
              </View>
            </View>
          </View>
        </View>

        {/* ── Key Metrics / Stats Grid (4 Executive Cards matching reference image) ── */}
        <View style={styles.statsGrid}>
          {/* Total Refunds */}
          <View style={[styles.statCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
            <View style={styles.statCardHeader}>
              <Text style={styles.statLabel}>TOTAL REFUNDS</Text>
              <View style={[styles.statIconBox, { backgroundColor: isDark ? '#064e3b' : '#ccfbf1', borderColor: isDark ? '#047857' : '#99f6e4' }]}>
                <Text style={styles.statIcon}>🔄</Text>
              </View>
            </View>
            <Text style={[styles.statValue, { color: '#059669' }]}>
              {fmt(wallet?.total_refunds)}
            </Text>
          </View>

          {/* Total Cashback */}
          <View style={[styles.statCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
            <View style={styles.statCardHeader}>
              <Text style={styles.statLabel}>TOTAL CASHBACK</Text>
              <View style={[styles.statIconBox, { backgroundColor: isDark ? '#78350f' : '#fef9c3', borderColor: isDark ? '#b45309' : '#fef08a' }]}>
                <Text style={styles.statIcon}>💸</Text>
              </View>
            </View>
            <Text style={[styles.statValue, { color: '#d97706' }]}>
              {fmt(wallet?.total_cashback)}
            </Text>
          </View>

          {/* Total Spent */}
          <View style={[styles.statCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
            <View style={styles.statCardHeader}>
              <Text style={styles.statLabel}>TOTAL SPENT</Text>
              <View style={[styles.statIconBox, { backgroundColor: isDark ? '#0c4a6e' : '#e0f2fe', borderColor: isDark ? '#0369a1' : '#bae6fd' }]}>
                <Text style={styles.statIcon}>🛒</Text>
              </View>
            </View>
            <Text style={[styles.statValue, { color: isDark ? '#38bdf8' : '#0284c7' }]}>
              {fmt(wallet?.total_spent)}
            </Text>
          </View>

          {/* Pending Credits */}
          <View style={[styles.statCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
            <View style={styles.statCardHeader}>
              <Text style={styles.statLabel}>PENDING CREDITS</Text>
              <View style={[styles.statIconBox, { backgroundColor: isDark ? '#581c87' : '#f3e8ff', borderColor: isDark ? '#7e22ce' : '#e9d5ff' }]}>
                <Text style={styles.statIcon}>⏳</Text>
              </View>
            </View>
            <Text style={[styles.statValue, { color: isDark ? '#c084fc' : '#7c3aed' }]}>
              {fmt(wallet?.pending_credits)}
            </Text>
          </View>
        </View>

        {/* ── Info / Tip Banner (Matches Reference Image) ── */}
        <View
          style={[
            styles.tipBanner,
            {
              backgroundColor: isDark ? 'rgba(254, 240, 138, 0.08)' : '#fffdf5',
              borderColor: isDark ? 'rgba(254, 240, 138, 0.25)' : '#fef08a',
            },
          ]}
        >
          <Text style={styles.tipIcon}>💡</Text>
          <Text style={[styles.tipText, { color: isDark ? '#fef08a' : '#92400e' }]}>
            <Text style={{ fontWeight: '800', color: isDark ? '#fde047' : '#78350f' }}>Your wallet balance</Text> is automatically applied at checkout. You can also receive instant refund credits for cancellations directly to this account.
          </Text>
        </View>

        {/* ── Transaction History Card (Matches Reference Image) ── */}
        <View style={[styles.ledgerCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
          {/* Card Header: Title + Pill Count + Filter By Date */}
          <View style={[styles.ledgerHeader, { borderBottomColor: isDark ? '#334155' : '#f1f5f9' }]}>
            <View style={styles.ledgerTitleGroup}>
              <Text style={[styles.ledgerTitle, { color: theme.textPrimary }]}>Transaction History</Text>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>{filteredTransactions.length}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.filterByDateBtn}
              onPress={() => setShowStatementModal(true)}
              activeOpacity={0.7}
            >
              <Text style={styles.filterByDateText}>Filter By Date ▾</Text>
            </TouchableOpacity>
          </View>

          {/* Filter Segmented Control: All, Credits, Debits */}
          <View style={styles.filterTabContainer}>
            <View style={[styles.filterPillGroup, { backgroundColor: isDark ? '#0f172a' : '#f1f5f9' }]}>
              {[
                { key: 'all', label: 'All' },
                { key: 'credit', label: 'Credits' },
                { key: 'debit', label: 'Debits' },
              ].map((tab) => (
                <TouchableOpacity
                  key={tab.key}
                  onPress={() => setFilter(tab.key as any)}
                  style={[
                    styles.filterTabBtn,
                    filter === tab.key && styles.filterTabBtnActive,
                  ]}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.filterTabBtnText,
                      filter === tab.key
                        ? styles.filterTabBtnTextActive
                        : { color: isDark ? '#94a3b8' : '#64748b' },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Ledger Items or Empty State */}
          {loading && !refreshing ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="small" color={theme.primary} />
              <Text style={[styles.loadingLedgerText, { color: theme.textMuted }]}>
                Updating transaction ledger...
              </Text>
            </View>
          ) : filteredTransactions.length === 0 ? (
            <View style={styles.emptyStateContainer}>
              {/* Dark circle with glowing rays icon matching reference */}
              <View style={styles.emptyRayCircle}>
                <Text style={styles.emptyRayIcon}>☼</Text>
              </View>
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>No transaction history found</Text>
              <Text style={[styles.emptySubtitle, { color: theme.textMuted }]}>
                Deposits, refunds, and order deductions{'\n'}will appear here.
              </Text>
              <TouchableOpacity
                style={styles.makeDepositBtn}
                onPress={() => {
                  setShowTopupModal(true);
                  setTopupError('');
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.makeDepositBtnText}>+ Make your first deposit</Text>
              </TouchableOpacity>
            </View>
          ) : (
            filteredTransactions.map((tx, idx) => {
              const details = getTxTypeDetails(tx);
              const isCredit = tx.type === 'credit';
              const isLast = idx === filteredTransactions.length - 1;

              return (
                <View
                  key={tx.id || String(idx)}
                  style={[
                    styles.txItemRow,
                    !isLast && { borderBottomColor: isDark ? '#1e293b' : '#f8fafc', borderBottomWidth: 1 },
                  ]}
                >
                  {/* Category Icon */}
                  <View
                    style={[
                      styles.txIconBox,
                      {
                        backgroundColor: isCredit ? (isDark ? '#064e3b' : '#ecfdf5') : (isDark ? '#7f1d1d' : '#fef2f2'),
                        borderColor: isCredit ? (isDark ? '#047857' : '#d1fae5') : (isDark ? '#991b1b' : '#fee2e2'),
                      },
                    ]}
                  >
                    <Text style={styles.txEmoji}>{details.icon}</Text>
                  </View>

                  {/* Transaction Metadata */}
                  <View style={styles.txMetaCol}>
                    <View style={styles.txTitleRow}>
                      <Text style={[styles.txTitleText, { color: theme.textPrimary }]} numberOfLines={1}>
                        {details.label}
                      </Text>
                      <View
                        style={[
                          styles.txTypeBadge,
                          {
                            backgroundColor: isCredit ? '#d1fae5' : '#fee2e2',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.txTypeBadgeText,
                            { color: isCredit ? '#065f46' : '#991b1b' },
                          ]}
                        >
                          {tx.type}
                        </Text>
                      </View>
                    </View>

                    {/* Reason / Description */}
                    {!!(tx.reason || tx.description) && (
                      <Text style={[styles.txReasonText, { color: isDark ? '#94a3b8' : '#475569' }]} numberOfLines={2}>
                        {tx.reason || tx.description}
                      </Text>
                    )}

                    {/* Order Reference Badge if linked */}
                    {!!tx.order_id && (
                      <View style={styles.orderRefRow}>
                        <View style={styles.orderRefBadge}>
                          <Text style={styles.orderRefText}>
                            Order: #{tx.order_id.slice(0, 8).toUpperCase()}
                          </Text>
                        </View>
                      </View>
                    )}

                    {/* Date and Time */}
                    <Text style={[styles.txTimestamp, { color: theme.textMuted }]}>
                      {tx.created_at
                        ? new Date(tx.created_at).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Recent'}
                    </Text>
                  </View>

                  {/* Amount and Closing Balance */}
                  <View style={styles.txAmountCol}>
                    <Text
                      style={[
                        styles.txAmountText,
                        { color: isCredit ? '#059669' : '#dc2626' },
                      ]}
                    >
                      {isCredit ? '+' : '-'}{fmt(tx.amount)}
                    </Text>
                    {tx.closing_balance !== undefined && tx.closing_balance !== null && (
                      <Text style={[styles.txClosingBal, { color: theme.textMuted }]}>
                        Bal: <Text style={{ fontWeight: '700', color: theme.textPrimary }}>{fmt(tx.closing_balance)}</Text>
                      </Text>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* ── Official Footer Notice (Matches Reference Image) ── */}
        <View style={styles.footerNoticeBox}>
          <Text style={[styles.footerNoticeText, { color: theme.textMuted }]}>
            Official Commercial Wallet Account • Ashirwad Enterprises Distribution Network
          </Text>
        </View>
      </ScrollView>

      {/* ── Top Up Wallet Modal (Exact Website Dialog) ── */}
      <Modal
        visible={showTopupModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!topupSubmitting) setShowTopupModal(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {/* Modal Header */}
            <View style={styles.modalHeaderRow}>
              <View style={styles.modalHeaderInfo}>
                <View style={styles.modalHeaderIconBox}>
                  <Text style={styles.modalHeaderEmoji}>💳</Text>
                </View>
                <View>
                  <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Top Up Wallet</Text>
                  <Text style={[styles.modalSub, { color: theme.textMuted }]}>Instant credit via Razorpay</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setShowTopupModal(false)}
                style={styles.modalCloseBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Text style={styles.modalCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Current Balance Row */}
            <View style={[styles.currentBalPreview, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: theme.border }]}>
              <Text style={[styles.currentBalLabel, { color: theme.textMuted }]}>Current Balance</Text>
              <Text style={styles.currentBalValue}>{fmt(wallet?.balance)}</Text>
            </View>

            {/* Quick Amount Select Grid (All 6 from website) */}
            <Text style={[styles.sectionTitleLabel, { color: theme.textMuted }]}>QUICK SELECT AMOUNT</Text>
            <View style={styles.quickSelectGrid}>
              {QUICK_AMOUNTS.map((a) => {
                const isSelected = topupAmount === String(a);
                return (
                  <TouchableOpacity
                    key={a}
                    onPress={() => {
                      setTopupAmount(String(a));
                      setTopupError('');
                    }}
                    style={[
                      styles.quickAmountBtn,
                      {
                        borderColor: isSelected ? '#004b93' : theme.border,
                        backgroundColor: isSelected ? (isDark ? '#1e3a8a' : '#eff6ff') : theme.card,
                      },
                    ]}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.quickAmountBtnText,
                        { color: isSelected ? (isDark ? '#93c5fd' : '#004b93') : theme.textPrimary },
                      ]}
                    >
                      {fmt(a)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Custom Amount Input */}
            <Text style={[styles.sectionTitleLabel, { color: theme.textMuted, marginTop: 16 }]}>
              OR ENTER CUSTOM AMOUNT (₹)
            </Text>
            <View style={[styles.customInputWrapper, { borderColor: theme.border, backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}>
              <Text style={styles.currencyPrefix}>₹</Text>
              <TextInput
                value={topupAmount}
                onChangeText={(val) => {
                  setTopupAmount(val);
                  setTopupError('');
                }}
                placeholder="Min ₹100, Max ₹50,000"
                placeholderTextColor={theme.textMuted}
                keyboardType="numeric"
                style={[styles.customAmountInput, { color: theme.textPrimary }]}
              />
            </View>

            {/* Validation Error Banner */}
            {!!topupError && (
              <View style={styles.topupErrorBanner}>
                <Text style={styles.topupErrorText}>⚠️ {topupError}</Text>
              </View>
            )}

            {/* Pay Button */}
            <TouchableOpacity
              style={[
                styles.paySubmitBtn,
                (!topupAmount || topupSubmitting) && styles.paySubmitBtnDisabled,
              ]}
              onPress={handleInitiateTopup}
              disabled={!topupAmount || topupSubmitting}
              activeOpacity={0.85}
            >
              {topupSubmitting ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.paySubmitBtnText}>
                  🔒 Pay {topupAmount ? fmt(parseFloat(topupAmount) || 0) : '₹0.00'} Securely
                </Text>
              )}
            </TouchableOpacity>

            {/* Security Note */}
            <Text style={styles.securityFootnote}>
              🔒 Secured by Razorpay · 256-bit Commercial Encryption
            </Text>
          </View>
        </View>
      </Modal>

      {/* ── Executive Statement Modal ── */}
      <Modal
        visible={showStatementModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowStatementModal(false)}
      >
        <SafeAreaView style={styles.statementModalContainer}>
          <View style={[styles.statementSheet, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {/* Header */}
            <View style={styles.statementHeader}>
              <View>
                <Text style={[styles.statementHeaderTitle, { color: theme.textPrimary }]}>
                  Commercial Statement
                </Text>
                <Text style={[styles.statementHeaderSub, { color: theme.textMuted }]}>
                  Ashirwad Enterprises B2B Ledger
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowStatementModal(false)}
                style={styles.statementCloseBtn}
              >
                <Text style={styles.statementCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Period Selector Tabs */}
            <View style={styles.periodTabsRow}>
              {[
                { key: '7d', label: 'Last 7 Days' },
                { key: '30d', label: 'Last 30 Days' },
                { key: 'all', label: 'All Time' },
              ].map((p) => (
                <TouchableOpacity
                  key={p.key}
                  onPress={() => setStatementPeriod(p.key as any)}
                  style={[
                    styles.periodTab,
                    statementPeriod === p.key && styles.periodTabActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.periodTabText,
                      statementPeriod === p.key && styles.periodTabTextActive,
                    ]}
                  >
                    {p.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Statement Summary Card */}
            <View style={styles.statementSummaryBox}>
              <View style={styles.summaryRow}>
                <View style={styles.summaryCol}>
                  <Text style={styles.summaryColLabel}>TOTAL CREDITS</Text>
                  <Text style={[styles.summaryColValue, { color: '#059669' }]}>
                    +{fmt(statementStats.credits)}
                  </Text>
                </View>
                <View style={styles.summaryCol}>
                  <Text style={styles.summaryColLabel}>TOTAL DEBITS</Text>
                  <Text style={[styles.summaryColValue, { color: '#dc2626' }]}>
                    -{fmt(statementStats.debits)}
                  </Text>
                </View>
                <View style={styles.summaryCol}>
                  <Text style={styles.summaryColLabel}>CLOSING BAL</Text>
                  <Text style={[styles.summaryColValue, { color: '#004b93' }]}>
                    {fmt(wallet?.balance)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Statement Items List */}
            <ScrollView style={styles.statementScroll}>
              {statementTransactions.length === 0 ? (
                <View style={{ padding: 30, alignItems: 'center' }}>
                  <Text style={{ fontSize: 28, marginBottom: 8 }}>📄</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 13 }}>No records in this period.</Text>
                </View>
              ) : (
                statementTransactions.map((tx, idx) => {
                  const isCredit = tx.type === 'credit';
                  return (
                    <View
                      key={tx.id || String(idx)}
                      style={[
                        styles.statementItemRow,
                        { borderBottomColor: isDark ? '#334155' : '#f1f5f9' },
                      ]}
                    >
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text style={[styles.statementItemTitle, { color: theme.textPrimary }]}>
                          {tx.reason || tx.description || 'Commercial Adjustment'}
                        </Text>
                        <Text style={[styles.statementItemDate, { color: theme.textMuted }]}>
                          {tx.created_at ? new Date(tx.created_at).toLocaleString('en-IN') : 'Recent'}
                        </Text>
                        {!!tx.order_id && (
                          <Text style={styles.statementOrderTag}>
                            Order: #{tx.order_id.slice(0, 8).toUpperCase()}
                          </Text>
                        )}
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text
                          style={[
                            styles.statementItemAmount,
                            { color: isCredit ? '#059669' : '#dc2626' },
                          ]}
                        >
                          {isCredit ? '+' : '-'}{fmt(tx.amount)}
                        </Text>
                        <Text style={[styles.statementItemBal, { color: theme.textMuted }]}>
                          Bal: {fmt(tx.closing_balance)}
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>

            {/* Statement Modal Actions */}
            <View style={styles.statementActionRow}>
              <TouchableOpacity
                style={styles.shareStatementBtn}
                onPress={handleShareStatement}
                activeOpacity={0.85}
              >
                <Text style={styles.shareStatementBtnText}>📤 Export / Share Statement</Text>
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </Modal>

      {/* ── Official Razorpay Modal ── */}
      <AshirwadRazorpayModal
        visible={showRazorpayModal}
        options={razorpayOptions}
        onSuccess={handleRazorpaySuccess}
        onError={handleRazorpayError}
        onDismiss={handleRazorpayDismiss}
      />
    </View>
  );
};

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 160,
  },

  // Top Header Navigation Bar
  topHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 6,
  },
  headerPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  headerPillArrow: {
    fontSize: 13,
    fontWeight: '800',
  },
  headerPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  headerPillActive: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 1,
  },
  headerPillActiveIcon: {
    fontSize: 13,
  },
  headerPillActiveText: {
    fontSize: 12,
    fontWeight: '800',
  },
  headerPillDocIcon: {
    fontSize: 13,
  },

  // Success and Error Banners
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#6ee7b7',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    marginBottom: 16,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 2,
  },
  successContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 10,
  },
  successIcon: {
    fontSize: 18,
  },
  successText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#065f46',
    flex: 1,
  },
  closeSuccessText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#059669',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 16,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#b91c1c',
    flex: 1,
    marginRight: 8,
  },
  retryBtn: {
    backgroundColor: '#dc2626',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 6,
  },
  retryBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '700',
  },

  // Executive Metal Balance Card
  metalCardWrapper: {
    marginBottom: 16,
    shadowColor: '#061c47',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.32,
    shadowRadius: 20,
    elevation: 8,
  },
  metalCard: {
    backgroundColor: '#062057',
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
    position: 'relative',
  },
  ambientGlowTopRight: {
    position: 'absolute',
    top: -50,
    right: -40,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(0,140,240,0.25)',
  },
  ambientGlowBottomLeft: {
    position: 'absolute',
    bottom: -50,
    left: -40,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(220,38,38,0.18)',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  chipNfcRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  emvChip: {
    width: 38,
    height: 28,
    backgroundColor: '#f59e0b',
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#b45309',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emvChipCore: {
    width: 26,
    height: 18,
    borderWidth: 0.75,
    borderColor: '#78350f',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emvLineH: {
    position: 'absolute',
    width: '100%',
    height: 0.75,
    backgroundColor: '#78350f',
  },
  emvLineV: {
    position: 'absolute',
    height: '100%',
    width: 0.75,
    backgroundColor: '#78350f',
  },
  nfcIcon: {
    fontSize: 16,
    opacity: 0.85,
    color: '#ffffff',
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.26)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  brandRedDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#ef4444',
  },
  brandPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 0.6,
  },
  balanceSection: {
    marginBottom: 16,
  },
  balanceLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.75)',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  balanceAmountText: {
    fontSize: 36,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: -0.5,
    lineHeight: 42,
  },
  addMoneyGlassBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    paddingVertical: 12,
    borderRadius: 16,
    marginTop: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  addMoneyPlusIcon: {
    fontSize: 16,
    fontWeight: '900',
    color: '#ffffff',
  },
  addMoneyBtnLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 0.2,
  },
  cardFooterStacked: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.14)',
    paddingTop: 14,
    gap: 6,
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activeGreenDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#10b981',
  },
  verifiedText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#f8fafc',
  },
  autoDeductRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lightningIcon: {
    fontSize: 12,
  },
  autoDeductText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#6ee7b7',
  },

  // Key Metrics Grid
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    minWidth: (SCREEN_WIDTH - 42) / 2,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  statCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  statLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.4,
  },
  statIconBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statIcon: {
    fontSize: 13,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.3,
  },

  // Info / Tip Banner
  tipBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 16,
    padding: 14,
    marginBottom: 18,
    borderWidth: 1,
  },
  tipIcon: {
    fontSize: 15,
    marginTop: 1,
  },
  tipText: {
    fontSize: 11.5,
    lineHeight: 17,
    flex: 1,
  },

  // Transaction Ledger Card
  ledgerCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 0,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1,
  },
  ledgerHeader: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ledgerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ledgerTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  countBadge: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#dbeafe',
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#2563eb',
  },
  filterByDateBtn: {
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  filterByDateText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },

  // Filter Segmented Control
  filterTabContainer: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  filterPillGroup: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 24,
    padding: 4,
  },
  filterTabBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterTabBtnActive: {
    backgroundColor: '#0f172a',
  },
  filterTabBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  filterTabBtnTextActive: {
    color: '#ffffff',
    fontWeight: '800',
  },

  loadingContainer: {
    padding: 30,
    alignItems: 'center',
    gap: 10,
  },
  loadingLedgerText: {
    fontSize: 12,
  },
  emptyStateContainer: {
    paddingHorizontal: 20,
    paddingVertical: 36,
    alignItems: 'center',
  },
  emptyRayCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#0f172a',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 2,
  },
  emptyRayIcon: {
    fontSize: 24,
    color: '#ffffff',
    fontWeight: '400',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  makeDepositBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    borderWidth: 1.5,
    borderColor: '#bfdbfe',
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 9,
  },
  makeDepositBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1d4ed8',
  },
  txItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  txIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  txEmoji: {
    fontSize: 18,
  },
  txMetaCol: {
    flex: 1,
  },
  txTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  txTitleText: {
    fontSize: 13.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  txTypeBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  txTypeBadgeText: {
    fontSize: 8.5,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  txReasonText: {
    fontSize: 11.5,
    marginTop: 2,
    lineHeight: 15,
  },
  orderRefRow: {
    flexDirection: 'row',
    marginTop: 3,
  },
  orderRefBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  orderRefText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#334155',
  },
  txTimestamp: {
    fontSize: 10,
    marginTop: 2,
  },
  txAmountCol: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  txAmountText: {
    fontSize: 15,
    fontWeight: '900',
  },
  txClosingBal: {
    fontSize: 10,
    marginTop: 2,
  },
  footerNoticeBox: {
    alignItems: 'center',
    marginTop: 10,
  },
  footerNoticeText: {
    fontSize: 10.5,
    textAlign: 'center',
  },

  // Modal Backdrop and Dialog
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 22,
    borderWidth: 1,
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.25,
    shadowRadius: 30,
    elevation: 10,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalHeaderInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalHeaderIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#004b93',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalHeaderEmoji: {
    fontSize: 18,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  modalSub: {
    fontSize: 11,
    marginTop: 1,
  },
  modalCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCloseBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#64748b',
  },
  currentBalPreview: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  currentBalLabel: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  currentBalValue: {
    fontSize: 15,
    fontWeight: '900',
    color: '#004b93',
  },
  sectionTitleLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  quickSelectGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickAmountBtn: {
    width: (SCREEN_WIDTH - 32 - 44 - 16) / 3,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  quickAmountBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  customInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  currencyPrefix: {
    fontSize: 16,
    fontWeight: '800',
    color: '#94a3b8',
    marginRight: 6,
  },
  customAmountInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '800',
  },
  topupErrorBanner: {
    marginTop: 8,
  },
  topupErrorText: {
    color: '#dc2626',
    fontSize: 11.5,
    fontWeight: '700',
  },
  paySubmitBtn: {
    marginTop: 18,
    backgroundColor: '#004b93',
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    shadowColor: '#004b93',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 3,
  },
  paySubmitBtnDisabled: {
    backgroundColor: '#94a3b8',
    shadowOpacity: 0,
  },
  paySubmitBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
  securityFootnote: {
    marginTop: 10,
    textAlign: 'center',
    fontSize: 10.5,
    color: '#94a3b8',
  },

  // Statement Modal
  statementModalContainer: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.6)',
    justifyContent: 'flex-end',
  },
  statementSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: 20,
    maxHeight: '90%',
  },
  statementHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  statementHeaderTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  statementHeaderSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  statementCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statementCloseBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#64748b',
  },
  periodTabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  periodTab: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
  },
  periodTabActive: {
    backgroundColor: '#004b93',
  },
  periodTabText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  periodTabTextActive: {
    color: '#ffffff',
  },
  statementSummaryBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryCol: {
    alignItems: 'center',
    flex: 1,
  },
  summaryColLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  summaryColValue: {
    fontSize: 13,
    fontWeight: '900',
  },
  statementScroll: {
    maxHeight: 320,
    marginBottom: 14,
  },
  statementItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  statementItemTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  statementItemDate: {
    fontSize: 10,
    marginTop: 2,
  },
  statementOrderTag: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#004b93',
    marginTop: 2,
  },
  statementItemAmount: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  statementItemBal: {
    fontSize: 10,
    marginTop: 2,
  },
  statementActionRow: {
    paddingTop: 6,
  },
  shareStatementBtn: {
    backgroundColor: '#004b93',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  shareStatementBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
});
