import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { registerRootComponent } from 'expo';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  BackHandler,
  Platform,
  LogBox,
  AppState,
  AppStateStatus,
  Animated,
  PanResponder,
  Dimensions,
  Easing,
} from 'react-native';

const ToastAndroid = (require('react-native') as any).ToastAndroid;
const SCREEN_WIDTH = Dimensions.get('window').width;

LogBox.ignoreLogs([
  'Unable to open the Phone app in the simulator',
  'Cannot open telephone URLs',
]);
import { Ionicons } from '@expo/vector-icons';
import { ThemeProvider } from '@ashirwad/theme';
import { AuthProvider, AppLockService, BiometricService, safeStore } from '@ashirwad/auth';
import { Order } from '@ashirwad/types';
import { deliveryApi, persistentCache } from '@ashirwad/api';
// Main Delivery App with real database milestones & status sync
import { DeliveryTasksScreen } from './src/screens/DeliveryTasksScreen';
import { AttendanceScreen } from './src/screens/AttendanceScreen';
import { JourneyMapScreen } from './src/screens/JourneyMapScreen';
import { CashValidationModal } from './src/screens/CashValidationModal';
import { OTPVerificationModal } from './src/screens/OTPVerificationModal';
import { DeliveryProfileScreen } from './src/screens/DeliveryProfileScreen';
import { DeliverySettingsScreen } from './src/screens/DeliverySettingsScreen';
import { DeliveryPasswordScreen } from './src/screens/DeliveryPasswordScreen';
import { DeliveryLoginScreen } from './src/screens/DeliveryLoginScreen';
import { DeliveryAppLockScreen } from './src/components/DeliveryAppLockScreen';
import { WinterSnowOverlay, StoredSnowCap } from './src/components/WinterSnowOverlay';
import { FestivalThemeProvider, useFestivalTheme } from './src/context/FestivalThemeContext';

type Tab = 'Tasks' | 'Attendance' | 'Profile';
type StackEntry = { screen: string; params?: any; originTab: Tab };

const PARTNER_STORAGE_KEY = 'ashirwad_delivery_partner_session';
const PERMANENT_SESSION_KEY = 'ashirwad_delivery_partner_permanent_session';
const APPLOCK_DEFAULT_INIT_PREFIX = 'ashirwad_delivery_applock_default_init_';
const HUNDRED_YEARS_MS = 100 * 365 * 24 * 60 * 60 * 1000;

async function ensureDefaultAppLockEnabled(pid: string): Promise<boolean> {
  if (!pid) return false;
  try {
    const initKey = `${APPLOCK_DEFAULT_INIT_PREFIX}${pid}`;
    const alreadyInitialized = await safeStore.getItemAsync(initKey);
    if (!alreadyInitialized) {
      const caps = await BiometricService.getCapabilities();
      await AppLockService.setEnabled(pid, true);
      if (caps.available) {
        await AppLockService.setUseBiometrics(pid, true);
      }
      await safeStore.setItemAsync(initKey, '1');
    }
    return await AppLockService.shouldLockOnLaunch(pid);
  } catch {
    return false;
  }
}

function MainDeliveryApp() {
  const [currentPartner, setCurrentPartner] = useState<any | null>(() => {
    return persistentCache.getSync<any>(PARTNER_STORAGE_KEY) || null;
  });
  const [sessionHydrating, setSessionHydrating] = useState<boolean>(() => {
    return !persistentCache.getSync<any>(PARTNER_STORAGE_KEY);
  });
  const [isAppLocked, setIsAppLocked] = useState<boolean>(false);
  const backgroundedAtRef = useRef<number | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  const [currentTab, setCurrentTab] = useState<Tab>('Tasks');
  const [tabHistory, setTabHistory] = useState<Tab[]>(['Tasks']);
  const [navStack, setNavStack] = useState<StackEntry[]>([]);
  const activeStack = navStack.length > 0 ? navStack[navStack.length - 1] : null;

  // Refs for gesture/back handlers so PanResponder always reads latest state
  const navStackRef = useRef<StackEntry[]>(navStack);
  const tabHistoryRef = useRef<Tab[]>(tabHistory);
  const currentTabRef = useRef<Tab>(currentTab);
  const isAppLockedRef = useRef<boolean>(isAppLocked);
  const cashModalVisibleRef = useRef<boolean>(false);
  const otpModalVisibleRef = useRef<boolean>(false);
  const isAnimatingBackRef = useRef<boolean>(false);

  const swipeX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    navStackRef.current = navStack;
  }, [navStack]);
  useEffect(() => {
    tabHistoryRef.current = tabHistory;
  }, [tabHistory]);
  useEffect(() => {
    currentTabRef.current = currentTab;
  }, [currentTab]);
  useEffect(() => {
    isAppLockedRef.current = isAppLocked;
  }, [isAppLocked]);

  const [activeTasksCount, setActiveTasksCount] = useState<number>(0);
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);

  // Hydrate permanent session from SecureStore (never auto-logs out until user logs out)
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        let partnerData = persistentCache.getSync<any>(PARTNER_STORAGE_KEY) || null;
        if (!partnerData) {
          const raw = await safeStore.getItemAsync(PERMANENT_SESSION_KEY);
          if (raw) {
            partnerData = JSON.parse(raw);
            if (partnerData) {
              persistentCache.set(PARTNER_STORAGE_KEY, partnerData, HUNDRED_YEARS_MS);
            }
          }
        }
        if (!mounted) return;
        if (partnerData) {
          setCurrentPartner(partnerData);
          const pid = partnerData.id || partnerData.delivery_partner_id;
          if (pid) {
            const shouldLock = await ensureDefaultAppLockEnabled(pid);
            if (mounted && shouldLock) {
              setIsAppLocked(true);
            }
          }
        }
      } catch {}
      if (mounted) setSessionHydrating(false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const festivalTheme = useFestivalTheme();

  // Re-lock app when returning from background if App Lock is enabled
  useEffect(() => {
    const pid = currentPartner?.id || currentPartner?.delivery_partner_id;
    if (!pid) return;

    const sub = AppState.addEventListener('change', async (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;

      if (nextState === 'background') {
        backgroundedAtRef.current = Date.now();
        return;
      }

      if ((prev === 'background' || prev === 'inactive') && nextState === 'active') {
        const bgAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        if (bgAt === null) return;
        try {
          const shouldLock = await AppLockService.shouldLockOnLaunch(pid);
          if (!shouldLock) return;
          const cfg = await AppLockService.getConfig(pid);
          const elapsedSec = (Date.now() - bgAt) / 1000;
          if (cfg.lockTimeoutSeconds === 0 || elapsedSec >= cfg.lockTimeoutSeconds) {
            setIsAppLocked(true);
          }
        } catch {}
      }
    });

    return () => sub.remove();
  }, [currentPartner?.id, currentPartner?.delivery_partner_id]);

  const handleLogout = async () => {
    setIsAppLocked(false);
    setNavStack([]);
    setTabHistory(['Tasks']);
    setCurrentTab('Tasks');
    persistentCache.invalidate(PARTNER_STORAGE_KEY);
    try {
      await safeStore.deleteItemAsync(PERMANENT_SESSION_KEY);
    } catch {}
    setCurrentPartner(null);
  };

  // Fetch live partner details and real active tasks from database
  useEffect(() => {
    const pid = currentPartner?.id || currentPartner?.delivery_partner_id;
    if (pid) {
      deliveryApi
        .getProfile(pid)
        .then((profile) => {
          if (profile) {
            setCurrentPartner((prev: any) => {
              const merged = { ...prev, ...profile };
              persistentCache.set(PARTNER_STORAGE_KEY, merged, HUNDRED_YEARS_MS);
              safeStore.setItemAsync(PERMANENT_SESSION_KEY, JSON.stringify(merged)).catch(() => {});
              return merged;
            });
          }
        })
        .catch(() => {});

      const fetchActiveCount = () => {
        const queryId = currentPartner?.id || currentPartner?.delivery_partner_id;
        if (!queryId) return;
        deliveryApi
          .getAssignedOrders(queryId)
          .then((orderList) => {
            if (Array.isArray(orderList)) {
              const count = orderList.filter((o: any) => o.delivery_status !== 'delivered').length;
              setActiveTasksCount(count);
            }
          })
          .catch(() => {});
      };

      fetchActiveCount();
      const interval = setInterval(fetchActiveCount, 8000);
      return () => clearInterval(interval);
    }
  }, [currentPartner?.id, currentPartner?.delivery_partner_id]);

  // Modals
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [cashModalVisible, setCashModalVisible] = useState(false);
  const [otpModalVisible, setOtpModalVisible] = useState(false);
  const [codAmountReceived, setCodAmountReceived] = useState<number | undefined>(undefined);

  useEffect(() => {
    cashModalVisibleRef.current = cashModalVisible;
  }, [cashModalVisible]);
  useEffect(() => {
    otpModalVisibleRef.current = otpModalVisible;
  }, [otpModalVisible]);

  const switchToTab = useCallback((nextTab: Tab) => {
    setNavStack([]);
    setCurrentTab(nextTab);
    setTabHistory((prev) => {
      if (nextTab === 'Tasks') return ['Tasks'];
      if (prev[prev.length - 1] === nextTab) return prev;
      return [...prev.slice(-6), nextTab];
    });
  }, []);

  const popHistoryImmediate = useCallback(() => {
    const stack = navStackRef.current;
    if (stack.length > 0) {
      const popped = stack[stack.length - 1];
      const nextStack = stack.slice(0, -1);
      setNavStack(nextStack);
      if (nextStack.length === 0 && popped.originTab && popped.originTab !== currentTabRef.current) {
        setCurrentTab(popped.originTab);
      }
      return true;
    }

    const history = tabHistoryRef.current;
    if (history.length > 1) {
      const nextHistory = history.slice(0, -1);
      const prevTab = nextHistory[nextHistory.length - 1] || 'Tasks';
      setTabHistory(nextHistory);
      setCurrentTab(prevTab);
      return true;
    }

    if (currentTabRef.current !== 'Tasks') {
      setTabHistory(['Tasks']);
      setCurrentTab('Tasks');
      return true;
    }

    return false;
  }, []);

  const animateBackAndPop = useCallback(() => {
    if (isAnimatingBackRef.current) return;
    if (navStackRef.current.length > 0) {
      isAnimatingBackRef.current = true;
      Animated.timing(swipeX, {
        toValue: SCREEN_WIDTH,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        popHistoryImmediate();
        swipeX.setValue(0);
        isAnimatingBackRef.current = false;
      });
    } else {
      popHistoryImmediate();
      swipeX.setValue(0);
    }
  }, [popHistoryImmediate, swipeX]);

  const navigateTo = useCallback(
    (screen: string, params?: any) => {
      if (['Tasks', 'Attendance', 'Profile'].includes(screen)) {
        swipeX.setValue(0);
        switchToTab(screen as Tab);
      } else {
        setNavStack((prev) => {
          const top = prev[prev.length - 1];
          if (top && top.screen === screen) {
            return [...prev.slice(0, -1), { screen, params, originTab: top.originTab }];
          }
          return [...prev, { screen, params, originTab: currentTabRef.current }];
        });
        swipeX.setValue(SCREEN_WIDTH * 0.28);
        Animated.timing(swipeX, {
          toValue: 0,
          duration: 210,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      }
    },
    [switchToTab, swipeX]
  );

  const navigation = useMemo(
    () => ({
      navigate: navigateTo,
      goBack: () => {
        if (isAnimatingBackRef.current) return;
        animateBackAndPop();
      },
      canGoBack: () =>
        navStackRef.current.length > 0 ||
        tabHistoryRef.current.length > 1 ||
        currentTabRef.current !== 'Tasks',
    }),
    [navigateTo, animateBackAndPop]
  );

  // Native-feeling Left-Edge Swipe-Back Gesture (iOS & Android)
  const edgeSwipePanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponderCapture: (evt, gs) => {
          if (isAppLockedRef.current || isAnimatingBackRef.current) return false;
          if (cashModalVisibleRef.current || otpModalVisibleRef.current) return false;

          const hasBack =
            navStackRef.current.length > 0 ||
            tabHistoryRef.current.length > 1 ||
            currentTabRef.current !== 'Tasks';
          if (!hasBack) return false;

          const topScreen = navStackRef.current[navStackRef.current.length - 1]?.screen;
          const edgeLimit = topScreen === 'Route' ? 28 : 42;
          const startedAtEdge = gs.x0 <= edgeLimit || evt.nativeEvent.pageX <= edgeLimit + 18;
          if (!startedAtEdge) return false;

          return gs.dx > 10 && Math.abs(gs.dx) > Math.abs(gs.dy) * 1.35;
        },
        onPanResponderGrant: () => {
          swipeX.stopAnimation();
        },
        onPanResponderMove: (_evt, gs) => {
          const clampedX = Math.max(0, Math.min(SCREEN_WIDTH, gs.dx));
          swipeX.setValue(clampedX);
        },
        onPanResponderRelease: (_evt, gs) => {
          const shouldPop = gs.dx > SCREEN_WIDTH * 0.28 || gs.vx > 0.45;
          if (shouldPop) {
            isAnimatingBackRef.current = true;
            Animated.timing(swipeX, {
              toValue: SCREEN_WIDTH,
              duration: 165,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }).start(() => {
              popHistoryImmediate();
              swipeX.setValue(0);
              isAnimatingBackRef.current = false;
            });
          } else {
            Animated.spring(swipeX, {
              toValue: 0,
              tension: 70,
              friction: 11,
              useNativeDriver: true,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(swipeX, {
            toValue: 0,
            tension: 70,
            friction: 11,
            useNativeDriver: true,
          }).start();
        },
      }),
    [popHistoryImmediate, swipeX]
  );

  const handleOpenCashModal = (order: Order) => {
    setSelectedOrder(order);
    setCashModalVisible(true);
  };

  const handleOpenOTPModal = (order: Order, codAmt?: number) => {
    setSelectedOrder(order);
    setCodAmountReceived(codAmt);
    setOtpModalVisible(true);
  };

  const handleCashSuccess = (cashAmount: number) => {
    setCashModalVisible(false);
    if (selectedOrder) {
      handleOpenOTPModal(selectedOrder, cashAmount);
    }
  };

  // Unified Hardware Back Button Handler (Android & iOS)
  const lastBackPressTimeRef = useRef(0);
  useEffect(() => {
    const onBackPress = () => {
      // Never allow back button to bypass App Lock
      if (isAppLocked) {
        const now = Date.now();
        if (Platform.OS === 'android' && now - lastBackPressTimeRef.current < 2000) {
          BackHandler.exitApp();
          return true;
        }
        lastBackPressTimeRef.current = now;
        if (Platform.OS === 'android') {
          ToastAndroid.show('Unlock app or press back again to exit', ToastAndroid.SHORT);
        }
        return true;
      }

      if (cashModalVisible) {
        setCashModalVisible(false);
        return true;
      }
      if (otpModalVisible) {
        setOtpModalVisible(false);
        return true;
      }
      if (navStackRef.current.length > 0) {
        animateBackAndPop();
        return true;
      }
      if (tabHistoryRef.current.length > 1 || currentTabRef.current !== 'Tasks') {
        popHistoryImmediate();
        return true;
      }
      // Double-back exit confirmation at root Tasks
      const now = Date.now();
      if (now - lastBackPressTimeRef.current < 2000) {
        BackHandler.exitApp();
        return true;
      }
      lastBackPressTimeRef.current = now;
      if (Platform.OS === 'android') {
        ToastAndroid.show('Press back again to exit', ToastAndroid.SHORT);
      }
      return true;
    };

    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [isAppLocked, cashModalVisible, otpModalVisible, animateBackAndPop, popHistoryImmediate]);

  // Wait briefly while restoring permanent session from SecureStore
  if (sessionHydrating) {
    return <View style={[styles.root, { backgroundColor: '#FDF4F5' }]} />;
  }

  // If logged out, render website-styled Login Screen
  if (!currentPartner) {
    return (
      <DeliveryLoginScreen
        onLoginSuccess={(partner) => {
          persistentCache.set(PARTNER_STORAGE_KEY, partner, HUNDRED_YEARS_MS);
          safeStore.setItemAsync(PERMANENT_SESSION_KEY, JSON.stringify(partner)).catch(() => {});
          const pid = partner?.id || partner?.delivery_partner_id;
          if (pid) {
            ensureDefaultAppLockEnabled(pid).catch(() => {});
          }
          setIsAppLocked(false);
          setCurrentPartner(partner);
          setCurrentTab('Tasks');
        }}
      />
    );
  }

  const renderScreen = () => {
    if (activeStack) {
      if (activeStack.screen === 'Route') {
        return <JourneyMapScreen navigation={navigation} route={{ params: activeStack.params }} />;
      }
      if (activeStack.screen === 'Settings') {
        return (
          <DeliverySettingsScreen
            partner={currentPartner}
            navigation={navigation}
            onLogout={handleLogout}
            onLockAppNow={() => setIsAppLocked(true)}
          />
        );
      }
      if (activeStack.screen === 'ChangePassword') {
        return (
          <DeliveryPasswordScreen
            partner={currentPartner}
            navigation={navigation}
          />
        );
      }
    }

    switch (currentTab) {
      case 'Tasks':
        return (
          <DeliveryTasksScreen
            partner={currentPartner}
            navigation={navigation}
            onOpenCashModal={handleOpenCashModal}
            onOpenOTPModal={(order) => handleOpenOTPModal(order)}
            onOpenAttendance={() => setCurrentTab('Attendance')}
            onLogout={handleLogout}
            onActiveTasksCountChange={setActiveTasksCount}
            refreshTrigger={refreshTrigger}
          />
        );
      case 'Attendance':
        return <AttendanceScreen partner={currentPartner} />;
      case 'Profile':
        return (
          <DeliveryProfileScreen
            partner={currentPartner}
            navigation={navigation}
            onLogout={handleLogout}
          />
        );
    }
  };

  const topSafeBg = festivalTheme.bg;
  const prevStackEntry = navStack.length > 1 ? navStack[navStack.length - 2] : null;
  const backButtonLabel = prevStackEntry
    ? prevStackEntry.screen === 'Route'
      ? 'Route'
      : prevStackEntry.screen === 'Settings'
        ? 'Settings'
        : prevStackEntry.screen
    : activeStack?.originTab === 'Tasks'
      ? 'Deliveries'
      : activeStack?.originTab || 'Back';

  const backdropOpacity = swipeX.interpolate({
    inputRange: [0, SCREEN_WIDTH],
    outputRange: [0.16, 0],
    extrapolate: 'clamp',
  });

  return (
    <View style={[styles.root, { backgroundColor: festivalTheme.bg }]}>
      <SafeAreaView style={[styles.topSafeArea, { backgroundColor: topSafeBg }]} />
      <StatusBar barStyle="dark-content" backgroundColor={topSafeBg} />

      <View
        style={[styles.swipeContainer, { backgroundColor: festivalTheme.bg }]}
        {...edgeSwipePanResponder.panHandlers}
      >
        {activeStack && (
          <Animated.View
            pointerEvents="none"
            style={[styles.swipeBackdrop, { opacity: backdropOpacity }]}
          />
        )}

        <Animated.View
          style={[
            styles.animatedPage,
            {
              backgroundColor: festivalTheme.bg,
              transform: [{ translateX: swipeX }],
            },
            activeStack ? styles.animatedPageElevated : null,
          ]}
        >
          {activeStack && (
            <View
              style={[
                styles.subHeader,
                {
                  backgroundColor: festivalTheme.bg,
                  borderBottomColor: festivalTheme.border,
                },
              ]}
            >
              <TouchableOpacity
                onPress={navigation.goBack}
                style={[
                  styles.backBtn,
                  {
                    backgroundColor: festivalTheme.primarySoft,
                    borderColor: festivalTheme.primaryBorder,
                  },
                ]}
                activeOpacity={0.75}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 14 }}
              >
                <Ionicons name="chevron-back" size={16} color={festivalTheme.primary} />
                <Text
                  style={[styles.backText, { color: festivalTheme.primary }]}
                  numberOfLines={1}
                >
                  {backButtonLabel}
                </Text>
              </TouchableOpacity>
              <Text style={styles.subTitle} numberOfLines={1}>
                {activeStack.screen === 'Route'
                  ? 'Route Navigation'
                  : activeStack.screen === 'ChangePassword'
                    ? 'Change Password'
                    : activeStack.screen}
              </Text>
              <View style={{ width: 82 }} />
            </View>
          )}

          <View style={styles.body}>{renderScreen()}</View>
        </Animated.View>
      </View>

      {!activeStack && (
        <View style={styles.floatingBarWrapper} pointerEvents="box-none">
          <View
            style={[
              styles.floatingBar,
              {
                backgroundColor: festivalTheme.tabBg,
                borderColor: festivalTheme.border,
              },
            ]}
          >
            {/* Resting stored snow cap during winter season */}
            <StoredSnowCap visible={festivalTheme.isWinter} />

            {[
              {
                key: 'Tasks',
                activeIcon: 'cube' as const,
                inactiveIcon: 'cube-outline' as const,
                label: 'Deliveries',
                badge: activeTasksCount > 0 ? activeTasksCount : undefined,
              },
              {
                key: 'Attendance',
                activeIcon: 'time' as const,
                inactiveIcon: 'time-outline' as const,
                label: 'Attendance',
              },
              {
                key: 'Profile',
                activeIcon: 'person' as const,
                inactiveIcon: 'person-outline' as const,
                label: 'Profile',
              },
            ].map((tab) => {
              const isActive = currentTab === tab.key;
              const iconColor = isActive ? festivalTheme.primary : '#64748B';
              return (
                <TouchableOpacity
                  key={tab.key}
                  activeOpacity={0.75}
                  onPress={() => {
                    swipeX.setValue(0);
                    switchToTab(tab.key as Tab);
                  }}
                  style={[
                    styles.tabBtn,
                    isActive && {
                      backgroundColor: festivalTheme.primarySoft,
                      borderWidth: 1,
                      borderColor: festivalTheme.primaryBorder,
                      marginHorizontal: 3,
                    },
                  ]}
                >
                  <View style={styles.iconWrapper}>
                    <Ionicons
                      name={isActive ? tab.activeIcon : tab.inactiveIcon}
                      size={20}
                      color={iconColor}
                    />
                    {tab.badge !== undefined && tab.badge !== null && (
                      <View
                        style={[
                          styles.tabBadge,
                          { backgroundColor: festivalTheme.primary },
                        ]}
                      >
                        <Text style={styles.tabBadgeText}>
                          {tab.badge > 99 ? '99+' : tab.badge}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text
                    style={[
                      styles.tabLabel,
                      isActive && { color: festivalTheme.primary, fontWeight: '800' },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* Subtle 60 FPS Winter Snowfall Overlay (non-blocking, auto-pauses in background) */}
      <WinterSnowOverlay active={festivalTheme.isWinter && !isAppLocked} />

      {/* Cash Validation Modal (COD Verification) */}
      <CashValidationModal
        visible={cashModalVisible}
        order={selectedOrder}
        partner={currentPartner}
        onClose={() => setCashModalVisible(false)}
        onSuccess={handleCashSuccess}
      />

      {/* OTP Verification Modal (Handover Completion) */}
      <OTPVerificationModal
        visible={otpModalVisible}
        order={selectedOrder}
        partner={currentPartner}
        codAmount={codAmountReceived}
        onClose={() => setOtpModalVisible(false)}
        onSuccess={() => {
          setOtpModalVisible(false);
          setSelectedOrder(null);
          setCodAmountReceived(undefined);
          setRefreshTrigger((prev) => prev + 1);
        }}
      />

      {/* Full-Screen App Lock Overlay (Face ID / Touch ID / 4-Digit PIN) */}
      <DeliveryAppLockScreen
        visible={isAppLocked}
        partner={currentPartner}
        onUnlock={() => setIsAppLocked(false)}
        onLogout={handleLogout}
      />
    </View>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider initialRole="delivery_partner">
        <FestivalThemeProvider>
          <MainDeliveryApp />
        </FestivalThemeProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

registerRootComponent(App);

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FDF4F5',
  },
  topSafeArea: {
    flex: 0,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0,
  },
  container: {
    flex: 1,
    backgroundColor: '#FDF4F5',
  },
  body: {
    flex: 1,
  },
  swipeContainer: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#FDF4F5',
  },
  swipeBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0F172A',
  },
  animatedPage: {
    flex: 1,
    backgroundColor: '#FDF4F5',
  },
  animatedPageElevated: {
    shadowColor: '#0F172A',
    shadowOffset: { width: -6, height: 0 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 12,
  },
  subHeader: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    backgroundColor: '#FDF4F5',
    borderBottomWidth: 1,
    borderBottomColor: '#F0E6DE',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  backText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#E11D48',
  },
  subTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  floatingBarWrapper: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 18 : 12,
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  floatingBar: {
    flexDirection: 'row',
    width: '100%',
    height: 62,
    backgroundColor: 'rgba(255, 255, 255, 0.97)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#EFE3DA',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 10,
  },
  glassReflection: {
    display: 'none',
  },
  tabBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    height: 46,
    borderRadius: 16,
    position: 'relative',
  },
  tabBtnActive: {
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    marginHorizontal: 3,
  },
  iconWrapper: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadge: {
    position: 'absolute',
    top: -5,
    right: -11,
    backgroundColor: '#E11D48',
    borderRadius: 9,
    minWidth: 17,
    height: 17,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  tabBadgeText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  tabLabel: {
    fontSize: 10.5,
    marginTop: 2,
    color: '#64748B',
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  tabLabelActive: {
    color: '#E11D48',
    fontWeight: '800',
  },
  activeDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#EA580C',
    marginTop: 1.5,
  },
});
