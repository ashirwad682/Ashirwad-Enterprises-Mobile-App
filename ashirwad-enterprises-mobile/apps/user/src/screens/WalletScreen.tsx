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
  useWindowDimensions,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadCard } from '@ashirwad/ui';
import { cleanCustomerName } from '@ashirwad/utils';
import { walletApi, persistentCache } from '@ashirwad/api';
import { WalletTransaction, WalletData } from '@ashirwad/types';
import { AshirwadRazorpayModal, RazorpayModalOptions, RazorpayPaymentSuccessData } from '../components/AshirwadRazorpayModal';
import { BlurredAmbientBackground } from '../components/BlurredAmbientBackground';
import { getAndroidFloatingNavBottom, useAndroidSystemInsets } from '../utils/responsive';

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

export const WalletScreen: React.FC<{
  navigation: any;
  onRegisterStatementTrigger?: (trigger: () => void) => void;
}> = ({ navigation, onRegisterStatementTrigger }) => {
  const { theme, isDark } = useTheme();
  const { user } = useAuth();
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const androidInsets = useAndroidSystemInsets();
  const isAndroid = Platform.OS === 'android';
  const androidNavClearance = isAndroid
    ? getAndroidFloatingNavBottom(androidInsets.bottom, winWidth > winHeight) + 92
    : 160;

  useEffect(() => {
    onRegisterStatementTrigger?.(() => {
      setShowStatementModal(true);
    });
  }, [onRegisterStatementTrigger]);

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

  // Selected Transaction for Full Details Sheet
  const [selectedTx, setSelectedTx] = useState<WalletTransaction | null>(null);

  // Hardware and navigation back press handling for open modal dialogs
  useEffect(() => {
    const onBackPress = () => {
      if (selectedTx) {
        setSelectedTx(null);
        return true;
      }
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
  }, [navigation, selectedTx, showTopupModal, showStatementModal]);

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

  // Share Single Transaction Receipt
  const handleShareTransactionReceipt = async (tx: WalletTransaction) => {
    try {
      const details = getTxTypeDetails(tx);
      const isCredit = tx.type === 'credit';
      const userName = cleanCustomerName(user?.full_name) || 'Valued Commercial Partner';
      const dateStr = tx.created_at
        ? new Date(tx.created_at).toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Recent';
      const hasClosing = tx.closing_balance !== undefined && tx.closing_balance !== null;
      const openingBal = hasClosing
        ? (isCredit ? Number(tx.closing_balance) - Number(tx.amount || 0) : Number(tx.closing_balance) + Number(tx.amount || 0))
        : null;

      let receipt = `ASHIRWAD ENTERPRISES — WALLET RECEIPT\n`;
      receipt += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
      receipt += `Account: ${userName}\n`;
      receipt += `Transaction ID: ${tx.id || 'N/A'}\n`;
      receipt += `Type: ${details.label} (${tx.type.toUpperCase()})\n`;
      receipt += `Status: ${(tx.status || 'completed').toUpperCase()}\n`;
      receipt += `Amount: ${isCredit ? '+' : '-'}${fmt(tx.amount)}\n`;
      if (hasClosing && openingBal !== null) {
        receipt += `Opening Balance: ${fmt(openingBal)}\n`;
        receipt += `Closing Balance: ${fmt(tx.closing_balance)}\n`;
      }
      receipt += `Date & Time: ${dateStr}\n`;
      receipt += `Reason: ${tx.reason || tx.description || details.label}\n`;
      if (tx.order_id) {
        receipt += `Order ID: #${tx.order_id.slice(0, 8).toUpperCase()} (${tx.order_id})\n`;
      }
      if (tx.payment_reference || tx.reference_id) {
        receipt += `Payment / Ref ID: ${tx.payment_reference || tx.reference_id}\n`;
      }
      if (tx.initiated_by) {
        receipt += `Initiated By: ${tx.initiated_by}\n`;
      }
      receipt += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
      receipt += `Verified Commercial Wallet Ledger • Ashirwad Connect`;

      await Share.share({
        title: `Wallet Receipt - ${details.label}`,
        message: receipt,
      });
    } catch (_) {}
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
        contentContainerStyle={[
          styles.scrollContent,
          isAndroid && { paddingBottom: androidNavClearance },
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
            onRefresh={() => {
              setRefreshing(true);
              loadWalletData(true);
            }}
            tintColor={theme.primary}
          />
        }
      >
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

        {/* ── Premium Obsidian Titanium Metal Debit Card ── */}
        <View style={styles.metalCardWrapper}>
          <View style={styles.metalCard}>
            {/* Brushed Metal Specular Glint & Geometric Arcs */}
            <View style={styles.metalTopGlare} />
            <View style={styles.metalInnerBevel} />
            <View style={styles.metalDiagonalSheen} />
            <View style={styles.metalDiagonalSheenSecondary} />
            <View style={styles.ambientGlowTopRight} />
            <View style={styles.ambientGlowBottomLeft} />
            <View style={styles.metalArcRingOuter} />
            <View style={styles.metalArcRingInner} />

            {/* Top Card Header: Brushed Gold EMV Chip + Vector NFC + Luxury Metal Brand Lockup */}
            <View style={styles.cardHeaderRow}>
              <View style={styles.chipNfcRow}>
                {/* Precision Brushed-Gold EMV Contact Chip */}
                <View style={styles.emvChip}>
                  <View style={styles.emvChipShine} />
                  <View style={styles.emvChipGrid}>
                    <View style={styles.emvPadLeftTop} />
                    <View style={styles.emvPadLeftBottom} />
                    <View style={styles.emvPadRightTop} />
                    <View style={styles.emvPadRightBottom} />
                    <View style={styles.emvCenterBridge} />
                  </View>
                </View>

                {/* Vector Contactless Tap-to-Pay NFC Symbol */}
                <View style={styles.nfcWaveBox}>
                  <View style={styles.nfcArc1} />
                  <View style={styles.nfcArc2} />
                  <View style={styles.nfcArc3} />
                </View>
              </View>

              {/* Ashirwad Commercial Pay Corporate Metal Wordmark */}
              <View style={styles.brandWordmarkCol}>
                <View style={styles.brandPill}>
                  <View style={styles.brandGoldDot} />
                  <Text style={styles.brandPillText}>ASHIRWAD COMMERCIAL PAY</Text>
                </View>
                <Text style={styles.cardEditionText}>TITANIUM METAL • B2B DEBIT</Text>
              </View>
            </View>

            {/* Primary Balance Display + Active Auto-Pay Badge */}
            <View style={styles.balanceRowHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.balanceLabel}>AVAILABLE WALLET BALANCE</Text>
                {loading && !wallet ? (
                  <ActivityIndicator size="large" color="#f3d98b" style={{ marginVertical: 10, alignSelf: 'flex-start' }} />
                ) : (
                  <Text style={styles.balanceAmountText} numberOfLines={1} adjustsFontSizeToFit>
                    {fmt(wallet?.balance)}
                  </Text>
                )}
              </View>

              <View style={styles.cardStatusPill}>
                <View style={styles.activeGreenDot} />
                <Text style={styles.cardStatusPillText}>ACTIVE</Text>
              </View>
            </View>

            {/* Embossed Virtual Account Number & Cardholder Identity Strip */}
            <View style={styles.embossedDetailsBlock}>
              <Text style={styles.embossedCardNumber}>
                {`4592   ••••   ••••   ${(() => {
                  const digits = String(user?.phone || user?.id || '').replace(/\D/g, '');
                  if (digits.length >= 4) return digits.slice(-4);
                  return user?.id ? user.id.slice(-4).toUpperCase() : '0000';
                })()}`}
              </Text>

              <View style={styles.cardholderRow}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={styles.cardMetaLabel}>COMMERCIAL CARDHOLDER</Text>
                  <Text style={styles.cardholderName} numberOfLines={1}>
                    {(cleanCustomerName(user?.full_name) || 'COMMERCIAL PARTNER').toUpperCase()}
                  </Text>
                </View>

                {/* Overlapping Metallic Network Emblem */}
                <View style={styles.cardNetworkRight}>
                  <View style={styles.networkCircles}>
                    <View style={styles.networkCircleGold} />
                    <View style={styles.networkCircleCrimson} />
                  </View>
                  <Text style={styles.networkWordmark}>A-PAY</Text>
                </View>
              </View>
            </View>

            {/* Sleek Brushed Champagne-Gold Quick Load Button */}
            <TouchableOpacity
              style={styles.addMoneyGlassBtn}
              onPress={() => {
                setShowTopupModal(true);
                setTopupError('');
              }}
              activeOpacity={0.85}
            >
              <View style={styles.addMoneyBtnGlint} />
              <View style={styles.addMoneyPlusBadge}>
                <Text style={styles.addMoneyPlusIcon}>+</Text>
              </View>
              <Text style={styles.addMoneyBtnLabel}>Add Money to Wallet</Text>
            </TouchableOpacity>

            {/* Precision Metal Card Footer */}
            <View style={styles.cardFooterRow}>
              <View style={styles.verifiedRow}>
                <View style={styles.activeGreenDot} />
                <Text style={styles.verifiedText}>Verified Commercial Partner</Text>
              </View>
              <View style={styles.autoDeductRow}>
                <Text style={styles.lightningIcon}>⚡</Text>
                <Text style={styles.autoDeductText}>1-Click Auto-Deduct</Text>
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
              const statusText = (tx.status || 'completed').toLowerCase();
              const paymentRef = tx.payment_reference || (tx.reference_id && tx.reference_id !== tx.order_id ? tx.reference_id : '');

              return (
                <TouchableOpacity
                  key={tx.id || String(idx)}
                  activeOpacity={0.75}
                  onPress={() => setSelectedTx(tx)}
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
                      {statusText !== 'completed' && (
                        <View
                          style={[
                            styles.txTypeBadge,
                            {
                              backgroundColor: statusText === 'pending' ? '#fef3c7' : '#fee2e2',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.txTypeBadgeText,
                              { color: statusText === 'pending' ? '#92400e' : '#991b1b' },
                            ]}
                          >
                            {statusText}
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* Reason / Description */}
                    {!!(tx.reason || tx.description) && (
                      <Text style={[styles.txReasonText, { color: isDark ? '#94a3b8' : '#475569' }]} numberOfLines={2}>
                        {tx.reason || tx.description}
                      </Text>
                    )}

                    {/* Order / Payment References if linked */}
                    {(!!tx.order_id || !!paymentRef) && (
                      <View style={styles.orderRefRow}>
                        {!!tx.order_id && (
                          <View style={styles.orderRefBadge}>
                            <Text style={styles.orderRefText}>
                              Order: #{tx.order_id.slice(0, 8).toUpperCase()}
                            </Text>
                          </View>
                        )}
                        {!!paymentRef && (
                          <View style={styles.paymentRefBadge}>
                            <Text style={styles.paymentRefText} numberOfLines={1}>
                              Ref: {paymentRef.length > 16 ? `${paymentRef.slice(0, 14)}…` : paymentRef}
                            </Text>
                          </View>
                        )}
                      </View>
                    )}

                    {/* Date and Time + Details cue */}
                    <View style={styles.txFooterMetaRow}>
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
                      <Text style={styles.txDetailsCue}>Details ›</Text>
                    </View>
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
                </TouchableOpacity>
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
        <SafeAreaView
          style={[
            styles.statementModalContainer,
            isAndroid && {
              paddingTop: androidInsets.top,
              paddingBottom: Math.max(12, androidInsets.bottom),
            },
          ]}
        >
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
                  const payRef = tx.payment_reference || (tx.reference_id && tx.reference_id !== tx.order_id ? tx.reference_id : '');
                  return (
                    <TouchableOpacity
                      key={tx.id || String(idx)}
                      activeOpacity={0.75}
                      onPress={() => {
                        setShowStatementModal(false);
                        setSelectedTx(tx);
                      }}
                      style={[
                        styles.statementItemRow,
                        { borderBottomColor: isDark ? '#334155' : '#f1f5f9' },
                      ]}
                    >
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text style={[styles.statementItemTitle, { color: theme.textPrimary }]}>
                          {tx.reason || tx.description || getTxTypeDetails(tx).label}
                        </Text>
                        <Text style={[styles.statementItemDate, { color: theme.textMuted }]}>
                          {tx.created_at ? new Date(tx.created_at).toLocaleString('en-IN') : 'Recent'}
                        </Text>
                        {!!tx.order_id && (
                          <Text style={styles.statementOrderTag}>
                            Order: #{tx.order_id.slice(0, 8).toUpperCase()}
                          </Text>
                        )}
                        {!!payRef && (
                          <Text style={styles.statementOrderTag}>
                            Ref: {payRef}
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
                        {tx.closing_balance !== undefined && tx.closing_balance !== null && (
                          <Text style={[styles.statementItemBal, { color: theme.textMuted }]}>
                            Bal: {fmt(tx.closing_balance)}
                          </Text>
                        )}
                      </View>
                    </TouchableOpacity>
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

      {/* ── Transaction Details Inspector Modal ── */}
      <Modal
        visible={!!selectedTx}
        transparent
        statusBarTranslucent
        animationType="slide"
        onRequestClose={() => setSelectedTx(null)}
      >
        <View style={styles.modalBackdrop}>
          {selectedTx && (() => {
            const details = getTxTypeDetails(selectedTx);
            const isCredit = selectedTx.type === 'credit';
            const statusStr = (selectedTx.status || 'completed').toLowerCase();
            const statusBg = statusStr === 'pending' ? '#fef3c7' : statusStr === 'failed' || statusStr === 'reversed' ? '#fee2e2' : '#d1fae5';
            const statusFg = statusStr === 'pending' ? '#92400e' : statusStr === 'failed' || statusStr === 'reversed' ? '#991b1b' : '#065f46';
            const hasClosing = selectedTx.closing_balance !== undefined && selectedTx.closing_balance !== null;
            const openingBalance = hasClosing
              ? (isCredit
                  ? Number(selectedTx.closing_balance) - Number(selectedTx.amount || 0)
                  : Number(selectedTx.closing_balance) + Number(selectedTx.amount || 0))
              : null;
            const payRef = selectedTx.payment_reference || (selectedTx.reference_id && selectedTx.reference_id !== selectedTx.order_id ? selectedTx.reference_id : '');
            const fullDateStr = selectedTx.created_at
              ? new Date(selectedTx.created_at).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })
              : 'Recent';

            return (
              <View style={[styles.txDetailModalCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                {/* Header */}
                <View style={styles.modalHeaderRow}>
                  <View style={styles.modalHeaderInfo}>
                    <View
                      style={[
                        styles.txDetailIconCircle,
                        {
                          backgroundColor: isCredit ? (isDark ? '#064e3b' : '#ecfdf5') : (isDark ? '#7f1d1d' : '#fef2f2'),
                          borderColor: isCredit ? (isDark ? '#047857' : '#a7f3d0') : (isDark ? '#991b1b' : '#fecaca'),
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 20 }}>{details.icon}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.modalTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                        {details.label}
                      </Text>
                      <Text style={[styles.modalSub, { color: theme.textMuted }]}>
                        Commercial Ledger Entry Details
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={[styles.modalCloseBtn, { backgroundColor: isDark ? '#334155' : '#f1f5f9' }]}
                    onPress={() => setSelectedTx(null)}
                  >
                    <Text style={[styles.modalCloseBtnText, { color: theme.textSecondary }]}>✕</Text>
                  </TouchableOpacity>
                </View>

                {/* Hero Amount Box */}
                <View
                  style={[
                    styles.txDetailHeroBox,
                    {
                      backgroundColor: isCredit ? (isDark ? '#052e16' : '#f0fdf4') : (isDark ? '#450a0a' : '#fef2f2'),
                      borderColor: isCredit ? (isDark ? '#166534' : '#bbf7d0') : (isDark ? '#991b1b' : '#fecaca'),
                    },
                  ]}
                >
                  <Text style={[styles.txDetailAmount, { color: isCredit ? '#059669' : '#dc2626' }]}>
                    {isCredit ? '+' : '-'}{fmt(selectedTx.amount)}
                  </Text>
                  <View style={styles.txDetailBadgeRow}>
                    <View style={[styles.txDetailPill, { backgroundColor: isCredit ? '#d1fae5' : '#fee2e2' }]}>
                      <Text style={[styles.txDetailPillText, { color: isCredit ? '#065f46' : '#991b1b' }]}>
                        {selectedTx.type.toUpperCase()}
                      </Text>
                    </View>
                    <View style={[styles.txDetailPill, { backgroundColor: statusBg }]}>
                      <Text style={[styles.txDetailPillText, { color: statusFg }]}>
                        {statusStr.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.txDetailDate, { color: theme.textMuted }]}>{fullDateStr}</Text>
                </View>

                {/* Balance Strip (Opening -> Closing) */}
                {hasClosing && openingBalance !== null && (
                  <View
                    style={[
                      styles.txBalanceFlowBox,
                      { backgroundColor: isDark ? '#0f172a' : '#f8fafc', borderColor: theme.border },
                    ]}
                  >
                    <View style={styles.txBalanceFlowCol}>
                      <Text style={[styles.txBalanceFlowLabel, { color: theme.textMuted }]}>Opening Balance</Text>
                      <Text style={[styles.txBalanceFlowVal, { color: theme.textPrimary }]}>{fmt(openingBalance)}</Text>
                    </View>
                    <Text style={[styles.txBalanceFlowArrow, { color: theme.textMuted }]}>→</Text>
                    <View style={[styles.txBalanceFlowCol, { alignItems: 'flex-end' }]}>
                      <Text style={[styles.txBalanceFlowLabel, { color: theme.textMuted }]}>Closing Balance</Text>
                      <Text style={[styles.txBalanceFlowVal, { color: '#059669' }]}>
                        {fmt(selectedTx.closing_balance)}
                      </Text>
                    </View>
                  </View>
                )}

                {/* Structured Metadata Rows */}
                <ScrollView style={styles.txDetailScroll} showsVerticalScrollIndicator={false}>
                  <View style={[styles.txDetailRow, { borderBottomColor: theme.border }]}>
                    <Text style={[styles.txDetailKey, { color: theme.textMuted }]}>Reason / Narration</Text>
                    <Text style={[styles.txDetailVal, { color: theme.textPrimary }]} selectable>
                      {selectedTx.reason || selectedTx.description || details.label}
                    </Text>
                  </View>

                  <View style={[styles.txDetailRow, { borderBottomColor: theme.border }]}>
                    <Text style={[styles.txDetailKey, { color: theme.textMuted }]}>Transaction ID</Text>
                    <Text style={[styles.txDetailValMono, { color: theme.textPrimary }]} selectable>
                      {selectedTx.id || 'N/A'}
                    </Text>
                  </View>

                  <View style={[styles.txDetailRow, { borderBottomColor: theme.border }]}>
                    <Text style={[styles.txDetailKey, { color: theme.textMuted }]}>Category Type</Text>
                    <Text style={[styles.txDetailVal, { color: theme.textPrimary }]}>
                      {details.label} ({selectedTx.transaction_type || selectedTx.type})
                    </Text>
                  </View>

                  {!!payRef && (
                    <View style={[styles.txDetailRow, { borderBottomColor: theme.border }]}>
                      <Text style={[styles.txDetailKey, { color: theme.textMuted }]}>Payment / Gateway Ref</Text>
                      <Text style={[styles.txDetailValMono, { color: '#004b93' }]} selectable>
                        {payRef}
                      </Text>
                    </View>
                  )}

                  {!!selectedTx.initiated_by && (
                    <View style={[styles.txDetailRow, { borderBottomColor: theme.border }]}>
                      <Text style={[styles.txDetailKey, { color: theme.textMuted }]}>Initiated By</Text>
                      <Text style={[styles.txDetailVal, { color: theme.textPrimary }]}>
                        {selectedTx.initiated_by}
                      </Text>
                    </View>
                  )}

                  {!!selectedTx.order_id && (
                    <View style={[styles.txDetailRow, { borderBottomColor: theme.border }]}>
                      <Text style={[styles.txDetailKey, { color: theme.textMuted }]}>Linked Order</Text>
                      <View style={styles.txDetailOrderRow}>
                        <Text style={[styles.txDetailValMono, { color: theme.textPrimary, flex: 1 }]} selectable>
                          #{selectedTx.order_id.slice(0, 8).toUpperCase()} ({selectedTx.order_id})
                        </Text>
                        <TouchableOpacity
                          style={styles.txViewOrderBtn}
                          activeOpacity={0.85}
                          onPress={() => {
                            const orderId = selectedTx.order_id;
                            setSelectedTx(null);
                            navigation?.navigate?.('TrackOrder', { orderId });
                          }}
                        >
                          <Text style={styles.txViewOrderBtnText}>View Order ➔</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </ScrollView>

                {/* Modal Action Buttons */}
                <View style={styles.txDetailFooterRow}>
                  <TouchableOpacity
                    style={styles.txShareReceiptBtn}
                    activeOpacity={0.85}
                    onPress={() => handleShareTransactionReceipt(selectedTx)}
                  >
                    <Text style={styles.txShareReceiptBtnText}>📤 Share Receipt</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.txCloseReceiptBtn, { backgroundColor: isDark ? '#334155' : '#f1f5f9' }]}
                    activeOpacity={0.85}
                    onPress={() => setSelectedTx(null)}
                  >
                    <Text style={[styles.txCloseReceiptBtnText, { color: theme.textPrimary }]}>Close</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })()}
        </View>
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

  // Premium Obsidian Titanium Metal Debit Card
  metalCardWrapper: {
    marginTop: 2,
    marginBottom: 18,
    shadowColor: '#040711',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.42,
    shadowRadius: 24,
    elevation: 12,
  },
  metalCard: {
    backgroundColor: '#0b101b',
    borderRadius: 22,
    padding: 20,
    borderWidth: 1.2,
    borderColor: 'rgba(229, 193, 108, 0.36)',
    overflow: 'hidden',
    position: 'relative',
  },
  metalTopGlare: {
    position: 'absolute',
    top: 0,
    left: 22,
    right: 22,
    height: 1.2,
    backgroundColor: 'rgba(255, 241, 200, 0.52)',
  },
  metalInnerBevel: {
    position: 'absolute',
    top: 1,
    left: 1,
    right: 1,
    bottom: 1,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  metalDiagonalSheen: {
    position: 'absolute',
    top: -90,
    left: -20,
    width: 170,
    height: 440,
    backgroundColor: 'rgba(255, 255, 255, 0.032)',
    transform: [{ rotate: '24deg' }],
  },
  metalDiagonalSheenSecondary: {
    position: 'absolute',
    top: -60,
    right: 40,
    width: 72,
    height: 420,
    backgroundColor: 'rgba(229, 193, 108, 0.028)',
    transform: [{ rotate: '24deg' }],
  },
  ambientGlowTopRight: {
    position: 'absolute',
    top: -70,
    right: -60,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(212, 175, 55, 0.11)',
  },
  ambientGlowBottomLeft: {
    position: 'absolute',
    bottom: -75,
    left: -60,
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: 'rgba(37, 99, 235, 0.14)',
  },
  metalArcRingOuter: {
    position: 'absolute',
    bottom: -95,
    right: -55,
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 1,
    borderColor: 'rgba(229, 193, 108, 0.12)',
  },
  metalArcRingInner: {
    position: 'absolute',
    bottom: -70,
    right: -30,
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 18,
  },
  chipNfcRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emvChip: {
    width: 42,
    height: 30,
    backgroundColor: '#e2bd64',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#a1771f',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  emvChipShine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '48%',
    backgroundColor: 'rgba(255, 248, 220, 0.34)',
  },
  emvChipGrid: {
    width: 34,
    height: 22,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emvPadLeftTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 11,
    height: 10,
    borderWidth: 0.75,
    borderColor: 'rgba(113, 63, 18, 0.65)',
    borderTopLeftRadius: 3,
  },
  emvPadLeftBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: 11,
    height: 10,
    borderWidth: 0.75,
    borderColor: 'rgba(113, 63, 18, 0.65)',
    borderBottomLeftRadius: 3,
  },
  emvPadRightTop: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 11,
    height: 10,
    borderWidth: 0.75,
    borderColor: 'rgba(113, 63, 18, 0.65)',
    borderTopRightRadius: 3,
  },
  emvPadRightBottom: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 11,
    height: 10,
    borderWidth: 0.75,
    borderColor: 'rgba(113, 63, 18, 0.65)',
    borderBottomRightRadius: 3,
  },
  emvCenterBridge: {
    width: 12,
    height: 14,
    borderRadius: 3,
    borderWidth: 0.8,
    borderColor: 'rgba(113, 63, 18, 0.7)',
    backgroundColor: 'rgba(217, 179, 86, 0.45)',
  },
  nfcWaveBox: {
    width: 22,
    height: 22,
    justifyContent: 'center',
    alignItems: 'flex-start',
    position: 'relative',
  },
  nfcArc1: {
    position: 'absolute',
    left: 2,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderRightWidth: 1.6,
    borderTopWidth: 1.6,
    borderColor: 'rgba(226, 232, 240, 0.65)',
    transform: [{ rotate: '45deg' }],
  },
  nfcArc2: {
    position: 'absolute',
    left: 1,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    borderRightWidth: 1.6,
    borderTopWidth: 1.6,
    borderColor: 'rgba(226, 232, 240, 0.78)',
    transform: [{ rotate: '45deg' }],
  },
  nfcArc3: {
    position: 'absolute',
    left: 0,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderRightWidth: 1.6,
    borderTopWidth: 1.6,
    borderColor: 'rgba(226, 232, 240, 0.92)',
    transform: [{ rotate: '45deg' }],
  },
  brandWordmarkCol: {
    alignItems: 'flex-end',
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(229, 193, 108, 0.30)',
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 20,
  },
  brandGoldDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#eab308',
  },
  brandPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#f5e1a4',
    letterSpacing: 0.9,
  },
  cardEditionText: {
    fontSize: 7.5,
    fontWeight: '700',
    color: '#94a3b8',
    letterSpacing: 1.2,
    marginTop: 4,
    paddingRight: 2,
  },
  balanceRowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  balanceLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 1.3,
    marginBottom: 3,
  },
  balanceAmountText: {
    fontSize: 33,
    fontWeight: '900',
    color: '#f8fafc',
    letterSpacing: -0.6,
    lineHeight: 39,
    fontVariant: ['tabular-nums'],
  },
  cardStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.32)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 14,
    marginTop: 4,
  },
  cardStatusPillText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#6ee7b7',
    letterSpacing: 0.9,
  },
  embossedDetailsBlock: {
    marginBottom: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  embossedCardNumber: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#cbd5e1',
    letterSpacing: 1.6,
    marginBottom: 10,
    fontVariant: ['tabular-nums'],
  },
  cardholderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  cardMetaLabel: {
    fontSize: 7.5,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 1.1,
    marginBottom: 2,
  },
  cardholderName: {
    fontSize: 12,
    fontWeight: '800',
    color: '#f1f5f9',
    letterSpacing: 0.9,
  },
  cardNetworkRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  networkCircles: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  networkCircleGold: {
    width: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: 'rgba(234, 179, 8, 0.85)',
  },
  networkCircleCrimson: {
    width: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: 'rgba(220, 38, 38, 0.78)',
    marginLeft: -7,
  },
  networkWordmark: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#e2e8f0',
    letterSpacing: 1,
  },
  addMoneyGlassBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(229, 193, 108, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(229, 193, 108, 0.48)',
    paddingVertical: 11.5,
    borderRadius: 14,
    position: 'relative',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  addMoneyBtnGlint: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1,
    backgroundColor: 'rgba(254, 243, 199, 0.48)',
  },
  addMoneyPlusBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#e5c16c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addMoneyPlusIcon: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0b101b',
    lineHeight: 16,
  },
  addMoneyBtnLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#fef3c7',
    letterSpacing: 0.3,
  },
  cardFooterRow: {
    marginTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    paddingTop: 11,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activeGreenDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.25,
    backgroundColor: '#10b981',
  },
  verifiedText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#cbd5e1',
  },
  autoDeductRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  lightningIcon: {
    fontSize: 11,
  },
  autoDeductText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#f3d98b',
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
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 4,
  },
  orderRefBadge: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  orderRefText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#1d4ed8',
  },
  paymentRefBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  paymentRefText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#475569',
  },
  txFooterMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  txTimestamp: {
    fontSize: 10,
  },
  txDetailsCue: {
    fontSize: 10,
    fontWeight: '800',
    color: '#2563eb',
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
  txDetailModalCard: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    maxHeight: '86%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 10,
  },
  txDetailIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  txDetailHeroBox: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 14,
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 10,
  },
  txDetailAmount: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  txDetailBadgeRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  txDetailPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 20,
  },
  txDetailPillText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  txDetailDate: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 8,
  },
  txBalanceFlowBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  txBalanceFlowCol: {
    flex: 1,
  },
  txBalanceFlowLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  txBalanceFlowVal: {
    fontSize: 14,
    fontWeight: '900',
    marginTop: 2,
  },
  txBalanceFlowArrow: {
    fontSize: 16,
    fontWeight: '800',
    paddingHorizontal: 10,
  },
  txDetailScroll: {
    maxHeight: 240,
    marginBottom: 14,
  },
  txDetailRow: {
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  txDetailKey: {
    fontSize: 10.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 3,
  },
  txDetailVal: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  txDetailValMono: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  txDetailOrderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  txViewOrderBtn: {
    backgroundColor: '#004b93',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  txViewOrderBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  txDetailFooterRow: {
    flexDirection: 'row',
    gap: 10,
  },
  txShareReceiptBtn: {
    flex: 2,
    backgroundColor: '#004b93',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  txShareReceiptBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  txCloseReceiptBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  txCloseReceiptBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
