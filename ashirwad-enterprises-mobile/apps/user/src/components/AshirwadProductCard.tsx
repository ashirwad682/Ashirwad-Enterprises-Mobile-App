import React from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet, Platform } from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { isSlabActive } from '@ashirwad/utils';
import { OrderItem, Product, ProductSlab } from '@ashirwad/types';
import {
  BRAND_ORANGE,
  BRAND_ORANGE_LIGHT,
  DEFAULT_PRODUCT_IMAGE,
  ProductGroup,
  getEffectiveTiers,
  getCleanProductDescription,
} from '../utils/productCardUtils';

export interface AshirwadProductCardProps {
  group: ProductGroup;
  cardWidth: number;
  cartItems?: OrderItem[];
  compactMode?: boolean;
  highContrast?: boolean;
  onSelectVariant?: (groupKey: string, variantId: string) => void;
  onOpenDetail?: (product: Product) => void;
  onOpenSlabs?: (product: Product) => void;
  onAddToCart?: (product: Product, quantity: number, slab?: ProductSlab | null) => void;
  onUpdateQuantity?: (productId: string, delta: number) => void;
  /** Optional reorder indicator displayed subtly on Reorder cards */
  reorderCountLabel?: string;
}

export const AshirwadProductCard: React.FC<AshirwadProductCardProps> = ({
  group,
  cardWidth,
  cartItems = [],
  compactMode = false,
  highContrast = false,
  onSelectVariant,
  onOpenDetail,
  onOpenSlabs,
  onAddToCart,
  onUpdateQuantity,
  reorderCountLabel,
}) => {
  const { theme, isDark } = useTheme();
  const activeProduct = group.activeVariant;
  const inStock = Number(activeProduct.stock || 0) > 0;
  const unitPrice = Number(activeProduct.price || 0);
  const mrp = Number(activeProduct.mrp || 0);

  const cartItem = cartItems.find((c) => c.product_id === activeProduct.id);
  const quantityInCart = cartItem ? cartItem.quantity : 0;

  const tiers = getEffectiveTiers(activeProduct);
  const wholesaleSlabTiers = tiers.filter((t) => t.packCount > 1);
  const anyVariantHasSlabs = group.variants.some((v) => {
    const vTiers = getEffectiveTiers(v);
    return vTiers.filter((t) => t.packCount > 1).length > 0;
  });
  const hasSlabs = wholesaleSlabTiers.length > 0 || anyVariantHasSlabs;
  const optionsCount =
    wholesaleSlabTiers.length > 0
      ? wholesaleSlabTiers.length
      : group.variants.reduce(
          (acc, v) => acc + getEffectiveTiers(v).filter((t) => t.packCount > 1).length,
          0
        );
  const hasMultipleOptions = optionsCount > 0;

  const productDesc = getCleanProductDescription(activeProduct, group.category, group.name);

  const BLINKIT_GREEN = '#0c831f';
  const actionGreen = isDark ? '#22c55e' : BLINKIT_GREEN;
  const isTightAndroidCard = Platform.OS === 'android' && cardWidth < 174;

  return (
    <View
      style={[
        styles.gridCard,
        {
          width: cardWidth,
          backgroundColor: isDark ? '#1e293b' : '#ffffff',
          borderColor: highContrast
            ? isDark
              ? '#ffffff'
              : '#0f172a'
            : isDark
            ? '#334155'
            : '#e8edf5',
          borderWidth: highContrast ? 2 : 1,
        },
      ]}
    >
      {/* ── 1. Blinkit Soft-Tinted Image Stage ── */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => onOpenDetail?.(activeProduct)}
        style={[
          styles.cardImageStage,
          {
            height: compactMode ? 84 : 118,
            backgroundColor: isDark ? '#0f172a' : '#f4f6fb',
          },
        ]}
      >
        {/* Top-Left: Live Depot Stock Pill */}
        <View
          style={[
            styles.stockBadgePill,
            {
              backgroundColor: isDark
                ? 'rgba(15, 23, 42, 0.90)'
                : 'rgba(255, 255, 255, 0.94)',
              borderColor: inStock
                ? 'rgba(12, 131, 31, 0.22)'
                : 'rgba(220, 38, 38, 0.25)',
            },
          ]}
        >
          <View
            style={[
              styles.stockDot,
              { backgroundColor: inStock ? BLINKIT_GREEN : '#dc2626' },
            ]}
          />
          <Text
            style={[
              styles.stockBadgeText,
              {
                color: inStock ? (isDark ? '#4ade80' : '#0c831f') : '#dc2626',
                fontSize: compactMode ? 8.5 : 9,
              },
            ]}
            numberOfLines={1}
          >
            {inStock ? `${activeProduct.stock}` : 'Out'}
          </Text>
        </View>

        {/* Top-Right: Bulk Slabs or Reorder Tag */}
        {hasSlabs ? (
          <View style={[styles.bulkBadgePill, { backgroundColor: BRAND_ORANGE }]}>
            <Text style={[styles.bulkBadgeText, { fontSize: compactMode ? 7.5 : 8.5 }]}>
              🔥 {optionsCount} {optionsCount === 1 ? 'Slab' : 'Slabs'}
            </Text>
          </View>
        ) : reorderCountLabel ? (
          <View style={[styles.bulkBadgePill, { backgroundColor: BLINKIT_GREEN }]}>
            <Text style={[styles.bulkBadgeText, { fontSize: compactMode ? 7.5 : 8.5 }]}>
              {reorderCountLabel}
            </Text>
          </View>
        ) : null}

        <Image
          source={{ uri: activeProduct.image_url || DEFAULT_PRODUCT_IMAGE }}
          style={styles.cardImage}
          resizeMode="contain"
        />

        {!inStock && (
          <View style={styles.outOfStockOverlay}>
            <Text style={styles.outOfStockText}>Out of stock</Text>
          </View>
        )}
      </TouchableOpacity>

      {/* ── 2. Card Content Body ── */}
      <View style={[styles.cardBody, { paddingHorizontal: compactMode ? 7 : 10, paddingBottom: compactMode ? 7 : 10 }]}>
        {/* Micro Dispatch / Brand & Category Eyebrow */}
        <View style={styles.brandRow}>
          <Text
            style={[styles.brandText, { color: BRAND_ORANGE, fontSize: compactMode ? 8.5 : 9.5 }]}
            numberOfLines={1}
          >
            {group.brand || 'ASHIRWAD'}
          </Text>
          <Text style={styles.categoryDot}>•</Text>
          <Text
            style={[
              styles.categoryText,
              {
                color: highContrast ? (isDark ? '#e2e8f0' : '#1e293b') : theme.textMuted,
                fontSize: compactMode ? 8.5 : 9.5,
              },
            ]}
            numberOfLines={1}
          >
            {group.category || 'Beverages'}
          </Text>
        </View>

        {/* Product Title (2-line consistent height like Blinkit) */}
        <Text
          style={[
            styles.productTitle,
            {
              color: isDark ? '#ffffff' : '#0f172a',
              fontSize: compactMode ? 11.5 : 13,
              lineHeight: compactMode ? 15 : 17,
              minHeight: compactMode ? 16 : 34,
            },
          ]}
          numberOfLines={2}
        >
          {group.name}
        </Text>

        {/* Clean Pack Description + Available Stock Line */}
        {!compactMode && (
          <View style={styles.packMetaRow}>
            <Text
              style={[
                styles.productDescriptionText,
                { color: highContrast ? (isDark ? '#cbd5e1' : '#334155') : isDark ? '#94a3b8' : '#64748b' },
              ]}
              numberOfLines={1}
            >
              {productDesc}
            </Text>
          </View>
        )}

        {/* Active Slab Offer Highlight Pill (Shown cleanly whenever any active slab offer exists) */}
        {wholesaleSlabTiers.length > 0 && (() => {
          const bestTier = wholesaleSlabTiers[0];
          const s = bestTier.slab;
          const dVal = Number(s?.discount_value ?? s?.discount_percentage ?? 0);
          const dType = s?.discount_type || 'percent';
          const offerStr =
            dVal > 0
              ? dType === 'percent'
                ? `${dVal}% OFF on ${bestTier.packCount}+`
                : `₹${dVal} OFF/u on ${bestTier.packCount}+`
              : `Slab ${bestTier.packCount}+ Units`;
          return (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => onOpenSlabs?.(activeProduct)}
              style={[
                styles.activeSlabBannerPill,
                {
                  backgroundColor: isDark ? 'rgba(240, 100, 28, 0.16)' : '#fff7ed',
                  borderColor: isDark ? 'rgba(240, 100, 28, 0.38)' : '#fed7aa',
                },
              ]}
            >
              <Text style={styles.activeSlabBannerText} numberOfLines={1}>
                🏷️ {offerStr}
              </Text>
            </TouchableOpacity>
          );
        })()}

        {/* Variant MRP Selector Pills */}
        {group.variants.length > 1 && (
          <View style={styles.variantChipsRow}>
            {group.variants.map((v) => {
              const isSelected = v.id === activeProduct.id;
              const vHasSlabs = Array.isArray(v.slabs) && v.slabs.some((s: any) => isSlabActive(s));
              return (
                <TouchableOpacity
                  key={v.id}
                  onPress={() => onSelectVariant?.(group.name.trim().toLowerCase(), v.id)}
                  activeOpacity={0.8}
                  style={[
                    styles.variantChip,
                    isSelected
                      ? {
                          borderColor: actionGreen,
                          backgroundColor: isDark ? 'rgba(34, 197, 94, 0.14)' : '#f0fdf4',
                        }
                      : {
                          borderColor: isDark ? '#334155' : '#e2e8f0',
                          backgroundColor: isDark ? 'rgba(15, 23, 42, 0.4)' : '#f8fafc',
                        },
                  ]}
                >
                  <Text
                    style={[
                      styles.variantChipText,
                      { color: isSelected ? actionGreen : theme.textSecondary, fontSize: 10 },
                    ]}
                  >
                    ₹{v.mrp}{vHasSlabs ? ' 🔥' : ''}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* ── 3. Blinkit Bottom Row: Price on Left + ADD / Stepper on Right ── */}
        <View style={[styles.bottomPriceActionRow, isTightAndroidCard && { gap: 4 }]}>
          <View style={{ flex: 1, minWidth: 0, paddingRight: isTightAndroidCard ? 2 : 4 }}>
            <Text
              style={[
                styles.pricingBoldValue,
                {
                  color: isDark ? '#ffffff' : '#0f172a',
                  fontSize: compactMode ? 13 : isTightAndroidCard ? 14 : 15,
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.74}
            >
              ₹{unitPrice}
            </Text>
            {Boolean(mrp) ? (
              <Text
                style={[styles.pricingMrpPiece, { color: theme.textMuted, fontSize: isTightAndroidCard ? 9 : 9.5 }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                MRP ₹{mrp}/pc
              </Text>
            ) : (
              <Text
                style={[styles.stockUnitsText, { color: inStock ? actionGreen : '#dc2626', fontSize: 9.5 }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {inStock ? `${activeProduct.stock} units` : 'Out of stock'}
              </Text>
            )}
          </View>

          <View style={{ alignItems: 'center', flexShrink: 0 }}>
            {quantityInCart > 0 ? (
              <>
                <View
                  style={[
                    styles.cardStepper,
                    isTightAndroidCard && { minWidth: 66, height: 29, paddingHorizontal: 5 },
                    { backgroundColor: BLINKIT_GREEN },
                  ]}
                >
                  <TouchableOpacity
                    style={styles.cardStepperBtn}
                    onPress={() => onUpdateQuantity?.(activeProduct.id, -1)}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <Text style={styles.cardStepperSymbol}>−</Text>
                  </TouchableOpacity>
                  <Text style={styles.cardStepperValue}>{quantityInCart}</Text>
                  <TouchableOpacity
                    style={styles.cardStepperBtn}
                    disabled={quantityInCart >= activeProduct.stock}
                    onPress={() => {
                      if (quantityInCart < activeProduct.stock) {
                        onUpdateQuantity?.(activeProduct.id, 1);
                      }
                    }}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <Text style={styles.cardStepperSymbol}>+</Text>
                  </TouchableOpacity>
                </View>

                {hasMultipleOptions && onOpenSlabs && (
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => onOpenSlabs(activeProduct)}
                    style={{ marginTop: 2.5 }}
                  >
                    <Text style={{ fontSize: 8.5, color: BRAND_ORANGE, fontWeight: '800' }}>
                      Slabs ›
                    </Text>
                  </TouchableOpacity>
                )}
              </>
            ) : (
              <>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[
                    styles.cardAddBtn,
                    isTightAndroidCard && { minWidth: 58, height: 29, paddingHorizontal: 8 },
                    {
                      borderColor: actionGreen,
                      backgroundColor: isDark ? 'rgba(12, 131, 31, 0.16)' : '#f0fdf4',
                    },
                    !inStock && { opacity: 0.45, borderColor: '#cbd5e1', backgroundColor: 'transparent' },
                  ]}
                  disabled={!inStock}
                  onPress={() => {
                    if (hasMultipleOptions && onOpenSlabs) {
                      const targetProduct =
                        wholesaleSlabTiers.length > 0
                          ? activeProduct
                          : group.variants.find((v) => getEffectiveTiers(v).filter((t) => t.packCount > 1).length > 0) ||
                            activeProduct;
                      onOpenSlabs(targetProduct);
                    } else {
                      onAddToCart?.(activeProduct, 1);
                    }
                  }}
                >
                  <Text style={[styles.cardAddBtnText, { color: actionGreen }]}>ADD</Text>
                </TouchableOpacity>

                {hasMultipleOptions && inStock && (
                  <Text style={[styles.optionsCaption, { color: theme.textMuted }]}>
                    {optionsCount} {optionsCount === 1 ? 'slab' : 'slabs'}
                  </Text>
                )}
              </>
            )}
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  gridCard: {
    borderRadius: 16,
    borderWidth: 1,
    elevation: 2,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    overflow: 'hidden',
  },
  cardImageStage: {
    margin: 6,
    marginBottom: 4,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  cardImage: {
    width: '82%',
    height: '84%',
  },
  stockBadgePill: {
    position: 'absolute',
    top: 6,
    left: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 8,
    borderWidth: 0.8,
    zIndex: 5,
  },
  stockDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  stockBadgeText: {
    fontWeight: '800',
    letterSpacing: 0.1,
    fontVariant: ['tabular-nums'],
  },
  bulkBadgePill: {
    position: 'absolute',
    top: 6,
    right: 6,
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 8,
    zIndex: 5,
  },
  bulkBadgeText: {
    color: '#ffffff',
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  outOfStockOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outOfStockText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  cardBody: {
    flex: 1,
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  brandText: {
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  categoryDot: {
    color: '#cbd5e1',
    fontSize: 9,
    fontWeight: '800',
  },
  categoryText: {
    fontWeight: '600',
    textTransform: 'capitalize',
    flexShrink: 1,
  },
  productTitle: {
    fontWeight: '700',
    marginBottom: 3,
  },
  packMetaRow: {
    marginBottom: 5,
  },
  productDescriptionText: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '500',
  },
  variantChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginBottom: 6,
  },
  activeSlabBannerPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
    marginBottom: 5,
  },
  activeSlabBannerText: {
    color: '#c2410c',
    fontSize: 9.5,
    fontWeight: '800',
  },
  variantChip: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 7,
    borderWidth: 1,
  },
  variantChipText: {
    fontWeight: '800',
  },
  bottomPriceActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    gap: 6,
  },
  pricingBoldValue: {
    fontWeight: '900',
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  pricingMrpPiece: {
    fontWeight: '600',
    marginTop: 1,
  },
  stockUnitsText: {
    fontWeight: '700',
    marginTop: 1,
  },
  cardAddBtn: {
    borderWidth: 1.5,
    borderRadius: 9,
    height: 31,
    minWidth: 68,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  cardAddBtnText: {
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  optionsCaption: {
    fontSize: 8.5,
    fontWeight: '700',
    marginTop: 2,
  },
  cardStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 9,
    height: 31,
    minWidth: 74,
    paddingHorizontal: 7,
  },
  cardStepperBtn: {
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardStepperSymbol: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
  },
  cardStepperValue: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
});
