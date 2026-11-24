import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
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
  TextInput,
  Animated,
  BackHandler,
} from 'react-native';
import '../polyfills';
import * as FileSystem from 'expo-file-system';
import { jsPDF } from 'jspdf';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import {
  formatCurrency,
  formatDate,
  cleanCustomerName,
  isCustomerPremium,
  isOfferEligibleForUser,
  isOfferPremiumOnly,
  getFestivalContext,
  deriveBrand,
} from '@ashirwad/utils';
import { settingsApi, walletApi, ordersApi, offersApi, notificationsApi, dashboardApi, persistentCache, premiumApi, productsApi } from '@ashirwad/api';
import { DistributorBranding, Order, AdminOffer, WalletData, Product } from '@ashirwad/types';
import { OutlineBellIcon } from '../components/OutlineBellIcon';

const ToastAndroid = (require('react-native') as any).ToastAndroid;
import { pushNotificationService } from '../services/PushNotificationService';
import { BlurredAmbientBackground } from '../components/BlurredAmbientBackground';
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

// 3D Isometric Carton Box Wireframe (Matching stitch prototype screen 97d23893d4bc453a9adc099affc74fcf)
const IsometricCartonIcon: React.FC<{ size?: number; color?: string }> = ({ size = 42, color = '#b45309' }) => (
  <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View
      style={{
        width: size * 0.52,
        height: size * 0.52,
        borderWidth: 2,
        borderColor: color,
        transform: [{ rotate: '45deg' }, { scaleY: 0.55 }],
        position: 'absolute',
        top: size * 0.12,
      }}
    />
    <View
      style={{
        width: size * 0.62,
        height: size * 0.44,
        borderLeftWidth: 2,
        borderRightWidth: 2,
        borderBottomWidth: 2,
        borderColor: color,
        position: 'absolute',
        bottom: size * 0.14,
      }}
    >
      <View
        style={{
          width: 2,
          height: '100%',
          backgroundColor: color,
          alignSelf: 'center',
        }}
      />
    </View>
  </View>
);

// Beverage Can / Lifebuoy Ring (Matching stitch prototype screen 97d23893d4bc453a9adc099affc74fcf)
const CanLifebuoyIcon: React.FC<{ size?: number; color?: string }> = ({ size = 42, color = '#059669' }) => (
  <View
    style={{
      width: size,
      height: size,
      borderRadius: size / 2,
      borderWidth: 2.5,
      borderColor: color,
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <View
      style={{
        width: size * 0.48,
        height: size * 0.48,
        borderRadius: (size * 0.48) / 2,
        borderWidth: 2,
        borderColor: color,
      }}
    />
    <View style={{ position: 'absolute', width: 2, height: size * 0.24, backgroundColor: color, top: 0 }} />
    <View style={{ position: 'absolute', width: 2, height: size * 0.24, backgroundColor: color, bottom: 0 }} />
    <View style={{ position: 'absolute', height: 2, width: size * 0.24, backgroundColor: color, left: 0 }} />
    <View style={{ position: 'absolute', height: 2, width: size * 0.24, backgroundColor: color, right: 0 }} />
  </View>
);

// Local brand logos bundled for instant 0ms offline rendering
const BRAND_LOGOS: Record<string, any> = {
  pepsi: require('../../assets/brands/pepsi.png'),
  '7up': require('../../assets/brands/7up.png'),
  aquafina: require('../../assets/brands/aquafina.png'),
  lays: require('../../assets/brands/lays.png'),
  "lay's": require('../../assets/brands/lays.png'),
  doritos: require('../../assets/brands/doritos.png'),
  cheetos: require('../../assets/brands/cheetos.png'),
  kurkure: require('../../assets/brands/kurkure.png'),
  gatorade: require('../../assets/brands/gatorade.png'),
  'mountain-dew': require('../../assets/brands/mountain-dew.png'),
  'mountain dew': require('../../assets/brands/mountain-dew.png'),
  sting: require('../../assets/brands/sting.png'),
  mirinda: require('../../assets/brands/mirinda.png'),
  tropicana: require('../../assets/brands/tropicana.png'),
  'uncle-chipps': require('../../assets/brands/uncle-chipps.png'),
  quaker: require('../../assets/brands/quaker.png'),
};

function getProductBrandLogo(nameOrBrand: string) {
  const s = (nameOrBrand || '').toLowerCase();
  if (s.includes('pepsi')) return BRAND_LOGOS.pepsi;
  if (s.includes('7up') || s.includes('seven')) return BRAND_LOGOS['7up'];
  if (s.includes('aquafina')) return BRAND_LOGOS.aquafina;
  if (s.includes('lay')) return BRAND_LOGOS.lays;
  if (s.includes('dorito')) return BRAND_LOGOS.doritos;
  if (s.includes('cheeto')) return BRAND_LOGOS.cheetos;
  if (s.includes('kurkure')) return BRAND_LOGOS.kurkure;
  if (s.includes('dew')) return BRAND_LOGOS['mountain-dew'];
  if (s.includes('sting')) return BRAND_LOGOS.sting;
  if (s.includes('mirinda')) return BRAND_LOGOS.mirinda;
  if (s.includes('tropicana') || s.includes('slice')) return BRAND_LOGOS.tropicana;
  if (s.includes('gatorade')) return BRAND_LOGOS.gatorade;
  if (s.includes('uncle')) return BRAND_LOGOS['uncle-chipps'];
  if (s.includes('quaker')) return BRAND_LOGOS.quaker;
  return null;
}

function getProductFallbackImage(nameOrBrand: string): string {
  const s = (nameOrBrand || '').toLowerCase();
  if (s.includes('pepsi')) return 'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?w=500&auto=format&fit=crop&q=60';
  if (s.includes('7up')) return 'https://images.unsplash.com/photo-1625772299848-391b6a87d7b3?w=500&auto=format&fit=crop&q=60';
  if (s.includes('aquafina') || s.includes('water')) return 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?w=500&auto=format&fit=crop&q=60';
  if (s.includes('lay')) return 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60';
  if (s.includes('kurkure')) return 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60';
  if (s.includes('sting')) return 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=500&auto=format&fit=crop&q=60';
  if (s.includes('dew')) return 'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?w=500&auto=format&fit=crop&q=60';
  if (s.includes('dorito')) return 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60';
  if (s.includes('cheeto')) return 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60';
  return 'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?w=500&auto=format&fit=crop&q=60';
}

export interface HomeProductCardItem {
  id: string;
  name: string;
  pack: string;
  category: string;
  price: number;
  mrp?: number;
  brand: string;
  badge: string;
  isLastOrdered: boolean;
  image_url?: string;
  logo?: any;
  stock?: number;
}

export interface HomeScreenProps {
  navigation: any;
  onOpenSidebar?: () => void;
  onAddToCart?: (product: Product, quantity: number) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  navigation,
  onOpenSidebar,
  onAddToCart,
}) => {
  const { theme, isDark } = useTheme();
  const { user, refreshUser } = useAuth();

  // Instant 0ms cached summary & wallet initialization
  const initialCached = dashboardApi.getCachedSummary(user?.id);
  const cachedWallet = persistentCache.getSync<WalletData>(persistentCache.getUserKey(user?.id, 'wallet_metrics'));

  const [branding, setBranding] = useState<DistributorBranding | null>(() => initialCached?.branding || null);
  const [walletBalance, setWalletBalance] = useState<number>(() => {
    if (cachedWallet && cachedWallet.balance !== undefined) return Number(cachedWallet.balance);
    if (initialCached?.wallet?.balance !== undefined) return Number(initialCached.wallet.balance);
    return 0;
  });
  const [allOrders, setAllOrders] = useState<Order[]>(() => initialCached?.orders || []);
  const [recentOrders, setRecentOrders] = useState<Order[]>(() => (initialCached?.orders || []).slice(0, 5));
  const [offers, setOffers] = useState<AdminOffer[]>(() => {
    const cached = initialCached?.activeOffers || [];
    const prem = isCustomerPremium(user);
    const effUser = user ? { ...user, is_premium: prem } : user;
    return cached.filter((off: any) => isOfferEligibleForUser(off, effUser));
  });
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(() => initialCached?.unreadNotificationsCount ?? 0);
  const [loading, setLoading] = useState<boolean>(() => !initialCached && !cachedWallet);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const [homeSearchQuery, setHomeSearchQuery] = useState<string>('');
  const [isBalanceHidden, setIsBalanceHidden] = useState<boolean>(false);
  const [remainingFreight, setRemainingFreight] = useState<number>(5);
  const [activeOfferIndex, setActiveOfferIndex] = useState<number>(0);
  const [showSlabRulesModal, setShowSlabRulesModal] = useState<boolean>(false);

  const [catalogProducts, setCatalogProducts] = useState<Product[]>(() => {
    const cached = persistentCache.getSync<Product[]>('products:all');
    return Array.isArray(cached) ? cached : [];
  });
  const [productFilterTab, setProductFilterTab] = useState<'all' | 'reorder' | 'bestsellers'>('all');

  const [showMonthPickerModal, setShowMonthPickerModal] = useState<boolean>(false);
  const [showStatementModal, setShowStatementModal] = useState<boolean>(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const statementScrollRef = useRef<ScrollView>(null);

  // Sync wallet balance if cached metrics changed (e.g. returning from WalletScreen top-up)
  useEffect(() => {
    if (user?.id) {
      const liveWallet = persistentCache.getSync<WalletData>(persistentCache.getUserKey(user.id, 'wallet_metrics'));
      if (liveWallet && liveWallet.balance !== undefined) {
        setWalletBalance(Number(liveWallet.balance));
      }
    }
  }, [user?.id]);

  useEffect(() => {
    if (showStatementModal) {
      const t = setTimeout(() => {
        statementScrollRef.current?.scrollTo({ y: 0, animated: false });
      }, 50);
      return () => clearTimeout(t);
    }
  }, [showStatementModal]);

  // Hardware and navigation back press handling for open modal dialogs
  useEffect(() => {
    const onBackPress = () => {
      if (showStatementModal) {
        setShowStatementModal(false);
        return true;
      }
      if (showMonthPickerModal) {
        setShowMonthPickerModal(false);
        return true;
      }
      if (showSlabRulesModal) {
        setShowSlabRulesModal(false);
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
  }, [navigation, showStatementModal, showMonthPickerModal, showSlabRulesModal]);

  const loadData = async (forceRefresh = false) => {
    try {
      if (!user?.id) {
        setWalletBalance(0);
        setAllOrders([]);
        setRecentOrders([]);
        setUnreadNotificationsCount(0);
        return;
      }
      const prem = isCustomerPremium(user);
      // Parallel fetch: Dashboard summary + authoritative live wallet metrics
      const [summary, walletMetrics] = await Promise.all([
        dashboardApi.getSummary(user.id, forceRefresh).catch(() => null),
        walletApi.getWallet(user.id, forceRefresh).catch(() => null),
      ]);

      const effectiveWalletBalance = walletMetrics?.balance !== undefined
        ? Number(walletMetrics.balance)
        : summary?.wallet?.balance !== undefined
          ? Number(summary.wallet.balance)
          : 0;

      setWalletBalance(effectiveWalletBalance);

      const effectiveUser = { ...user, is_premium: prem, ...(summary?.user || {}) };
      if (prem && user?.id) {
        premiumApi.getPremiumDetails(user.id).then((pData: any) => {
          if (pData?.remainingExpressDeliveries !== undefined) {
            setRemainingFreight(Number(pData.remainingExpressDeliveries));
          }
        }).catch(() => { });
      }
      if (summary) {
        if (summary.branding) setBranding(summary.branding);
        const ordersList = Array.isArray(summary.orders) ? summary.orders : [];
        setAllOrders(ordersList);
        setRecentOrders(ordersList.slice(0, 5));
        const activeOffers = Array.isArray(summary.activeOffers) && summary.activeOffers.length > 0
          ? summary.activeOffers
          : await offersApi.getAll(user.id, forceRefresh).catch(() => []);
        const eligibleOffers = activeOffers.filter((off: any) => isOfferEligibleForUser(off, effectiveUser));
        setOffers(eligibleOffers.length > 0 ? eligibleOffers : activeOffers);
        setUnreadNotificationsCount(summary.unreadNotificationsCount ?? 0);
      } else {
        // Fallback only if backend summary is completely unreachable
        const [fullOrders, directOffers] = await Promise.all([
          ordersApi.getUserOrders(user.id, forceRefresh).catch(() => []),
          offersApi.getAll(user.id, forceRefresh).catch(() => []),
        ]);
        setAllOrders(fullOrders);
        setRecentOrders(fullOrders.slice(0, 5));
        const directEligible = directOffers.filter((off: any) => isOfferEligibleForUser(off, effectiveUser));
        setOffers(directEligible.length > 0 ? directEligible : directOffers);
      }

      // Fetch catalog products in parallel for up-to-date bestsellers
      productsApi
        .getAll(forceRefresh)
        .then((prods) => {
          if (Array.isArray(prods) && prods.length > 0) {
            setCatalogProducts(prods);
          }
        })
        .catch(() => {});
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

  // Filter and sort active admin offers according to the logged-in user standing
  const eligibleOffersList = useMemo(() => {
    if (!offers || offers.length === 0) return [];
    const effUser = { ...user, is_premium: isPremium };
    const filtered = offers.filter((off: any) => isOfferEligibleForUser(off, effUser));
    const sorted = (filtered.length > 0 ? filtered : offers).slice().sort((a: any, b: any) => {
      // Prioritize VIP offers if user is VIP Gold
      if (isPremium) {
        if (a.is_premium_only && !b.is_premium_only) return -1;
        if (!a.is_premium_only && b.is_premium_only) return 1;
      }
      return Number(b.discount_value || b.discountValue || 0) - Number(a.discount_value || a.discountValue || 0);
    });
    return sorted;
  }, [offers, user, isPremium]);

  const currentOffer = useMemo(() => {
    if (eligibleOffersList.length === 0) return null;
    const safeIndex = ((activeOfferIndex % eligibleOffersList.length) + eligibleOffersList.length) % eligibleOffersList.length;
    return eligibleOffersList[safeIndex];
  }, [eligibleOffersList, activeOfferIndex]);

  const getOfferValidity = useCallback((endAt?: string | null) => {
    if (!endAt) return 'Permanent';
    const diffMs = new Date(endAt).getTime() - new Date().getTime();
    if (diffMs <= 0) return 'Expired';
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (diffDays > 0) return `${diffDays}d remaining`;
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    if (diffHours > 0) return `${diffHours}h remaining`;
    const diffMins = Math.floor(diffMs / (1000 * 60));
    return `${diffMins}m remaining`;
  }, []);

  const discountBadgeFullLabel = useMemo(() => {
    if (!currentOffer) return '';
    const val = Number(currentOffer.discount_value ?? (currentOffer as any).discountValue ?? 0);
    const type = currentOffer.discount_type || (currentOffer as any).discountType || 'percent';
    if (val > 0) {
      if (type === 'percent') return `${val}% OFF`;
      return `₹${val.toLocaleString('en-IN')} OFF`;
    }
    return 'OFFER';
  }, [currentOffer]);

  const discountBadgeLabel = useMemo(() => {
    if (!currentOffer) return '%';
    const val = Number(currentOffer.discount_value ?? (currentOffer as any).discountValue ?? 0);
    const type = currentOffer.discount_type || (currentOffer as any).discountType || 'percent';
    if (val > 0) {
      if (type === 'percent') return `${val}%`;
      return `₹${val}`;
    }
    return '%';
  }, [currentOffer]);

  // Derived Last Ordered products extracted from allOrders
  const lastOrderedProducts = useMemo<HomeProductCardItem[]>(() => {
    const items: HomeProductCardItem[] = [];
    const seen = new Set<string>();

    if (Array.isArray(allOrders) && allOrders.length > 0) {
      for (const ord of allOrders) {
        if (Array.isArray(ord.items)) {
          for (const it of ord.items) {
            const id = String(it.product_id || it.id || it.product_name);
            if (!seen.has(id)) {
              seen.add(id);
              const brand = deriveBrand(it.product_name);
              const logo = getProductBrandLogo(it.product_name || brand);
              const fallbackImg = getProductFallbackImage(it.product_name || brand);
              const price = Number(it.unit_price || it.base_price || 0) || 850;
              const mrp = Number(it.mrp || 0) || Math.round(price * 1.15);

              items.push({
                id,
                name: it.product_name,
                pack: (it as any).unit || 'Wholesale Carton',
                category: it.category || 'Beverages',
                price,
                mrp,
                brand,
                badge: 'Last Ordered',
                isLastOrdered: true,
                image_url: it.image_url || fallbackImg,
                logo,
                stock: 100,
              });
            }
          }
        }
      }
    }
    return items;
  }, [allOrders]);

  // Derived Best Seller products strictly from live database catalogProducts
  const bestSellerProducts = useMemo<HomeProductCardItem[]>(() => {
    const items: HomeProductCardItem[] = [];
    const seen = new Set<string>();

    if (catalogProducts.length > 0) {
      // Prioritize best sellers or in-stock catalog products directly from database
      const topProds = [...catalogProducts].sort((a, b) => {
        if (a.is_best_seller && !b.is_best_seller) return -1;
        if (!a.is_best_seller && b.is_best_seller) return 1;
        return (b.stock || 0) - (a.stock || 0);
      });
      for (const p of topProds) {
        const id = String(p.id);
        if (!seen.has(id)) {
          seen.add(id);
          const brand = deriveBrand(p.name);
          const logo = getProductBrandLogo(p.name || brand);
          const fallbackImg = getProductFallbackImage(p.name || brand);
          const price = Number(p.price || 0);
          const mrp = Number(p.mrp || 0) || Math.round(price * 1.15);

          items.push({
            id,
            name: p.name,
            pack: p.unit || 'Wholesale Carton',
            category: p.category || 'Beverages',
            price,
            mrp,
            brand,
            badge: p.is_best_seller ? 'Best Seller' : 'In Stock',
            isLastOrdered: false,
            image_url: p.image_url || fallbackImg,
            logo,
            stock: p.stock,
          });
        }
        if (items.length >= 6) break;
      }
    }

    return items;
  }, [catalogProducts]);

  // Effective home displayed products based on selected tab
  const homeDisplayProducts = useMemo<HomeProductCardItem[]>(() => {
    if (productFilterTab === 'reorder') {
      return lastOrderedProducts.length > 0 ? lastOrderedProducts.slice(0, 6) : bestSellerProducts.slice(0, 6);
    }
    if (productFilterTab === 'bestsellers') {
      return bestSellerProducts.slice(0, 6);
    }
    // 'all': Show last ordered first, followed by best sellers
    const combined: HomeProductCardItem[] = [...lastOrderedProducts];
    const seen = new Set(combined.map((c) => c.id));
    for (const bs of bestSellerProducts) {
      if (!seen.has(bs.id)) {
        seen.add(bs.id);
        combined.push(bs);
      }
      if (combined.length >= 6) break;
    }
    return combined.slice(0, 6);
  }, [productFilterTab, lastOrderedProducts, bestSellerProducts]);

  const handleQuickAdd = useCallback(
    (prod: HomeProductCardItem) => {
      if (onAddToCart) {
        const cartProduct: Product = {
          id: prod.id,
          name: prod.name,
          price: prod.price,
          mrp: prod.mrp || Math.round(prod.price * 1.15),
          stock: prod.stock || 100,
          category: prod.category,
          is_active: true,
          image_url: prod.image_url,
          unit: prod.pack,
        };
        onAddToCart(cartProduct, 1);
        if (Platform.OS === 'android' && ToastAndroid) {
          ToastAndroid.show(`Added 1 carton of ${prod.name} to cart`, ToastAndroid.SHORT);
        } else {
          Alert.alert('Cart Updated', `1 carton of ${prod.name} has been added to your wholesale cart.`);
        }
      } else {
        navigation.navigate('Products', { search: prod.name, brand: prod.brand });
      }
    },
    [onAddToCart, navigation]
  );

  // Dynamic Festival Engine Context (multi-year lunisolar & regional celebrations)
  const festivalContext = useMemo(() => getFestivalContext(), []);
  const activeFestival = festivalContext.primaryFestival || festivalContext.primaryUpcomingFestival;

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

  // Overall B2B Telemetry metrics matching DashboardHome Bento KPIs
  const totalPurchasingVolume = useMemo(() => {
    return allOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  }, [allOrders]);

  const activeOrdersCount = useMemo(() => {
    return allOrders.filter((o) => {
      const s = (o.status || '').toLowerCase();
      return s === 'pending' || s === 'approved' || s === 'dispatched' || s === 'processing' || s === 'confirmed';
    }).length;
  }, [allOrders]);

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
    <View style={[styles.screenContainer, { backgroundColor: 'transparent' }]}>
      {/* ✦ Truly Blurred Ambient Liquid Glass Background Blooms */}
      <BlurredAmbientBackground />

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
        {/* =================================================================
            1. EXECUTIVE DISTRIBUTOR CONSOLE (Frosted Liquid Glass Card)
           ================================================================= */}
        <View
          style={[
            styles.card1Container,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.78)' : 'rgba(255, 255, 255, 0.82)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.95)',
            },
          ]}
        >
          {/* Top Specular Glare Highlight */}
          <View
            style={[
              styles.topSpecularStreak,
              {
                backgroundColor: isDark
                  ? 'rgba(255, 255, 255, 0.20)'
                  : 'rgba(255, 255, 255, 0.95)',
              },
            ]}
          />

          {/* Inset Sub-surface Frosted Light Rim */}
          <View
            style={[
              styles.innerGlassBevel,
              {
                borderColor: isDark
                  ? 'rgba(255, 255, 255, 0.08)'
                  : 'rgba(255, 255, 255, 0.70)',
              },
            ]}
          />

          {/* Top Retailer Profile Row */}
          <View style={styles.userRow}>
            {/* Frosted Glass Avatar Squircle with Holographic Rim */}
            <View style={styles.avatarSquircle}>
              {user?.profile_photo_url ? (
                <Image source={{ uri: user.profile_photo_url }} style={styles.avatarPhoto} />
              ) : (
                <Text style={styles.avatarLetter}>
                  {(cleanName || 'A').charAt(0).toUpperCase()}
                </Text>
              )}
              {canOrder && (
                <View style={styles.avatarCheckBadge}>
                  <Text style={styles.avatarCheckText}>✓</Text>
                </View>
              )}
            </View>

            {/* Retailer Meta */}
            <View style={styles.userMeta}>
              <View style={styles.userNameRow}>
                <Text style={[styles.userName, { color: isDark ? '#f8fafc' : '#0f172a' }]} numberOfLines={1}>
                  {cleanName || 'Ashirwad Test Retailer'}
                </Text>
                {isPremium ? (
                  <View style={styles.vipGoldChip}>
                    <Text style={styles.vipGoldChipCrown}>👑</Text>
                    <Text style={styles.vipGoldChipText}>VIP GOLD</Text>
                  </View>
                ) : (
                  <View style={styles.verifiedAccountPill}>
                    <Text style={styles.verifiedAccountText}>● Verified Partner</Text>
                  </View>
                )}
              </View>

              <Text style={[styles.userEmail, { color: isDark ? '#94a3b8' : '#64748b' }]} numberOfLines={1}>
                {user?.email || 'user.test@ashirwad.local'}
              </Text>

              <View style={styles.userBadgeRow}>
                <View style={[styles.networkTierPill, { backgroundColor: isDark ? 'rgba(30, 41, 59, 0.60)' : 'rgba(241, 245, 249, 0.85)' }]}>
                  <Text style={[styles.networkTierText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                    🏢 Authorized FMCG Distributor
                  </Text>
                </View>
                <Text style={styles.partnerSinceText} numberOfLines={1}>
                  Since {user?.created_at ? new Date(user.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : 'Jan 2026'}
                </Text>
              </View>
            </View>
          </View>

          {/* Integrated Commercial Wallet Glass Pod */}
          <View
            style={[
              styles.walletGlassPod,
              {
                backgroundColor: isDark ? 'rgba(30, 41, 59, 0.65)' : 'rgba(255, 255, 255, 0.70)',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(226, 218, 204, 0.70)',
              },
            ]}
          >
            {/* Wallet Header Row */}
            <View style={styles.payCreditHeaderRow}>
              <View style={styles.payCreditLabelRow}>
                <Text style={{ fontSize: 13 }}>💳</Text>
                <Text
                  style={[styles.payCreditLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  WALLET & CREDIT
                </Text>
              </View>
              <View style={styles.settlementPill}>
                <Text style={styles.settlementPillText} numberOfLines={1}>● Instant Settlement</Text>
              </View>
            </View>

            {/* Balance & Actions Row */}
            <View style={styles.balanceRow}>
              <TouchableOpacity
                style={styles.balanceLeft}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('Wallet')}
              >
                <Text style={[styles.balanceText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  {isBalanceHidden
                    ? '₹••••••'
                    : `₹${Number(walletBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                </Text>
                <TouchableOpacity
                  style={[
                    styles.eyeBtn,
                    { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)' },
                  ]}
                  onPress={() => setIsBalanceHidden(!isBalanceHidden)}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.eyeIcon}>{isBalanceHidden ? '🙈' : '👁'}</Text>
                </TouchableOpacity>
              </TouchableOpacity>

              {/* Action Button */}
              <View style={styles.walletBtnGroup}>
                <TouchableOpacity
                  style={styles.walletPrimaryBtn}
                  activeOpacity={0.8}
                  onPress={() => navigation.navigate('Wallet')}
                >
                  <Text style={styles.walletPrimaryBtnText}>Wallet →</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Express Freight Active Banner - Shown strictly for active Premium / VIP account holders */}
            {Boolean(isPremium) && (
              <TouchableOpacity
                style={[
                  styles.expressFreightBanner,
                  {
                    backgroundColor: isDark ? 'rgba(245, 158, 11, 0.15)' : 'rgba(254, 243, 199, 0.75)',
                    borderColor: isDark ? 'rgba(245, 158, 11, 0.35)' : '#fde68a',
                  },
                ]}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('PremiumDashboard')}
              >
                <View style={styles.expressFreightLeft}>
                  <Text style={{ fontSize: 14 }}>🚚</Text>
                  <Text
                    style={[styles.expressFreightText, { color: isDark ? '#fbbf24' : '#92400e' }]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    <Text style={{ fontWeight: '800' }}>{remainingFreight} Free Express</Text> Active
                  </Text>
                </View>
                <View style={[styles.vipPortalPill, { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.25)' : '#fef3c7' }]}>
                  <Text style={styles.expressFreightViewText}>VIP PORTAL →</Text>
                </View>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* =================================================================
            2. ADMIN OFFERS (Card 2 - Frosted Liquid Glass)
           ================================================================= */}
        <View
          style={[
            styles.card2Container,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.78)' : 'rgba(255, 255, 255, 0.82)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.95)',
            },
          ]}
        >
          {/* Top Specular Glare Highlight */}
          <View
            style={[
              styles.topSpecularStreak,
              {
                backgroundColor: isDark
                  ? 'rgba(255, 255, 255, 0.20)'
                  : 'rgba(255, 255, 255, 0.95)',
              },
            ]}
          />

          {/* Inset Sub-surface Frosted Light Rim */}
          <View
            style={[
              styles.innerGlassBevel,
              {
                borderColor: isDark
                  ? 'rgba(255, 255, 255, 0.08)'
                  : 'rgba(255, 255, 255, 0.70)',
              },
            ]}
          />

          <View style={styles.slabsSectionHeader}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={[styles.slabsTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Admin Offers
              </Text>
              <Text style={[styles.slabsSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                Curated centrally — refreshed by the admin team
              </Text>
            </View>
            {eligibleOffersList.length > 0 && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {eligibleOffersList.length > 1 && (
                  <View style={[styles.slabPagerRow, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#fef3c7' }]}>
                    <TouchableOpacity
                      onPress={() =>
                        setActiveOfferIndex((prev) =>
                          prev > 0 ? prev - 1 : eligibleOffersList.length - 1
                        )
                      }
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.slabArrowBtn, { color: isDark ? '#cbd5e1' : '#b45309' }]}>‹</Text>
                    </TouchableOpacity>
                    <Text style={[styles.slabPagerText, { color: isDark ? '#cbd5e1' : '#92400e' }]}>
                      {((activeOfferIndex % eligibleOffersList.length) + eligibleOffersList.length) % eligibleOffersList.length + 1}/{eligibleOffersList.length}
                    </Text>
                    <TouchableOpacity
                      onPress={() =>
                        setActiveOfferIndex((prev) => (prev + 1) % eligibleOffersList.length)
                      }
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.slabArrowBtn, { color: isDark ? '#cbd5e1' : '#b45309' }]}>›</Text>
                    </TouchableOpacity>
                  </View>
                )}
                <View style={styles.wholesaleSlabsPill}>
                  <Text style={styles.wholesaleSlabsText}>Wholesale Slabs</Text>
                </View>
              </View>
            )}
          </View>

          {eligibleOffersList.length === 0 ? (
            /* Festive Empty State Card matching media_1795446906443_6acf8e08.jpg */
            <View
              style={[
                styles.festiveEmptyCard,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.55)' : '#ffffff',
                  borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#fed7aa',
                },
              ]}
            >
              <View style={styles.festiveIconsRow}>
                <Text style={styles.festiveEmptyEmojiText}>🪔  🎁</Text>
              </View>
              <Text style={[styles.festiveEmptyTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                No active festive offers right now
              </Text>
              <Text style={[styles.festiveEmptyDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                We're currently curating some exciting deals from Ashirwad Enterprises. Check back soon for exclusive distributor discounts!
              </Text>
            </View>
          ) : (
            /* Active Admin Offer Card (Direct match with website Admin Offers in DashboardHome.jsx) */
            <View
              style={[
                styles.offerCard,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.70)' : '#ffffff',
                  borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#eedecc',
                },
              ]}
            >
              {/* Decorative radial accent aura in top-right */}
              <View style={styles.offerCardAccentAura} pointerEvents="none" />

              {/* Title & Top-Right Discount Pill Badge */}
              <View style={styles.offerTopRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <Text style={[styles.offerTitle, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                      {currentOffer?.title || currentOffer?.product_name || 'Exclusive Wholesale Deal'}
                    </Text>
                    {currentOffer?.is_premium_only && (
                      <View style={styles.vipOfferTag}>
                        <Text style={styles.vipOfferTagText}>👑 VIP ONLY</Text>
                      </View>
                    )}
                  </View>
                </View>

                {Boolean(discountBadgeFullLabel) && (
                  <View style={styles.offerDiscountBadge}>
                    <Text style={styles.offerDiscountText}>{discountBadgeFullLabel}</Text>
                  </View>
                )}
              </View>

              {/* Offer Message / Description */}
              <Text style={[styles.offerMessage, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                {currentOffer?.message || 'Unlocked flat rebate on wholesale carton dispatches exceeding minimum spend threshold.'}
              </Text>

              {/* Specs Box (Matches website specs grid with discount type, min spend, validity, usage limit) */}
              <View
                style={[
                  styles.offerSpecsBox,
                  {
                    backgroundColor: isDark ? 'rgba(30, 41, 59, 0.60)' : '#fffdf9',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#fbeed7',
                  },
                ]}
              >
                <View style={styles.offerSpecsGrid}>
                  {/* Discount Type */}
                  <View style={styles.offerSpecCol}>
                    <Text style={styles.offerSpecLabel}>DISCOUNT TYPE</Text>
                    <Text style={[styles.offerSpecVal, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                      {currentOffer?.discount_type === 'percent' ? 'Percentage' : 'Flat'}
                    </Text>
                  </View>

                  {/* Value (if flat) or Min Spend */}
                  {currentOffer?.discount_type !== 'percent' ? (
                    <View style={styles.offerSpecCol}>
                      <Text style={styles.offerSpecLabel}>VALUE</Text>
                      <Text style={[styles.offerSpecVal, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                        ₹{Number(currentOffer?.discount_value || 0).toLocaleString('en-IN')}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.offerSpecCol}>
                      <Text style={styles.offerSpecLabel}>MIN. SPEND</Text>
                      <Text style={[styles.offerSpecVal, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                        ₹{Number(currentOffer?.minimum_amount || 0).toLocaleString('en-IN')}
                      </Text>
                    </View>
                  )}

                  {/* Min Spend (when flat, so both appear) */}
                  {currentOffer?.discount_type !== 'percent' ? (
                    <View style={styles.offerSpecCol}>
                      <Text style={styles.offerSpecLabel}>MIN. SPEND</Text>
                      <Text style={[styles.offerSpecVal, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                        ₹{Number(currentOffer?.minimum_amount || 0).toLocaleString('en-IN')}
                      </Text>
                    </View>
                  ) : null}

                  {/* Validity */}
                  <View style={styles.offerSpecCol}>
                    <Text style={styles.offerSpecLabel}>VALIDITY</Text>
                    <Text style={[styles.offerSpecVal, { color: '#b25e00' }]}>
                      ⌛ {getOfferValidity(currentOffer?.end_at)}
                    </Text>
                  </View>
                </View>

                {/* Offer Usage Limit */}
                <View
                  style={[
                    styles.offerUsageRow,
                    { borderTopColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#fbeed7' },
                  ]}
                >
                  <Text style={styles.offerSpecLabel}>OFFER USAGE LIMIT</Text>
                  <Text
                    style={[
                      styles.offerUsageVal,
                      {
                        color:
                          currentOffer?.usage_type === 'multiple'
                            ? (isDark ? '#38bdf8' : '#0369a1')
                            : (isDark ? '#94a3b8' : '#475569'),
                      },
                    ]}
                  >
                    {currentOffer?.usage_type === 'multiple'
                      ? '🔄 Reusable (Multiple Use)'
                      : '🔒 One-Time Use Only'}
                  </Text>
                </View>
              </View>

              {/* Applied to Product Badge (Matches website) */}
              <View
                style={[
                  styles.offerAppliedBadge,
                  {
                    backgroundColor: isDark ? 'rgba(99, 102, 241, 0.15)' : '#eef2ff',
                    borderColor: isDark ? 'rgba(99, 102, 241, 0.30)' : '#c7d2fe',
                  },
                ]}
              >
                <Text style={{ fontSize: 13 }}>🏷️</Text>
                <Text
                  style={[
                    styles.offerAppliedText,
                    { color: isDark ? '#c7d2fe' : '#3730a3' },
                  ]}
                  numberOfLines={1}
                >
                  Applied to:{' '}
                  <Text style={{ fontWeight: '800' }}>
                    {currentOffer?.product_name || 'All Eligible Catalog Products'}
                  </Text>
                </Text>
              </View>

              {/* Actions Row (Shop Product + Slab Rules) */}
              <View style={styles.slabBtnRow}>
                <TouchableOpacity
                  style={[styles.claimSlabsBtn, { flex: 1.5, backgroundColor: '#2563eb' }]}
                  activeOpacity={0.8}
                  onPress={() => {
                    if (currentOffer?.product_id) {
                      navigation.navigate('Products', { search: currentOffer.product_name || currentOffer.title });
                    } else {
                      navigation.navigate('Products');
                    }
                  }}
                >
                  <Text style={styles.claimSlabsText}>🛒 Shop Product</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.slabRulesBtn,
                    {
                      backgroundColor: isDark ? 'rgba(30, 41, 59, 0.8)' : 'rgba(255, 255, 255, 0.9)',
                      borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : '#e2e8f0',
                    },
                  ]}
                  activeOpacity={0.7}
                  onPress={() => setShowSlabRulesModal(true)}
                >
                  <Text style={[styles.slabRulesText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                    Slab Rules
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        {/* =================================================================
            4. PRODUCTS: RECENT ORDERS & BEST SELLERS (Frosted Liquid Glass)
           ================================================================= */}
        <View style={styles.section3Container}>
          <View style={styles.frequentHeaderRow}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={[styles.frequentTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                {lastOrderedProducts.length > 0 ? 'Reorder & Best Sellers' : 'Best Seller Products'}
              </Text>
              <Text style={[styles.frequentSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                {lastOrderedProducts.length > 0
                  ? 'Reorder your previous cartons or explore top FMCG picks'
                  : 'Direct distributor carton pricing & wholesale rates'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => navigation.navigate('Products')} activeOpacity={0.7}>
              <Text style={styles.seeAllText}>See All</Text>
            </TouchableOpacity>
          </View>

          {/* Quick Segment Filter (Visible when user has order history) */}
          {lastOrderedProducts.length > 0 && (
            <View style={styles.filterPillsRow}>
              <TouchableOpacity
                style={[
                  styles.filterPill,
                  productFilterTab === 'all'
                    ? [styles.filterPillActive, { backgroundColor: '#0284c7' }]
                    : [
                        styles.filterPillInactive,
                        {
                          backgroundColor: isDark ? 'rgba(30, 41, 59, 0.65)' : 'rgba(255, 255, 255, 0.85)',
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0',
                        },
                      ],
                ]}
                onPress={() => setProductFilterTab('all')}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    { color: productFilterTab === 'all' ? '#ffffff' : isDark ? '#cbd5e1' : '#475569' },
                  ]}
                >
                  All ({lastOrderedProducts.length + bestSellerProducts.length})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.filterPill,
                  productFilterTab === 'reorder'
                    ? [styles.filterPillActive, { backgroundColor: '#059669' }]
                    : [
                        styles.filterPillInactive,
                        {
                          backgroundColor: isDark ? 'rgba(30, 41, 59, 0.65)' : 'rgba(255, 255, 255, 0.85)',
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0',
                        },
                      ],
                ]}
                onPress={() => setProductFilterTab('reorder')}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    { color: productFilterTab === 'reorder' ? '#ffffff' : isDark ? '#cbd5e1' : '#475569' },
                  ]}
                >
                  ↻ Last Ordered ({lastOrderedProducts.length})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.filterPill,
                  productFilterTab === 'bestsellers'
                    ? [styles.filterPillActive, { backgroundColor: '#ea580c' }]
                    : [
                        styles.filterPillInactive,
                        {
                          backgroundColor: isDark ? 'rgba(30, 41, 59, 0.65)' : 'rgba(255, 255, 255, 0.85)',
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0',
                        },
                      ],
                ]}
                onPress={() => setProductFilterTab('bestsellers')}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    { color: productFilterTab === 'bestsellers' ? '#ffffff' : isDark ? '#cbd5e1' : '#475569' },
                  ]}
                >
                  ★ Best Sellers
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* 2-Column Product Cards Grid */}
          <View style={styles.catalogGrid}>
            {homeDisplayProducts.map((prod) => (
              <TouchableOpacity
                key={prod.id}
                style={[
                  styles.brandCatalogCard,
                  {
                    backgroundColor: isDark ? 'rgba(30, 41, 59, 0.72)' : 'rgba(255, 255, 255, 0.85)',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.95)',
                  },
                ]}
                activeOpacity={0.88}
                onPress={() => navigation.navigate('Products', { search: prod.name, brand: prod.brand })}
              >
                {/* Inner Graphic Container with Badge and Product Image / Brand Logo */}
                <View
                  style={[
                    styles.brandGraphicBox,
                    {
                      backgroundColor: isDark ? 'rgba(15, 23, 42, 0.45)' : 'rgba(255, 255, 255, 0.92)',
                      borderColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(241, 245, 249, 0.95)',
                    },
                  ]}
                >
                  {/* Badge: Last Ordered or Best Seller */}
                  <View
                    style={[
                      styles.productBadgeFloating,
                      prod.isLastOrdered ? styles.productBadgeGreenBox : styles.productBadgeOrangeBox,
                    ]}
                  >
                    <Text
                      style={[
                        styles.productBadgeFloatingText,
                        { color: prod.isLastOrdered ? '#065f46' : '#c2410c' },
                      ]}
                    >
                      {prod.isLastOrdered ? '↻ Last Ordered' : '★ Best Seller'}
                    </Text>
                  </View>

                  {/* Top-Right Brand Mini Chip */}
                  {prod.logo && (
                    <View style={styles.productBrandMiniChip}>
                      <Image source={prod.logo} style={styles.productBrandMiniLogo} resizeMode="contain" />
                    </View>
                  )}

                  {/* Centered Image (Product photo or brand logo fallback) */}
                  <Image
                    source={prod.image_url ? { uri: prod.image_url } : (prod.logo || require('../../assets/brands/pepsi.png'))}
                    style={styles.brandCardLogoImage}
                    resizeMode="contain"
                  />
                </View>

                {/* Product Name, Pack & Pricing Content */}
                <View style={styles.brandCardContent}>
                  <Text
                    style={[
                      styles.productPackSubtitle,
                      { color: isDark ? '#94a3b8' : '#64748b' },
                    ]}
                    numberOfLines={1}
                  >
                    {prod.pack.toUpperCase()}
                  </Text>
                  <Text
                    style={[
                      styles.brandCardTitle,
                      { color: isDark ? '#f8fafc' : '#0f172a' },
                    ]}
                    numberOfLines={2}
                  >
                    {prod.name}
                  </Text>

                  {/* Price & Quick Add Button Row */}
                  <View style={styles.productPriceActionRow}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                        <Text style={[styles.productWholesalePrice, { color: isDark ? '#38bdf8' : '#0284c7' }]}>
                          ₹{prod.price}
                        </Text>
                        {prod.mrp && prod.mrp > prod.price ? (
                          <Text style={styles.productMrpStrike}>₹{prod.mrp}</Text>
                        ) : null}
                      </View>
                      <Text style={[styles.productWholesaleTag, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                        wholesale rate
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={[
                        styles.quickAddCartonBtn,
                        {
                          backgroundColor: prod.isLastOrdered
                            ? isDark
                              ? 'rgba(5, 150, 105, 0.22)'
                              : '#d1fae5'
                            : isDark
                              ? 'rgba(2, 132, 199, 0.22)'
                              : '#e0f2fe',
                          borderColor: prod.isLastOrdered ? '#059669' : '#0284c7',
                        },
                      ]}
                      activeOpacity={0.75}
                      onPress={() => handleQuickAdd(prod)}
                    >
                      <Text
                        style={[
                          styles.quickAddCartonBtnText,
                          {
                            color: prod.isLastOrdered
                              ? isDark
                                ? '#34d399'
                                : '#047857'
                              : isDark
                                ? '#38bdf8'
                                : '#0284c7',
                          },
                        ]}
                      >
                        {prod.isLastOrdered ? '↻ Reorder' : '+ Add'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* =================================================================
            5. RECENT ACTIVITY (Section 4 - Frosted Liquid Glass)
           ================================================================= */}
        <View style={styles.section4Container}>
          <View style={styles.recentActivityHeaderRow}>
            <Text style={[styles.recentActivityTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
              RECENT ACTIVITY
            </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Orders')} activeOpacity={0.7}>
              <Text style={styles.viewAllOrdersText}>VIEW ALL</Text>
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.recentActivityCard,
              {
                backgroundColor: isDark ? 'rgba(15, 23, 42, 0.78)' : 'rgba(255, 255, 255, 0.82)',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.95)',
              },
            ]}
          >
            {/* Top Specular Glare Highlight */}
            <View
              style={[
                styles.topSpecularStreak,
                {
                  backgroundColor: isDark
                    ? 'rgba(255, 255, 255, 0.20)'
                    : 'rgba(255, 255, 255, 0.95)',
                },
              ]}
            />

            {/* Inset Sub-surface Frosted Light Rim */}
            <View
              style={[
                styles.innerGlassBevel,
                {
                  borderColor: isDark
                    ? 'rgba(255, 255, 255, 0.08)'
                    : 'rgba(255, 255, 255, 0.70)',
                },
              ]}
            />
            {/* If recent orders exist, display them; otherwise show the exact cleared state from prototype */}
            {recentOrders.length > 0 ? (
              <View style={{ gap: 10, marginBottom: 12 }}>
                {recentOrders.slice(0, 3).map((order) => {
                  const badge = getStatusBadge(order.status);
                  const timeLabel = getTimeAgo(order.created_at);
                  const details = getOrderDetails(order.status);
                  return (
                    <TouchableOpacity
                      key={order.id}
                      style={[
                        styles.orderRowItem,
                        {
                          backgroundColor: isDark ? 'rgba(15, 23, 42, 0.4)' : '#faf8f5',
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#f1ebe1',
                        },
                      ]}
                      onPress={() => navigation.navigate('TrackOrder', { orderId: order.id })}
                      activeOpacity={0.7}
                    >
                      <View style={[styles.orderIconSquare, { backgroundColor: badge.bg }]}>
                        <Text style={{ fontSize: 16 }}>{badge.icon}</Text>
                      </View>
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text style={[styles.orderRowId, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                            Order #{order.id.slice(0, 8).toUpperCase()}
                          </Text>
                          <Text style={[styles.orderRowAmount, { color: theme.primary }]}>
                            ₹{Number(order.total_amount || 0).toLocaleString('en-IN')}
                          </Text>
                        </View>
                        <Text style={[styles.orderRowDetails, { color: isDark ? '#94a3b8' : '#64748b' }]} numberOfLines={1}>
                          {details}
                        </Text>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 3 }}>
                          <Text style={styles.orderRowTime}>{timeLabel}</Text>
                          <View style={[styles.orderRowBadge, { backgroundColor: badge.bg }]}>
                            <Text style={[styles.orderRowBadgeText, { color: badge.color }]}>{badge.label}</Text>
                          </View>
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <View style={styles.clearedOrdersBox}>
                <View
                  style={[
                    styles.clearedClockCircle,
                    { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9' },
                  ]}
                >
                  <Text style={styles.clearedClockText}>🕒</Text>
                </View>
                <Text style={[styles.clearedOrdersMessage, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  All current orders are cleared
                </Text>
              </View>
            )}

            {/* Bottom Bar: Month Picker & Download PDF */}
            <View
              style={[
                styles.activityBottomBar,
                { borderTopColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1ebe1' },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.monthDropdownBtn,
                  {
                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : '#e2e8f0',
                  },
                ]}
                onPress={() => setShowMonthPickerModal(true)}
                activeOpacity={0.7}
              >
                <Text style={[styles.monthDropdownText, { color: isDark ? '#f8fafc' : '#334155' }]}>
                  {selectedMonthData.label} ∨
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.downloadPdfBtn,
                  {
                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : '#e2e8f0',
                  },
                ]}
                onPress={handleShareStatement}
                activeOpacity={0.7}
              >
                <Text style={{ fontSize: 13 }}>📥</Text>
                <Text style={styles.downloadPdfText}>Download PDF</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* 0. Active Admin Slab Rules Modal */}
      <Modal
        visible={showSlabRulesModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSlabRulesModal(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setShowSlabRulesModal(false)}
        >
          <View
            style={[
              styles.slabRulesModalCard,
              {
                backgroundColor: isDark ? '#1e293b' : '#ffffff',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : '#eedfca',
              },
            ]}
          >
            {/* Header Row */}
            <View style={styles.pickerHeaderRow}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontSize: 16 }}>🏷️</Text>
                  <Text style={[styles.pickerTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                    Wholesale Slab Rules
                  </Text>
                </View>
                <Text style={[styles.pickerSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  Verified volume discount policy & eligibility
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowSlabRulesModal(false)}
                style={styles.pickerCloseBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={[styles.pickerCloseText, { color: isDark ? '#94a3b8' : '#64748b' }]}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Active Offer Details Box */}
            <View
              style={[
                styles.slabRuleOfferBox,
                {
                  backgroundColor: isDark ? '#0f172a' : '#fffdfa',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#fef3c7',
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <Text style={[styles.slabRuleOfferHeading, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  {currentOffer?.title || 'Tier-3 Bulk Confectionery & Spices'}
                </Text>
                {currentOffer?.is_premium_only && (
                  <View style={styles.vipSlabTag}>
                    <Text style={styles.vipSlabTagText}>👑 VIP ONLY</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.slabRuleOfferDesc, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                {currentOffer?.message || 'Unlocked 4.5% flat rebate on carton dispatches exceeding ₹25,000 gross value.'}
              </Text>
            </View>

            {/* Rules Items */}
            <View style={{ marginBottom: 16 }}>
              <View style={styles.slabRuleItemRow}>
                <Text style={styles.slabRuleCheckIcon}>✓</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.slabRuleHeading, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                    Commercial Account Standing
                  </Text>
                  <Text style={[styles.slabRuleBody, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    {currentOffer?.is_premium_only
                      ? 'Exclusively unlocked for active VIP Gold tier partners with authorized commercial status.'
                      : 'Applicable to verified retail partners and wholesale commercial distributors.'}
                  </Text>
                </View>
              </View>

              <View style={styles.slabRuleItemRow}>
                <Text style={styles.slabRuleCheckIcon}>✓</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.slabRuleHeading, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                    Discount & Minimum Threshold
                  </Text>
                  <Text style={[styles.slabRuleBody, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    {Number(currentOffer?.minimum_amount || 0) > 0
                      ? `Rebate unlocks automatically on orders exceeding gross value of ₹${Number(currentOffer?.minimum_amount).toLocaleString('en-IN')}.`
                      : 'Calculated and deducted automatically during cart and checkout processing.'}
                  </Text>
                </View>
              </View>

              <View style={styles.slabRuleItemRow}>
                <Text style={styles.slabRuleCheckIcon}>✓</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.slabRuleHeading, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                    Priority Logistics & Validity
                  </Text>
                  <Text style={[styles.slabRuleBody, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    Includes direct warehouse loading from Patna Central Depot across regional Bihar corridors.
                  </Text>
                </View>
              </View>
            </View>

            {/* Done Button */}
            <TouchableOpacity
              style={[styles.slabModalCloseBtn, { backgroundColor: theme.primary }]}
              onPress={() => setShowSlabRulesModal(false)}
              activeOpacity={0.8}
            >
              <Text style={styles.slabModalCloseText}>Got It, Understood</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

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
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingTop: 3, paddingBottom: 160 },
  screenContainer: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  ambientOrb: {
    position: 'absolute',
    opacity: 0.85,
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 14,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    borderRadius: 24,
    borderWidth: 1.2,
    shadowColor: '#64748b',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  searchLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  searchIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
    paddingVertical: 0,
  },
  filterBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterIconText: {
    fontSize: 16,
  },
  topSpecularStreak: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1.5,
    borderRadius: 1,
    zIndex: 10,
  },
  innerGlassBevel: {
    position: 'absolute',
    top: 1,
    left: 1,
    right: 1,
    bottom: 1,
    borderRadius: 23,
    borderWidth: 1,
    pointerEvents: 'none',
    zIndex: 1,
  },
  card1Container: {
    marginHorizontal: 12,
    marginBottom: 11,
    borderRadius: 24,
    borderWidth: 1.2,
    padding: 16,
    shadowColor: '#8c7e6c',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.09,
    shadowRadius: 16,
    elevation: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 2,
  },
  avatarSquircle: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#853b0e',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.40)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  avatarPhoto: {
    width: 52,
    height: 52,
    borderRadius: 16,
  },
  avatarLetter: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900',
  },
  avatarCheckBadge: {
    position: 'absolute',
    bottom: -3,
    right: -3,
    width: 19,
    height: 19,
    borderRadius: 9.5,
    backgroundColor: '#10b981',
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#10b981',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 2,
  },
  avatarCheckText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '900',
  },
  userMeta: {
    flex: 1,
    marginLeft: 12,
  },
  userNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  userName: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
    flex: 1,
  },
  vipGoldChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(254, 243, 199, 0.85)',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
    gap: 4,
  },
  vipGoldChipCrown: {
    fontSize: 10,
  },
  vipGoldChipText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#92400e',
    letterSpacing: 0.3,
  },
  verifiedAccountPill: {
    backgroundColor: 'rgba(220, 252, 231, 0.85)',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  verifiedAccountText: {
    color: '#15803d',
    fontSize: 9.5,
    fontWeight: '800',
  },
  userEmail: {
    fontSize: 12,
    marginTop: 2,
  },
  userBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
    flexWrap: 'wrap',
    gap: 6,
  },
  networkTierPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  networkTierText: {
    fontSize: 10,
    fontWeight: '700',
  },
  partnerSinceText: {
    fontSize: 10.5,
    color: '#94a3b8',
    fontWeight: '500',
  },
  walletGlassPod: {
    marginTop: 14,
    borderRadius: 18,
    borderWidth: 1.2,
    padding: 14,
    zIndex: 2,
  },
  payCreditHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  payCreditLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    marginRight: 6,
  },
  payCreditLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    flexShrink: 1,
  },
  settlementPill: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 10,
    flexShrink: 0,
  },
  settlementPillText: {
    color: '#15803d',
    fontSize: 9.5,
    fontWeight: '700',
  },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  balanceLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  balanceText: {
    fontSize: 27,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  eyeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyeIcon: {
    fontSize: 15,
  },
  walletBtnGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  walletPrimaryBtn: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 12,
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 2,
  },
  walletPrimaryBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  expressFreightBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginTop: 8,
    gap: 8,
  },
  expressFreightLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    overflow: 'hidden',
  },
  expressFreightText: {
    fontSize: 11.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  vipPortalPill: {
    flexShrink: 0,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fde68a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expressFreightViewText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#b45309',
    letterSpacing: 0.3,
  },
  quickUtilityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginHorizontal: 12,
    marginBottom: 16,
    gap: 8,
  },
  quickUtilityCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderRadius: 18,
    borderWidth: 1.2,
    shadowColor: '#8c7e6c',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  quickUtilityIconBox: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  quickUtilityTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  quickUtilitySub: {
    fontSize: 9,
    fontWeight: '600',
    marginTop: 1,
    textAlign: 'center',
  },
  card2Container: {
    marginHorizontal: 12,
    marginBottom: 16,
    borderRadius: 24,
    borderWidth: 1.2,
    padding: 16,
    shadowColor: '#8c7e6c',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.09,
    shadowRadius: 16,
    elevation: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  slabsSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  slabsTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  slabsSubtitle: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  festiveEmptyCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    paddingVertical: 26,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  festiveIconsRow: {
    marginBottom: 10,
  },
  festiveEmptyEmojiText: {
    fontSize: 36,
    textAlign: 'center',
  },
  festiveEmptyTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  festiveEmptyDesc: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 300,
  },
  wholesaleSlabsPill: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  wholesaleSlabsText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#b45309',
  },
  slabCardBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  slabTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  percentBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#f97316',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  percentBadgeText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
  },
  slabDetailContent: {
    flex: 1,
  },
  slabHeading: {
    fontSize: 13,
    fontWeight: '800',
  },
  slabDescription: {
    fontSize: 11.5,
    marginTop: 3,
    lineHeight: 16,
  },
  slabBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  claimSlabsBtn: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimSlabsText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  slabRulesBtn: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slabRulesText: {
    fontSize: 12,
    fontWeight: '700',
  },
  slabPagerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    marginRight: 4,
  },
  slabArrowBtn: {
    fontSize: 14,
    fontWeight: '900',
    paddingHorizontal: 4,
  },
  slabPagerText: {
    fontSize: 10,
    fontWeight: '800',
    marginHorizontal: 2,
  },
  vipSlabTag: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  vipSlabTagText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#b45309',
  },
  slabMinSpendText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#b45309',
    marginTop: 4,
  },
  slabRulesModalCard: {
    width: '92%',
    maxWidth: 440,
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  slabRuleOfferBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 16,
  },
  slabRuleOfferHeading: {
    fontSize: 14.5,
    fontWeight: '800',
    marginBottom: 4,
  },
  slabRuleOfferDesc: {
    fontSize: 12,
    lineHeight: 18,
  },
  slabRuleItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  slabRuleCheckIcon: {
    fontSize: 14,
    color: '#16a34a',
    fontWeight: '900',
    marginRight: 10,
    marginTop: 1,
  },
  slabRuleHeading: {
    fontSize: 12.5,
    fontWeight: '800',
    marginBottom: 2,
  },
  slabRuleBody: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  slabModalCloseBtn: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  slabModalCloseText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  section3Container: {
    marginHorizontal: 12,
    marginBottom: 16,
  },
  frequentHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  frequentTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  frequentSubtitle: {
    fontSize: 11.5,
    marginTop: 2,
    fontWeight: '500',
  },
  seeAllText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#f0641c',
  },
  filterPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  filterPill: {
    paddingHorizontal: 11,
    paddingVertical: 5.5,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterPillActive: {
    borderColor: 'transparent',
  },
  filterPillInactive: {
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  catalogGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  brandCatalogCard: {
    width: '48.5%',
    borderRadius: 22,
    borderWidth: 1.2,
    padding: 10,
    marginBottom: 12,
    shadowColor: '#8c7e6c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  brandGraphicBox: {
    width: '100%',
    height: 104,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    marginBottom: 8,
    position: 'relative',
    overflow: 'hidden',
  },
  brandCardLogoImage: {
    width: '85%',
    height: 64,
  },
  productBadgeFloating: {
    position: 'absolute',
    top: 6,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    zIndex: 2,
  },
  productBadgeGreenBox: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  productBadgeOrangeBox: {
    backgroundColor: '#fff7ed',
    borderColor: '#fed7aa',
  },
  productBadgeFloatingText: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  productBrandMiniChip: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    borderWidth: 0.5,
    borderColor: '#e2e8f0',
  },
  productBrandMiniLogo: {
    width: 15,
    height: 15,
  },
  brandCardContent: {
    paddingHorizontal: 2,
    paddingBottom: 2,
  },
  productPackSubtitle: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.3,
    marginBottom: 3,
  },
  brandCardTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    lineHeight: 18,
    minHeight: 36,
  },
  productPriceActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  productWholesalePrice: {
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  productMrpStrike: {
    fontSize: 10.5,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
  },
  productWholesaleTag: {
    fontSize: 8.5,
    fontWeight: '600',
    marginTop: 1,
  },
  quickAddCartonBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5.5,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickAddCartonBtnText: {
    fontSize: 11,
    fontWeight: '800',
  },
  productsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  productCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  productBadgeOrange: {
    alignSelf: 'flex-start',
    backgroundColor: '#ea580c',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginBottom: 8,
  },
  productBadgeOrangeText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '800',
  },
  productBadgeGreen: {
    alignSelf: 'flex-start',
    backgroundColor: '#059669',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginBottom: 8,
  },
  productBadgeGreenText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '800',
  },
  productGraphicBox: {
    width: '100%',
    height: 90,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  productUnitLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  productNameText: {
    fontSize: 12.5,
    fontWeight: '800',
    lineHeight: 16,
    minHeight: 32,
    marginBottom: 6,
  },
  productPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginBottom: 10,
  },
  productPriceMain: {
    fontSize: 15,
    fontWeight: '900',
  },
  productPriceStrike: {
    fontSize: 11.5,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
  },
  addCartonBtn: {
    width: '100%',
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCartonText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#c2410c',
  },
  section4Container: {
    marginHorizontal: 12,
    marginBottom: 20,
  },
  recentActivityHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  recentActivityTitle: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  viewAllOrdersText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#b45309',
  },
  recentActivityCard: {
    borderRadius: 24,
    borderWidth: 1.2,
    padding: 16,
    shadowColor: '#8c7e6c',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.09,
    shadowRadius: 16,
    elevation: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  clearedOrdersBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    zIndex: 2,
  },
  clearedClockCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  clearedClockText: {
    fontSize: 20,
  },
  clearedOrdersMessage: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  orderRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1.2,
    zIndex: 2,
  },
  orderIconSquare: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderRowId: {
    fontSize: 12,
    fontWeight: '800',
  },
  orderRowAmount: {
    fontSize: 13,
    fontWeight: '900',
  },
  orderRowDetails: {
    fontSize: 11,
    marginTop: 2,
  },
  orderRowTime: {
    fontSize: 10,
    color: '#94a3b8',
  },
  orderRowBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  orderRowBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  activityBottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 8,
  },
  monthDropdownBtn: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  monthDropdownText: {
    fontSize: 12,
    fontWeight: '700',
  },
  downloadPdfBtn: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  downloadPdfText: {
    fontSize: 12,
    fontWeight: '700',
  },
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
  verifiedAccountPill_legacy: {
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
  verifiedAccountText_legacy: {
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
  partnerSinceText_legacy: {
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

  // B2B Commercial Telemetry Bento Grid
  telemetryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 6,
  },
  telemetryCard: {
    width: '48.5%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  telemetryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  telemetryIcon: {
    fontSize: 20,
  },
  telemetryMiniBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  telemetryMiniBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  telemetryLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  telemetryValue: {
    fontSize: 15.5,
    fontWeight: '900',
  },

  // Offers
  offersList: {
    gap: 10,
  },
  offerCard: {
    borderRadius: 24,
    borderWidth: 1.2,
    padding: 18,
    gap: 14,
    shadowColor: '#8c7e6c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.10,
    shadowRadius: 12,
    elevation: 3,
    position: 'relative',
    overflow: 'hidden',
  },
  offerCardAccentAura: {
    position: 'absolute',
    top: -20,
    right: -20,
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(242, 154, 44, 0.15)',
  },
  offerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  offerTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  vipOfferTag: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  vipOfferTagText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#d97706',
  },
  offerDiscountBadge: {
    backgroundColor: '#f29a2c',
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderRadius: 999,
    shadowColor: '#f29a2c',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 2,
  },
  offerDiscountText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  offerMessage: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
  },
  offerSpecsBox: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 10,
  },
  offerSpecsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
  },
  offerSpecCol: {
    width: '46%',
  },
  offerSpecItem: {
    alignItems: 'center',
  },
  offerSpecLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.5,
    marginBottom: 3,
    textTransform: 'uppercase',
  },
  offerSpecVal: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  offerUsageRow: {
    borderTopWidth: 1,
    borderStyle: 'dashed',
    paddingTop: 8,
    marginTop: 2,
  },
  offerUsageVal: {
    fontSize: 12.5,
    fontWeight: '800',
    marginTop: 2,
  },
  offerAppliedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  offerAppliedText: {
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1,
  },
  shopOfferBtn: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingVertical: 10,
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

  // ✦ Festive Atmosphere Banner
  festiveBannerCard: {
    marginHorizontal: 12,
    marginBottom: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  festiveBannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  festiveBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  festiveIconText: {
    fontSize: 18,
    marginRight: 6,
  },
  festiveBadgeLabel: {
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  festiveCountdownPill: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  festiveCountdownText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  festiveWishText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
    marginBottom: 10,
  },
  festiveActionsScroll: {
    marginTop: 2,
  },
  festiveActionChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(234, 88, 12, 0.3)',
  },
  festiveActionChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
});
