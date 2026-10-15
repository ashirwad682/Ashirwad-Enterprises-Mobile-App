import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { AshirwadCard, AshirwadButton, AshirwadBadge } from '@ashirwad/ui';
import { formatCurrency } from '@ashirwad/utils';

export const AdminFinancialsScreen: React.FC = () => {
  const { theme } = useTheme();

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: theme.textPrimary }]}>
          Financial Audits & Reconciliations
        </Text>
        <Text style={[styles.sub, { color: theme.textMuted }]}>
          Razorpay online collections, cash reconciliations & payouts
        </Text>

        {/* Razorpay Online */}
        <AshirwadCard variant="elevated" style={styles.card}>
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
            Razorpay Online Settlement
          </Text>
          <View style={styles.row}>
            <Text style={{ color: theme.textSecondary }}>Today's Digital Payments</Text>
            <Text style={{ color: BrandColors.emerald, fontWeight: '900', fontSize: 16 }}>
              {formatCurrency(84500)}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={{ color: theme.textSecondary }}>Payout Status</Text>
            <AshirwadBadge label="Settled to Bank" variant="success" />
          </View>
        </AshirwadCard>

        {/* COD Cash Settlement */}
        <AshirwadCard style={styles.card}>
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
            Delivery Fleet COD Handover
          </Text>
          <View style={styles.row}>
            <Text style={{ color: theme.textSecondary }}>Total Collected Today</Text>
            <Text style={{ color: BrandColors.saffron, fontWeight: '900', fontSize: 16 }}>
              {formatCurrency(32450)}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={{ color: theme.textSecondary }}>Outstanding in Field</Text>
            <Text style={{ color: theme.danger, fontWeight: '900', fontSize: 16 }}>
              {formatCurrency(14250)}
            </Text>
          </View>
        </AshirwadCard>

        {/* Salary & Disbursals */}
        <AshirwadCard style={styles.card}>
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
            Staff & Fleet Monthly Payroll
          </Text>
          <View style={styles.row}>
            <Text style={{ color: theme.textSecondary }}>Total Salaries (12 Staff)</Text>
            <Text style={{ color: theme.textPrimary, fontWeight: '900', fontSize: 16 }}>
              {formatCurrency(185000)}
            </Text>
          </View>
          <AshirwadButton
            title="Review Salary Sheet & Approve Payouts"
            variant="outline"
            onPress={() => Alert.alert('Payroll', 'Staff payroll sheet approved for direct bank disbursement.')}
            style={{ marginTop: 12 }}
          />
        </AshirwadCard>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 18, fontWeight: '900' },
  sub: { fontSize: 12, marginTop: 4, marginBottom: 16 },
  card: { borderRadius: 16, padding: 18, marginBottom: 14 },
  cardTitle: { fontSize: 15, fontWeight: '800', marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
});
