import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  RefreshControl,
  Modal,
  ScrollView,
  Dimensions,
  Platform,
  Animated,
  BackHandler,
  useWindowDimensions,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import {
  formatCurrency,
  parseProductMetadata,
  deriveBrand,
  isSlabActive,
} from '@ashirwad/utils';
import { productsApi, brandsApi, persistentCache, API_BASE_URL } from '@ashirwad/api';
import { Product, ProductSlab, OrderItem } from '@ashirwad/types';
import { AshirwadProductCard } from '../components/AshirwadProductCard';
import { getAndroidFloatingNavBottom, useAndroidSystemInsets } from '../utils/responsive';

interface ProductsScreenProps {
  navigation: any;
  route?: any;
  cartItems?: OrderItem[];
  onAddToCart?: (product: Product, quantity: number, slab?: ProductSlab | null) => void;
  onUpdateQuantity?: (productId: string, delta: number) => void;
  onRemoveItem?: (productId: string) => void;
  onSetSlabQuantity?: (product: Product, targetQty: number, slab?: ProductSlab | null) => void;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  onRegisterFilterTrigger?: (trigger: () => void) => void;
  onActiveFilterCountChange?: (count: number) => void;
  onHeaderVisibilityChange?: (visible: boolean) => void;
}

interface EffectiveTier {
  packCount: number;
  title: string;
  unitPrice: number;
  totalPrice: number;
  unitMrp: number;
  totalMrp: number;
  slabOfferLabel: string;
  slab: ProductSlab | null;
}

interface ProductGroup {
  name: string;
  category?: string;
  brand?: string;
  activeVariant: Product;
  variants: Product[];
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Vibrant Saffron Orange matching user attachment
const BRAND_ORANGE = '#f0641c';
const BRAND_ORANGE_LIGHT = 'rgba(240, 100, 28, 0.08)';

// Default fallback image if product has no image in DB
const DEFAULT_PRODUCT_IMAGE =
  'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60';

// Bulk slabs are fetched dynamically from the database table ('produt slab' / 'product_slabs')
const DEFAULT_PORTFOLIO_SLABS: ProductSlab[] = [];

// Local brand logos bundled for instant 0ms offline rendering
const LOCAL_BRAND_LOGOS: Record<string, any> = {
  pepsi: require('../../assets/brands/pepsi.png'),
  lays: require('../../assets/brands/lays.png'),
  '7up': require('../../assets/brands/7up.png'),
  kurkure: require('../../assets/brands/kurkure.png'),
  'mountain-dew': require('../../assets/brands/mountain-dew.png'),
  mirinda: require('../../assets/brands/mirinda.png'),
  doritos: require('../../assets/brands/doritos.png'),
  cheetos: require('../../assets/brands/cheetos.png'),
  aquafina: require('../../assets/brands/aquafina.png'),
  gatorade: require('../../assets/brands/gatorade.png'),
  tropicana: require('../../assets/brands/tropicana.png'),
  quaker: require('../../assets/brands/quaker.png'),
  'uncle-chipps': require('../../assets/brands/uncle-chipps.png'),
  sting: require('../../assets/brands/sting.png'),
};

const DEFAULT_AUTHORIZED_BRANDS: any[] = [
  {
    id: 'pepsi',
    name: 'Pepsi',
    slug: 'pepsi',
    color: '#004b93',
    tagline: 'Bold, Refreshing Cola',
    category: 'Beverages',
    logo_url: '/brands/pepsi.png',
    description: 'Iconic carbonated cola beverage crafted for maximum refreshment.',
    accent_color: '#e32219',
  },
  {
    id: '7up',
    name: '7UP',
    slug: '7up',
    color: '#008b47',
    tagline: 'Crisp Lemon-Lime Sparkle',
    category: 'Beverages',
    logo_url: '/brands/7up.png',
    description: 'Uplifting lemon-lime soda naturally flavored for crisp refreshment.',
    accent_color: '#e52d27',
  },
  {
    id: 'aquafina',
    name: 'Aquafina',
    slug: 'aquafina',
    color: '#0072ce',
    tagline: 'Pure Water, Perfect Taste',
    category: 'Beverages',
    logo_url: '/brands/aquafina.png',
    description: 'Purified drinking water with rigorous 7-step filtration system.',
    accent_color: '#ffffff',
  },
  {
    id: 'lays',
    name: "Lay's",
    slug: 'lays',
    color: '#e6a100',
    tagline: "Betcha Can't Eat Just One",
    category: 'Snacks',
    logo_url: '/brands/lays.png',
    description: 'Crispy golden potato chips in irresistible spices and classic flavors.',
    accent_color: '#d9232a',
  },
  {
    id: 'doritos',
    name: 'Doritos',
    slug: 'doritos',
    color: '#b71c1c',
    tagline: 'For the Bold',
    category: 'Snacks',
    logo_url: '/brands/doritos.png',
    description: 'Crunchy tortilla chips loaded with explosive cheese and nacho heat.',
    accent_color: '#ff6f00',
  },
  {
    id: 'cheetos',
    name: 'Cheetos',
    slug: 'cheetos',
    color: '#e65100',
    tagline: 'Dangerously Cheesy',
    category: 'Snacks',
    logo_url: '/brands/cheetos.png',
    description: 'Puffed and crunchy cheesy corn snacks loved across all age groups.',
    accent_color: '#ffb300',
  },
  {
    id: 'kurkure',
    name: 'Kurkure',
    slug: 'kurkure',
    color: '#0d47a1',
    tagline: 'Tedha Hai Par Mera Hai',
    category: 'Snacks',
    logo_url: '/brands/kurkure.png',
    description: 'Authentic Indian crunchy corn puffs infused with desi chatpata masala.',
    accent_color: '#ff6f00',
  },
  {
    id: 'gatorade',
    name: 'Gatorade',
    slug: 'gatorade',
    color: '#212121',
    tagline: 'Win From Within',
    category: 'Beverages',
    logo_url: '/brands/gatorade.png',
    description: 'Electrolyte-replenishing sports energy drink engineered for peak performance.',
    accent_color: '#ff6d00',
  },
  {
    id: 'mountain-dew',
    name: 'Mountain Dew',
    slug: 'mountain-dew',
    color: '#1b5e20',
    tagline: 'Darr Ke Aage Jeet Hai',
    category: 'Beverages',
    logo_url: '/brands/mountain-dew.png',
    description: 'High-octane citrus soda packed with intense energizing thrill.',
    accent_color: '#c62828',
  },
  {
    id: 'mirinda',
    name: 'Mirinda',
    slug: 'mirinda',
    color: '#2e7d32',
    tagline: 'Unleash the Orange',
    category: 'Beverages',
    logo_url: '/brands/mirinda.png',
    description: 'Vibrant and zesty orange carbonated soft drink bursting with citrus fizz.',
    accent_color: '#ef6c00',
  },
  {
    id: 'quaker',
    name: 'Quaker',
    slug: 'quaker',
    color: '#1a237e',
    tagline: '100% Whole Grain Power',
    category: 'Snacks',
    logo_url: '/brands/quaker.png',
    description: 'Wholesome oats and multigrain breakfast cereals packed with soluble fiber.',
    accent_color: '#d32f2f',
  },
  {
    id: 'tropicana',
    name: 'Tropicana',
    slug: 'tropicana',
    color: '#2e7d32',
    tagline: 'Pure Premium 100% Juice',
    category: 'Beverages',
    logo_url: '/brands/tropicana.png',
    description: 'Sun-ripened fruit juices and nectars packed with natural vitamins.',
    accent_color: '#4caf50',
  },
  {
    id: 'uncle-chipps',
    name: 'Uncle Chipps',
    slug: 'uncle-chipps',
    color: '#d97706',
    tagline: 'Bole Mere Lips, I Love Uncle Chipps',
    category: 'Snacks',
    logo_url: '/brands/uncle-chipps.png',
    description: 'Crispy crinkle-cut potato chips seasoned with authentic Indian herbs and spices.',
    accent_color: '#b45309',
  },
  {
    id: 'sting',
    name: 'Sting',
    slug: 'sting',
    color: '#e11d48',
    tagline: 'Electrifying Energy Charge',
    category: 'Beverages',
    logo_url: '/brands/sting.png',
    description: 'Invigorating caffeinated energy drink with ginseng and vitamin B charge.',
    accent_color: '#be123c',
  },
];

function normalizeBrandKey(str?: string): string {
  if (!str) return '';
  const s = str.toLowerCase().trim();
  if (s.includes('pepsi')) return 'pepsi';
  if (s.includes('lay')) return 'lays';
  if (s.includes('7up') || s.includes('7 up') || s.includes('seven up')) return '7up';
  if (s.includes('kurkure')) return 'kurkure';
  if (s.includes('mountain') || s.includes('dew')) return 'mountain-dew';
  if (s.includes('mirinda')) return 'mirinda';
  if (s.includes('dorito')) return 'doritos';
  if (s.includes('cheeto')) return 'cheetos';
  if (s.includes('aqua')) return 'aquafina';
  if (s.includes('gatorade')) return 'gatorade';
  if (s.includes('tropicana')) return 'tropicana';
  if (s.includes('quaker')) return 'quaker';
  if (s.includes('uncle') || s.includes('chipp')) return 'uncle-chipps';
  if (s.includes('sting')) return 'sting';
  return s.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const BrandLogoImage: React.FC<{
  brand: any;
  style?: any;
  resizeMode?: 'contain' | 'cover';
}> = ({ brand, style, resizeMode = 'contain' }) => {
  const key = normalizeBrandKey(brand?.slug || brand?.name || '');
  const localAsset = LOCAL_BRAND_LOGOS[key];

  if (localAsset) {
    return <Image source={localAsset} style={style} resizeMode={resizeMode} />;
  }

  if (brand?.logo_data_url) {
    return <Image source={{ uri: brand.logo_data_url }} style={style} resizeMode={resizeMode} />;
  }

  if (brand?.logo_url) {
    const uri = brand.logo_url.startsWith('http')
      ? brand.logo_url
      : `${API_BASE_URL}${brand.logo_url.startsWith('/') ? '' : '/'}${brand.logo_url}`;
    return <Image source={{ uri }} style={style} resizeMode={resizeMode} />;
  }

  return (
    <View style={[style, { justifyContent: 'center', alignItems: 'center', backgroundColor: '#f1f5f9', borderRadius: 8 }]}>
      <Text style={{ fontWeight: '800', color: '#475569', fontSize: 13 }}>
        {(brand?.name || 'B').slice(0, 2).toUpperCase()}
      </Text>
    </View>
  );
};

function formatDate(d?: string): string {
  if (!d) return '';
  try {
    const parts = d.split('T')[0].split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
  } catch (_) {}
  return d;
}

// Ultra-Modern Blank Load Card (Skeleton Loading Placeholder)
const ProductSkeletonCard: React.FC<{ isDark: boolean; cardWidth: number; pulseAnim: any }> = ({
  isDark,
  cardWidth,
  pulseAnim,
}) => {
  const baseBg = isDark ? '#1e293b' : '#ffffff';
  const blockBg = isDark ? '#334155' : '#e2e8f0';
  const borderCol = isDark ? '#334155' : '#e2e8f0';

  return (
    <View
      style={[
        styles.gridCard,
        {
          width: cardWidth,
          backgroundColor: baseBg,
          borderColor: borderCol,
          marginBottom: 12,
        },
      ]}
    >
      {/* Top Image Box with simulated stock badge and bulk slab badge */}
      <View
        style={[
          styles.cardImageWrapper,
          {
            height: 78,
            backgroundColor: isDark ? '#0f172a' : '#f8fafc',
            justifyContent: 'center',
            alignItems: 'center',
            position: 'relative',
          },
        ]}
      >
        {/* Simulated Stock Badge */}
        <Animated.View
          style={{
            position: 'absolute',
            top: 7,
            left: 7,
            width: 32,
            height: 15,
            borderRadius: 100,
            backgroundColor: isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0',
            opacity: pulseAnim,
          }}
        />

        {/* Simulated Slabs Badge */}
        <Animated.View
          style={{
            position: 'absolute',
            top: 7,
            right: 7,
            width: 44,
            height: 15,
            borderRadius: 100,
            backgroundColor: isDark ? 'rgba(234,88,12,0.25)' : '#ffedd5',
            opacity: pulseAnim,
          }}
        />

        {/* Center Product Silhouette Box */}
        <Animated.View
          style={{
            width: 48,
            height: 48,
            borderRadius: 10,
            backgroundColor: blockBg,
            opacity: pulseAnim,
          }}
        />
      </View>

      {/* Card Body */}
      <View style={[styles.cardBody, { padding: 8 }]}>
        {/* Brand & Category Row */}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
          <Animated.View
            style={{
              width: 46,
              height: 8,
              borderRadius: 4,
              backgroundColor: isDark ? 'rgba(234,88,12,0.35)' : '#fed7aa',
              opacity: pulseAnim,
            }}
          />
          <View
            style={{
              width: 4,
              height: 4,
              borderRadius: 2,
              backgroundColor: isDark ? '#475569' : '#cbd5e1',
              marginHorizontal: 5,
            }}
          />
          <Animated.View
            style={{
              width: 40,
              height: 8,
              borderRadius: 4,
              backgroundColor: blockBg,
              opacity: pulseAnim,
            }}
          />
        </View>

        {/* Title Line */}
        <Animated.View
          style={{
            width: '88%',
            height: 13,
            borderRadius: 5,
            backgroundColor: blockBg,
            opacity: pulseAnim,
            marginBottom: 5,
          }}
        />

        {/* Description Line */}
        <Animated.View
          style={{
            width: '65%',
            height: 8,
            borderRadius: 4,
            backgroundColor: blockBg,
            opacity: pulseAnim,
            marginBottom: 10,
          }}
        />

        {/* Price & MRP Row */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            marginBottom: 10,
          }}
        >
          <Animated.View
            style={{
              width: 50,
              height: 15,
              borderRadius: 4,
              backgroundColor: blockBg,
              opacity: pulseAnim,
            }}
          />
          <Animated.View
            style={{
              width: 32,
              height: 9,
              borderRadius: 3,
              backgroundColor: blockBg,
              opacity: pulseAnim,
            }}
          />
        </View>

        {/* ADD Button Pill Placeholder */}
        <View
          style={{
            width: '100%',
            height: 30,
            borderRadius: 15,
            borderWidth: 1.5,
            borderColor: isDark ? '#334155' : '#fed7aa',
            backgroundColor: isDark ? 'rgba(234,88,12,0.1)' : '#fff7ed',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Animated.View
            style={{
              width: 36,
              height: 9,
              borderRadius: 4,
              backgroundColor: isDark ? '#ea580c' : '#fb923c',
              opacity: pulseAnim,
            }}
          />
        </View>
      </View>
    </View>
  );
};

export const ProductsScreen: React.FC<ProductsScreenProps> = ({
  navigation,
  route,
  cartItems = [],
  onAddToCart,
  onUpdateQuantity,
  onRemoveItem,
  onSetSlabQuantity,
  searchQuery: searchQueryProp,
  onSearchQueryChange,
  onRegisterFilterTrigger,
  onActiveFilterCountChange,
  onHeaderVisibilityChange,
}) => {
  const { theme, isDark, compactMode, highContrast } = useTheme();
  const { user, refreshUser } = useAuth();
  const { width: liveWidth, height: liveHeight } = useWindowDimensions();
  const androidInsets = useAndroidSystemInsets();
  const isAndroid = Platform.OS === 'android';
  const androidNavClearance = isAndroid
    ? getAndroidFloatingNavBottom(androidInsets.bottom, liveWidth > liveHeight) + 92
    : 160;
  const canOrder = user?.can_order ?? user?.is_verified ?? false;
  const cachedProds = persistentCache.getSync<Product[]>('products:all') || persistentCache.getAnySync<Product[]>('products:all');
  const [products, setProducts] = useState<Product[]>(() => cachedProds || []);
  const [loading, setLoading] = useState(() => !cachedProds || cachedProds.length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  const activeSearchQuery = searchQueryProp !== undefined ? searchQueryProp : internalSearchQuery;
  const setSearchQuery = (q: string) => {
    if (onSearchQueryChange) {
      onSearchQueryChange(q);
    } else {
      setInternalSearchQuery(q);
    }
  };

  // Brand selection state: null opens the Brand Discovery Showcase page
  const initialBrandParam = (route?.params as any)?.brand || null;
  const [selectedBrand, setSelectedBrand] = useState<string | null>(initialBrandParam);

  useEffect(() => {
    const brandParam = (route?.params as any)?.brand;
    if (brandParam !== undefined) {
      setSelectedBrand(brandParam);
    }
  }, [route?.params]);
  const [brands, setBrands] = useState<any[]>(DEFAULT_AUTHORIZED_BRANDS);
  const [brandsLoading, setBrandsLoading] = useState(false);
  const [brandCategoryFilter, setBrandCategoryFilter] = useState<'All' | 'Beverages' | 'Snacks'>('All');
  const [brandSearchQuery, setBrandSearchQuery] = useState('');

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [hasSlabsOnly, setHasSlabsOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'default' | 'price_asc' | 'price_desc' | 'name_asc' | 'stock_desc'>('default');
  const [showFilterModal, setShowFilterModal] = useState(false);

  // Temporary filter state inside bottom sheet modal
  const [tempCategory, setTempCategory] = useState('All');
  const [tempBrand, setTempBrand] = useState<string | null>(null);
  const [tempInStockOnly, setTempInStockOnly] = useState(false);
  const [tempHasSlabsOnly, setTempHasSlabsOnly] = useState(false);
  const [tempSortBy, setTempSortBy] = useState<'default' | 'price_asc' | 'price_desc' | 'name_asc' | 'stock_desc'>('default');

  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [selectedSlabByProduct, setSelectedSlabByProduct] = useState<Record<string, string>>({});

  // Fixed 2-column full-width wholesale grid (brand icons sit cleanly in top horizontal strip)
  const numColumns = 2;
  const effectiveWidth = isAndroid ? liveWidth : SCREEN_WIDTH;
  const cardWidth = Math.floor((effectiveWidth - 28) / 2);

  // Pulse animation for blank load skeleton cards
  const skeletonPulseAnim = useRef(new Animated.Value(0.4)).current;
  const flatListRef = useRef<any>(null);
  const lastScrollYRef = useRef(0);
  const headerVisibleRef = useRef(true);

  const updateHeaderVisibility = (visible: boolean) => {
    if (headerVisibleRef.current !== visible) {
      headerVisibleRef.current = visible;
      onHeaderVisibilityChange?.(visible);
    }
  };

  useEffect(() => {
    lastScrollYRef.current = 0;
    updateHeaderVisibility(true);
  }, [selectedBrand, selectedCategory, inStockOnly, hasSlabsOnly, sortBy, activeSearchQuery]);

  const handleProductListScroll = (event: any) => {
    const nativeEvent = event?.nativeEvent;
    const y = nativeEvent?.contentOffset?.y ?? 0;
    const layoutHeight = nativeEvent?.layoutMeasurement?.height ?? 0;
    const contentHeight = nativeEvent?.contentSize?.height ?? 0;
    const dy = y - lastScrollYRef.current;
    lastScrollYRef.current = y;

    if (y <= 14) {
      updateHeaderVisibility(true);
    } else if (dy > 6 && y > 36) {
      updateHeaderVisibility(false);
    } else if (dy < -6 && y + layoutHeight < contentHeight - 10) {
      updateHeaderVisibility(true);
    }
  };

  useEffect(() => {
    if (loading || brandsLoading) {
      const animation = Animated.loop(
        Animated.sequence([
          Animated.timing(skeletonPulseAnim, {
            toValue: 0.9,
            duration: 750,
            useNativeDriver: true,
          }),
          Animated.timing(skeletonPulseAnim, {
            toValue: 0.35,
            duration: 750,
            useNativeDriver: true,
          }),
        ])
      );
      animation.start();
      return () => animation.stop();
    }
  }, [loading, brandsLoading]);

  // Wholesale Slab Offers Modal State (opened via card ADD button if needed)
  const [packModalProduct, setPackModalProduct] = useState<Product | null>(null);
  const [slabViewMode, setSlabViewMode] = useState<'horizontal' | 'list'>('horizontal');

  // Full Product Details Bottom Sheet State (opened when clicking on image/card)
  const [detailModalProduct, setDetailModalProduct] = useState<Product | null>(null);
  const [selectedDetailPackIdx, setSelectedDetailPackIdx] = useState(0);

  const loadBrands = async (forceRefresh = false) => {
    try {
      const data = await brandsApi.getAll(forceRefresh);
      if (Array.isArray(data) && data.length > 0) {
        setBrands(data);
      }
    } catch (err) {
      console.warn('Failed to load brands from API in ProductsScreen:', err);
    }
  };

  const loadProducts = async (forceRefresh = false) => {
    try {
      const [data] = await Promise.all([
        productsApi.getAll(forceRefresh),
        productsApi.fetchAllSlabs(forceRefresh),
      ]);
      if (Array.isArray(data) && data.length > 0) {
        setProducts(data);
      }
    } catch (err) {
      console.error('Failed to load products from database:', err);
      if (!products || products.length === 0) {
        setProducts([]);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setDetailModalProduct(null);
    loadProducts(false); // Cache first for instant 0ms load
    loadProducts(true);  // Always revalidate products & active slabs from database in background
    loadBrands(false);
  }, []);

  // Refresh live slabs whenever a product detail sheet is opened so newly created active slabs always appear
  useEffect(() => {
    if (!detailModalProduct?.id) return;
    const targetId = detailModalProduct.id;
    let cancelled = false;
    productsApi
      .getSlabs(targetId, true)
      .then((freshSlabs) => {
        if (cancelled || !Array.isArray(freshSlabs)) return;
        setDetailModalProduct((prev) =>
          prev && prev.id === targetId ? { ...prev, slabs: freshSlabs } : prev
        );
        setProducts((prev) =>
          prev.map((p) => (p.id === targetId ? { ...p, slabs: freshSlabs } : p))
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [detailModalProduct?.id]);

  const onRefresh = () => {
    setRefreshing(true);
    loadProducts(true);  // Network revalidation on user pull
    loadBrands(true);
  };

  // Hardware back press on Android to dismiss modals, sheets, and brand filters cleanly
  useEffect(() => {
    const onBackPress = () => {
      if (Boolean(detailModalProduct)) {
        setDetailModalProduct(null);
        return true;
      }
      if (Boolean(packModalProduct)) {
        setPackModalProduct(null);
        return true;
      }
      if (showFilterModal) {
        setShowFilterModal(false);
        return true;
      }
      if (selectedBrand) {
        setSelectedBrand(null);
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
  }, [navigation, selectedBrand, detailModalProduct, packModalProduct, showFilterModal]);

  // Group products with the same name into variant groups (different MRP options in DB)
  const groupedProducts: ProductGroup[] = useMemo(() => {
    const groups: Record<string, Product[]> = {};
    products.forEach((p) => {
      const key = (p.name || '').trim().toLowerCase();
      if (!groups[key]) {
        groups[key] = [];
      }
      groups[key].push(p);
    });

    return Object.values(groups).map((variants) => {
      // Sort variants by MRP ascending
      variants.sort((a, b) => Number(a.mrp || 0) - Number(b.mrp || 0));
      const groupKey = (variants[0].name || '').trim().toLowerCase();
      const selectedId = selectedVariants[groupKey];
      // If user hasn't explicitly chosen a variant, prefer variant with active slabs if available
      const variantWithActiveSlabs = variants.find(
        (v) => Array.isArray(v.slabs) && v.slabs.some((s: any) => isSlabActive(s))
      );
      const activeVariant = variants.find((v) => v.id === selectedId) || variantWithActiveSlabs || variants[0];
      return {
        name: variants[0].name,
        category: activeVariant.category || variants[0].category,
        brand: deriveBrand(variants[0].name),
        activeVariant,
        variants,
      };
    });
  }, [products, selectedVariants]);

  // Categories extracted dynamically from database
  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  // Brand product counts dynamically computed from actual database products
  const brandProductCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    groupedProducts.forEach((group) => {
      const brandKey = normalizeBrandKey(group.brand);
      counts[brandKey] = (counts[brandKey] || 0) + 1;
      const lower = (group.brand || '').toLowerCase();
      counts[lower] = (counts[lower] || 0) + 1;
    });
    return counts;
  }, [groupedProducts]);

  const handleViewAllBrandProducts = (rawBrandName: string) => {
    const cleanBrand = String(rawBrandName || '').trim();
    const key = normalizeBrandKey(cleanBrand);
    const matchedBrandObj = brands.find(
      (b) =>
        b?.name?.toLowerCase() === cleanBrand.toLowerCase() ||
        b?.slug?.toLowerCase() === cleanBrand.toLowerCase() ||
        normalizeBrandKey(b?.slug || b?.name) === key
    );
    const targetBrandName = matchedBrandObj?.name || cleanBrand || null;

    setSelectedBrand(targetBrandName);
    setSelectedCategory('All');
    setInStockOnly(false);
    setHasSlabsOnly(false);
    setSearchQuery('');
    setDetailModalProduct(null);
    setTimeout(() => {
      flatListRef.current?.scrollToOffset?.({ offset: 0, animated: true });
    }, 100);
  };

  const getBrandProductCount = (b: any): number => {
    const key = normalizeBrandKey(b.slug || b.name);
    const lower = (b.name || '').toLowerCase();
    return brandProductCounts[key] || brandProductCounts[lower] || 0;
  };

  const activeBrandObj = useMemo(() => {
    if (!selectedBrand) return null;
    const lower = selectedBrand.toLowerCase();
    const key = normalizeBrandKey(selectedBrand);
    return (
      brands.find(
        (b) =>
          b.name?.toLowerCase() === lower ||
          b.slug?.toLowerCase() === lower ||
          normalizeBrandKey(b.slug || b.name) === key
      ) || null
    );
  }, [selectedBrand, brands]);

  const beverageBrandsCount = useMemo(
    () => brands.filter((b) => b.category === 'Beverages').length,
    [brands]
  );
  const snackBrandsCount = useMemo(
    () => brands.filter((b) => b.category === 'Snacks').length,
    [brands]
  );

  const filteredBrands = useMemo(() => {
    return brands.filter((b) => {
      if (brandCategoryFilter !== 'All' && b.category !== brandCategoryFilter) {
        return false;
      }
      if (brandSearchQuery.trim().length > 0) {
        const q = brandSearchQuery.toLowerCase().trim();
        const matchesName = (b.name || '').toLowerCase().includes(q);
        const matchesCategory = (b.category || '').toLowerCase().includes(q);
        const matchesTagline = (b.tagline || '').toLowerCase().includes(q);
        const matchesDesc = (b.description || '').toLowerCase().includes(q);
        return matchesName || matchesCategory || matchesTagline || matchesDesc;
      }
      return true;
    });
  }, [brands, brandCategoryFilter, brandSearchQuery]);

  // Active filter count for badge indicator on top-right icon
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedCategory !== 'All') count++;
    if (selectedBrand) count++;
    if (inStockOnly) count++;
    if (hasSlabsOnly) count++;
    if (sortBy !== 'default') count++;
    return count;
  }, [selectedCategory, selectedBrand, inStockOnly, hasSlabsOnly, sortBy]);

  // Open filter modal and synchronize temporary state
  const handleOpenFilterModal = () => {
    setTempCategory(selectedCategory);
    setTempBrand(selectedBrand);
    setTempInStockOnly(inStockOnly);
    setTempHasSlabsOnly(hasSlabsOnly);
    setTempSortBy(sortBy);
    setShowFilterModal(true);
  };

  useEffect(() => {
    onRegisterFilterTrigger?.(handleOpenFilterModal);
  }, [selectedCategory, selectedBrand, inStockOnly, hasSlabsOnly, sortBy]);

  useEffect(() => {
    onActiveFilterCountChange?.(activeFilterCount);
  }, [activeFilterCount, onActiveFilterCountChange]);

  const handleApplyFilters = () => {
    setSelectedCategory(tempCategory);
    setSelectedBrand(tempBrand);
    setInStockOnly(tempInStockOnly);
    setHasSlabsOnly(tempHasSlabsOnly);
    setSortBy(tempSortBy);
    setShowFilterModal(false);
  };

  const handleResetFilters = () => {
    setTempCategory('All');
    setTempBrand(null);
    setTempInStockOnly(false);
    setTempHasSlabsOnly(false);
    setTempSortBy('default');
    setSelectedCategory('All');
    setSelectedBrand(null);
    setInStockOnly(false);
    setHasSlabsOnly(false);
    setSortBy('default');
    setSearchQuery('');
    setBrandSearchQuery('');
    setBrandCategoryFilter('All');
    setShowFilterModal(false);
  };

  // Filtered product groups list based on database content and active filters (supports All + Brand view)
  const filteredGroups = useMemo(() => {
    let result = groupedProducts.filter((group) => {
      const p = group.activeVariant;
      const matchesCategory =
        selectedCategory === 'All' ||
        (p.category && p.category.toLowerCase() === selectedCategory.toLowerCase());

      let matchesBrand = true;
      if (selectedBrand) {
        const groupBrand = (group.brand || '').toLowerCase();
        const selBrand = selectedBrand.toLowerCase();
        matchesBrand =
          groupBrand === selBrand ||
          groupBrand.includes(selBrand) ||
          selBrand.includes(groupBrand) ||
          normalizeBrandKey(group.brand) === normalizeBrandKey(selectedBrand);
      }

      const matchesInStock = !inStockOnly || p.stock > 0;
      const matchesHasSlabs = !hasSlabsOnly || group.variants.some((v) => Array.isArray(v.slabs) && v.slabs.some((s: any) => isSlabActive(s)));
      const query = activeSearchQuery.toLowerCase().trim();
      const matchesSearch =
        !query ||
        group.name.toLowerCase().includes(query) ||
        (p.description && p.description.toLowerCase().includes(query)) ||
        (p.category && p.category.toLowerCase().includes(query)) ||
        (group.brand && group.brand.toLowerCase().includes(query));

      return matchesCategory && matchesBrand && matchesInStock && matchesHasSlabs && matchesSearch;
    });

    if (sortBy === 'price_asc') {
      result.sort((a, b) => Number(a.activeVariant.price || 0) - Number(b.activeVariant.price || 0));
    } else if (sortBy === 'price_desc') {
      result.sort((a, b) => Number(b.activeVariant.price || 0) - Number(a.activeVariant.price || 0));
    } else if (sortBy === 'name_asc') {
      result.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'stock_desc') {
      result.sort((a, b) => Number(b.activeVariant.stock || 0) - Number(a.activeVariant.stock || 0));
    }

    return result;
  }, [groupedProducts, selectedCategory, selectedBrand, inStockOnly, hasSlabsOnly, activeSearchQuery, sortBy]);

  // Tiers calculation strictly using actual database records - NO dummy or fallback data
  const getEffectiveTiers = (product: Product): EffectiveTier[] => {
    // 1. Gather slabs configured in DB strictly for this product
    const rawSlabs: ProductSlab[] = Array.isArray(product.slabs) ? [...product.slabs] : [];

    // Filter active date range (strictly skip expired or unstarted slabs)
    const validSlabs = rawSlabs.filter((s) => isSlabActive(s));

    // Sort ascending by min_quantity
    validSlabs.sort((a, b) => Number(a.min_quantity || 0) - Number(b.min_quantity || 0));

    // Deduplicate identical min_quantities
    const dbSlabs = validSlabs.filter(
      (s, idx, arr) => arr.findIndex((x) => Number(x.min_quantity) === Number(s.min_quantity)) === idx
    );

    const pr = Number(product.price || 0);
    const dbMrp = Number(product.mrp || 0);
    const caseMrp = dbMrp > pr ? dbMrp : Math.round(pr * 1.25) || pr;

    // Base tier: 1 Unit (Standard Wholesale Rate)
    const tiers: EffectiveTier[] = [
      {
        packCount: 1,
        title: '1 Unit (Base Rate)',
        unitPrice: pr,
        totalPrice: pr,
        unitMrp: caseMrp,
        totalMrp: caseMrp,
        slabOfferLabel: 'Standard Rate',
        slab: null,
      },
    ];

    // Only apply and display bulk tiers if real valid slabs exist in DB for this product
    dbSlabs.forEach((slab) => {
      const qty = Number(slab.min_quantity || 0);
      if (qty <= 1) return;
      const discVal = Number(slab.discount_value ?? slab.discount_percentage ?? 0);
      const discType = slab.discount_type || 'percent';
      const baseTot = qty * pr;
      const discountAmt = discType === 'percent' ? baseTot * (discVal / 100) : discVal * qty;
      const totalAfter = Math.round((baseTot - discountAmt) * 10) / 10;
      const perPack = Math.round((totalAfter / qty) * 10) / 10;

      tiers.push({
        packCount: qty,
        title: `Slab: ${qty}+ Units`,
        unitPrice: perPack,
        totalPrice: totalAfter,
        unitMrp: caseMrp,
        totalMrp: caseMrp * qty,
        slabOfferLabel: `Wholesale Slab (${qty}+ units) • ${discVal}% OFF`,
        slab,
      });
    });

    return tiers;
  };

  const getProductUnitLabel = (product?: Product | null): string => {
    if (!product) return '1 Unit';
    try {
      const meta = parseProductMetadata(product.description);
      const spec = meta?.specifications || {};
      const found =
        spec['Units per Case'] ||
        spec['Units Per Case'] ||
        spec['units per case'] ||
        spec['Units'] ||
        spec['units'] ||
        spec['Pack'] ||
        spec['pack'] ||
        spec['Weight'] ||
        spec['weight'] ||
        spec['Net Weight'] ||
        spec['Net Quantity'] ||
        spec['Size'] ||
        spec['size'] ||
        spec['Volume'] ||
        spec['volume'] ||
        '';
      if (found) return String(found).trim();

      const desc = typeof product.description === 'string' ? product.description : '';
      const unitCaseMatch = desc.match(/(?:1\s*Unit\s*=\s*)?(\d+\s*(?:Pieces|pieces|Pcs|pcs|Bottles|bottles|Packets|packets|Cans|cans|Units|units))/i);
      if (unitCaseMatch) return unitCaseMatch[1].trim();

      const match = product.name?.match(/\b(\d+(?:\.\d+)?\s*(?:ml|l|g|kg|pcs|pc|pack|gm|ltr))\b/i);
      if (match) return match[1];

      if (product.unit && !['pc', '1 pc', 'pcs', '1 pcs'].includes(product.unit.trim().toLowerCase())) {
        return String(product.unit).trim();
      }

      return '1 Case';
    } catch {
      return product.unit ? String(product.unit).trim() : '1 Case';
    }
  };

  const handleOpenPackModal = (product: Product) => {
    setPackModalProduct(product);
  };

  const handleOpenDetailModal = (product: Product) => {
    setSelectedDetailPackIdx(0);
    setDetailModalProduct(product);
  };

  // Find active group for the modal variant switcher
  const modalGroup = useMemo(() => {
    if (!detailModalProduct) return null;
    return (
      groupedProducts.find((g) =>
        g.variants.some((v) => v.id === detailModalProduct.id)
      ) || null
    );
  }, [detailModalProduct, groupedProducts]);

  // ---------------------------------------------------------------------------
  // RENDER PRODUCT CARD (GRID VIEW: 2-Col for 6 items / 3-Col for 9 items)
  // ---------------------------------------------------------------------------
  const renderProductCard = ({ item }: { item: ProductGroup }) => {
    const itemCardWidth = cardWidth;

    return (
      <AshirwadProductCard
        group={item}
        cardWidth={itemCardWidth}
        cartItems={cartItems}
        compactMode={compactMode}
        highContrast={highContrast}
        onSelectVariant={(groupKey, variantId) => {
          setSelectedVariants((prev) => ({
            ...prev,
            [groupKey]: variantId,
          }));
        }}
        onOpenDetail={(product) => handleOpenDetailModal(product)}
        onOpenSlabs={(product) => handleOpenPackModal(product)}
        onAddToCart={onAddToCart}
        onUpdateQuantity={onUpdateQuantity}
      />
    );
  };

  const BLINKIT_GREEN = '#0c831f';
  const activeGreen = isDark ? '#22c55e' : BLINKIT_GREEN;

  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      {/* =========================================================================
          BLINKIT-STYLE TOP BRAND BAR + QUICK FILTERS + 2-COLUMN PRODUCT GRID
         ========================================================================= */}
      <View style={{ flex: 1 }}>
        {/* 1. Top Horizontal Brand Icon Bar (Always right below Global Header) */}
        <View
          style={[
            styles.brandTopStrip,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.94)',
              borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e8edf5',
            },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.brandTopStripScroll}
          >
            {/* All Products / All Brands Tile */}
            <TouchableOpacity
              style={styles.brandStripItem}
              onPress={() => setSelectedBrand(null)}
              activeOpacity={0.75}
              accessibilityLabel="All Brands"
            >
              <View
                style={[
                  styles.brandCircleBtn,
                  !selectedBrand && styles.brandCircleBtnActive,
                  {
                    backgroundColor: !selectedBrand
                      ? (isDark ? 'rgba(12, 131, 31, 0.22)' : '#f0fdf4')
                      : (isDark ? '#1e293b' : '#f8fafc'),
                    borderColor: !selectedBrand ? activeGreen : (isDark ? '#334155' : '#e2e8f0'),
                    borderWidth: !selectedBrand ? 2 : 1,
                  },
                ]}
              >
                <Text style={{ fontSize: 18, color: !selectedBrand ? activeGreen : (isDark ? '#cbd5e1' : '#334155'), fontWeight: '800' }}>
                  ⊞
                </Text>
              </View>
              <Text
                style={[
                  styles.brandStripLabel,
                  { color: !selectedBrand ? activeGreen : (isDark ? '#94a3b8' : '#475569'), fontWeight: !selectedBrand ? '800' : '600' },
                ]}
                numberOfLines={1}
              >
                All
              </Text>
              <View
                style={[
                  styles.brandStripIndicator,
                  { backgroundColor: !selectedBrand ? activeGreen : 'transparent' },
                ]}
              />
            </TouchableOpacity>

            {/* Brand Icon Tiles with Crisp Labels & Active Bottom Bar */}
            {brands.map((b) => {
              const isActive =
                (selectedBrand || '').toLowerCase() === (b.name || '').toLowerCase();
              const accent = b.color || BRAND_ORANGE;
              return (
                <TouchableOpacity
                  key={`switch-${b.id || b.slug || b.name}`}
                  style={styles.brandStripItem}
                  onPress={() => setSelectedBrand(isActive ? null : b.name)}
                  activeOpacity={0.75}
                >
                  <View
                    style={[
                      styles.brandCircleBtn,
                      isActive && styles.brandCircleBtnActive,
                      {
                        backgroundColor: '#ffffff',
                        borderColor: isActive ? accent : (isDark ? '#334155' : '#e2e8f0'),
                        borderWidth: isActive ? 2 : 1,
                      },
                    ]}
                  >
                    <View style={styles.brandCircleInner}>
                      <BrandLogoImage
                        brand={b}
                        style={styles.brandCircleLogo}
                        resizeMode="contain"
                      />
                    </View>
                  </View>
                  <Text
                    style={[
                      styles.brandStripLabel,
                      {
                        color: isActive ? (isDark ? '#f8fafc' : '#0f172a') : (isDark ? '#94a3b8' : '#475569'),
                        fontWeight: isActive ? '800' : '600',
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {b.name}
                  </Text>
                  <View
                    style={[
                      styles.brandStripIndicator,
                      { backgroundColor: isActive ? accent : 'transparent' },
                    ]}
                  />
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* 2. Blinkit Quick Filter & Category Chips Row */}
        <View
          style={[
            styles.quickFilterStrip,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.72)' : 'rgba(255, 255, 255, 0.85)',
              borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#eef2f6',
            },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickFilterScroll}
          >
            {/* Full Filters Sheet Trigger */}
            <TouchableOpacity
              style={[
                styles.quickFilterPill,
                {
                  backgroundColor: activeFilterCount > 0
                    ? (isDark ? 'rgba(240, 100, 28, 0.18)' : '#fff7ed')
                    : (isDark ? '#1e293b' : '#ffffff'),
                  borderColor: activeFilterCount > 0 ? BRAND_ORANGE : (isDark ? '#334155' : '#e2e8f0'),
                },
              ]}
              onPress={handleOpenFilterModal}
              activeOpacity={0.75}
            >
              <Text style={[styles.quickFilterText, { color: activeFilterCount > 0 ? BRAND_ORANGE : (isDark ? '#e2e8f0' : '#0f172a') }]}>
                ⚙ Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </Text>
            </TouchableOpacity>

            {/* Quick Sort Price Toggle */}
            <TouchableOpacity
              style={[
                styles.quickFilterPill,
                {
                  backgroundColor: sortBy !== 'default'
                    ? (isDark ? 'rgba(12, 131, 31, 0.2)' : '#f0fdf4')
                    : (isDark ? '#1e293b' : '#ffffff'),
                  borderColor: sortBy !== 'default' ? activeGreen : (isDark ? '#334155' : '#e2e8f0'),
                },
              ]}
              onPress={() => {
                if (sortBy === 'default') setSortBy('price_asc');
                else if (sortBy === 'price_asc') setSortBy('price_desc');
                else setSortBy('default');
              }}
              activeOpacity={0.75}
            >
              <Text style={[styles.quickFilterText, { color: sortBy !== 'default' ? activeGreen : (isDark ? '#e2e8f0' : '#334155') }]}>
                {sortBy === 'price_asc' ? 'Price: Low ↑' : sortBy === 'price_desc' ? 'Price: High ↓' : '⇅ Sort Price'}
              </Text>
            </TouchableOpacity>

            {/* Bulk Slabs Toggle */}
            <TouchableOpacity
              style={[
                styles.quickFilterPill,
                {
                  backgroundColor: hasSlabsOnly
                    ? (isDark ? 'rgba(240, 100, 28, 0.22)' : '#fff7ed')
                    : (isDark ? '#1e293b' : '#ffffff'),
                  borderColor: hasSlabsOnly ? BRAND_ORANGE : (isDark ? '#334155' : '#e2e8f0'),
                },
              ]}
              onPress={() => setHasSlabsOnly((prev) => !prev)}
              activeOpacity={0.75}
            >
              <Text style={[styles.quickFilterText, { color: hasSlabsOnly ? BRAND_ORANGE : (isDark ? '#e2e8f0' : '#334155') }]}>
                🔥 Bulk Slabs
              </Text>
            </TouchableOpacity>

            {/* In Stock Only Toggle */}
            <TouchableOpacity
              style={[
                styles.quickFilterPill,
                {
                  backgroundColor: inStockOnly
                    ? (isDark ? 'rgba(12, 131, 31, 0.2)' : '#f0fdf4')
                    : (isDark ? '#1e293b' : '#ffffff'),
                  borderColor: inStockOnly ? activeGreen : (isDark ? '#334155' : '#e2e8f0'),
                },
              ]}
              onPress={() => setInStockOnly((prev) => !prev)}
              activeOpacity={0.75}
            >
              <Text style={[styles.quickFilterText, { color: inStockOnly ? activeGreen : (isDark ? '#e2e8f0' : '#334155') }]}>
                ✓ In Stock
              </Text>
            </TouchableOpacity>

            {/* Dynamic Category Pills */}
            {categories
              .filter((c) => c !== 'All')
              .map((cat) => {
                const isCatActive = selectedCategory === cat;
                return (
                  <TouchableOpacity
                    key={`qcat-${cat}`}
                    style={[
                      styles.quickFilterPill,
                      {
                        backgroundColor: isCatActive
                          ? (isDark ? 'rgba(12, 131, 31, 0.2)' : '#f0fdf4')
                          : (isDark ? '#1e293b' : '#ffffff'),
                        borderColor: isCatActive ? activeGreen : (isDark ? '#334155' : '#e2e8f0'),
                      },
                    ]}
                    onPress={() => setSelectedCategory(isCatActive ? 'All' : cat)}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.quickFilterText, { color: isCatActive ? activeGreen : (isDark ? '#e2e8f0' : '#334155') }]}>
                      {cat}
                    </Text>
                  </TouchableOpacity>
                );
              })}
          </ScrollView>
        </View>

        {/* 3. Compact Catalog Status & Result Count Bar */}
        <View style={styles.catalogStatusRow}>
          <View style={styles.catalogStatusLeft}>
            {activeBrandObj && (
              <View style={styles.catalogMiniBrandLogoWrap}>
                <BrandLogoImage brand={activeBrandObj} style={{ width: 20, height: 14 }} resizeMode="contain" />
              </View>
            )}
            <Text style={[styles.catalogStatusTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]} numberOfLines={1}>
              {selectedBrand ? selectedBrand : 'All Wholesale Products'}
            </Text>
            <View style={[styles.catalogCountBadge, { backgroundColor: isDark ? 'rgba(12, 131, 31, 0.2)' : '#f0fdf4' }]}>
              <Text style={[styles.catalogCountText, { color: activeGreen }]}>
                {filteredGroups.length} {filteredGroups.length === 1 ? 'item' : 'items'}
              </Text>
            </View>
          </View>

          {(Boolean(activeSearchQuery.trim()) || activeFilterCount > 0) && (
            <TouchableOpacity
              onPress={handleResetFilters}
              style={[
                styles.catalogResetChip,
                {
                  backgroundColor: isDark ? 'rgba(239, 68, 68, 0.16)' : '#fef2f2',
                  borderColor: isDark ? 'rgba(248, 113, 113, 0.35)' : '#fecaca',
                },
              ]}
              activeOpacity={0.75}
            >
              <Text style={[styles.catalogResetChipText, { color: isDark ? '#f87171' : '#dc2626' }]}>
                Clear All ✕
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {!canOrder && (
          <View
            style={{
              marginHorizontal: 14,
              marginBottom: 8,
              paddingHorizontal: 12,
              paddingVertical: 9,
              borderRadius: 12,
              borderWidth: 1,
              borderLeftWidth: 4,
              borderLeftColor: '#f59e0b',
              borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#fcd34d',
              backgroundColor: isDark ? 'rgba(120, 53, 15, 0.28)' : '#fffbeb',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: isDark ? '#fbbf24' : '#b45309' }}>
                ⏳ Awaiting Verification • Pending Admin Approval
              </Text>
              <Text style={{ fontSize: 11, color: isDark ? '#fde68a' : '#78350f', marginTop: 1 }}>
                Browsing enabled. Ordering unlocks once your account is verified.
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => refreshUser?.()}
              activeOpacity={0.8}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 8,
                backgroundColor: '#ea580c',
              }}
            >
              <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '800' }}>↻</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 4. Full-Width 2-Column Blinkit Product Grid */}
        <View style={{ flex: 1 }}>
          {loading ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.brandGridContentContainer}
            >
              {[0, 1, 2].map((rowIdx) => (
                <View
                  key={`skel-row-${rowIdx}`}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    marginBottom: 10,
                  }}
                >
                  <ProductSkeletonCard
                    isDark={isDark}
                    cardWidth={cardWidth}
                    pulseAnim={skeletonPulseAnim}
                  />
                  <ProductSkeletonCard
                    isDark={isDark}
                    cardWidth={cardWidth}
                    pulseAnim={skeletonPulseAnim}
                  />
                </View>
              ))}
            </ScrollView>
          ) : filteredGroups.length === 0 ? (
            <View style={styles.brandEmptyContainer}>
              {activeBrandObj ? (
                <View style={[styles.brandEmptyLogoBox, { backgroundColor: '#ffffff' }]}>
                  <BrandLogoImage
                    brand={activeBrandObj}
                    style={{ width: 80, height: 60 }}
                  />
                </View>
              ) : (
                <Text style={{ fontSize: 44, marginBottom: 10 }}>🛒</Text>
              )}
              <Text style={[styles.brandEmptyTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                {selectedBrand ? `No products found for ${selectedBrand}` : 'No matching products'}
              </Text>
              <Text style={[styles.brandEmptySubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                Try clearing filters or selecting another brand from the top bar.
              </Text>
              <TouchableOpacity
                style={[styles.brandResetBtn, { backgroundColor: BLINKIT_GREEN }]}
                onPress={handleResetFilters}
              >
                <Text style={styles.brandResetBtnText}>Show All Products</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              ref={flatListRef}
              key={`grid-col-${numColumns}`}
              numColumns={numColumns}
              data={filteredGroups}
              keyExtractor={(item) => item.name}
              columnWrapperStyle={styles.columnWrapper}
              contentContainerStyle={[
                styles.brandGridContentContainer,
                isAndroid && { paddingBottom: androidNavClearance },
              ]}
              renderItem={renderProductCard}
              initialNumToRender={8}
              maxToRenderPerBatch={8}
              windowSize={7}
              updateCellsBatchingPeriod={40}
              removeClippedSubviews={Platform.OS === 'android'}
              nestedScrollEnabled={true}
              onScroll={handleProductListScroll}
              scrollEventThrottle={16}
              decelerationRate="normal"
              keyboardShouldPersistTaps="handled"
              overScrollMode="always"
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  colors={[BLINKIT_GREEN]}
                />
              }
            />
          )}
        </View>
      </View>

      {/* =========================================================================
          WHOLESALE SLAB OFFERS MODAL (Landscape Mode matching Image 2)
         ========================================================================= */}
      <Modal
        visible={Boolean(packModalProduct)}
        transparent
        animationType="slide"
        onRequestClose={() => setPackModalProduct(null)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setPackModalProduct(null)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[
              styles.packBottomSheet,
              {
                backgroundColor: isDark ? '#1e293b' : '#ffffff',
                borderTopColor: isDark ? '#334155' : '#e2e8f0',
              },
            ]}
          >
            {/* Modal Header Row */}
            <View style={styles.packModalHeaderRow}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text
                  style={[styles.packModalTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}
                  numberOfLines={2}
                >
                  Wholesale Slab Offers & Quantity Pricing
                </Text>
                <Text style={[styles.packModalSubtitle, { color: theme.textMuted }]} numberOfLines={2}>
                  {packModalProduct?.name} • {getProductUnitLabel(packModalProduct)} • All Slab Offers
                </Text>
              </View>

              <TouchableOpacity
                style={styles.darkCloseCircleBtn}
                onPress={() => setPackModalProduct(null)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.darkCloseCircleBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* View Switcher: Horizontal Landscape Swipe vs Full List */}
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
                  ▤ All Slabs List ({packModalProduct ? getEffectiveTiers(packModalProduct).length : 0})
                </Text>
              </TouchableOpacity>
            </View>

            {/* Slabs Container (True Landscape Mode) */}
            {packModalProduct && (
              <ScrollView
                horizontal={slabViewMode === 'horizontal'}
                showsHorizontalScrollIndicator={false}
                showsVerticalScrollIndicator={slabViewMode === 'list'}
                bounces={true}
                overScrollMode="never"
                nestedScrollEnabled={true}
                decelerationRate={slabViewMode === 'horizontal' ? 'fast' : 'normal'}
                snapToInterval={slabViewMode === 'horizontal' ? 322 : undefined}
                snapToAlignment={slabViewMode === 'horizontal' ? 'start' : undefined}
                style={slabViewMode === 'list' ? { maxHeight: SCREEN_HEIGHT * 0.65 } : undefined}
                contentContainerStyle={
                  slabViewMode === 'horizontal'
                    ? styles.landscapeCardsContainerHorizontal
                    : styles.landscapeCardsContainerVertical
                }
              >
                {getEffectiveTiers(packModalProduct).map((tier, idx) => {
                  const cartItem = cartItems.find((c) => c.product_id === packModalProduct.id);
                  const currentCartQty = Number(cartItem?.quantity || 0);
                  const isBaseRate = tier.packCount === 1;
                  const itemUnit = getProductUnitLabel(packModalProduct);

                  // Active tier logic for packModalProduct
                  const explicitPackSlabKey = selectedSlabByProduct[packModalProduct.id];
                  const allTiers = getEffectiveTiers(packModalProduct);
                  const activeTier = (() => {
                    if (currentCartQty <= 0) return null;
                    if (explicitPackSlabKey) {
                      const found = allTiers.find((t, tIdx) => (t.slab?.id || `tier-${tIdx}`) === explicitPackSlabKey);
                      if (found && currentCartQty >= found.packCount) return found;
                    }
                    if (cartItem?.slab?.id) {
                      const found = allTiers.find((t) => t.slab?.id === cartItem.slab?.id);
                      if (found && currentCartQty >= found.packCount) return found;
                    }
                    return allTiers
                      .filter((t) => currentCartQty >= t.packCount)
                      .sort((a, b) => b.packCount - a.packCount)[0] || null;
                  })();

                  const isThisTierActive = Boolean(activeTier && ((activeTier.slab?.id && activeTier.slab?.id === tier.slab?.id) || activeTier.packCount === tier.packCount));
                  const isOtherTierLocked = Boolean(activeTier && !isThisTierActive);

                  const displayCount = isThisTierActive ? currentCartQty : tier.packCount;
                  const regularTotal = displayCount * Number(packModalProduct.price || 0);
                  const tierTotal = isThisTierActive ? Math.round(displayCount * tier.unitPrice * 10) / 10 : tier.totalPrice;
                  const discPct = regularTotal > tierTotal ? Math.round(((regularTotal - tierTotal) / regularTotal) * 100) : 0;

                  return (
                    <View
                      key={idx}
                      style={[
                        slabViewMode === 'horizontal' ? styles.landscapeCardHorizontal : styles.landscapeCardVertical,
                        {
                          backgroundColor: isDark ? '#0f172a' : '#ffffff',
                          borderColor: isThisTierActive ? '#15803d' : (isDark ? '#334155' : '#e2e8f0'),
                          borderWidth: isThisTierActive ? 2 : 1,
                          opacity: isOtherTierLocked ? 0.5 : 1,
                        },
                      ]}
                    >
                      {/* Left: Product Thumbnail Box with Min Qty Badge */}
                      <View
                        style={[
                          styles.landscapeThumbBox,
                          { backgroundColor: isDark ? '#1e293b' : '#f8fafc' },
                        ]}
                      >
                        <View style={[styles.landscapeMinQtyBadge, isThisTierActive && { backgroundColor: '#15803d' }]}>
                          <Text style={styles.landscapeMinQtyLabel}>Units</Text>
                          <Text style={styles.landscapeMinQtyNum}>{tier.packCount}</Text>
                        </View>

                        <Image
                          source={{ uri: packModalProduct.image_url || DEFAULT_PRODUCT_IMAGE }}
                          style={styles.landscapeThumbImg}
                          resizeMode="contain"
                        />
                      </View>

                      {/* Right: Slab Details */}
                      <View style={styles.landscapeDetailsRight}>
                        {/* Title, Discount Pill & ADD Button Row */}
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
                                <View style={[styles.cardSlabMiniBadge, isThisTierActive && { backgroundColor: '#15803d' }]}>
                                  <Text style={styles.cardSlabMiniBadgeText}>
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
                            /* ACTIVE SLAB: ALLOW INCREASING / DECREASING QUANTITY */
                            <View style={styles.slabActiveStepperContainer}>
                              <TouchableOpacity
                                activeOpacity={0.7}
                                style={styles.slabStepperBtn}
                                onPress={() => {
                                  const step = tier.packCount;
                                  const nextQ = currentCartQty - step;
                                  if (nextQ < tier.packCount) {
                                    if (onSetSlabQuantity) {
                                      onSetSlabQuantity(packModalProduct, 0, null);
                                    } else if (onRemoveItem) {
                                      onRemoveItem(packModalProduct.id);
                                    }
                                    setSelectedSlabByProduct((prev) => {
                                      const copy = { ...prev };
                                      delete copy[packModalProduct.id];
                                      return copy;
                                    });
                                  } else {
                                    if (onSetSlabQuantity) {
                                      onSetSlabQuantity(packModalProduct, nextQ, tier.slab);
                                    }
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
                                  const step = tier.packCount;
                                  const nextQ = currentCartQty + step;
                                  if (onSetSlabQuantity) {
                                    onSetSlabQuantity(packModalProduct, nextQ, tier.slab);
                                  }
                                }}
                              >
                                <Text style={styles.slabStepperBtnPlusText}>+</Text>
                              </TouchableOpacity>
                            </View>
                          ) : isOtherTierLocked ? (
                            /* OTHER SLABS LOCKED */
                            <View style={styles.slabLockedBtn}>
                              <Text style={styles.slabLockedIcon}>🔒</Text>
                              <Text style={styles.slabLockedBtnText}>Locked</Text>
                            </View>
                          ) : (
                            /* UNSELECTED SLAB */
                            <TouchableOpacity
                              activeOpacity={0.7}
                              style={styles.landscapeCardAddBtn}
                              onPress={() => {
                                setSelectedSlabByProduct((prev) => ({
                                  ...prev,
                                  [packModalProduct.id]: tier.slab?.id || `tier-${idx}`,
                                }));
                                if (tier.slab && onSetSlabQuantity) {
                                  onSetSlabQuantity(packModalProduct, tier.packCount, tier.slab);
                                } else if (onAddToCart) {
                                  onAddToCart(packModalProduct, tier.packCount, tier.slab);
                                }
                              }}
                            >
                              <Text style={styles.landscapeCardAddBtnText}>
                                {isBaseRate ? 'Add 1' : `Add ${tier.packCount}`}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>

                        {/* Price & MRP Row */}
                        <View style={styles.landscapeCardPriceRow}>
                          <Text style={[styles.landscapeCardPriceVal, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                            ₹{tier.unitPrice}/ea
                          </Text>
                          {Boolean(tier.unitMrp && tier.unitMrp > tier.unitPrice) && (
                            <Text style={styles.landscapeCardMrpVal}>
                              MRP ₹{tier.unitMrp}
                            </Text>
                          )}
                        </View>

                        {/* Total Cost with strikethrough if discounted */}
                        <Text style={[styles.landscapeCardTotalText, { color: isDark ? '#94a3b8' : '#475569' }]}>
                          Total: {discPct > 0 && (
                            <Text style={{ textDecorationLine: 'line-through', color: '#94a3b8' }}>
                              ₹{regularTotal}{' '}
                            </Text>
                          )}
                          <Text style={{ color: BRAND_ORANGE, fontWeight: '800' }}>₹{tier.totalPrice}</Text> ({tier.packCount} units)
                        </Text>

                        {/* Bottom Tag Pill */}
                        <View
                          style={[
                            styles.landscapeCardTagPill,
                            {
                              backgroundColor: isBaseRate
                                ? (isDark ? 'rgba(234, 88, 12, 0.12)' : '#fff7ed')
                                : (isDark ? 'rgba(234, 88, 12, 0.15)' : '#fff7ed'),
                              borderColor: isBaseRate
                                ? (isDark ? '#c2410c' : '#fed7aa')
                                : (isDark ? '#c2410c' : '#fdba74'),
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 9.5, marginRight: 4 }}>🏷️</Text>
                          <Text
                            style={[
                              styles.landscapeCardTagText,
                              { color: isDark ? '#fb923c' : '#c2410c' },
                            ]}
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
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* =========================================================================
          PRODUCT DETAILS MODAL (Opened upon clicking image/card)
          100% mirrors the exact screenshots provided by the user (Images 1, 2, 3)
         ========================================================================= */}
      <Modal
        visible={Boolean(detailModalProduct)}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailModalProduct(null)}
      >
        <View style={styles.detailModalBackdrop}>
          {detailModalProduct && (() => {
            const activeVariant = detailModalProduct;
            const meta = parseProductMetadata(activeVariant.description);
            const unitPrice = Number(activeVariant.price || 0);
            const mrp = Number(activeVariant.mrp || 0);
            const inStock = activeVariant.stock > 0;
            const realSlabs = Array.isArray(activeVariant.slabs)
              ? activeVariant.slabs.filter((s) => isSlabActive(s))
              : [];
            const tiers = getEffectiveTiers(activeVariant);
            const baseTier: EffectiveTier = {
              packCount: 1,
              title: '1 Unit (Base Rate)',
              unitPrice,
              totalPrice: unitPrice,
              unitMrp: mrp > unitPrice ? mrp : Math.round(unitPrice * 1.25) || unitPrice,
              totalMrp: mrp > unitPrice ? mrp : Math.round(unitPrice * 1.25) || unitPrice,
              slabOfferLabel: 'Standard Rate',
              slab: null,
            };
            const selectedTier = (tiers && tiers.length > selectedDetailPackIdx ? tiers[selectedDetailPackIdx] : null) || tiers?.[0] || baseTier;
            const hasWholesaleTiers = tiers.filter((t) => t.packCount > 1).length > 0;

            const cartItem = cartItems.find((c) => c.product_id === activeVariant.id);
            const currentCartQty = Number(cartItem?.quantity || 0);

            // Determine active slab for this product
            const explicitSlabKey = selectedSlabByProduct[activeVariant.id];
            const activeSlab = (() => {
              if (currentCartQty <= 0) return null;
              if (explicitSlabKey) {
                const found = realSlabs.find((s, idx) => (s.id || `slab-${idx}`) === explicitSlabKey);
                if (found && currentCartQty >= Number(found.min_quantity || 0)) {
                  return found;
                }
              }
              if (cartItem?.slab?.id) {
                const found = realSlabs.find((s) => s.id === cartItem.slab?.id);
                if (found && currentCartQty >= Number(found.min_quantity || 0)) {
                  return found;
                }
              }
              return (
                [...realSlabs]
                  .filter((s) => currentCartQty >= Number(s.min_quantity || 0))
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
            const galleryVariants =
              modalGroup && modalGroup.variants.length > 0 ? modalGroup.variants : [activeVariant];
            const BLINKIT_GREEN = '#0c831f';
            const actionGreen = isDark ? '#22c55e' : BLINKIT_GREEN;

            return (
              <View
                style={[
                  styles.detailModalContainer,
                  {
                    backgroundColor: isDark ? '#0b1120' : '#f8fafc',
                    borderTopColor: isDark ? '#334155' : '#e2e8f0',
                  },
                ]}
              >
                {/* Top Modal Grabber + Floating Close Bar */}
                <View
                  style={[
                    styles.detailTopChrome,
                    {
                      backgroundColor: isDark ? '#0f172a' : '#ffffff',
                      borderBottomColor: isDark ? '#1e293b' : '#f1f5f9',
                    },
                  ]}
                >
                  <View style={styles.detailGrabber} />
                  <View style={styles.detailChromeRow}>
                    <View
                      style={[
                        styles.detailLiveStockChip,
                        {
                          backgroundColor: inStock
                            ? (isDark ? 'rgba(34, 197, 94, 0.14)' : '#f0fdf4')
                            : (isDark ? 'rgba(239, 68, 68, 0.16)' : '#fef2f2'),
                          borderColor: inStock
                            ? (isDark ? 'rgba(34, 197, 94, 0.30)' : '#bbf7d0')
                            : (isDark ? 'rgba(248, 113, 113, 0.30)' : '#fecaca'),
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.detailStockDot,
                          { backgroundColor: inStock ? actionGreen : '#dc2626' },
                        ]}
                      />
                      <Text
                        style={[
                          styles.detailLiveStockText,
                          { color: inStock ? actionGreen : '#dc2626' },
                        ]}
                      >
                        {inStock ? `${activeVariant.stock} Units in Depot` : 'Out of Stock'}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={[
                        styles.modalCircularCloseBtn,
                        {
                          backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                          borderColor: isDark ? '#334155' : '#e2e8f0',
                        },
                      ]}
                      onPress={() => setDetailModalProduct(null)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Text style={[styles.modalCircularCloseText, { color: isDark ? '#e2e8f0' : '#334155' }]}>✕</Text>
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
                      styles.detailHeroStageWrapper,
                      { backgroundColor: isDark ? '#0f172a' : '#ffffff' },
                    ]}
                  >
                    <View
                      style={[
                        styles.modalHeroImageCard,
                        {
                          backgroundColor: isDark ? '#162033' : '#f4f6fb',
                          borderColor: isDark ? '#1e293b' : '#e8edf5',
                        },
                      ]}
                    >
                      {/* Top-Left Savings Badge */}
                      {discountPct > 0 && (
                        <View style={styles.detailHeroDiscountPill}>
                          <Text style={styles.detailHeroDiscountText}>{discountPct}% OFF</Text>
                        </View>
                      )}

                      {/* Top-Right Bulk Slabs Pill */}
                      {realSlabs.length > 0 && (
                        <View style={styles.detailHeroSlabsPill}>
                          <Text style={styles.detailHeroSlabsText}>
                            🔥 {realSlabs.length} Bulk {realSlabs.length === 1 ? 'Slab' : 'Slabs'}
                          </Text>
                        </View>
                      )}

                      <Image
                        source={{ uri: activeVariant.image_url || DEFAULT_PRODUCT_IMAGE }}
                        style={styles.modalHeroImage}
                        resizeMode="contain"
                      />

                      {!inStock && (
                        <View style={styles.detailOutOverlay}>
                          <Text style={styles.detailOutText}>Currently Out of Stock</Text>
                        </View>
                      )}
                    </View>

                    {/* Variant / Gallery Thumbnail Carousel */}
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.thumbnailWrapper}
                    >
                      {galleryVariants.map((gv) => {
                        const isThumbActive = gv.id === activeVariant.id;
                        return (
                          <TouchableOpacity
                            key={`thumb-${gv.id}`}
                            activeOpacity={0.8}
                            onPress={() => {
                              setDetailModalProduct(gv);
                              setSelectedDetailPackIdx(0);
                              const groupKey = (gv.name || '').trim().toLowerCase();
                              setSelectedVariants((prev) => ({
                                ...prev,
                                [groupKey]: gv.id,
                              }));
                            }}
                            style={[
                              styles.thumbnailBox,
                              {
                                backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                                borderColor: isThumbActive ? actionGreen : (isDark ? '#334155' : '#e2e8f0'),
                                borderWidth: isThumbActive ? 2 : 1,
                              },
                            ]}
                          >
                            <Image
                              source={{ uri: gv.image_url || DEFAULT_PRODUCT_IMAGE }}
                              style={styles.thumbnailImage}
                              resizeMode="contain"
                            />
                            {galleryVariants.length > 1 && (
                              <Text
                                style={[
                                  styles.thumbnailMrpTag,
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

                  {/* ── 2. TITLE, BRAND & VARIANT PACK SELECTOR CARD ── */}
                  <View
                    style={[
                      styles.detailInfoSectionCard,
                      {
                        backgroundColor: isDark ? '#0f172a' : '#ffffff',
                        borderColor: isDark ? '#1e293b' : '#e8edf5',
                      },
                    ]}
                  >
                    <View style={styles.modalCategoryRow}>
                      <View
                        style={[
                          styles.modalBrandBadge,
                          { backgroundColor: isDark ? 'rgba(240, 100, 28, 0.16)' : '#fff7ed' },
                        ]}
                      >
                        <Text style={[styles.modalBrandBadgeText, { color: BRAND_ORANGE }]}>
                          {deriveBrand(activeVariant.name)}
                        </Text>
                      </View>
                      <Text style={styles.modalCategoryDot}>•</Text>
                      <Text style={[styles.modalCategoryName, { color: theme.textMuted }]}>
                        {activeVariant.category || 'Beverages'}
                      </Text>
                      <View style={styles.detailVerifiedBadge}>
                        <Text style={styles.detailVerifiedText}>✓ 100% Authentic</Text>
                      </View>
                    </View>

                    <Text style={[styles.modalProductTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                      {activeVariant.name}
                    </Text>

                    <Text style={[styles.modalDescriptionText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                      {descriptionLine}
                    </Text>

                    {/* Variant MRP Selector Chips */}
                    {modalGroup && modalGroup.variants.length > 1 && (
                      <View style={{ marginTop: 10 }}>
                        <Text style={[styles.detailSubLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                          SELECT PACK / MRP VARIANT
                        </Text>
                        <View style={styles.modalVariantPillsRow}>
                          {modalGroup.variants.map((v) => {
                            const isSelected = v.id === activeVariant.id;
                            const vHasSlabs = Array.isArray(v.slabs) && v.slabs.some((s) => isSlabActive(s));
                            return (
                              <TouchableOpacity
                                key={v.id}
                                activeOpacity={0.8}
                                onPress={() => {
                                  setDetailModalProduct(v);
                                  setSelectedDetailPackIdx(0);
                                  const groupKey = (v.name || '').trim().toLowerCase();
                                  setSelectedVariants((prev) => ({
                                    ...prev,
                                    [groupKey]: v.id,
                                  }));
                                }}
                                style={[
                                  styles.modalVariantPill,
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
                                    styles.modalVariantPillText,
                                    { color: isSelected ? actionGreen : (isDark ? '#cbd5e1' : '#334155') },
                                  ]}
                                >
                                  ₹{v.mrp} MRP{vHasSlabs ? ' 🔥' : ''}
                                </Text>
                                {isSelected && (
                                  <View style={[styles.modalVariantDotFilled, { backgroundColor: actionGreen }]} />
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
                        styles.modalPricingCard,
                        {
                          backgroundColor: isDark ? '#162033' : '#f8fafc',
                          borderColor: isDark ? '#334155' : '#e2e8f0',
                        },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.modalPricingLabel}>WHOLESALE UNIT RATE</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7, flexWrap: 'wrap' }}>
                          <Text style={[styles.modalPriceBold, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                            ₹{unitPrice}
                          </Text>
                          {Boolean(mrp) && (
                            <Text style={styles.modalMrpPieceText}>
                              MRP ₹{mrp}/pc
                            </Text>
                          )}
                          {savingsPerUnit > 0 && (
                            <View style={styles.detailSaveBadge}>
                              <Text style={styles.detailSaveBadgeText}>Save ₹{savingsPerUnit}</Text>
                            </View>
                          )}
                        </View>
                      </View>

                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.modalPricingLabel}>PACK UNIT</Text>
                        <Text style={[styles.modalStockValue, { color: isDark ? '#e2e8f0' : '#0f172a' }]}>
                          {unitsPerCase}
                        </Text>
                      </View>
                    </View>

                    {/* 3-Column Blinkit Trust & Spec Highlights */}
                    <View style={styles.detailHighlightsGrid}>
                      {[
                        { icon: '📦', label: 'Pack Size', value: unitsPerCase },
                        { icon: '🚚', label: 'Dispatch', value: 'Patna 24h' },
                        { icon: '🧾', label: 'Tax Billing', value: 'GST Ready' },
                      ].map((hi) => (
                        <View
                          key={hi.label}
                          style={[
                            styles.detailHighlightCell,
                            {
                              backgroundColor: isDark ? '#162033' : '#f8fafc',
                              borderColor: isDark ? '#1e293b' : '#e8edf5',
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 15, marginBottom: 3 }}>{hi.icon}</Text>
                          <Text style={styles.detailHighlightLabel}>{hi.label}</Text>
                          <Text
                            style={[styles.detailHighlightVal, { color: isDark ? '#f8fafc' : '#0f172a' }]}
                            numberOfLines={1}
                          >
                            {hi.value}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>

                  {/* ── 3. ACTIVE SLABS & SPECIFICATIONS ── */}
                  <View style={styles.detailSectionPadded}>
                    {/* AVAILABLE BULK SLAB OFFERS (Shown prominently first if active slabs exist) */}
                    {realSlabs.length > 0 && (
                      <View
                        style={[
                          styles.bulkSlabTicketCard,
                          {
                            backgroundColor: isDark ? '#0f172a' : '#ffffff',
                            borderColor: isDark ? '#334155' : '#fed7aa',
                          },
                        ]}
                      >
                        <View style={styles.bulkSlabTicketHeader}>
                          <Text style={{ fontSize: 14, marginRight: 6 }}>🏷️</Text>
                          <Text style={styles.bulkSlabTicketHeaderText}>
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

                          // Live pricing based on active quantity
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
                                styles.slabTicketRow,
                                sIdx < realSlabs.length - 1 && styles.slabTicketBorderBottom,
                                isOtherSlabLocked && { opacity: 0.5 },
                              ]}
                            >
                              <View style={styles.slabTicketRowTop}>
                                <Text style={[styles.slabTicketBuyQty, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                                  Buy {qty}+ units
                                </Text>
                                <View style={[styles.slabTicketDiscountBadge, isThisSlabActive && { backgroundColor: '#bbf7d0' }]}>
                                  <Text style={[styles.slabTicketDiscountBadgeText, isThisSlabActive && { color: '#15803d' }]}>
                                    {discType === 'percent' ? `${discVal}% off` : `₹${discVal} off/unit`}
                                    {isThisSlabActive ? ' • ACTIVE' : ''}
                                  </Text>
                                </View>
                              </View>

                              {slab.start_date && slab.end_date && (
                                <Text style={styles.slabTicketValidityText}>
                                  Validity: {formatDate(slab.start_date)} to {formatDate(slab.end_date)}
                                </Text>
                              )}

                              <View style={styles.slabTicketRowBottom}>
                                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                                  <Text style={styles.slabTicketPricePrefix}>Price: </Text>
                                  <Text style={styles.slabTicketTotalBefore}>₹{totalBefore}</Text>
                                  <Text style={styles.slabTicketTotalAfter}> ₹{totalAfter}</Text>
                                  {isThisSlabActive && (
                                    <Text style={{ fontSize: 10.5, color: '#15803d', fontWeight: '700', marginLeft: 4 }}>
                                      ({displayQty} units)
                                    </Text>
                                  )}
                                </View>

                                {isThisSlabActive ? (
                                  /* ACTIVE SLAB: ALLOW USER TO INCREASE / DECREASE IN MULTIPLES OF SLAB QUANTITY */
                                  <View style={styles.slabActiveStepperContainer}>
                                    <TouchableOpacity
                                      activeOpacity={0.7}
                                      style={styles.slabStepperBtn}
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
                                        } else {
                                          if (onSetSlabQuantity) {
                                            onSetSlabQuantity(activeVariant, nextQ, slab);
                                          }
                                        }
                                      }}
                                    >
                                      <Text style={styles.slabStepperBtnMinusText}>−</Text>
                                    </TouchableOpacity>

                                    <View style={styles.slabStepperQtyBox}>
                                      <Text style={styles.slabStepperQtyNum}>{currentCartQty}</Text>
                                      <Text style={styles.slabStepperQtyLabel}>UNITS</Text>
                                    </View>

                                    <TouchableOpacity
                                      activeOpacity={0.7}
                                      style={[styles.slabStepperBtn, styles.slabStepperBtnPlus]}
                                      onPress={() => {
                                        const step = qty;
                                        const nextQ = currentCartQty + step;
                                        if (nextQ <= (activeVariant.stock || 999999)) {
                                          if (onSetSlabQuantity) {
                                            onSetSlabQuantity(activeVariant, nextQ, slab);
                                          }
                                        }
                                      }}
                                    >
                                      <Text style={styles.slabStepperBtnPlusText}>+</Text>
                                    </TouchableOpacity>
                                  </View>
                                ) : isOtherSlabLocked ? (
                                  /* OTHER SLABS ARE LOCKED */
                                  <View style={styles.slabLockedBtn}>
                                    <Text style={styles.slabLockedIcon}>🔒</Text>
                                    <Text style={styles.slabLockedBtnText}>Locked</Text>
                                  </View>
                                ) : (
                                  /* UNSELECTED SLAB: CAN BE SELECTED */
                                  <TouchableOpacity
                                    style={styles.slabTicketAddBtn}
                                    activeOpacity={0.8}
                                    onPress={() => {
                                      setSelectedSlabByProduct((prev) => ({
                                        ...prev,
                                        [activeVariant.id]: slab.id || `slab-${sIdx}`,
                                      }));
                                      if (onSetSlabQuantity) {
                                        onSetSlabQuantity(activeVariant, qty, slab);
                                      } else if (onAddToCart) {
                                        onAddToCart(activeVariant, qty, slab);
                                      }
                                    }}
                                  >
                                    <Text style={styles.slabTicketAddBtnText}>
                                      Add {qty}
                                    </Text>
                                  </TouchableOpacity>
                                )}
                              </View>

                              {isOtherSlabLocked && (
                                <Text style={styles.slabLockedRowNotice}>
                                  🔒 Locked: Buy {activeSlab?.min_quantity || 0}+ units slab offer is active
                                </Text>
                              )}
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  )}

                    <View style={styles.specificationsSection}>
                      <Text style={[styles.specificationsHeading, { color: isDark ? '#e2e8f0' : '#0f172a' }]}>
                        Product Specifications
                      </Text>
                      <View
                        style={[
                          styles.specificationsCard,
                          {
                            backgroundColor: isDark ? '#0f172a' : '#ffffff',
                            borderColor: isDark ? '#1e293b' : '#e8edf5',
                          },
                        ]}
                      >
                        <View style={styles.specificationRow}>
                          <Text style={[styles.specLabel, { color: theme.textMuted }]}>
                            Units per Case
                          </Text>
                          <Text style={[styles.specValue, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                            {unitsPerCase}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.specificationRow,
                            { borderTopWidth: 1, borderTopColor: isDark ? '#1e293b' : '#f1f5f9', marginTop: 6, paddingTop: 8 },
                          ]}
                        >
                          <Text style={[styles.specLabel, { color: theme.textMuted }]}>
                            Stock Availability
                          </Text>
                          <Text style={[styles.specValue, { color: inStock ? actionGreen : '#dc2626' }]}>
                            {activeVariant.stock || 0} Units
                          </Text>
                        </View>
                        {otherSpecs.map(([k, v]) => (
                          <View
                            key={k}
                            style={[
                              styles.specificationRow,
                              { borderTopWidth: 1, borderTopColor: isDark ? '#1e293b' : '#f1f5f9', marginTop: 6, paddingTop: 8 },
                            ]}
                          >
                            <Text style={[styles.specLabel, { color: theme.textMuted }]}>
                              {k}
                            </Text>
                            <Text style={[styles.specValue, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                              {String(v)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>



                  {/* =========================================================
                      BRAND TRUST CARDS & SAME BRAND PRODUCTS
                     ========================================================= */}
                  <View style={styles.trustCardsContainer}>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      style={[
                        styles.trustCard,
                        {
                          backgroundColor: isDark ? '#1e293b' : '#ffffff',
                          borderColor: isDark ? '#334155' : '#e2e8f0',
                        },
                      ]}
                      onPress={() => handleViewAllBrandProducts(deriveBrand(activeVariant.name))}
                    >
                      <View style={styles.trustCardLeft}>
                        <Text style={{ fontSize: 20 }}>✨</Text>
                        <View style={{ marginLeft: 10, flex: 1, marginRight: 8 }}>
                          <Text style={[styles.trustCardTitle, { color: isDark ? '#ffffff' : '#0f172a' }]} numberOfLines={1}>
                            {deriveBrand(activeVariant.name)}
                          </Text>
                          <Text style={styles.trustCardSubtitle} numberOfLines={2}>
                            Authorized Wholesale Distributor Partner
                          </Text>
                        </View>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: BRAND_ORANGE }}>
                          View All
                        </Text>
                        <Text style={styles.trustCardChevron}>›</Text>
                      </View>
                    </TouchableOpacity>

                    {(() => {
                      const brand = deriveBrand(activeVariant.name);
                      const sameBrandProducts = products.filter(
                        (p) =>
                          p.id !== activeVariant.id &&
                          deriveBrand(p.name).toLowerCase() === brand.toLowerCase()
                      );

                      if (sameBrandProducts.length === 0) return null;

                      return (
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
                              More from {brand} ({sameBrandProducts.length + 1} items)
                            </Text>
                            <TouchableOpacity
                              onPress={() => handleViewAllBrandProducts(brand)}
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
                                  onPress={() => {
                                    setDetailModalProduct(p);
                                  }}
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
                      );
                    })()}
                  </View>
                  </View>
                </ScrollView>

                {/* =========================================================
                    STICKY BOTTOM DOCK (Blinkit Live Stepper + Total Savings)
                   ========================================================= */}
                {(() => {
                  const dockQty = currentCartQty > 0 ? currentCartQty : 1;
                  const dockDiscVal = activeSlab
                    ? Number(activeSlab.discount_value ?? activeSlab.discount_percentage ?? 0)
                    : 0;
                  const dockDiscType = activeSlab?.discount_type || 'percent';
                  const dockUnitPrice = activeSlab
                    ? (dockDiscType === 'percent'
                        ? unitPrice * (1 - dockDiscVal / 100)
                        : Math.max(0, unitPrice - dockDiscVal))
                    : unitPrice;
                  const dockTotalPrice = Math.round(dockUnitPrice * dockQty);
                  const dockEffectiveMrp = mrp > unitPrice ? mrp : Math.round(unitPrice * 1.25) || unitPrice;
                  const dockTotalMrp = Math.round(dockEffectiveMrp * dockQty);
                  const dockSavings = Math.max(0, dockTotalMrp - dockTotalPrice);

                  return (
                    <View
                      style={[
                        styles.modalStickyBottomDock,
                        isAndroid && { paddingBottom: Math.max(18, androidInsets.bottom + 12) },
                        {
                          backgroundColor: isDark ? '#0f172a' : '#ffffff',
                          borderTopColor: isDark ? '#1e293b' : '#e2e8f0',
                        },
                      ]}
                    >
                      <View style={{ flex: 1, marginRight: 12 }}>
                        <Text
                          style={[
                            styles.dockTierTitle,
                            { color: isDark ? '#cbd5e1' : '#475569' },
                          ]}
                          numberOfLines={1}
                        >
                          {currentCartQty > 0
                            ? `${currentCartQty} Units in Cart${activeSlab ? ` • ${activeSlab.min_quantity}+ Slab` : ''}`
                            : '1 Unit (Base Rate)'}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap', marginTop: 1 }}>
                          <Text style={[styles.dockPriceBold, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                            ₹{dockTotalPrice}
                          </Text>
                          <Text style={styles.dockMrpText}>
                            MRP ₹{dockTotalMrp}
                          </Text>
                          {dockSavings > 0 && (
                            <View style={styles.detailSaveBadge}>
                              <Text style={styles.detailSaveBadgeText}>Save ₹{dockSavings}</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.dockTaxesText}>
                          Inclusive of all taxes
                        </Text>
                      </View>

                      <View style={{ alignItems: 'flex-end', justifyContent: 'center' }}>
                        {currentCartQty > 0 ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <View style={[styles.dockLiveStepper, { backgroundColor: BLINKIT_GREEN }]}>
                              <TouchableOpacity
                                style={styles.dockLiveStepperBtn}
                                onPress={() => onUpdateQuantity?.(activeVariant.id, -1)}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              >
                                <Text style={styles.dockLiveStepperSymbol}>−</Text>
                              </TouchableOpacity>
                              <Text style={styles.dockLiveStepperQty}>{currentCartQty}</Text>
                              <TouchableOpacity
                                style={styles.dockLiveStepperBtn}
                                disabled={currentCartQty >= activeVariant.stock}
                                onPress={() => {
                                  if (currentCartQty < activeVariant.stock) {
                                    onUpdateQuantity?.(activeVariant.id, 1);
                                  }
                                }}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              >
                                <Text style={styles.dockLiveStepperSymbol}>+</Text>
                              </TouchableOpacity>
                            </View>

                            <TouchableOpacity
                              activeOpacity={0.85}
                              style={styles.dockViewCartChip}
                              onPress={() => {
                                setDetailModalProduct(null);
                                navigation.navigate('Cart');
                              }}
                            >
                              <Text style={styles.dockViewCartChipText}>Cart ›</Text>
                            </TouchableOpacity>
                          </View>
                        ) : (
                          <TouchableOpacity
                            activeOpacity={0.85}
                            disabled={!inStock}
                            style={[
                              styles.dockAddToCartBtn,
                              { backgroundColor: BLINKIT_GREEN },
                              !inStock && { backgroundColor: '#94a3b8' },
                            ]}
                            onPress={() => {
                              if (onAddToCart) {
                                onAddToCart(activeVariant, 1, null);
                              }
                            }}
                          >
                            <Text style={styles.dockAddToCartBtnText}>
                              {inStock ? 'Add to Cart' : 'Out of Stock'}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  );
                })()}
              </View>
            );
          })()}
        </View>
      </Modal>

      {/* =========================================================================
          FILTER BOTTOM SHEET MODAL (Handles all filtering from dedicated section)
         ========================================================================= */}
      <Modal
        visible={showFilterModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowFilterModal(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setShowFilterModal(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[
              styles.filterBottomSheet,
              {
                backgroundColor: isDark ? '#111827' : '#ffffff',
                borderColor: isDark ? '#1f2937' : '#e2e8f0',
              },
            ]}
          >
            {/* Modal Header */}
            <View style={[styles.filterModalHeader, { borderBottomColor: isDark ? '#1f2937' : '#f1f5f9' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[styles.filterHeaderIconCircle, { backgroundColor: BRAND_ORANGE_LIGHT }]}>
                  <Text style={{ fontSize: 18 }}>🎛️</Text>
                </View>
                <View>
                  <Text style={[styles.filterModalTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                    Filter & Refine
                  </Text>
                  <Text style={[styles.filterModalSubtitle, { color: theme.textMuted }]}>
                    All product filtering handled here
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => setShowFilterModal(false)}
                style={[styles.filterModalCloseBtn, { backgroundColor: isDark ? '#1f2937' : '#f1f5f9' }]}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={[styles.filterModalCloseBtnText, { color: isDark ? '#ffffff' : '#64748b' }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ maxHeight: '72%' }}
              contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 14 }}
              showsVerticalScrollIndicator={false}
            >
              {/* Category Filter Section */}
              <View style={styles.filterSectionBlock}>
                <View style={styles.filterSectionTitleRow}>
                  <Text style={[styles.filterSectionLabel, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                    Category
                  </Text>
                  {tempCategory !== 'All' && (
                    <TouchableOpacity onPress={() => setTempCategory('All')}>
                      <Text style={[styles.filterSectionResetText, { color: BRAND_ORANGE }]}>Reset</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={styles.filterChipsWrap}>
                  {categories.map((cat) => {
                    const isSelected = tempCategory.toLowerCase() === cat.toLowerCase();
                    return (
                      <TouchableOpacity
                        key={cat}
                        onPress={() => setTempCategory(cat)}
                        style={[
                          styles.filterSelectChip,
                          {
                            backgroundColor: isSelected
                              ? BRAND_ORANGE
                              : isDark
                              ? '#1f2937'
                              : '#f8fafc',
                            borderColor: isSelected
                              ? BRAND_ORANGE
                              : isDark
                              ? '#374151'
                              : '#e2e8f0',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterSelectChipText,
                            { color: isSelected ? '#ffffff' : (isDark ? '#cbd5e1' : '#334155') },
                          ]}
                        >
                          {cat === 'All' ? '⚡ All Products' : cat}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Brand Filter Section */}
              <View style={styles.filterSectionBlock}>
                <View style={styles.filterSectionTitleRow}>
                  <Text style={[styles.filterSectionLabel, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                    Brand
                  </Text>
                  {Boolean(tempBrand) && (
                    <TouchableOpacity onPress={() => setTempBrand(null)}>
                      <Text style={[styles.filterSectionResetText, { color: BRAND_ORANGE }]}>Reset</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={styles.filterChipsWrap}>
                  <TouchableOpacity
                    onPress={() => setTempBrand(null)}
                    style={[
                      styles.filterSelectChip,
                      {
                        backgroundColor: !tempBrand
                          ? BRAND_ORANGE
                          : isDark
                          ? '#1f2937'
                          : '#f8fafc',
                        borderColor: !tempBrand
                          ? BRAND_ORANGE
                          : isDark
                          ? '#374151'
                          : '#e2e8f0',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterSelectChipText,
                        { color: !tempBrand ? '#ffffff' : isDark ? '#cbd5e1' : '#334155' },
                      ]}
                    >
                      🏷️ All Brands
                    </Text>
                  </TouchableOpacity>

                  {brands.map((b) => {
                    const brandName = b?.name || String(b);
                    const isSelected =
                      Boolean(tempBrand) &&
                      tempBrand?.toLowerCase() === brandName.toLowerCase();
                    return (
                      <TouchableOpacity
                        key={b?.id || b?.slug || brandName}
                        onPress={() => setTempBrand(brandName)}
                        style={[
                          styles.filterSelectChip,
                          {
                            backgroundColor: isSelected
                              ? BRAND_ORANGE
                              : isDark
                              ? '#1f2937'
                              : '#f8fafc',
                            borderColor: isSelected
                              ? BRAND_ORANGE
                              : isDark
                              ? '#374151'
                              : '#e2e8f0',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterSelectChipText,
                            { color: isSelected ? '#ffffff' : isDark ? '#cbd5e1' : '#334155' },
                          ]}
                        >
                          {brandName}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Stock & Offer Toggles */}
              <View style={styles.filterSectionBlock}>
                <Text style={[styles.filterSectionLabel, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  Offers & Availability
                </Text>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                  <TouchableOpacity
                    onPress={() => setTempHasSlabsOnly(!tempHasSlabsOnly)}
                    style={[
                      styles.filterToggleCard,
                      {
                        flex: 1,
                        backgroundColor: tempHasSlabsOnly
                          ? (isDark ? 'rgba(240, 100, 28, 0.18)' : '#fff7ed')
                          : isDark
                          ? '#1f2937'
                          : '#f8fafc',
                        borderColor: tempHasSlabsOnly ? BRAND_ORANGE : (isDark ? '#374151' : '#e2e8f0'),
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 18, marginBottom: 4 }}>🏷️</Text>
                    <Text style={[styles.filterToggleCardTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                      Bulk Slabs Only
                    </Text>
                    <Text style={[styles.filterToggleCardSubtitle, { color: theme.textMuted }]}>
                      Products with tier discounts
                    </Text>
                    <View style={[styles.filterMiniCheck, tempHasSlabsOnly && { backgroundColor: BRAND_ORANGE, borderColor: BRAND_ORANGE }]}>
                      {tempHasSlabsOnly && <Text style={{ color: '#ffffff', fontSize: 10, fontWeight: '900' }}>✓</Text>}
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setTempInStockOnly(!tempInStockOnly)}
                    style={[
                      styles.filterToggleCard,
                      {
                        flex: 1,
                        backgroundColor: tempInStockOnly
                          ? (isDark ? 'rgba(240, 100, 28, 0.18)' : '#fff7ed')
                          : isDark
                          ? '#1f2937'
                          : '#f8fafc',
                        borderColor: tempInStockOnly ? BRAND_ORANGE : (isDark ? '#374151' : '#e2e8f0'),
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 18, marginBottom: 4 }}>📦</Text>
                    <Text style={[styles.filterToggleCardTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                      In-Stock Only
                    </Text>
                    <Text style={[styles.filterToggleCardSubtitle, { color: theme.textMuted }]}>
                      Hide zero stock items
                    </Text>
                    <View style={[styles.filterMiniCheck, tempInStockOnly && { backgroundColor: BRAND_ORANGE, borderColor: BRAND_ORANGE }]}>
                      {tempInStockOnly && <Text style={{ color: '#ffffff', fontSize: 10, fontWeight: '900' }}>✓</Text>}
                    </View>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Sort Order Section */}
              <View style={styles.filterSectionBlock}>
                <Text style={[styles.filterSectionLabel, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  Sort By
                </Text>

                <View style={styles.filterChipsWrap}>
                  {[
                    { id: 'default', label: 'Default / Featured' },
                    { id: 'price_asc', label: 'Price: Low to High' },
                    { id: 'price_desc', label: 'Price: High to Low' },
                    { id: 'name_asc', label: 'Name: A to Z' },
                    { id: 'stock_desc', label: 'Available Stock' },
                  ].map((s) => {
                    const isSelected = tempSortBy === s.id;
                    return (
                      <TouchableOpacity
                        key={s.id}
                        onPress={() => setTempSortBy(s.id as any)}
                        style={[
                          styles.filterSelectChip,
                          {
                            backgroundColor: isSelected
                              ? BRAND_ORANGE
                              : isDark
                              ? '#1f2937'
                              : '#f8fafc',
                            borderColor: isSelected
                              ? BRAND_ORANGE
                              : isDark
                              ? '#374151'
                              : '#e2e8f0',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterSelectChipText,
                            { color: isSelected ? '#ffffff' : (isDark ? '#cbd5e1' : '#334155') },
                          ]}
                        >
                          {s.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            {/* Modal Bottom Actions */}
            <View
              style={[
                styles.filterModalFooter,
                {
                  borderTopColor: isDark ? '#1f2937' : '#f1f5f9',
                  backgroundColor: isDark ? '#111827' : '#ffffff',
                },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.filterResetBtn,
                  { borderColor: isDark ? '#374151' : '#cbd5e1' },
                ]}
                onPress={handleResetFilters}
              >
                <Text style={[styles.filterResetBtnText, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                  Reset All
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.filterApplyBtn, { backgroundColor: BRAND_ORANGE }]}
                onPress={handleApplyFilters}
              >
                <Text style={styles.filterApplyBtnText}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  // ---------------------------------------------------------------------------
  // HEADER BAR & DENSITY SWITCHER (Matching Homepage simple colors)
  // ---------------------------------------------------------------------------
  activeFilterChipsContainer: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderBottomWidth: 0.5,
  },
  headerBar: {
    paddingTop: Platform.OS === 'ios' ? 12 : 8,
    paddingBottom: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 0.5,
  },
  searchAndToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchWrapper: {
    flex: 1,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 0,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '400',
    paddingVertical: 0,
  },
  // Top-Right Filter Icon Button
  topRightFilterBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  topRightFilterIcon: {
    fontSize: 17,
  },
  filterBadgeCircle: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: '#ff3b30',
    width: 17,
    height: 17,
    borderRadius: 8.5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  filterBadgeText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '900',
  },

  // Active Filter Badges Row Below Search
  activeFiltersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 6,
    paddingBottom: 2,
  },
  activeFilterChip: {
    backgroundColor: BRAND_ORANGE_LIGHT,
    borderColor: BRAND_ORANGE,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  activeFilterChipText: {
    color: BRAND_ORANGE,
    fontSize: 11,
    fontWeight: '800',
  },
  clearAllFiltersBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  clearAllFiltersText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },

  // Filter Bottom Sheet Modal
  filterBottomSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingTop: 16,
    paddingBottom: 24,
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
  },
  filterModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  filterHeaderIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterModalTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  filterModalSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  filterModalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterModalCloseBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  filterSectionBlock: {
    marginBottom: 16,
  },
  filterSectionTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  filterSectionLabel: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  filterSectionResetText: {
    fontSize: 11,
    fontWeight: '700',
  },
  filterChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  filterSelectChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  filterSelectChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  filterToggleCard: {
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 12,
    position: 'relative',
  },
  filterToggleCardTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  filterToggleCardSubtitle: {
    fontSize: 10.5,
    marginTop: 2,
    lineHeight: 14,
  },
  filterMiniCheck: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterModalFooter: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  filterResetBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterResetBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  filterApplyBtn: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  filterApplyBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
  },

  // ---------------------------------------------------------------------------
  // GRID LIST (6 to 9 products simultaneously visible)
  // ---------------------------------------------------------------------------
  gridContentContainer: {
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 160,
  },
  columnWrapper: {
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  gridCard: {
    borderRadius: 14,
    borderWidth: 0.5,
    elevation: 2,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    overflow: 'hidden',
  },
  cardImageWrapper: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  cardImage: {
    width: '78%',
    height: '82%',
  },
  stockBadgePill: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 100,
    zIndex: 5,
  },
  stockBadgeText: {
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  bulkBadgePill: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 100,
    zIndex: 5,
  },
  bulkBadgeText: {
    color: '#ffffff',
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  outOfStockOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outOfStockText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },

  // Card Content
  cardBody: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  brandText: {
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  categoryDot: {
    color: '#cbd5e1',
    fontSize: 9,
    fontWeight: '800',
  },
  categoryText: {
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  productTitle: {
    fontWeight: '700',
    marginBottom: 2,
    lineHeight: 16,
  },
  productDescriptionText: {
    fontSize: 9.5,
    lineHeight: 12.5,
    fontWeight: '400',
    marginBottom: 3,
  },
  variantChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginBottom: 4,
  },
  variantChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  variantChipText: {
    fontWeight: '800',
  },

  // Slab Offers Inside Product Card
  cardSlabBox: {
    borderWidth: 0.5,
    borderColor: 'rgba(240, 100, 28, 0.25)',
    borderRadius: 10,
    padding: 7,
    marginVertical: 4,
    backgroundColor: 'rgba(240, 100, 28, 0.04)',
  },
  cardSlabHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  cardSlabHeaderText: {
    color: '#d66022',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  cardSlabItemRow: {
    paddingVertical: 2,
  },
  cardSlabItemBorder: {
    borderBottomWidth: 0.5,
    borderBottomColor: 'rgba(240, 100, 28, 0.18)',
    paddingBottom: 4,
    marginBottom: 3,
  },
  cardSlabTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardSlabBuyQty: {
    fontWeight: '800',
  },
  cardSlabMiniBadge: {
    backgroundColor: '#ffedd5',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  cardSlabMiniBadgeText: {
    color: '#c2410c',
    fontWeight: '800',
  },
  cardSlabBottomLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  cardSlabPriceText: {
    color: '#475569',
  },
  cardSlabAddMiniBtn: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  cardSlabAddMiniBtnText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '700',
  },
  cardSlabMoreText: {
    fontSize: 9.5,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 3,
  },

  // Exact Pricing Block
  pricingBlock: {
    marginVertical: 3,
  },
  pricingTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  pricingLabel: {
    fontWeight: '500',
  },
  pricingBoldValue: {
    fontWeight: '800',
  },
  pricingMrpPiece: {
    fontWeight: '500',
  },
  stockUnitsText: {
    fontWeight: '700',
  },

  // Action Button & Bottom Row (Image 1)
  cardBottomActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  cardUnitBadge: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 0.5,
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '48%',
  },
  cardUnitBadgeText: {
    fontWeight: '600',
  },
  cardAddOptionsBtn: {
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    minWidth: 68,
  },
  cardAddOptionsText: {
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  cardAddOptionsSubText: {
    fontWeight: '700',
    marginTop: -1,
  },
  actionRow: {
    marginTop: 4,
  },
  cardAddBtn: {
    borderWidth: 1.5,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  cardAddBtnText: {
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  cardStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 8,
    paddingHorizontal: 6,
    width: '100%',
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
    fontWeight: '800',
  },

  // ---------------------------------------------------------------------------
  // PACK MODAL (WHOLESALE SLAB OFFERS LANDSCAPE MODE - IMAGE 2)
  // ---------------------------------------------------------------------------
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
    paddingBottom: 28,
    maxHeight: SCREEN_HEIGHT * 0.88,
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

  // View Mode Switcher for Landscape vs List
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

  // Landscape Containers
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

  // Horizontal Landscape Slab Cards (width: 310 in swipe mode / 100% in vertical list)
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

  // Left thumbnail box with Min Qty badge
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

  // Right details side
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
  landscapeCardAddBtn: {
    borderWidth: 1.5,
    borderColor: BRAND_ORANGE,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 3.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  landscapeCardAddedBtn: {
    backgroundColor: BRAND_ORANGE,
    borderColor: BRAND_ORANGE,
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

  // ---------------------------------------------------------------------------
  // REDESIGNED BLINKIT-STYLE PRODUCT DETAILS MODAL
  // ---------------------------------------------------------------------------
  detailModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  detailModalContainer: {
    height: '93%',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    overflow: 'hidden',
    elevation: 18,
    position: 'relative',
  },
  detailTopChrome: {
    paddingTop: 8,
    paddingBottom: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  detailGrabber: {
    alignSelf: 'center',
    width: 40,
    height: 4.5,
    borderRadius: 2.5,
    backgroundColor: '#cbd5e1',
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
    borderRadius: 999,
    borderWidth: 1,
  },
  detailStockDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  detailLiveStockText: {
    fontSize: 11,
    fontWeight: '800',
  },
  modalCircularCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCircularCloseText: {
    fontSize: 14,
    fontWeight: '800',
  },
  detailHeroStageWrapper: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
  },
  modalHeroImageCard: {
    height: 235,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  detailHeroDiscountPill: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: '#0c831f',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    zIndex: 10,
  },
  detailHeroDiscountText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  detailHeroSlabsPill: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    zIndex: 10,
  },
  detailHeroSlabsText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontWeight: '900',
  },
  modalHeroImage: {
    width: '84%',
    height: '86%',
  },
  detailOutOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailOutText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  thumbnailWrapper: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
  },
  thumbnailBox: {
    width: 60,
    height: 64,
    borderRadius: 12,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnailImage: {
    width: '100%',
    height: 40,
  },
  thumbnailMrpTag: {
    fontSize: 9.5,
    fontWeight: '800',
    marginTop: 2,
  },
  detailInfoSectionCard: {
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  detailSubLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  modalCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
    flexWrap: 'wrap',
  },
  modalBrandBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 7,
  },
  modalBrandBadgeText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  modalCategoryDot: {
    color: '#cbd5e1',
    fontWeight: '800',
  },
  modalCategoryName: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  detailVerifiedBadge: {
    marginLeft: 'auto',
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  detailVerifiedText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#0c831f',
  },
  modalProductTitle: {
    fontSize: 22,
    fontWeight: '900',
    lineHeight: 28,
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  modalVariantPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginVertical: 6,
  },
  modalVariantPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 11,
    gap: 6,
  },
  modalVariantPillText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  modalVariantDotFilled: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  modalDescriptionText: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
  },
  modalPricingCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 12,
  },
  modalPricingLabel: {
    fontSize: 9.5,
    color: '#94a3b8',
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 3,
  },
  modalPriceBold: {
    fontSize: 22,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  modalMrpPieceText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  detailSaveBadge: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  detailSaveBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0c831f',
  },
  modalStockValue: {
    fontSize: 14,
    fontWeight: '800',
  },
  detailHighlightsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  detailHighlightCell: {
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
  detailSectionPadded: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },

  specificationsSection: {
    marginBottom: 14,
  },
  specificationsHeading: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: -0.2,
    marginBottom: 8,
  },
  specificationsCard: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  specificationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
  },
  specLabel: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  specValue: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  bulkSlabTicketCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  bulkSlabTicketHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  bulkSlabTicketHeaderText: {
    color: '#d66022',
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  dockLiveStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    height: 44,
    paddingHorizontal: 10,
    gap: 12,
  },
  dockLiveStepperBtn: {
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockLiveStepperSymbol: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
  },
  dockLiveStepperQty: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    minWidth: 20,
    textAlign: 'center',
  },
  dockViewCartChip: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1.5,
    borderColor: '#0c831f',
    borderRadius: 12,
    height: 44,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockViewCartChipText: {
    color: '#0c831f',
    fontSize: 13,
    fontWeight: '900',
  },
  slabTicketRow: {
    paddingVertical: 4,
  },
  slabTicketBorderBottom: {
    borderBottomWidth: 1,
    borderBottomColor: '#ebd2aa',
    paddingBottom: 10,
  },
  slabTicketRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  slabTicketBuyQty: {
    fontSize: 13,
    fontWeight: '800',
  },
  slabTicketDiscountBadge: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  slabTicketDiscountBadgeText: {
    color: '#16a34a',
    fontSize: 11.5,
    fontWeight: '800',
  },
  slabTicketValidityText: {
    color: '#94a3b8',
    fontSize: 10.5,
    marginTop: 2,
    marginBottom: 4,
  },
  slabTicketRowBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  slabTicketPricePrefix: {
    fontSize: 11.5,
    color: '#64748b',
  },
  slabTicketTotalBefore: {
    fontSize: 11.5,
    color: '#64748b',
    textDecorationLine: 'line-through',
  },
  slabTicketTotalAfter: {
    fontSize: 13.5,
    fontWeight: '900',
    color: BRAND_ORANGE,
  },
  slabTicketAddBtn: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 8,
  },
  slabTicketAddBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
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
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 1,
    elevation: 1,
  },
  slabStepperBtnPlus: {
    backgroundColor: '#15803d',
  },
  slabStepperBtnMinusText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
    lineHeight: 18,
  },
  slabStepperBtnPlusText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#ffffff',
    lineHeight: 18,
  },
  slabStepperQtyBox: {
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
  },
  slabStepperQtyNum: {
    fontSize: 13,
    fontWeight: '900',
    color: '#15803d',
  },
  slabStepperQtyLabel: {
    fontSize: 8.5,
    fontWeight: '700',
    color: '#15803d',
    marginTop: -2,
    textTransform: 'uppercase',
  },
  slabLockedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    gap: 4,
  },
  slabLockedIcon: {
    fontSize: 11,
  },
  slabLockedBtnText: {
    color: '#94a3b8',
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  slabLockedRowNotice: {
    fontSize: 10,
    color: '#94a3b8',
    fontStyle: 'italic',
    marginTop: 3,
    marginLeft: 2,
  },

  // Horizontal Wholesale Slab Offers (Image 3)
  horizontalSlabsHeading: {
    fontSize: 15,
    fontWeight: '900',
    marginBottom: 10,
  },
  horizontalSlabsScroll: {
    gap: 10,
    paddingBottom: 14,
  },
  horizontalTierCard: {
    width: 148,
    padding: 12,
    borderRadius: 14,
  },
  tierCardTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    marginBottom: 4,
  },
  tierCardUnitPrice: {
    fontSize: 15,
    fontWeight: '900',
  },
  tierCardMrp: {
    fontSize: 11,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
    marginVertical: 2,
  },
  tierCardTotal: {
    fontSize: 11,
    fontWeight: '800',
    marginTop: 2,
  },

  // Brand Trust Cards (Image 3)
  trustCardsContainer: {
    marginVertical: 12,
  },
  trustCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  trustCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  trustIconBox: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trustCardTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  trustCardSubtitle: {
    fontSize: 10.5,
    color: '#64748b',
    marginTop: 1,
  },
  trustCardChevron: {
    fontSize: 18,
    color: '#94a3b8',
  },

  // Sticky Bottom Dock (Image 3)
  modalStickyBottomDock: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    elevation: 8,
  },
  dockTierTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  dockPriceBold: {
    fontSize: 20,
    fontWeight: '900',
  },
  dockMrpText: {
    fontSize: 12,
    color: '#94a3b8',
    textDecorationLine: 'line-through',
  },
  dockTaxesText: {
    fontSize: 10,
    color: '#64748b',
    marginTop: 1,
  },
  dockAddToCartBtn: {
    backgroundColor: BRAND_ORANGE,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 26,
    elevation: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockAddToCartBtnActive: {
    backgroundColor: '#15803d',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 14,
  },
  dockAddToCartBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
  },
  dockAddedBadge: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#86efac',
    marginBottom: 4,
  },
  dockAddedBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#15803d',
    letterSpacing: 0.2,
  },
  standardWholesaleNoticeCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 14,
    marginBottom: 4,
  },
  standardWholesaleIconBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(240, 100, 28, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  standardWholesaleTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 3,
  },
  standardWholesaleSubtitle: {
    fontSize: 12,
    lineHeight: 17,
  },

  // Loading & Empty States
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
  },
  loadingText: {
    fontSize: 12.5,
    marginTop: 12,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  emptySubtitle: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },

  // =========================================================================
  // BRAND DISCOVERY SHOWCASE & INTERACTIVE FILTERING STYLES
  // =========================================================================
  brandDiscoveryContent: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 40,
  },
  brandHeroCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  brandHeroPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(240, 100, 28, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 100,
    marginBottom: 8,
  },
  brandHeroPillText: {
    color: BRAND_ORANGE,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  brandHeroTitle: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  brandHeroSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    marginBottom: 14,
  },
  brandCategoryTabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  brandCategoryTab: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 100,
    borderWidth: 1,
  },
  brandCategoryTabActive: {},
  brandCategoryTabText: {
    fontSize: 12,
    fontWeight: '600',
  },
  brandSearchInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 42,
  },
  brandSearchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  brandGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  brandCard: {
    width: (SCREEN_WIDTH - 36) / 2,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    marginBottom: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  brandLogoBox: {
    height: 72,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    padding: 6,
    borderWidth: 0.5,
    borderColor: '#e2e8f0',
  },
  brandLogoImg: {
    width: '88%',
    height: 52,
  },
  brandCardContent: {
    flex: 1,
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  brandCardName: {
    fontSize: 15,
    fontWeight: '900',
  },
  brandCardTagline: {
    fontSize: 10.5,
    marginBottom: 2,
  },
  brandCardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
    flexWrap: 'wrap',
  },
  brandCategoryPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  brandCategoryPillText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  brandSkuPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  brandSkuPillText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  brandCardCta: {
    borderRadius: 8,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandCardCtaText: {
    fontSize: 11,
    fontWeight: '800',
  },
  brandEmptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  brandEmptyLogoBox: {
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  brandEmptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  brandEmptySubtitle: {
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 18,
  },
  brandResetBtn: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  brandResetBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },

  // Selected Brand View
  selectedBrandHeader: {
    borderBottomWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  selectedBrandTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 0,
  },
  allBrandsBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(240, 100, 28, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  allBrandsBackBtnText: {
    color: BRAND_ORANGE,
    fontSize: 11.5,
    fontWeight: '800',
  },
  selectedBrandBadgeWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginHorizontal: 8,
  },
  selectedBrandMiniLogo: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 0.5,
    borderColor: '#e2e8f0',
  },
  selectedBrandTitle: {
    fontSize: 15,
    fontWeight: '900',
  },
  selectedBrandCountBadge: {
    backgroundColor: 'rgba(240, 100, 28, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  selectedBrandCountText: {
    color: BRAND_ORANGE,
    fontSize: 10.5,
    fontWeight: '800',
  },

  // Blinkit Top Horizontal Brand Strip Styles
  brandTopStrip: {
    borderBottomWidth: 1,
    paddingTop: 6,
    paddingBottom: 2,
  },
  brandTopStripScroll: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 12,
  },
  brandStripItem: {
    alignItems: 'center',
    width: 54,
  },
  brandStripLabel: {
    fontSize: 10,
    marginTop: 4,
    textAlign: 'center',
  },
  brandStripIndicator: {
    width: 30,
    height: 3,
    borderRadius: 1.5,
    marginTop: 4,
  },
  quickFilterStrip: {
    borderBottomWidth: 1,
    paddingVertical: 7,
  },
  quickFilterScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
  },
  quickFilterPill: {
    height: 30,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickFilterText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  catalogStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
  },
  catalogStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  catalogMiniBrandLogoWrap: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catalogStatusTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  catalogCountBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  catalogCountText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  catalogResetChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  catalogResetChipText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  brandCircleBtn: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.07,
    shadowRadius: 3,
    elevation: 2,
    position: 'relative',
  },
  brandCircleBtnActive: {
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 5,
    elevation: 4,
  },
  brandCircleInner: {
    width: 40,
    height: 40,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  brandCircleLogo: {
    width: 32,
    height: 32,
  },
  brandGridContentContainer: {
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 160,
  },
});
