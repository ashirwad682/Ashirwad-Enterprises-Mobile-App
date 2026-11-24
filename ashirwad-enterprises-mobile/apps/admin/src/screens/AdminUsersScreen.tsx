import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { AshirwadCard, AshirwadButton, AshirwadBadge } from '@ashirwad/ui';
import { adminApi } from '@ashirwad/api';
import { UserProfile } from '@ashirwad/types';

export const AdminUsersScreen: React.FC = () => {
  const { theme } = useTheme();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadUsers = async (forceRefresh = false) => {
    try {
      const data = await adminApi.getUsers(forceRefresh);
      if (Array.isArray(data) && data.length > 0) {
        setUsers(data as UserProfile[]);
      }
    } catch (err) {
      console.error('Failed to load users from Supabase:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleApproveKYC = async (userId: string, name: string) => {
    Alert.alert(
      'Approve Partner KYC',
      `Approve ${name} as a verified wholesale partner and unlock wholesale ordering in Supabase?`,
      [
        {
          text: 'Approve & Unlock',
          onPress: async () => {
            try {
              await adminApi.verifyUser(userId, true, true);
              setUsers((prev) =>
                prev.map((u) => (u.id === userId ? { ...u, is_verified: true, can_order: true } : u))
              );
              Alert.alert('Verified in Supabase', `${name} is now verified and can place wholesale orders.`);
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Failed to update user in Supabase.');
            }
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const renderUser = ({ item }: { item: UserProfile }) => {
    return (
      <AshirwadCard variant="elevated" style={styles.card}>
        <View style={styles.topRow}>
          <View>
            <Text style={[styles.name, { color: theme.textPrimary }]}>{item.full_name || 'Retail Partner'}</Text>
            <Text style={[styles.email, { color: theme.textMuted }]}>{item.email}</Text>
          </View>
          <AshirwadBadge
            label={item.is_verified ? '✓ Verified' : 'Pending KYC'}
            variant={item.is_verified ? 'success' : 'warning'}
          />
        </View>

        <View style={styles.details}>
          <Text style={[styles.detailText, { color: theme.textSecondary }]}>
            📍 {item.shop_address || 'Address not submitted'}
          </Text>
          <Text style={[styles.detailText, { color: theme.textSecondary }]}>
            GSTIN: <Text style={{ fontWeight: '700' }}>{item.gstin || 'Not provided'}</Text> • Aadhaar: {item.aadhaar_number || 'Pending'}
          </Text>
        </View>

        {!item.is_verified && (
          <AshirwadButton
            title="Review & Approve KYC Documents ✓"
            onPress={() => handleApproveKYC(item.id, item.full_name)}
            style={{ marginTop: 12 }}
          />
        )}
      </AshirwadCard>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : (
        <FlatList
          data={users}
          keyExtractor={(item) => item.id}
          renderItem={renderUser}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadUsers(true); }} />}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, paddingBottom: 40 },
  card: { marginBottom: 12, borderRadius: 16, padding: 16 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  name: { fontSize: 16, fontWeight: '800' },
  email: { fontSize: 12, marginTop: 2 },
  details: { marginTop: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.05)' },
  detailText: { fontSize: 12, lineHeight: 18 },
});
