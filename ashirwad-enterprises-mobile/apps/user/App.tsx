import React, { useState, useRef, useEffect, useCallback } from 'react';
import { registerRootComponent } from 'expo';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Animated,
  Dimensions,
  ScrollView,
  Linking,
  Image,
  Platform,
  BackHandler,
  Alert,
} from 'react-native';

const ToastAndroid = (require('react-native') as any).ToastAndroid;
import { SwipeBackContainer } from './src/components/SwipeBackContainer';

const RNLogBox = (require('react-native') as any).LogBox;
if (RNLogBox && RNLogBox.ignoreLogs) {
  RNLogBox.ignoreLogs([
    'Unsupported dashed / dotted border style',
    'Unable to open the Phone app in the simulator',
    'Unable to open the SMS app in the simulator',
    'Unable to open URL: tel:',
    'Unable to open URL: sms:',
    "Cannot find native module 'ExpoSecureStore'",
  ]);
}
import { ThemeProvider, useTheme, BrandColors } from '@ashirwad/theme';
import { AuthProvider, useAuth } from '@ashirwad/auth';
import { OrderItem, Product, ProductSlab } from '@ashirwad/types';
import { cleanCustomerName, isCustomerPremium, isSlabActive } from '@ashirwad/utils';

import { HomeScreen } from './src/screens/HomeScreen';
import { ProductsScreen } from './src/screens/ProductsScreen';
import { CartScreen } from './src/screens/CartScreen';
import { CheckoutScreen } from './src/screens/CheckoutScreen';
import { OrdersScreen } from './src/screens/OrdersScreen';
import { TrackOrderScreen } from './src/screens/TrackOrderScreen';
import { WalletScreen } from './src/screens/WalletScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { ChatbotScreen } from './src/screens/ChatbotScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { AnalyticsScreen } from './src/screens/AnalyticsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { PremiumDashboardScreen } from './src/screens/PremiumDashboardScreen';
import { SupportTicketScreen } from './src/screens/SupportTicketScreen';
import { ChatAssistanceScreen } from './src/screens/ChatAssistanceScreen';
import { LegalPolicyScreen } from './src/screens/LegalPolicyScreen';
import { VersionDetailsScreen } from './src/screens/VersionDetailsScreen';
import { RefundsScreen } from './src/screens/RefundsScreen';
import { MobilePushBanner } from './src/components/MobilePushBanner';
import { pushNotificationService } from './src/services/PushNotificationService';
import { Ashirwad3DLoader } from './src/components/Ashirwad3DLoader';
import { AshirwadChatbotModal } from './src/components/AshirwadChatbotModal';
import { AshirwadChatbotLauncher } from './src/components/AshirwadChatbotLauncher';
import { OutlineBellIcon } from './src/components/OutlineBellIcon';
import { GlassmorphicBottomNav } from './src/components/GlassmorphicBottomNav';
import { AshirwadGlobalHeader } from './src/components/AshirwadGlobalHeader';
import { AshirwadEmailSupportModal } from './src/components/AshirwadEmailSupportModal';
import { productsApi, settingsApi, notificationsApi, addressesApi, walletApi, persistentCache } from '@ashirwad/api';

type Tab = 'Home' | 'Products' | 'Cart' | 'Orders' | 'Wallet' | 'Profile';
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_WIDTH = Math.min(340, Math.floor(SCREEN_WIDTH * 0.84));

function MainApp() {
  const { theme, isDark } = useTheme();
  const { isAuthenticated, user, logout, loading } = useAuth();
  interface StackEntry {
    screen: string;
    params?: any;
  }

  const [currentTab, setCurrentTab] = useState<Tab>('Home');
  const [tabHistory, setTabHistory] = useState<Tab[]>(['Home']);
  const [navigationStack, setNavigationStack] = useState<StackEntry[]>([]);
  const activeStack = navigationStack.length > 0 ? navigationStack[navigationStack.length - 1] : null;

  // Screen-level custom back handler registry (e.g. active checkout payment / modal)
  const screenBackHandlersRef = useRef<Array<() => boolean>>([]);
  const registerBackHandler = useCallback((handler: () => boolean) => {
    screenBackHandlersRef.current.push(handler);
    return () => {
      screenBackHandlersRef.current = screenBackHandlersRef.current.filter((h) => h !== handler);
    };
  }, []);

  const lastNavTimeRef = useRef<number>(0);
  const lastBackPressTimeRef = useRef<number>(0);

  const goBack = useCallback((): boolean => {
    // 1. Run screen-registered back handlers first (highest priority)
    for (let i = screenBackHandlersRef.current.length - 1; i >= 0; i--) {
      try {
        const handled = screenBackHandlersRef.current[i]();
        if (handled) return true;
      } catch (e) {
        console.warn('Error in screen back handler:', e);
      }
    }

    // 2. Pop from screen stack if sub-screens exist
    if (navigationStack.length > 0) {
      setNavigationStack((prev) => prev.slice(0, prev.length - 1));
      return true;
    }

    // 3. Pop from tab history if non-root tab history exists
    if (tabHistory.length > 1) {
      const prevTabs = [...tabHistory];
      prevTabs.pop();
      const targetTab = prevTabs[prevTabs.length - 1] || 'Home';
      setTabHistory(prevTabs);
      setCurrentTab(targetTab);
      return true;
    }

    // 4. If on non-Home tab with empty history, return to Home tab
    if (currentTab !== 'Home') {
      setCurrentTab('Home');
      setTabHistory(['Home']);
      return true;
    }

    // 5. At root Home tab with no history
    return false;
  }, [navigationStack.length, tabHistory, currentTab]);

  const navigate = useCallback((screen: string, params?: any) => {
    const now = Date.now();
    const tabTarget = screen === 'Catalog' ? 'Products' : screen;
    const isTab = (['Home', 'Products', 'Cart', 'Orders', 'Wallet', 'Profile'] as string[]).includes(tabTarget);

    // Instant response: Only debounce duplicate rapid taps to the exact same screen within 80ms
    if (now - lastNavTimeRef.current < 80 && (isTab ? currentTab === tabTarget : activeStack?.screen === screen)) {
      return;
    }
    lastNavTimeRef.current = now;

    setSidebarOpen(false);

    if (isTab) {
      setNavigationStack([]);
      setCurrentTab((prevTab) => {
        if (prevTab !== tabTarget) {
          setTabHistory((prevHistory) => {
            if (prevHistory[prevHistory.length - 1] === tabTarget) {
              return prevHistory;
            }
            return [...prevHistory, tabTarget as Tab];
          });
        }
        return tabTarget as Tab;
      });
    } else {
      setNavigationStack((prev) => {
        const top = prev[prev.length - 1];
        if (top && top.screen === screen && JSON.stringify(top.params) === JSON.stringify(params)) {
          return prev;
        }
        return [...prev, { screen, params }];
      });
    }
  }, []);

  const [cartItems, setCartItems] = useState<OrderItem[]>(() => {
    return persistentCache.getSync<OrderItem[]>('anonymous:cart_items') || [];
  });

  // Restore user-specific cart when user logs in
  useEffect(() => {
    if (user?.id) {
      const savedUserCart = persistentCache.getSync<OrderItem[]>(persistentCache.getUserKey(user.id, 'cart_items'));
      if (Array.isArray(savedUserCart) && savedUserCart.length > 0) {
        setCartItems(savedUserCart);
      }
    }
  }, [user?.id]);

  // Persist cart changes locally with user-isolation
  useEffect(() => {
    const key = user?.id ? persistentCache.getUserKey(user.id, 'cart_items') : 'anonymous:cart_items';
    persistentCache.set(key, cartItems, 7 * 24 * 60 * 60 * 1000);
  }, [cartItems, user?.id]);

  const totalCartUnits = React.useMemo(
    () => cartItems.reduce((acc, i) => acc + (i.quantity || 0), 0),
    [cartItems]
  );

  const cartSubtitle = React.useMemo(() => {
    if (cartItems.length === 0) return undefined;
    const pText = cartItems.length === 1 ? 'product' : 'products';
    const uText = totalCartUnits === 1 ? 'unit' : 'units';
    return `${cartItems.length} ${pText} · ${totalCartUnits} ${uText}`;
  }, [cartItems.length, totalCartUnits]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const loaderFadeAnim = useRef(new Animated.Value(1)).current;
  const [chatbotOpen, setChatbotOpen] = useState(false);
  const [showEmailSupportModal, setShowEmailSupportModal] = useState(false);
  const [branding, setBranding] = useState<{ company_name?: string; operating_territory?: string } | null>(null);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(0);
  const [productSearchQuery, setProductSearchQuery] = useState('');
  const [productActiveFilterCount, setProductActiveFilterCount] = useState(0);
  const openProductFilterRef = useRef<(() => void) | null>(null);

  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [orderActiveFilterCount, setOrderActiveFilterCount] = useState(0);
  const openOrderFilterRef = useRef<(() => void) | null>(null);

  const [drawerWalletBalance, setDrawerWalletBalance] = useState<number>(() => {
    const cached = persistentCache.getSync<any>(persistentCache.getUserKey(user?.id, 'wallet_metrics'));
    return Number(cached?.balance ?? 0);
  });

  useEffect(() => {
    if (user?.id) {
      walletApi.getBalance(user.id).then((w) => {
        if (w && w.balance !== undefined) setDrawerWalletBalance(Number(w.balance));
      }).catch(() => {});
    } else {
      setDrawerWalletBalance(0);
    }
  }, [user?.id, sidebarOpen]);

  useEffect(() => {
    setNavigationStack([]);
    setCurrentTab('Home');
    setTabHistory(['Home']);
    const timer = setTimeout(() => {
      Animated.timing(loaderFadeAnim, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }).start(() => {
        setIsInitialLoading(false);
      });
    }, 350);
    return () => clearTimeout(timer);
  }, []);

  // Animated sliding drawer
  const drawerAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;

  useEffect(() => {
    Animated.timing(drawerAnim, {
      toValue: sidebarOpen ? 0 : -DRAWER_WIDTH,
      duration: 250,
      useNativeDriver: true,
    }).start();
  }, [sidebarOpen]);

  useEffect(() => {
    // Always navigate to Home page and reset navigation stack upon login or opening
    setCurrentTab('Home');
    setTabHistory(['Home']);
    setNavigationStack([]);
    setSidebarOpen(false);
  }, [isAuthenticated]);

  useEffect(() => {
    if (activeStack && (activeStack.screen === 'Catalog' || activeStack.screen === 'Products')) {
      setNavigationStack([]);
      setCurrentTab('Products');
    }
  }, [activeStack]);

  // Push Notification Realtime & Database Sync
  useEffect(() => {
    if (isAuthenticated) {
      pushNotificationService.startRealtimeSubscription(user?.id);

      settingsApi.getBranding().then((b) => {
        if (b) setBranding(b);
      }).catch(() => null);

      if (user?.id) {
        notificationsApi.getNotifications(user.id).then((notifs) => {
          if (Array.isArray(notifs)) {
            const unread = notifs.filter((n) => !n.is_read).length;
            setUnreadNotificationsCount(unread);
          }
        }).catch(() => null);
      }
    } else {
      pushNotificationService.stopSubscription();
    }
    return () => {
      pushNotificationService.stopSubscription();
    };
  }, [isAuthenticated, user?.id]);

  // User Default Delivery Location State (Loaded dynamically from user profile & addresses)
  const [userDefaultAddress, setUserDefaultAddress] = useState<any>(null);

  useEffect(() => {
    if (isAuthenticated && user?.id) {
      addressesApi
        .getUserAddresses(user.id)
        .then((addrs) => {
          if (Array.isArray(addrs) && addrs.length > 0) {
            const def = addrs.find((a: any) => a.is_default) || addrs[0];
            setUserDefaultAddress(def);
          }
        })
        .catch(() => null);
    }
  }, [isAuthenticated, user?.id]);

  const userLocationText = React.useMemo(() => {
    if (userDefaultAddress) {
      const cityOrDistrict =
        userDefaultAddress.district ||
        userDefaultAddress.city ||
        userDefaultAddress.address_line;
      const state = userDefaultAddress.state || '';
      const parts = [cityOrDistrict, state].filter(Boolean);
      if (parts.length > 0) {
        return `📍 ${parts.join(', ')}`;
      }
    }
    if (user?.shop_address) {
      const cleanAddr = user.shop_address.trim();
      return cleanAddr.startsWith('📍') ? cleanAddr : `📍 ${cleanAddr}`;
    }
    return '📍 Patna, Bihar';
  }, [userDefaultAddress, user?.shop_address]);

  useEffect(() => {
    const unsubscribe = pushNotificationService.subscribe(() => {
      setUnreadNotificationsCount((prev) => prev + 1);
    });
    return () => unsubscribe();
  }, []);

  // ——— Hardware/System Back Button Handler ———
  // Priority: sidebar → chatbot → email modal → goBack() (screen handlers / stack / tab) → double-back exit
  useEffect(() => {
    const onBackPress = () => {
      // 1. Close sidebar drawer if open
      if (sidebarOpen) {
        setSidebarOpen(false);
        return true;
      }
      // 2. Close chatbot modal if open
      if (chatbotOpen) {
        setChatbotOpen(false);
        return true;
      }
      // 3. Close email support modal if open
      if (showEmailSupportModal) {
        setShowEmailSupportModal(false);
        return true;
      }
      // 4. Try goBack()
      const handled = goBack();
      if (handled) {
        return true;
      }

      // 5. At root Home screen with no previous history:
      const now = Date.now();
      if (now - lastBackPressTimeRef.current < 2000) {
        return false; // allow Android default exit
      }
      lastBackPressTimeRef.current = now;
      if (Platform.OS === 'android') {
        ToastAndroid.show('Press back again to exit Ashirwad Connect', ToastAndroid.SHORT);
      }
      return true;
    };

    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [sidebarOpen, chatbotOpen, showEmailSupportModal, goBack]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: isDark ? '#0f172a' : '#ffffff' }}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={isDark ? '#0f172a' : '#ffffff'}
          translucent={Platform.OS === 'android'}
        />
        {Platform.OS === 'ios' ? (
          <SafeAreaView style={{ flex: 0, backgroundColor: isDark ? '#0f172a' : '#ffffff' }} />
        ) : (
          <View style={{ height: StatusBar.currentHeight || 28, backgroundColor: isDark ? '#0f172a' : '#ffffff' }} />
        )}
        <Ashirwad3DLoader
          fullscreen
          message="Restoring your secure workspace…"
          subMessage="AUTHORIZED DISTRIBUTOR PARTNER"
        />
      </View>
    );
  }

  if (!isAuthenticated) {
    return (
      <View style={{ flex: 1, backgroundColor: isDark ? '#0b1120' : '#ffffff' }}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={isDark ? '#0b1120' : '#ffffff'}
          translucent={Platform.OS === 'android'}
        />
        {Platform.OS === 'ios' ? (
          <SafeAreaView style={{ flex: 0, backgroundColor: isDark ? '#0b1120' : '#ffffff' }} />
        ) : (
          <View style={{ height: StatusBar.currentHeight || 28, backgroundColor: isDark ? '#0b1120' : '#ffffff' }} />
        )}
        <LoginScreen
          navigation={{ navigate: () => {} }}
          onLoginSuccess={() => {
            setCurrentTab('Home');
            setTabHistory(['Home']);
            setNavigationStack([]);
            setSidebarOpen(false);
          }}
        />
        {isInitialLoading && (
          <Animated.View
            pointerEvents="auto"
            style={[
              { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
              {
                zIndex: 99999,
                opacity: loaderFadeAnim,
              },
            ]}
          >
            <Ashirwad3DLoader
              fullscreen
              message="Loading your wholesale workspace…"
              subMessage="AUTHORIZED DISTRIBUTOR PARTNER"
            />
          </Animated.View>
        )}
      </View>
    );
  }

  const cleanName = cleanCustomerName(user?.full_name);
  const isPremium = isCustomerPremium(user);

  const handleAddToCart = (product: Product, quantity: number, slab?: ProductSlab | null) => {
    setCartItems((prev) => {
      const existing = prev.find((item) => item.product_id === product.id);
      const pr = Number(product.price || 0);
      const effectiveSlabs = Array.isArray(product.slabs) ? product.slabs : [];

      if (existing) {
        const nextQty = existing.quantity + quantity;
        const qualifyingSlab = slab !== undefined ? (slab && isSlabActive(slab) ? slab : null) : (
          effectiveSlabs
            .filter((s) => isSlabActive(s) && nextQty >= Number(s.min_quantity || 0))
            .sort((a, b) => Number(b.min_quantity || 0) - Number(a.min_quantity || 0))[0] || null
        );

        let effUnitPrice = pr;
        if (qualifyingSlab) {
          const dt = qualifyingSlab.discount_type || 'percent';
          const dv = Number(qualifyingSlab.discount_value ?? qualifyingSlab.discount_percentage ?? 0);
          if (dt === 'percent') {
            effUnitPrice = Math.round(pr * (1 - dv / 100) * 100) / 100;
          } else {
            effUnitPrice = Math.max(0, pr - dv);
          }
        }

        return prev.map((item) =>
          item.product_id === product.id
            ? {
                ...item,
                quantity: nextQty,
                unit_price: effUnitPrice,
                line_total: nextQty * effUnitPrice,
                slab: qualifyingSlab,
                base_price: pr,
                mrp: product.mrp || item.mrp,
                image_url: product.image_url || item.image_url,
                slabs: effectiveSlabs,
                category: product.category || item.category,
                description: product.description || item.description,
              }
            : item
        );
      }

      const qualifyingSlab = slab !== undefined ? (slab && isSlabActive(slab) ? slab : null) : (
        effectiveSlabs
          .filter((s) => isSlabActive(s) && quantity >= Number(s.min_quantity || 0))
          .sort((a, b) => Number(b.min_quantity || 0) - Number(a.min_quantity || 0))[0] || null
      );

      let effectiveUnitPrice = pr;
      if (qualifyingSlab) {
        const discountType = qualifyingSlab.discount_type || 'percent';
        const discountVal = Number(qualifyingSlab.discount_value ?? qualifyingSlab.discount_percentage ?? 0);
        if (discountType === 'percent') {
          effectiveUnitPrice = Math.round(pr * (1 - discountVal / 100) * 100) / 100;
        } else {
          effectiveUnitPrice = Math.max(0, pr - discountVal);
        }
      }

      return [
        ...prev,
        {
          product_id: product.id,
          product_name: product.name,
          quantity,
          unit_price: effectiveUnitPrice,
          base_price: pr,
          mrp: product.mrp,
          image_url: product.image_url,
          line_total: quantity * effectiveUnitPrice,
          slab: qualifyingSlab,
          slabs: effectiveSlabs,
          category: product.category,
          description: product.description,
        },
      ];
    });
  };

  const handleSetSlabQuantity = (product: Product, targetQty: number, slab?: ProductSlab | null) => {
    setCartItems((prev) => {
      if (targetQty <= 0) {
        return prev.filter((item) => item.product_id !== product.id);
      }
      const existing = prev.find((item) => item.product_id === product.id);
      const pr = Number(product.price || 0);
      const effectiveSlabs = Array.isArray(product.slabs) ? product.slabs : [];

      const qualifyingSlab = slab !== undefined ? (slab && isSlabActive(slab) ? slab : null) : (
        effectiveSlabs
          .filter((s) => isSlabActive(s) && targetQty >= Number(s.min_quantity || 0))
          .sort((a, b) => Number(b.min_quantity || 0) - Number(a.min_quantity || 0))[0] || null
      );

      let effectiveUnitPrice = pr;
      if (qualifyingSlab) {
        const discountType = qualifyingSlab.discount_type || 'percent';
        const discountVal = Number(qualifyingSlab.discount_value ?? qualifyingSlab.discount_percentage ?? 0);
        if (discountType === 'percent') {
          effectiveUnitPrice = Math.round(pr * (1 - discountVal / 100) * 100) / 100;
        } else {
          effectiveUnitPrice = Math.max(0, pr - discountVal);
        }
      }

      if (existing) {
        return prev.map((item) =>
          item.product_id === product.id
            ? {
                ...item,
                quantity: targetQty,
                unit_price: effectiveUnitPrice,
                line_total: targetQty * effectiveUnitPrice,
                slab: qualifyingSlab,
                base_price: pr,
                mrp: product.mrp || item.mrp,
                image_url: product.image_url || item.image_url,
                slabs: effectiveSlabs,
                category: product.category || item.category,
                description: product.description || item.description,
              }
            : item
        );
      }
      return [
        ...prev,
        {
          product_id: product.id,
          product_name: product.name,
          quantity: targetQty,
          unit_price: effectiveUnitPrice,
          base_price: pr,
          mrp: product.mrp,
          image_url: product.image_url,
          line_total: targetQty * effectiveUnitPrice,
          slab: qualifyingSlab,
          slabs: effectiveSlabs,
          category: product.category,
          description: product.description,
        },
      ];
    });
  };

  const handleSetItemQuantity = (productId: string, targetQty: number) => {
    setCartItems((prev) => {
      if (targetQty <= 0) {
        return prev.filter((item) => item.product_id !== productId);
      }
      return prev.map((item) => {
        if (item.product_id !== productId) return item;
        const pr = Number(item.base_price || item.unit_price || 0);
        const effectiveSlabs = Array.isArray(item.slabs) ? item.slabs : [];

        const qualifyingSlab = effectiveSlabs
          .filter((s) => isSlabActive(s) && targetQty >= Number(s.min_quantity || 0))
          .sort((a, b) => Number(b.min_quantity || 0) - Number(a.min_quantity || 0))[0] || null;

        let effectiveUnitPrice = pr;
        if (qualifyingSlab) {
          const dt = qualifyingSlab.discount_type || 'percent';
          const dv = Number(qualifyingSlab.discount_value ?? qualifyingSlab.discount_percentage ?? 0);
          if (dt === 'percent') {
            effectiveUnitPrice = Math.round(pr * (1 - dv / 100) * 100) / 100;
          } else {
            effectiveUnitPrice = Math.max(0, pr - dv);
          }
        }

        return {
          ...item,
          quantity: targetQty,
          unit_price: effectiveUnitPrice,
          line_total: targetQty * effectiveUnitPrice,
          slab: qualifyingSlab,
        };
      });
    });
  };

  const handleUpdateQuantity = (productId: string, delta: number) => {
    setCartItems((prev) => {
      const item = prev.find((i) => i.product_id === productId);
      if (!item) return prev;
      const nextQty = item.quantity + delta;
      if (nextQty <= 0) {
        return prev.filter((i) => i.product_id !== productId);
      }
      return prev.map((i) => {
        if (i.product_id !== productId) return i;
        const pr = Number(i.base_price || i.unit_price || 0);
        const effectiveSlabs = Array.isArray(i.slabs) ? i.slabs : [];
        const qualifyingSlab = effectiveSlabs
          .filter((s) => isSlabActive(s) && nextQty >= Number(s.min_quantity || 0))
          .sort((a, b) => Number(b.min_quantity || 0) - Number(a.min_quantity || 0))[0] || null;

        let effPrice = pr;
        if (qualifyingSlab) {
          const dt = qualifyingSlab.discount_type || 'percent';
          const dv = Number(qualifyingSlab.discount_value ?? qualifyingSlab.discount_percentage ?? 0);
          if (dt === 'percent') {
            effPrice = Math.round(pr * (1 - dv / 100) * 100) / 100;
          } else {
            effPrice = Math.max(0, pr - dv);
          }
        }

        return {
          ...i,
          quantity: nextQty,
          unit_price: effPrice,
          line_total: nextQty * effPrice,
          slab: qualifyingSlab,
        };
      });
    });
  };

  const handleRemoveItem = (productId: string) => {
    setCartItems((prev) => prev.filter((item) => item.product_id !== productId));
  };

  const handleClearCart = () => {
    setCartItems([]);
  };

  const handleConfirmClearCart = () => {
    if (cartItems.length === 0) return;
    const pText = cartItems.length === 1 ? 'product' : 'products';
    const uText = totalCartUnits === 1 ? 'unit' : 'units';
    Alert.alert(
      'Clear Cart',
      `Are you sure you want to remove all ${totalCartUnits} ${uText} (${cartItems.length} ${pText}) from your cart?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, Clear All',
          style: 'destructive',
          onPress: () => setCartItems([]),
        },
      ]
    );
  };

  const navigation = {
    navigate,
    goBack: () => {
      goBack();
    },
    canGoBack: () => navigationStack.length > 0 || tabHistory.length > 1 || currentTab !== 'Home',
    push: (screen: string, params?: any) => navigate(screen, params),
    pop: () => {
      goBack();
    },
    reset: (screen: string, params?: any) => {
      setNavigationStack([]);
      navigate(screen, params);
    },
    openDrawer: () => setSidebarOpen(true),
    closeDrawer: () => setSidebarOpen(false),
    openChatbot: () => {
      setSidebarOpen(false);
      setChatbotOpen(true);
    },
    registerBackHandler,
    addListener: (_event: string, _callback: () => void) => {
      return () => {};
    },
    removeListener: (_event: string, _callback: () => void) => {},
  };

  const renderScreen = () => {
    if (activeStack && activeStack.screen !== 'Chatbot') {
      switch (activeStack.screen) {
        case 'Checkout':
          return (
            <CheckoutScreen
              navigation={navigation}
              route={{ params: { items: cartItems, onClearCart: handleClearCart, ...(activeStack.params || {}) } }}
              onOpenSidebar={() => setSidebarOpen(true)}
              unreadNotificationsCount={unreadNotificationsCount}
              companyName={branding?.company_name || 'ASHIRWAD ENTERPRISES'}
              territory="Checkout"
            />
          );
        case 'TrackOrder':
          return <TrackOrderScreen navigation={navigation} route={{ params: activeStack.params }} />;
        case 'Notifications':
          return <NotificationsScreen navigation={navigation} />;
        case 'Analytics':
          return <AnalyticsScreen navigation={navigation} />;
        case 'Settings':
          return (
            <SettingsScreen
              navigation={navigation}
              route={{ params: activeStack.params }}
              onOpenSidebar={() => setSidebarOpen(true)}
            />
          );
        case 'PremiumDashboard':
          return (
            <PremiumDashboardScreen
              navigation={navigation}
              onOpenSidebar={() => setSidebarOpen(true)}
              unreadNotificationsCount={unreadNotificationsCount}
              companyName={branding?.company_name || 'ASHIRWAD ENTERPRISES'}
              territory="👑 VIP Partner Portal"
            />
          );
        case 'Chatbot':
          return (
            <ChatbotScreen
              navigation={navigation}
              cartItems={cartItems}
              cartTotal={cartItems.reduce((sum, item) => sum + (item.line_total || ((item.unit_price || 0) * item.quantity)), 0)}
              onAddToCart={handleAddToCart}
            />
          );
        case 'ChatAssistance':
          return <ChatAssistanceScreen navigation={navigation} route={{ params: activeStack.params }} />;
        case 'SupportTicket':
          return <SupportTicketScreen navigation={navigation} route={{ params: activeStack.params }} />;
        case 'LegalPolicy':
          return <LegalPolicyScreen navigation={navigation} route={{ params: activeStack.params }} />;
        case 'VersionDetails':
          return <VersionDetailsScreen navigation={navigation} />;
        case 'Refunds':
          return <RefundsScreen navigation={navigation} />;
        default:
          break;
      }
    }

    switch (currentTab) {
      case 'Home':
        return <HomeScreen navigation={navigation} onOpenSidebar={() => setSidebarOpen(true)} />;
      case 'Products':
        return (
          <ProductsScreen
            navigation={navigation}
            cartItems={cartItems}
            onAddToCart={handleAddToCart}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveItem={handleRemoveItem}
            onSetSlabQuantity={handleSetSlabQuantity}
            searchQuery={productSearchQuery}
            onSearchQueryChange={setProductSearchQuery}
            onRegisterFilterTrigger={(trigger) => {
              openProductFilterRef.current = trigger;
            }}
            onActiveFilterCountChange={setProductActiveFilterCount}
          />
        );
      case 'Cart':
        return (
          <CartScreen
            navigation={navigation}
            items={cartItems}
            onUpdateQuantity={handleUpdateQuantity}
            onSetQuantity={handleSetItemQuantity}
            onRemoveItem={handleRemoveItem}
            onClearCart={handleClearCart}
          />
        );
      case 'Orders':
        return (
          <OrdersScreen
            navigation={navigation}
            searchQuery={orderSearchQuery}
            onSearchQueryChange={setOrderSearchQuery}
            onRegisterFilterTrigger={(trigger) => {
              openOrderFilterRef.current = trigger;
            }}
            onActiveFilterCountChange={setOrderActiveFilterCount}
          />
        );
      case 'Wallet':
        return <WalletScreen navigation={navigation} />;
      case 'Profile':
        return <ProfileScreen navigation={navigation} />;
    }
  };

  const isHome = currentTab === 'Home' && !activeStack;

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#0f172a' : '#ffffff' }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={isDark ? '#0f172a' : '#ffffff'}
        translucent={Platform.OS === 'android'}
      />

      {/* Top Safe Area for status bar */}
      {Platform.OS === 'ios' ? (
        <SafeAreaView
          style={{
            flex: 0,
            backgroundColor: isDark ? 'rgba(15, 23, 42, 0.72)' : 'rgba(255, 255, 255, 0.72)',
          }}
        />
      ) : (
        <View
          style={{
            height: StatusBar.currentHeight || 28,
            backgroundColor: isDark ? '#0f172a' : '#ffffff',
          }}
        />
      )}

      {/* Main App Container */}
      <View style={{ flex: 1, backgroundColor: theme.card }}>

      {/* Global Brand Header - Shown across all primary screens with high aesthetics */}
      {!activeStack && (
        <AshirwadGlobalHeader
          onOpenSidebar={() => setSidebarOpen(true)}
          onOpenNotifications={() => {
            navigation.navigate('Notifications');
            setUnreadNotificationsCount(0);
          }}
          unreadNotificationsCount={unreadNotificationsCount}
          companyName={branding?.company_name}
          territory={branding?.operating_territory}
          title={
            currentTab === 'Orders'
              ? 'Orders'
              : currentTab === 'Cart'
              ? 'Cart'
              : currentTab === 'Products'
              ? 'Product Page'
              : undefined
          }
          subtitle={
            currentTab === 'Cart'
              ? cartSubtitle
              : currentTab === 'Products'
              ? userLocationText
              : undefined
          }
          titleAlign={currentTab === 'Cart' ? 'left' : 'center'}
          rightActionText={
            currentTab === 'Cart' && cartItems.length > 0
              ? 'Clear All'
              : undefined
          }
          onRightAction={
            currentTab === 'Cart' && cartItems.length > 0
              ? handleConfirmClearCart
              : undefined
          }
          rightActionDestructive={currentTab === 'Cart'}
          showNotificationBell={currentTab !== 'Cart' || cartItems.length === 0}
          showSearchAndFilter={!activeStack && (currentTab === 'Products' || currentTab === 'Orders')}
          searchQuery={currentTab === 'Products' ? productSearchQuery : orderSearchQuery}
          onSearchChange={currentTab === 'Products' ? setProductSearchQuery : setOrderSearchQuery}
          onOpenFilter={() => {
            if (currentTab === 'Products') {
              openProductFilterRef.current?.();
            } else if (currentTab === 'Orders') {
              openOrderFilterRef.current?.();
            }
          }}
          activeFilterCount={currentTab === 'Products' ? productActiveFilterCount : orderActiveFilterCount}
          searchPlaceholder={
            currentTab === 'Orders'
              ? 'Search by Order ID or Product name...'
              : 'Search snacks, beverages, chips...'
          }
        />
      )}

      {/* Top Bar if in sub-screen (Exclude Checkout, Notifications, TrackOrder, and PremiumDashboard which have their own rich header) */}
      {activeStack && activeStack.screen !== 'Checkout' && activeStack.screen !== 'Notifications' && activeStack.screen !== 'TrackOrder' && activeStack.screen !== 'PremiumDashboard' && (
        <View style={[styles.subHeader, { backgroundColor: isDark ? '#1e293b' : '#ffffff', borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(60, 60, 67, 0.12)' }]}>
          <TouchableOpacity onPress={navigation.goBack} style={styles.backBtn} activeOpacity={0.7} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Text style={[styles.backChevron, { color: theme.primary }]}>‹</Text>
            <Text style={[styles.backText, { color: theme.primary }]}>Back</Text>
          </TouchableOpacity>
          <Text style={[styles.subTitle, { color: theme.textPrimary }]} numberOfLines={1}>
            {activeStack.screen === 'TrackOrder'
              ? 'Track Order'
              : activeStack.screen === 'SupportTicket'
              ? 'Support & Help Desk'
              : activeStack.screen === 'ChatAssistance'
              ? 'Ticket Chat'
              : activeStack.screen === 'LegalPolicy'
              ? 'Legal & Policies'
              : activeStack.screen === 'Settings'
              ? 'Settings'
              : activeStack.screen === 'VersionDetails'
              ? 'Version & Release Notes'
              : activeStack.screen === 'Refunds'
              ? 'Refund Status & Tracking'
              : activeStack.screen}
          </Text>
          {activeStack.screen === 'Settings' ? (
            <TouchableOpacity
              onPress={() => setSidebarOpen(true)}
              style={[
                styles.subHeaderSidebarBtn,
                {
                  backgroundColor: isDark ? 'rgba(255, 103, 31, 0.15)' : '#fff7ed',
                  borderColor: isDark ? 'rgba(255, 103, 31, 0.35)' : '#fed7aa',
                },
              ]}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={{ fontSize: 13, color: '#ff671f', marginRight: 4 }}>☰</Text>
              <Text style={[styles.subHeaderSidebarText, { color: '#ea580c' }]}>Sidebar</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 68 }} />
          )}
        </View>
      )}

      {/* Screen Body with Native Edge Swipe-to-Go-Back Gesture */}
      <View style={styles.body}>
        {activeStack ? (
          <SwipeBackContainer onBack={navigation.goBack} enabled={true}>
            {renderScreen()}
          </SwipeBackContainer>
        ) : (
          renderScreen()
        )}
      </View>

      {/* Android System 3-Button Navigation Bar Inset / Clearance for Sub-Screens */}
      {Platform.OS === 'android' && Boolean(activeStack) && (
        <View style={{ height: 28, backgroundColor: isDark ? '#0f172a' : '#ffffff' }} />
      )}

      {/* Bottom Navigation Tabs - Ultra-Premium Glassmorphic Pod */}
      {!activeStack && (
        <GlassmorphicBottomNav
          currentTab={
            currentTab === 'Home' ||
            currentTab === 'Products' ||
            currentTab === 'Cart' ||
            currentTab === 'Orders' ||
            currentTab === 'Profile'
              ? currentTab
              : 'Home'
          }
          onSelectTab={(tab) => {
            navigation.navigate(tab);
          }}
          cartCount={cartItems.length}
          profilePhotoUrl={user?.profile_photo_url}
          onOpenAiAssistant={() => setChatbotOpen(true)}
        />
      )}

      {/* Slide-out Sidebar Drawer Overlay */}
      {sidebarOpen && (
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setSidebarOpen(false)}
          style={styles.drawerBackdrop}
        />
      )}

      {/* Sidebar Drawer Panel (iOS 27 Liquid Glass Architecture) */}
      <Animated.View
        style={[
          styles.drawerPanel,
          {
            backgroundColor: isDark ? '#0b1120' : '#ffffff',
            borderRightColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
            transform: [{ translateX: drawerAnim }],
          },
        ]}
      >
        {/* Ambient Luminous Glass Orbs */}
        <View pointerEvents="none" style={styles.drawerAmbientOrb1} />
        <View pointerEvents="none" style={styles.drawerAmbientOrb2} />

        <ScrollView contentContainerStyle={styles.drawerContent} showsVerticalScrollIndicator={false}>
          {/* 1. Header Bar: Brand Logo & Glass Close Button */}
          <View style={styles.drawerTopBar}>
            <View style={styles.drawerCompanyHeader}>
              <View style={styles.drawerCompanyLogoWrapper}>
                <Image
                  source={require('./assets/ashirwad_logo_icon.png')}
                  style={styles.drawerCompanyLogo}
                  resizeMode="contain"
                />
              </View>
              <View>
                <Text style={[styles.drawerCompanyTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  ASHIRWAD
                </Text>
                <Text style={styles.drawerCompanySub}>ENTERPRISES</Text>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setSidebarOpen(false)}
              style={[
                styles.closeDrawerBtn,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
                  borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)',
                },
              ]}
              accessibilityLabel="Close Drawer Navigation"
            >
              <Text style={[styles.closeDrawerText, { color: isDark ? '#cbd5e1' : '#64748b' }]}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* 2. Liquid Glass Profile Card */}
          <View
            style={[
              styles.drawerProfileCard,
              {
                backgroundColor: isDark ? 'rgba(22, 33, 56, 0.68)' : 'rgba(255, 255, 255, 0.76)',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.85)',
              },
            ]}
          >
            <View style={styles.drawerProfileRow}>
              {/* Glowing Concentric Ring Avatar */}
              <View style={styles.drawerAvatarContainer}>
                {user?.profile_photo_url ? (
                  <Image
                    source={{ uri: user.profile_photo_url }}
                    style={styles.drawerAvatarImg}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={[styles.drawerAvatarFallback, { backgroundColor: BrandColors.navy }]}>
                    <Text style={styles.drawerAvatarText}>
                      {(cleanName || 'U').charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}
                {user?.is_verified && (
                  <View style={styles.avatarVerifiedBadge}>
                    <Text style={styles.avatarVerifiedText}>✓</Text>
                  </View>
                )}
              </View>

              <View style={styles.drawerProfileInfo}>
                <Text style={[styles.drawerUserName, { color: isDark ? '#f8fafc' : '#0f172a' }]} numberOfLines={1}>
                  {cleanName}
                </Text>
                <Text style={[styles.drawerUserEmail, { color: isDark ? '#94a3b8' : '#64748b' }]} numberOfLines={1}>
                  {user?.email || 'Commercial Partner'}
                </Text>

                {/* Tier and Status Badges */}
                <View style={styles.drawerBadgeRow}>
                  {isPremium ? (
                    <View style={styles.drawerPremiumBadge}>
                      <Text style={styles.drawerPremiumBadgeText}>👑 VIP DISTRIBUTOR</Text>
                    </View>
                  ) : (
                    <View style={styles.drawerWholesaleBadge}>
                      <Text style={styles.drawerWholesaleBadgeText}>🏢 WHOLESALE PARTNER</Text>
                    </View>
                  )}
                  {user?.is_verified && (
                    <View style={styles.verifiedPill}>
                      <Text style={styles.verifiedPillText}>✓ Verified</Text>
                    </View>
                  )}
                </View>
              </View>
            </View>

            {/* Quick Metrics Dock (Wholesale Wallet & Depot Territory) */}
            <View
              style={[
                styles.drawerStatsCard,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.55)' : 'rgba(241, 245, 249, 0.65)',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)',
                },
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => {
                  setSidebarOpen(false);
                  navigation.navigate('Wallet');
                }}
                style={styles.drawerStatItem}
              >
                <Text style={styles.drawerStatLabel}>WHOLESALE WALLET</Text>
                <Text style={[styles.drawerStatVal, { color: '#ff671f' }]}>
                  ₹{drawerWalletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </Text>
              </TouchableOpacity>

              <View
                style={[
                  styles.drawerStatDivider,
                  { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)' },
                ]}
              />

              <View style={styles.drawerStatItem}>
                <Text style={styles.drawerStatLabel}>DEPOT TERRITORY</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
                  <View style={styles.activeBeaconDot} />
                  <Text style={[styles.drawerStatVal, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                    Bihar Depot
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Section 1: Core Commerce & Fulfillment */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.drawerSectionHeader}>CORE COMMERCE & FULFILLMENT</Text>
          </View>
          <View
            style={[
              styles.drawerGroupCard,
              {
                backgroundColor: isDark ? 'rgba(22, 33, 56, 0.65)' : 'rgba(255, 255, 255, 0.72)',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.75)',
              },
            ]}
          >
            {[
              {
                title: isPremium ? 'VIP Premium Dashboard' : '👑 VIP Membership & Perks',
                icon: '👑',
                iconBg: isDark ? 'rgba(245, 158, 11, 0.22)' : '#fef3c7',
                desc: isPremium ? 'Exclusive perks & priority dispatch' : 'Upgrade to VIP & get free delivery',
                highlight: true,
                onPress: () => navigation.navigate('PremiumDashboard'),
              },
              {
                title: 'Track Order',
                icon: '🚚',
                iconBg: isDark ? 'rgba(255, 103, 31, 0.2)' : '#ffedd5',
                desc: 'Live fulfillment & delivery OTP',
                onPress: () => navigation.navigate('TrackOrder'),
              },
              {
                title: 'Wholesale Wallet',
                icon: '🪙',
                iconBg: isDark ? 'rgba(16, 185, 129, 0.2)' : '#dcfce7',
                desc: 'Balance & instant top-up',
                onPress: () => navigation.navigate('Wallet'),
              },
              {
                title: 'Wholesale Analytics',
                icon: '📊',
                iconBg: isDark ? 'rgba(59, 130, 246, 0.2)' : '#dbeafe',
                desc: 'Spend & savings growth metrics',
                onPress: () => navigation.navigate('Analytics'),
              },
              {
                title: 'Refund Status & Tracking',
                icon: '🛡️',
                iconBg: isDark ? 'rgba(245, 158, 11, 0.2)' : '#fef3c7',
                desc: 'Payment protection & auto-refunds',
                onPress: () => navigation.navigate('Refunds'),
              },
            ].map((item, idx, arr) => (
              <TouchableOpacity
                key={`core-${idx}`}
                activeOpacity={0.7}
                onPress={() => {
                  setSidebarOpen(false);
                  item.onPress();
                }}
                style={[
                  styles.drawerItem,
                  idx < arr.length - 1 && styles.drawerItemBorder,
                  item.highlight && {
                    backgroundColor: isDark ? 'rgba(245, 158, 11, 0.12)' : '#fef3c7',
                  },
                ]}
              >
                <View style={[styles.drawerIconBox, { backgroundColor: item.iconBg }]}>
                  <Text style={styles.drawerItemIcon}>{item.icon}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text
                    style={[
                      styles.drawerItemTitle,
                      { color: item.highlight ? '#b45309' : isDark ? '#f8fafc' : theme.textPrimary },
                    ]}
                  >
                    {item.title}
                  </Text>
                  <Text style={[styles.drawerItemDesc, { color: isDark ? '#94a3b8' : theme.textMuted }]}>
                    {item.desc}
                  </Text>
                </View>
                <Text style={{ color: isDark ? '#64748b' : theme.textMuted, fontSize: 16 }}>›</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Section 2: Settings & Preferences */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.drawerSectionHeader}>SETTINGS & PREFERENCES</Text>
          </View>
          <View
            style={[
              styles.drawerGroupCard,
              {
                backgroundColor: isDark ? 'rgba(22, 33, 56, 0.65)' : 'rgba(255, 255, 255, 0.72)',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.75)',
              },
            ]}
          >
            {[
              {
                sectionKey: 'personal' as const,
                title: 'Professional Information',
                icon: '👤',
                iconBg: isDark ? 'rgba(59, 130, 246, 0.2)' : '#dbeafe',
                desc: 'Commercial identity, manager & phone',
              },
              {
                sectionKey: 'sessions' as const,
                title: 'Active Sessions',
                icon: '🔐',
                iconBg: isDark ? 'rgba(139, 92, 246, 0.2)' : '#ede9fe',
                desc: 'Connected devices & login telemetry',
              },
              {
                sectionKey: 'addresses' as const,
                title: 'Address',
                icon: '📍',
                iconBg: isDark ? 'rgba(239, 68, 68, 0.2)' : '#fee2e2',
                desc: 'Delivery hubs & primary depot',
              },
              {
                sectionKey: 'notifications' as const,
                title: 'Notifications',
                customIcon: (
                  <OutlineBellIcon size={18} color={isDark ? '#f8fafc' : '#291809'} />
                ),
                iconBg: isDark ? 'rgba(245, 158, 11, 0.2)' : '#fef3c7',
                desc: 'Alerts & slab announcements',
              },
              {
                sectionKey: 'appearance' as const,
                title: 'Appearance',
                icon: '🎨',
                iconBg: isDark ? 'rgba(236, 72, 153, 0.2)' : '#fce7f3',
                desc: 'Dark mode, theme & visual styling',
              },
            ].map((item, idx, arr) => {
              const isSelected =
                activeStack?.screen === 'Settings' &&
                (activeStack?.params?.section === item.sectionKey ||
                  (!activeStack?.params?.section && item.sectionKey === 'personal'));

              return (
                <TouchableOpacity
                  key={`settings-sec-${idx}`}
                  activeOpacity={0.7}
                  onPress={() => {
                    setSidebarOpen(false);
                    navigation.navigate('Settings', { section: item.sectionKey });
                  }}
                  style={[
                    styles.drawerItem,
                    idx < arr.length - 1 && styles.drawerItemBorder,
                    isSelected && {
                      backgroundColor: isDark ? 'rgba(255, 103, 31, 0.15)' : '#fff7ed',
                    },
                  ]}
                >
                  <View style={[styles.drawerIconBox, { backgroundColor: item.iconBg }]}>
                    {item.customIcon || (
                      <Text style={styles.drawerItemIcon}>{item.icon}</Text>
                    )}
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text
                        style={[
                          styles.drawerItemTitle,
                          { color: isSelected ? '#ea580c' : isDark ? '#f8fafc' : theme.textPrimary },
                        ]}
                      >
                        {item.title}
                      </Text>
                      {isSelected && <View style={styles.activeSelectionDot} />}
                    </View>
                    <Text style={[styles.drawerItemDesc, { color: isDark ? '#94a3b8' : theme.textMuted }]}>
                      {item.desc}
                    </Text>
                  </View>
                  <Text style={{ color: isSelected ? '#ea580c' : isDark ? '#64748b' : theme.textMuted, fontSize: 16 }}>›</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Section 3: 24/7 Dedicated Support */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.drawerSectionHeader}>24/7 DEDICATED SUPPORT</Text>
          </View>
          <View
            style={[
              styles.drawerGroupCard,
              {
                backgroundColor: isDark ? 'rgba(22, 33, 56, 0.65)' : 'rgba(255, 255, 255, 0.72)',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.75)',
              },
            ]}
          >
            {/* Ashirwad AI Chatbot 24/7 - Hero Highlighted Item */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                setSidebarOpen(false);
                navigation.openChatbot();
              }}
              style={[
                styles.drawerItem,
                styles.drawerItemBorder,
                {
                  backgroundColor: isDark ? 'rgba(255, 103, 31, 0.14)' : '#fff7ed',
                  borderColor: isDark ? 'rgba(255, 103, 31, 0.35)' : '#fed7aa',
                },
              ]}
            >
              <View style={[styles.drawerIconBox, { backgroundColor: isDark ? 'rgba(255, 103, 31, 0.25)' : '#ffedd5' }]}>
                <Text style={styles.drawerItemIcon}>🤖</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.drawerItemTitle, { color: '#ea580c', fontWeight: '800' }]}>
                    Ashirwad AI Chatbot 24/7
                  </Text>
                  <View style={styles.liveAiBadge}>
                    <Text style={styles.liveAiBadgeText}>LIVE</Text>
                  </View>
                </View>
                <Text style={[styles.drawerItemDesc, { color: isDark ? '#fdba74' : '#c2410c' }]}>
                  Instant wholesale AI support & smart assistance
                </Text>
              </View>
              <Text style={{ color: '#ea580c', fontSize: 18, fontWeight: '700' }}>›</Text>
            </TouchableOpacity>

            {[
              {
                title: 'Raise Support Ticket',
                icon: '🎫',
                iconBg: isDark ? 'rgba(245, 158, 11, 0.2)' : '#fef3c7',
                desc: 'Submit issue & track resolution',
                onPress: () => navigation.navigate('SupportTicket'),
              },
              {
                title: 'Ticket Chat Assistance',
                icon: '💬',
                iconBg: isDark ? 'rgba(56, 189, 248, 0.2)' : '#e0f2fe',
                desc: 'Live manager support on active tickets',
                onPress: () => navigation.navigate('ChatAssistance'),
              },
              {
                title: 'Email Support Desk',
                icon: '📧',
                iconBg: isDark ? 'rgba(148, 163, 184, 0.2)' : '#f1f5f9',
                desc: 'ashirwadenterprisesbihar@gmail.com',
                onPress: () => {
                  setSidebarOpen(false);
                  setShowEmailSupportModal(true);
                },
              },
            ].map((item, idx, arr) => (
              <TouchableOpacity
                key={`supp-${idx}`}
                activeOpacity={0.7}
                onPress={() => {
                  setSidebarOpen(false);
                  item.onPress();
                }}
                style={[
                  styles.drawerItem,
                  idx < arr.length - 1 && styles.drawerItemBorder,
                ]}
              >
                <View style={[styles.drawerIconBox, { backgroundColor: item.iconBg }]}>
                  <Text style={styles.drawerItemIcon}>{item.icon}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.drawerItemTitle, { color: isDark ? '#f8fafc' : theme.textPrimary }]}>
                    {item.title}
                  </Text>
                  <Text style={[styles.drawerItemDesc, { color: isDark ? '#94a3b8' : theme.textMuted }]}>
                    {item.desc}
                  </Text>
                </View>
                <Text style={{ color: isDark ? '#64748b' : theme.textMuted, fontSize: 16 }}>›</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Section 4: Commercial Compliance & Legal */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.drawerSectionHeader}>COMMERCIAL COMPLIANCE & LEGAL</Text>
          </View>
          <View
            style={[
              styles.drawerGroupCard,
              {
                backgroundColor: isDark ? 'rgba(22, 33, 56, 0.65)' : 'rgba(255, 255, 255, 0.72)',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.75)',
              },
            ]}
          >
            {[
              {
                title: 'Terms & Conditions',
                icon: '📜',
                iconBg: isDark ? 'rgba(245, 158, 11, 0.15)' : '#fffbeb',
                desc: 'Commercial wholesale agreement',
                onPress: () => navigation.navigate('LegalPolicy', { policy: 'terms' }),
              },
              {
                title: 'Privacy Policy',
                icon: '🔒',
                iconBg: isDark ? 'rgba(59, 130, 246, 0.15)' : '#eff6ff',
                desc: 'Data protection & security',
                onPress: () => navigation.navigate('LegalPolicy', { policy: 'privacy' }),
              },
              {
                title: 'Shipping & Delivery Policy',
                icon: '🚚',
                iconBg: isDark ? 'rgba(16, 185, 129, 0.15)' : '#f0fdf4',
                desc: 'Territory dispatch & logistics',
                onPress: () => navigation.navigate('LegalPolicy', { policy: 'shipping' }),
              },
              {
                title: 'Return & Refund Policy',
                icon: '↩️',
                iconBg: isDark ? 'rgba(239, 68, 68, 0.15)' : '#fef2f2',
                desc: 'Claims, replacement & return rules',
                onPress: () => navigation.navigate('LegalPolicy', { policy: 'refund' }),
              },
              {
                title: 'App Version & Release Notes',
                icon: '📱',
                iconBg: isDark ? 'rgba(34, 197, 94, 0.15)' : '#dcfce7',
                desc: 'v2.7.0 (Build 27) • Complete changelog',
                onPress: () => navigation.navigate('VersionDetails'),
              },
            ].map((item, idx, arr) => (
              <TouchableOpacity
                key={`leg-${idx}`}
                activeOpacity={0.7}
                onPress={() => {
                  setSidebarOpen(false);
                  item.onPress();
                }}
                style={[
                  styles.drawerItem,
                  idx < arr.length - 1 && styles.drawerItemBorder,
                ]}
              >
                <View style={[styles.drawerIconBox, { backgroundColor: item.iconBg }]}>
                  <Text style={styles.drawerItemIcon}>{item.icon}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.drawerItemTitle, { color: isDark ? '#f8fafc' : theme.textPrimary }]}>
                    {item.title}
                  </Text>
                  <Text style={[styles.drawerItemDesc, { color: isDark ? '#94a3b8' : theme.textMuted }]}>
                    {item.desc}
                  </Text>
                </View>
                <Text style={{ color: isDark ? '#64748b' : theme.textMuted, fontSize: 16 }}>›</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Drawer Sign Out */}
          <TouchableOpacity
            activeOpacity={0.8}
            style={[
              styles.drawerLogoutBtn,
              {
                backgroundColor: isDark ? 'rgba(239, 68, 68, 0.12)' : 'rgba(254, 226, 226, 0.7)',
                borderColor: isDark ? 'rgba(239, 68, 68, 0.28)' : 'rgba(252, 165, 165, 0.6)',
              },
            ]}
            onPress={() => {
              setSidebarOpen(false);
              setCurrentTab('Home');
              setTabHistory(['Home']);
              setNavigationStack([]);
              logout();
            }}
          >
            <Text style={styles.drawerLogoutText}>🚪 Sign Out of Account</Text>
          </TouchableOpacity>

          {/* Enterprise Platform Footer Stamp */}
          <TouchableOpacity
            style={styles.drawerFooterStamp}
            activeOpacity={0.7}
            onPress={() => {
              setSidebarOpen(false);
              navigation.navigate('VersionDetails');
            }}
          >
            <Text style={[styles.drawerFooterText, { color: isDark ? '#475569' : '#94a3b8' }]}>
              ASHIRWAD ENTERPRISES • v2.7.0 (Build 27)
            </Text>
            <Text style={[styles.drawerFooterSubText, { color: isDark ? '#334155' : '#cbd5e1' }]}>
              Authorized FMCG & Wholesale Platform • Tap for Notes ›
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </Animated.View>

      {/* Direct AI Wholesale RAG Chatbot is integrated directly into the Glassmorphic Bottom Dock */}

      {/* Direct AI Wholesale RAG Chatbot Modal */}
      <AshirwadChatbotModal
        visible={chatbotOpen}
        onClose={() => setChatbotOpen(false)}
        navigation={navigation}
        cartItems={cartItems}
        cartTotal={cartItems.reduce((sum, item) => sum + (item.line_total || ((item.unit_price || 0) * item.quantity)), 0)}
        onAddToCart={handleAddToCart}
      />

      {/* Professional Wholesale Email Support Modal */}
      <AshirwadEmailSupportModal
        visible={showEmailSupportModal}
        onClose={() => setShowEmailSupportModal(false)}
        user={user}
      />

      {/* Heads-up Mobile Push Notification Banner (System Style) */}
      <MobilePushBanner
        onNavigate={(screen, params) => {
          navigation.navigate(screen, params);
        }}
      />
      </View>

      {isInitialLoading && (
        <Animated.View
          pointerEvents="auto"
          style={[
            { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
            {
              zIndex: 99999,
              opacity: loaderFadeAnim,
            },
          ]}
        >
          <Ashirwad3DLoader
            fullscreen
            message="Loading your wholesale workspace…"
            subMessage="AUTHORIZED DISTRIBUTOR PARTNER"
          />
        </Animated.View>
      )}
    </View>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider initialRole="user">
        <MainApp />
      </AuthProvider>
    </ThemeProvider>
  );
}

registerRootComponent(App);

const styles = StyleSheet.create({
  container: { flex: 1 },
  body: { flex: 1 },
  subHeader: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 0.5,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    minWidth: 68,
  },
  backChevron: {
    fontSize: 26,
    fontWeight: '300',
    marginTop: -3,
    marginRight: 2,
  },
  backText: {
    fontSize: 17,
    fontWeight: '400',
    letterSpacing: -0.3,
  },
  subTitle: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  subHeaderSidebarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
  },
  subHeaderSidebarText: {
    fontSize: 13,
    fontWeight: '700',
  },
  bottomBar: {
    height: Platform.OS === 'ios' ? 84 : 64,
    flexDirection: 'row',
    borderTopWidth: 0.5,
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingBottom: Platform.OS === 'ios' ? 22 : 6,
    paddingTop: 6,
    position: 'relative',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 8,
  },
  tabBtn: { alignItems: 'center', justifyContent: 'center', flex: 1 },
  tabPill: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
    paddingHorizontal: 12,
  },
  tabIcon: { fontSize: 22 },
  tabLabel: { fontSize: 10.5, marginTop: 3, letterSpacing: -0.1 },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -10,
    backgroundColor: '#ff3b30',
    borderRadius: 9,
    paddingHorizontal: 5,
    paddingVertical: 1,
    minWidth: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBadgeText: { color: '#ffffff', fontSize: 10, fontWeight: '700' },

  // ✦ iOS 27 Liquid Glass Drawer Styling
  drawerBackdrop: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    zIndex: 99,
  },
  drawerPanel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: DRAWER_WIDTH,
    borderRightWidth: 1.5,
    zIndex: 100,
    shadowColor: '#000000',
    shadowOffset: { width: 6, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 16,
    overflow: 'hidden',
  },
  drawerAmbientOrb1: {
    position: 'absolute',
    top: -85,
    left: -40,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(255, 103, 31, 0.12)',
  },
  drawerAmbientOrb2: {
    position: 'absolute',
    top: 300,
    right: -50,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(29, 78, 216, 0.08)',
  },
  drawerContent: {
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 12 : 8,
    paddingBottom: 48,
  },
  drawerTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingHorizontal: 2,
  },
  drawerCompanyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  drawerCompanyLogoWrapper: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 103, 31, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 103, 31, 0.25)',
  },
  drawerCompanyLogo: {
    width: 26,
    height: 26,
  },
  drawerCompanyTitle: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  drawerCompanySub: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: '#ff671f',
  },
  closeDrawerBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  closeDrawerText: {
    fontSize: 14,
    fontWeight: '800',
  },
  // Profile Hero Glass Card
  drawerProfileCard: {
    borderRadius: 20,
    borderWidth: 1.2,
    padding: 14,
    marginBottom: 18,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  drawerProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  drawerAvatarContainer: {
    position: 'relative',
    width: 58,
    height: 58,
  },
  drawerAvatarImg: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    borderColor: '#ff671f',
  },
  drawerAvatarFallback: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ff671f',
  },
  drawerAvatarText: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900',
  },
  avatarVerifiedBadge: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    backgroundColor: '#16a34a',
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarVerifiedText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '900',
  },
  drawerProfileInfo: {
    flex: 1,
  },
  drawerUserName: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  drawerUserEmail: {
    fontSize: 11.5,
    marginTop: 1,
  },
  drawerBadgeRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  drawerPremiumBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    borderWidth: 1,
    borderColor: '#f59e0b',
    paddingVertical: 2.5,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  drawerPremiumBadgeText: {
    color: '#d97706',
    fontWeight: '900',
    fontSize: 9.5,
    letterSpacing: 0.3,
  },
  drawerWholesaleBadge: {
    backgroundColor: 'rgba(59, 130, 246, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.35)',
    paddingVertical: 2.5,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  drawerWholesaleBadgeText: {
    color: '#2563eb',
    fontWeight: '800',
    fontSize: 9.5,
  },
  verifiedPill: {
    backgroundColor: 'rgba(22, 163, 74, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(22, 163, 74, 0.3)',
    paddingVertical: 2.5,
    paddingHorizontal: 7,
    borderRadius: 8,
  },
  verifiedPillText: {
    color: '#16a34a',
    fontWeight: '800',
    fontSize: 9.5,
  },
  // Metrics Dock
  drawerStatsCard: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginTop: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  drawerStatItem: {
    flex: 1,
    alignItems: 'center',
  },
  drawerStatLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.7,
  },
  drawerStatVal: {
    fontSize: 13.5,
    fontWeight: '900',
    marginTop: 2,
    letterSpacing: -0.2,
  },
  drawerStatDivider: {
    width: 1,
    height: 24,
    marginHorizontal: 6,
  },
  activeBeaconDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#16a34a',
  },
  // Section Headers & Grouped Inset Cards
  sectionHeaderRow: {
    paddingHorizontal: 4,
    marginTop: 16,
    marginBottom: 6,
  },
  drawerSectionHeader: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.8,
  },
  drawerGroupCard: {
    borderRadius: 18,
    borderWidth: 1.2,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  drawerItemBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148, 163, 184, 0.15)',
  },
  drawerIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerItemIcon: {
    fontSize: 17,
  },
  drawerItemTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  drawerItemDesc: {
    fontSize: 11,
    marginTop: 1.5,
    letterSpacing: -0.1,
  },
  activeSelectionDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#ea580c',
  },
  liveAiBadge: {
    backgroundColor: '#ff671f',
    paddingVertical: 1.5,
    paddingHorizontal: 5.5,
    borderRadius: 6,
  },
  liveAiBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  // Sign Out & Stamp
  drawerLogoutBtn: {
    marginTop: 20,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
  },
  drawerLogoutText: {
    color: '#dc2626',
    fontWeight: '800',
    fontSize: 13.5,
  },
  drawerFooterStamp: {
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
  drawerFooterText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  drawerFooterSubText: {
    fontSize: 9,
    marginTop: 2,
    fontWeight: '600',
  },
  floatingChatbotBtn: {
    position: 'absolute',
    bottom: 76,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ff671f',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 25,
    shadowColor: '#ff671f',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 90,
    gap: 6,
  },
  floatingChatbotText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
  },
});
