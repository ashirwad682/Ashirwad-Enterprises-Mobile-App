import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadCard, AshirwadButton, AshirwadBadge } from '@ashirwad/ui';

export const WarehouseProfileScreen: React.FC = () => {
  const { theme } = useTheme();
  const { user, logout } = useAuth();

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.content}>
        <AshirwadCard variant="elevated" style={styles.card}>
          <View style={[styles.avatar, { backgroundColor: BrandColors.navy }]}>
            <Text style={styles.avatarText}>🏬</Text>
          </View>
          <Text style={[styles.name, { color: theme.textPrimary }]}>
            Patna Central Warehouse
          </Text>
          <Text style={[styles.sub, { color: theme.textMuted }]}>
            Ashirwad Enterprises Central Distribution Hub
          </Text>
          <View style={{ marginTop: 8 }}>
            <AshirwadBadge label="Warehouse Staff Active" variant="success" />
          </View>
        </AshirwadCard>

        <AshirwadCard style={styles.card}>
          <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
            Warehouse Facility Details
          </Text>
          <View style={styles.infoRow}>
            <Text style={{ color: theme.textSecondary }}>Location</Text>
            <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>Patna Industrial Area, Phase 1</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={{ color: theme.textSecondary }}>Cold Storage Unit</Text>
            <Text style={{ color: BrandColors.emerald, fontWeight: '700' }}>Active (4°C - 8°C)</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={{ color: theme.textSecondary }}>Dispatch Docks</Text>
            <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>Docks 1, 2 & 3</Text>
          </View>
        </AshirwadCard>

        <AshirwadButton
          title="Log Out"
          variant="danger"
          onPress={logout}
          style={{ marginTop: 8 }}
        />
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  card: { borderRadius: 16, padding: 18, marginBottom: 16, alignItems: 'center' },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  avatarText: { fontSize: 30 },
  name: { fontSize: 18, fontWeight: '800' },
  sub: { fontSize: 12, marginTop: 2, textAlign: 'center' },
  sectionTitle: { fontSize: 15, fontWeight: '800', alignSelf: 'flex-start', marginBottom: 12 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginBottom: 10 },
});
