import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadCard } from '@ashirwad/ui';
import { analyticsApi } from '@ashirwad/api';
import { formatCurrency } from '@ashirwad/utils';

export const AnalyticsScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const { theme, isDark } = useTheme();
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadAnalytics();
  }, []);

  const loadAnalytics = async () => {
    try {
      const res = await analyticsApi.getUserAnalytics(user?.id || '');
      setData(res);
    } catch (_) {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  const monthlyEntries = Object.entries(data?.monthlySpend || {});
  const maxMonthSpend = Math.max(...monthlyEntries.map(([, v]) => Number(v) || 0), 1);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={{ padding: 16 }}
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled={true}
      scrollEventThrottle={16}
      decelerationRate="normal"
      overScrollMode="always"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadAnalytics(); }} />
      }
    >
      <Text style={[styles.title, { color: theme.textPrimary }]}>
        Wholesale Spend & Analytics
      </Text>
      <Text style={[styles.subtitle, { color: theme.textMuted }]}>
        Track your store purchasing, savings, and volume trends.
      </Text>

      {/* 4 Stat Cards Grid */}
      <View style={styles.grid}>
        <AshirwadCard variant="elevated" style={[styles.gridCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}>
          <Text style={{ fontSize: 24, marginBottom: 4 }}>💰</Text>
          <Text style={[styles.statValue, { color: theme.textPrimary }]}>
            {formatCurrency(data?.totalSpend || 0)}
          </Text>
          <Text style={[styles.statLabel, { color: theme.textMuted }]}>Total Spend</Text>
        </AshirwadCard>

        <AshirwadCard variant="elevated" style={[styles.gridCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}>
          <Text style={{ fontSize: 24, marginBottom: 4 }}>🏷️</Text>
          <Text style={[styles.statValue, { color: '#16a34a' }]}>
            {formatCurrency(data?.totalSavings || 0)}
          </Text>
          <Text style={[styles.statLabel, { color: theme.textMuted }]}>Wholesale Savings</Text>
        </AshirwadCard>

        <AshirwadCard variant="elevated" style={[styles.gridCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}>
          <Text style={{ fontSize: 24, marginBottom: 4 }}>📦</Text>
          <Text style={[styles.statValue, { color: theme.textPrimary }]}>
            {data?.totalOrders || 0}
          </Text>
          <Text style={[styles.statLabel, { color: theme.textMuted }]}>Total Orders</Text>
        </AshirwadCard>

        <AshirwadCard variant="elevated" style={[styles.gridCard, { backgroundColor: isDark ? '#1e293b' : '#ffffff' }]}>
          <Text style={{ fontSize: 24, marginBottom: 4 }}>⭐</Text>
          <Text style={[styles.statValue, { color: '#f59e0b' }]}>
            {data?.rewardPoints || 0}
          </Text>
          <Text style={[styles.statLabel, { color: theme.textMuted }]}>Partner Points</Text>
        </AshirwadCard>
      </View>

      {/* Monthly Purchase Trend Bars */}
      <AshirwadCard variant="elevated" style={styles.chartCard}>
        <Text style={[styles.chartTitle, { color: theme.textPrimary }]}>
          Monthly Purchasing Trend
        </Text>
        <Text style={[styles.chartSubtitle, { color: theme.textMuted }]}>
          Gross wholesale volume ordered by month
        </Text>

        <View style={styles.barsContainer}>
          {monthlyEntries.map(([month, spend]) => {
            const heightPct = Math.round((Number(spend) / maxMonthSpend) * 100);
            return (
              <View key={month} style={styles.barColumn}>
                <Text style={[styles.barValue, { color: theme.textMuted }]}>
                  {formatCurrency(Number(spend))}
                </Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { height: `${Math.max(15, heightPct)}%`, backgroundColor: theme.primary },
                    ]}
                  />
                </View>
                <Text style={[styles.barMonth, { color: theme.textPrimary }]}>{month}</Text>
              </View>
            );
          })}
        </View>
      </AshirwadCard>

      {/* Wholesale Performance Insights */}
      <AshirwadCard variant="elevated" style={[styles.insightCard, { backgroundColor: isDark ? '#1e293b' : '#f0fdf4' }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
          <Text style={{ fontSize: 22, marginRight: 8 }}>💡</Text>
          <Text style={[styles.insightHeading, { color: '#166534' }]}>
            Wholesale Margin Optimization
          </Text>
        </View>
        <Text style={[styles.insightText, { color: isDark ? '#cbd5e1' : '#15803d' }]}>
          You saved an average of 12.8% on your beverage crates by utilizing tiered volume slabs.
          Tip: Ordering 25+ units per order unlocks Tier 3 (15% off) for maximum retailer profit margin.
        </Text>
      </AshirwadCard>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '800', marginBottom: 4 },
  subtitle: { fontSize: 13, marginBottom: 16 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  gridCard: {
    width: '48%',
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  statValue: { fontSize: 18, fontWeight: '800', marginVertical: 2 },
  statLabel: { fontSize: 11, fontWeight: '600' },
  chartCard: { padding: 16, borderRadius: 14, marginBottom: 16 },
  chartTitle: { fontSize: 16, fontWeight: '700' },
  chartSubtitle: { fontSize: 12, marginTop: 2, marginBottom: 16 },
  barsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    height: 160,
    paddingTop: 10,
  },
  barColumn: { alignItems: 'center', flex: 1 },
  barValue: { fontSize: 9, marginBottom: 4, fontWeight: '600' },
  barTrack: {
    width: 24,
    height: 100,
    backgroundColor: 'rgba(0,0,0,0.05)',
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 6,
  },
  barMonth: { fontSize: 11, fontWeight: '700', marginTop: 6 },
  insightCard: { padding: 16, borderRadius: 14, marginBottom: 20 },
  insightHeading: { fontSize: 14, fontWeight: '800' },
  insightText: { fontSize: 12, lineHeight: 18 },
});
