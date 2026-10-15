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

export const ManagerProfileScreen: React.FC<{ permissions: string[] }> = ({ permissions }) => {
  const { theme } = useTheme();
  const { user, logout } = useAuth();

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.content}>
        <AshirwadCard variant="elevated" style={styles.card}>
          <View style={[styles.avatar, { backgroundColor: BrandColors.navy }]}>
            <Text style={styles.avatarText}>👔</Text>
          </View>
          <Text style={[styles.name, { color: theme.textPrimary }]}>
            {user?.full_name || 'Rajeev Sharma'}
          </Text>
          <Text style={[styles.email, { color: theme.textMuted }]}>
            {user?.email || 'manager@ashirwadenterprises.com'}
          </Text>
          <View style={{ marginTop: 8 }}>
            <AshirwadBadge label="✓ Verified Operations Manager" variant="success" />
          </View>
        </AshirwadCard>

        {/* Assigned Granular Permissions */}
        <AshirwadCard style={styles.card}>
          <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
            Delegated Admin Permissions
          </Text>
          <Text style={[styles.permSub, { color: theme.textMuted }]}>
            Sections granted by Master Admin:
          </Text>

          <View style={styles.permList}>
            {permissions.length === 0 ? (
              <Text style={{ color: theme.textMuted }}>Standard Operational Access (Orders, Slabs, Settlements)</Text>
            ) : (
              permissions.map((perm) => (
                <View key={perm} style={styles.permChip}>
                  <Text style={styles.permText}>✓ {perm}</Text>
                </View>
              ))
            )}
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
  card: { borderRadius: 16, padding: 20, marginBottom: 16, alignItems: 'center' },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  avatarText: { fontSize: 30 },
  name: { fontSize: 18, fontWeight: '800' },
  email: { fontSize: 13, marginTop: 2 },
  sectionTitle: { fontSize: 15, fontWeight: '800', alignSelf: 'flex-start', marginBottom: 6 },
  permSub: { fontSize: 12, alignSelf: 'flex-start', marginBottom: 12 },
  permList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: '100%' },
  permChip: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  permText: { color: '#1e40af', fontSize: 12, fontWeight: '700' },
});
