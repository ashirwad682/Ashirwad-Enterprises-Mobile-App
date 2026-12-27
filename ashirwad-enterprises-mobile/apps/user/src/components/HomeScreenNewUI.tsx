import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  Image,
  Platform,
  useWindowDimensions,
  AppState,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { formatCurrency, getDealCardFestivalTheme, toKolkataDateStr } from '@ashirwad/utils';
import { AdminOffer, DistributorBranding, Order, OrderItem, Product, ProductSlab } from '@ashirwad/types';
import { AshirwadProductCard } from './AshirwadProductCard';
import { FestiveDealCardBackground } from './FestiveDealCardBackground';
import { ProductGroup } from '../utils/productCardUtils';
import { getAndroidFloatingNavBottom, useAndroidSystemInsets } from '../utils/responsive';

const QUICK_BRANDS = [
  { key: 'pepsi', name: 'Pepsi' },
  { key: '7up', name: '7Up' },
  { key: 'aquafina', name: 'Aquafina' },
  { key: 'lays', name: "Lay's" },
  { key: 'doritos', name: 'Doritos' },
  { key: 'cheetos', name: 'Cheetos' },
  { key: 'kurkure', name: 'Kurkure' },
  { key: 'mountain-dew', name: 'Mountain Dew' },
  { key: 'sting', name: 'Sting' },
  { key: 'mirinda', name: 'Mirinda' },
  { key: 'tropicana', name: 'Tropicana' },
  { key: 'gatorade', name: 'Gatorade' },
  { key: 'quaker', name: 'Quaker' },
  { key: 'uncle-chipps', name: 'Uncle Chipps' },
];

export interface HomeScreenNewUIProps {
  user: any;
  cleanName: string;
  isPremium: boolean;
  canOrder: boolean;
  walletBalance: number;
  isBalanceHidden: boolean;
  onToggleBalanceHidden: () => void;
  remainingFreight: number;
  branding: DistributorBranding | null;
  refreshing: boolean;
  onRefresh: () => void;
  navigation: any;
  eligibleOffersList: AdminOffer[];
  getOfferValidity: (endAt?: string | null) => string;
  onOpenSlabRules: () => void;
  activeFestival: any;
  reorderGroups: ProductGroup[];
  reorderCountMap: Map<string, number>;
  bestSellerGroups: ProductGroup[];
  cartItems: OrderItem[];
  compactMode: boolean;
  highContrast: boolean;
  onSelectVariant: (groupKey: string, variantId: string) => void;
  onOpenProductDetail: (product: Product) => void;
  onAddToCart?: (product: Product, quantity: number, slab?: ProductSlab | null) => void;
  onUpdateQuantity?: (productId: string, delta: number) => void;
  recentOrders: Order[];
  totalPurchasingVolume: number;
  activeOrdersCount: number;
  selectedMonthData: {
    label: string;
    totalSpent: number;
    totalOrders: number;
    fulfillmentRate: number;
  };
  onOpenMonthPicker: () => void;
  onOpenStatement: () => void;
  onShareStatement: () => void;
  getProductBrandLogo: (nameOrBrand: string) => any;
  getStatusBadge: (status: string) => { bg: string; color: string; label: string; icon: string };
  getTimeAgo: (dateStr?: string) => string;
}

export const HomeScreenNewUI: React.FC<HomeScreenNewUIProps> = ({
  user,
  cleanName,
  isPremium,
  canOrder,
  walletBalance,
  isBalanceHidden,
  onToggleBalanceHidden,
  remainingFreight,
  refreshing,
  onRefresh,
  navigation,
  eligibleOffersList,
  getOfferValidity,
  onOpenSlabRules,
  activeFestival,
  reorderGroups,
  reorderCountMap,
  bestSellerGroups,
  cartItems,
  compactMode,
  highContrast,
  onSelectVariant,
  onOpenProductDetail,
  onAddToCart,
  onUpdateQuantity,
  recentOrders,
  activeOrdersCount,
  selectedMonthData,
  onOpenMonthPicker,
  onOpenStatement,
  onShareStatement,
  getProductBrandLogo,
  getStatusBadge,
  getTimeAgo,
}) => {
  const { isDark } = useTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const androidInsets = useAndroidSystemInsets();
  const isAndroid = Platform.OS === 'android';
  const androidNavClearance = isAndroid
    ? getAndroidFloatingNavBottom(androidInsets.bottom, windowWidth > windowHeight) + 84
    : 150;
  const horizontalCardWidth = Math.min(172, Math.max(146, Math.floor((windowWidth - 46) * 0.46)));
  const dealCardWidth =
    eligibleOffersList.length > 1 ? Math.max(260, windowWidth - 56) : windowWidth - 28;

  const [dealDateKey, setDealDateKey] = useState(() => toKolkataDateStr(new Date()));

  useEffect(() => {
    const syncDate = () => {
      const next = toKolkataDateStr(new Date());
      setDealDateKey((prev) => (prev === next ? prev : next));
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncDate();
    });
    const timer = setInterval(syncDate, 60000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);

  const dealFestivalTheme = useMemo(
    () => getDealCardFestivalTheme(new Date(), 4),
    [dealDateKey]
  );

  return (
    <ScrollView
      style={styles.scrollRoot}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#f0641c" />}
      contentContainerStyle={[styles.scrollContent, isAndroid && { paddingBottom: androidNavClearance }]}
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled={true}
      scrollEventThrottle={16}
      decelerationRate="normal"
      keyboardShouldPersistTaps="handled"
      overScrollMode="always"
    >
      {/* Subtle Festival Ribbon (Only when active festival exists) */}
      {Boolean(activeFestival?.name) && (
        <View
          style={[
            styles.festivalRibbon,
            {
              backgroundColor: isDark ? 'rgba(245, 158, 11, 0.14)' : '#fffbeb',
              borderColor: isDark ? 'rgba(245, 158, 11, 0.32)' : '#fde68a',
            },
          ]}
        >
          <Text style={{ fontSize: 13 }}>✨</Text>
          <Text style={[styles.festivalText, { color: isDark ? '#fcd34d' : '#92400e' }]} numberOfLines={1}>
            {activeFestival.name} Season — Priority Commercial Dispatch Active
          </Text>
        </View>
      )}

      {/* ── 1. FROSTED LIQUID GLASS EXECUTIVE CONSOLE HERO CARD (Light Colors Matching Old UI) ── */}
      <View style={styles.heroCardShadow}>
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.84)' : 'rgba(255, 255, 255, 0.90)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.98)',
            },
          ]}
        >
          {/* Specular Highlights & Soft Glass Accents */}
          <View
            style={[
              styles.heroTopSpecular,
              { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.18)' : '#ffffff' },
            ]}
          />
          <View
            style={[
              styles.heroGlowRight,
              { backgroundColor: isDark ? 'rgba(240, 100, 28, 0.12)' : 'rgba(249, 178, 61, 0.12)' },
            ]}
          />

          {/* Partner Identity Top Row + VIP / Verified Badge + Wallet Quick Link */}
          <View style={styles.heroTopRow}>
            <View style={styles.heroUserLeft}>
              <View
                style={[
                  styles.heroAvatar,
                  {
                    backgroundColor: isDark ? 'rgba(240, 100, 28, 0.18)' : '#fff7ed',
                    borderColor: isDark ? 'rgba(240, 100, 28, 0.40)' : '#fed7aa',
                  },
                ]}
              >
                {user?.profile_photo_url ? (
                  <Image source={{ uri: user.profile_photo_url }} style={styles.heroAvatarImg} />
                ) : (
                  <Text style={styles.heroAvatarInitial}>
                    {(cleanName || 'A').charAt(0).toUpperCase()}
                  </Text>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  <Text style={[styles.heroPartnerName, { color: isDark ? '#f8fafc' : '#0f172a' }]} numberOfLines={1}>
                    {cleanName || 'Ashirwad Partner'}
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => navigation.navigate(isPremium ? 'PremiumDashboard' : 'Profile')}
                    style={[
                      styles.tierBadgePill,
                      isPremium
                        ? styles.tierBadgeVip
                        : !canOrder
                          ? {
                              backgroundColor: isDark ? 'rgba(245, 158, 11, 0.16)' : '#fef3c7',
                              borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#fcd34d',
                            }
                          : {
                              backgroundColor: isDark ? 'rgba(16, 185, 129, 0.14)' : '#ecfdf5',
                              borderColor: isDark ? 'rgba(52, 211, 153, 0.35)' : '#a7f3d0',
                            },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tierBadgeText,
                        {
                          color: isPremium
                            ? '#92400e'
                            : !canOrder
                              ? isDark
                                ? '#fbbf24'
                                : '#b45309'
                              : isDark
                                ? '#6ee7b7'
                                : '#047857',
                        },
                      ]}
                    >
                      {isPremium ? '👑 VIP GOLD' : canOrder ? '● VERIFIED' : '⏳ AWAITING APPROVAL'}
                    </Text>
                  </TouchableOpacity>
                </View>
                <Text style={[styles.heroShopName, { color: isDark ? '#94a3b8' : '#64748b' }]} numberOfLines={1}>
                  {user?.shop_name || 'Authorized Wholesale Distributor'}
                </Text>
              </View>
            </View>
          </View>

          {/* Focal Wallet Balance Row */}
          <View style={styles.heroBalanceBlock}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.heroBalanceLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                COMMERCIAL WALLET BALANCE
              </Text>
              <View style={styles.heroBalanceAmountRow}>
                <Text
                  style={[styles.heroBalanceAmount, { color: isDark ? '#ffffff' : '#0f172a' }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {isBalanceHidden
                    ? '₹••••••'
                    : `₹${Number(walletBalance || 0).toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}`}
                </Text>
                <TouchableOpacity
                  onPress={onToggleBalanceHidden}
                  style={[
                    styles.heroEyeBtn,
                    { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.09)' : '#f1f5f9' },
                  ]}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={{ fontSize: 13 }}>{isBalanceHidden ? '🙈' : '👁'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              onPress={() => navigation.navigate('Wallet')}
              activeOpacity={0.85}
              style={styles.heroAddFundsBtn}
            >
              <Text style={styles.heroAddFundsText}>Wallet →</Text>
            </TouchableOpacity>
          </View>

          {/* Integrated 3-Column Light Glass Telemetry Dock */}
          <View
            style={[
              styles.heroTelemetryDock,
              {
                backgroundColor: isDark ? 'rgba(30, 41, 59, 0.65)' : '#f8fafc',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.09)' : '#e2e8f0',
              },
            ]}
          >
            <TouchableOpacity style={styles.telemetryCell} onPress={onOpenStatement} activeOpacity={0.75}>
              <Text style={[styles.telemetryLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                STATEMENT ›
              </Text>
              <Text style={[styles.telemetryValue, { color: isDark ? '#f8fafc' : '#0f172a' }]} numberOfLines={1}>
                {formatCurrency(selectedMonthData.totalSpent)}
              </Text>
            </TouchableOpacity>

            <View
              style={[
                styles.telemetryDivider,
                { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#e2e8f0' },
              ]}
            />

            <TouchableOpacity
              style={styles.telemetryCell}
              onPress={() => navigation.navigate('Orders')}
              activeOpacity={0.75}
            >
              <Text style={[styles.telemetryLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                ORDERS
              </Text>
              <Text style={[styles.telemetryValue, { color: isDark ? '#f8fafc' : '#0f172a' }]} numberOfLines={1}>
                {selectedMonthData.totalOrders} ({activeOrdersCount} live)
              </Text>
            </TouchableOpacity>

            <View
              style={[
                styles.telemetryDivider,
                { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#e2e8f0' },
              ]}
            />

            <TouchableOpacity
              style={styles.telemetryCell}
              onPress={() => navigation.navigate(isPremium ? 'PremiumDashboard' : 'Analytics')}
              activeOpacity={0.75}
            >
              <Text style={[styles.telemetryLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                {isPremium ? 'VIP EXPRESS' : 'INSIGHTS'}
              </Text>
              <Text style={[styles.telemetryValue, { color: '#ea580c' }]} numberOfLines={1}>
                {isPremium ? `${remainingFreight} Free ›` : 'Analytics ›'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* ── Awaiting Verification / Admin Approval Gate Banner ── */}
      {!canOrder && (
        <View
          style={[
            styles.awaitingCard,
            {
              backgroundColor: isDark ? 'rgba(120, 53, 15, 0.28)' : '#fffbeb',
              borderColor: isDark ? 'rgba(251, 191, 36, 0.38)' : '#fcd34d',
            },
          ]}
        >
          <View style={styles.awaitingTopRow}>
            <View
              style={[
                styles.awaitingIconWrap,
                { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.22)' : '#fef3c7' },
              ]}
            >
              <Text style={{ fontSize: 18 }}>⏳</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.awaitingTitle, { color: isDark ? '#fbbf24' : '#b45309' }]}>
                Awaiting Verification • Pending Approval
              </Text>
              <Text style={[styles.awaitingDesc, { color: isDark ? '#e2e8f0' : '#78350f' }]}>
                Ordering temporarily unavailable until Admin approves your partner profile. You will receive an approval email once activated.
              </Text>
            </View>
          </View>
          <View style={styles.awaitingActionsRow}>
            <TouchableOpacity
              onPress={onRefresh}
              disabled={refreshing}
              activeOpacity={0.8}
              style={[
                styles.awaitingBtnPrimary,
                { backgroundColor: isDark ? '#d97706' : '#ea580c' },
              ]}
            >
              <Text style={styles.awaitingBtnPrimaryText}>
                {refreshing ? 'Checking…' : '↻ Check Status'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate('Profile')}
              activeOpacity={0.8}
              style={[
                styles.awaitingBtnSecondary,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#ffffff',
                  borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#fcd34d',
                },
              ]}
            >
              <Text style={[styles.awaitingBtnSecondaryText, { color: isDark ? '#fde68a' : '#92400e' }]}>
                Profile & KYC ›
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ── 2. TOP BRANDS QUICK RAIL ── */}
      <View style={styles.sectionBlock}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionEyebrow, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
            Shop by Brand
          </Text>
          <TouchableOpacity onPress={() => navigation.navigate('Products')} activeOpacity={0.7}>
            <Text style={styles.sectionLink}>All Brands ›</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.brandRailScroll}
        >
          {QUICK_BRANDS.map((b) => {
            const logo = getProductBrandLogo(b.key);
            if (!logo) return null;
            return (
              <TouchableOpacity
                key={b.key}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('Products', { brand: b.name })}
                style={styles.brandMedallionItem}
              >
                <View
                  style={[
                    styles.brandMedallionCircle,
                    {
                      backgroundColor: '#ffffff',
                      borderColor: isDark ? '#334155' : '#e2e8f0',
                    },
                  ]}
                >
                  <Image source={logo} style={styles.brandMedallionImg} resizeMode="contain" />
                </View>
                <Text
                  style={[styles.brandMedallionLabel, { color: isDark ? '#cbd5e1' : '#334155' }]}
                  numberOfLines={1}
                >
                  {b.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* ── 5. EXCLUSIVE WHOLESALE DEALS DECK ── */}
      <View style={styles.sectionBlock}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionEyebrow, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
            Exclusive Deals
          </Text>
          {eligibleOffersList.length > 0 && (
            <TouchableOpacity onPress={onOpenSlabRules} activeOpacity={0.7}>
              <Text style={styles.sectionLink}>Slab Rules ›</Text>
            </TouchableOpacity>
          )}
        </View>

        {eligibleOffersList.length === 0 ? (
          <View
            style={[
              styles.compactEmptyDealBar,
              {
                backgroundColor: isDark ? 'rgba(30, 41, 59, 0.72)' : '#ffffff',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e8edf5',
              },
            ]}
          >
            <Text style={{ fontSize: 16 }}>🎁</Text>
            <Text style={[styles.compactEmptyDealText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
              No active promotions right now — new distributor rebates update here automatically.
            </Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 14, gap: 10 }}
          >
            {eligibleOffersList.map((offer, idx) => {
              const val = Number(offer.discount_value ?? (offer as any).discountValue ?? 0);
              const type = offer.discount_type || (offer as any).discountType || 'percent';
              const badgeStr =
                val > 0
                  ? type === 'percent'
                    ? `${val}% OFF`
                    : `₹${val.toLocaleString('en-IN')} OFF`
                  : 'DEAL';
              return (
                <View
                  key={offer.id || `deal-${idx}`}
                  style={[
                    styles.dealCard,
                    {
                      width: dealCardWidth,
                      backgroundColor: dealFestivalTheme
                        ? dealFestivalTheme.bgPrimary
                        : isDark
                          ? 'rgba(30, 41, 59, 0.88)'
                          : 'rgba(255, 255, 255, 0.94)',
                      borderColor: dealFestivalTheme
                        ? dealFestivalTheme.borderColor
                        : isDark
                          ? 'rgba(251, 191, 36, 0.35)'
                          : '#fed7aa',
                      borderWidth: dealFestivalTheme ? 1.5 : 1,
                    },
                  ]}
                >
                  <FestiveDealCardBackground theme={dealFestivalTheme} />
                  <View
                    style={[
                      styles.dealGlowOrb,
                      {
                        backgroundColor: dealFestivalTheme
                          ? dealFestivalTheme.glowColor
                          : isDark
                            ? 'rgba(240, 100, 28, 0.14)'
                            : 'rgba(254, 215, 170, 0.42)',
                      },
                    ]}
                  />
                  <View style={{ zIndex: 2 }}>
                    <View style={styles.dealTopRow}>
                      <View
                        style={[
                          styles.dealBadgePill,
                          dealFestivalTheme && { backgroundColor: dealFestivalTheme.badgeBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.dealBadgeText,
                            dealFestivalTheme && { color: dealFestivalTheme.badgeText },
                          ]}
                        >
                          {badgeStr}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.dealValidityPill,
                          dealFestivalTheme && {
                            backgroundColor: dealFestivalTheme.validityBg,
                            borderColor: dealFestivalTheme.validityBorder,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.dealValidityText,
                            dealFestivalTheme && { color: dealFestivalTheme.validityText },
                          ]}
                        >
                          {dealFestivalTheme ? `${dealFestivalTheme.icon} ` : '⌛ '}
                          {getOfferValidity(offer.end_at)}
                        </Text>
                      </View>
                    </View>

                    {dealFestivalTheme && (
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: '800',
                          letterSpacing: 0.6,
                          color: dealFestivalTheme.metaColor,
                          marginBottom: 4,
                        }}
                        numberOfLines={1}
                      >
                        {dealFestivalTheme.badgeLabel}
                      </Text>
                    )}

                    <Text
                      style={[
                        styles.dealTitle,
                        {
                          color: dealFestivalTheme
                            ? dealFestivalTheme.titleColor
                            : isDark
                              ? '#f8fafc'
                              : '#0f172a',
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {offer.title || offer.product_name || 'Wholesale Volume Deal'}
                    </Text>
                    <Text
                      style={[
                        styles.dealSubtitle,
                        {
                          color: dealFestivalTheme
                            ? dealFestivalTheme.subtitleColor
                            : isDark
                              ? '#cbd5e1'
                              : '#475569',
                        },
                      ]}
                      numberOfLines={2}
                    >
                      {offer.message || 'Automatic wholesale discount applied directly on eligible carton orders.'}
                    </Text>

                    <View style={styles.dealBottomRow}>
                      <Text
                        style={[
                          styles.dealMetaText,
                          {
                            color: dealFestivalTheme
                              ? dealFestivalTheme.metaColor
                              : isDark
                                ? '#94a3b8'
                                : '#64748b',
                          },
                        ]}
                      >
                        Min Spend: ₹{Number(offer.minimum_amount || 0).toLocaleString('en-IN')}
                      </Text>
                      <TouchableOpacity
                        onPress={() =>
                          offer.product_id
                            ? navigation.navigate('Products', { search: offer.product_name || offer.title })
                            : navigation.navigate('Products')
                        }
                        activeOpacity={0.85}
                        style={[
                          styles.dealClaimBtn,
                          dealFestivalTheme && { backgroundColor: dealFestivalTheme.buttonBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.dealClaimBtnText,
                            dealFestivalTheme && { color: dealFestivalTheme.buttonText },
                          ]}
                        >
                          Shop Deal →
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}
      </View>

      {/* ── 6A. BUY AGAIN HORIZONTAL CAROUSEL (If user has past orders) ── */}
      {reorderGroups.length > 0 && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[styles.sectionEyebrow, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Buy Again
              </Text>
              <View style={styles.reorderTagPill}>
                <Text style={styles.reorderTagText}>1-TAP</Text>
              </View>
            </View>
            <TouchableOpacity onPress={() => navigation.navigate('Products')} activeOpacity={0.7}>
              <Text style={styles.sectionLink}>Catalog ›</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 14, gap: 10 }}
          >
            {reorderGroups.map((group) => {
              const orderCount = reorderCountMap.get(group.name.trim().toLowerCase()) || 1;
              return (
                <AshirwadProductCard
                  key={`new-reorder-${group.name}`}
                  group={group}
                  cardWidth={horizontalCardWidth}
                  cartItems={cartItems}
                  compactMode={compactMode}
                  highContrast={highContrast}
                  reorderCountLabel={orderCount > 1 ? `↻ ${orderCount}x` : '↻ Again'}
                  onSelectVariant={onSelectVariant}
                  onOpenDetail={onOpenProductDetail}
                  onOpenSlabs={onOpenProductDetail}
                  onAddToCart={onAddToCart}
                  onUpdateQuantity={onUpdateQuantity}
                />
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* ── 6B. TOP WHOLESALE MOVERS (BEST SELLERS) HORIZONTAL CAROUSEL ── */}
      {bestSellerGroups.length > 0 && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionEyebrow, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
              Trending Wholesale Picks
            </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Products')} activeOpacity={0.7}>
              <Text style={styles.sectionLink}>See All ›</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 14, gap: 10 }}
          >
            {bestSellerGroups.map((group) => (
              <AshirwadProductCard
                key={`new-best-${group.name}`}
                group={group}
                cardWidth={horizontalCardWidth}
                cartItems={cartItems}
                compactMode={compactMode}
                highContrast={highContrast}
                onSelectVariant={onSelectVariant}
                onOpenDetail={onOpenProductDetail}
                onOpenSlabs={onOpenProductDetail}
                onAddToCart={onAddToCart}
                onUpdateQuantity={onUpdateQuantity}
              />
            ))}
          </ScrollView>
        </View>
      )}

      {/* ── 7. RECENT SHIPMENTS & STATEMENT CONCIERGE ── */}
      <View style={styles.sectionBlock}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionEyebrow, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
            Shipments & Statements
          </Text>
          <TouchableOpacity onPress={() => navigation.navigate('Orders')} activeOpacity={0.7}>
            <Text style={styles.sectionLink}>All Orders ›</Text>
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.conciergeCard,
            {
              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.82)' : '#ffffff',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#e8edf5',
            },
          ]}
        >
          {recentOrders.length > 0 ? (
            <View style={{ gap: 8, marginBottom: 12 }}>
              {recentOrders.slice(0, 3).map((ord) => {
                const badge = getStatusBadge(ord.status);
                return (
                  <TouchableOpacity
                    key={ord.id}
                    onPress={() => navigation.navigate('TrackOrder', { orderId: ord.id })}
                    activeOpacity={0.75}
                    style={[
                      styles.timelineRow,
                      {
                        backgroundColor: isDark ? 'rgba(15, 23, 42, 0.55)' : '#f8fafc',
                        borderColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#eef2f6',
                      },
                    ]}
                  >
                    <View style={[styles.timelineDot, { backgroundColor: badge.color }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.timelineOrderId, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                        Order #{ord.id.slice(0, 8).toUpperCase()}
                      </Text>
                      <Text style={[styles.timelineMeta, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                        {getTimeAgo(ord.created_at)} • {badge.label}
                      </Text>
                    </View>
                    <Text style={[styles.timelineAmount, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                      ₹{Number(ord.total_amount || 0).toLocaleString('en-IN')}
                    </Text>
                    <Text style={{ fontSize: 15, color: '#94a3b8', marginLeft: 4 }}>›</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : (
            <View style={styles.clearedRow}>
              <Text style={{ fontSize: 15 }}>✅</Text>
              <Text style={[styles.clearedText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                All active dispatches are cleared & settled.
              </Text>
            </View>
          )}

          {/* Monthly Statement Quick Action Bar */}
          <View
            style={[
              styles.statementDockRow,
              { borderTopColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#eef2f6' },
            ]}
          >
            <TouchableOpacity
              onPress={onOpenMonthPicker}
              activeOpacity={0.75}
              style={[
                styles.monthSelectorChip,
                {
                  backgroundColor: isDark ? '#0f172a' : '#f8fafc',
                  borderColor: isDark ? '#334155' : '#e2e8f0',
                },
              ]}
            >
              <Text style={[styles.monthSelectorText, { color: isDark ? '#e2e8f0' : '#0f172a' }]}>
                {selectedMonthData.label} ▾
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onShareStatement}
              activeOpacity={0.85}
              style={[
                styles.exportPdfBtn,
                {
                  backgroundColor: isDark ? '#1e293b' : '#fff7ed',
                  borderColor: isDark ? 'rgba(240, 100, 28, 0.45)' : '#fdba74',
                },
              ]}
            >
              <Text style={styles.exportPdfText}>📥 Export PDF</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scrollRoot: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 10,
    paddingBottom: 150,
  },
  tierBadgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  tierBadgeVip: {
    backgroundColor: '#fef3c7',
    borderColor: '#f59e0b',
  },
  tierBadgeText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  festivalRibbon: {
    marginHorizontal: 14,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  festivalText: {
    fontSize: 11.5,
    fontWeight: '700',
    flex: 1,
  },
  heroCardShadow: {
    marginHorizontal: 14,
    marginBottom: 16,
    shadowColor: '#8c7e6c',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.10,
    shadowRadius: 16,
    elevation: 4,
  },
  heroCard: {
    borderRadius: 22,
    padding: 18,
    borderWidth: 1.2,
    overflow: 'hidden',
    position: 'relative',
  },
  heroTopSpecular: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1.5,
  },
  heroGlowRight: {
    position: 'absolute',
    top: -60,
    right: -50,
    width: 190,
    height: 190,
    borderRadius: 95,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  heroUserLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  heroAvatar: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  heroAvatarImg: {
    width: '100%',
    height: '100%',
  },
  heroAvatarInitial: {
    fontSize: 17,
    fontWeight: '900',
    color: '#ea580c',
  },
  heroPartnerName: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  heroShopName: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  heroBalanceBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  heroBalanceLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 2,
  },
  heroBalanceAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroBalanceAmount: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  heroEyeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAddFundsBtn: {
    backgroundColor: '#f0641c',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    shadowColor: '#f0641c',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.22,
    shadowRadius: 6,
    elevation: 3,
  },
  heroAddFundsText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ffffff',
  },
  heroTelemetryDock: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
  },
  telemetryCell: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  telemetryDivider: {
    width: 1,
    height: 24,
  },
  telemetryLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  telemetryValue: {
    fontSize: 11.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  sectionBlock: {
    marginBottom: 18,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  sectionEyebrow: {
    fontSize: 15.5,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  awaitingCard: {
    marginHorizontal: 14,
    marginBottom: 16,
    borderRadius: 18,
    borderWidth: 1.2,
    borderLeftWidth: 4,
    borderLeftColor: '#f59e0b',
    padding: 14,
    gap: 12,
  },
  awaitingTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  awaitingIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  awaitingTitle: {
    fontSize: 13.5,
    fontWeight: '900',
    marginBottom: 3,
  },
  awaitingDesc: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  awaitingActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  awaitingBtnPrimary: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  awaitingBtnPrimaryText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  awaitingBtnSecondary: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  awaitingBtnSecondaryText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sectionLink: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0c831f',
  },
  brandRailScroll: {
    paddingHorizontal: 14,
    gap: 11,
  },
  brandMedallionItem: {
    alignItems: 'center',
    width: 58,
  },
  brandMedallionCircle: {
    width: 54,
    height: 54,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  brandMedallionImg: {
    width: 38,
    height: 38,
  },
  brandMedallionLabel: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 5,
    textAlign: 'center',
  },
  compactEmptyDealBar: {
    marginHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  compactEmptyDealText: {
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
    lineHeight: 16,
  },
  dealCard: {
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#8c7e6c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  dealGlowOrb: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: 130,
    height: 130,
    borderRadius: 65,
  },
  dealTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  dealBadgePill: {
    backgroundColor: '#f0641c',
    paddingHorizontal: 10,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  dealBadgeText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#ffffff',
  },
  dealValidityPill: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  dealValidityText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#b45309',
  },
  dealTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  dealSubtitle: {
    fontSize: 11.5,
    lineHeight: 16,
    marginBottom: 12,
  },
  dealBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dealMetaText: {
    fontSize: 11,
    fontWeight: '700',
  },
  dealClaimBtn: {
    backgroundColor: '#f0641c',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 10,
  },
  dealClaimBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#ffffff',
  },
  reorderTagPill: {
    backgroundColor: '#0c831f',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  reorderTagText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 0.4,
  },
  conciergeCard: {
    marginHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  timelineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  timelineOrderId: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  timelineMeta: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 1,
  },
  timelineAmount: {
    fontSize: 13,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  clearedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    marginBottom: 8,
  },
  clearedText: {
    fontSize: 12,
    fontWeight: '600',
  },
  statementDockRow: {
    borderTopWidth: 1,
    paddingTop: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  monthSelectorChip: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 11,
    borderWidth: 1,
  },
  monthSelectorText: {
    fontSize: 12,
    fontWeight: '700',
  },
  exportPdfBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9.5,
    borderRadius: 11,
    borderWidth: 1,
  },
  exportPdfText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ea580c',
  },
});
