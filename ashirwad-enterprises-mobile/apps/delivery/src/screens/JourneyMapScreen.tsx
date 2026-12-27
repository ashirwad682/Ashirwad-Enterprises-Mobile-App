import React, { useState, useEffect, useCallback, useRef } from 'react';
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
  Animated,
  Easing,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFestivalTheme } from '../context/FestivalThemeContext';
import { formatCurrency } from '@ashirwad/utils';
import { persistentCache } from '@ashirwad/api';
import {
  getCurrentLiveLocation,
  geocodeAddress,
  calculateDistanceMeters,
  calculateEtaMinutes,
  formatDistance,
  getDirectionsUrls,
  ResolvedLocation,
} from '../services/locationService';

const COLORS = {
  bg: '#FDF4F5',
  heroBg: '#FFF9F2',
  cardBg: '#FFFFFF',
  surfaceSubtle: '#FFFDFB',
  primary: '#2563EB',
  primaryLight: '#EFF6FF',
  pink: '#FF5C77',
  pinkSoft: '#FFF1F2',
  indigo: '#4F46E5',
  indigoLight: '#EEF2FF',
  amber: '#D97706',
  amberLight: '#FEF3C7',
  emerald: '#059669',
  emeraldLight: '#ECFDF5',
  danger: '#DC2626',
  textDark: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  border: '#F0E6DE',
  borderLight: '#F7F1EC',
};

const getExpectedCodAmount = (order: any): number => {
  const totalAmount = Number(order?.total_amount || 0);
  const walletUsed = Number(order?.wallet_amount_used || 0);
  const storedRemaining = Number(order?.remaining_payable_amount ?? 0);
  if (walletUsed > 0 && storedRemaining > 0) {
    return storedRemaining;
  }
  return Math.max(0, totalAmount - walletUsed);
};

export const JourneyMapScreen: React.FC<{ route: any; navigation: any }> = ({
  route,
}) => {
  const ft = useFestivalTheme();
  const { order } = route.params || {};

  const address =
    order?.delivery_address ||
    order?.shipping_address?.address_line ||
    'Customer Delivery Location';
  const pincode = order?.delivery_pincode || order?.shipping_address?.pincode || '';
  const district = order?.delivery_district || order?.shipping_address?.city || 'Patna';
  const state = order?.delivery_state || order?.shipping_address?.state || 'Bihar';
  const locationMeta = [pincode ? `PIN ${pincode}` : '', district, state]
    .filter(Boolean)
    .join(' • ');

  const customerName = order?.customer_name || 'Customer';
  const shopName = order?.shop_name || '';
  const customerPhone = order?.customer_phone || null;
  const orderId = order?.id?.slice(0, 8)?.toUpperCase() || 'ORDER';
  const paymentMethod = String(order?.payment_method || '').toUpperCase();
  const isCod = paymentMethod === 'COD';
  const totalAmount = Number(order?.total_amount || 0);
  const amountToCollect = isCod ? getExpectedCodAmount(order) : totalAmount;
  const itemsCount = Array.isArray(order?.items) ? order.items.length : 1;

  // Real-time GPS state
  const [liveLocation, setLiveLocation] = useState<ResolvedLocation | null>(null);
  const [gpsLoading, setGpsLoading] = useState(true);

  // Geocoded Destination state (checks order pin -> shipping_address pin -> customer saved address pin -> nominatim fallback)
  const [destCoords, setDestCoords] = useState<{
    latitude: number;
    longitude: number;
    source: 'order' | 'geocoded_exact' | 'geocoded_area';
  } | null>(() => {
    const lat = Number(order?.delivery_latitude ?? order?.shipping_address?.latitude ?? order?.addresses?.[0]?.latitude);
    const lng = Number(order?.delivery_longitude ?? order?.shipping_address?.longitude ?? order?.addresses?.[0]?.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
      return { latitude: lat, longitude: lng, source: 'order' };
    }
    return null;
  });
  const [geocoding, setGeocoding] = useState(!destCoords);

  // Smooth radar pulse & moving dot animations
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const dotAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );

    const travelLoop = Animated.loop(
      Animated.timing(dotAnim, {
        toValue: 1,
        duration: 2400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );

    pulseLoop.start();
    travelLoop.start();

    return () => {
      pulseLoop.stop();
      travelLoop.stop();
    };
  }, [pulseAnim, dotAnim]);

  // Fetch partner's real GPS coordinates
  const refreshLiveGps = useCallback(async (force = false) => {
    setGpsLoading(true);
    try {
      const loc = await getCurrentLiveLocation(force);
      setLiveLocation(loc);
    } catch (err) {
      console.warn('Live GPS fetch error:', err);
    } finally {
      setGpsLoading(false);
    }
  }, []);

  // Resolve accurate customer destination coordinates
  const resolveDestination = useCallback(async () => {
    const lat = Number(order?.delivery_latitude ?? order?.shipping_address?.latitude ?? order?.addresses?.[0]?.latitude);
    const lng = Number(order?.delivery_longitude ?? order?.shipping_address?.longitude ?? order?.addresses?.[0]?.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
      setDestCoords({ latitude: lat, longitude: lng, source: 'order' });
      setGeocoding(false);
      return;
    }

    setGeocoding(true);
    try {
      const geo = await geocodeAddress(address, pincode, district, state);
      if (geo) {
        setDestCoords({
          latitude: geo.latitude,
          longitude: geo.longitude,
          source: geo.exact ? 'geocoded_exact' : 'geocoded_area',
        });
      }
    } finally {
      setGeocoding(false);
    }
  }, [order?.delivery_latitude, order?.delivery_longitude, order?.shipping_address?.latitude, order?.shipping_address?.longitude, order?.addresses, address, pincode, district, state]);

  useEffect(() => {
    refreshLiveGps(true);
    resolveDestination();
  }, [refreshLiveGps, resolveDestination]);

  // Real Haversine distance & ETA
  const distanceMeters =
    liveLocation && destCoords
      ? calculateDistanceMeters(
          liveLocation.latitude,
          liveLocation.longitude,
          destCoords.latitude,
          destCoords.longitude
        )
      : null;

  const etaMinutes = distanceMeters !== null ? calculateEtaMinutes(distanceMeters) : null;
  const distanceLabel = distanceMeters !== null ? formatDistance(distanceMeters) : '—';
  const etaLabel = etaMinutes !== null ? `${etaMinutes} min` : geocoding || gpsLoading ? 'Calculating' : 'Open Maps';

  const { googleMapsUrl, appleMapsUrl } = getDirectionsUrls(
    liveLocation ? { latitude: liveLocation.latitude, longitude: liveLocation.longitude } : null,
    destCoords ? { latitude: destCoords.latitude, longitude: destCoords.longitude } : null,
    address
  );

  const openGoogleMaps = () => {
    Linking.openURL(googleMapsUrl).catch(() => {
      Alert.alert('Navigation Error', 'Unable to open Google Maps on this device.');
    });
  };

  const openAppleMaps = () => {
    Linking.openURL(appleMapsUrl).catch(() => {
      openGoogleMaps();
    });
  };

  const openPreferredMaps = () => {
    const prefs = persistentCache.getSync<{ defaultMapsApp?: 'google' | 'apple' }>(
      'ashirwad_delivery_settings_v1'
    );
    if (Platform.OS === 'ios' && prefs?.defaultMapsApp === 'apple') {
      openAppleMaps();
    } else {
      openGoogleMaps();
    }
  };

  const callCustomer = async () => {
    if (!customerPhone) return;
    const url = `tel:${customerPhone.replace(/\s+/g, '')}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Phone Call', `Customer Number: ${customerPhone}`);
      }
    } catch {
      Alert.alert('Phone Call', `Customer Number: ${customerPhone}`);
    }
  };

  const sendMessage = () => {
    if (!customerPhone) return;
    const smsUrl = `sms:${customerPhone.replace(/\s+/g, '')}`;
    Linking.openURL(smsUrl).catch(() => {
      Alert.alert('Message', `Customer Number: ${customerPhone}`);
    });
  };

  const pulseScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 2.2],
  });
  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.5, 0],
  });
  const travelX = dotAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 150],
  });

  const gpsSourceLabel =
    liveLocation?.source === 'hardware_gps'
      ? `Live GPS (±${liveLocation.accuracy}m)`
      : liveLocation?.source === 'hub_geofence'
        ? 'Hub Reference GPS'
        : 'Acquiring GPS';

  const destPrecisionLabel =
    destCoords?.source === 'order'
      ? 'Customer Saved Doorstep Pin'
      : destCoords?.source === 'geocoded_exact'
        ? 'Verified Address Pin'
        : destCoords?.source === 'geocoded_area'
          ? 'Area / PIN Estimate'
          : geocoding
            ? 'Locating...'
            : 'Address Search';

  const osmTileUrl = React.useMemo(() => {
    if (!destCoords) return null;
    const zoom = 16;
    const n = Math.pow(2, zoom);
    const latRad = (destCoords.latitude * Math.PI) / 180;
    const x = Math.floor(((destCoords.longitude + 180) / 360) * n);
    const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
    return `https://mt1.google.com/vt/lyrs=m&hl=en&scale=2&x=${x}&y=${y}&z=${zoom}`;
  }, [destCoords?.latitude, destCoords?.longitude]);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: ft.bg }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* ==================== LIGHT FESTIVE ROUTE HERO ==================== */}
      <View style={[styles.heroCard, { backgroundColor: ft.heroBg, borderColor: ft.border }]}>
        <View style={styles.heroTopRow}>
          <View style={styles.liveTag}>
            <View style={styles.liveTagDot} />
            <Text style={styles.liveTagText}>{gpsSourceLabel.toUpperCase()}</Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.refreshGpsBtn}
            onPress={() => {
              refreshLiveGps(true);
              resolveDestination();
            }}
            disabled={gpsLoading}
          >
            {gpsLoading ? (
              <ActivityIndicator size="small" color={COLORS.primary} />
            ) : (
              <>
                <Ionicons name="locate" size={14} color={COLORS.primary} />
                <Text style={styles.refreshGpsText}>Sync GPS</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <Text style={styles.heroTitle}>Smart Route Navigation</Text>
        <Text style={styles.heroSub}>Order #{orderId} • Live turn-by-turn dispatch</Text>

        {/* Animated Origin → Destination Route Visualizer */}
        <View style={styles.routeCanvas}>
          <View style={styles.routeEndpointsRow}>
            {/* Origin: Live GPS */}
            <View style={styles.endpointNode}>
              <View style={styles.pulseWrap}>
                <Animated.View
                  style={[
                    styles.pulseRing,
                    { transform: [{ scale: pulseScale }], opacity: pulseOpacity },
                  ]}
                />
                <View style={styles.originDot}>
                  <Ionicons name="navigate" size={12} color="#FFFFFF" />
                </View>
              </View>
              <Text style={styles.nodeCaption}>Your GPS</Text>
            </View>

            {/* Animated Path */}
            <View style={styles.pathWrap}>
              <View style={styles.pathLine} />
              <Animated.View
                style={[styles.movingCourierDot, { transform: [{ translateX: travelX }] }]}
              >
                <Ionicons name="bicycle" size={12} color="#FFFFFF" />
              </Animated.View>
              <View style={styles.distanceFloatingPill}>
                <Text style={styles.distanceFloatingText}>
                  {distanceLabel} {etaMinutes ? `• ${etaMinutes}m` : ''}
                </Text>
              </View>
            </View>

            {/* Destination Pin */}
            <View style={styles.endpointNode}>
              <View style={styles.destPin}>
                <Ionicons name="location" size={16} color="#FFFFFF" />
              </View>
              <Text style={styles.nodeCaption}>Drop-off</Text>
            </View>
          </View>
        </View>

        {destCoords ? (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={openPreferredMaps}
            style={{
              marginTop: 10,
              height: 165,
              borderRadius: 16,
              overflow: 'hidden',
              borderWidth: 1,
              borderColor: '#E2E8F0',
              backgroundColor: '#E2E8F0',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
            }}
          >
            {osmTileUrl ? (
              <Image
                source={{
                  uri: osmTileUrl,
                  headers: { 'User-Agent': 'AshirwadDelivery/3.0' },
                }}
                style={{ width: '100%', height: '100%' }}
                resizeMode="cover"
              />
            ) : null}
            <View
              style={{
                position: 'absolute',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: '#DC2626',
                  borderWidth: 3,
                  borderColor: '#FFFFFF',
                  alignItems: 'center',
                  justifyContent: 'center',
                  shadowColor: '#000',
                  shadowOpacity: 0.3,
                  shadowRadius: 6,
                  elevation: 4,
                }}
              >
                <Ionicons name="location" size={18} color="#FFFFFF" />
              </View>
            </View>
            <View
              style={{
                position: 'absolute',
                left: 10,
                right: 10,
                bottom: 8,
                backgroundColor: 'rgba(15, 23, 42, 0.84)',
                borderRadius: 10,
                paddingHorizontal: 10,
                paddingVertical: 6,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
                📍 {destPrecisionLabel}: {destCoords.latitude.toFixed(5)}, {destCoords.longitude.toFixed(5)}
              </Text>
              <Text style={{ color: '#60A5FA', fontSize: 11, fontWeight: '800' }}>
                Navigate ›
              </Text>
            </View>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* ==================== LIVE ROUTE METRICS ==================== */}
      <View style={styles.metricsRow}>
        <View style={styles.metricCard}>
          <View style={[styles.metricIcon, { backgroundColor: COLORS.indigoLight }]}>
            <Ionicons name="resize-outline" size={16} color={COLORS.indigo} />
          </View>
          <Text style={styles.metricLabel}>DISTANCE</Text>
          <Text style={styles.metricValue}>{distanceLabel}</Text>
        </View>

        <View style={styles.metricCard}>
          <View style={[styles.metricIcon, { backgroundColor: COLORS.pinkSoft }]}>
            <Ionicons name="time-outline" size={16} color={COLORS.pink} />
          </View>
          <Text style={styles.metricLabel}>EST. ETA</Text>
          <Text style={styles.metricValue}>{etaLabel}</Text>
        </View>

        <View style={styles.metricCard}>
          <View style={[styles.metricIcon, { backgroundColor: COLORS.amberLight }]}>
            <Ionicons name="cube-outline" size={16} color={COLORS.amber} />
          </View>
          <Text style={styles.metricLabel}>ITEMS</Text>
          <Text style={styles.metricValue}>
            {itemsCount} {itemsCount === 1 ? 'pack' : 'packs'}
          </Text>
        </View>
      </View>

      {/* ==================== CUSTOMER & WAYPOINTS CARD ==================== */}
      <View style={styles.card}>
        <View style={styles.customerHeader}>
          <View style={styles.customerAvatar}>
            <Text style={styles.customerAvatarText}>
              {customerName.charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.customerName} numberOfLines={1}>
              {customerName}
            </Text>
            {shopName ? (
              <Text style={styles.shopName} numberOfLines={1}>
                {shopName}
              </Text>
            ) : null}
            <View style={styles.orderMetaRow}>
              <Text style={styles.orderIdText}>#{orderId}</Text>
              <View style={[styles.payPill, isCod ? styles.codPill : styles.prepaidPill]}>
                <Text style={[styles.payPillText, { color: isCod ? '#B45309' : COLORS.emerald }]}>
                  {isCod ? 'CASH COD' : 'PREPAID'}
                </Text>
              </View>
            </View>
          </View>
          {amountToCollect > 0 && (
            <View style={styles.amountBox}>
              <Text style={styles.amountLbl}>{isCod ? 'TO COLLECT' : 'VALUE'}</Text>
              <Text style={[styles.amountVal, { color: isCod ? COLORS.amber : COLORS.emerald }]}>
                {formatCurrency(amountToCollect)}
              </Text>
            </View>
          )}
        </View>

        {/* Origin → Destination Waypoint List */}
        <View style={styles.waypointsBox}>
          {/* Origin */}
          <View style={styles.waypointRow}>
            <View style={styles.waypointTrackCol}>
              <View style={styles.wpOriginDot} />
              <View style={styles.wpConnector} />
            </View>
            <View style={styles.wpContent}>
              <Text style={styles.wpLabel}>YOUR CURRENT LOCATION</Text>
              <Text style={styles.wpAddress} numberOfLines={2}>
                {gpsLoading
                  ? 'Acquiring high-precision GPS fix...'
                  : liveLocation?.shortAddress || 'Ashirwad Central Hub, Patna'}
              </Text>
              {liveLocation && (
                <Text style={styles.wpCoords}>
                  {liveLocation.latitude.toFixed(5)}, {liveLocation.longitude.toFixed(5)} • ±{liveLocation.accuracy}m
                </Text>
              )}
            </View>
          </View>

          {/* Destination */}
          <View style={styles.waypointRow}>
            <View style={styles.waypointTrackCol}>
              <View style={styles.wpDestDot} />
            </View>
            <View style={styles.wpContent}>
              <View style={styles.wpHeaderInline}>
                <Text style={[styles.wpLabel, { color: COLORS.pink }]}>DROP-OFF DESTINATION</Text>
                <View style={styles.precisionChip}>
                  <Text style={styles.precisionChipText}>{destPrecisionLabel}</Text>
                </View>
              </View>
              <Text style={styles.wpAddress}>{address}</Text>
              {locationMeta ? <Text style={styles.wpMeta}>{locationMeta}</Text> : null}
              {destCoords ? (
                <Text style={styles.wpCoords}>
                  {destCoords.latitude.toFixed(5)}, {destCoords.longitude.toFixed(5)}
                </Text>
              ) : null}
            </View>
          </View>
        </View>

        {/* Quick Contact Actions */}
        <View style={styles.quickRow}>
          {customerPhone ? (
            <TouchableOpacity onPress={callCustomer} style={styles.quickBtn} activeOpacity={0.75}>
              <View style={[styles.quickIcon, { backgroundColor: COLORS.emeraldLight }]}>
                <Ionicons name="call" size={16} color={COLORS.emerald} />
              </View>
              <Text style={styles.quickLbl}>Call</Text>
            </TouchableOpacity>
          ) : null}

          {customerPhone ? (
            <TouchableOpacity onPress={sendMessage} style={styles.quickBtn} activeOpacity={0.75}>
              <View style={[styles.quickIcon, { backgroundColor: COLORS.indigoLight }]}>
                <Ionicons name="chatbubble" size={15} color={COLORS.indigo} />
              </View>
              <Text style={styles.quickLbl}>SMS</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity onPress={openGoogleMaps} style={styles.quickBtn} activeOpacity={0.75}>
            <View style={[styles.quickIcon, { backgroundColor: COLORS.primaryLight }]}>
              <Ionicons name="navigate" size={16} color={COLORS.primary} />
            </View>
            <Text style={styles.quickLbl}>Google</Text>
          </TouchableOpacity>

          {Platform.OS === 'ios' && (
            <TouchableOpacity onPress={openAppleMaps} style={styles.quickBtn} activeOpacity={0.75}>
              <View style={[styles.quickIcon, { backgroundColor: COLORS.pinkSoft }]}>
                <Ionicons name="map" size={16} color={COLORS.pink} />
              </View>
              <Text style={styles.quickLbl}>Apple Maps</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ==================== PRIMARY NAVIGATION BUTTONS ==================== */}
      <TouchableOpacity onPress={openPreferredMaps} style={styles.primaryNavBtn} activeOpacity={0.85}>
        <Ionicons name="navigate-circle" size={22} color="#FFFFFF" />
        <Text style={styles.primaryNavText}>Start Turn-by-Turn Navigation</Text>
        <Ionicons name="arrow-forward" size={18} color="rgba(255,255,255,0.85)" />
      </TouchableOpacity>

      {Platform.OS === 'ios' && (
        <TouchableOpacity onPress={openAppleMaps} style={styles.secondaryNavBtn} activeOpacity={0.8}>
          <Ionicons name="map-outline" size={18} color={COLORS.textDark} />
          <Text style={styles.secondaryNavText}>Open Route in Apple Maps</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 56,
  },
  // ==================== HERO CARD ====================
  heroCard: {
    backgroundColor: COLORS.heroBg,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F3E5D8',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 3,
    marginBottom: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.emeraldLight,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  liveTagDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.25,
    backgroundColor: COLORS.emerald,
  },
  liveTagText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.emerald,
    letterSpacing: 0.5,
  },
  refreshGpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  refreshGpsText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.textDark,
    letterSpacing: -0.3,
  },
  heroSub: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginTop: 2,
    marginBottom: 16,
  },
  routeCanvas: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  routeEndpointsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  endpointNode: {
    alignItems: 'center',
    width: 56,
  },
  pulseWrap: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pulseRing: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
  },
  originDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  destPin: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.pink,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  nodeCaption: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginTop: 5,
  },
  pathWrap: {
    flex: 1,
    height: 36,
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 16,
  },
  pathLine: {
    height: 3,
    backgroundColor: '#DBEAFE',
    borderRadius: 2,
    borderStyle: 'dashed',
  },
  movingCourierDot: {
    position: 'absolute',
    left: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
  },
  distanceFloatingPill: {
    position: 'absolute',
    alignSelf: 'center',
    top: -12,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    paddingVertical: 2,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  distanceFloatingText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#BE123C',
  },
  // ==================== METRICS ====================
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  metricCard: {
    flex: 1,
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  metricIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  metricLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.6,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '900',
    color: COLORS.textDark,
    marginTop: 2,
  },
  // ==================== CARD ====================
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  customerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  customerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerAvatarText: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  customerName: {
    fontSize: 15.5,
    fontWeight: '800',
    color: COLORS.textDark,
  },
  shopName: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  orderMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  orderIdText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  payPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  codPill: {
    backgroundColor: COLORS.amberLight,
    borderColor: '#FDE68A',
  },
  prepaidPill: {
    backgroundColor: COLORS.emeraldLight,
    borderColor: '#A7F3D0',
  },
  payPillText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  amountBox: {
    alignItems: 'flex-end',
  },
  amountLbl: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
  },
  amountVal: {
    fontSize: 16.5,
    fontWeight: '900',
    marginTop: 1,
  },
  // ==================== WAYPOINTS ====================
  waypointsBox: {
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    marginBottom: 14,
  },
  waypointRow: {
    flexDirection: 'row',
    gap: 10,
  },
  waypointTrackCol: {
    width: 14,
    alignItems: 'center',
    paddingTop: 3,
  },
  wpOriginDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.primary,
  },
  wpConnector: {
    width: 2,
    flex: 1,
    backgroundColor: '#CBD5E1',
    marginVertical: 4,
    minHeight: 28,
  },
  wpDestDot: {
    width: 10,
    height: 10,
    borderRadius: 3,
    backgroundColor: COLORS.pink,
  },
  wpContent: {
    flex: 1,
    paddingBottom: 12,
  },
  wpHeaderInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 2,
  },
  wpLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  precisionChip: {
    backgroundColor: COLORS.pinkSoft,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  precisionChipText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#BE123C',
  },
  wpAddress: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textDark,
    lineHeight: 18,
  },
  wpMeta: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    fontWeight: '500',
    marginTop: 2,
  },
  wpCoords: {
    fontSize: 10.5,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginTop: 3,
  },
  // ==================== QUICK ACTIONS ====================
  quickRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  quickBtn: {
    alignItems: 'center',
    gap: 5,
  },
  quickIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLbl: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  // ==================== CTA BUTTONS ====================
  primaryNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 20,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
    marginBottom: 10,
  },
  primaryNavText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  secondaryNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  secondaryNavText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textDark,
  },
});
