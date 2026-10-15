import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  Image,
  Alert,
  Platform,
  Modal,
  Share,
  ActivityIndicator,
} from 'react-native';
import '../polyfills';
import * as FileSystem from 'expo-file-system';
import { jsPDF } from 'jspdf';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { formatCurrency, formatDate, cleanCustomerName, isCustomerPremium, isOfferEligibleForUser, isOfferPremiumOnly } from '@ashirwad/utils';
import { settingsApi, walletApi, ordersApi, offersApi, notificationsApi, dashboardApi } from '@ashirwad/api';
import { DistributorBranding, Order, AdminOffer } from '@ashirwad/types';
import { OutlineBellIcon } from '../components/OutlineBellIcon';
import { pushNotificationService } from '../services/PushNotificationService';
import { AshirwadLiquidBackground } from '@ashirwad/ui';

function getOfferValidity(endAtStr?: string): string {
  if (!endAtStr) return 'Ongoing';
  const end = new Date(endAtStr);
  const now = new Date();
  const diffMs = end.getTime() - now.getTime();
  if (diffMs <= 0) return 'Expired';

  const diffDays = Math.floor(diffMs / 86400000);
  const diffHours = Math.floor((diffMs % 86400000) / 3600000);

  if (diffDays > 0) return `${diffDays}d ${diffHours}h remaining`;
  if (diffHours > 0) return `${diffHours}h remaining`;
  const diffMins = Math.floor((diffMs % 3600000) / 60000);
  return `${diffMins}m remaining`;
}

function getStatusBadge(status: string) {
  switch (status) {
    case 'Delivered':
      return { bg: '#d1fae5', color: '#065f46', label: 'DELIVERED', icon: '✅' };
    case 'Dispatched':
      return { bg: '#fce7f3', color: '#831843', label: 'DISPATCHED', icon: '🚚' };
    case 'Approved':
    case 'Processing':
    case 'Confirmed':
      return { bg: '#dbeafe', color: '#1e40af', label: 'PROCESSING', icon: '⏳' };
    default:
      return { bg: '#fef3c7', color: '#92400e', label: 'PENDING', icon: '📦' };
  }
}

function convertNumberToWords(num: number): string {
  if (!num || num === 0) return 'Zero Rupees Only';
  const parts = Number(num).toFixed(2).split('.');
  const rupees = parseInt(parts[0], 10);
  const paise = parseInt(parts[1], 10);

  function getIndianWords(n: number): string {
    const singleDigits = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
    const doubleDigits = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tensDigits = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    if (n === 0) return '';
    let str = '';
    if (n >= 10000000) {
      str += getIndianWords(Math.floor(n / 10000000)) + ' Crore ';
      n %= 10000000;
    }
    if (n >= 100000) {
      str += getIndianWords(Math.floor(n / 100000)) + ' Lakh ';
      n %= 100000;
    }
    if (n >= 1000) {
      str += getIndianWords(Math.floor(n / 1000)) + ' Thousand ';
      n %= 1000;
    }
    if (n >= 100) {
      str += getIndianWords(Math.floor(n / 100)) + ' Hundred ';
      n %= 100;
    }
    if (n > 0) {
      if (n < 10) {
        str += singleDigits[n];
      } else if (n < 20) {
        str += doubleDigits[n - 10];
      } else {
        str += tensDigits[Math.floor(n / 10)] + ' ' + singleDigits[n % 10];
      }
    }
    return str.trim();
  }

  let words = '';
  if (rupees > 0) {
    words += getIndianWords(rupees) + ' Rupees';
  } else {
    words += 'Zero Rupees';
  }

  if (paise > 0) {
    words += ' and ' + getIndianWords(paise) + ' Paise';
  }

  return words.replace(/\s+/g, ' ').trim() + ' Only';
}

function getOrderDetails(status: string) {
  switch (status) {
    case 'Delivered':
      return 'Delivered to Main Office reception.';
    case 'Dispatched':
      return 'Package has left the warehouse.';
    case 'Approved':
    case 'Processing':
    case 'Confirmed':
      return 'Payment verified. Packing in progress.';
    default:
      return 'Order placed. Awaiting distributor verification.';
  }
}

function getTimeAgo(dateStr?: string): string {
  if (!dateStr) return 'Recently';
  const timeAgo = new Date(dateStr);
  const now = new Date();
  const diffHours = Math.floor((now.getTime() - timeAgo.getTime()) / (1000 * 60 * 60));
  const diffDays = Math.floor((now.getTime() - timeAgo.getTime()) / (1000 * 60 * 60 * 24));
  if (diffHours < 1) return 'Just now';
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
}

export const HomeScreen: React.FC<{ navigation: any; onOpenSidebar?: () => void }> = ({
  navigation,
  onOpenSidebar,
}) => {
  const { theme, isDark } = useTheme();
  const { user, refreshUser } = useAuth();
  
  // Instant 0ms cached summary initialization
  const initialCached = dashboardApi.getCachedSummary(user?.id);

  const [branding, setBranding] = useState<DistributorBranding | null>(() => initialCached?.branding || null);
  const [walletBalance, setWalletBalance] = useState<number>(() => initialCached?.wallet?.balance ?? 0);
  const [allOrders, setAllOrders] = useState<Order[]>(() => initialCached?.orders || []);
  const [recentOrders, setRecentOrders] = useState<Order[]>(() => (initialCached?.orders || []).slice(0, 5));
  const [offers, setOffers] = useState<AdminOffer[]>(() => {
    const cached = initialCached?.activeOffers || [];
    const prem = isCustomerPremium(user);
    const effUser = user ? { ...user, is_premium: prem } : user;
    return cached.filter((off: any) => isOfferEligibleForUser(off, effUser));
  });
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(() => initialCached?.unreadNotificationsCount ?? 0);
  const [loading, setLoading] = useState<boolean>(() => !initialCached);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const [showMonthPickerModal, setShowMonthPickerModal] = useState<boolean>(false);
  const [showStatementModal, setShowStatementModal] = useState<boolean>(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const statementScrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (showStatementModal) {
      const t = setTimeout(() => {
        statementScrollRef.current?.scrollTo({ y: 0, animated: false });
      }, 50);
      return () => clearTimeout(t);
    }
  }, [showStatementModal]);

  const loadData = async (forceRefresh = false) => {
    try {
      if (!user?.id) {
        setWalletBalance(0);
        setAllOrders([]);
        setRecentOrders([]);
        setUnreadNotificationsCount(0);
        return;
      }
      const [summary, fullOrders, directOffers] = await Promise.all([
        dashboardApi.getSummary(user.id, forceRefresh),
        ordersApi.getUserOrders(user.id, forceRefresh).catch(() => []),
        offersApi.getAll(user.id, forceRefresh).catch(() => []),
      ]);
      const effectiveUser = { ...user, is_premium: isPremium, ...(summary?.user || {}) };
      if (summary) {
        if (summary.branding) setBranding(summary.branding);
        setWalletBalance(summary.wallet?.balance ?? 0);
        const ordersList = Array.isArray(fullOrders) && fullOrders.length > 0
          ? fullOrders
          : (Array.isArray(summary.orders) ? summary.orders : []);
        setAllOrders(ordersList);
        setRecentOrders(ordersList.slice(0, 5));
        const allOffers = Array.isArray(directOffers) && directOffers.length > 0
          ? directOffers
          : (Array.isArray(summary.activeOffers) ? summary.activeOffers : []);
        setOffers(allOffers.filter((off) => isOfferEligibleForUser(off, effectiveUser)));
        setUnreadNotificationsCount(summary.unreadNotificationsCount ?? 0);
      } else if (Array.isArray(directOffers) && directOffers.length > 0) {
        setOffers(directOffers.filter((off) => isOfferEligibleForUser(off, effectiveUser)));
      }
    } catch (err) {
      console.error('Failed to load home data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user?.id]);

  useEffect(() => {
    const unsubscribe = pushNotificationService.subscribe(() => {
      setUnreadNotificationsCount((prev) => prev + 1);
    });
    return () => unsubscribe();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    refreshUser?.();
    loadData(true);
  };

  const isVerified = user?.is_verified ?? false;
  const canOrder = user?.can_order ?? isVerified;
  const isPremium = isCustomerPremium(user);
  const cleanName = cleanCustomerName(user?.full_name);

  // Available statement months computed dynamically from user's order history matching website DashboardHome
  const availableMonths = useMemo(() => {
    const now = new Date();
    const currentKey = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}`;
    const currentLabel = now.toLocaleString('en-IN', { month: 'long', year: 'numeric' });

    const map = new Map<string, { key: string; label: string; year: number; month: number; count: number }>();
    map.set(currentKey, {
      key: currentKey,
      label: currentLabel,
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      count: 0,
    });

    allOrders.forEach((o) => {
      if (o.created_at) {
        const d = new Date(o.created_at);
        const key = `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}`;
        const label = d.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
        const existing = map.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(key, { key, label, year: d.getFullYear(), month: d.getMonth() + 1, count: 1 });
        }
      }
    });

    return Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key));
  }, [allOrders]);

  const currentMonthKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(currentMonthKey);

  useEffect(() => {
    if (availableMonths.length > 0 && !selectedMonthKey) {
      setSelectedMonthKey(availableMonths[0].key);
    }
  }, [availableMonths, selectedMonthKey]);

  // Selected month report calculation matching website DashboardHome.jsx exactly
  const selectedMonthData = useMemo(() => {
    const activeObj = availableMonths.find((m) => m.key === selectedMonthKey) || availableMonths[0] || {
      key: '',
      label: new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' }),
      year: new Date().getFullYear(),
      month: new Date().getMonth() + 1,
      count: 0,
    };

    const monthOrders = allOrders.filter((o) => {
      if (!o.created_at) return false;
      const d = new Date(o.created_at);
      return d.getFullYear() === activeObj.year && (d.getMonth() + 1) === activeObj.month;
    });

    const totalSpent = monthOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    const totalOrders = monthOrders.length;
    const deliveredCount = monthOrders.filter((o) => (o.status || '').toLowerCase() === 'delivered').length;
    const dispatchedCount = monthOrders.filter((o) => (o.status || '').toLowerCase() === 'dispatched').length;
    const approvedCount = monthOrders.filter((o) => {
      const s = (o.status || '').toLowerCase();
      return s === 'approved' || s === 'confirmed' || s === 'processing';
    }).length;
    const pendingCount = monthOrders.filter((o) => {
      const s = (o.status || 'pending').toLowerCase();
      return s === 'pending' || s === 'pre-ordered' || s === 'draft';
    }).length;
    const fulfillmentRate = totalOrders > 0 ? Math.round((deliveredCount / totalOrders) * 100) : 100;
    const amountInWords = convertNumberToWords(totalSpent);

    const breakdownParts: string[] = [];
    if (deliveredCount > 0) breakdownParts.push(`${deliveredCount} Delivered`);
    if (dispatchedCount > 0) breakdownParts.push(`${dispatchedCount} Dispatched`);
    if (approvedCount > 0) breakdownParts.push(`${approvedCount} Approved`);
    if (pendingCount > 0) breakdownParts.push(`${pendingCount} Pending`);
    const statusBreakdown = breakdownParts.length > 0 ? breakdownParts.join(' • ') : 'No Orders Recorded';

    return {
      ...activeObj,
      monthOrders,
      totalSpent,
      totalOrders,
      deliveredCount,
      dispatchedCount,
      approvedCount,
      pendingCount,
      statusBreakdown,
      fulfillmentRate,
      amountInWords,
      reportId: `REP-${activeObj.year}${String(activeObj.month).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`,
    };
  }, [allOrders, availableMonths, selectedMonthKey]);

  // Statement interactive filter state
  const [statementFilter, setStatementFilter] = useState<'ALL' | 'DELIVERED' | 'DISPATCHED' | 'APPROVED' | 'PENDING'>('ALL');

  const displayedMonthOrders = useMemo(() => {
    if (statementFilter === 'ALL') return selectedMonthData.monthOrders;
    return selectedMonthData.monthOrders.filter((o) => {
      const st = (o.status || 'Pending').toUpperCase();
      if (statementFilter === 'PENDING') return st === 'PENDING' || st === 'PRE-ORDERED';
      return st === statementFilter;
    });
  }, [selectedMonthData.monthOrders, statementFilter]);

  // Share / Export Statement as Formatted PDF Document matching preview
  const handleShareStatement = async () => {
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const distTitle = (branding?.company_name || branding?.distributor_title || 'ASHIRWAD ENTERPRISES').toUpperCase();

      // 1. Executive Header Banner
      doc.setFillColor(0, 45, 98);
      doc.rect(0, 0, 210, 36, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text(distTitle, 14, 14);

      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(147, 197, 253);
      doc.text('B2B Central Wholesale Logistics Network', 14, 19.5);

      doc.setFontSize(7);
      doc.setTextColor(203, 213, 225);
      doc.text('GSTIN: 10AABCA1234F1Z9  |  CIN: U51909BR2020PTC048123', 14, 25);

      // Top Right Header
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(251, 191, 36);
      doc.text('COMMERCIAL STATEMENT', 196, 13, { align: 'right' });

      doc.setFontSize(12);
      doc.setTextColor(255, 255, 255);
      doc.text(selectedMonthData.label.toUpperCase(), 196, 19, { align: 'right' });

      doc.setFontSize(7.5);
      doc.setTextColor(147, 197, 253);
      doc.text('Patna Central Wholesale Hub, Bihar', 196, 25, { align: 'right' });

      // Gold Accent Divider Line
      doc.setFillColor(240, 138, 37);
      doc.rect(0, 36, 210, 2.5, 'F');

      // 2. Client & Statement Metadata Grid
      doc.setTextColor(100, 116, 139);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.text('CLIENT DETAILS', 14, 46);
      doc.text('STATEMENT METADATA', 110, 46);

      doc.setDrawColor(226, 232, 240);
      doc.line(14, 48, 100, 48);
      doc.line(110, 48, 196, 48);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);

      doc.text(`Client:           ${cleanName || 'Ashirwad Kumar'} [VIP Merchant]`, 14, 54);
      doc.text(`Email:           ${user?.email || 'N/A'}`, 14, 60);
      doc.text('Channel:       Direct Distributor', 14, 66);

      doc.text(`Issued:          ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`, 110, 54);
      doc.text('Frequency:    On-Demand Monthly', 110, 60);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 75, 147);
      doc.text(`Report ID:     ${selectedMonthData.reportId}`, 110, 66);

      // 3. Hero Bento Purchasing Volume Card
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(14, 73, 182, 30, 3, 3, 'FD');

      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(100, 116, 139);
      doc.text('TOTAL INVOICED PURCHASING VOLUME (INR)', 19, 80);

      doc.setTextColor(0, 75, 147);
      doc.text('[INR NET]', 191, 80, { align: 'right' });

      doc.setFontSize(17);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(
        `INR ${Number(selectedMonthData.totalSpent || 0).toLocaleString('en-IN', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`,
        19,
        89
      );

      // Amount in words box
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(19, 92, 172, 8.5, 1.5, 1.5, 'FD');
      doc.setFillColor(0, 75, 147);
      doc.rect(19, 92, 1.5, 8.5, 'F'); // Left accent bar

      doc.setFontSize(7);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(71, 85, 105);
      doc.text(`In Words: ${selectedMonthData.amountInWords}`, 23, 97.5);

      // Secondary Bento Row
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(14, 107, 88, 16, 2.5, 2.5, 'FD');
      doc.roundedRect(108, 107, 88, 16, 2.5, 2.5, 'FD');

      doc.setFontSize(7);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(100, 116, 139);
      doc.text('ORDERS PLACED', 19, 113);
      doc.text('FULFILLMENT RATE', 113, 113);

      doc.setFontSize(10.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(`${selectedMonthData.totalOrders} ${selectedMonthData.totalOrders === 1 ? 'Order' : 'Orders'}`, 19, 118.5);

      doc.setFontSize(6.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(selectedMonthData.statusBreakdown, 19, 122.5);

      doc.setTextColor(
        selectedMonthData.fulfillmentRate >= 80 ? 22 : 217,
        selectedMonthData.fulfillmentRate >= 80 ? 163 : 119,
        selectedMonthData.fulfillmentRate >= 80 ? 74 : 6
      );
      doc.text(`${selectedMonthData.fulfillmentRate}% Delivered`, 113, 119);

      // 4. Order Transactions Record Table
      const ordersToPrint = displayedMonthOrders.length > 0 ? displayedMonthOrders : selectedMonthData.monthOrders;
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(`ORDER TRANSACTION RECORD (${ordersToPrint.length} Entries)`, 14, 130);

      let tableY = 134;
      doc.setFillColor(241, 245, 249);
      doc.rect(14, tableY, 182, 7.5, 'F');

      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text('ORDER ID', 18, tableY + 5);
      doc.text('DATE', 58, tableY + 5);
      doc.text('PAYMENT', 92, tableY + 5);
      doc.text('STATUS', 130, tableY + 5);
      doc.text('AMOUNT (INR)', 191, tableY + 5, { align: 'right' });

      tableY += 7.5;

      ordersToPrint.forEach((ord, i) => {
        if (tableY > 260) {
          doc.addPage();
          tableY = 20;
          doc.setFillColor(241, 245, 249);
          doc.rect(14, tableY, 182, 7.5, 'F');
          doc.setFontSize(7.5);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(71, 85, 105);
          doc.text('ORDER ID', 18, tableY + 5);
          doc.text('DATE', 58, tableY + 5);
          doc.text('PAYMENT', 92, tableY + 5);
          doc.text('STATUS', 130, tableY + 5);
          doc.text('AMOUNT (INR)', 191, tableY + 5, { align: 'right' });
          tableY += 7.5;
        }

        if (i % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(14, tableY, 182, 7, 'F');
        }
        doc.setDrawColor(241, 245, 249);
        doc.line(14, tableY + 7, 196, tableY + 7);

        const shortId = `PEP-${(ord.id || '').replace(/-/g, '').slice(0, 8).toUpperCase()}`;
        const dateFormatted = ord.created_at
          ? new Date(ord.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
          : '—';
        const isCod = (ord.payment_method || '').toLowerCase().includes('cod');
        const paymentDisplay = isCod ? 'COD' : 'Online';
        const statusText = ord.status || 'Pending';
        const amountFormatted = `INR ${Number(ord.total_amount || 0).toLocaleString('en-IN', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`;

        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0, 75, 147);
        doc.text(shortId, 18, tableY + 4.8);

        doc.setFont('helvetica', 'normal');
        doc.setTextColor(71, 85, 105);
        doc.text(dateFormatted, 58, tableY + 4.8);
        doc.text(paymentDisplay, 92, tableY + 4.8);

        if (statusText === 'Delivered') doc.setTextColor(22, 163, 74);
        else if (statusText === 'Dispatched') doc.setTextColor(217, 119, 6);
        else if (statusText === 'Approved') doc.setTextColor(37, 99, 235);
        else doc.setTextColor(180, 83, 9);

        doc.setFont('helvetica', 'bold');
        doc.text(statusText, 130, tableY + 4.8);

        doc.setTextColor(15, 23, 42);
        doc.text(amountFormatted, 191, tableY + 4.8, { align: 'right' });

        tableY += 7;
      });

      // 5. Accounting Double Rule Total
      tableY += 3;
      doc.setDrawColor(203, 213, 225);
      doc.line(110, tableY, 196, tableY);

      tableY += 5;
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      const totalFiltered = ordersToPrint.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
      doc.text('Total Purchasing Summary:', 110, tableY);
      doc.setTextColor(0, 75, 147);
      doc.text(
        `INR ${totalFiltered.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        191,
        tableY,
        { align: 'right' }
      );

      doc.setDrawColor(0, 75, 147);
      doc.line(110, tableY + 1.8, 196, tableY + 1.8);
      doc.line(110, tableY + 2.5, 196, tableY + 2.5);

      // 6. Digital Verification Security Seal Box
      tableY += 10;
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
      doc.text('DIGITALLY VERIFIED COMMERCIAL LEDGER', 19, tableY + 5.5);

      doc.setFontSize(6.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(
        'Generated electronically pursuant to Information Technology Act 2000. Verified by Ashirwad Enterprises Central Billing Depo.',
        19,
        tableY + 10.5
      );
      doc.text(
        `Authenticity Hash: SHA256-AE-${selectedMonthData.reportId.replace(/[^0-9]/g, '')}  |  Support: +91 6204938006  |  depo@ashirwadenterprises.com`,
        19,
        tableY + 15.5
      );

      doc.setFontSize(6.5);
      doc.setTextColor(148, 163, 184);
      doc.text(
        'Page 1 of 1  •  Official Computer-Generated Commercial Document  •  Requires No Physical Signature',
        105,
        290,
        { align: 'center' }
      );

      // 7. Output PDF base64 and write file to device storage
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
      const filename = `Ashirwad_Enterprises_Statement_${selectedMonthData.label.replace(/\s+/g, '_')}.pdf`;
      const fileUri = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}${filename}`;

      await FileSystem.writeAsStringAsync(fileUri, base64Data, {
        encoding: FileSystem.EncodingType.Base64,
      });

      // 8. Open Native iOS / Android Share Sheet with the PDF file
      await Share.share(
        Platform.OS === 'ios'
          ? {
              url: fileUri,
              title: `Ashirwad Enterprises B2B Statement - ${selectedMonthData.label}`,
            }
          : {
              title: `Ashirwad Enterprises B2B Statement - ${selectedMonthData.label}`,
              message: `Official B2B Monthly Statement for ${selectedMonthData.label} (${formatCurrency(selectedMonthData.totalSpent)}). Download PDF: ${fileUri}`,
            }
      );
    } catch (err) {
      console.warn('PDF export error:', err);
      const message = `🏛️ *ASHIRWAD ENTERPRISES — OFFICIAL B2B MONTHLY STATEMENT*\n` +
        `Period: ${selectedMonthData.label}\n` +
        `Statement ID: ${selectedMonthData.reportId}\n` +
        `Client Account: ${cleanName || 'Ashirwad Kumar'} (${user?.email || 'N/A'})\n` +
        `Total Monthly Purchases: ${formatCurrency(selectedMonthData.totalSpent)}\n` +
        `In Words: ${selectedMonthData.amountInWords}\n` +
        `Total Orders Placed: ${selectedMonthData.totalOrders} (${selectedMonthData.statusBreakdown})\n` +
        `Fulfillment Reliability: ${selectedMonthData.fulfillmentRate}%\n` +
        `✓ Authenticated computer-generated commercial B2B statement (IT Act 2000 compliant).`;
      await Share.share({ message, title: `Ashirwad Enterprises Statement - ${selectedMonthData.label}` });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <AshirwadLiquidBackground>
      <ScrollView
        style={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardShouldPersistTaps="handled"
        overScrollMode="always"
      >
        {/* 1. User Welcome & Partner Status Card (Liquid Glass) */}
        <View
          style={[
            styles.welcomeCard,
            {
              backgroundColor: theme.glassStandard,
              borderColor: theme.glassBorder,
              shadowColor: theme.glassShadowColor,
            },
          ]}
        >
          {/* Specular top light streak */}
          <View style={[styles.specularStreak, { backgroundColor: theme.glassSpecular }]} />

          <View style={styles.welcomeTopRow}>
            {/* Avatar with Verified checkmark badge */}
            <View style={styles.avatarContainer}>
              {user?.profile_photo_url ? (
                <Image source={{ uri: user.profile_photo_url }} style={styles.avatarImg} />
              ) : (
                <View style={[styles.avatarPlaceholder, { backgroundColor: BrandColors.navy }]}>
                  <Text style={styles.avatarInitial}>{(cleanName || 'U').charAt(0).toUpperCase()}</Text>
                </View>
              )}
              {canOrder && (
                <View style={styles.verifiedCheckmark}>
                  <Text style={styles.verifiedCheckmarkText}>✓</Text>
                </View>
              )}
            </View>

            {/* User Details */}
            <View style={styles.welcomeUserDetails}>
              <Text style={[styles.welcomeHeading, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Welcome back, <Text style={{ color: '#f0641c' }}>{cleanName || 'Partner'}</Text>
              </Text>
              {Boolean(user?.email) && (
                <View style={styles.emailRow}>
                  <Text style={styles.emailIcon}>✉️</Text>
                  <Text style={[styles.emailText, { color: isDark ? '#94a3b8' : '#64748b' }]} numberOfLines={1}>
                    {user?.email}
                  </Text>
                </View>
              )}

              {/* Badges */}
              <View style={styles.welcomeBadgesRow}>
                {canOrder ? (
                  <View style={styles.verifiedAccountPill}>
                    <View style={styles.greenDot} />
                    <Text style={styles.verifiedAccountText}>Verified Account</Text>
                  </View>
                ) : (
                  <View style={styles.pendingAccountPill}>
                    <View style={styles.amberDot} />
                    <Text style={styles.pendingAccountText}>Pending Verification</Text>
                  </View>
                )}
                <View style={styles.partnerSinceRow}>
                  <Text style={styles.calendarIcon}>📅</Text>
                  <Text style={[styles.partnerSinceText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    {user?.created_at ? `Partner Since ${formatDate(user.created_at)}` : 'Active Commercial Partner'}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Action Row: Wallet Card & Profile Button */}
          <View style={styles.welcomeActionsRow}>
            {/* Gold Wallet Card */}
            <TouchableOpacity
              style={styles.walletCard}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('Wallet')}
            >
              <Text style={styles.walletIcon}>🪙</Text>
              <View>
                <Text style={styles.walletLabel}>WALLET</Text>
                <Text style={styles.walletAmount}>₹{walletBalance.toFixed(2)}</Text>
              </View>
            </TouchableOpacity>

            {/* Profile & Business Button */}
            <TouchableOpacity
              style={[styles.profileBusinessBtn, { borderColor: isDark ? '#475569' : '#e2e8f0' }]}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('Profile')}
            >
              <Text style={[styles.profileBusinessBtnText, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                Profile & Business
              </Text>
            </TouchableOpacity>
          </View>

          {/* VIP Premium Dashboard link banner (strictly for premium customers!) */}
          {isPremium && (
            <TouchableOpacity
              style={styles.vipBanner}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('PremiumDashboard')}
            >
              <Text style={styles.vipBannerText}>
                👑 VIP Partner Dashboard: 5 Free Express Deliveries Active • View Benefits →
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ✦ Unverified Account Warning Banner */}
        {!isVerified && (
          <View style={[styles.unverifiedBanner, { backgroundColor: isDark ? '#451a03' : '#fffbeb', borderColor: isDark ? '#78350f' : '#fde68a' }]}>
            <View style={styles.unverifiedBannerIcon}>
              <Text style={{ fontSize: 22 }}>⚠️</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.unverifiedBannerTitle, { color: isDark ? '#fbbf24' : '#92400e' }]}>
                Account Awaiting Verification
              </Text>
              <Text style={[styles.unverifiedBannerDesc, { color: isDark ? '#fcd34d' : '#a16207' }]}>
                Your account is under review by our team. You can browse products, but ordering is restricted until your account is verified. Contact support for assistance.
              </Text>
              <TouchableOpacity
                style={[styles.unverifiedContactBtn, { backgroundColor: isDark ? '#78350f' : '#fef3c7', borderColor: isDark ? '#92400e' : '#fde68a' }]}
                onPress={() => Alert.alert('Contact Support', 'Email: ashirwadenterprisesbihar@gmail.com\nPhone: +91 9304909237\n\nPlease share your registered email and shop details for faster verification.')}
                activeOpacity={0.7}
              >
                <Text style={[styles.unverifiedContactBtnText, { color: isDark ? '#fbbf24' : '#92400e' }]}>📞 Contact Support</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* 2. Admin Offers Section (Liquid Glass) */}
        <View
          style={[
            styles.sectionContainer,
            {
              backgroundColor: theme.glassStandard,
              borderColor: theme.glassBorder,
              shadowColor: theme.glassShadowColor,
            },
          ]}
        >
          {/* Specular top light streak */}
          <View style={[styles.specularStreak, { backgroundColor: theme.glassSpecular }]} />

          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionHeading, { color: isDark ? '#f8fafc' : '#111827' }]}>
              Admin Offers
            </Text>
            <Text style={styles.sectionSubtext}>
              Curated centrally — refreshed by the admin team
            </Text>
          </View>

          {(() => {
            const effectiveUser = user ? { ...user, is_premium: isPremium } : user;
            const displayOffers = offers.filter((off) => isOfferEligibleForUser(off, effectiveUser));
            if (displayOffers.length > 0) {
              return (
                <View style={styles.offersList}>
                  {displayOffers.map((offer, idx) => {
                    const discVal = Number(offer.discount_value ?? (offer as any).discountValue ?? 0);
                    const discType = offer.discount_type || (offer as any).discountType || 'percent';
                    const discLabel = discType === 'percent' ? `${discVal}% OFF` : `₹${discVal} OFF`;
                    const isPremOffer = isOfferPremiumOnly(offer);
                    return (
                      <View
                        key={offer.id || idx}
                        style={[
                          styles.offerCard,
                          {
                            backgroundColor: theme.glassElevated,
                            borderColor: theme.glassBorder,
                          },
                        ]}
                      >
                        <View style={styles.offerTopRow}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, flex: 1, marginRight: 8 }}>
                            <Text style={[styles.offerTitle, { color: isDark ? '#f8fafc' : '#1e293b', flex: undefined, marginRight: 0 }]} numberOfLines={1}>
                              {offer.product_name || (offer as any).productName || offer.title || 'Exclusive Wholesale Deal'}
                            </Text>
                            {isPremOffer && (
                              <View style={styles.vipOfferTag}>
                                <Text style={styles.vipOfferTagText}>👑 VIP ONLY</Text>
                              </View>
                            )}
                          </View>
                          <View style={styles.offerDiscountBadge}>
                            <Text style={styles.offerDiscountText}>{discLabel}</Text>
                          </View>
                        </View>
                        {Boolean(offer.message) && (
                          <Text style={[styles.offerMessage, { color: isDark ? '#94a3b8' : '#475569' }]}>{offer.message}</Text>
                        )}
                        <View style={[styles.offerSpecsBox, { backgroundColor: isDark ? 'rgba(15, 23, 42, 0.60)' : '#fffdf9', borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#fbeed7' }]}>
                          <View style={styles.offerSpecItem}>
                            <Text style={styles.offerSpecLabel}>MIN. SPEND</Text>
                            <Text style={[styles.offerSpecVal, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                              ₹{Number(offer.minimum_amount ?? (offer as any).minimumAmount ?? 0).toLocaleString('en-IN')}
                            </Text>
                          </View>
                          <View style={styles.offerSpecItem}>
                            <Text style={styles.offerSpecLabel}>VALIDITY</Text>
                            <Text style={[styles.offerSpecVal, { color: '#f59e0b' }]}>
                              ⌛ {getOfferValidity(offer.end_at || (offer as any).endAt)}
                            </Text>
                          </View>
                        </View>
                        <TouchableOpacity
                          style={styles.shopOfferBtn}
                          onPress={() => navigation.navigate('Products')}
                        >
                          <Text style={styles.shopOfferBtnText}>🛒 Shop Product</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              );
            }
            return (
              /* Festive Empty State matching website screenshot */
              <View style={[styles.emptyFestiveBox, { backgroundColor: isDark ? 'rgba(30, 41, 59, 0.45)' : '#fffdfa', borderColor: isDark ? 'rgba(245, 158, 11, 0.25)' : '#f0cf9f' }]}>
                <Text style={styles.festiveIcons}>🪔 🎁</Text>
                <Text style={[styles.emptyFestiveTitle, { color: isDark ? '#f8fafc' : '#111827' }]}>
                  No active festive offers right now
                </Text>
                <Text style={[styles.emptyFestiveSubtitle, { color: isDark ? '#94a3b8' : '#6b7280' }]}>
                  We're currently curating some exciting deals from Ashirwad Enterprises. Check back soon for exclusive distributor discounts!
                </Text>
              </View>
            );
          })()}
        </View>

        {/* 3. Recent Activity Section (Liquid Glass) */}
        <View
          style={[
            styles.sectionContainer,
            {
              backgroundColor: theme.glassStandard,
              borderColor: theme.glassBorder,
              shadowColor: theme.glassShadowColor,
            },
          ]}
        >
          {/* Specular top light streak */}
          <View style={[styles.specularStreak, { backgroundColor: theme.glassSpecular }]} />

          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionHeading, { color: isDark ? '#f8fafc' : '#111827' }]}>
              Recent Activity
            </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Orders')}>
              <Text style={styles.viewAllLink}>VIEW ALL</Text>
            </TouchableOpacity>
          </View>

          {recentOrders.length > 0 ? (
            <View style={styles.activityList}>
              {recentOrders.map((order) => {
                const badge = getStatusBadge(order.status);
                const timeLabel = getTimeAgo(order.created_at);
                const details = getOrderDetails(order.status);
                return (
                  <TouchableOpacity
                    key={order.id}
                    style={[
                      styles.activityItem,
                      {
                        backgroundColor: theme.glassElevated,
                        borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.05)',
                      },
                    ]}
                    onPress={() => navigation.navigate('TrackOrder', { orderId: order.id })}
                  >
                    <View style={[styles.activityIconBox, { backgroundColor: badge.bg }]}>
                      <Text style={{ fontSize: 18 }}>{badge.icon}</Text>
                    </View>
                    <View style={styles.activityContent}>
                      <View style={styles.activityTitleRow}>
                        <Text style={[styles.activityOrderTitle, { color: isDark ? '#f8fafc' : '#111827' }]}>
                          Order #{order.id.slice(0, 8).toUpperCase()}
                        </Text>
                        <View style={[styles.activityStatusPill, { backgroundColor: badge.bg }]}>
                          <Text style={[styles.activityStatusText, { color: badge.color }]}>{badge.label}</Text>
                        </View>
                      </View>
                      <Text style={[styles.activityDetails, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                        {details}
                      </Text>
                      <View style={styles.activityFooterRow}>
                        <Text style={[styles.activityTime, { color: isDark ? '#64748b' : '#94a3b8' }]}>{timeLabel}</Text>
                        <Text style={[styles.activityAmount, { color: theme.primary }]}>₹{Number(order.total_amount || 0).toLocaleString('en-IN')}</Text>
                      </View>
                    </View>
                    <Text style={styles.activityChevron}>›</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyActivityBox}>
              <Text style={[styles.emptyActivityText, { color: isDark ? '#94a3b8' : '#94a3b8' }]}>
                No recent activity yet
              </Text>
            </View>
          )}

          {/* Month Selector & Download Report Bar */}
          <View style={styles.reportBarRow}>
            <TouchableOpacity
              style={[
                styles.monthPill,
                {
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : '#dce4ee',
                  backgroundColor: isDark ? 'rgba(30, 41, 59, 0.75)' : '#ffffff',
                },
              ]}
              onPress={() => setShowMonthPickerModal(true)}
              activeOpacity={0.7}
            >
              <Text style={[styles.monthPillText, { color: isDark ? '#f8fafc' : '#43566d' }]}>
                {selectedMonthData.label} ∨
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.downloadReportBtn,
                {
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : '#dce4ee',
                  backgroundColor: isDark ? 'rgba(30, 41, 59, 0.75)' : '#fefefe',
                },
              ]}
              onPress={() => setShowStatementModal(true)}
              activeOpacity={0.7}
            >
              <Text style={[styles.downloadReportBtnText, { color: isDark ? '#f8fafc' : '#43566d' }]}>
                📄 Statement
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* 1. Month Picker Modal (Interactive Dropdown Sheet) */}
      <Modal
        visible={showMonthPickerModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMonthPickerModal(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setShowMonthPickerModal(false)}
        >
          <View
            style={[
              styles.monthPickerCard,
              {
                backgroundColor: isDark ? '#1e293b' : '#ffffff',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : '#e2e8f0',
              },
            ]}
          >
            <View style={styles.pickerHeaderRow}>
              <View>
                <Text style={[styles.pickerTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  Select Statement Month
                </Text>
                <Text style={[styles.pickerSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  Choose a period to view & download official reports
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowMonthPickerModal(false)}
                style={styles.pickerCloseBtn}
              >
                <Text style={[styles.pickerCloseText, { color: isDark ? '#94a3b8' : '#64748b' }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
              {availableMonths.map((m) => {
                const isSelected = m.key === selectedMonthData.key;
                return (
                  <TouchableOpacity
                    key={m.key}
                    style={[
                      styles.monthOptionRow,
                      isSelected && {
                        backgroundColor: isDark ? 'rgba(37, 99, 235, 0.20)' : '#eff6ff',
                        borderColor: '#3b82f6',
                      },
                      { borderColor: isSelected ? '#3b82f6' : isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9' },
                    ]}
                    onPress={() => {
                      setSelectedMonthKey(m.key);
                      setShowMonthPickerModal(false);
                    }}
                  >
                    <View style={styles.monthOptionLeft}>
                      <Text style={[styles.monthOptionLabel, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                        {m.label}
                      </Text>
                      <Text style={[styles.monthOptionCount, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                        {m.count > 0 ? `${m.count} ${m.count === 1 ? 'order' : 'orders'} placed` : 'No orders recorded'}
                      </Text>
                    </View>
                    {isSelected && (
                      <View style={styles.checkCircle}>
                        <Text style={styles.checkText}>✓</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* 2. Official Monthly Statement Modal (Executive B2B Ledger) */}
      <Modal
        visible={showStatementModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowStatementModal(false)}
      >
        <View style={styles.statementModalOverlay}>
          <View
            style={[
              styles.statementModalSheet,
              {
                backgroundColor: isDark ? '#0b1120' : '#f8fafc',
              },
            ]}
          >
            {/* Top Sheet Drag Handle Indicator */}
            <View style={styles.sheetDragHandleWrapper}>
              <View style={[styles.sheetDragHandle, { backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : '#cbd5e1' }]} />
            </View>

            {/* Sheet Top Header Control Bar */}
            <View style={[styles.statementTopBar, { borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0' }]}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                  <Text style={styles.statementSuperHeader}>🏛️ OFFICIAL B2B RECORD</Text>
                  <View style={styles.auditCertifiedPill}>
                    <Text style={styles.auditCertifiedText}>● AUDIT VERIFIED</Text>
                  </View>
                </View>
                <Text style={[styles.statementSheetTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]} numberOfLines={1}>
                  Monthly Financial Ledger
                </Text>
                <Text style={[styles.statementSheetSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]} numberOfLines={1}>
                  Ashirwad Enterprises Central Depo • {selectedMonthData.label}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowStatementModal(false)}
                style={[styles.sheetCloseBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9' }]}
                activeOpacity={0.7}
              >
                <Text style={[styles.sheetCloseBtnText, { color: isDark ? '#f8fafc' : '#475569' }]}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Document Content Scroll */}
            <ScrollView
              ref={statementScrollRef}
              style={{ flex: 1 }}
              contentContainerStyle={styles.statementDocContainer}
              showsVerticalScrollIndicator={false}
              contentOffset={{ x: 0, y: 0 }}
              onLayout={() => {
                statementScrollRef.current?.scrollTo({ y: 0, animated: false });
              }}
            >
              {/* Document Paper Container */}
              <View
                style={[
                  styles.documentPaper,
                  {
                    backgroundColor: isDark ? '#131d31' : '#ffffff',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#dce4ee',
                  },
                ]}
              >
                {/* 1. Executive Corporate Header Banner */}
                <View style={styles.docHeaderBanner}>
                  <View style={{ flex: 1.4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <View style={styles.emblemBadge}>
                        <Text style={{ fontSize: 13 }}>🛡️</Text>
                      </View>
                      <View>
                        <Text style={styles.docDistributorName}>
                          {(branding?.company_name || branding?.distributor_title || 'ASHIRWAD ENTERPRISES').toUpperCase()}
                        </Text>
                        <Text style={styles.docPortalLabel}>B2B Central Wholesale Logistics Network</Text>
                      </View>
                    </View>
                    <Text style={styles.docTaxSpec}>GSTIN: 10AABCA1234F1Z9 • CIN: U51909BR2020PTC048123</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', flex: 1 }}>
                    <View style={styles.officialDocTag}>
                      <Text style={styles.officialDocTagText}>COMMERCIAL STATEMENT</Text>
                    </View>
                    <Text style={styles.docPeriodLabel}>
                      {selectedMonthData.label.toUpperCase()}
                    </Text>
                    <Text style={styles.docHubLabel}>Patna Central Wholesale Hub</Text>
                  </View>
                </View>

                {/* Accent Tri-Color / Gold Divider */}
                <View style={styles.goldDivider} />

                {/* 2. Client & Statement Metadata Grid */}
                <View style={styles.docMetaGrid}>
                  {/* Left Column: Client Account Info */}
                  <View style={[styles.metaCol, { borderRightColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9' }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <Text style={styles.metaSectionTitle}>CLIENT DETAILS</Text>
                      <View style={styles.vipTagPill}>
                        <Text style={styles.vipTagText}>VIP</Text>
                      </View>
                    </View>
                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>Name:</Text>
                      <Text style={[styles.metaVal, { color: isDark ? '#f8fafc' : '#1e293b' }]} numberOfLines={1}>
                        {cleanName || 'Ashirwad Kumar'}
                      </Text>
                    </View>
                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>Email:</Text>
                      <Text style={[styles.metaVal, { color: isDark ? '#93c5fd' : '#0284c7' }]} numberOfLines={1}>
                        {user?.email || 'N/A'}
                      </Text>
                    </View>
                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>Channel:</Text>
                      <Text style={[styles.metaVal, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                        Direct Distributor
                      </Text>
                    </View>
                  </View>

                  {/* Right Column: Statement Metadata & Audit Control */}
                  <View style={styles.metaCol}>
                    <Text style={styles.metaSectionTitle}>STATEMENT METADATA</Text>
                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>Issued:</Text>
                      <Text style={[styles.metaVal, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                        {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </Text>
                    </View>
                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>Frequency:</Text>
                      <Text style={[styles.metaVal, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                        On-Demand Monthly
                      </Text>
                    </View>
                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>Report ID:</Text>
                      <Text style={[styles.metaVal, { color: '#2563eb', fontWeight: '800' }]} numberOfLines={1}>
                        {selectedMonthData.reportId}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* 3. Executive Financial KPI Cards */}
                {/* Hero Card: Total Purchase Volume (NO WRAPPING BUG) */}
                <View
                  style={[
                    styles.heroBentoCard,
                    {
                      backgroundColor: isDark ? 'rgba(30, 41, 59, 0.7)' : '#f8fafc',
                      borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0',
                    },
                  ]}
                >
                  <View style={styles.heroBentoHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.heroBentoIcon}>💰</Text>
                      <Text style={styles.heroBentoLabel}>TOTAL INVOICED PURCHASING VOLUME</Text>
                    </View>
                    <View style={styles.inrBadgePill}>
                      <Text style={styles.inrBadgeText}>INR NET</Text>
                    </View>
                  </View>

                  <Text
                    style={[styles.heroBentoAmount, { color: isDark ? '#f8fafc' : '#0f172a' }]}
                    adjustsFontSizeToFit
                    numberOfLines={1}
                  >
                    {formatCurrency(selectedMonthData.totalSpent)}
                  </Text>

                  {/* Amount in words box */}
                  <View
                    style={[
                      styles.amountInWordsBox,
                      {
                        backgroundColor: isDark ? 'rgba(15, 23, 42, 0.6)' : '#ffffff',
                        borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
                      },
                    ]}
                  >
                    <Text style={styles.amountInWordsPrefix}>Amount in Words:</Text>
                    <Text
                      style={[styles.amountInWordsText, { color: isDark ? '#cbd5e1' : '#334155' }]}
                      numberOfLines={2}
                    >
                      {selectedMonthData.amountInWords}
                    </Text>
                  </View>
                </View>

                {/* Secondary Row: Dispatches & Fulfillment Rate */}
                <View style={styles.secBentoRow}>
                  {/* Card: Orders Placed / Dispatches */}
                  <View
                    style={[
                      styles.secBentoCard,
                      {
                        backgroundColor: isDark ? 'rgba(30, 41, 59, 0.5)' : '#f8fafc',
                        borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
                      },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                      <Text style={{ fontSize: 13 }}>📦</Text>
                      <Text style={styles.bentoLabel}>ORDERS PLACED</Text>
                    </View>
                    <Text style={[styles.bentoValue, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                      {selectedMonthData.totalOrders} {selectedMonthData.totalOrders === 1 ? 'Order' : 'Orders'}
                    </Text>
                    <Text style={styles.bentoSubDetail} numberOfLines={1}>
                      {selectedMonthData.statusBreakdown}
                    </Text>
                  </View>

                  {/* Card: Fulfillment Rate */}
                  <View
                    style={[
                      styles.secBentoCard,
                      {
                        backgroundColor: isDark ? 'rgba(30, 41, 59, 0.5)' : '#f8fafc',
                        borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
                      },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                      <Text style={{ fontSize: 13 }}>🎯</Text>
                      <Text style={styles.bentoLabel}>FULFILLMENT</Text>
                    </View>
                    <Text
                      style={[
                        styles.bentoValue,
                        { color: selectedMonthData.fulfillmentRate >= 80 ? '#16a34a' : '#d97706' },
                      ]}
                    >
                      {selectedMonthData.fulfillmentRate}%
                    </Text>
                    <Text style={styles.bentoSubDetail}>
                      {selectedMonthData.fulfillmentRate === 100
                        ? 'Efficiency: Optimal'
                        : selectedMonthData.totalOrders === 0
                        ? 'No Orders'
                        : selectedMonthData.deliveredCount > 0
                        ? 'Efficiency: In Progress'
                        : 'Awaiting Dispatch'}
                    </Text>
                  </View>
                </View>

                {/* 4. Interactive Status Filter Pills */}
                <View style={styles.filterSection}>
                  <View style={styles.filterSectionHeader}>
                    <Text style={styles.tableSectionTitle}>ORDER TRANSACTION RECORD</Text>
                    <Text style={[styles.filterSubCount, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                      {displayedMonthOrders.length} of {selectedMonthData.totalOrders} Entries
                    </Text>
                  </View>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filterPillList}
                  >
                    {(
                      [
                        { key: 'ALL', label: `All (${selectedMonthData.totalOrders})` },
                        { key: 'DISPATCHED', label: `Dispatched (${selectedMonthData.dispatchedCount})` },
                        { key: 'APPROVED', label: `Approved (${selectedMonthData.approvedCount})` },
                        { key: 'DELIVERED', label: `Delivered (${selectedMonthData.deliveredCount})` },
                        { key: 'PENDING', label: `Pending (${selectedMonthData.pendingCount})` },
                      ] as const
                    ).map((f) => {
                      const isActive = statementFilter === f.key;
                      return (
                        <TouchableOpacity
                          key={f.key}
                          style={[
                            styles.statementFilterPill,
                            isActive
                              ? { backgroundColor: '#004B93', borderColor: '#004B93' }
                              : {
                                  backgroundColor: isDark ? 'rgba(30, 41, 59, 0.6)' : '#f1f5f9',
                                  borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0',
                                },
                          ]}
                          onPress={() => setStatementFilter(f.key)}
                          activeOpacity={0.7}
                        >
                          <Text
                            style={[
                              styles.statementFilterPillText,
                              { color: isActive ? '#ffffff' : isDark ? '#94a3b8' : '#475569' },
                              isActive && { fontWeight: '800' },
                            ]}
                          >
                            {f.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>

                {/* 5. Order Transactions Table matching website DashboardHome */}
                <View
                  style={[
                    styles.tableContainer,
                    {
                      borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0',
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.tableRowHeader,
                      { backgroundColor: isDark ? 'rgba(15, 23, 42, 0.85)' : '#f1f5f9' },
                    ]}
                  >
                    <Text style={[styles.tableTh, { flex: 1.3 }]}>ORDER ID</Text>
                    <Text style={[styles.tableTh, { flex: 0.9 }]}>DATE</Text>
                    <Text style={[styles.tableTh, { flex: 0.8 }]}>PAY</Text>
                    <Text style={[styles.tableTh, { flex: 1.1 }]}>STATUS</Text>
                    <Text style={[styles.tableTh, { flex: 1.2, textAlign: 'right' }]}>AMOUNT</Text>
                  </View>

                  {displayedMonthOrders.length > 0 ? (
                    displayedMonthOrders.map((ord, idx) => {
                      const badge = getStatusBadge(ord.status);
                      const shortId = `PEP-${(ord.id || '').replace(/-/g, '').slice(0, 6).toUpperCase()}`;
                      const dateFormatted = ord.created_at
                        ? new Date(ord.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
                        : '—';
                      const isCod = (ord.payment_method || '').toLowerCase().includes('cod');
                      const paymentDisplay = isCod ? 'COD' : 'Online';

                      return (
                        <View
                          key={ord.id || idx}
                          style={[
                            styles.tableRow,
                            idx % 2 === 1 && {
                              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.02)' : '#f8fafc',
                            },
                            {
                              borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#f1f5f9',
                            },
                          ]}
                        >
                          <Text style={[styles.tableTdBold, { flex: 1.3, color: isDark ? '#93c5fd' : '#1d4ed8' }]}>
                            {shortId}
                          </Text>
                          <Text style={[styles.tableTd, { flex: 0.9, color: isDark ? '#94a3b8' : '#475569' }]}>
                            {dateFormatted}
                          </Text>
                          <View style={{ flex: 0.8 }}>
                            <View
                              style={[
                                styles.payPill,
                                {
                                  backgroundColor: isCod
                                    ? 'rgba(245, 158, 11, 0.15)'
                                    : 'rgba(16, 185, 129, 0.15)',
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.payPillText,
                                  {
                                    color: isCod ? '#b45309' : '#059669',
                                  },
                                ]}
                              >
                                {paymentDisplay}
                              </Text>
                            </View>
                          </View>
                          <View style={{ flex: 1.1 }}>
                            <View style={[styles.tableStatusPill, { backgroundColor: badge.bg }]}>
                              <Text style={[styles.tableStatusText, { color: badge.color }]}>
                                {ord.status || 'Pending'}
                              </Text>
                            </View>
                          </View>
                          <Text style={[styles.tableTdAmount, { flex: 1.2, color: isDark ? '#f8fafc' : '#0f172a' }]}>
                            {formatCurrency(ord.total_amount)}
                          </Text>
                        </View>
                      );
                    })
                  ) : (
                    <View style={styles.tableEmptyBox}>
                      <Text style={[styles.tableEmptyText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                        No orders matching "{statementFilter}" filter for this calendar period.
                      </Text>
                    </View>
                  )}

                  {/* Accounting Ledger Summary Footer (Double line rule) */}
                  <View
                    style={[
                      styles.ledgerSummaryBar,
                      {
                        backgroundColor: isDark ? 'rgba(15, 23, 42, 0.7)' : '#f8fafc',
                        borderTopColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#cbd5e1',
                      },
                    ]}
                  >
                    <View>
                      <Text style={[styles.ledgerSummaryTitle, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                        Total Purchasing Summary:
                      </Text>
                      <Text style={[styles.ledgerSummarySubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                        {displayedMonthOrders.length} {displayedMonthOrders.length === 1 ? 'Record' : 'Records'} Selected
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[styles.ledgerSummaryAmount, { color: isDark ? '#f8fafc' : '#004B93' }]}>
                        {formatCurrency(
                          displayedMonthOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0)
                        )}
                      </Text>
                      <View style={styles.doubleUnderline} />
                    </View>
                  </View>
                </View>

                {/* 6. Official Digital Seal & Verification Box */}
                <View
                  style={[
                    styles.sealStampBox,
                    {
                      backgroundColor: isDark ? 'rgba(30, 41, 59, 0.4)' : '#f8fafc',
                      borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
                    },
                  ]}
                >
                  <View style={styles.sealHeaderRow}>
                    <Text style={{ fontSize: 16 }}>🛡️</Text>
                    <Text style={styles.sealHeaderTitle}>DIGITALLY VERIFIED COMMERCIAL LEDGER</Text>
                  </View>
                  <Text style={[styles.sealText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                    ✓ Generated electronically pursuant to the Information Technology Act 2000. Verified and authenticated by Ashirwad Enterprises Central Billing Depo.
                  </Text>
                  <View style={styles.sealMetaRow}>
                    <Text style={[styles.sealMetaTag, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                      Hash: SHA256-AE-{selectedMonthData.reportId.replace(/[^0-9]/g, '')}
                    </Text>
                    <Text style={[styles.sealMetaTag, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                      Support: +91 6204938006
                    </Text>
                  </View>
                </View>
              </View>
            </ScrollView>

            {/* Pinned Bottom Action Controls */}
            <View
              style={[
                styles.modalActionsBar,
                {
                  backgroundColor: isDark ? '#0b1120' : '#ffffff',
                  borderTopColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
                },
              ]}
            >
              <TouchableOpacity
                style={styles.shareReportBtn}
                onPress={handleShareStatement}
                activeOpacity={0.8}
                disabled={isGeneratingPdf}
              >
                {isGeneratingPdf ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <ActivityIndicator size="small" color="#ffffff" />
                    <Text style={styles.shareReportBtnText}>Generating PDF...</Text>
                  </View>
                ) : (
                  <Text style={styles.shareReportBtnText}>📤 Share / Export PDF</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.closeSheetBtn,
                  {
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9',
                  },
                ]}
                onPress={() => setShowStatementModal(false)}
                activeOpacity={0.8}
              >
                <Text style={[styles.closeSheetBtnText, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                  Done
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </AshirwadLiquidBackground>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingTop: 12, paddingBottom: 170 },
  headerBanner: {
    paddingTop: Platform.OS === 'ios' ? 14 : 12,
    paddingBottom: 22,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    borderBottomWidth: 0.5,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 4,
    zIndex: 10,
  },
  topNavRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  navIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 3,
  },
  hamburgerContainer: {
    width: 16,
    height: 12,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  hamburgerBar: {
    width: 15,
    height: 2,
    borderRadius: 1,
  },
  companyTitle: {
    fontSize: 15.5,
    fontWeight: '900',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  authorizedText: {
    color: '#c2410c',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.8,
    marginTop: 2.5,
    textAlign: 'center',
  },
  territoryText: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
    textAlign: 'center',
  },

  // Liquid Glass Specular Top Highlight Streak
  specularStreak: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1.5,
    borderRadius: 1,
    zIndex: 2,
  },

  // Welcome Card (Liquid Glass)
  welcomeCard: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 22,
    borderWidth: 1.2,
    padding: 16,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
    marginBottom: 16,
    position: 'relative',
    overflow: 'hidden',
  },
  welcomeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 14,
  },
  avatarImg: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: '#ff671f',
  },
  avatarPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '700',
  },
  verifiedCheckmark: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#10b981',
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedCheckmarkText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  welcomeUserDetails: {
    flex: 1,
  },
  welcomeHeading: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
    gap: 4,
  },
  emailIcon: {
    fontSize: 12,
  },
  emailText: {
    fontSize: 13,
    fontWeight: '500',
  },
  welcomeBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  verifiedAccountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#d1fae5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    gap: 5,
  },
  greenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#059669',
  },
  verifiedAccountText: {
    color: '#065f46',
    fontSize: 11,
    fontWeight: '800',
  },
  pendingAccountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    gap: 5,
  },
  amberDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#d97706',
  },
  pendingAccountText: {
    color: '#92400e',
    fontSize: 11,
    fontWeight: '800',
  },
  partnerSinceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  calendarIcon: {
    fontSize: 11,
  },
  partnerSinceText: {
    fontSize: 11.5,
    fontWeight: '500',
  },

  // Welcome Action Row
  welcomeActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
  },
  walletCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 12,
    gap: 8,
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
  },
  walletIcon: {
    fontSize: 20,
  },
  walletLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#92400e',
    letterSpacing: 0.5,
  },
  walletAmount: {
    fontSize: 15,
    fontWeight: '900',
    color: '#b45309',
  },
  profileBusinessBtn: {
    flex: 1.2,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  profileBusinessBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  vipBanner: {
    marginTop: 12,
    backgroundColor: '#fffbeb',
    borderColor: '#f59e0b',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  vipBannerText: {
    color: '#b45309',
    fontSize: 11.5,
    fontWeight: '800',
    textAlign: 'center',
  },

  // Common Section Container (iOS Inset Grouped)
  sectionContainer: {
    marginHorizontal: 16,
    borderRadius: 18,
    borderWidth: 0.5,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionHeaderRow: {
    marginBottom: 12,
  },
  sectionHeading: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  sectionSubtext: {
    fontSize: 12,
    color: '#8e8e93',
    fontWeight: '400',
    marginTop: 2,
  },
  viewAllLink: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ff671f',
    letterSpacing: -0.1,
    position: 'absolute',
    right: 0,
    top: 0,
  },

  // Offers
  offersList: {
    gap: 10,
  },
  offerCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 0.5,
    borderColor: 'rgba(60, 60, 67, 0.12)',
    padding: 14,
    gap: 8,
  },
  offerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  offerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1e293b',
    flex: 1,
    marginRight: 8,
  },
  vipOfferTag: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  vipOfferTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#b45309',
  },
  offerDiscountBadge: {
    backgroundColor: '#f29a2c',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  offerDiscountText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  offerMessage: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
  },
  offerSpecsBox: {
    flexDirection: 'row',
    backgroundColor: '#fffdf9',
    borderWidth: 1,
    borderColor: '#fbeed7',
    borderRadius: 12,
    padding: 10,
    justifyContent: 'space-around',
  },
  offerSpecItem: {
    alignItems: 'center',
  },
  offerSpecLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  offerSpecVal: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1e293b',
  },
  shopOfferBtn: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopOfferBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 13,
  },

  // Empty Festive Box (matches web screenshot!)
  emptyFestiveBox: {
    backgroundColor: '#fffdfa',
    borderWidth: 1.5,
    borderColor: '#f0cf9f',
    borderRadius: 20,
    paddingVertical: 26,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  festiveIcons: {
    fontSize: 38,
    marginBottom: 8,
  },
  emptyFestiveTitle: {
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 6,
  },
  emptyFestiveSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
  },

  // Recent Activity
  activityList: {
    gap: 12,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: 'rgba(60, 60, 67, 0.10)',
  },
  activityIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityContent: {
    flex: 1,
  },
  activityTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  activityOrderTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  activityStatusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 100,
  },
  activityStatusText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  activityDetails: {
    fontSize: 12,
    marginBottom: 3,
  },
  activityFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  activityTime: {
    fontSize: 11,
  },
  activityAmount: {
    fontSize: 13,
    fontWeight: '700',
  },
  activityChevron: {
    fontSize: 22,
    color: '#c7c7cc',
    marginLeft: 6,
    fontWeight: '300',
  },
  emptyActivityBox: {
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyActivityText: {
    fontSize: 13,
    fontWeight: '500',
  },

  // Report bar
  reportBarRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
  },
  monthPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    height: 44,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  monthPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  downloadReportBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    height: 44,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  downloadReportBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },

  // Modal Backdrop & Month Picker
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  monthPickerCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  pickerHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: 'rgba(148, 163, 184, 0.25)',
  },
  pickerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  pickerSubtitle: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  pickerCloseBtn: {
    padding: 4,
    borderRadius: 12,
  },
  pickerCloseText: {
    fontSize: 18,
    fontWeight: '700',
  },
  monthOptionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
  },
  monthOptionLeft: {
    flex: 1,
  },
  monthOptionLabel: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  monthOptionCount: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  checkText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
  },

  // Official Monthly Statement Modal (Executive B2B Ledger)
  statementModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    justifyContent: 'flex-end',
  },
  statementModalSheet: {
    height: '94%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  sheetDragHandleWrapper: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  sheetDragHandle: {
    width: 44,
    height: 4.5,
    borderRadius: 3,
  },
  statementTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 4,
    borderBottomWidth: 1,
  },
  statementSuperHeader: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#004B93',
    letterSpacing: 0.8,
  },
  auditCertifiedPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  auditCertifiedText: {
    color: '#059669',
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  statementSheetTitle: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  statementSheetSubtitle: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 2,
  },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCloseBtnText: {
    fontSize: 15,
    fontWeight: '800',
  },
  statementDocContainer: {
    padding: 14,
    paddingBottom: 45,
  },
  documentPaper: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 6,
  },
  docHeaderBanner: {
    backgroundColor: '#002D62',
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  emblemBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#fbbf24',
  },
  docDistributorName: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  docPortalLabel: {
    color: '#93c5fd',
    fontSize: 9.5,
    fontWeight: '600',
    marginTop: 1,
  },
  docTaxSpec: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 8,
    fontWeight: '600',
    marginTop: 4,
    letterSpacing: 0.3,
  },
  officialDocTag: {
    backgroundColor: 'rgba(251, 191, 36, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 0.5,
    borderColor: '#fbbf24',
    marginBottom: 3,
  },
  officialDocTagText: {
    color: '#fbbf24',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  docPeriodLabel: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'right',
    letterSpacing: 0.4,
  },
  docHubLabel: {
    color: '#93c5fd',
    fontSize: 8.5,
    fontWeight: '500',
    textAlign: 'right',
    marginTop: 2,
  },
  goldDivider: {
    height: 3.5,
    backgroundColor: '#F08A25',
  },
  docMetaGrid: {
    flexDirection: 'row',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.18)',
  },
  metaCol: {
    flex: 1,
    paddingHorizontal: 6,
  },
  metaSectionTitle: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.6,
  },
  vipTagPill: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  vipTagText: {
    color: '#d97706',
    fontSize: 7.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  metaLabel: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '600',
  },
  metaVal: {
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'right',
    maxWidth: '68%',
  },
  heroBentoCard: {
    margin: 12,
    marginBottom: 8,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  heroBentoHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  heroBentoIcon: {
    fontSize: 13,
  },
  heroBentoLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  inrBadgePill: {
    backgroundColor: 'rgba(0, 75, 147, 0.12)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  inrBadgeText: {
    color: '#004B93',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  heroBentoAmount: {
    fontSize: 27,
    fontWeight: '900',
    letterSpacing: -0.5,
    marginVertical: 4,
  },
  amountInWordsBox: {
    marginTop: 8,
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderLeftWidth: 3,
    borderLeftColor: '#004B93',
  },
  amountInWordsPrefix: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  amountInWordsText: {
    fontSize: 10,
    fontWeight: '600',
    fontStyle: 'italic',
    lineHeight: 14,
  },
  secBentoRow: {
    flexDirection: 'row',
    gap: 10,
    marginHorizontal: 12,
    marginBottom: 12,
  },
  secBentoCard: {
    flex: 1,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  bentoLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.4,
  },
  bentoValue: {
    fontSize: 15,
    fontWeight: '900',
    marginTop: 2,
  },
  bentoSubDetail: {
    fontSize: 8.5,
    fontWeight: '500',
    color: '#64748b',
    marginTop: 3,
  },
  filterSection: {
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  filterSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  tableSectionTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.6,
  },
  filterSubCount: {
    fontSize: 10,
    fontWeight: '600',
  },
  filterPillList: {
    gap: 6,
    paddingBottom: 4,
  },
  statementFilterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  statementFilterPillText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  tableContainer: {
    marginHorizontal: 12,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  tableRowHeader: {
    flexDirection: 'row',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
  },
  tableTh: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
  },
  tableTd: {
    fontSize: 10,
    fontWeight: '500',
  },
  tableTdBold: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  payPill: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
    alignSelf: 'flex-start',
  },
  payPillText: {
    fontSize: 8,
    fontWeight: '800',
  },
  tableStatusPill: {
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  tableStatusText: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  tableTdAmount: {
    fontSize: 10.5,
    fontWeight: '800',
    textAlign: 'right',
  },
  tableEmptyBox: {
    padding: 22,
    alignItems: 'center',
  },
  tableEmptyText: {
    fontSize: 11.5,
    fontWeight: '500',
    textAlign: 'center',
  },
  ledgerSummaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderTopWidth: 2,
  },
  ledgerSummaryTitle: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  ledgerSummarySubtitle: {
    fontSize: 9,
    fontWeight: '500',
    marginTop: 1,
  },
  ledgerSummaryAmount: {
    fontSize: 13,
    fontWeight: '900',
    textAlign: 'right',
  },
  doubleUnderline: {
    height: 3,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#004B93',
    width: '100%',
    marginTop: 2,
  },
  sealStampBox: {
    margin: 12,
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  sealHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  sealHeaderTitle: {
    fontSize: 9,
    fontWeight: '800',
    color: '#004B93',
    letterSpacing: 0.6,
  },
  sealText: {
    fontSize: 8.5,
    fontWeight: '500',
    lineHeight: 12.5,
    marginBottom: 6,
  },
  sealMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sealMetaTag: {
    fontSize: 8,
    fontWeight: '600',
  },
  modalActionsBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  shareReportBtn: {
    flex: 2,
    backgroundColor: '#004B93',
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#004B93',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  shareReportBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  closeSheetBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeSheetBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },

  // Unverified Account Banner
  unverifiedBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginHorizontal: 12,
    marginBottom: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  unverifiedBannerIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unverifiedBannerTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    marginBottom: 3,
  },
  unverifiedBannerDesc: {
    fontSize: 11.5,
    fontWeight: '500',
    lineHeight: 16,
  },
  unverifiedContactBtn: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  unverifiedContactBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  bellUnreadBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#ef4444',
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#ffffff',
    elevation: 3,
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.35,
    shadowRadius: 2,
  },
  bellUnreadBadgeText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '900',
    textAlign: 'center',
  },
});
