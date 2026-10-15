import React, { useMemo, useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Image,
  Animated,
  Dimensions,
  Platform,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import {
  formatCurrency,
  parseProductMetadata,
  deriveBrand,
  isCustomerPremium,
  isOfferEligibleForUser,
  isOfferPremiumOnly,
  isSlabActive,
} from '@ashirwad/utils';
import { productsApi, offersApi } from '@ashirwad/api';
import { OrderItem, Product, ProductSlab } from '@ashirwad/types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface CartScreenProps {
  navigation: any;
  items?: OrderItem[];
  onUpdateQuantity?: (productId: string, delta: number) => void;
  onSetQuantity?: (productId: string, targetQty: number) => void;
  onRemoveItem?: (productId: string) => void;
  onClearCart?: () => void;
}

// ─── Business Logic (Unchanged) ─────────────────────────────────────────────

function calculateAdminOfferSavings(offer: any, items: any[], subtotal: number, isUserPremium?: boolean) {
  if (!offer || subtotal <= 0) return { savings: 0, eligibleCount: 0 };
  // Premium-only offers strictly cannot be applied to standard accounts!
  if (isOfferPremiumOnly(offer) && !isUserPremium) {
    return { savings: 0, eligibleCount: 0 };
  }
  const minAmount = Number(offer.minimum_amount ?? offer.minimumAmount ?? 0);
  if (subtotal < minAmount) return { savings: 0, eligibleCount: 0 };

  const targetProductId = offer.product_id || offer.productId || null;

  // Rule: Admin offers will work on those products, those do not have slab offer
  const eligibleItems = items.filter((item) => {
    if (targetProductId && String(item.product_id) !== String(targetProductId)) {
      return false;
    }
    // If the product has an active slab offer, exclude it!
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
  if (key.includes('pepsi')) return { accent: '#0ea5e9', icon: '🥤' };
  if (key.includes('dew')) return { accent: '#22c55e', icon: '⚡' };
  if (key.includes('lay')) return { accent: '#f59e0b', icon: '🥔' };
  if (key.includes('cheetos')) return { accent: '#f97316', icon: '🐆' };
  if (key.includes('doritos')) return { accent: '#ef4444', icon: '🔺' };
  if (key.includes('kurkure')) return { accent: '#ea580c', icon: '🌶️' };
  if (key.includes('sting')) return { accent: '#dc2626', icon: '⚡' };
  if (key.includes('gatorade')) return { accent: '#f97316', icon: '🏃' };
  if (key.includes('aquafina')) return { accent: '#06b6d4', icon: '💧' };
  if (key.includes('tropicana') || key.includes('slice') || key.includes('mango')) return { accent: '#f59e0b', icon: '🥭' };
  if (key.includes('7up') || key.includes('seven') || key.includes('nimbooz')) return { accent: '#16a34a', icon: '🍋' };
  if (key.includes('quaker')) return { accent: '#64748b', icon: '🌾' };
  if (key.includes('coffee') || key.includes('owl')) return { accent: '#7c3aed', icon: '☕' };
  return { accent: '#64748b', icon: '📦' };
}

// Bulk slabs are fetched dynamically from the database table ('produt slab' / 'product_slabs')
const DEFAULT_SLABS: ProductSlab[] = [];

// ─── Product Image Component ────────────────────────────────────────────────

const CartItemImage: React.FC<{
  imageUrl?: string | null;
  productName: string;
  accent: string;
  icon: string;
  size?: number;
}> = ({ imageUrl, productName, accent, icon, size = 72 }) => {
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

  if (!sanitizedUri || hasError) {
    return (
      <View style={[s.imgFallback, { width: size, height: size, backgroundColor: accent + '18' }]}>
        <Text style={{ fontSize: Math.floor(size * 0.35) }}>{icon}</Text>
        <Text style={[s.imgFallbackLabel, { color: accent }]} numberOfLines={1}>
          {productName.slice(0, 4).toUpperCase()}
        </Text>
      </View>
    );
  }

  return (
    <View style={[s.imgBox, { width: size, height: size }]}>
      <Image
        source={{ uri: sanitizedUri }}
        style={s.imgContent}
        resizeMode="contain"
        onError={() => setHasError(true)}
      />
    </View>
  );
};

// ─── Main Cart Screen Component ─────────────────────────────────────────────

export const CartScreen: React.FC<CartScreenProps> = ({
  navigation,
  items = [],
  onUpdateQuantity,
  onSetQuantity,
  onRemoveItem,
  onClearCart,
}) => {
  const { theme, isDark } = useTheme();
  const { user } = useAuth();
  const scrollRef = useRef<any>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // Live database product cache for real images and slabs
  const [dbProducts, setDbProducts] = useState<Product[]>([]);
  // Live admin offers from Supabase database
  const [adminOffers, setAdminOffers] = useState<any[]>([]);

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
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

  // Dynamically resolve each cart item with its DB image & slab discounts
  const resolvedItems = useMemo(() => {
    return items.map((item) => {
      const qty = Number(item.quantity || 0);
      const price = Number(item.base_price || item.unit_price || 0);
      const rawTotal = price * qty;

      // Find matching product in live Supabase DB
      const matchedDbProduct = dbProducts.find(
        (p) =>
          p.id === item.product_id ||
          p.name.toLowerCase() === (item.product_name || '').toLowerCase() ||
          (item.product_name && p.name.toLowerCase().includes(item.product_name.toLowerCase()))
      );

      // Resolve best image URL (prefer DB base64/URL over placeholder)
      const imageUrl =
        (matchedDbProduct && matchedDbProduct.image_url && matchedDbProduct.image_url.trim()) ||
        (item.image_url && item.image_url.trim()) ||
        null;

      // Resolve slabs: strictly database slabs for this product (no dummy fallback)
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

      return {
        ...item,
        image_url: imageUrl,
        price,
        mrp,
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

  // Eligible Admin Offers (strictly filters out premium offers for standard users)
  const eligibleAdminOffers = useMemo(() => {
    return adminOffers.filter((off) => isOfferEligibleForUser(off, effectiveUser));
  }, [adminOffers, effectiveUser]);

  // Best Admin Offer (strictly on products that do not have an active slab offer)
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
  const grandTotal = Math.max(0, slabAdjustedSubtotal - adminOfferSavings);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, []);


  // ─── Theme Colors ─────────────────────────────────────────────────────────
  const colors = {
    bg: isDark ? '#070d1a' : '#f1f3f8',
    card: isDark ? '#111827' : '#ffffff',
    cardBorder: isDark ? '#1e293b' : '#e5e7eb',
    textPrimary: isDark ? '#f1f5f9' : '#0f172a',
    textSecondary: isDark ? '#94a3b8' : '#64748b',
    textMuted: isDark ? '#64748b' : '#94a3b8',
    accent: '#ff671f',
    accentLight: '#ff671f15',
    success: '#10b981',
    successLight: '#10b98118',
    blue: '#3b82f6',
    blueLight: '#3b82f615',
    divider: isDark ? '#1e293b' : '#f1f5f9',
  };

  // ─── Empty Cart State ─────────────────────────────────────────────────────
  if (items.length === 0) {
    return (
      <View style={[s.emptyRoot, { backgroundColor: colors.bg }]}>
        <Animated.View style={[s.emptyContent, { opacity: fadeAnim }]}>
          <View style={s.emptyIconWrap}>
            <Text style={{ fontSize: 56 }}>🛒</Text>
          </View>
          <Text style={[s.emptyTitle, { color: colors.textPrimary }]}>
            Your cart is empty
          </Text>
          <Text style={[s.emptySub, { color: colors.textSecondary }]}>
            Browse our catalog and add products to get started with bulk wholesale pricing.
          </Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('Products')}
            style={s.emptyBtn}
            activeOpacity={0.85}
          >
            <Text style={s.emptyBtnText}>Browse Catalog</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    );
  }

  // ─── Main Cart View ───────────────────────────────────────────────────────
  return (
    <View style={[s.root, { backgroundColor: colors.bg }]}>
      <Animated.View style={[s.animRoot, { opacity: fadeAnim }]}>
        <ScrollView
          ref={scrollRef}
          style={s.scrollView}
          contentContainerStyle={s.scrollContent}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled={true}
          scrollEventThrottle={16}
          decelerationRate="normal"
          keyboardShouldPersistTaps="handled"
          overScrollMode="always"
        >

          {/* ── Active Admin Offer Banner ── */}
          {bestAdminOffer && (
            <View style={s.offerBanner}>
              <View style={s.offerBannerIcon}>
                <Text style={{ fontSize: 16 }}>👑</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={s.offerBannerRow}>
                  <Text style={s.offerBannerTag}>PROMO ACTIVE</Text>
                  {bestAdminOffer.savings > 0 && (
                    <View style={s.offerSaveBadge}>
                      <Text style={s.offerSaveBadgeText}>
                        −{formatCurrency(bestAdminOffer.savings)}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={s.offerBannerTitle}>
                  {bestAdminOffer.offer.title} —{' '}
                  {bestAdminOffer.offer.discount_type === 'percent'
                    ? `${bestAdminOffer.offer.discount_value}% OFF`
                    : `₹${bestAdminOffer.offer.discount_value} OFF`}
                </Text>
                <Text style={s.offerBannerDesc}>
                  {bestAdminOffer.savings > 0
                    ? `Applied on ${bestAdminOffer.eligibleCount} eligible ${bestAdminOffer.eligibleCount === 1 ? 'item' : 'items'}`
                    : 'Applies to products without active bulk slab discounts'}
                </Text>
              </View>
            </View>
          )}

          {/* ── Cart Items ── */}
          {resolvedItems.map((item, index) => {
            const unitsPerCase =
              item.meta.specifications?.['Units per Case'] ||
              item.meta.specifications?.['units_per_case'] ||
              null;

            return (
              <View
                key={item.product_id}
                style={[
                  s.card,
                  {
                    backgroundColor: colors.card,
                    borderColor: item.hasActiveSlab ? colors.blue + '40' : colors.cardBorder,
                  },
                ]}
              >
                {/* Active Slab Indicator */}
                {item.hasActiveSlab && <View style={s.cardStrip} />}

                {/* Card Top: Image + Info */}
                <View style={s.cardTop}>
                  <CartItemImage
                    imageUrl={item.image_url}
                    productName={item.product_name}
                    accent={item.brandAccent.accent}
                    icon={item.brandAccent.icon}
                    size={68}
                  />
                  <View style={s.cardInfo}>
                    <View style={s.cardBrandRow}>
                      <View style={[s.brandTag, { backgroundColor: item.brandAccent.accent + '15' }]}>
                        <Text style={{ fontSize: 9 }}>{item.brandAccent.icon}</Text>
                        <Text style={[s.brandTagText, { color: item.brandAccent.accent }]}>
                          {item.brandName}
                        </Text>
                      </View>
                      <View style={s.stockDot}>
                        <View style={s.stockDotInner} />
                        <Text style={s.stockDotText}>In Stock</Text>
                      </View>
                    </View>
                    <Text style={[s.cardTitle, { color: colors.textPrimary }]} numberOfLines={2}>
                      {item.product_name}
                    </Text>
                    <View style={s.cardMeta}>
                      {unitsPerCase && (
                        <Text style={[s.cardMetaText, { color: colors.textMuted }]}>
                          📦 {unitsPerCase}
                        </Text>
                      )}
                      {item.mrp > 0 && (
                        <Text style={[s.cardMetaText, { color: colors.textMuted }]}>
                          MRP ₹{item.mrp.toFixed(0)}
                        </Text>
                      )}
                      <Text style={[s.cardRate, { color: colors.textPrimary }]}>
                        {formatCurrency(item.price)}/case
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Pricing Row */}
                <View style={[s.priceRow, { borderTopColor: colors.divider }]}>
                  <Text style={[s.priceCalc, { color: colors.textSecondary }]}>
                    {formatCurrency(item.price)} × {item.quantity}
                  </Text>
                  <View style={s.priceRight}>
                    <Text style={[s.priceTotal, { color: colors.textPrimary }]}>
                      {formatCurrency(item.hasActiveSlab ? item.totalAfter : item.rawTotal)}
                    </Text>
                    {item.hasActiveSlab && (
                      <View style={s.priceSaveRow}>
                        <Text style={s.priceStrike}>{formatCurrency(item.rawTotal)}</Text>
                        <View style={s.priceSaveBadge}>
                          <Text style={s.priceSaveText}>−{item.savingsPct}%</Text>
                        </View>
                      </View>
                    )}
                  </View>
                </View>

                {/* Slab Tiers (Only if product has valid database slabs) */}
                {item.allSlabs && item.allSlabs.length > 0 && (
                  <View style={[s.slabSection, { backgroundColor: isDark ? '#0f172a' : '#f8fafc' }]}>
                    <Text style={[s.slabHeader, { color: colors.textSecondary }]}>
                      Bulk Pricing Tiers
                    </Text>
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
                                ? s.slabPillActive
                                : [s.slabPillInactive, { borderColor: colors.cardBorder }],
                            ]}
                            activeOpacity={0.7}
                          >
                            {isActive && <Text style={s.slabCheck}>✓</Text>}
                            <Text style={isActive ? s.slabPillTextActive : [s.slabPillTextInactive, { color: colors.textSecondary }]}>
                              {tierLabel} → {tierDiscount} off
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {/* Active Slab Summary */}
                    {item.hasActiveSlab && (
                      <View style={s.slabActive}>
                        <Text style={s.slabActiveRule}>🎯 {item.slabRule}</Text>
                        <View style={s.slabActiveSaveBadge}>
                          <Text style={s.slabActiveSaveText}>
                            Saved {formatCurrency(item.slabDiscount)}
                          </Text>
                        </View>
                      </View>
                    )}

                    {/* Next Slab Nudge */}
                    {item.nextSlab && (
                      <View style={s.slabNext}>
                        <Text style={s.slabNextText}>
                          Add{' '}
                          <Text style={{ fontWeight: '700', color: '#059669' }}>
                            {item.qtyNeededForNext} more
                          </Text>{' '}
                          for{' '}
                          <Text style={{ fontWeight: '700' }}>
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
                          activeOpacity={0.8}
                        >
                          <Text style={s.slabNextBtnText}>+{item.qtyNeededForNext}</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                )}

                {/* Quantity Controls */}
                <View style={[s.actions, { borderTopColor: colors.divider }]}>
                  <View style={s.stepperWrap}>
                    <View style={[s.stepper, { borderColor: colors.cardBorder }]}>
                      <TouchableOpacity
                        onPress={() => onUpdateQuantity && onUpdateQuantity(item.product_id, -1)}
                        style={s.stepBtn}
                        activeOpacity={0.7}
                      >
                        <Text style={[s.stepBtnText, { color: colors.accent }]}>−</Text>
                      </TouchableOpacity>
                      <View style={[s.stepVal, { borderColor: colors.divider }]}>
                        <Text style={[s.stepValText, { color: colors.textPrimary }]}>
                          {item.quantity}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => onUpdateQuantity && onUpdateQuantity(item.product_id, 1)}
                        style={s.stepBtn}
                        activeOpacity={0.7}
                      >
                        <Text style={[s.stepBtnText, { color: colors.accent }]}>+</Text>
                      </TouchableOpacity>
                    </View>

                    {/* Quick Add */}
                    {[5, 10, 25].map((bump) => (
                      <TouchableOpacity
                        key={bump}
                        onPress={() => onUpdateQuantity && onUpdateQuantity(item.product_id, bump)}
                        style={[s.quickPill, { backgroundColor: colors.accentLight, borderColor: colors.accent + '30' }]}
                        activeOpacity={0.75}
                      >
                        <Text style={[s.quickPillText, { color: colors.accent }]}>+{bump}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <TouchableOpacity
                    onPress={() => onRemoveItem && onRemoveItem(item.product_id)}
                    style={s.removeBtn}
                    activeOpacity={0.7}
                  >
                    <Text style={s.removeBtnText}>Remove</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}

          {/* ── Order Summary ── */}
          <View style={[s.summaryCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <Text style={[s.summaryTitle, { color: colors.textPrimary }]}>Order Summary</Text>

            <View style={s.summaryRow}>
              <Text style={[s.summaryLabel, { color: colors.textSecondary }]}>Subtotal ({totalItemCount} units)</Text>
              <Text style={[s.summaryValue, { color: colors.textPrimary }]}>{formatCurrency(rawSubtotal)}</Text>
            </View>

            {totalSlabSavings > 0 && (
              <View style={s.summaryRow}>
                <Text style={[s.summaryLabel, { color: colors.success }]}>Slab Discounts</Text>
                <Text style={[s.summaryValue, { color: colors.success }]}>−{formatCurrency(totalSlabSavings)}</Text>
              </View>
            )}

            {adminOfferSavings > 0 && (
              <View style={s.summaryRow}>
                <Text style={[s.summaryLabel, { color: colors.success }]}>Promo Savings</Text>
                <Text style={[s.summaryValue, { color: colors.success }]}>−{formatCurrency(adminOfferSavings)}</Text>
              </View>
            )}

            <View style={[s.summaryDivider, { borderTopColor: colors.divider }]} />

            <View style={s.summaryRow}>
              <Text style={[s.summaryTotalLabel, { color: colors.textPrimary }]}>Total</Text>
              <Text style={[s.summaryTotalValue, { color: colors.accent }]}>{formatCurrency(grandTotal)}</Text>
            </View>

            {(totalSlabSavings + adminOfferSavings) > 0 && (
              <View style={s.summarySavedRow}>
                <Text style={s.summarySavedText}>
                  You're saving {formatCurrency(totalSlabSavings + adminOfferSavings)} on this order
                </Text>
              </View>
            )}
          </View>

          <View style={{ height: 120 }} />
        </ScrollView>
      </Animated.View>

      {/* ── Sticky Checkout Bar ── */}
      <View style={[s.checkoutBar, { backgroundColor: colors.card, borderTopColor: colors.divider }]}>
        <View style={s.checkoutInfo}>
          <Text style={[s.checkoutLabel, { color: colors.textSecondary }]}>Total</Text>
          <Text style={[s.checkoutTotal, { color: colors.accent }]}>{formatCurrency(grandTotal)}</Text>
          {(totalSlabSavings + adminOfferSavings) > 0 && (
            <Text style={[s.checkoutSaved, { color: colors.success }]}>
              Saved {formatCurrency(totalSlabSavings + adminOfferSavings)}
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
                discountTotal: totalSlabSavings + adminOfferSavings,
                slabSavings: totalSlabSavings,
                adminOfferSavings,
                shippingFee: 0,
              },
            })
          }
          style={s.checkoutBtn}
          activeOpacity={0.85}
        >
          <Text style={s.checkoutBtnText}>Checkout</Text>
          <Text style={s.checkoutBtnArrow}>→</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

// ─── Styles ─────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  // Root
  root: { flex: 1 },
  animRoot: { flex: 1 },
  scrollView: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 220 },

  // Header
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerSub: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 2,
  },
  clearBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: '#fef2f2',
  },
  clearBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#ef4444',
  },

  // Offer Banner
  offerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    marginBottom: 16,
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
    fontSize: 9,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.8,
  },
  offerSaveBadge: {
    backgroundColor: '#d1fae5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  offerSaveBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#059669',
  },
  offerBannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#064e3b',
    lineHeight: 17,
  },
  offerBannerDesc: {
    fontSize: 10.5,
    color: '#047857',
    fontWeight: '500',
    marginTop: 1,
  },

  // Card
  card: {
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardStrip: {
    height: 3,
    backgroundColor: '#3b82f6',
  },
  cardTop: {
    flexDirection: 'row',
    padding: 14,
    gap: 12,
    alignItems: 'flex-start',
  },

  // Image
  imgBox: {
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imgContent: {
    width: '100%',
    height: '100%',
  },
  imgFallback: {
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imgFallbackLabel: {
    fontSize: 9,
    fontWeight: '800',
    marginTop: 2,
    letterSpacing: 0.5,
  },

  // Card Info
  cardInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  cardBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  brandTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  brandTagText: {
    fontSize: 9.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  stockDot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  stockDotInner: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#10b981',
  },
  stockDotText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#10b981',
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 19,
    marginBottom: 4,
  },
  cardMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  cardMetaText: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  cardRate: {
    fontSize: 11,
    fontWeight: '700',
  },

  // Price Row
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  priceCalc: {
    fontSize: 12,
    fontWeight: '500',
  },
  priceRight: {
    alignItems: 'flex-end',
  },
  priceTotal: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  priceSaveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  priceStrike: {
    fontSize: 11,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
    fontWeight: '500',
  },
  priceSaveBadge: {
    backgroundColor: '#d1fae5',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  priceSaveText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#059669',
  },

  // Slab Section
  slabSection: {
    marginHorizontal: 10,
    marginTop: 2,
    marginBottom: 6,
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  slabHeader: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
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
    borderRadius: 6,
  },
  slabPillActive: {
    backgroundColor: '#3b82f6',
  },
  slabPillInactive: {
    backgroundColor: 'transparent',
    borderWidth: 1,
  },
  slabCheck: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    marginRight: 3,
  },
  slabPillTextActive: {
    color: '#ffffff',
    fontSize: 10.5,
    fontWeight: '700',
  },
  slabPillTextInactive: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  slabActive: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  slabActiveRule: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1d4ed8',
  },
  slabActiveSaveBadge: {
    backgroundColor: '#d1fae5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  slabActiveSaveText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#059669',
  },
  slabNext: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 8,
  },
  slabNextText: {
    fontSize: 10.5,
    color: '#064e3b',
    flex: 1,
    fontWeight: '500',
  },
  slabNextBtn: {
    backgroundColor: '#10b981',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  slabNextBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },

  // Actions
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  stepperWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    overflow: 'hidden',
  },
  stepBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 18,
    fontWeight: '700',
  },
  stepVal: {
    minWidth: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingVertical: 6,
  },
  stepValText: {
    fontSize: 13,
    fontWeight: '800',
  },
  quickPill: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  quickPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  removeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#fef2f2',
  },
  removeBtnText: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '600',
  },

  // Order Summary Card
  summaryCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    marginTop: 4,
  },
  summaryTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '600',
  },
  summaryDivider: {
    borderTopWidth: 1,
    marginVertical: 8,
  },
  summaryTotalLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  summaryTotalValue: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  summarySavedRow: {
    backgroundColor: '#ecfdf5',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 8,
    alignItems: 'center',
  },
  summarySavedText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#059669',
  },

  // Checkout Bar - Elevated Above the Glassmorphic Bottom Nav Pod
  checkoutBar: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 120 : 108,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 12,
    zIndex: 40,
  },
  checkoutInfo: {},
  checkoutLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  checkoutTotal: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  checkoutSaved: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  checkoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ff671f',
    paddingVertical: 13,
    paddingHorizontal: 24,
    borderRadius: 12,
    shadowColor: '#ff671f',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  checkoutBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  checkoutBtnArrow: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },

  // Empty State
  emptyRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
  },
  emptyContent: {
    alignItems: 'center',
  },
  emptyIconWrap: {
    width: 100,
    height: 100,
    borderRadius: 28,
    backgroundColor: '#fff7ed',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 300,
  },
  emptyBtn: {
    marginTop: 24,
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 12,
    backgroundColor: '#ff671f',
  },
  emptyBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
