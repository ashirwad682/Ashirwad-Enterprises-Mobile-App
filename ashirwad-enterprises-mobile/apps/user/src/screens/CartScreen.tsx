import React, { useMemo, useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Image,
  Animated,
  Platform,
  Modal,
  useWindowDimensions,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { getAndroidFloatingNavBottom, useAndroidSystemInsets } from '../utils/responsive';
import { useAuth } from '@ashirwad/auth';
import {
  formatCurrency,
  parseProductMetadata,
  deriveBrand,
  isCustomerPremium,
  isOfferEligibleForUser,
  isOfferPremiumOnly,
  isSlabActive,
  formatDate,
} from '@ashirwad/utils';
import { productsApi, offersApi } from '@ashirwad/api';
import { OrderItem, Product, ProductSlab } from '@ashirwad/types';

interface CartScreenProps {
  navigation: any;
  items?: OrderItem[];
  onAddToCart?: (product: Product, quantity: number, slab?: ProductSlab | null) => void;
  onUpdateQuantity?: (productId: string, delta: number) => void;
  onSetQuantity?: (productId: string, targetQty: number) => void;
  onSetSlabQuantity?: (product: Product, targetQty: number, slab?: ProductSlab | null) => void;
  onRemoveItem?: (productId: string, ) => void;
  onClearCart?: () => void;
}

const DEFAULT_PRODUCT_IMAGE =
  'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60';

const BRAND_ORANGE = '#f0641c';
const BLINKIT_GREEN = '#0c831f';

// ─── Business Logic (Preserved) ─────────────────────────────────────────────

function calculateAdminOfferSavings(offer: any, items: any[], subtotal: number, isUserPremium?: boolean) {
  if (!offer || subtotal <= 0) return { savings: 0, eligibleCount: 0 };
  if (isOfferPremiumOnly(offer) && !isUserPremium) {
    return { savings: 0, eligibleCount: 0 };
  }
  const minAmount = Number(offer.minimum_amount ?? offer.minimumAmount ?? 0);
  if (subtotal < minAmount) return { savings: 0, eligibleCount: 0 };

  const targetProductId = offer.product_id || offer.productId || null;

  // Admin offers apply on products that do not have an active slab offer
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
    const totalQty = eligibleItems.reduce((acc, i) => acc + Number(i.quantity || 0), 0);
    savings = Math.round(discVal * totalQty * 100) / 100;
  }

  return { savings, eligibleCount: eligibleItems.length };
}

function getBrandAccent(brandName = '') {
  const key = String(brandName || '').toLowerCase();
  if (key.includes('pepsi')) return { accent: '#004b93', icon: '🥤' };
  if (key.includes('dew')) return { accent: '#16a34a', icon: '⚡' };
  if (key.includes('lay')) return { accent: '#d97706', icon: '🥔' };
  if (key.includes('cheetos')) return { accent: '#ea580c', icon: '🐆' };
  if (key.includes('doritos')) return { accent: '#dc2626', icon: '🔺' };
  if (key.includes('kurkure')) return { accent: '#ea580c', icon: '🌶️' };
  if (key.includes('sting')) return { accent: '#dc2626', icon: '⚡' };
  if (key.includes('gatorade')) return { accent: '#f97316', icon: '🏃' };
  if (key.includes('aquafina')) return { accent: '#0284c7', icon: '💧' };
  if (key.includes('tropicana') || key.includes('slice') || key.includes('mango')) return { accent: '#d97706', icon: '🥭' };
  if (key.includes('7up') || key.includes('seven') || key.includes('nimbooz')) return { accent: '#16a34a', icon: '🍋' };
  if (key.includes('quaker')) return { accent: '#475569', icon: '🌾' };
  if (key.includes('coffee') || key.includes('owl')) return { accent: '#7c3aed', icon: '☕' };
  return { accent: '#475569', icon: '📦' };
}

// ─── Clean Tappable Product Thumbnail (No Magnify Icon) ──────────────────────

const CartItemImage: React.FC<{
  imageUrl?: string | null;
  productName: string;
  accent: string;
  icon: string;
  size?: number;
  discountBadge?: string | null;
  onPress?: () => void;
}> = ({ imageUrl, productName, accent, icon, size = 84, discountBadge, onPress }) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [imageUrl]);

  const sanitizedUri = useMemo(() => {
    if (!imageUrl) return null;
    const trimmed = String(imageUrl).trim();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;
    return trimmed;
  }, [imageUrl]);

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.82}
      accessibilityRole="button"
      accessibilityLabel={`Open product details for ${productName}`}
      style={[
        s.imgStage,
        {
          width: size,
          height: size,
          borderColor: accent + '26',
        },
      ]}
    >
      {!sanitizedUri || hasError ? (
        <View style={[s.imgFallbackInner, { backgroundColor: accent + '12' }]}>
          <Text style={{ fontSize: Math.floor(size * 0.34) }}>{icon}</Text>
          <Text style={[s.imgFallbackLabel, { color: accent }]} numberOfLines={1}>
            {productName.slice(0, 4).toUpperCase()}
          </Text>
        </View>
      ) : (
        <Image
          source={{ uri: sanitizedUri }}
          style={s.imgContent}
          resizeMode="contain"
          onError={() => setHasError(true)}
        />
      )}

      {Boolean(discountBadge) && (
        <View style={s.imgOfferTag}>
          <Text style={s.imgOfferTagText}>{discountBadge}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

// ─── Main Cart Screen Component ─────────────────────────────────────────────

export const CartScreen: React.FC<CartScreenProps> = ({
  navigation,
  items = [],
  onAddToCart,
  onUpdateQuantity,
  onSetQuantity,
  onSetSlabQuantity,
  onRemoveItem,
  onClearCart,
}) => {
  const { isDark } = useTheme();
  const { user, refreshUser } = useAuth();
  const { width, height } = useWindowDimensions();
  const androidInsets = useAndroidSystemInsets();
  const isAndroid = Platform.OS === 'android';
  const isCompactAndroid = isAndroid && width < 380;
  const androidNavBottom = isAndroid
    ? getAndroidFloatingNavBottom(androidInsets.bottom, width > height)
    : 0;
  const androidCheckoutBottom = isAndroid ? androidNavBottom + 64 + 10 : undefined;
  const canOrder = user?.can_order ?? user?.is_verified ?? false;

  const scrollRef = useRef<ScrollView>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const [dbProducts, setDbProducts] = useState<Product[]>([]);
  const [adminOffers, setAdminOffers] = useState<any[]>([]);
  const [refreshingStatus, setRefreshingStatus] = useState(false);

  // Full ProductsScreen-style Product Details Modal state
  const [detailModalProduct, setDetailModalProduct] = useState<Product | null>(null);
  const [selectedSlabByProduct, setSelectedSlabByProduct] = useState<Record<string, string>>({});

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 360,
      useNativeDriver: true,
    }).start();
  }, []);

  useEffect(() => {
    let isMounted = true;
    productsApi
      .getAll()
      .then((prods) => {
        if (isMounted && Array.isArray(prods) && prods.length > 0) {
          setDbProducts(prods);
        }
      })
      .catch((err) => {
        console.warn('Failed to load DB products in CartScreen:', err);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    offersApi
      .getAll(user?.id)
      .then((offers) => {
        if (isMounted && Array.isArray(offers) && offers.length > 0) {
          setAdminOffers(offers);
        }
      })
      .catch((err) => {
        console.warn('Failed to load admin offers in CartScreen:', err);
      });
    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  // Dynamically resolve each cart item with live DB product info, images, stock & slab discounts
  const resolvedItems = useMemo(() => {
    return items.map((item) => {
      const qty = Number(item.quantity || 0);
      const price = Number(item.base_price || item.unit_price || 0);
      const rawTotal = price * qty;

      const matchedDbProduct = dbProducts.find(
        (p) =>
          p.id === item.product_id ||
          p.name.toLowerCase() === (item.product_name || '').toLowerCase() ||
          (item.product_name && p.name.toLowerCase().includes(item.product_name.toLowerCase()))
      );

      const imageUrl =
        (matchedDbProduct && matchedDbProduct.image_url && matchedDbProduct.image_url.trim()) ||
        (item.image_url && item.image_url.trim()) ||
        null;

      const rawCandidateSlabs: ProductSlab[] =
        item.slabs && item.slabs.length > 0
          ? item.slabs
          : matchedDbProduct?.slabs && matchedDbProduct.slabs.length > 0
          ? matchedDbProduct.slabs
          : [];

      const allSlabs = rawCandidateSlabs
        .filter((s) => isSlabActive(s))
        .sort((a, b) => Number(a.min_quantity || 0) - Number(b.min_quantity || 0));

      const currentSlab =
        allSlabs
          .filter((s) => isSlabActive(s) && qty >= Number(s.min_quantity || 0))
          .sort((a, b) => Number(b.min_quantity || 0) - Number(a.min_quantity || 0))[0] || null;

      let slabDiscount = 0;
      if (currentSlab && qty > 0) {
        const discType = currentSlab.discount_type || 'percent';
        const discVal = Number(currentSlab.discount_value ?? currentSlab.discount_percentage ?? 0);
        if (discType === 'percent') {
          slabDiscount = Math.round(rawTotal * (discVal / 100) * 100) / 100;
        } else {
          slabDiscount = Math.round(discVal * qty * 100) / 100;
        }
      }

      const totalAfter = Math.max(0, rawTotal - slabDiscount);
      const hasActiveSlab = Boolean(currentSlab && slabDiscount > 0);
      const savingsPct = rawTotal > 0 ? Math.round((slabDiscount / rawTotal) * 100) : 0;

      const nextSlab = allSlabs.find((s) => Number(s.min_quantity || 0) > qty) || null;
      const qtyNeededForNext = nextSlab ? Number(nextSlab.min_quantity) - qty : 0;

      const discVal = Number(currentSlab?.discount_value ?? currentSlab?.discount_percentage ?? 0);
      const minQty = Number(currentSlab?.min_quantity || 0);
      const slabRule = currentSlab
        ? currentSlab.discount_type === 'percent'
          ? `${discVal}% off on ${minQty}+ units`
          : `₹${discVal.toFixed(2)} off/unit on ${minQty}+ units`
        : '';

      const meta = parseProductMetadata(matchedDbProduct?.description || item.description);
      const brandName = deriveBrand(item.product_name || matchedDbProduct?.name || '');
      const brandAccent = getBrandAccent(brandName);
      const mrp = Number(item.mrp || matchedDbProduct?.mrp || 0);
      const stock = matchedDbProduct?.stock ?? null;

      const productObject: Product = matchedDbProduct || ({
        id: item.product_id,
        name: item.product_name,
        price,
        mrp,
        stock: typeof stock === 'number' ? stock : 999,
        image_url: imageUrl || '',
        description: item.description || '',
        category: item.category || 'Beverages',
        slabs: allSlabs,
      } as Product);

      return {
        ...item,
        image_url: imageUrl,
        price,
        mrp,
        stock,
        sku: matchedDbProduct?.sku || meta.sku || null,
        category: matchedDbProduct?.category || item.category || null,
        rawTotal,
        totalAfter,
        slabDiscount,
        hasActiveSlab,
        savingsPct,
        allSlabs,
        currentSlab,
        nextSlab,
        qtyNeededForNext,
        slabRule,
        meta,
        brandName,
        brandAccent,
        productObject,
      };
    });
  }, [items, dbProducts]);

  const totalItemCount = useMemo(
    () => resolvedItems.reduce((acc, i) => acc + Number(i.quantity || 0), 0),
    [resolvedItems]
  );

  const rawSubtotal = useMemo(
    () => resolvedItems.reduce((acc, i) => acc + i.rawTotal, 0),
    [resolvedItems]
  );

  const totalSlabSavings = useMemo(
    () => resolvedItems.reduce((acc, i) => acc + i.slabDiscount, 0),
    [resolvedItems]
  );

  const slabAdjustedSubtotal = Math.max(0, rawSubtotal - totalSlabSavings);

  const isPremium = isCustomerPremium(user);
  const effectiveUser = useMemo(() => (user ? { ...user, is_premium: isPremium } : user), [user, isPremium]);

  const eligibleAdminOffers = useMemo(() => {
    return adminOffers.filter((off) => isOfferEligibleForUser(off, effectiveUser));
  }, [adminOffers, effectiveUser]);

  const bestAdminOffer = useMemo(() => {
    if (!eligibleAdminOffers.length) return null;
    let best: { offer: any; savings: number; eligibleCount: number } | null = null;
    let maxSavings = 0;
    for (const off of eligibleAdminOffers) {
      const { savings, eligibleCount } = calculateAdminOfferSavings(
        off,
        resolvedItems,
        slabAdjustedSubtotal,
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
      const { eligibleCount } = calculateAdminOfferSavings(first, resolvedItems, slabAdjustedSubtotal, isPremium);
      if (slabAdjustedSubtotal >= minAmount && (!isOfferPremiumOnly(first) || isPremium)) {
        best = { offer: first, savings: 0, eligibleCount };
      }
    }
    return best;
  }, [eligibleAdminOffers, resolvedItems, slabAdjustedSubtotal, isPremium]);

  const adminOfferSavings = bestAdminOffer ? bestAdminOffer.savings : 0;
  const totalSavings = totalSlabSavings + adminOfferSavings;
  const grandTotal = Math.max(0, slabAdjustedSubtotal - adminOfferSavings);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, []);

  // Theme tokens aligned with HomeScreenNewUI, ProductsScreen & CheckoutScreenNewUI
  const surface = isDark ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.94)';
  const surfaceSoft = isDark ? 'rgba(30, 41, 59, 0.72)' : '#f8fafc';
  const borderCol = isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(203, 213, 225, 0.75)';
  const inkPrimary = isDark ? '#f8fafc' : '#0f172a';
  const inkMuted = isDark ? '#94a3b8' : '#64748b';
  const accentOrange = '#ea580c';
  const actionGreen = isDark ? '#22c55e' : BLINKIT_GREEN;
  const accentNavy = '#004b93';

  const handleQuickAdjust = (item: any, delta: number) => {
    const current = Number(item.quantity || 0);
    if (delta < 0) {
      const target = Math.max(1, current + delta);
      if (target === current) return;
      if (onSetQuantity) {
        onSetQuantity(item.product_id, target);
      } else if (onUpdateQuantity) {
        onUpdateQuantity(item.product_id, target - current);
      }
      return;
    }

    const maxStock = typeof item.stock === 'number' && item.stock > 0 ? item.stock : Infinity;
    const target = Math.min(maxStock, current + delta);
    if (target <= current) return;
    if (onSetQuantity) {
      onSetQuantity(item.product_id, target);
    } else if (onUpdateQuantity) {
      onUpdateQuantity(item.product_id, target - current);
    }
  };

  // ─── Empty Cart State (Frosted Liquid Glass) ──────────────────────────────
  if (items.length === 0) {
    return (
      <View style={s.emptyRoot}>
        <Animated.View
          style={[
            s.emptyGlassCard,
            {
              opacity: fadeAnim,
              backgroundColor: surface,
              borderColor: borderCol,
            },
          ]}
        >
          <View
            style={[
              s.emptyIconOrb,
              {
                backgroundColor: isDark ? 'rgba(234, 88, 12, 0.16)' : '#fff7ed',
                borderColor: isDark ? 'rgba(251, 146, 60, 0.35)' : '#fed7aa',
              },
            ]}
          >
            <Text style={{ fontSize: 48 }}>🛒</Text>
          </View>
          <Text style={[s.emptyTitle, { color: inkPrimary }]}>
            Your Wholesale Cart is Empty
          </Text>
          <Text style={[s.emptySub, { color: inkMuted }]}>
            Explore the catalog to add beverage crates and snacks with live bulk slab savings.
          </Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('Products')}
            style={s.emptyCtaBtn}
            activeOpacity={0.86}
          >
            <Text style={s.emptyCtaText}>Browse Wholesale Catalog →</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    );
  }

  // ─── Main Redesigned Cart View ────────────────────────────────────────────
  return (
    <View style={s.root}>
      <Animated.View style={[s.animRoot, { opacity: fadeAnim }]}>
        <ScrollView
          ref={scrollRef}
          style={s.scrollView}
          contentContainerStyle={s.scrollContent}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled={true}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          overScrollMode="always"
        >
          {/* ── 1. Executive Wholesale Cart Header Strip ── */}
          <View style={[s.overviewPod, { backgroundColor: surface, borderColor: borderCol }]}>
            <View style={s.overviewTopRow}>
              <View style={s.overviewLeft}>
                <View style={[s.overviewIconBox, { backgroundColor: isDark ? 'rgba(234, 88, 12, 0.18)' : '#fff7ed' }]}>
                  <Text style={{ fontSize: 16 }}>🛒</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.overviewTitle, { color: inkPrimary }]}>
                    {resolvedItems.length} {resolvedItems.length === 1 ? 'Product' : 'Products'} · {totalItemCount} {totalItemCount === 1 ? 'Unit' : 'Units'}
                  </Text>
                  <Text style={[s.overviewSub, { color: inkMuted }]} numberOfLines={1}>
                    Tap any product image to open full product card & slabs
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => navigation.navigate('Products')}
                activeOpacity={0.8}
                style={[
                  s.addMorePill,
                  {
                    backgroundColor: isDark ? 'rgba(12, 131, 31, 0.18)' : '#f0fdf4',
                    borderColor: isDark ? 'rgba(34, 197, 94, 0.35)' : '#bbf7d0',
                  },
                ]}
              >
                <Text style={[s.addMorePillText, { color: actionGreen }]}>
                  + Add Items
                </Text>
              </TouchableOpacity>
            </View>

            {totalSavings > 0 && (
              <View
                style={[
                  s.overviewSavingStrip,
                  {
                    backgroundColor: isDark ? 'rgba(16, 185, 129, 0.14)' : '#ecfdf5',
                    borderColor: isDark ? 'rgba(52, 211, 153, 0.28)' : '#a7f3d0',
                  },
                ]}
              >
                <Text style={{ fontSize: 13 }}>🎉</Text>
                <Text style={[s.overviewSavingText, { color: isDark ? '#6ee7b7' : '#047857' }]}>
                  Saving {formatCurrency(totalSavings)} automatically on this cart
                </Text>
              </View>
            )}
          </View>

          {/* ── 2. Awaiting Verification Gate Banner ── */}
          {!canOrder && (
            <View
              style={[
                s.awaitingBanner,
                {
                  backgroundColor: isDark ? 'rgba(120, 53, 15, 0.30)' : '#fffbeb',
                  borderColor: isDark ? 'rgba(251, 191, 36, 0.38)' : '#fcd34d',
                },
              ]}
            >
              <Text style={{ fontSize: 18 }}>⏳</Text>
              <View style={{ flex: 1 }}>
                <Text style={[s.awaitingBannerTitle, { color: isDark ? '#fbbf24' : '#b45309' }]}>
                  Awaiting Verification • Waiting for Approval
                </Text>
                <Text style={[s.awaitingBannerDesc, { color: isDark ? '#fde68a' : '#78350f' }]}>
                  Ordering temporarily unavailable until Admin approves your profile.
                </Text>
              </View>
              <TouchableOpacity
                onPress={async () => {
                  setRefreshingStatus(true);
                  try {
                    await refreshUser?.();
                  } finally {
                    setRefreshingStatus(false);
                  }
                }}
                disabled={refreshingStatus}
                activeOpacity={0.8}
                style={s.awaitingCheckBtn}
              >
                <Text style={s.awaitingCheckBtnText}>{refreshingStatus ? '…' : '↻'}</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ── 3. Active Admin Promo Offer Card ── */}
          {bestAdminOffer && (
            <View
              style={[
                s.offerBanner,
                {
                  backgroundColor: isDark ? 'rgba(6, 78, 59, 0.35)' : '#ecfdf5',
                  borderColor: isDark ? 'rgba(52, 211, 153, 0.32)' : '#a7f3d0',
                },
              ]}
            >
              <View style={s.offerBannerIcon}>
                <Text style={{ fontSize: 16 }}>👑</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={s.offerBannerRow}>
                  <Text style={[s.offerBannerTag, { color: isDark ? '#6ee7b7' : '#059669' }]}>
                    PROMO APPLIED
                  </Text>
                  {bestAdminOffer.savings > 0 && (
                    <View style={s.offerSaveBadge}>
                      <Text style={s.offerSaveBadgeText}>
                        −{formatCurrency(bestAdminOffer.savings)}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={[s.offerBannerTitle, { color: isDark ? '#ecfdf5' : '#064e3b' }]}>
                  {bestAdminOffer.offer.title} —{' '}
                  {bestAdminOffer.offer.discount_type === 'percent'
                    ? `${bestAdminOffer.offer.discount_value}% OFF`
                    : `₹${bestAdminOffer.offer.discount_value} OFF`}
                </Text>
                <Text style={[s.offerBannerDesc, { color: isDark ? '#a7f3d0' : '#047857' }]}>
                  {bestAdminOffer.savings > 0
                    ? `Applied on ${bestAdminOffer.eligibleCount} eligible non-slab ${bestAdminOffer.eligibleCount === 1 ? 'item' : 'items'}`
                    : 'Applies to eligible products without active bulk slab discounts'}
                </Text>
              </View>
            </View>
          )}

          {/* ── 4. Professional Frosted Liquid-Glass Cart Item Cards ── */}
          {resolvedItems.map((item) => {
            const unitsPerCase =
              item.meta.specifications?.['Units per Case'] ||
              item.meta.specifications?.['units_per_case'] ||
              null;

            const mrpDiscountPct =
              item.mrp > item.price
                ? Math.round(((item.mrp - item.price) / item.mrp) * 100)
                : 0;

            const badgeStr = item.hasActiveSlab
              ? `−${item.savingsPct}%`
              : mrpDiscountPct > 0
                ? `${mrpDiscountPct}% OFF`
                : null;

            const canDecrease = item.quantity > 1;

            return (
              <View
                key={item.product_id}
                style={[
                  s.card,
                  {
                    backgroundColor: surface,
                    borderColor: item.hasActiveSlab
                      ? isDark
                        ? 'rgba(34, 197, 94, 0.42)'
                        : '#86efac'
                      : borderCol,
                  },
                ]}
              >
                <View
                  style={[
                    s.cardSpecular,
                    { backgroundColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.95)' },
                  ]}
                />

                {/* Top Row: Clean Tappable Product Image + Info + Remove */}
                <View style={s.cardTop}>
                  <CartItemImage
                    imageUrl={item.image_url}
                    productName={item.product_name}
                    accent={item.brandAccent.accent}
                    icon={item.brandAccent.icon}
                    size={width < 360 ? 78 : 88}
                    discountBadge={badgeStr}
                    onPress={() => setDetailModalProduct(item.productObject)}
                  />

                  <View style={s.cardInfo}>
                    <View style={s.cardBrandRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                        <View
                          style={[
                            s.brandTag,
                            {
                              backgroundColor: item.brandAccent.accent + '15',
                              borderColor: item.brandAccent.accent + '30',
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 10 }}>{item.brandAccent.icon}</Text>
                          <Text style={[s.brandTagText, { color: item.brandAccent.accent }]}>
                            {item.brandName}
                          </Text>
                        </View>
                        {item.stock !== null && item.stock > 0 && (
                          <Text style={[s.inlineStockText, { color: actionGreen }]}>
                            ● {item.stock} left
                          </Text>
                        )}
                      </View>

                      <TouchableOpacity
                        onPress={() => onRemoveItem && onRemoveItem(item.product_id)}
                        style={[
                          s.removeIconBtn,
                          {
                            backgroundColor: isDark ? 'rgba(239, 68, 68, 0.16)' : '#fef2f2',
                            borderColor: isDark ? 'rgba(248, 113, 113, 0.28)' : '#fecaca',
                          },
                        ]}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        activeOpacity={0.75}
                      >
                        <Text style={s.removeIconBtnText}>✕ Remove</Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      onPress={() => setDetailModalProduct(item.productObject)}
                      activeOpacity={0.75}
                    >
                      <Text style={[s.cardTitle, { color: inkPrimary }]} numberOfLines={2}>
                        {item.product_name}
                      </Text>
                    </TouchableOpacity>

                    <View style={s.cardMetaRow}>
                      {unitsPerCase && (
                        <View style={[s.metaChip, { backgroundColor: surfaceSoft, borderColor: borderCol }]}>
                          <Text style={[s.metaChipText, { color: inkMuted }]}>📦 {unitsPerCase}</Text>
                        </View>
                      )}
                      <View style={[s.metaChip, { backgroundColor: surfaceSoft, borderColor: borderCol }]}>
                        <Text style={[s.metaChipText, { color: inkPrimary, fontWeight: '800' }]}>
                          {formatCurrency(item.price)}/unit
                        </Text>
                      </View>
                      {item.mrp > item.price && (
                        <Text style={s.mrpInlineStrike}>MRP {formatCurrency(item.mrp)}</Text>
                      )}
                    </View>
                  </View>
                </View>

                {/* Bulk Slab Tiers Section (if DB slabs exist) */}
                {item.allSlabs && item.allSlabs.length > 0 && (
                  <View
                    style={[
                      s.slabSection,
                      {
                        backgroundColor: surfaceSoft,
                        borderColor: borderCol,
                      },
                    ]}
                  >
                    <View style={s.slabTopHeaderRow}>
                      <Text style={[s.slabHeader, { color: inkMuted }]}>
                        🔥 WHOLESALE BULK SLABS
                      </Text>
                      <TouchableOpacity
                        onPress={() => setDetailModalProduct(item.productObject)}
                        activeOpacity={0.7}
                      >
                        <Text style={[s.slabViewCardLink, { color: accentOrange }]}>
                          Product Details ›
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <View style={s.slabPills}>
                      {item.allSlabs.map((slab, idx) => {
                        const nextTier = item.allSlabs[idx + 1];
                        const tierLabel = nextTier
                          ? `${slab.min_quantity}–${Number(nextTier.min_quantity) - 1}`
                          : `${slab.min_quantity}+`;
                        const tierDiscount =
                          slab.discount_type === 'percent'
                            ? `${Number(slab.discount_value ?? slab.discount_percentage)}%`
                            : `₹${Number(slab.discount_value)}`;
                        const isActive =
                          item.currentSlab &&
                          Number(item.currentSlab.min_quantity) === Number(slab.min_quantity);

                        return (
                          <TouchableOpacity
                            key={slab.id || idx}
                            onPress={() =>
                              onSetQuantity &&
                              onSetQuantity(item.product_id, Number(slab.min_quantity))
                            }
                            style={[
                              s.slabPill,
                              isActive
                                ? { backgroundColor: actionGreen, borderColor: actionGreen }
                                : { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderColor: borderCol },
                            ]}
                            activeOpacity={0.78}
                          >
                            {isActive && <Text style={s.slabCheck}>✓</Text>}
                            <Text
                              style={[
                                s.slabPillText,
                                { color: isActive ? '#ffffff' : inkPrimary },
                              ]}
                            >
                              {tierLabel} units → {tierDiscount} off
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {item.hasActiveSlab && (
                      <View
                        style={[
                          s.slabActiveBox,
                          {
                            backgroundColor: isDark ? 'rgba(16, 185, 129, 0.14)' : '#ecfdf5',
                            borderColor: isDark ? 'rgba(52, 211, 153, 0.28)' : '#a7f3d0',
                          },
                        ]}
                      >
                        <Text style={[s.slabActiveRule, { color: isDark ? '#6ee7b7' : '#047857' }]}>
                          🎯 {item.slabRule}
                        </Text>
                        <View style={s.slabActiveSaveBadge}>
                          <Text style={s.slabActiveSaveText}>
                            Saved {formatCurrency(item.slabDiscount)}
                          </Text>
                        </View>
                      </View>
                    )}

                    {item.nextSlab && (
                      <View
                        style={[
                          s.slabNextBox,
                          {
                            backgroundColor: isDark ? 'rgba(234, 88, 12, 0.14)' : '#fff7ed',
                            borderColor: isDark ? 'rgba(251, 146, 60, 0.30)' : '#fed7aa',
                          },
                        ]}
                      >
                        <Text style={[s.slabNextText, { color: isDark ? '#fed7aa' : '#9a3412' }]}>
                          Add{' '}
                          <Text style={{ fontWeight: '900', color: accentOrange }}>
                            {item.qtyNeededForNext} more
                          </Text>{' '}
                          to unlock{' '}
                          <Text style={{ fontWeight: '800' }}>
                            {item.nextSlab.discount_type === 'percent'
                              ? `${item.nextSlab.discount_value ?? item.nextSlab.discount_percentage}% OFF`
                              : `₹${item.nextSlab.discount_value}/unit OFF`}
                          </Text>
                        </Text>
                        <TouchableOpacity
                          onPress={() =>
                            onSetQuantity &&
                            onSetQuantity(item.product_id, Number(item.nextSlab!.min_quantity))
                          }
                          style={s.slabNextBtn}
                          activeOpacity={0.82}
                        >
                          <Text style={s.slabNextBtnText}>+{item.qtyNeededForNext}</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                )}

                {/* Bottom Stepper + Line Total + Wholesale Quick Adjust Bar (-100/-10/-5 & +5/+10/+100) */}
                <View style={[s.cardFooterWrap, { borderTopColor: borderCol }]}>
                  <View style={s.cardFooterPrimaryRow}>
                    <View
                      style={[
                        s.stepper,
                        { backgroundColor: actionGreen, borderColor: actionGreen },
                      ]}
                    >
                      <TouchableOpacity
                        onPress={() => onUpdateQuantity && onUpdateQuantity(item.product_id, -1)}
                        style={s.stepBtn}
                        activeOpacity={0.75}
                      >
                        <Text style={s.stepBtnText}>−</Text>
                      </TouchableOpacity>
                      <View style={s.stepVal}>
                        <Text style={s.stepValText}>{item.quantity}</Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => onUpdateQuantity && onUpdateQuantity(item.product_id, 1)}
                        style={s.stepBtn}
                        activeOpacity={0.75}
                      >
                        <Text style={s.stepBtnText}>+</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={s.priceRight}>
                      {item.hasActiveSlab && (
                        <Text style={s.priceStrike}>{formatCurrency(item.rawTotal)}</Text>
                      )}
                      <Text style={[s.priceTotal, { color: inkPrimary }]}>
                        {formatCurrency(item.hasActiveSlab ? item.totalAfter : item.rawTotal)}
                      </Text>
                    </View>
                  </View>

                  {/* Quick Wholesale Decrease (-100, -10, -5) & Increase (+5, +10, +100) Bar */}
                  <View
                    style={[
                      s.quickAdjustBar,
                      {
                        backgroundColor: surfaceSoft,
                        borderColor: borderCol,
                      },
                    ]}
                  >
                    <View style={s.quickGroup}>
                      {[-100, -10, -5].map((dec) => (
                        <TouchableOpacity
                          key={dec}
                          disabled={!canDecrease}
                          onPress={() => handleQuickAdjust(item, dec)}
                          activeOpacity={0.72}
                          style={[
                            s.quickAdjustPill,
                            isCompactAndroid && { paddingVertical: 5, paddingHorizontal: 2 },
                            {
                              backgroundColor: isDark ? 'rgba(239, 68, 68, 0.14)' : '#fef2f2',
                              borderColor: isDark ? 'rgba(248, 113, 113, 0.28)' : '#fecaca',
                              opacity: canDecrease ? 1 : 0.4,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              s.quickAdjustText,
                              isCompactAndroid && { fontSize: 10 },
                              { color: isDark ? '#fca5a5' : '#dc2626' },
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.72}
                          >
                            {dec}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <View style={[s.quickDivider, { backgroundColor: borderCol }]} />

                    <View style={s.quickGroup}>
                      {[5, 10, 100].map((inc) => (
                        <TouchableOpacity
                          key={inc}
                          onPress={() => handleQuickAdjust(item, inc)}
                          activeOpacity={0.72}
                          style={[
                            s.quickAdjustPill,
                            isCompactAndroid && { paddingVertical: 5, paddingHorizontal: 2 },
                            {
                              backgroundColor: isDark ? 'rgba(16, 185, 129, 0.14)' : '#f0fdf4',
                              borderColor: isDark ? 'rgba(52, 211, 153, 0.28)' : '#bbf7d0',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              s.quickAdjustText,
                              isCompactAndroid && { fontSize: 10 },
                              { color: actionGreen },
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.72}
                          >
                            +{inc}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>
              </View>
            );
          })}

          <View style={{ height: isAndroid ? androidNavBottom + 64 + 100 : 145 }} />
        </ScrollView>
      </Animated.View>

      {/* ── 5. Elevated Frosted Sticky Checkout Dock ── */}
      <View
        style={[
          s.checkoutBar,
          isAndroid && { bottom: androidCheckoutBottom, gap: isCompactAndroid ? 8 : 12 },
          {
            backgroundColor: surface,
            borderColor: borderCol,
          },
        ]}
      >
        <View style={[s.checkoutInfo, isAndroid && { minWidth: isCompactAndroid ? 78 : 92, flexShrink: 1 }]}>
          <Text style={[s.checkoutLabel, { color: inkMuted }]} numberOfLines={1}>
            {totalItemCount} {totalItemCount === 1 ? 'UNIT' : 'UNITS'} · TOTAL
          </Text>
          <Text
            style={[s.checkoutTotal, isCompactAndroid && { fontSize: 16.5 }, { color: inkPrimary }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {formatCurrency(grandTotal)}
          </Text>
          {totalSavings > 0 && (
            <Text style={s.checkoutSaved} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              Saved {formatCurrency(totalSavings)}
            </Text>
          )}
        </View>

        <TouchableOpacity
          onPress={() =>
            navigation.navigate('Checkout', {
              items: resolvedItems,
              adminOffer: bestAdminOffer ? bestAdminOffer.offer : null,
              adminOfferSavings,
              onClearCart,
              summary: {
                grandTotal,
                subtotal: slabAdjustedSubtotal,
                rawSubtotal,
                discountTotal: totalSavings,
                slabSavings: totalSlabSavings,
                adminOfferSavings,
                shippingFee: 0,
              },
            })
          }
          style={[
            s.checkoutBtn,
            { backgroundColor: canOrder ? accentNavy : '#b45309' },
          ]}
          activeOpacity={0.88}
        >
          <View>
            <Text style={s.checkoutBtnText}>
              {canOrder ? 'Proceed to Checkout' : '⏳ Awaiting Approval'}
            </Text>
            <Text style={s.checkoutBtnSub}>
              {canOrder ? 'Review address & payment' : 'Tap to view verification status'}
            </Text>
          </View>
          <View style={s.checkoutBtnArrowCircle}>
            <Text style={s.checkoutBtnArrow}>→</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* ── 6. ProductsScreen-Parity Product Details Modal (Opened on Image / Card Tap) ── */}
      <Modal
        visible={Boolean(detailModalProduct)}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailModalProduct(null)}
      >
        <View style={s.detailModalBackdrop}>
          {detailModalProduct && (() => {
            const activeVariant = detailModalProduct;
            const meta = parseProductMetadata(activeVariant.description);
            const unitPrice = Number(activeVariant.price || 0);
            const mrp = Number(activeVariant.mrp || 0);
            const inStock = (activeVariant.stock ?? 0) > 0;
            const realSlabs = Array.isArray(activeVariant.slabs)
              ? activeVariant.slabs.filter((sl) => isSlabActive(sl))
              : [];

            const cartItem = items.find((c) => c.product_id === activeVariant.id);
            const currentCartQty = Number(cartItem?.quantity || 0);

            const explicitSlabKey = selectedSlabByProduct[activeVariant.id];
            const activeSlab = (() => {
              if (currentCartQty <= 0) return null;
              if (explicitSlabKey) {
                const found = realSlabs.find((sl, idx) => (sl.id || `slab-${idx}`) === explicitSlabKey);
                if (found && currentCartQty >= Number(found.min_quantity || 0)) {
                  return found;
                }
              }
              if (cartItem?.slab?.id) {
                const found = realSlabs.find((sl) => sl.id === cartItem.slab?.id);
                if (found && currentCartQty >= Number(found.min_quantity || 0)) {
                  return found;
                }
              }
              return (
                [...realSlabs]
                  .filter((sl) => currentCartQty >= Number(sl.min_quantity || 0))
                  .sort((a, b) => Number(b.min_quantity || 0) - Number(a.min_quantity || 0))[0] || null
              );
            })();

            const unitsPerCase =
              meta.specifications?.['Units per Case'] ||
              meta.specifications?.['units_per_case'] ||
              meta.description?.match(/(\d+)\s*(?:pieces|pcs|pack|units|bottles per case)/i)?.[0] ||
              '24 Pieces';

            const descriptionLine =
              meta.description ||
              `${activeVariant.name} authentic wholesale inventory • MRP: ₹${mrp} • 1 Unit = ${unitsPerCase}`;

            const otherSpecs = Object.entries(meta.specifications || {}).filter(
              ([k]) => k.toLowerCase() !== 'units per case'
            );

            const effectiveMrpDisplay = mrp > unitPrice ? mrp : Math.round(unitPrice * 1.25) || unitPrice;
            const savingsPerUnit = Math.max(0, effectiveMrpDisplay - unitPrice);
            const discountPct =
              effectiveMrpDisplay > unitPrice
                ? Math.round((savingsPerUnit / effectiveMrpDisplay) * 100)
                : 0;

            // Matching variants by same product name in DB (just like ProductsScreen)
            const sameNameVariants = dbProducts.filter(
              (p) => (p.name || '').trim().toLowerCase() === (activeVariant.name || '').trim().toLowerCase()
            );
            const galleryVariants =
              sameNameVariants.length > 0 ? sameNameVariants : [activeVariant];

            const brandName = deriveBrand(activeVariant.name);
            const sameBrandProducts = dbProducts.filter(
              (p) =>
                p.id !== activeVariant.id &&
                deriveBrand(p.name).toLowerCase() === brandName.toLowerCase()
            );

            const dockQty = currentCartQty > 0 ? currentCartQty : 1;
            const dockDiscVal = activeSlab
              ? Number(activeSlab.discount_value ?? activeSlab.discount_percentage ?? 0)
              : 0;
            const dockDiscType = activeSlab?.discount_type || 'percent';
            const effectiveUnitPrice = activeSlab
              ? dockDiscType === 'percent'
                ? unitPrice * (1 - dockDiscVal / 100)
                : Math.max(0, unitPrice - dockDiscVal)
              : unitPrice;
            const dockTotal = Math.round(dockQty * effectiveUnitPrice * 100) / 100;
            const dockSavings = Math.max(
              0,
              Math.round((dockQty * unitPrice - dockTotal) * 100) / 100
            );

            return (
              <View
                style={[
                  s.detailModalContainer,
                  {
                    maxHeight: Math.round(height * 0.9),
                    backgroundColor: isDark ? '#0b1120' : '#f8fafc',
                    borderTopColor: isDark ? '#334155' : '#e2e8f0',
                  },
                ]}
              >
                {/* Top Chrome */}
                <View
                  style={[
                    s.detailTopChrome,
                    {
                      backgroundColor: isDark ? '#0f172a' : '#ffffff',
                      borderBottomColor: isDark ? '#1e293b' : '#f1f5f9',
                    },
                  ]}
                >
                  <View style={s.detailGrabber} />
                  <View style={s.detailChromeRow}>
                    <View
                      style={[
                        s.detailLiveStockChip,
                        {
                          backgroundColor: inStock
                            ? isDark
                              ? 'rgba(34, 197, 94, 0.14)'
                              : '#f0fdf4'
                            : isDark
                              ? 'rgba(239, 68, 68, 0.16)'
                              : '#fef2f2',
                          borderColor: inStock
                            ? isDark
                              ? 'rgba(34, 197, 94, 0.30)'
                              : '#bbf7d0'
                            : isDark
                              ? 'rgba(248, 113, 113, 0.30)'
                              : '#fecaca',
                        },
                      ]}
                    >
                      <View
                        style={[
                          s.detailStockDot,
                          { backgroundColor: inStock ? actionGreen : '#dc2626' },
                        ]}
                      />
                      <Text
                        style={[
                          s.detailLiveStockText,
                          { color: inStock ? actionGreen : '#dc2626' },
                        ]}
                      >
                        {inStock ? `${activeVariant.stock} Units in Depot` : 'Out of Stock'}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={[
                        s.modalCircularCloseBtn,
                        {
                          backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                          borderColor: isDark ? '#334155' : '#e2e8f0',
                        },
                      ]}
                      onPress={() => setDetailModalProduct(null)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Text
                        style={[
                          s.modalCircularCloseText,
                          { color: isDark ? '#e2e8f0' : '#334155' },
                        ]}
                      >
                        ✕
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ paddingBottom: 130 }}
                >
                  {/* ── 1. BLINKIT FULL-WIDTH PRODUCT HERO STAGE ── */}
                  <View
                    style={[
                      s.detailHeroStageWrapper,
                      { backgroundColor: isDark ? '#0f172a' : '#ffffff' },
                    ]}
                  >
                    <View
                      style={[
                        s.modalHeroImageCard,
                        {
                          backgroundColor: isDark ? '#162033' : '#f4f6fb',
                          borderColor: isDark ? '#1e293b' : '#e8edf5',
                        },
                      ]}
                    >
                      {discountPct > 0 && (
                        <View style={s.detailHeroDiscountPill}>
                          <Text style={s.detailHeroDiscountText}>{discountPct}% OFF</Text>
                        </View>
                      )}

                      {realSlabs.length > 0 && (
                        <View style={s.detailHeroSlabsPill}>
                          <Text style={s.detailHeroSlabsText}>
                            🔥 {realSlabs.length} Bulk {realSlabs.length === 1 ? 'Slab' : 'Slabs'}
                          </Text>
                        </View>
                      )}

                      <Image
                        source={{ uri: activeVariant.image_url || DEFAULT_PRODUCT_IMAGE }}
                        style={s.modalHeroImage}
                        resizeMode="contain"
                      />

                      {!inStock && (
                        <View style={s.detailOutOverlay}>
                          <Text style={s.detailOutText}>Currently Out of Stock</Text>
                        </View>
                      )}
                    </View>

                    {/* Variant / Gallery Thumbnail Carousel */}
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={s.thumbnailWrapper}
                    >
                      {galleryVariants.map((gv) => {
                        const isThumbActive = gv.id === activeVariant.id;
                        return (
                          <TouchableOpacity
                            key={`thumb-${gv.id}`}
                            activeOpacity={0.8}
                            onPress={() => setDetailModalProduct(gv)}
                            style={[
                              s.thumbnailBox,
                              {
                                backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                                borderColor: isThumbActive ? actionGreen : isDark ? '#334155' : '#e2e8f0',
                                borderWidth: isThumbActive ? 2 : 1,
                              },
                            ]}
                          >
                            <Image
                              source={{ uri: gv.image_url || DEFAULT_PRODUCT_IMAGE }}
                              style={s.thumbnailImage}
                              resizeMode="contain"
                            />
                            {galleryVariants.length > 1 && (
                              <Text
                                style={[
                                  s.thumbnailMrpTag,
                                  { color: isThumbActive ? actionGreen : '#64748b' },
                                ]}
                              >
                                ₹{gv.mrp}
                              </Text>
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>

                  {/* ── 2. TITLE, BRAND & PRICING CARD ── */}
                  <View
                    style={[
                      s.detailInfoSectionCard,
                      {
                        backgroundColor: isDark ? '#0f172a' : '#ffffff',
                        borderColor: isDark ? '#1e293b' : '#e8edf5',
                      },
                    ]}
                  >
                    <View style={s.modalCategoryRow}>
                      <View
                        style={[
                          s.modalBrandBadge,
                          { backgroundColor: isDark ? 'rgba(240, 100, 28, 0.16)' : '#fff7ed' },
                        ]}
                      >
                        <Text style={[s.modalBrandBadgeText, { color: BRAND_ORANGE }]}>
                          {brandName}
                        </Text>
                      </View>
                      <Text style={s.modalCategoryDot}>•</Text>
                      <Text style={[s.modalCategoryName, { color: inkMuted }]}>
                        {activeVariant.category || 'Beverages'}
                      </Text>
                      <View style={s.detailVerifiedBadge}>
                        <Text style={s.detailVerifiedText}>✓ 100% Authentic</Text>
                      </View>
                    </View>

                    <Text style={[s.modalProductTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                      {activeVariant.name}
                    </Text>

                    <Text style={[s.modalDescriptionText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                      {descriptionLine}
                    </Text>

                    {/* Variant MRP Selector Pills */}
                    {galleryVariants.length > 1 && (
                      <View style={{ marginTop: 10 }}>
                        <Text style={[s.detailSubLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                          SELECT PACK / MRP VARIANT
                        </Text>
                        <View style={s.modalVariantPillsRow}>
                          {galleryVariants.map((v) => {
                            const isSelected = v.id === activeVariant.id;
                            const vHasSlabs = Array.isArray(v.slabs) && v.slabs.some((sl) => isSlabActive(sl));
                            return (
                              <TouchableOpacity
                                key={v.id}
                                activeOpacity={0.8}
                                onPress={() => setDetailModalProduct(v)}
                                style={[
                                  s.modalVariantPill,
                                  isSelected
                                    ? {
                                        borderWidth: 1.8,
                                        borderColor: actionGreen,
                                        backgroundColor: isDark ? 'rgba(34, 197, 94, 0.14)' : '#f0fdf4',
                                      }
                                    : {
                                        borderWidth: 1,
                                        borderColor: isDark ? '#334155' : '#e2e8f0',
                                        backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                                      },
                                ]}
                              >
                                <Text
                                  style={[
                                    s.modalVariantPillText,
                                    { color: isSelected ? actionGreen : isDark ? '#cbd5e1' : '#334155' },
                                  ]}
                                >
                                  ₹{v.mrp} MRP{vHasSlabs ? ' 🔥' : ''}
                                </Text>
                                {isSelected && (
                                  <View style={[s.modalVariantDotFilled, { backgroundColor: actionGreen }]} />
                                )}
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>
                    )}

                    {/* Wholesale Unit Pricing Spotlight Row */}
                    <View
                      style={[
                        s.modalPricingCard,
                        {
                          backgroundColor: isDark ? '#162033' : '#f8fafc',
                          borderColor: isDark ? '#334155' : '#e2e8f0',
                        },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={s.modalPricingLabel}>WHOLESALE UNIT RATE</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7, flexWrap: 'wrap' }}>
                          <Text style={[s.modalPriceBold, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                            ₹{unitPrice}
                          </Text>
                          {Boolean(mrp) && (
                            <Text style={s.modalMrpPieceText}>MRP ₹{mrp}/pc</Text>
                          )}
                          {savingsPerUnit > 0 && (
                            <View style={s.detailSaveBadge}>
                              <Text style={s.detailSaveBadgeText}>Save ₹{savingsPerUnit}</Text>
                            </View>
                          )}
                        </View>
                      </View>

                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={s.modalPricingLabel}>PACK UNIT</Text>
                        <Text style={[s.modalStockValue, { color: isDark ? '#e2e8f0' : '#0f172a' }]}>
                          {unitsPerCase}
                        </Text>
                      </View>
                    </View>

                    {/* 3-Column Blinkit Trust & Spec Highlights */}
                    <View style={s.detailHighlightsGrid}>
                      {[
                        { icon: '📦', label: 'Pack Size', value: unitsPerCase },
                        { icon: '🚚', label: 'Dispatch', value: 'Patna 24h' },
                        { icon: '🧾', label: 'Tax Billing', value: 'GST Ready' },
                      ].map((hi) => (
                        <View
                          key={hi.label}
                          style={[
                            s.detailHighlightTile,
                            {
                              backgroundColor: isDark ? '#162033' : '#f8fafc',
                              borderColor: isDark ? '#1e293b' : '#e2e8f0',
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 15, marginBottom: 3 }}>{hi.icon}</Text>
                          <Text style={s.detailHighlightLabel}>{hi.label}</Text>
                          <Text
                            style={[s.detailHighlightVal, { color: isDark ? '#f8fafc' : '#0f172a' }]}
                            numberOfLines={1}
                          >
                            {hi.value}
                          </Text>
                        </View>
                      ))}
                    </View>

                    {/* ── 3. WHOLESALE BULK SLAB DEALS TICKET ── */}
                    {realSlabs.length > 0 && (
                      <View style={s.bulkSlabTicketBox}>
                        <View style={s.bulkSlabTicketHeader}>
                          <Text style={{ fontSize: 14, marginRight: 6 }}>🏷️</Text>
                          <Text style={s.bulkSlabTicketHeaderText}>
                            WHOLESALE BULK SLAB DEALS
                          </Text>
                        </View>

                        <View style={{ gap: 10 }}>
                          {realSlabs.map((slab, sIdx) => {
                            const qty = Number(slab.min_quantity || 0);
                            const discVal = Number(slab.discount_value ?? slab.discount_percentage ?? 0);
                            const discType = slab.discount_type || 'percent';
                            const slabKey = slab.id || `slab-${sIdx}`;

                            const isThisSlabActive = Boolean(
                              activeSlab && ((activeSlab.id && activeSlab.id === slab.id) || activeSlab === slab)
                            );
                            const isOtherSlabLocked = Boolean(activeSlab && !isThisSlabActive);

                            const displayQty = isThisSlabActive ? currentCartQty : qty;
                            const totalBefore = displayQty * unitPrice;
                            const discountAmt =
                              discType === 'percent'
                                ? totalBefore * (discVal / 100)
                                : discVal * displayQty;
                            const totalAfter = Math.round((totalBefore - discountAmt) * 10) / 10;

                            return (
                              <View
                                key={slabKey}
                                style={[
                                  s.slabTicketRow,
                                  sIdx < realSlabs.length - 1 && s.slabTicketBorderBottom,
                                  isOtherSlabLocked && { opacity: 0.5 },
                                ]}
                              >
                                <View style={s.slabTicketRowTop}>
                                  <Text style={[s.slabTicketBuyQty, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                                    Buy {qty}+ units
                                  </Text>
                                  <View style={[s.slabTicketDiscountBadge, isThisSlabActive && { backgroundColor: '#bbf7d0' }]}>
                                    <Text style={[s.slabTicketDiscountBadgeText, isThisSlabActive && { color: '#15803d' }]}>
                                      {discType === 'percent' ? `${discVal}% off` : `₹${discVal} off/unit`}
                                      {isThisSlabActive ? ' • ACTIVE' : ''}
                                    </Text>
                                  </View>
                                </View>

                                {slab.start_date && slab.end_date && (
                                  <Text style={s.slabTicketValidityText}>
                                    Validity: {formatDate(slab.start_date)} to {formatDate(slab.end_date)}
                                  </Text>
                                )}

                                <View style={s.slabTicketRowBottom}>
                                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                                    <Text style={s.slabTicketPricePrefix}>Price: </Text>
                                    <Text style={s.slabTicketTotalBefore}>₹{totalBefore}</Text>
                                    <Text style={s.slabTicketTotalAfter}> ₹{totalAfter}</Text>
                                    {isThisSlabActive && (
                                      <Text style={{ fontSize: 10.5, color: '#15803d', fontWeight: '700', marginLeft: 4 }}>
                                        ({displayQty} units)
                                      </Text>
                                    )}
                                  </View>

                                  {isThisSlabActive ? (
                                    <View style={s.slabActiveStepperContainer}>
                                      <TouchableOpacity
                                        activeOpacity={0.7}
                                        style={s.slabStepperBtn}
                                        onPress={() => {
                                          const step = qty;
                                          const nextQ = currentCartQty - step;
                                          if (nextQ < qty) {
                                            if (onSetSlabQuantity) {
                                              onSetSlabQuantity(activeVariant, 0, null);
                                            } else if (onRemoveItem) {
                                              onRemoveItem(activeVariant.id);
                                            }
                                            setSelectedSlabByProduct((prev) => {
                                              const copy = { ...prev };
                                              delete copy[activeVariant.id];
                                              return copy;
                                            });
                                          } else if (onSetSlabQuantity) {
                                            onSetSlabQuantity(activeVariant, nextQ, slab);
                                          } else if (onSetQuantity) {
                                            onSetQuantity(activeVariant.id, nextQ);
                                          }
                                        }}
                                      >
                                        <Text style={s.slabStepperBtnMinusText}>−</Text>
                                      </TouchableOpacity>

                                      <View style={s.slabStepperQtyBox}>
                                        <Text style={s.slabStepperQtyNum}>{currentCartQty}</Text>
                                        <Text style={s.slabStepperQtyLabel}>UNITS</Text>
                                      </View>

                                      <TouchableOpacity
                                        activeOpacity={0.7}
                                        style={[s.slabStepperBtn, s.slabStepperBtnPlus]}
                                        onPress={() => {
                                          const step = qty;
                                          const nextQ = currentCartQty + step;
                                          if (nextQ <= (activeVariant.stock || 999999)) {
                                            if (onSetSlabQuantity) {
                                              onSetSlabQuantity(activeVariant, nextQ, slab);
                                            } else if (onSetQuantity) {
                                              onSetQuantity(activeVariant.id, nextQ);
                                            }
                                          }
                                        }}
                                      >
                                        <Text style={s.slabStepperBtnPlusText}>+</Text>
                                      </TouchableOpacity>
                                    </View>
                                  ) : isOtherSlabLocked ? (
                                    <View style={s.slabLockedBtn}>
                                      <Text style={s.slabLockedIcon}>🔒</Text>
                                      <Text style={s.slabLockedBtnText}>Locked</Text>
                                    </View>
                                  ) : (
                                    <TouchableOpacity
                                      style={s.slabTicketAddBtn}
                                      activeOpacity={0.8}
                                      onPress={() => {
                                        setSelectedSlabByProduct((prev) => ({
                                          ...prev,
                                          [activeVariant.id]: slab.id || `slab-${sIdx}`,
                                        }));
                                        if (onSetSlabQuantity) {
                                          onSetSlabQuantity(activeVariant, qty, slab);
                                        } else if (onSetQuantity) {
                                          onSetQuantity(activeVariant.id, qty);
                                        } else if (onAddToCart) {
                                          onAddToCart(activeVariant, qty, slab);
                                        }
                                      }}
                                    >
                                      <Text style={s.slabTicketAddBtnText}>Add {qty}</Text>
                                    </TouchableOpacity>
                                  )}
                                </View>

                                {isOtherSlabLocked && (
                                  <Text style={s.slabLockedRowNotice}>
                                    🔒 Locked: Buy {activeSlab?.min_quantity || 0}+ units slab offer is active
                                  </Text>
                                )}
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    )}

                    {/* ── 4. PRODUCT SPECIFICATIONS ── */}
                    <View style={s.specificationsSection}>
                      <Text style={[s.specificationsHeading, { color: isDark ? '#e2e8f0' : '#0f172a' }]}>
                        Product Specifications
                      </Text>
                      <View
                        style={[
                          s.specificationsCard,
                          {
                            backgroundColor: isDark ? '#0f172a' : '#ffffff',
                            borderColor: isDark ? '#1e293b' : '#e8edf5',
                          },
                        ]}
                      >
                        <View style={s.specificationRow}>
                          <Text style={[s.specLabel, { color: inkMuted }]}>Units per Case</Text>
                          <Text style={[s.specValue, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                            {unitsPerCase}
                          </Text>
                        </View>
                        <View
                          style={[
                            s.specificationRow,
                            { borderTopWidth: 1, borderTopColor: isDark ? '#1e293b' : '#f1f5f9', marginTop: 6, paddingTop: 8 },
                          ]}
                        >
                          <Text style={[s.specLabel, { color: inkMuted }]}>Stock Availability</Text>
                          <Text style={[s.specValue, { color: inStock ? actionGreen : '#dc2626' }]}>
                            {activeVariant.stock || 0} Units
                          </Text>
                        </View>
                        {otherSpecs.map(([k, v]) => (
                          <View
                            key={k}
                            style={[
                              s.specificationRow,
                              { borderTopWidth: 1, borderTopColor: isDark ? '#1e293b' : '#f1f5f9', marginTop: 6, paddingTop: 8 },
                            ]}
                          >
                            <Text style={[s.specLabel, { color: inkMuted }]}>{k}</Text>
                            <Text style={[s.specValue, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                              {String(v)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>

                    {/* ── 5. BRAND TRUST CARD & SAME BRAND PRODUCTS ── */}
                    <View style={s.trustCardsContainer}>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        style={[
                          s.trustCard,
                          {
                            backgroundColor: isDark ? '#1e293b' : '#ffffff',
                            borderColor: isDark ? '#334155' : '#e2e8f0',
                          },
                        ]}
                        onPress={() => {
                          setDetailModalProduct(null);
                          navigation.navigate('Products', { brand: brandName });
                        }}
                      >
                        <View style={s.trustCardLeft}>
                          <Text style={{ fontSize: 20 }}>✨</Text>
                          <View style={{ marginLeft: 10, flex: 1, marginRight: 8 }}>
                            <Text style={[s.trustCardTitle, { color: isDark ? '#ffffff' : '#0f172a' }]} numberOfLines={1}>
                              {brandName}
                            </Text>
                            <Text style={s.trustCardSubtitle} numberOfLines={2}>
                              Authorized Wholesale Distributor Partner
                            </Text>
                          </View>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Text style={{ fontSize: 11.5, fontWeight: '700', color: BRAND_ORANGE }}>
                            View All
                          </Text>
                          <Text style={s.trustCardChevron}>›</Text>
                        </View>
                      </TouchableOpacity>

                      {sameBrandProducts.length > 0 && (
                        <View style={{ marginTop: 14 }}>
                          <View
                            style={{
                              flexDirection: 'row',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              marginBottom: 8,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 13,
                                fontWeight: '800',
                                color: isDark ? '#ffffff' : '#0f172a',
                              }}
                            >
                              More from {brandName} ({sameBrandProducts.length + 1} items)
                            </Text>
                            <TouchableOpacity
                              onPress={() => {
                                setDetailModalProduct(null);
                                navigation.navigate('Products', { brand: brandName });
                              }}
                            >
                              <Text style={{ fontSize: 11.5, fontWeight: '700', color: BRAND_ORANGE }}>
                                View All ›
                              </Text>
                            </TouchableOpacity>
                          </View>

                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={{ gap: 10, paddingVertical: 2 }}
                          >
                            {sameBrandProducts.map((p) => {
                              const pUnitPrice = Number(p.price || 0);
                              const pMrp = Number(p.mrp || 0);
                              const pMeta = parseProductMetadata(p.description);
                              const pUnitSpec =
                                pMeta.specifications?.['Units per Case'] ||
                                pMeta.specifications?.['units_per_case'] ||
                                '24 Pcs';

                              return (
                                <TouchableOpacity
                                  key={p.id}
                                  activeOpacity={0.8}
                                  style={{
                                    width: 142,
                                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                                    borderRadius: 14,
                                    padding: 8,
                                    borderWidth: 1,
                                    borderColor: isDark ? '#1e293b' : '#e8edf5',
                                  }}
                                  onPress={() => setDetailModalProduct(p)}
                                >
                                  <View
                                    style={{
                                      backgroundColor: isDark ? '#162033' : '#f4f6fb',
                                      borderRadius: 10,
                                      height: 76,
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      marginBottom: 6,
                                    }}
                                  >
                                    <Image
                                      source={{ uri: p.image_url || DEFAULT_PRODUCT_IMAGE }}
                                      style={{
                                        width: '80%',
                                        height: '82%',
                                        resizeMode: 'contain',
                                      }}
                                    />
                                  </View>
                                  <Text
                                    style={{
                                      fontSize: 12,
                                      fontWeight: '700',
                                      color: isDark ? '#ffffff' : '#0f172a',
                                      lineHeight: 16,
                                    }}
                                    numberOfLines={2}
                                  >
                                    {p.name}
                                  </Text>
                                  <Text
                                    style={{
                                      fontSize: 10,
                                      color: '#64748b',
                                      marginTop: 2,
                                    }}
                                    numberOfLines={1}
                                  >
                                    1 Unit = {pUnitSpec}
                                  </Text>
                                  <View
                                    style={{
                                      flexDirection: 'row',
                                      alignItems: 'baseline',
                                      gap: 4,
                                      marginTop: 5,
                                    }}
                                  >
                                    <Text
                                      style={{
                                        fontSize: 13.5,
                                        fontWeight: '900',
                                        color: isDark ? '#ffffff' : '#0f172a',
                                      }}
                                    >
                                      ₹{pUnitPrice}
                                    </Text>
                                    {pMrp > pUnitPrice && (
                                      <Text
                                        style={{
                                          fontSize: 10,
                                          color: '#94a3b8',
                                          textDecorationLine: 'line-through',
                                        }}
                                      >
                                        ₹{pMrp}
                                      </Text>
                                    )}
                                  </View>
                                </TouchableOpacity>
                              );
                            })}
                          </ScrollView>
                        </View>
                      )}
                    </View>
                  </View>
                </ScrollView>

                {/* ── 6. STICKY BOTTOM DOCK (ProductsScreen Parity) ── */}
                <View
                  style={[
                    s.detailBottomDock,
                    isAndroid && { paddingBottom: Math.max(18, androidInsets.bottom + 12) },
                    {
                      backgroundColor: isDark ? '#0f172a' : '#ffffff',
                      borderTopColor: isDark ? '#1e293b' : '#e2e8f0',
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={[s.dockPriceBold, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                        ₹{dockTotal}
                      </Text>
                      {dockSavings > 0 && (
                        <View style={s.detailSaveBadge}>
                          <Text style={s.detailSaveBadgeText}>Save ₹{dockSavings}</Text>
                        </View>
                      )}
                    </View>
                    <Text style={s.dockTaxesText}>Inclusive of all taxes</Text>
                  </View>

                  <View style={{ alignItems: 'flex-end', justifyContent: 'center' }}>
                    {currentCartQty > 0 ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={[s.dockLiveStepper, { backgroundColor: actionGreen }]}>
                          <TouchableOpacity
                            style={s.dockLiveStepperBtn}
                            onPress={() => onUpdateQuantity?.(activeVariant.id, -1)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Text style={s.dockLiveStepperSymbol}>−</Text>
                          </TouchableOpacity>
                          <Text style={s.dockLiveStepperQty}>{currentCartQty}</Text>
                          <TouchableOpacity
                            style={s.dockLiveStepperBtn}
                            disabled={currentCartQty >= (activeVariant.stock || 999999)}
                            onPress={() => onUpdateQuantity?.(activeVariant.id, 1)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Text style={s.dockLiveStepperSymbol}>+</Text>
                          </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                          activeOpacity={0.85}
                          style={s.dockDoneChip}
                          onPress={() => setDetailModalProduct(null)}
                        >
                          <Text style={s.dockDoneChipText}>Done</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity
                        activeOpacity={0.85}
                        disabled={!inStock}
                        style={[
                          s.dockAddToCartBtn,
                          { backgroundColor: actionGreen },
                          !inStock && { backgroundColor: '#94a3b8' },
                        ]}
                        onPress={() => {
                          if (onAddToCart) {
                            onAddToCart(activeVariant, 1, null);
                          }
                        }}
                      >
                        <Text style={s.dockAddToCartBtnText}>
                          {inStock ? 'Add to Cart' : 'Out of Stock'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </View>
            );
          })()}
        </View>
      </Modal>
    </View>
  );
};

// ─── Styles ─────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root: { flex: 1 },
  animRoot: { flex: 1 },
  scrollView: { flex: 1 },
  scrollContent: { padding: 14, gap: 12 },

  // Executive Cart Overview Pod
  overviewPod: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 13,
    gap: 10,
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  overviewTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  overviewLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  overviewIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overviewTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  overviewSub: {
    fontSize: 11,
    marginTop: 1,
  },
  addMorePill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  addMorePillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  overviewSavingStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  overviewSavingText: {
    fontSize: 11.5,
    fontWeight: '700',
    flex: 1,
  },

  // Awaiting Verification Banner
  awaitingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderLeftColor: '#f59e0b',
  },
  awaitingBannerTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  awaitingBannerDesc: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 2,
  },
  awaitingCheckBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: '#ea580c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  awaitingCheckBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },

  // Offer Banner
  offerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  offerBannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  offerBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 1,
  },
  offerBannerTag: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  offerSaveBadge: {
    backgroundColor: '#d1fae5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  offerSaveBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#047857',
  },
  offerBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 17,
  },
  offerBannerDesc: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },

  // Frosted Liquid-Glass Cart Item Card
  card: {
    borderRadius: 20,
    borderWidth: 1.2,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  cardSpecular: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1.5,
  },
  cardTop: {
    flexDirection: 'row',
    padding: 13,
    gap: 12,
    alignItems: 'flex-start',
  },
  imgStage: {
    borderRadius: 14,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  imgContent: {
    width: '100%',
    height: '100%',
  },
  imgFallbackInner: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imgFallbackLabel: {
    fontSize: 9,
    fontWeight: '800',
    marginTop: 2,
  },
  imgOfferTag: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: '#ea580c',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  imgOfferTagText: {
    color: '#ffffff',
    fontSize: 8.5,
    fontWeight: '900',
  },
  cardInfo: {
    flex: 1,
  },
  cardBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5,
    gap: 6,
  },
  brandTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
  },
  brandTagText: {
    fontSize: 9.5,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  inlineStockText: {
    fontSize: 10,
    fontWeight: '700',
  },
  removeIconBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1,
  },
  removeIconBtnText: {
    color: '#dc2626',
    fontSize: 10,
    fontWeight: '700',
  },
  cardTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    lineHeight: 19,
    marginBottom: 6,
  },
  cardMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  metaChip: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  metaChipText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  mrpInlineStrike: {
    fontSize: 10.5,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
    fontWeight: '600',
  },

  // Slab Tiers inside Cart Card
  slabSection: {
    marginHorizontal: 12,
    marginBottom: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  slabTopHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  slabHeader: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  slabViewCardLink: {
    fontSize: 11,
    fontWeight: '800',
  },
  slabPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  slabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  slabCheck: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '900',
    marginRight: 4,
  },
  slabPillText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  slabActiveBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  slabActiveRule: {
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
  },
  slabActiveSaveBadge: {
    backgroundColor: '#d1fae5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  slabActiveSaveText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#047857',
  },
  slabNextBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
    gap: 8,
  },
  slabNextText: {
    fontSize: 11,
    flex: 1,
    fontWeight: '500',
  },
  slabNextBtn: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 7,
  },
  slabNextBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },

  // Footer Row & Quick +/- Adjust Bar (-100, -10, -5 | +5, +10, +100)
  cardFooterWrap: {
    paddingHorizontal: 13,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: 1,
    gap: 9,
  },
  cardFooterPrimaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    overflow: 'hidden',
  },
  stepBtn: {
    width: 34,
    height: 33,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
  },
  stepVal: {
    minWidth: 34,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  stepValText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '900',
  },
  priceRight: {
    alignItems: 'flex-end',
  },
  priceStrike: {
    fontSize: 11,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
    fontWeight: '600',
  },
  priceTotal: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  quickAdjustBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 5,
    gap: 6,
  },
  quickGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  quickDivider: {
    width: 1,
    height: 20,
  },
  quickAdjustPill: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickAdjustText: {
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },

  // Sticky Checkout Dock
  checkoutBar: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 116 : 104,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 20,
    borderWidth: 1.2,
    gap: 12,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 12,
    zIndex: 40,
  },
  checkoutInfo: {
    minWidth: 92,
  },
  checkoutLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  checkoutTotal: {
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  checkoutSaved: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0c831f',
  },
  checkoutBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    gap: 8,
  },
  checkoutBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '900',
  },
  checkoutBtnSub: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
  checkoutBtnArrowCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkoutBtnArrow: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
  },

  // Empty Cart
  emptyRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 90,
  },
  emptyGlassCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 24,
    borderWidth: 1.2,
    padding: 28,
    alignItems: 'center',
    shadowColor: '#0f172a',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  emptyIconOrb: {
    width: 94,
    height: 94,
    borderRadius: 28,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 8,
  },
  emptySub: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 22,
  },
  emptyCtaBtn: {
    width: '100%',
    height: 48,
    borderRadius: 14,
    backgroundColor: '#004b93',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCtaText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },

  // ── ProductsScreen-Parity Product Details Modal Styles ──
  detailModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    justifyContent: 'flex-end',
  },
  detailModalContainer: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    overflow: 'hidden',
  },
  detailTopChrome: {
    paddingTop: 10,
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  detailGrabber: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(148, 163, 184, 0.45)',
    alignSelf: 'center',
    marginBottom: 8,
  },
  detailChromeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailLiveStockChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
  },
  detailStockDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  detailLiveStockText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  modalCircularCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCircularCloseText: {
    fontSize: 14,
    fontWeight: '900',
  },
  detailHeroStageWrapper: {
    padding: 14,
    paddingBottom: 10,
  },
  modalHeroImageCard: {
    height: 225,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    position: 'relative',
    overflow: 'hidden',
  },
  detailHeroDiscountPill: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: '#ea580c',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    zIndex: 2,
  },
  detailHeroDiscountText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  detailHeroSlabsPill: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    zIndex: 2,
  },
  detailHeroSlabsText: {
    color: '#c2410c',
    fontSize: 11,
    fontWeight: '800',
  },
  modalHeroImage: {
    width: '100%',
    height: '100%',
  },
  detailOutOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailOutText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
  },
  thumbnailWrapper: {
    gap: 8,
    paddingTop: 10,
  },
  thumbnailBox: {
    width: 60,
    height: 60,
    borderRadius: 12,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnailImage: {
    width: '100%',
    height: 38,
  },
  thumbnailMrpTag: {
    fontSize: 9,
    fontWeight: '800',
    marginTop: 2,
  },
  detailInfoSectionCard: {
    marginHorizontal: 14,
    marginTop: 4,
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
  },
  modalCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  modalBrandBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  modalBrandBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  modalCategoryDot: {
    color: '#94a3b8',
    fontSize: 12,
  },
  modalCategoryName: {
    fontSize: 12,
    fontWeight: '600',
  },
  detailVerifiedBadge: {
    marginLeft: 'auto',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  detailVerifiedText: {
    color: '#047857',
    fontSize: 10.5,
    fontWeight: '800',
  },
  modalProductTitle: {
    fontSize: 18,
    fontWeight: '900',
    lineHeight: 24,
    marginBottom: 6,
  },
  modalDescriptionText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  detailSubLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  modalVariantPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modalVariantPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  modalVariantPillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  modalVariantDotFilled: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  modalPricingCard: {
    marginTop: 14,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalPricingLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  modalPriceBold: {
    fontSize: 22,
    fontWeight: '900',
  },
  modalMrpPieceText: {
    fontSize: 12,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
    fontWeight: '600',
  },
  detailSaveBadge: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  detailSaveBadgeText: {
    color: '#166534',
    fontSize: 10.5,
    fontWeight: '800',
  },
  modalStockValue: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  detailHighlightsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  detailHighlightTile: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  detailHighlightLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#64748b',
  },
  detailHighlightVal: {
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 1,
  },
  bulkSlabTicketBox: {
    marginTop: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    backgroundColor: '#fffaf5',
    padding: 12,
  },
  bulkSlabTicketHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  bulkSlabTicketHeaderText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#c2410c',
    letterSpacing: 0.6,
  },
  slabTicketRow: {
    paddingVertical: 8,
  },
  slabTicketBorderBottom: {
    borderBottomWidth: 1,
    borderBottomColor: '#fed7aa',
  },
  slabTicketRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  slabTicketBuyQty: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  slabTicketDiscountBadge: {
    backgroundColor: '#ffedd5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  slabTicketDiscountBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#c2410c',
  },
  slabTicketValidityText: {
    fontSize: 10.5,
    color: '#64748b',
    marginBottom: 6,
  },
  slabTicketRowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 4,
  },
  slabTicketPricePrefix: {
    fontSize: 11.5,
    color: '#64748b',
    fontWeight: '600',
  },
  slabTicketTotalBefore: {
    fontSize: 12,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
    fontWeight: '600',
  },
  slabTicketTotalAfter: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0f172a',
  },
  slabActiveStepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#86efac',
    overflow: 'hidden',
  },
  slabStepperBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slabStepperBtnMinusText: {
    color: '#0c831f',
    fontSize: 16,
    fontWeight: '900',
  },
  slabStepperQtyBox: {
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  slabStepperQtyNum: {
    fontSize: 12,
    fontWeight: '900',
    color: '#0c831f',
  },
  slabStepperQtyLabel: {
    fontSize: 7.5,
    fontWeight: '800',
    color: '#15803d',
  },
  slabStepperBtnPlus: {
    backgroundColor: '#0c831f',
  },
  slabStepperBtnPlusText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
  },
  slabLockedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  slabLockedIcon: { fontSize: 11 },
  slabLockedBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  slabTicketAddBtn: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  slabTicketAddBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800',
  },
  slabLockedRowNotice: {
    fontSize: 10.5,
    color: '#9a3412',
    fontWeight: '600',
    marginTop: 6,
  },
  specificationsSection: {
    marginTop: 16,
  },
  specificationsHeading: {
    fontSize: 14.5,
    fontWeight: '800',
    marginBottom: 8,
  },
  specificationsCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  specificationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  specLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  specValue: {
    fontSize: 12.5,
    fontWeight: '800',
    textAlign: 'right',
    flex: 1,
  },
  trustCardsContainer: {
    marginTop: 16,
  },
  trustCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  trustCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  trustCardTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  trustCardSubtitle: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  trustCardChevron: {
    fontSize: 18,
    color: '#f0641c',
    fontWeight: '800',
  },
  detailBottomDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 11,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  dockPriceBold: {
    fontSize: 20,
    fontWeight: '900',
  },
  dockTaxesText: {
    fontSize: 10.5,
    color: '#64748b',
    marginTop: 1,
  },
  dockLiveStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 11,
    overflow: 'hidden',
  },
  dockLiveStepperBtn: {
    width: 34,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockLiveStepperSymbol: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '900',
  },
  dockLiveStepperQty: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    minWidth: 26,
    textAlign: 'center',
  },
  dockDoneChip: {
    backgroundColor: '#004b93',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  dockDoneChipText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  dockAddToCartBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 11,
  },
  dockAddToCartBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '900',
  },
});
