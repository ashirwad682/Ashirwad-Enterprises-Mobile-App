import React, { useState, useEffect, useRef } from 'react';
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
} from 'react-native';

const ToastAndroid = (require('react-native') as any).ToastAndroid;

LogBox.ignoreLogs([
  'Unable to open the Phone app in the simulator',
  'Cannot open telephone URLs',
]);
import { ThemeProvider } from '@ashirwad/theme';
import { AuthProvider } from '@ashirwad/auth';
import { Order } from '@ashirwad/types';
import { deliveryApi, persistentCache } from '@ashirwad/api';
// Main Delivery App with real database milestones & status sync
import { DeliveryTasksScreen } from './src/screens/DeliveryTasksScreen';
import { AttendanceScreen } from './src/screens/AttendanceScreen';
import { JourneyMapScreen } from './src/screens/JourneyMapScreen';
import { CashValidationModal } from './src/screens/CashValidationModal';
import { OTPVerificationModal } from './src/screens/OTPVerificationModal';
import { DeliveryProfileScreen } from './src/screens/DeliveryProfileScreen';
import { DeliveryLoginScreen } from './src/screens/DeliveryLoginScreen';

type Tab = 'Tasks' | 'Attendance' | 'Profile';

const PARTNER_STORAGE_KEY = 'ashirwad_delivery_partner_session';

// ==================== ADVANCED PROFESSIONAL VECTOR ICONS ====================

const DeliveriesIcon: React.FC<{ focused: boolean; color: string }> = ({ focused, color }) => (
  <View style={iconStyles.container}>
    <View
      style={[
        iconStyles.boxBody,
        {
          borderColor: color,
          backgroundColor: focused ? 'rgba(234, 88, 12, 0.12)' : 'transparent',
        },
      ]}
    >
      <View style={[iconStyles.boxFoldLine, { backgroundColor: color }]} />
      <View
        style={[
          iconStyles.boxBand,
          {
            backgroundColor: focused ? color : 'rgba(100, 116, 139, 0.4)',
          },
        ]}
      />
    </View>
  </View>
);

const AttendanceIcon: React.FC<{ focused: boolean; color: string }> = ({ focused, color }) => (
  <View style={iconStyles.container}>
    <View style={[iconStyles.chronoCrown, { backgroundColor: color }]} />
    <View
      style={[
        iconStyles.chronoDial,
        {
          borderColor: color,
          backgroundColor: focused ? 'rgba(234, 88, 12, 0.12)' : 'transparent',
        },
      ]}
    >
      <View style={[iconStyles.chronoPivot, { backgroundColor: color }]} />
      <View style={[iconStyles.chronoHourHand, { backgroundColor: color }]} />
      <View style={[iconStyles.chronoMinuteHand, { backgroundColor: color }]} />
    </View>
  </View>
);

const ProfileIcon: React.FC<{ focused: boolean; color: string }> = ({ focused, color }) => (
  <View style={iconStyles.container}>
    <View
      style={[
        iconStyles.userHead,
        {
          borderColor: color,
          backgroundColor: focused ? color : 'transparent',
        },
      ]}
    />
    <View
      style={[
        iconStyles.userTorso,
        {
          borderColor: color,
          backgroundColor: focused ? 'rgba(234, 88, 12, 0.18)' : 'transparent',
        },
      ]}
    />
  </View>
);

const iconStyles = StyleSheet.create({
  container: {
    width: 22,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  boxBody: {
    width: 17,
    height: 14,
    borderRadius: 3.5,
    borderWidth: 1.6,
    position: 'relative',
    overflow: 'hidden',
    alignItems: 'center',
  },
  boxFoldLine: {
    position: 'absolute',
    top: 3.5,
    left: 0,
    right: 0,
    height: 1.2,
    opacity: 0.8,
  },
  boxBand: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 3.2,
    borderRadius: 0.5,
  },
  chronoCrown: {
    position: 'absolute',
    top: 0,
    width: 3.8,
    height: 1.4,
    borderRadius: 0.7,
  },
  chronoDial: {
    width: 15,
    height: 15,
    borderRadius: 7.5,
    borderWidth: 1.6,
    marginTop: 1.6,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  chronoPivot: {
    width: 2.2,
    height: 2.2,
    borderRadius: 1.1,
    position: 'absolute',
  },
  chronoHourHand: {
    position: 'absolute',
    top: 2.6,
    width: 1.3,
    height: 4.2,
    borderRadius: 0.65,
  },
  chronoMinuteHand: {
    position: 'absolute',
    left: 6.8,
    width: 3.8,
    height: 1.3,
    borderRadius: 0.65,
  },
  userHead: {
    width: 6.8,
    height: 6.8,
    borderRadius: 3.4,
    borderWidth: 1.6,
    marginBottom: 1.2,
  },
  userTorso: {
    width: 14.5,
    height: 6,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    borderBottomLeftRadius: 1.5,
    borderBottomRightRadius: 1.5,
    borderWidth: 1.6,
    borderBottomWidth: 1.6,
  },
});

function MainDeliveryApp() {
  const [currentPartner, setCurrentPartner] = useState<any | null>(() => {
    return persistentCache.getSync<any>(PARTNER_STORAGE_KEY) || null;
  });
  const [currentTab, setCurrentTab] = useState<Tab>('Tasks');
  const [activeStack, setActiveStack] = useState<{ screen: string; params?: any } | null>(null);

  const [activeTasksCount, setActiveTasksCount] = useState<number>(0);

  const handleLogout = () => {
    persistentCache.invalidate(PARTNER_STORAGE_KEY);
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
            setCurrentPartner((prev: any) => ({ ...prev, ...profile }));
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

  const navigation = {
    navigate: (screen: string, params?: any) => {
      if (['Tasks', 'Attendance', 'Profile'].includes(screen)) {
        setActiveStack(null);
        setCurrentTab(screen as Tab);
      } else {
        setActiveStack({ screen, params });
      }
    },
    goBack: () => setActiveStack(null),
  };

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

  // Hardware Back Button Handler
  const lastBackPressTimeRef = useRef(0);
  useEffect(() => {
    const onBackPress = () => {
      if (cashModalVisible) {
        setCashModalVisible(false);
        return true;
      }
      if (otpModalVisible) {
        setOtpModalVisible(false);
        return true;
      }
      if (activeStack) {
        setActiveStack(null);
        return true;
      }
      if (currentTab !== 'Tasks') {
        setCurrentTab('Tasks');
        return true;
      }
      // Double-back exit confirmation at Tasks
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
  }, [cashModalVisible, otpModalVisible, activeStack, currentTab]);

  // If logged out, render website-styled Login Screen
  if (!currentPartner) {
    return (
      <DeliveryLoginScreen
        onLoginSuccess={(partner) => {
          persistentCache.set(PARTNER_STORAGE_KEY, partner, 30 * 24 * 60 * 60 * 1000);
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
          />
        );
      case 'Attendance':
        return <AttendanceScreen partner={currentPartner} />;
      case 'Profile':
        return (
          <DeliveryProfileScreen
            partner={currentPartner}
            onLogout={handleLogout}
          />
        );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

      {activeStack && (
        <View style={styles.subHeader}>
          <TouchableOpacity onPress={navigation.goBack} style={styles.backBtn}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.subTitle}>{activeStack.screen}</Text>
          <View style={{ width: 60 }} />
        </View>
      )}

      <View style={styles.body}>{renderScreen()}</View>

      {!activeStack && (
        <View style={styles.floatingBarWrapper} pointerEvents="box-none">
          <View style={styles.floatingBar}>
            {/* Top specular reflection highlight */}
            <View style={styles.glassReflection} />

            {[
              {
                key: 'Tasks',
                icon: DeliveriesIcon,
                label: 'Deliveries',
                badge: activeTasksCount > 0 ? activeTasksCount : undefined,
              },
              { key: 'Attendance', icon: AttendanceIcon, label: 'Duty Attendance' },
              { key: 'Profile', icon: ProfileIcon, label: 'Profile Hub' },
            ].map((tab) => {
              const isActive = currentTab === tab.key;
              const IconComp = tab.icon;
              const iconColor = isActive ? '#EA580C' : '#64748B';
              return (
                <TouchableOpacity
                  key={tab.key}
                  activeOpacity={0.7}
                  onPress={() => {
                    setActiveStack(null);
                    setCurrentTab(tab.key as Tab);
                  }}
                  style={[styles.tabBtn, isActive && styles.tabBtnActive]}
                >
                  <View style={styles.iconWrapper}>
                    <IconComp focused={isActive} color={iconColor} />
                    {tab.badge !== undefined && tab.badge !== null && (
                      <View style={styles.tabBadge}>
                        <Text style={styles.tabBadgeText}>{tab.badge}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>
                    {tab.label}
                  </Text>
                  {isActive && <View style={styles.activeDot} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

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
        }}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider initialRole="delivery_partner">
        <MainDeliveryApp />
      </AuthProvider>
    </ThemeProvider>
  );
}

registerRootComponent(App);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  body: {
    flex: 1,
  },
  subHeader: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(226, 232, 240, 0.8)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  backBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 107, 0, 0.08)',
  },
  backText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FF6B00',
  },
  subTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  floatingBarWrapper: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 16 : 10,
    left: 20,
    right: 20,
    alignItems: 'center',
  },
  floatingBar: {
    flexDirection: 'row',
    width: '100%',
    height: 56,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: 28,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    borderTopColor: '#FFFFFF',
    borderBottomColor: 'rgba(226, 232, 240, 0.75)',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 14,
    overflow: 'hidden',
  },
  glassReflection: {
    position: 'absolute',
    top: 0,
    left: 18,
    right: 18,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 1,
  },
  tabBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    paddingVertical: 4,
    borderRadius: 18,
    position: 'relative',
  },
  tabBtnActive: {
    backgroundColor: 'rgba(255, 107, 0, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 0, 0.22)',
    marginHorizontal: 3,
  },
  iconWrapper: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadge: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: '#FF3B30',
    borderRadius: 8,
    minWidth: 15,
    height: 15,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    shadowColor: '#FF3B30',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.35,
    shadowRadius: 2,
    elevation: 4,
  },
  tabBadgeText: {
    fontSize: 8.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  tabLabel: {
    fontSize: 9.5,
    marginTop: 2,
    color: '#64748B',
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  tabLabelActive: {
    color: '#EA580C',
    fontWeight: '900',
  },
  activeDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#EA580C',
    marginTop: 1.5,
  },
});
