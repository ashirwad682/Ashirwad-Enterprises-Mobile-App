import React, { useState, useEffect, useRef } from 'react';
import { registerRootComponent } from 'expo';
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView, StatusBar, BackHandler, Platform } from 'react-native';

const ToastAndroid = (require('react-native') as any).ToastAndroid;
import { ThemeProvider, useTheme } from '@ashirwad/theme';
import { AuthProvider } from '@ashirwad/auth';
import { Order } from '@ashirwad/types';
import { WarehouseOrdersScreen } from './src/screens/WarehouseOrdersScreen';
import { InventoryStockScreen } from './src/screens/InventoryStockScreen';
import { WarehouseProfileScreen } from './src/screens/WarehouseProfileScreen';
import { PackChecklistModal } from './src/screens/PackChecklistModal';

type Tab = 'Orders' | 'Inventory' | 'Profile';

function MainWarehouseApp() {
  const { theme, isDark } = useTheme();
  const [currentTab, setCurrentTab] = useState<Tab>('Orders');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [packModalVisible, setPackModalVisible] = useState(false);
  const lastBackPressTimeRef = useRef(0);

  const handleOpenPackModal = (order: Order) => {
    setSelectedOrder(order);
    setPackModalVisible(true);
  };

  // ——— Hardware/System Back Button Handler ———
  // Priority: pack modal → non-Orders tab → double-back exit confirmation
  useEffect(() => {
    const onBackPress = () => {
      // 1. Close packing checklist modal if open
      if (packModalVisible) {
        setPackModalVisible(false);
        return true;
      }
      // 2. Navigate non-Orders tabs back to Orders
      if (currentTab !== 'Orders') {
        setCurrentTab('Orders');
        return true;
      }
      // 3. Double-back exit confirmation at Orders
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
  }, [packModalVisible, currentTab]);

  const renderScreen = () => {

    switch (currentTab) {
      case 'Orders':
        return <WarehouseOrdersScreen onOpenPackModal={handleOpenPackModal} />;
      case 'Inventory':
        return <InventoryStockScreen />;
      case 'Profile':
        return <WarehouseProfileScreen />;
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      <View style={styles.body}>{renderScreen()}</View>

      <View style={[styles.bottomBar, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {[
          { key: 'Orders', icon: '📦', label: 'Pack Orders' },
          { key: 'Inventory', icon: '📊', label: 'Stock Levels' },
          { key: 'Profile', icon: '🏬', label: 'Warehouse Hub' },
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

      {/* Packing Checklist Modal */}
      <PackChecklistModal
        visible={packModalVisible}
        order={selectedOrder}
        onClose={() => setPackModalVisible(false)}
        onSuccess={() => {}}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider initialRole="warehouse">
        <MainWarehouseApp />
      </AuthProvider>
    </ThemeProvider>
  );
}

registerRootComponent(App);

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
  tabIcon: { fontSize: 22 },
  tabLabel: { fontSize: 11, marginTop: 4 },
});
