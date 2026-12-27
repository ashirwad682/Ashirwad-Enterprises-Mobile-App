import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { registerRootComponent } from 'expo';
import {
  View,
  Text,
  TextInput,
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
  AppState,
} from 'react-native';

const ToastAndroid = (require('react-native') as any).ToastAndroid;
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { releaseNotesApi } from '@ashirwad/api';
import { SwipeBackContainer } from './src/components/SwipeBackContainer';
import { useResponsiveLayout, useAndroidSystemInsets } from './src/utils/responsive';

// Auto-fit font scaling guard so extreme OS Display/Font settings never overlap cards across screens
if (!(Text as any).defaultProps) (Text as any).defaultProps = {};
(Text as any).defaultProps.maxFontSizeMultiplier = Platform.OS === 'android' ? 1.0 : 1.2;
if (!(TextInput as any).defaultProps) (TextInput as any).defaultProps = {};
(TextInput as any).defaultProps.maxFontSizeMultiplier = Platform.OS === 'android' ? 1.0 : 1.2;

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
import { AuthProvider, useAuth, SessionService } from '@ashirwad/auth';
import { getLocationPermissionState, requestStrictDeviceGpsLocation } from './src/services/liveLocationService';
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
import { BrandVideoWelcomeScreen } from './src/screens/BrandVideoWelcomeScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { AnalyticsScreen } from './src/screens/AnalyticsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { PremiumDashboardScreen } from './src/screens/PremiumDashboardScreen';
import { SupportTicketScreen } from './src/screens/SupportTicketScreen';
import { ChatAssistanceScreen } from './src/screens/ChatAssistanceScreen';
import { LegalPolicyScreen } from './src/screens/LegalPolicyScreen';
import { TermsConditionsScreen } from './src/screens/TermsConditionsScreen';
import { PrivacyPolicyScreen } from './src/screens/PrivacyPolicyScreen';
import { ShippingPolicyScreen } from './src/screens/ShippingPolicyScreen';
import { ReturnRefundPolicyScreen } from './src/screens/ReturnRefundPolicyScreen';
import { VersionDetailsScreen } from './src/screens/VersionDetailsScreen';
import { RefundsScreen } from './src/screens/RefundsScreen';
import { MobilePushBanner } from './src/components/MobilePushBanner';
import { pushNotificationService } from './src/services/PushNotificationService';
import {
  GitReleaseUpdateService,
  compareSemver,
  GITHUB_RELEASES_HTML_URL,
} from './src/services/GitReleaseUpdateService';
import { Ashirwad3DLoader } from './src/components/Ashirwad3DLoader';
import { AshirwadChatbotModal } from './src/components/AshirwadChatbotModal';
import { AshirwadChatbotLauncher } from './src/components/AshirwadChatbotLauncher';
import { OutlineBellIcon } from './src/components/OutlineBellIcon';
import { GlassmorphicBottomNav } from './src/components/GlassmorphicBottomNav';
import { AshirwadGlobalHeader } from './src/components/AshirwadGlobalHeader';
import { BlurredAmbientBackground } from './src/components/BlurredAmbientBackground';
import { AshirwadFestiveLogo } from './src/components/AshirwadFestiveLogo';
import { AshirwadEmailSupportModal } from './src/components/AshirwadEmailSupportModal';
import { AshirwadIssueReporterModal } from './src/components/AshirwadIssueReporterModal';
import { AshirwadAppUpdateModal } from './src/components/AshirwadAppUpdateModal';
import { AshirwadAppLockScreen } from './src/components/AshirwadAppLockScreen';
import {
  DrawerCrownIcon,
  DrawerTruckIcon,
  DrawerWalletIcon,
  DrawerAnalyticsIcon,
  DrawerShieldCheckIcon,
  DrawerUserIcon,
  DrawerLockIcon,
  DrawerLocationIcon,
  DrawerBellIcon,
  DrawerAppearanceIcon,
  DrawerRobotIcon,
  DrawerTicketIcon,
  DrawerChatIcon,
  DrawerMailIcon,
  DrawerDocumentIcon,
  DrawerReturnIcon,
  DrawerLogoutIcon,
} from './src/components/SidebarDrawerIcons';
import { productsApi, settingsApi, notificationsApi, addressesApi, walletApi, persistentCache, API_BASE_URL } from '@ashirwad/api';

type Tab = 'Home' | 'Products' | 'Cart' | 'Orders' | 'Wallet' | 'Profile';
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_WIDTH = Math.min(340, Math.floor(SCREEN_WIDTH * 0.84));

const CURRENT_APP_VERSION = Platform.OS === 'android' ? '3.0.2' : '3.0.0';
const CURRENT_APP_BUILD = Platform.OS === 'android' ? '32' : '30';

const getEffectiveAppVersion = (): string => {
  const nativeVer = Application.nativeApplicationVersion;
  if (nativeVer && nativeVer !== '1.0.0') return nativeVer;
  const configVer = (Constants as any)?.expoConfig?.version;
  if (configVer && configVer !== '1.0.0') return configVer;
  return CURRENT_APP_VERSION;
};

const getEffectiveAppBuild = (): string => {
  const nativeBuild = Application.nativeBuildVersion;
  if (nativeBuild && nativeBuild !== '1') return String(nativeBuild);
  const configBuild = (Constants as any)?.expoConfig?.ios?.buildNumber || (Constants as any)?.expoConfig?.android?.versionCode;
  if (configBuild && String(configBuild) !== '1') return String(configBuild);
  return CURRENT_APP_BUILD;
};

function MainApp() {
  const { theme, isDark } = useTheme();
  const responsive = useResponsiveLayout();
  const androidInsets = useAndroidSystemInsets();
  const { isAuthenticated, user, logout, loading, isAppLocked, isPrivacyShielded, refreshUser } = useAuth();
  const prevVerifiedRef = useRef<boolean | undefined>(user?.is_verified);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      prevVerifiedRef.current = undefined;
      return;
    }
    const nowVerified = Boolean(user.is_verified);
    if (prevVerifiedRef.current === false && nowVerified) {
      Alert.alert(
        '🎉 Account Approved!',
        'Your business profile has been verified by Ashirwad Enterprises. Wholesale ordering and checkout are now unlocked!'
      );
    }
    prevVerifiedRef.current = nowVerified;
  }, [isAuthenticated, user?.id, user?.is_verified]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id || user?.is_verified !== false) return;
    refreshUser?.();
    const intervalId = setInterval(() => {
      refreshUser?.();
    }, 20000);
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        refreshUser?.();
      }
    });
    return () => {
      clearInterval(intervalId);
      sub.remove();
    };
  }, [isAuthenticated, user?.id, user?.is_verified, refreshUser]);

  const effectiveVersion = useMemo(() => getEffectiveAppVersion(), []);
  const effectiveBuild = useMemo(() => getEffectiveAppBuild(), []);

  // Update availability state from GitHub Releases & backend / Supabase
  const [availableUpdate, setAvailableUpdate] = useState<{
    version: string;
    buildNumber: number;
    summary?: string;
    highlights?: string[];
    downloadUrl?: string;
    releaseHtmlUrl?: string;
    source?: 'github_release' | 'backend_api';
    mandatory?: boolean;
  } | null>(null);

  const [showUpdateModal, setShowUpdateModal] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;

    const currentBuildNum = parseInt(effectiveBuild, 10) || 0;
    const targetBuildNum = parseInt(CURRENT_APP_BUILD, 10) || 30;
    const isVersionBehind =
      compareSemver(CURRENT_APP_VERSION, effectiveVersion) > 0 || currentBuildNum < targetBuildNum;

    if (isVersionBehind) {
      setAvailableUpdate({
        version: CURRENT_APP_VERSION,
        buildNumber: targetBuildNum,
        summary:
          'Milestone v3.0.0 release with GitHub Releases Auto-Update Engine, frosted liquid-glass UI redesign across every screen, and multi-device active session sync.',
        downloadUrl: GITHUB_RELEASES_HTML_URL,
        releaseHtmlUrl: GITHUB_RELEASES_HTML_URL,
        source: 'github_release',
      });
    }

    const runGitAutoUpdateCheck = async (force = false) => {
      try {
        const res = await GitReleaseUpdateService.checkForUpdates({
          currentVersion: effectiveVersion,
          currentBuild: currentBuildNum || targetBuildNum,
          force,
          notifyIfNew: true,
        });
        if (!isMounted || !res.hasUpdate || !res.latestRelease) return;

        const rel = res.latestRelease;
        setAvailableUpdate({
          version: rel.version,
          buildNumber: rel.buildNumber,
          summary: rel.summary,
          highlights: rel.highlights,
          downloadUrl: rel.downloadUrl,
          releaseHtmlUrl: rel.releaseHtmlUrl,
          source: rel.source,
          mandatory: rel.mandatory,
        });

        if (res.shouldAutoPrompt && isAuthenticated && !isAppLocked) {
          setShowUpdateModal(true);
        }
      } catch (_) {}
    };

    runGitAutoUpdateCheck(true);

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        runGitAutoUpdateCheck(false);
      }
    });

    return () => {
      isMounted = false;
      sub.remove();
    };
  }, [effectiveVersion, effectiveBuild, isAuthenticated, isAppLocked]);
  interface StackEntry {
    screen: string;
    params?: any;
  }

  const [currentTab, setCurrentTab] = useState<Tab>('Home');
  const [tabHistory, setTabHistory] = useState<Tab[]>(['Home']);
  const [navigationStack, setNavigationStack] = useState<StackEntry[]>([]);
  const activeStack = navigationStack.length > 0 ? navigationStack[navigationStack.length - 1] : null;

  // ✦ Unauthenticated State: 'welcome' (Full-screen brand video) or 'auth' (Login / Register forms)
  const [unauthScreen, setUnauthScreen] = useState<'welcome' | 'auth'>('welcome');
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');
  const [pendingOAuthUrl, setPendingOAuthUrl] = useState<string | null>(null);
  const consumedOAuthUrlsRef = useRef<Set<string>>(new Set());

  // Route incoming Google OAuth callback deep links into LoginScreen even if unauthScreen === 'welcome'
  useEffect(() => {
    if (isAuthenticated) return;
    const handleOAuthUrl = (url?: string | null) => {
      if (!url) return;
      if (consumedOAuthUrlsRef.current.has(url)) return;
      const isResetOnly = url.startsWith('ashirwad://reset-password') && !url.includes('access_token=') && !url.includes('code=');
      if (isResetOnly) return;

      const isOAuth =
        url.startsWith('ashirwad://auth/callback') ||
        url.startsWith('com.ashirwadenterprises.user://') ||
        url.includes('auth/callback') ||
        url.includes('code=') ||
        url.includes('access_token=') ||
        (url.startsWith('ashirwad://') && url.includes('error='));
      if (isOAuth) {
        consumedOAuthUrlsRef.current.add(url);
        setPendingOAuthUrl(url);
        setAuthInitialMode('login');
        setUnauthScreen('auth');
      }
    };

    Linking.getInitialURL().then(handleOAuthUrl).catch(() => {});
    const sub = Linking.addEventListener('url', (ev) => handleOAuthUrl(ev?.url));
    return () => sub.remove();
  }, [isAuthenticated]);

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
        // When hopping between dedicated Settings sub-pages via Sidebar, update active Settings params cleanly
        if (top && top.screen === 'Settings' && screen === 'Settings') {
          return [...prev.slice(0, prev.length - 1), { screen, params }];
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
  // Also synchronize exact device GPS coordinates into active session when permitted
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    let isMounted = true;

    const syncExactSessionLocation = async () => {
      try {
        const perm = await getLocationPermissionState();
        if (!isMounted || perm.status !== 'granted') return;
        const res = await requestStrictDeviceGpsLocation(false);
        if (!isMounted || !res.ok || !res.location) return;
        const sid = await SessionService.getActiveSessionId();
        if (!isMounted || !sid) return;
        await SessionService.updateSessionLocation({
          sessionId: sid,
          userId: user.id,
          locationData: res.location,
        });
      } catch (_) {}
    };

    syncExactSessionLocation();
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        syncExactSessionLocation();
      }
    });
    return () => {
      isMounted = false;
      appStateSub.remove();
    };
  }, [isAuthenticated, user?.id]);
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
  const [showIssueReporterModal, setShowIssueReporterModal] = useState(false);
  const [branding, setBranding] = useState<{ company_name?: string; operating_territory?: string } | null>(null);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(0);
  const [homeSearchQuery, setHomeSearchQuery] = useState('');
  const [productSearchQuery, setProductSearchQuery] = useState('');
  const [productActiveFilterCount, setProductActiveFilterCount] = useState(0);
  const openProductFilterRef = useRef<(() => void) | null>(null);

  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [orderActiveFilterCount, setOrderActiveFilterCount] = useState(0);
  const openOrderFilterRef = useRef<(() => void) | null>(null);
  const openWalletStatementRef = useRef<(() => void) | null>(null);
  const [productHeaderVisible, setProductHeaderVisible] = useState(true);
  const [measuredHeaderHeight, setMeasuredHeaderHeight] = useState(72);
  const productHeaderAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    setProductHeaderVisible(true);
  }, [currentTab, activeStack]);

  const isGlobalHeaderExpanded =
    !activeStack &&
    (currentTab !== 'Products' || productHeaderVisible || productSearchQuery.trim().length > 0);

  useEffect(() => {
    Animated.timing(productHeaderAnim, {
      toValue: isGlobalHeaderExpanded ? 1 : 0,
      duration: 210,
      useNativeDriver: false,
    }).start();
  }, [isGlobalHeaderExpanded, productHeaderAnim]);

  const [drawerWalletBalance, setDrawerWalletBalance] = useState<number>(() => {
    const cached = persistentCache.getSync<any>(persistentCache.getUserKey(user?.id, 'wallet_metrics'));
    return Number(cached?.balance ?? 0);
  });

  useEffect(() => {
    if (user?.id) {
      walletApi.getBalance(user.id).then((w) => {
        if (w && w.balance !== undefined) setDrawerWalletBalance(Number(w.balance));
      }).catch(() => { });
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
    if (!isAuthenticated) {
      setUnauthScreen('welcome');
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (activeStack && (activeStack.screen === 'Catalog' || activeStack.screen === 'Products')) {
      setNavigationStack([]);
      setCurrentTab('Products');
    }
  }, [activeStack]);

  // Push Notification Realtime, Mobile Notification Tap Handling & Foreground Catch-Up Sync
  useEffect(() => {
    let unsubNotifs: (() => void) | null = null;
    let unsubTaps: (() => void) | null = null;
    let appStateSub: any = null;

    if (isAuthenticated) {
      pushNotificationService.startRealtimeSubscription(user?.id);

      unsubTaps = pushNotificationService.subscribeNotificationTaps((data) => {
        const targetScreen = data?.screen || 'Notifications';
        if (targetScreen === 'TrackOrder' && data?.orderId) {
          navigation.navigate('TrackOrder', { orderId: data.orderId });
        } else if (targetScreen === 'Orders') {
          navigation.navigate('Orders');
        } else if (targetScreen === 'Wallet') {
          navigation.navigate('Wallet');
        } else {
          navigation.navigate('Notifications');
        }
      });

      const { AppState } = require('react-native');
      appStateSub = AppState.addEventListener('change', (nextState: string) => {
        if (nextState === 'active' && user?.id) {
          pushNotificationService.syncWithDatabase(user.id);
        }
      });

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

        unsubNotifs = notificationsApi.subscribeChanges((changedUid, list) => {
          if (changedUid === user.id && Array.isArray(list)) {
            const unread = list.filter((n) => !n.is_read).length;
            setUnreadNotificationsCount(unread);
          }
        });
      }
    } else {
      setUnreadNotificationsCount(0);
      pushNotificationService.stopSubscription();
    }
    return () => {
      if (unsubNotifs) unsubNotifs();
      if (unsubTaps) unsubTaps();
      if (appStateSub?.remove) appStateSub.remove();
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
      // 0. If unauthenticated and on auth form, return to brand video welcome screen
      if (!isAuthenticated) {
        if (unauthScreen === 'auth') {
          setUnauthScreen('welcome');
          return true;
        }
        return false;
      }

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
      // 3.1. Close issue reporter modal if open
      if (showIssueReporterModal) {
        setShowIssueReporterModal(false);
        return true;
      }
      // 3.2. Close app update modal if open (non-mandatory)
      if (showUpdateModal && !availableUpdate?.mandatory) {
        setShowUpdateModal(false);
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
        BackHandler.exitApp();
        return false; // allow Android exit
      }
      lastBackPressTimeRef.current = now;
      if (Platform.OS === 'android' && ToastAndroid) {
        ToastAndroid.show('Press back again to exit Ashirwad Connect', ToastAndroid.SHORT);
      }
      return true;
    };

    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [
    sidebarOpen,
    chatbotOpen,
    showEmailSupportModal,
    showIssueReporterModal,
    showUpdateModal,
    availableUpdate?.mandatory,
    goBack,
    isAuthenticated,
    unauthScreen,
  ]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: isDark ? '#0b1120' : '#ffffff' }}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor="transparent"
          translucent={true}
        />
        {Platform.OS === 'ios' ? (
          <SafeAreaView style={{ flex: 0, backgroundColor: 'transparent' }} />
        ) : (
          <View style={{ height: StatusBar.currentHeight || 28, backgroundColor: 'transparent' }} />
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
      <View style={{ flex: 1, backgroundColor: '#070b14' }}>
        <StatusBar barStyle="light-content" translucent={true} backgroundColor="transparent" />

        {/* ── Persistent Brand Video Welcome Screen (Zero-lag rendering & continuous playback) ── */}
        <View style={[{ flex: 1 }, unauthScreen !== 'welcome' && { display: 'none' }]}>
          <BrandVideoWelcomeScreen
            isActive={unauthScreen === 'welcome'}
            onSelectLogin={() => {
              setAuthInitialMode('login');
              setUnauthScreen('auth');
            }}
            onSelectRegister={() => {
              setAuthInitialMode('register');
              setUnauthScreen('auth');
            }}
          />
        </View>

        {/* ── Dynamic Auth Screen (Login / Register) with Edge Swipe-Back to Welcome ── */}
        {unauthScreen === 'auth' && (
          <SwipeBackContainer
            screenKey={`unauth:${authInitialMode}`}
            enabled={true}
            onBack={() => {
              const handled = goBack();
              if (!handled) setUnauthScreen('welcome');
            }}
          >
            <View style={{ flex: 1, backgroundColor: isDark ? '#0b1120' : '#f8f4ed' }}>
              <StatusBar
                barStyle={isDark ? 'light-content' : 'dark-content'}
                backgroundColor="transparent"
                translucent={true}
              />
              <LoginScreen
                navigation={{
                  navigate: () => {},
                  goBack: () => setUnauthScreen('welcome'),
                  canGoBack: () => true,
                  registerBackHandler,
                }}
                initialMode={authInitialMode}
                initialOAuthUrl={pendingOAuthUrl}
                onConsumeOAuthUrl={() => {
                  if (pendingOAuthUrl) {
                    consumedOAuthUrlsRef.current.add(pendingOAuthUrl);
                  }
                  setPendingOAuthUrl(null);
                }}
                onBackToWelcome={() => setUnauthScreen('welcome')}
                onLoginSuccess={() => {
                  setCurrentTab('Home');
                  setTabHistory(['Home']);
                  setNavigationStack([]);
                  setSidebarOpen(false);
                }}
              />
            </View>
          </SwipeBackContainer>
        )}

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
      return () => { };
    },
    removeListener: (_event: string, _callback: () => void) => { },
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
          return (
            <TrackOrderScreen
              navigation={navigation}
              route={{ params: activeStack.params }}
              onOpenSidebar={() => setSidebarOpen(true)}
              onOpenNotifications={() => navigation.navigate('Notifications')}
              unreadNotificationsCount={unreadNotificationsCount}
              companyName={branding?.company_name || 'ASHIRWAD ENTERPRISES'}
            />
          );
        case 'Notifications':
          return (
            <NotificationsScreen
              navigation={navigation}
              onOpenSidebar={() => setSidebarOpen(true)}
              companyName={branding?.company_name || 'ASHIRWAD ENTERPRISES'}
              territory="Notifications Center"
            />
          );
        case 'Analytics':
          return (
            <AnalyticsScreen
              navigation={navigation}
              onOpenSidebar={() => setSidebarOpen(true)}
              onOpenNotifications={() => navigation.navigate('Notifications')}
              unreadNotificationsCount={unreadNotificationsCount}
              companyName={branding?.company_name || 'ASHIRWAD ENTERPRISES'}
            />
          );
        case 'Settings':
          return (
            <SettingsScreen
              navigation={navigation}
              route={{ params: activeStack.params }}
              onOpenSidebar={() => setSidebarOpen(true)}
              onOpenNotifications={() => navigation.navigate('Notifications')}
              unreadNotificationsCount={unreadNotificationsCount}
              companyName={branding?.company_name || 'ASHIRWAD ENTERPRISES'}
            />
          );
        case 'PremiumDashboard':
          if (!isPremium) {
            return <ProfileScreen navigation={navigation} />;
          }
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
        case 'SupportHelpDesk':
          return <SupportTicketScreen navigation={navigation} route={{ params: activeStack.params }} />;
        case 'LegalPolicy':
          return (
            <LegalPolicyScreen
              navigation={navigation}
              route={{ params: activeStack.params }}
              onOpenSidebar={() => setSidebarOpen(true)}
              onOpenNotifications={() => navigation.navigate('Notifications')}
              unreadNotificationsCount={unreadNotificationsCount}
              companyName={branding?.company_name || 'ASHIRWAD ENTERPRISES'}
            />
          );
        case 'TermsConditions':
          return (
            <TermsConditionsScreen
              navigation={navigation}
              onOpenSidebar={() => setSidebarOpen(true)}
              onOpenNotifications={() => navigation.navigate('Notifications')}
              unreadNotificationsCount={unreadNotificationsCount}
              companyName={branding?.company_name || 'ASHIRWAD ENTERPRISES'}
            />
          );
        case 'PrivacyPolicy':
          return (
            <PrivacyPolicyScreen
              navigation={navigation}
              onOpenSidebar={() => setSidebarOpen(true)}
              onOpenNotifications={() => navigation.navigate('Notifications')}
              unreadNotificationsCount={unreadNotificationsCount}
              companyName={branding?.company_name || 'ASHIRWAD ENTERPRISES'}
            />
          );
        case 'ShippingPolicy':
          return (
            <ShippingPolicyScreen
              navigation={navigation}
              onOpenSidebar={() => setSidebarOpen(true)}
              onOpenNotifications={() => navigation.navigate('Notifications')}
              unreadNotificationsCount={unreadNotificationsCount}
              companyName={branding?.company_name || 'ASHIRWAD ENTERPRISES'}
            />
          );
        case 'ReturnRefundPolicy':
          return (
            <ReturnRefundPolicyScreen
              navigation={navigation}
              onOpenSidebar={() => setSidebarOpen(true)}
              onOpenNotifications={() => navigation.navigate('Notifications')}
              unreadNotificationsCount={unreadNotificationsCount}
              companyName={branding?.company_name || 'ASHIRWAD ENTERPRISES'}
            />
          );
        case 'VersionDetails':
          return <VersionDetailsScreen navigation={navigation} />;
        case 'Refunds':
          return (
            <RefundsScreen
              navigation={navigation}
              onOpenSidebar={() => setSidebarOpen(true)}
              onOpenNotifications={() => navigation.navigate('Notifications')}
              unreadNotificationsCount={unreadNotificationsCount}
              companyName={branding?.company_name || 'ASHIRWAD ENTERPRISES'}
            />
          );
        default:
          break;
      }
    }

    switch (currentTab) {
      case 'Home':
        return (
          <HomeScreen
            navigation={navigation}
            onOpenSidebar={() => setSidebarOpen(true)}
            cartItems={cartItems}
            onAddToCart={handleAddToCart}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveItem={handleRemoveItem}
            onSetSlabQuantity={handleSetSlabQuantity}
          />
        );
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
            onHeaderVisibilityChange={setProductHeaderVisible}
          />
        );
      case 'Cart':
        return (
          <CartScreen
            navigation={navigation}
            items={cartItems}
            onAddToCart={handleAddToCart}
            onUpdateQuantity={handleUpdateQuantity}
            onSetQuantity={handleSetItemQuantity}
            onSetSlabQuantity={handleSetSlabQuantity}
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
        return (
          <WalletScreen
            navigation={navigation}
            onRegisterStatementTrigger={(trigger) => {
              openWalletStatementRef.current = trigger;
            }}
          />
        );
      case 'Profile':
        return <ProfileScreen navigation={navigation} />;
    }
  };

  const isHome = currentTab === 'Home' && !activeStack;

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#0b1120' : '#ffffff', position: 'relative', overflow: 'hidden' }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor="transparent"
        translucent={true}
      />

      {/* ✦ Unified Atmospheric Ambient Liquid Glass Background (Edge-to-Edge behind Status Bar & All Pages) */}
      <BlurredAmbientBackground />

      {/* Top Safe Area for status bar (Transparent so no solid strip appears at top of screen) */}
      {Platform.OS === 'ios' ? (
        <SafeAreaView
          style={{
            flex: 0,
            backgroundColor: 'transparent',
          }}
        />
      ) : (
        <View
          style={{
            height: Math.max(StatusBar.currentHeight || 24, androidInsets.top),
            backgroundColor: 'transparent',
          }}
        />
      )}

      {/* Main App Container */}
      <View style={{ flex: 1, backgroundColor: 'transparent', position: 'relative', overflow: 'hidden' }}>

        {/* Global Brand Header - Collapses smoothly on downward scroll in Product Page and reappears on upward scroll */}
        {!activeStack && (
          <Animated.View
            pointerEvents={isGlobalHeaderExpanded ? 'auto' : 'none'}
            style={{
              overflow: 'hidden',
              maxHeight: productHeaderAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, measuredHeaderHeight + 14],
              }),
              opacity: productHeaderAnim,
              transform: [
                {
                  translateY: productHeaderAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-12, 0],
                  }),
                },
              ],
            }}
          >
            <View
              onLayout={(e) => {
                const h = e.nativeEvent.layout.height;
                if (isGlobalHeaderExpanded && h > 40 && Math.abs(h - measuredHeaderHeight) > 2) {
                  setMeasuredHeaderHeight(h);
                }
              }}
            >
              <AshirwadGlobalHeader
                onOpenSidebar={() => setSidebarOpen(true)}
            onOpenNotifications={() => {
              navigation.navigate('Notifications');
            }}
            unreadNotificationsCount={unreadNotificationsCount}
            companyName={branding?.company_name || 'ASHIRWAD ENTERPRISES'}
            territory={branding?.operating_territory || 'Bihar & Eastern Region'}
            title={
              currentTab === 'Orders'
                ? 'Orders'
                : currentTab === 'Cart'
                  ? 'Cart'
                  : currentTab === 'Products'
                    ? 'Products'
                    : currentTab === 'Wallet'
                      ? 'Commercial Wallet'
                      : currentTab === 'Profile'
                        ? 'Profile & Business'
                        : undefined
            }
            subtitle={
              currentTab === 'Cart'
                ? cartSubtitle
                : currentTab === 'Products'
                  ? userLocationText
                  : currentTab === 'Profile'
                    ? 'ASHIRWAD B2B NETWORK'
                    : undefined
            }
            showBack={currentTab === 'Profile'}
            onBack={
              currentTab === 'Profile'
                ? () => {
                  if (navigation.canGoBack()) {
                    navigation.goBack();
                  } else {
                    navigation.navigate('Home');
                  }
                }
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
            showHomeSearchBar={currentTab === 'Home'}
            homeSearchQuery={homeSearchQuery}
            onHomeSearchChange={setHomeSearchQuery}
            onHomeSearchSubmit={(q) => {
              const query = (q || homeSearchQuery || '').trim();
              if (query) {
                setProductSearchQuery(query);
                navigation.navigate('Products', { search: query });
              }
            }}
            homeSearchPlaceholder="Search products, cartons, and brands..."
            showStatementAction={!activeStack && currentTab === 'Wallet'}
            onOpenStatement={() => openWalletStatementRef.current?.()}
          />
            </View>
          </Animated.View>
        )}

        {/* Top Bar if in sub-screen (Exclude screens with their own header bar) */}
        {activeStack &&
          activeStack.screen !== 'Checkout' &&
          activeStack.screen !== 'Notifications' &&
          activeStack.screen !== 'TrackOrder' &&
          activeStack.screen !== 'PremiumDashboard' &&
          activeStack.screen !== 'SupportTicket' &&
          activeStack.screen !== 'SupportHelpDesk' &&
          activeStack.screen !== 'Analytics' &&
          activeStack.screen !== 'Refunds' &&
          activeStack.screen !== 'Settings' &&
          activeStack.screen !== 'ChatAssistance' &&
          activeStack.screen !== 'LegalPolicy' &&
          activeStack.screen !== 'TermsConditions' &&
          activeStack.screen !== 'PrivacyPolicy' &&
          activeStack.screen !== 'ShippingPolicy' &&
          activeStack.screen !== 'ReturnRefundPolicy' &&
          activeStack.screen !== 'VersionDetails' && (
          <View style={[styles.subHeader, { backgroundColor: isDark ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.94)', borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(226, 232, 240, 0.85)' }]}>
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

        {/* Screen Body with Unified Native Edge Swipe-to-Go-Back Gesture across Tabs & Stack Pages */}
        <View
          style={[
            styles.body,
            responsive.isTablet && {
              width: '100%',
              maxWidth: responsive.contentMaxWidth,
              alignSelf: 'center',
            },
          ]}
        >
          <SwipeBackContainer
            screenKey={activeStack ? `stack:${activeStack.screen}` : `tab:${currentTab}`}
            onBack={navigation.goBack}
            enabled={Boolean(activeStack) || currentTab !== 'Home'}
          >
            {renderScreen()}
          </SwipeBackContainer>
        </View>

        {/* Android System 3-Button Navigation Bar Inset / Clearance for Sub-Screens */}
        {Platform.OS === 'android' && Boolean(activeStack) && activeStack?.screen !== 'PremiumDashboard' && (
          <View style={{ height: 28, backgroundColor: isDark ? '#0b1120' : '#ffffff' }} />
        )}

        {/* Bottom Navigation Tabs - Ultra-Premium Glassmorphic Pod */}
        {(!activeStack || activeStack.screen === 'PremiumDashboard') && (
          <GlassmorphicBottomNav
            currentTab={
              activeStack?.screen === 'PremiumDashboard'
                ? 'Profile'
                : currentTab === 'Home' ||
                  currentTab === 'Products' ||
                  currentTab === 'Cart' ||
                  currentTab === 'Orders' ||
                  currentTab === 'Profile'
                  ? currentTab
                  : 'Home'
            }
            onSelectTab={(tab) => {
              if (activeStack?.screen === 'PremiumDashboard') {
                setNavigationStack([]);
              }
              navigation.navigate(tab);
            }}
            cartCount={cartItems.length}
            profilePhotoUrl={user?.profile_photo_url}
            onOpenAiAssistant={() => {
              if (activeStack?.screen === 'PremiumDashboard') {
                setNavigationStack([]);
              }
              setChatbotOpen(true);
            }}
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
            {/* 1. Header Bar: Official Brand Logo, Ashirwad Enterprises, AUTHORIZED DISTRIBUTOR & Close Button */}
            <View
              style={[
                styles.drawerTopBar,
                { borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)' },
              ]}
            >
              <View style={styles.drawerCompanyHeader}>
                <View
                  style={[
                    styles.drawerLogoContainer,
                    {
                      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#ffffff',
                      borderColor: isDark ? 'rgba(245, 158, 11, 0.35)' : 'rgba(226, 232, 240, 0.9)',
                    },
                  ]}
                >
                  <AshirwadFestiveLogo
                    size={40}
                    shape="rounded"
                    backgroundColor={isDark ? '#0f172a' : '#ffffff'}
                  />
                </View>
                <View style={{ marginLeft: 12, flex: 1, justifyContent: 'center' }}>
                  <Text style={[styles.drawerCompanyTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]} numberOfLines={1}>
                    Ashirwad Enterprises
                  </Text>
                  <View style={styles.drawerAuthBadgeRow}>
                    <View
                      style={[
                        styles.drawerAuthPill,
                        {
                          backgroundColor: isDark ? 'rgba(245, 158, 11, 0.16)' : '#fffbeb',
                          borderColor: isDark ? 'rgba(245, 158, 11, 0.38)' : '#fde68a',
                        },
                      ]}
                    >
                      <View style={styles.drawerAuthPulseDot} />
                      <Text style={[styles.drawerAuthPillText, { color: isDark ? '#fcd34d' : '#b45309' }]}>
                        AUTHORIZED DISTRIBUTOR
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.drawerTerritoryText, { color: isDark ? '#64748b' : '#94a3b8' }]}>
                    📍 Bihar & Eastern Region
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setSidebarOpen(false)}
                style={[
                  styles.closeDrawerBtn,
                  {
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : '#e2e8f0',
                  },
                ]}
                accessibilityLabel="Close Drawer Navigation"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={[styles.closeDrawerText, { color: isDark ? '#cbd5e1' : '#64748b' }]}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* VIP Premium Dashboard - Strictly shown for active VIP Premium accounts */}
            {isPremium && (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  setSidebarOpen(false);
                  navigation.navigate('PremiumDashboard');
                }}
                style={[
                  styles.drawerVipCard,
                  {
                    backgroundColor: isDark ? 'rgba(245, 158, 11, 0.14)' : '#fff8ed',
                    borderColor: isDark ? 'rgba(245, 158, 11, 0.28)' : '#fed7aa',
                  },
                ]}
              >
                <View style={[styles.drawerIconBox, { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.25)' : '#fef3c7', borderColor: '#fde68a' }]}>
                  <DrawerCrownIcon size={20} />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.drawerItemTitle, { color: isDark ? '#fde047' : '#451a03', fontWeight: '800' }]}>
                    VIP Premium Dashboard
                  </Text>
                  <Text style={[styles.drawerItemDesc, { color: isDark ? '#cbd5e1' : '#92400e' }]}>
                    Exclusive perks & priority dispatch
                  </Text>
                </View>
                <Text style={{ color: isDark ? '#fde047' : '#92400e', fontSize: 17, fontWeight: '700' }}>→</Text>
              </TouchableOpacity>
            )}

            {/* Top Commerce Items (Track Order, Wholesale Wallet, Wholesale Analytics, Refund Status & Tracking) */}
            <View style={styles.drawerItemsList}>
              {[
                {
                  title: 'Track Order',
                  icon: <DrawerTruckIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'Live fulfillment & delivery OTP',
                  onPress: () => navigation.navigate('TrackOrder'),
                },
                {
                  title: 'Wholesale Wallet',
                  icon: <DrawerWalletIcon color="#d97706" />,
                  iconBg: isDark ? 'rgba(245, 158, 11, 0.12)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(245, 158, 11, 0.25)' : '#fed7aa',
                  desc: 'Balance & instant top-up',
                  onPress: () => navigation.navigate('Wallet'),
                },
                {
                  title: 'Wholesale Analytics',
                  icon: <DrawerAnalyticsIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'Spend & savings growth metrics',
                  onPress: () => navigation.navigate('Analytics'),
                },
                {
                  title: 'Refund Status & Tracking',
                  icon: <DrawerShieldCheckIcon color="#059669" />,
                  iconBg: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(16, 185, 129, 0.25)' : '#bbf7d0',
                  desc: 'Payment protection & auto-refunds',
                  onPress: () => navigation.navigate('Refunds'),
                },
              ].map((item, idx) => (
                <TouchableOpacity
                  key={`core-${idx}`}
                  activeOpacity={0.7}
                  onPress={() => {
                    setSidebarOpen(false);
                    item.onPress();
                  }}
                  style={styles.drawerItem}
                >
                  <View style={[styles.drawerIconBox, { backgroundColor: item.iconBg, borderColor: item.iconBorder }]}>
                    {item.icon}
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[styles.drawerItemTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                      {item.title}
                    </Text>
                    <Text style={[styles.drawerItemDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                      {item.desc}
                    </Text>
                  </View>
                  <Text style={[styles.drawerArrowText, { color: isDark ? '#64748b' : '#94a3b8' }]}>→</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Section 2: Settings & Preferences (All Sections) */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.drawerSectionHeader}>SETTINGS & PREFERENCES</Text>
            </View>
            <View style={styles.drawerItemsList}>
              {[
                {
                  sectionKey: 'all' as const,
                  title: 'Settings Overview Hub',
                  icon: <DrawerAnalyticsIcon color="#0284c7" />,
                  iconBg: isDark ? 'rgba(2, 132, 199, 0.14)' : '#f0f9ff',
                  iconBorder: isDark ? 'rgba(56, 189, 248, 0.3)' : '#bae6fd',
                  desc: 'All account, security & app pages',
                },
                {
                  sectionKey: 'personal' as const,
                  title: 'Commercial Profile',
                  icon: <DrawerUserIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'Identity, authorized name & mobile',
                },
                {
                  sectionKey: 'applock' as const,
                  title: 'App Lock & Biometrics',
                  icon: <DrawerShieldCheckIcon color="#059669" />,
                  iconBg: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ecfdf5',
                  iconBorder: isDark ? 'rgba(16, 185, 129, 0.28)' : '#bbf7d0',
                  desc: 'Face ID, Fingerprint & 4-Digit PIN',
                },
                {
                  sectionKey: 'sessions' as const,
                  title: 'Active Sessions & Audit Log',
                  icon: <DrawerLockIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'Devices, GPS telemetry & sign-in log',
                },
                {
                  sectionKey: 'addresses' as const,
                  title: 'Delivery Hubs & Addresses',
                  icon: <DrawerLocationIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'Saved delivery hubs & default gate',
                },
                {
                  sectionKey: 'notifications' as const,
                  title: 'Notifications & Channels',
                  icon: <DrawerBellIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'Push, SMS, WhatsApp & sound alerts',
                },
                {
                  sectionKey: 'appearance' as const,
                  title: 'Appearance & Display',
                  icon: <DrawerAppearanceIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'Theme mode, contrast & compact UI',
                },
                {
                  sectionKey: 'support' as const,
                  title: 'Support, Legal & Version',
                  icon: <DrawerDocumentIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'Hotline, issue reporter & app version',
                },
                {
                  sectionKey: 'danger' as const,
                  title: 'Account Deletion (Danger Zone)',
                  icon: <DrawerLogoutIcon color="#dc2626" />,
                  iconBg: isDark ? 'rgba(239, 68, 68, 0.14)' : '#fff1f2',
                  iconBorder: isDark ? 'rgba(239, 68, 68, 0.30)' : '#fecaca',
                  desc: 'Permanent account removal via OTP',
                },
              ].map((item, idx) => (
                <TouchableOpacity
                  key={`settings-sec-${idx}`}
                  activeOpacity={0.7}
                  onPress={() => {
                    setSidebarOpen(false);
                    navigation.navigate('Settings', { section: item.sectionKey });
                  }}
                  style={styles.drawerItem}
                >
                  <View style={[styles.drawerIconBox, { backgroundColor: item.iconBg, borderColor: item.iconBorder }]}>
                    {item.icon}
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[styles.drawerItemTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                      {item.title}
                    </Text>
                    <Text style={[styles.drawerItemDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                      {item.desc}
                    </Text>
                  </View>
                  <Text style={[styles.drawerArrowText, { color: isDark ? '#64748b' : '#94a3b8' }]}>→</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Section 3: 24/7 Dedicated Support */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.drawerSectionHeader}>24/7 DEDICATED SUPPORT</Text>
            </View>

            {/* Ashirwad AI Chatbot - Hero Highlighted Item */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                setSidebarOpen(false);
                navigation.openChatbot();
              }}
              style={[
                styles.drawerAiCard,
                {
                  backgroundColor: isDark ? 'rgba(255, 103, 31, 0.14)' : '#fff8ed',
                  borderColor: isDark ? 'rgba(255, 103, 31, 0.35)' : '#fed7aa',
                },
              ]}
            >
              <View style={[styles.drawerIconBox, { backgroundColor: isDark ? 'rgba(255, 103, 31, 0.25)' : '#fed7aa', borderColor: '#fde68a' }]}>
                <DrawerRobotIcon size={20} color="#ea580c" />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.drawerItemTitle, { color: isDark ? '#f8fafc' : '#0f172a', fontWeight: '800' }]}>
                    Ashirwad AI Chatbot
                  </Text>
                  <View style={styles.liveAiBadge}>
                    <Text style={styles.liveAiBadgeText}>LIVE</Text>
                  </View>
                </View>
                <Text style={[styles.drawerItemDesc, { color: isDark ? '#fdba74' : '#c2410c' }]}>
                  Instant wholesale AI support & slabs
                </Text>
              </View>
              <Text style={{ color: '#ea580c', fontSize: 18, fontWeight: '700' }}>→</Text>
            </TouchableOpacity>

            <View style={styles.drawerItemsList}>
              {[
                {
                  title: 'Support & Help Desk',
                  icon: <DrawerTicketIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'Distributor channels, FAQs & tickets',
                  onPress: () => navigation.navigate('SupportTicket'),
                },
                {
                  title: 'Ticket Chat Assistance',
                  icon: <DrawerChatIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'Live manager support on active tickets',
                  onPress: () => navigation.navigate('ChatAssistance'),
                },
                {
                  title: 'Email Support Desk',
                  icon: <DrawerMailIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'ashirwadenterprisesbihar@gmail...',
                  onPress: () => {
                    setSidebarOpen(false);
                    setShowEmailSupportModal(true);
                  },
                },
              ].map((item, idx) => (
                <TouchableOpacity
                  key={`supp-${idx}`}
                  activeOpacity={0.7}
                  onPress={() => {
                    setSidebarOpen(false);
                    item.onPress();
                  }}
                  style={styles.drawerItem}
                >
                  <View style={[styles.drawerIconBox, { backgroundColor: item.iconBg, borderColor: item.iconBorder }]}>
                    {item.icon}
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[styles.drawerItemTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                      {item.title}
                    </Text>
                    <Text style={[styles.drawerItemDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                      {item.desc}
                    </Text>
                  </View>
                  <Text style={[styles.drawerArrowText, { color: isDark ? '#64748b' : '#94a3b8' }]}>→</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Section 4: Commercial Compliance & Legal */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.drawerSectionHeader}>COMMERCIAL COMPLIANCE & LEGAL</Text>
            </View>
            <View style={styles.drawerItemsList}>
              {[
                {
                  title: 'Terms & Conditions',
                  icon: <DrawerDocumentIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'Commercial wholesale agreement',
                  onPress: () => navigation.navigate('TermsConditions'),
                },
                {
                  title: 'Privacy Policy',
                  icon: <DrawerLockIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'Data protection & security',
                  onPress: () => navigation.navigate('PrivacyPolicy'),
                },
                {
                  title: 'Shipping & Delivery Policy',
                  icon: <DrawerTruckIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'Territory dispatch & logistics',
                  onPress: () => navigation.navigate('ShippingPolicy'),
                },
                {
                  title: 'Return & Refund Policy',
                  icon: <DrawerReturnIcon color={isDark ? '#cbd5e1' : '#1e293b'} />,
                  iconBg: isDark ? 'rgba(241, 245, 249, 0.08)' : '#ffffff',
                  iconBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#f1f5f9',
                  desc: 'Claims, replacement & return rules',
                  onPress: () => navigation.navigate('ReturnRefundPolicy'),
                },
              ].map((item, idx) => (
                <TouchableOpacity
                  key={`leg-${idx}`}
                  activeOpacity={0.7}
                  onPress={() => {
                    setSidebarOpen(false);
                    item.onPress();
                  }}
                  style={styles.drawerItem}
                >
                  <View style={[styles.drawerIconBox, { backgroundColor: item.iconBg, borderColor: item.iconBorder }]}>
                    {item.icon}
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[styles.drawerItemTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                      {item.title}
                    </Text>
                    <Text style={[styles.drawerItemDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                      {item.desc}
                    </Text>
                  </View>
                  <Text style={[styles.drawerArrowText, { color: isDark ? '#64748b' : '#94a3b8' }]}>→</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Drawer Sign Out */}
            <TouchableOpacity
              activeOpacity={0.8}
              style={[
                styles.drawerLogoutBtn,
                {
                  backgroundColor: isDark ? 'rgba(239, 68, 68, 0.12)' : '#fff1f2',
                  borderColor: isDark ? 'rgba(239, 68, 68, 0.28)' : '#fecaca',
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
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <DrawerLogoutIcon size={18} color="#dc2626" />
                <Text style={styles.drawerLogoutText}>Sign Out of Account</Text>
              </View>
            </TouchableOpacity>

            {/* In-Drawer Update Card when a new release is detected */}
            {availableUpdate && (
              <View
                style={[
                  styles.drawerUpdateCard,
                  {
                    backgroundColor: isDark ? 'rgba(30, 41, 59, 0.95)' : '#eff6ff',
                    borderColor: isDark ? 'rgba(59, 130, 246, 0.4)' : '#bfdbfe',
                  },
                ]}
              >
                <View style={styles.drawerUpdateTopRow}>
                  <View style={styles.drawerUpdateBadge}>
                    <Text style={styles.drawerUpdateBadgeText}>UPDATE AVAILABLE</Text>
                  </View>
                  <Text style={[styles.drawerUpdateVersionText, { color: isDark ? '#93c5fd' : '#1d4ed8' }]}>
                    v{availableUpdate.version}
                  </Text>
                </View>
                <Text
                  style={[styles.drawerUpdateDescText, { color: isDark ? '#cbd5e1' : '#475569' }]}
                  numberOfLines={2}
                >
                  {availableUpdate.summary || 'A newer version of Ashirwad Connect is available with critical enhancements.'}
                </Text>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.drawerUpdateActionBtn}
                  onPress={() => {
                    setSidebarOpen(false);
                    setShowUpdateModal(true);
                  }}
                >
                  <Text style={styles.drawerUpdateActionBtnText}>⚡ Update App Now</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Enterprise Platform Footer Stamp */}
            <TouchableOpacity
              activeOpacity={0.7}
              style={[
                styles.drawerFooterStamp,
                Platform.OS === 'android' && { paddingBottom: Math.max(20, androidInsets.bottom + 12) },
              ]}
              onPress={() => {
                setShowUpdateModal(true);
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                <Text style={[styles.drawerFooterText, { color: isDark ? '#64748b' : '#94a3b8' }]}>
                  ASHIRWAD ENTERPRISES • v{effectiveVersion} (Build {effectiveBuild})
                </Text>
                {availableUpdate && <View style={styles.drawerFooterUpdateDot} />}
              </View>
              {availableUpdate && (
                <Text style={styles.drawerFooterUpdateAvailableText}>
                  🚀 Update available (v{availableUpdate.version}) — Tap to update
                </Text>
              )}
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

        {/* Precision Incident Diagnostics & Issue Reporter Modal */}
        <AshirwadIssueReporterModal
          visible={showIssueReporterModal}
          onClose={() => setShowIssueReporterModal(false)}
          user={user}
          currentScreenName={activeStack ? activeStack.screen : currentTab}
        />

        {/* Ashirwad Direct App Update Modal */}
        <AshirwadAppUpdateModal
          visible={showUpdateModal}
          onClose={() => {
            setShowUpdateModal(false);
            if (availableUpdate?.version) {
              GitReleaseUpdateService.markPromptDismissed(
                availableUpdate.version,
                availableUpdate.buildNumber
              ).catch(() => {});
            }
          }}
          currentVersion={effectiveVersion}
          currentBuild={effectiveBuild}
          latestVersion={availableUpdate?.version || CURRENT_APP_VERSION}
          latestBuild={String(availableUpdate?.buildNumber || CURRENT_APP_BUILD)}
          summary={availableUpdate?.summary}
          highlights={availableUpdate?.highlights}
          downloadUrl={availableUpdate?.downloadUrl}
          releaseHtmlUrl={availableUpdate?.releaseHtmlUrl}
          source={availableUpdate?.source}
          mandatory={availableUpdate?.mandatory}
        />

        {/* Heads-up Mobile Push Notification Banner (System Style) */}
        <MobilePushBanner
          onNavigate={(screen, params) => {
            if (params?.openUpdateModal) {
              setShowUpdateModal(true);
              return;
            }
            navigation.navigate(screen, params);
          }}
        />
      </View>

      {/* Built-in Biometric & PIN App Lock Overlay (Enforced on App Close/Reopen & Background Resume) */}
      <AshirwadAppLockScreen visible={isAppLocked} isSplashActive={isInitialLoading} />

      {/* App Switcher Privacy Curtain */}
      {isPrivacyShielded && !isAppLocked && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 99980,
            backgroundColor: isDark ? '#070c17' : '#f5f1ea',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AshirwadFestiveLogo
            size={84}
            shape="rounded"
            backgroundColor="#ffffff"
            imageStyle={{ marginBottom: 0 }}
          />
          <View style={{ height: 14 }} />
          <Text style={{ fontSize: 18, fontWeight: '900', color: isDark ? '#f8fafc' : '#0f172a' }}>
            Ashirwad Connect
          </Text>
          <Text style={{ fontSize: 12, fontWeight: '700', color: '#ea580c', marginTop: 4 }}>
            🔒 Protected Workspace
          </Text>
        </View>
      )}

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
    paddingTop: 4,
    paddingBottom: 10,
    paddingHorizontal: 2,
    borderBottomWidth: 1,
  },
  drawerCompanyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 6,
  },
  drawerLogoContainer: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#d97706',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
    padding: 3,
  },
  drawerLogoImage: {
    width: 40,
    height: 40,
  },
  drawerCompanyTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  drawerAuthBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
    marginBottom: 1,
  },
  drawerAuthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    gap: 4.5,
  },
  drawerAuthPulseDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#16a34a',
  },
  drawerAuthPillText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  drawerTerritoryText: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.1,
    marginTop: 1,
  },
  closeDrawerBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  closeDrawerText: {
    fontSize: 14,
    fontWeight: '800',
  },
  drawerVipCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1.2,
    paddingVertical: 12,
    paddingHorizontal: 13,
    marginBottom: 10,
  },
  drawerAiCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1.2,
    paddingVertical: 12,
    paddingHorizontal: 13,
    marginBottom: 10,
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
    marginTop: 20,
    marginBottom: 6,
  },
  drawerSectionHeader: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.8,
  },
  drawerItemsList: {
    marginBottom: 4,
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
    paddingVertical: 9,
    paddingHorizontal: 4,
  },
  drawerItemBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148, 163, 184, 0.15)',
  },
  drawerIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#64748b',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  drawerItemIcon: {
    fontSize: 17,
  },
  drawerItemTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  drawerItemDesc: {
    fontSize: 11.5,
    marginTop: 2,
    letterSpacing: -0.1,
  },
  drawerArrowText: {
    fontSize: 16,
    fontWeight: '500',
    marginLeft: 8,
  },
  activeSelectionDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#ea580c',
  },
  liveAiBadge: {
    backgroundColor: '#ef4444',
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 10,
  },
  liveAiBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  // Sign Out & Stamp
  drawerLogoutBtn: {
    marginTop: 22,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
  },
  drawerLogoutText: {
    color: '#ef4444',
    fontWeight: '800',
    fontSize: 14,
  },
  drawerUpdateCard: {
    marginTop: 18,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    gap: 8,
  },
  drawerUpdateTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  drawerUpdateBadge: {
    backgroundColor: '#3b82f6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  drawerUpdateBadgeText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  drawerUpdateVersionText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  drawerUpdateDescText: {
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '500',
  },
  drawerUpdateActionBtn: {
    backgroundColor: '#2563eb',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 3,
  },
  drawerUpdateActionBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  drawerFooterStamp: {
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8,
    gap: 4,
  },
  drawerFooterUpdateDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#3b82f6',
  },
  drawerFooterUpdateAvailableText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#3b82f6',
    letterSpacing: 0.2,
    marginTop: 2,
  },
  drawerFooterStampUpdate: {
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(234, 88, 12, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(234, 88, 12, 0.3)',
    gap: 3,
  },
  updateBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  updatePulseDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#ea580c',
  },
  updateAvailableTitle: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#ea580c',
    letterSpacing: 0.5,
  },
  updateActionLink: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ea580c',
    marginTop: 2,
  },
  upToDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  greenCheckDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#22c55e',
  },
  drawerFooterText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  drawerFooterSubText: {
    fontSize: 9.5,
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
