import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Image,
  ActivityIndicator,
} from 'react-native';
import { deliveryApi } from '@ashirwad/api';

const FESTIVAL_COLORS = {
  saffron: '#FF6B00',
  saffronDark: '#EA580C',
  saffronLight: '#FFF7ED',
  goldenYellow: '#F59E0B',
  background: '#F8FAFC',
  card: '#FFFFFF',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  border: '#E2E8F0',
  borderWarm: 'rgba(255, 107, 0, 0.18)',
};

export const DeliveryProfileScreen: React.FC<{
  partner?: any;
  onLogout?: () => void;
}> = ({ partner, onLogout }) => {
  const name = partner?.name || 'Pathak';
  const partnerId = partner?.delivery_partner_id || 'DP-1766754785008-1203';
  const email = partner?.email || 'pathak@gmail.com';
  const phone = partner?.mobile_number || partner?.phone || 'Not recorded';
  const area = partner?.assigned_area || 'Patna';
  const vehicle = partner?.vehicle_type || 'Assigned Delivery Vehicle';
  const vehicleNo = partner?.vehicle_number || 'BR-01-Registered';
  const salaryPerDay = partner?.salary_per_day ?? 100;
  const payPerDelivery = partner?.pay_per_delivery ?? 50;

  // Profile photo state with initial fallback to partner prop
  const [photoUrl, setPhotoUrl] = useState<string | null>(partner?.profile_photo_url || null);
  const [isLoadingPhoto, setIsLoadingPhoto] = useState<boolean>(false);

  // Fetch real profile photo from database / storage according to partner ID
  useEffect(() => {
    let isMounted = true;
    const resolvedPartnerId = partner?.delivery_partner_id || partner?.id || partnerId;

    if (partner?.profile_photo_url) {
      setPhotoUrl(partner.profile_photo_url);
    }

    if (resolvedPartnerId) {
      setIsLoadingPhoto(true);
      deliveryApi
        .getProfilePhoto(resolvedPartnerId)
        .then((fetchedUrl) => {
          if (isMounted && fetchedUrl) {
            setPhotoUrl(fetchedUrl);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (isMounted) setIsLoadingPhoto(false);
        });
    }

    return () => {
      isMounted = false;
    };
  }, [partner?.delivery_partner_id, partner?.id, partner?.profile_photo_url, partnerId]);

  const handleLogoutConfirm = () => {
    Alert.alert('Sign Out', 'Are you sure you want to log out of the Delivery Partner portal?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: () => {
          if (onLogout) onLogout();
        },
      },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Profile Card */}
      <View style={styles.card}>
        <View style={styles.avatarWrapper}>
          <View style={styles.avatar}>
            {photoUrl ? (
              <Image
                source={{ uri: photoUrl }}
                style={styles.avatarImage}
                resizeMode="cover"
                onError={() => setPhotoUrl(null)}
              />
            ) : (
              <Text style={styles.avatarText}>{name.charAt(0).toUpperCase()}</Text>
            )}
            {isLoadingPhoto && !photoUrl && (
              <View style={styles.avatarLoaderOverlay}>
                <ActivityIndicator size="small" color="#FFFFFF" />
              </View>
            )}
          </View>
          <View style={styles.verifiedBadge}>
            <Text style={styles.verifiedBadgeIcon}>✓</Text>
          </View>
        </View>

        <Text style={styles.name}>{name}</Text>
        <Text style={styles.idText}>Partner ID: {partnerId}</Text>
        <View style={styles.badgeActive}>
          <View style={styles.badgeDot} />
          <Text style={styles.badgeText}>Active Delivery Partner</Text>
        </View>
      </View>

      {/* Contact Details */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Contact & Location</Text>
        <View style={styles.row}>
          <Text style={styles.label}>Phone Number</Text>
          <Text style={styles.value}>{phone}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Email Address</Text>
          <Text style={styles.value}>{email}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Operating Zone</Text>
          <Text style={styles.value}>{area}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Central Hub</Text>
          <Text style={styles.value}>Patna Central Depot</Text>
        </View>
      </View>

      {/* Vehicle Details */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Assigned Delivery Vehicle</Text>
        <View style={styles.row}>
          <Text style={styles.label}>Vehicle Model</Text>
          <Text style={styles.value}>{vehicle}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Registration Number</Text>
          <Text style={[styles.value, { color: '#FF8C00' }]}>{vehicleNo}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Fuel Allowance</Text>
          <Text style={styles.value}>Company Card Provided</Text>
        </View>
      </View>

      {/* Payout & Earnings */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Payout & Earnings Rate</Text>
        <View style={styles.row}>
          <Text style={styles.label}>Daily Base Salary</Text>
          <Text style={[styles.value, { color: '#059669' }]}>₹{salaryPerDay} / day</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Per Delivery Incentive</Text>
          <Text style={[styles.value, { color: '#059669' }]}>₹{payPerDelivery} / order</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Settlement Cutoff</Text>
          <Text style={styles.value}>17:30 Daily</Text>
        </View>

        {/* Incentive Bonus Structure */}
        <View style={{
          marginTop: 14,
          backgroundColor: '#FFF7ED',
          borderRadius: 12,
          padding: 14,
          borderWidth: 1,
          borderColor: '#FDBA74',
        }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#EA580C', marginBottom: 6 }}>
            🏆 Bonus Incentive Structure
          </Text>
          <Text style={{ fontSize: 12.5, color: '#78350F', lineHeight: 18, fontWeight: '500' }}>
            For every <Text style={{ fontWeight: '900', color: '#B45309' }}>5 successful deliveries</Text> completed within the given time period, an additional bonus of{' '}
            <Text style={{ fontWeight: '900', color: '#059669' }}>₹50</Text> incentive will be credited to your account.
          </Text>
          <View style={{ marginTop: 10, flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            <View style={{ backgroundColor: '#FED7AA', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#92400E' }}>5 deliveries → +₹50</Text>
            </View>
            <View style={{ backgroundColor: '#FED7AA', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#92400E' }}>10 deliveries → +₹100</Text>
            </View>
            <View style={{ backgroundColor: '#FED7AA', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#92400E' }}>15 deliveries → +₹150</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Logout Action */}
      <TouchableOpacity onPress={handleLogoutConfirm} style={styles.logoutBtn}>
        <Text style={styles.logoutBtnText}>Log Out of Delivery Portal ➔</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: FESTIVAL_COLORS.background,
  },
  content: {
    padding: 16,
    paddingBottom: 130,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 4,
    marginBottom: 16,
  },
  avatarWrapper: {
    alignSelf: 'center',
    position: 'relative',
    marginBottom: 12,
  },
  avatar: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#FF6B00',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3.5,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    shadowColor: '#FF6B00',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 41,
  },
  avatarLoaderOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: 0,
    right: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#16A34A',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  verifiedBadgeIcon: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  avatarText: {
    fontSize: 34,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  name: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
  },
  idText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 2,
    fontWeight: '600',
  },
  badgeActive: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 999,
    alignSelf: 'center',
    marginTop: 8,
    gap: 6,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16A34A',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#166534',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  label: {
    fontSize: 13,
    color: '#64748B',
  },
  value: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  logoutBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderColor: 'rgba(239, 68, 68, 0.25)',
    borderWidth: 1.5,
    paddingVertical: 15,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  logoutBtnText: {
    color: '#DC2626',
    fontSize: 14.5,
    fontWeight: '900',
  },
});
