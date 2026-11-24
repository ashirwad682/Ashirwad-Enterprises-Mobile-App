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
import { useAuth } from '@ashirwad/auth';
import { AshirwadCard, AshirwadBadge } from '@ashirwad/ui';
import { formatCurrency } from '@ashirwad/utils';
import { managerApi, adminApi } from '@ashirwad/api';

export const ManagerDashboardScreen: React.FC<{ navigation: any; permissions: string[] }> = ({
  navigation,
  permissions,
}) => {
  const { theme, isDark } = useTheme();
  const { user } = useAuth();
  const [stats, setStats] = useState<any>({});
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async (forceRefresh = false) => {
    try {
      const data = await managerApi.getDashboardStats(user?.id, forceRefresh).catch(() => ({}));
      setStats(data);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  const hasPerm = (perm: string) => permissions.length === 0 || permissions.includes(perm);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(true); }} />}
    >
      <View style={styles.content}>
        {/* Welcome Header */}
        <AshirwadCard variant="elevated" style={styles.headerCard}>
          <Text style={styles.roleLabel}>OPERATIONS MANAGER</Text>
          <Text style={[styles.userName, { color: theme.textPrimary }]}>
            {user?.full_name || 'Operations Manager'}
          </Text>
          <Text style={[styles.hubText, { color: theme.textMuted }]}>
            Patna Territory Operations & Hub Dispatch
          </Text>
          <View style={{ marginTop: 8 }}>
            <AshirwadBadge label="✓ Active Manager Session" variant="success" />
          </View>
        </AshirwadCard>

        {/* Operational KPI Grid */}
        <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
          Today's Operational Metrics
        </Text>

        <View style={styles.kpiGrid}>
          {hasPerm('orders') && (
            <View style={[styles.kpiCard, { backgroundColor: isDark ? '#1e293b' : '#eff6ff', borderColor: '#bfdbfe' }]}>
              <Text style={styles.kpiIcon}>🛒</Text>
              <Text style={[styles.kpiVal, { color: '#1e40af' }]}>{stats.orders ?? 0}</Text>
              <Text style={[styles.kpiLabel, { color: '#3b82f6' }]}>Active Orders</Text>
            </View>
          )}

          {hasPerm('pending') && (
            <View style={[styles.kpiCard, { backgroundColor: isDark ? '#1e293b' : '#fffbeb', borderColor: '#fde68a' }]}>
              <Text style={styles.kpiIcon}>⏳</Text>
              <Text style={[styles.kpiVal, { color: '#b45309' }]}>{stats.pending ?? 0}</Text>
              <Text style={[styles.kpiLabel, { color: '#d97706' }]}>Pending Packing</Text>
            </View>
          )}

          {hasPerm('transactions-settlement') && (
            <View style={[styles.kpiCard, { backgroundColor: isDark ? '#1e293b' : '#ecfdf5', borderColor: '#a7f3d0' }]}>
              <Text style={styles.kpiIcon}>💵</Text>
              <Text style={[styles.kpiVal, { color: '#046a38' }]}>
                {formatCurrency(stats.settlementDue ?? 0)}
              </Text>
              <Text style={[styles.kpiLabel, { color: '#10b981' }]}>COD to Collect</Text>
            </View>
          )}

          {hasPerm('delivery-attendance') && (
            <View style={[styles.kpiCard, { backgroundColor: isDark ? '#1e293b' : '#fdf2f8', borderColor: '#fbcfe8' }]}>
              <Text style={styles.kpiIcon}>🛵</Text>
              <Text style={[styles.kpiVal, { color: '#9d174d' }]}>{stats.fleetOnDuty || '0 / 0'}</Text>
              <Text style={[styles.kpiLabel, { color: '#db2777' }]}>Fleet on Duty</Text>
            </View>
          )}
        </View>

        {/* Quick Operations Actions */}
        <Text style={[styles.sectionTitle, { color: theme.textPrimary, marginTop: 12 }]}>
          Quick Actions
        </Text>

        {hasPerm('orders') && (
          <TouchableOpacity
            style={[styles.actionRow, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => navigation.navigate('Orders')}
          >
            <Text style={styles.actionIcon}>📦</Text>
            <View style={styles.actionInfo}>
              <Text style={[styles.actionTitle, { color: theme.textPrimary }]}>
                Order Fulfillment & Assignment
              </Text>
              <Text style={[styles.actionSub, { color: theme.textMuted }]}>
                Assign warehouses & delivery partners to new orders
              </Text>
            </View>
            <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 18 }}>→</Text>
          </TouchableOpacity>
        )}

        {hasPerm('transactions-settlement') && (
          <TouchableOpacity
            style={[styles.actionRow, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => navigation.navigate('Settlement')}
          >
            <Text style={styles.actionIcon}>💰</Text>
            <View style={styles.actionInfo}>
              <Text style={[styles.actionTitle, { color: theme.textPrimary }]}>
                COD Collection Settlement
              </Text>
              <Text style={[styles.actionSub, { color: theme.textMuted }]}>
                Reconcile cash received from delivery partners
              </Text>
            </View>
            <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 18 }}>→</Text>
          </TouchableOpacity>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  headerCard: { borderRadius: 16, padding: 20, marginBottom: 16 },
  roleLabel: { color: BrandColors.saffron, fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  userName: { fontSize: 20, fontWeight: '900', marginTop: 2 },
  hubText: { fontSize: 12, marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 16 },
  kpiCard: { width: '48%', padding: 16, borderRadius: 14, borderWidth: 1 },
  kpiIcon: { fontSize: 24, marginBottom: 6 },
  kpiVal: { fontSize: 18, fontWeight: '900' },
  kpiLabel: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 10,
  },
  actionIcon: { fontSize: 26, marginRight: 14 },
  actionInfo: { flex: 1 },
  actionTitle: { fontSize: 14, fontWeight: '800' },
  actionSub: { fontSize: 11, marginTop: 2 },
});
