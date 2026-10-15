import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Platform,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Order } from '@ashirwad/types';

const COLORS = {
  bg: '#F0F4F8',
  cardBg: '#FFFFFF',
  primary: '#4F46E5',
  primaryLight: '#EEF2FF',
  saffron: '#EA580C',
  saffronLight: '#FFF7ED',
  emerald: '#059669',
  emeraldLight: '#ECFDF5',
  textDark: '#0F172A',
  textMuted: '#64748B',
  border: '#E2E8F0',
};

export const JourneyMapScreen: React.FC<{ route: any; navigation: any }> = ({
  route,
  navigation,
}) => {
  const { order } = route.params || {};
  const [eta, setEta] = useState<string | null>(null);

  const address = order?.delivery_address || order?.shipping_address?.address_line || 'Customer Delivery Location';
  const customerName = order?.customer_name || 'Customer';
  const customerPhone = order?.customer_phone || null;
  const orderId = order?.id?.slice(0, 8)?.toUpperCase() || '';
  const paymentMethod = (order?.payment_method || '').toUpperCase();
  const totalAmount = order?.total_amount || order?.remaining_payable_amount || 0;

  useEffect(() => {
    // Simulate ETA calculation
    const minutes = Math.floor(Math.random() * 20) + 10;
    setEta(`${minutes} min`);
  }, []);

  const openGoogleMaps = () => {
    const encodedAddr = encodeURIComponent(address);
    const url = Platform.select({
      ios: `maps:0,0?q=${encodedAddr}`,
      android: `geo:0,0?q=${encodedAddr}`,
    }) || `https://www.google.com/maps/search/?api=1&query=${encodedAddr}`;

    Linking.openURL(url).catch(() => {
      Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodedAddr}`);
    });
  };

  const callCustomer = async () => {
    if (!customerPhone) return;
    const url = `tel:${customerPhone.replace(/\s+/g, '')}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert(
          'Phone Call',
          `Customer Number: ${customerPhone}\n\n(Calls cannot be placed directly in the simulator. On a physical device, this opens the Phone dialer.)`,
          [{ text: 'OK' }]
        );
      }
    } catch (_) {
      Alert.alert(
        'Phone Call',
        `Customer Number: ${customerPhone}\n\n(Calls cannot be placed in the simulator.)`,
        [{ text: 'OK' }]
      );
    }
  };

  const sendMessage = () => {
    if (!customerPhone) return;
    const smsUrl = `sms:${customerPhone.replace(/\s+/g, '')}`;
    Linking.openURL(smsUrl).catch(() => {
      Alert.alert('Message', `Customer Number: ${customerPhone}`);
    });
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
      {/* Map Area with Gradient Overlay */}
      <View style={styles.mapArea}>
        <View style={styles.mapGradient}>
          {/* Animated Route Visualization */}
          <View style={styles.routeVizContainer}>
            <View style={styles.routeStartDot} />
            <View style={styles.routeLine}>
              <View style={styles.routeLineDash} />
              <View style={styles.routeLineDash} />
              <View style={styles.routeLineDash} />
              <View style={styles.routeLineDash} />
              <View style={styles.routeLineDash} />
              <View style={styles.routeLineDash} />
            </View>
            <View style={styles.routeEndDot}>
              <Text style={styles.routeEndIcon}>📍</Text>
            </View>
          </View>

          {/* ETA Badge */}
          {eta && (
            <View style={styles.etaBadge}>
              <Text style={styles.etaLabel}>ESTIMATED</Text>
              <Text style={styles.etaValue}>{eta}</Text>
            </View>
          )}

          <Text style={styles.mapTitle}>Route Navigation</Text>
          <Text style={styles.mapSubtitle}>Order #{orderId}</Text>
        </View>
      </View>

      {/* Destination Card */}
      <View style={styles.destCard}>
        <View style={styles.destHeader}>
          <View style={styles.destAvatarCircle}>
            <Text style={styles.destAvatarText}>
              {customerName.charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.destName}>{customerName}</Text>
            <View style={styles.destOrderBadge}>
              <Text style={styles.destOrderBadgeText}>#{orderId}</Text>
              {paymentMethod ? (
                <View style={[styles.paymentPill, paymentMethod === 'COD' ? styles.codPill : styles.onlinePill]}>
                  <Text style={[styles.paymentPillText, paymentMethod === 'COD' ? styles.codPillText : styles.onlinePillText]}>
                    {paymentMethod}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
          {totalAmount > 0 && (
            <View style={styles.amountBadge}>
              <Text style={styles.amountLabel}>Collect</Text>
              <Text style={styles.amountValue}>₹{totalAmount}</Text>
            </View>
          )}
        </View>

        {/* Address Section */}
        <View style={styles.addressSection}>
          <View style={styles.addressIcon}>
            <Text style={{ fontSize: 16 }}>📍</Text>
          </View>
          <Text style={styles.addressText}>{address}</Text>
        </View>

        {/* Divider */}
        <View style={styles.divider} />

        {/* Action Buttons */}
        <View style={styles.actionsGrid}>
          {customerPhone ? (
            <TouchableOpacity onPress={callCustomer} style={styles.actionBtn}>
              <View style={[styles.actionIconBg, { backgroundColor: '#ECFDF5' }]}>
                <Text style={{ fontSize: 18 }}>📞</Text>
              </View>
              <Text style={styles.actionBtnLabel}>Call</Text>
            </TouchableOpacity>
          ) : null}

          {customerPhone ? (
            <TouchableOpacity onPress={sendMessage} style={styles.actionBtn}>
              <View style={[styles.actionIconBg, { backgroundColor: '#EEF2FF' }]}>
                <Text style={{ fontSize: 18 }}>💬</Text>
              </View>
              <Text style={styles.actionBtnLabel}>Message</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity onPress={openGoogleMaps} style={styles.actionBtn}>
            <View style={[styles.actionIconBg, { backgroundColor: '#FFF7ED' }]}>
              <Text style={{ fontSize: 18 }}>🧭</Text>
            </View>
            <Text style={styles.actionBtnLabel}>Directions</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Navigate Button */}
      <TouchableOpacity onPress={openGoogleMaps} style={styles.navigateBtn} activeOpacity={0.85}>
        <Text style={styles.navigateBtnIcon}>🗺️</Text>
        <Text style={styles.navigateBtnText}>Open in Google Maps</Text>
        <Text style={styles.navigateBtnArrow}>→</Text>
      </TouchableOpacity>

      {/* Delivery Info Cards */}
      <View style={styles.infoGrid}>
        <View style={styles.infoCard}>
          <Text style={styles.infoCardIcon}>📦</Text>
          <Text style={styles.infoCardLabel}>Items</Text>
          <Text style={styles.infoCardValue}>
            {Array.isArray(order?.items) ? order.items.length : 1}
          </Text>
        </View>
        <View style={styles.infoCard}>
          <Text style={styles.infoCardIcon}>💰</Text>
          <Text style={styles.infoCardLabel}>Payment</Text>
          <Text style={styles.infoCardValue}>{paymentMethod || 'Online'}</Text>
        </View>
        <View style={styles.infoCard}>
          <Text style={styles.infoCardIcon}>⏱️</Text>
          <Text style={styles.infoCardLabel}>ETA</Text>
          <Text style={styles.infoCardValue}>{eta || '—'}</Text>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scrollContent: {
    paddingBottom: 100,
  },

  // Map Area
  mapArea: {
    height: 220,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
  },
  mapGradient: {
    flex: 1,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  routeVizContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 4,
  },
  routeStartDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#4F46E5',
    borderWidth: 2,
    borderColor: '#818CF8',
  },
  routeLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  routeLineDash: {
    width: 16,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: 'rgba(99, 102, 241, 0.5)',
  },
  routeEndDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(234, 88, 12, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#EA580C',
  },
  routeEndIcon: {
    fontSize: 14,
  },
  etaBadge: {
    position: 'absolute',
    top: 16,
    right: 16,
    backgroundColor: 'rgba(79, 70, 229, 0.9)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: 'center',
  },
  etaLabel: {
    fontSize: 8,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.7)',
    letterSpacing: 1,
  },
  etaValue: {
    fontSize: 16,
    fontWeight: '900',
    color: '#FFFFFF',
    marginTop: 1,
  },
  mapTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  mapSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.55)',
    marginTop: 4,
  },

  // Destination Card
  destCard: {
    marginHorizontal: 16,
    marginTop: -30,
    backgroundColor: COLORS.cardBg,
    borderRadius: 20,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  destHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  destAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#C7D2FE',
  },
  destAvatarText: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.primary,
  },
  destName: {
    fontSize: 16,
    fontWeight: '900',
    color: COLORS.textDark,
  },
  destOrderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  destOrderBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  paymentPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  codPill: {
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FDBA74',
  },
  onlinePill: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  codPillText: {
    color: '#B45309',
  },
  onlinePillText: {
    color: '#059669',
  },
  paymentPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  amountBadge: {
    alignItems: 'flex-end',
  },
  amountLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
  },
  amountValue: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.saffron,
  },
  addressSection: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
  },
  addressIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#FFF1F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addressText: {
    flex: 1,
    fontSize: 13,
    color: '#334155',
    lineHeight: 19,
    fontWeight: '500',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 14,
  },
  actionsGrid: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 24,
  },
  actionBtn: {
    alignItems: 'center',
    gap: 6,
  },
  actionIconBg: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },

  // Navigate Button
  navigateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 20,
    gap: 10,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
  },
  navigateBtnIcon: {
    fontSize: 18,
  },
  navigateBtnText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#FFFFFF',
    flex: 1,
    textAlign: 'center',
  },
  navigateBtnArrow: {
    fontSize: 20,
    fontWeight: '900',
    color: 'rgba(255,255,255,0.7)',
  },

  // Info Cards
  infoGrid: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 16,
    gap: 10,
  },
  infoCard: {
    flex: 1,
    backgroundColor: COLORS.cardBg,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  infoCardIcon: {
    fontSize: 20,
    marginBottom: 6,
  },
  infoCardLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  infoCardValue: {
    fontSize: 14,
    fontWeight: '900',
    color: COLORS.textDark,
  },
});
