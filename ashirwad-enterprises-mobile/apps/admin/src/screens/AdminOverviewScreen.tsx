import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { AshirwadCard, AshirwadBadge } from '@ashirwad/ui';
import { formatCurrency } from '@ashirwad/utils';
import { adminApi, settingsApi } from '@ashirwad/api';
import { DistributorBranding } from '@ashirwad/types';

export const AdminOverviewScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme, isDark } = useTheme();
  const [stats, setStats] = useState<any>({});
  const [branding, setBranding] = useState<DistributorBranding | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    try {
      const [statsData, brandData] = await Promise.all([
        adminApi.getStats().catch(() => ({})),
        settingsApi.getBranding().catch(() => null),
      ]);
      setStats(statsData);
      if (brandData) setBranding(brandData);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />}
    >
      <View style={styles.content}>
        {/* Executive Banner */}
        <View style={[styles.banner, { backgroundColor: BrandColors.navy }]}>
          <Text style={styles.badge}>MASTER EXECUTIVE CONTROL</Text>
          <Text style={styles.companyTitle}>
            {branding?.company_name || 'ASHIRWAD ENTERPRISES'}
          </Text>
          <Text style={styles.tagline}>
            {branding?.tagline || 'Authorized Distributor'}
          </Text>
        </View>

        {/* Financial & Business KPIs */}
        <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
          Business Health & Financials
        </Text>

        <View style={styles.kpiGrid}>
          <View style={[styles.kpiCard, { backgroundColor: isDark ? '#1e293b' : '#eff6ff', borderColor: '#bfdbfe' }]}>
            <Text style={styles.kpiIcon}>💰</Text>
            <Text style={[styles.kpiVal, { color: '#1e40af' }]}>
              {formatCurrency(stats.revenue ?? stats.totalRevenue ?? 0)}
            </Text>
            <Text style={[styles.kpiLabel, { color: '#3b82f6' }]}>Monthly Revenue</Text>
          </View>

          <View style={[styles.kpiCard, { backgroundColor: isDark ? '#1e293b' : '#ecfdf5', borderColor: '#a7f3d0' }]}>
            <Text style={styles.kpiIcon}>🛒</Text>
            <Text style={[styles.kpiVal, { color: '#046a38' }]}>{stats.orders ?? stats.totalOrders ?? 0}</Text>
            <Text style={[styles.kpiLabel, { color: '#10b981' }]}>Total Orders</Text>
          </View>

          <View style={[styles.kpiCard, { backgroundColor: isDark ? '#1e293b' : '#fffbeb', borderColor: '#fde68a' }]}>
            <Text style={styles.kpiIcon}>👥</Text>
            <Text style={[styles.kpiVal, { color: '#b45309' }]}>{stats.users ?? stats.totalUsers ?? 0}</Text>
            <Text style={[styles.kpiLabel, { color: '#d97706' }]}>Retail Partners</Text>
          </View>

          <View style={[styles.kpiCard, { backgroundColor: isDark ? '#1e293b' : '#fef2f2', borderColor: '#fecaca' }]}>
            <Text style={styles.kpiIcon}>⚠️</Text>
            <Text style={[styles.kpiVal, { color: theme.danger }]}>{stats.pendingKyc ?? 0}</Text>
            <Text style={[styles.kpiLabel, { color: '#ef4444' }]}>Pending KYC</Text>
          </View>
        </View>

        {/* Quick Management Shortcuts */}
        <Text style={[styles.sectionTitle, { color: theme.textPrimary, marginTop: 14 }]}>
          Administrative Controls
        </Text>

        {[
          { key: 'Orders', icon: '🛒', title: 'Orders & Bill Management', sub: 'Assign fulfillment & generate GST invoices' },
          { key: 'Users', icon: '👥', title: 'Retailer KYC Approvals', sub: 'Approve Aadhaar, PAN, GSTIN & set credit limits' },
          { key: 'Products', icon: '📦', title: 'Catalog & Quantity Slabs', sub: 'Manage wholesale prices, stock & slab tiers' },
          { key: 'Financials', icon: '💳', title: 'Financials & COD Settlements', sub: 'Delivery settlements, refunds & salary payouts' },
        ].map((item) => (
          <TouchableOpacity
            key={item.key}
            style={[styles.menuRow, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => navigation.navigate(item.key)}
          >
            <Text style={styles.menuIcon}>{item.icon}</Text>
            <View style={styles.menuInfo}>
              <Text style={[styles.menuTitle, { color: theme.textPrimary }]}>{item.title}</Text>
              <Text style={[styles.menuSub, { color: theme.textMuted }]}>{item.sub}</Text>
            </View>
            <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 18 }}>→</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingBottom: 40 },
  banner: {
    paddingTop: 48,
    paddingBottom: 24,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  badge: { color: BrandColors.amber, fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
  companyTitle: { color: '#ffffff', fontSize: 22, fontWeight: '900', marginTop: 4 },
  tagline: { color: '#94a3b8', fontSize: 13, marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginHorizontal: 16, marginTop: 20, marginBottom: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 16 },
  kpiCard: { width: '48%', padding: 16, borderRadius: 14, borderWidth: 1 },
  kpiIcon: { fontSize: 24, marginBottom: 6 },
  kpiVal: { fontSize: 18, fontWeight: '900' },
  kpiLabel: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  menuIcon: { fontSize: 26, marginRight: 14 },
  menuInfo: { flex: 1 },
  menuTitle: { fontSize: 15, fontWeight: '800' },
  menuSub: { fontSize: 12, marginTop: 2 },
});
