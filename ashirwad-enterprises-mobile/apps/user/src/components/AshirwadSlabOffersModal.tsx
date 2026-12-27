import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  Pressable,
  ScrollView,
  Image,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { OrderItem, Product, ProductSlab } from '@ashirwad/types';
import {
  BRAND_ORANGE,
  DEFAULT_PRODUCT_IMAGE,
  getEffectiveTiers,
  getProductUnitLabel,
} from '../utils/productCardUtils';

export interface AshirwadSlabOffersModalProps {
  product: Product | null;
  onClose: () => void;
  cartItems?: OrderItem[];
  onAddToCart?: (product: Product, quantity: number, slab?: ProductSlab | null) => void;
  onRemoveItem?: (productId: string) => void;
  onSetSlabQuantity?: (product: Product, targetQty: number, slab?: ProductSlab | null) => void;
}

export const AshirwadSlabOffersModal: React.FC<AshirwadSlabOffersModalProps> = ({
  product,
  onClose,
  cartItems = [],
  onAddToCart,
  onRemoveItem,
  onSetSlabQuantity,
}) => {
  const { theme, isDark } = useTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const horizontalCardWidth = Math.min(310, Math.max(260, windowWidth - 48));
  const [slabViewMode, setSlabViewMode] = useState<'horizontal' | 'list'>('horizontal');
  const [selectedSlabByProduct, setSelectedSlabByProduct] = useState<Record<string, string>>({});

  return (
    <Modal
      visible={Boolean(product)}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.packBottomSheet,
            {
              backgroundColor: isDark ? '#1e293b' : '#ffffff',
              borderTopColor: isDark ? '#334155' : '#e2e8f0',
              maxHeight: windowHeight * 0.88,
            },
          ]}
        >
          <View style={styles.packModalHeaderRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={[styles.packModalTitle, { color: isDark ? '#ffffff' : '#0f172a' }]} numberOfLines={2}>
                Wholesale Slab Offers & Quantity Pricing
              </Text>
              <Text style={[styles.packModalSubtitle, { color: theme.textMuted }]} numberOfLines={2}>
                {product?.name} • {getProductUnitLabel(product)} • All Slab Offers
              </Text>
            </View>

            <TouchableOpacity
              style={styles.darkCloseCircleBtn}
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={styles.darkCloseCircleBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.slabModeToggleContainer, { backgroundColor: isDark ? '#0f172a' : '#f1f5f9' }]}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setSlabViewMode('horizontal')}
              style={[
                styles.slabModeBtn,
                slabViewMode === 'horizontal' && {
                  backgroundColor: isDark ? '#1e293b' : '#ffffff',
                  shadowColor: '#000',
                  shadowOpacity: 0.1,
                  shadowRadius: 3,
                  elevation: 2,
                },
              ]}
            >
              <Text
                style={[
                  styles.slabModeBtnText,
                  { color: slabViewMode === 'horizontal' ? BRAND_ORANGE : theme.textMuted },
                ]}
              >
                ▥ Landscape Swipe
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setSlabViewMode('list')}
              style={[
                styles.slabModeBtn,
                slabViewMode === 'list' && {
                  backgroundColor: isDark ? '#1e293b' : '#ffffff',
                  shadowColor: '#000',
                  shadowOpacity: 0.1,
                  shadowRadius: 3,
                  elevation: 2,
                },
              ]}
            >
              <Text
                style={[
                  styles.slabModeBtnText,
                  { color: slabViewMode === 'list' ? BRAND_ORANGE : theme.textMuted },
                ]}
              >
                ▤ All Slabs List ({product ? getEffectiveTiers(product).length : 0})
              </Text>
            </TouchableOpacity>
          </View>

          {product && (
            <ScrollView
              horizontal={slabViewMode === 'horizontal'}
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={slabViewMode === 'list'}
              bounces={true}
              overScrollMode="never"
              nestedScrollEnabled={true}
              decelerationRate={slabViewMode === 'horizontal' ? 'fast' : 'normal'}
              snapToInterval={slabViewMode === 'horizontal' ? horizontalCardWidth + 12 : undefined}
              snapToAlignment={slabViewMode === 'horizontal' ? 'start' : undefined}
              style={slabViewMode === 'list' ? { maxHeight: windowHeight * 0.65 } : undefined}
              contentContainerStyle={
                slabViewMode === 'horizontal'
                  ? styles.landscapeCardsContainerHorizontal
                  : styles.landscapeCardsContainerVertical
              }
            >
              {getEffectiveTiers(product).map((tier, idx) => {
                const cartItem = cartItems.find((c) => c.product_id === product.id);
                const currentCartQty = Number(cartItem?.quantity || 0);
                const isBaseRate = tier.packCount === 1;
                const itemUnit = getProductUnitLabel(product);

                const explicitPackSlabKey = selectedSlabByProduct[product.id];
                const allTiers = getEffectiveTiers(product);
                const activeTier = (() => {
                  if (currentCartQty <= 0) return null;
                  if (explicitPackSlabKey) {
                    const found = allTiers.find(
                      (t, tIdx) => (t.slab?.id || `tier-${tIdx}`) === explicitPackSlabKey
                    );
                    if (found && currentCartQty >= found.packCount) return found;
                  }
                  if (cartItem?.slab?.id) {
                    const found = allTiers.find((t) => t.slab?.id === cartItem.slab?.id);
                    if (found && currentCartQty >= found.packCount) return found;
                  }
                  return (
                    allTiers
                      .filter((t) => currentCartQty >= t.packCount)
                      .sort((a, b) => b.packCount - a.packCount)[0] || null
                  );
                })();

                const isThisTierActive = Boolean(
                  activeTier &&
                    ((activeTier.slab?.id && activeTier.slab?.id === tier.slab?.id) ||
                      activeTier.packCount === tier.packCount)
                );
                const isOtherTierLocked = Boolean(activeTier && !isThisTierActive);

                const displayCount = isThisTierActive ? currentCartQty : tier.packCount;
                const regularTotal = displayCount * Number(product.price || 0);
                const tierTotal = isThisTierActive
                  ? Math.round(displayCount * tier.unitPrice * 10) / 10
                  : tier.totalPrice;
                const discPct =
                  regularTotal > tierTotal
                    ? Math.round(((regularTotal - tierTotal) / regularTotal) * 100)
                    : 0;

                return (
                  <View
                    key={idx}
                    style={[
                      slabViewMode === 'horizontal'
                        ? [styles.landscapeCardHorizontal, { width: horizontalCardWidth }]
                        : styles.landscapeCardVertical,
                      {
                        backgroundColor: isDark ? '#0f172a' : '#ffffff',
                        borderColor: isThisTierActive ? '#15803d' : isDark ? '#334155' : '#e2e8f0',
                        borderWidth: isThisTierActive ? 2 : 1,
                        opacity: isOtherTierLocked ? 0.5 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.landscapeThumbBox,
                        { backgroundColor: isDark ? '#1e293b' : '#f8fafc' },
                      ]}
                    >
                      <View
                        style={[
                          styles.landscapeMinQtyBadge,
                          isThisTierActive && { backgroundColor: '#15803d' },
                        ]}
                      >
                        <Text style={styles.landscapeMinQtyLabel}>Units</Text>
                        <Text style={styles.landscapeMinQtyNum}>{tier.packCount}</Text>
                      </View>
                      <Image
                        source={{ uri: product.image_url || DEFAULT_PRODUCT_IMAGE }}
                        style={styles.landscapeThumbImg}
                        resizeMode="contain"
                      />
                    </View>

                    <View style={styles.landscapeDetailsRight}>
                      <View style={styles.landscapeTitleRow}>
                        <View style={{ flex: 1, paddingRight: 6 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text
                              style={[styles.landscapeCardTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}
                              numberOfLines={1}
                            >
                              {isBaseRate ? 'Buy 1 Unit' : `Buy ${tier.packCount}+ units`}
                            </Text>
                            {discPct > 0 && (
                              <View
                                style={[
                                  styles.cardSlabMiniBadge,
                                  isThisTierActive && { backgroundColor: '#15803d' },
                                ]}
                              >
                                <Text style={[styles.cardSlabMiniBadgeText, isThisTierActive && { color: '#ffffff' }]}>
                                  {discPct}% off {isThisTierActive ? '• ACTIVE' : ''}
                                </Text>
                              </View>
                            )}
                          </View>
                          <Text style={[styles.landscapeCardSpec, { color: theme.textMuted }]} numberOfLines={1}>
                            {itemUnit ? `${itemUnit} per unit` : 'Standard wholesale unit'}
                          </Text>
                        </View>

                        {isThisTierActive ? (
                          <View style={styles.slabActiveStepperContainer}>
                            <TouchableOpacity
                              activeOpacity={0.7}
                              style={styles.slabStepperBtn}
                              onPress={() => {
                                const step = tier.packCount;
                                const nextQ = currentCartQty - step;
                                if (nextQ < tier.packCount) {
                                  if (onSetSlabQuantity) {
                                    onSetSlabQuantity(product, 0, null);
                                  } else if (onRemoveItem) {
                                    onRemoveItem(product.id);
                                  }
                                  setSelectedSlabByProduct((prev) => {
                                    const copy = { ...prev };
                                    delete copy[product.id];
                                    return copy;
                                  });
                                } else if (onSetSlabQuantity) {
                                  onSetSlabQuantity(product, nextQ, tier.slab);
                                }
                              }}
                            >
                              <Text style={styles.slabStepperBtnMinusText}>−</Text>
                            </TouchableOpacity>

                            <View style={styles.slabStepperQtyBox}>
                              <Text style={styles.slabStepperQtyNum}>{currentCartQty}</Text>
                              <Text style={styles.slabStepperQtyLabel}>units</Text>
                            </View>

                            <TouchableOpacity
                              activeOpacity={0.7}
                              style={[styles.slabStepperBtn, styles.slabStepperBtnPlus]}
                              onPress={() => {
                                const nextQ = currentCartQty + tier.packCount;
                                if (onSetSlabQuantity) {
                                  onSetSlabQuantity(product, nextQ, tier.slab);
                                }
                              }}
                            >
                              <Text style={styles.slabStepperBtnPlusText}>+</Text>
                            </TouchableOpacity>
                          </View>
                        ) : isOtherTierLocked ? (
                          <View style={styles.slabLockedBtn}>
                            <Text style={{ fontSize: 10 }}>🔒</Text>
                            <Text style={styles.slabLockedBtnText}>Locked</Text>
                          </View>
                        ) : (
                          <TouchableOpacity
                            activeOpacity={0.7}
                            style={styles.landscapeCardAddBtn}
                            onPress={() => {
                              setSelectedSlabByProduct((prev) => ({
                                ...prev,
                                [product.id]: tier.slab?.id || `tier-${idx}`,
                              }));
                              if (tier.slab && onSetSlabQuantity) {
                                onSetSlabQuantity(product, tier.packCount, tier.slab);
                              } else if (onAddToCart) {
                                onAddToCart(product, tier.packCount, tier.slab);
                              }
                            }}
                          >
                            <Text style={styles.landscapeCardAddBtnText}>
                              {isBaseRate ? 'Add 1' : `Add ${tier.packCount}`}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      <View style={styles.landscapeCardPriceRow}>
                        <Text style={[styles.landscapeCardPriceVal, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                          ₹{tier.unitPrice}/ea
                        </Text>
                        {Boolean(tier.unitMrp && tier.unitMrp > tier.unitPrice) && (
                          <Text style={styles.landscapeCardMrpVal}>MRP ₹{tier.unitMrp}</Text>
                        )}
                      </View>

                      <Text style={[styles.landscapeCardTotalText, { color: isDark ? '#94a3b8' : '#475569' }]}>
                        Total:{' '}
                        {discPct > 0 && (
                          <Text style={{ textDecorationLine: 'line-through', color: '#94a3b8' }}>
                            ₹{regularTotal}{' '}
                          </Text>
                        )}
                        <Text style={{ color: BRAND_ORANGE, fontWeight: '800' }}>₹{tierTotal}</Text> (
                        {displayCount} units)
                      </Text>

                      <View
                        style={[
                          styles.landscapeCardTagPill,
                          {
                            backgroundColor: isDark ? 'rgba(234, 88, 12, 0.14)' : '#fff7ed',
                            borderColor: isDark ? '#c2410c' : '#fdba74',
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 9.5, marginRight: 4 }}>🏷️</Text>
                        <Text
                          style={[styles.landscapeCardTagText, { color: isDark ? '#fb923c' : '#c2410c' }]}
                          numberOfLines={1}
                        >
                          {tier.slabOfferLabel}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  packBottomSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingTop: 16,
    paddingBottom: Platform.OS === 'ios' ? 32 : 24,
    elevation: 16,
  },
  packModalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  packModalTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  packModalSubtitle: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
  darkCloseCircleBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  darkCloseCircleBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
  },
  slabModeToggleContainer: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 3,
    borderRadius: 12,
  },
  slabModeBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slabModeBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  landscapeCardsContainerHorizontal: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 16,
    gap: 12,
  },
  landscapeCardsContainerVertical: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 20,
    gap: 12,
  },
  landscapeCardHorizontal: {
    width: 310,
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 3,
  },
  landscapeCardVertical: {
    width: '100%',
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 3,
  },
  landscapeThumbBox: {
    width: 95,
    height: 108,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  landscapeThumbImg: {
    width: '85%',
    height: '85%',
  },
  landscapeMinQtyBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: BRAND_ORANGE,
    borderBottomLeftRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    alignItems: 'center',
    zIndex: 2,
  },
  landscapeMinQtyLabel: {
    color: '#ffffff',
    fontSize: 7.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  landscapeMinQtyNum: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: -1,
  },
  landscapeDetailsRight: {
    flex: 1,
    paddingLeft: 12,
    justifyContent: 'space-between',
  },
  landscapeTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  landscapeCardTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  landscapeCardSpec: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  cardSlabMiniBadge: {
    backgroundColor: '#ffedd5',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  cardSlabMiniBadgeText: {
    color: '#c2410c',
    fontSize: 9,
    fontWeight: '800',
  },
  landscapeCardAddBtn: {
    borderWidth: 1.5,
    borderColor: BRAND_ORANGE,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 3.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  landscapeCardAddBtnText: {
    color: BRAND_ORANGE,
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  landscapeCardPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 3,
    gap: 5,
  },
  landscapeCardPriceVal: {
    fontSize: 15,
    fontWeight: '900',
  },
  landscapeCardMrpVal: {
    fontSize: 11,
    textDecorationLine: 'line-through',
    color: '#94a3b8',
    fontWeight: '500',
  },
  landscapeCardTotalText: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  landscapeCardTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: 1,
    paddingVertical: 3,
    paddingHorizontal: 6,
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  landscapeCardTagText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  slabActiveStepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    borderWidth: 1.5,
    borderColor: '#15803d',
    borderRadius: 8,
    paddingHorizontal: 3,
    paddingVertical: 3,
  },
  slabStepperBtn: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slabStepperBtnPlus: {
    backgroundColor: '#15803d',
  },
  slabStepperBtnMinusText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0f172a',
    lineHeight: 17,
  },
  slabStepperBtnPlusText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#ffffff',
    lineHeight: 17,
  },
  slabStepperQtyBox: {
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 38,
  },
  slabStepperQtyNum: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#15803d',
  },
  slabStepperQtyLabel: {
    fontSize: 8,
    fontWeight: '700',
    color: '#15803d',
  },
  slabLockedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  slabLockedBtnText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748b',
  },
});
