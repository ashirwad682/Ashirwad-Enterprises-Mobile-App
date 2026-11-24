import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView, StatusBar, BackHandler, Platform } from 'react-native';

const ToastAndroid = (require('react-native') as any).ToastAndroid;
import { ThemeProvider, useTheme } from '@ashirwad/theme';
import { AuthProvider } from '@ashirwad/auth';
import { AdminOverviewScreen } from './src/screens/AdminOverviewScreen';
import { AdminOrdersScreen } from './src/screens/AdminOrdersScreen';
import { AdminUsersScreen } from './src/screens/AdminUsersScreen';
import { AdminProductsScreen } from './src/screens/AdminProductsScreen';
import { AdminFinancialsScreen } from './src/screens/AdminFinancialsScreen';
import { AdminSettingsScreen } from './src/screens/AdminSettingsScreen';

type Tab = 'Overview' | 'Orders' | 'Users' | 'Products' | 'Financials' | 'Settings';

function MainAdminApp() {
  const { theme, isDark } = useTheme();
  const [currentTab, setCurrentTab] = useState<Tab>('Overview');
  const lastBackPressTimeRef = useRef(0);

  const navigation = {
    navigate: (screen: string) => {
      if (['Overview', 'Orders', 'Users', 'Products', 'Financials', 'Settings'].includes(screen)) {
        setCurrentTab(screen as Tab);
      }
    },
  };

  // ——— Hardware/System Back Button Handler ———
  // Priority: non-Overview tab → double-back exit confirmation
  useEffect(() => {
    const onBackPress = () => {
      // 1. Navigate non-Overview tabs back to Overview
      if (currentTab !== 'Overview') {
        setCurrentTab('Overview');
        return true;
      }
      // 2. Double-back exit confirmation at Overview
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
      case 'Overview':
        return <AdminOverviewScreen navigation={navigation} />;
      case 'Orders':
        return <AdminOrdersScreen />;
      case 'Users':
        return <AdminUsersScreen />;
      case 'Products':
        return <AdminProductsScreen />;
      case 'Financials':
        return <AdminFinancialsScreen />;
      case 'Settings':
        return <AdminSettingsScreen />;
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      <View style={styles.body}>{renderScreen()}</View>

      <View style={[styles.bottomBar, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {[
          { key: 'Overview', icon: '👑', label: 'Executive' },
          { key: 'Orders', icon: '🛒', label: 'Orders' },
          { key: 'Users', icon: '👥', label: 'KYC & Users' },
          { key: 'Products', icon: '📦', label: 'Catalog' },
          { key: 'Financials', icon: '💳', label: 'Financials' },
          { key: 'Settings', icon: '⚙️', label: 'Settings' },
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
      <AuthProvider initialRole="admin">
        <MainAdminApp />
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
