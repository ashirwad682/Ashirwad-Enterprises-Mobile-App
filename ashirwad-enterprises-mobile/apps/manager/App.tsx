import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView, StatusBar, BackHandler, Platform } from 'react-native';

const ToastAndroid = (require('react-native') as any).ToastAndroid;
import { ThemeProvider, useTheme } from '@ashirwad/theme';
import { AuthProvider } from '@ashirwad/auth';
import { ManagerDashboardScreen } from './src/screens/ManagerDashboardScreen';
import { ManagerOrdersScreen } from './src/screens/ManagerOrdersScreen';
import { SettlementScreen } from './src/screens/SettlementScreen';
import { DeliveryAttendanceScreen } from './src/screens/DeliveryAttendanceScreen';
import { ManagerProfileScreen } from './src/screens/ManagerProfileScreen';

type Tab = 'Dashboard' | 'Orders' | 'Settlement' | 'Attendance' | 'Profile';

function MainManagerApp() {
  const { theme, isDark } = useTheme();
  const [currentTab, setCurrentTab] = useState<Tab>('Dashboard');
  const lastBackPressTimeRef = useRef(0);

  // Permissions fetched from Supabase `manager_permissions` table
  const [permissions, setPermissions] = useState<string[]>([
    'orders',
    'pending',
    'transactions-settlement',
    'delivery-attendance',
    'products',
  ]);

  const navigation = {
    navigate: (screen: string) => {
      if (['Dashboard', 'Orders', 'Settlement', 'Attendance', 'Profile'].includes(screen)) {
        setCurrentTab(screen as Tab);
      }
    },
  };

  // ——— Hardware/System Back Button Handler ———
  // Priority: non-Dashboard tab → double-back exit confirmation
  useEffect(() => {
    const onBackPress = () => {
      // 1. Navigate non-Dashboard tabs back to Dashboard
      if (currentTab !== 'Dashboard') {
        setCurrentTab('Dashboard');
        return true;
      }
      // 2. Double-back exit confirmation at Dashboard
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
  }, [currentTab]);

  const renderScreen = () => {
    switch (currentTab) {
      case 'Dashboard':
        return <ManagerDashboardScreen navigation={navigation} permissions={permissions} />;
      case 'Orders':
        return <ManagerOrdersScreen />;
      case 'Settlement':
        return <SettlementScreen />;
      case 'Attendance':
        return <DeliveryAttendanceScreen />;
      case 'Profile':
        return <ManagerProfileScreen permissions={permissions} />;
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      <View style={styles.body}>{renderScreen()}</View>

      <View style={[styles.bottomBar, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {[
          { key: 'Dashboard', icon: '📊', label: 'Overview' },
          { key: 'Orders', icon: '🛒', label: 'Orders' },
          { key: 'Settlement', icon: '💰', label: 'COD Settlement' },
          { key: 'Attendance', icon: '🛵', label: 'Fleet Attendance' },
          { key: 'Profile', icon: '👔', label: 'Profile' },
        ].map((tab) => {
          const isActive = currentTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setCurrentTab(tab.key as Tab)}
              style={styles.tabBtn}
            >
              <Text style={styles.tabIcon}>{tab.icon}</Text>
              <Text
                style={[
                  styles.tabLabel,
                  { color: isActive ? theme.primary : theme.textMuted, fontWeight: isActive ? '800' : '600' },
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider initialRole="manager">
        <MainManagerApp />
      </AuthProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  body: { flex: 1 },
  bottomBar: {
    height: 64,
    flexDirection: 'row',
    borderTopWidth: 1,
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingBottom: 4,
  },
  tabBtn: { alignItems: 'center', justifyContent: 'center', flex: 1 },
  tabIcon: { fontSize: 20 },
  tabLabel: { fontSize: 10, marginTop: 3 },
});
