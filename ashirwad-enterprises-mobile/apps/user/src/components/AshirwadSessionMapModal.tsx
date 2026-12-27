import React, { useMemo, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Platform,
  Linking,
  Share,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';

let WebView: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  WebView = require('react-native-webview').WebView;
} catch (_) {
  WebView = null;
}

export interface SessionMapData {
  id?: string;
  session_id?: string;
  device_name?: string;
  device_model?: string;
  browser?: string;
  operating_system?: string;
  ip_address?: string;
  isp?: string;
  location_label?: string;
  city?: string;
  state?: string;
  country?: string;
  timezone?: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracy?: number | null;
}

interface AshirwadSessionMapModalProps {
  visible: boolean;
  session: SessionMapData | null;
  updatingLocation: boolean;
  locationUpdateSuccess?: string;
  onClose: () => void;
  onRefreshLocation: () => Promise<void> | void;
}

export const AshirwadSessionMapModal: React.FC<AshirwadSessionMapModalProps> = ({
  visible,
  session,
  updatingLocation,
  locationUpdateSuccess,
  onClose,
  onRefreshLocation,
}) => {
  const { isDark } = useTheme();
  const webViewRef = useRef<any>(null);
  const [mapMode, setMapMode] = useState<'street' | 'satellite'>('street');
  const [mapReady, setMapReady] = useState(false);

  const hasCoords =
    session?.latitude != null &&
    session?.longitude != null &&
    Number.isFinite(Number(session.latitude)) &&
    Number.isFinite(Number(session.longitude));

  const lat = hasCoords ? Number(session!.latitude) : 25.5941;
  const lon = hasCoords ? Number(session!.longitude) : 85.1376;
  const accuracy = session?.accuracy ? Number(session.accuracy) : 65;

  const resolvedLabel =
    session?.location_label && session.location_label !== 'Unavailable'
      ? session.location_label
      : session?.city && session.city !== 'Unavailable'
        ? [session.city, session.state, session.country].filter(Boolean).join(', ')
        : hasCoords
          ? `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`
          : 'Ashirwad Central Territory';

  const cleanDevice = (session?.device_name || 'Mobile Device')
    .replace(/\(Current Device\)/gi, '')
    .trim();

  const handleOpenInMapsApp = () => {
    const labelParam = encodeURIComponent(resolvedLabel || 'Session Location');
    const url = Platform.select({
      ios: `http://maps.apple.com/?ll=${lat},${lon}&q=${labelParam}`,
      android: `geo:${lat},${lon}?q=${lat},${lon}(${labelParam})`,
      default: `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`,
    });
    Linking.openURL(url!).catch(() => {
      Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${lat},${lon}`);
    });
  };

  const handleShareCoords = async () => {
    try {
      await Share.share({
        message: `Ashirwad Connect Session Location: ${resolvedLabel}\nCoordinates: ${lat.toFixed(6)}, ${lon.toFixed(6)}\nMap: https://www.google.com/maps/search/?api=1&query=${lat},${lon}`,
      });
    } catch (_) {}
  };

  const handleRecenter = () => {
    webViewRef.current?.injectJavaScript(
      `if (window.__ashirwadRecenter) { window.__ashirwadRecenter(${lat}, ${lon}); } true;`
    );
  };

  const handleZoom = (delta: number) => {
    webViewRef.current?.injectJavaScript(
      `if (window.__ashirwadZoom) { window.__ashirwadZoom(${delta}); } true;`
    );
  };

  const mapHtml = useMemo(() => {
    const safeLabel = JSON.stringify(resolvedLabel);
    const safeHasCoords = hasCoords ? 'true' : 'false';
    const tileStyle = isDark ? 'dark' : 'light';

    return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body, #map { width: 100%; height: 100%; background: ${isDark ? '#0b1220' : '#eef2f7'}; font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
    .leaflet-control-attribution { font-size: 9px !important; opacity: 0.65; }
    .pulse-pin-wrap { position: relative; width: 26px; height: 26px; }
    .pulse-ring {
      position: absolute; inset: -10px; border-radius: 50%;
      background: rgba(234, 88, 12, 0.28);
      border: 1.5px solid rgba(234, 88, 12, 0.65);
      animation: pinPulse 2.1s infinite ease-out;
    }
    .pin-core {
      position: absolute; inset: 4px; border-radius: 50%;
      background: linear-gradient(135deg, #f97316, #ea580c);
      border: 3px solid #ffffff;
      box-shadow: 0 3px 10px rgba(0,0,0,0.4);
    }
    @keyframes pinPulse {
      0% { transform: scale(0.55); opacity: 0.95; }
      75% { transform: scale(1.75); opacity: 0; }
      100% { transform: scale(1.75); opacity: 0; }
    }
    .leaflet-popup-content-wrapper {
      border-radius: 12px !important;
      background: ${isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)'} !important;
      color: ${isDark ? '#f8fafc' : '#0f172a'} !important;
      box-shadow: 0 8px 24px rgba(0,0,0,0.22) !important;
    }
    .leaflet-popup-tip { background: ${isDark ? 'rgba(15, 23, 42, 0.94)' : '#ffffff'} !important; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function() {
      var initialLat = ${lat};
      var initialLon = ${lon};
      var hasExplicitCoords = ${safeHasCoords};
      var placeLabel = ${safeLabel};
      var initialMode = '${mapMode}';
      var isDark = '${tileStyle}' === 'dark';

      var map = L.map('map', {
        center: [initialLat, initialLon],
        zoom: hasExplicitCoords ? 15 : 11,
        zoomControl: false,
        attributionControl: true
      });

      var streetUrl = isDark
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

      var streetLayer = L.tileLayer(streetUrl, {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap &copy; CARTO'
      });

      var satLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 19, attribution: '&copy; Esri World Imagery' }
      );

      if (initialMode === 'satellite') {
        satLayer.addTo(map);
      } else {
        streetLayer.addTo(map);
      }

      var icon = L.divIcon({
        className: 'custom-pin',
        html: '<div class="pulse-pin-wrap"><div class="pulse-ring"></div><div class="pin-core"></div></div>',
        iconSize: [26, 26],
        iconAnchor: [13, 13]
      });

      var marker = L.marker([initialLat, initialLon], { icon: icon }).addTo(map);
      marker.bindPopup('<div style="font-weight:800;font-size:12px;margin-bottom:2px;">📍 Active Session Pin</div><div style="font-size:11px;opacity:0.85;">' + placeLabel + '</div><div style="font-size:10px;opacity:0.7;margin-top:2px;">' + initialLat.toFixed(5) + '°, ' + initialLon.toFixed(5) + '°</div>');

      var circle = L.circle([initialLat, initialLon], {
        radius: ${Math.max(35, Math.min(accuracy, 450))},
        color: '#ea580c',
        weight: 1.5,
        fillColor: '#f97316',
        fillOpacity: 0.14
      }).addTo(map);

      // If history item had only label (no stored coords), forward-geocode label so map focuses real place
      if (!hasExplicitCoords && placeLabel && placeLabel !== 'Location unavailable') {
        fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(placeLabel))
          .then(function(r) { return r.json(); })
          .then(function(arr) {
            if (Array.isArray(arr) && arr[0] && arr[0].lat && arr[0].lon) {
              var nLat = parseFloat(arr[0].lat);
              var nLon = parseFloat(arr[0].lon);
              marker.setLatLng([nLat, nLon]);
              circle.setLatLng([nLat, nLon]);
              map.setView([nLat, nLon], 13, { animate: true });
            }
          }).catch(function() {});
      }

      window.__ashirwadRecenter = function(rLat, rLon) {
        marker.setLatLng([rLat, rLon]);
        circle.setLatLng([rLat, rLon]);
        map.flyTo([rLat, rLon], 15, { duration: 0.7 });
      };
      window.__ashirwadZoom = function(delta) {
        map.setZoom(map.getZoom() + delta);
      };
      window.__ashirwadSetLayer = function(mode) {
        if (mode === 'satellite') {
          if (map.hasLayer(streetLayer)) map.removeLayer(streetLayer);
          if (!map.hasLayer(satLayer)) satLayer.addTo(map);
        } else {
          if (map.hasLayer(satLayer)) map.removeLayer(satLayer);
          if (!map.hasLayer(streetLayer)) streetLayer.addTo(map);
        }
      };
    })();
  </script>
</body>
</html>`;
  }, [lat, lon, accuracy, resolvedLabel, hasCoords, isDark]);

  const handleToggleLayer = (next: 'street' | 'satellite') => {
    setMapMode(next);
    webViewRef.current?.injectJavaScript(
      `if (window.__ashirwadSetLayer) { window.__ashirwadSetLayer('${next}'); } true;`
    );
  };

  if (!visible || !session) return null;

  const surfaceBg = isDark ? '#0f172a' : '#ffffff';
  const tileBg = isDark ? 'rgba(30, 41, 59, 0.85)' : '#f8fafc';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0';
  const inkPrimary = isDark ? '#f8fafc' : '#0f172a';
  const inkMuted = isDark ? '#94a3b8' : '#64748b';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: surfaceBg,
              borderColor: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(226, 232, 240, 0.95)',
            },
          ]}
        >
          {/* Top Modal Header */}
          <View style={styles.headerRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <Text style={[styles.title, { color: inkPrimary }]}>
                  Session Geolocation & Map
                </Text>
                <View style={styles.liveChip}>
                  <View style={styles.liveDot} />
                  <Text style={styles.liveChipText}>
                    {hasCoords ? 'GPS LOCK' : 'GEO PIN'}
                  </Text>
                </View>
              </View>
              <Text style={[styles.subtitle, { color: inkMuted }]} numberOfLines={1}>
                {cleanDevice} • {resolvedLabel}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.closeCircle,
                { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.09)' : '#f1f5f9' },
              ]}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={{ fontSize: 14, fontWeight: '800', color: inkMuted }}>✕</Text>
            </TouchableOpacity>
          </View>

          {Boolean(locationUpdateSuccess) && (
            <View style={styles.successBanner}>
              <Text style={styles.successText}>{locationUpdateSuccess}</Text>
            </View>
          )}

          <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 470 }}>
            {/* INTERACTIVE LIVE MAP STAGE */}
            <View
              style={[
                styles.mapViewport,
                {
                  borderColor: borderCol,
                  backgroundColor: isDark ? '#0b1220' : '#e2e8f0',
                },
              ]}
            >
              {WebView ? (
                <WebView
                  ref={webViewRef}
                  source={{ html: mapHtml }}
                  style={styles.webView}
                  originWhitelist={['*']}
                  javaScriptEnabled={true}
                  domStorageEnabled={true}
                  scrollEnabled={false}
                  nestedScrollEnabled={true}
                  onLoadEnd={() => setMapReady(true)}
                />
              ) : (
                <View style={styles.fallbackBox}>
                  <Text style={{ fontSize: 32, marginBottom: 6 }}>📍</Text>
                  <Text style={[styles.fallbackTitle, { color: inkPrimary }]}>{resolvedLabel}</Text>
                  <Text style={[styles.fallbackCoords, { color: inkMuted }]}>
                    {lat.toFixed(5)}° N, {lon.toFixed(5)}° E
                  </Text>
                </View>
              )}

              {WebView && !mapReady && (
                <View style={styles.mapLoadingOverlay} pointerEvents="none">
                  <ActivityIndicator size="small" color="#ea580c" />
                  <Text style={[styles.mapLoadingText, { color: inkPrimary }]}>
                    Loading interactive map...
                  </Text>
                </View>
              )}

              {/* Map Overlay Controls: Street / Satellite Switcher */}
              <View style={styles.mapTopControls} pointerEvents="box-none">
                <View
                  style={[
                    styles.layerSwitchPill,
                    {
                      backgroundColor: isDark
                        ? 'rgba(15, 23, 42, 0.88)'
                        : 'rgba(255, 255, 255, 0.94)',
                      borderColor: borderCol,
                    },
                  ]}
                >
                  <TouchableOpacity
                    onPress={() => handleToggleLayer('street')}
                    style={[
                      styles.layerBtn,
                      mapMode === 'street' && styles.layerBtnActive,
                    ]}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.layerBtnText,
                        { color: mapMode === 'street' ? '#ffffff' : inkMuted },
                      ]}
                    >
                      🗺️ Street
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleToggleLayer('satellite')}
                    style={[
                      styles.layerBtn,
                      mapMode === 'satellite' && styles.layerBtnActive,
                    ]}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.layerBtnText,
                        { color: mapMode === 'satellite' ? '#ffffff' : inkMuted },
                      ]}
                    >
                      🛰️ Satellite
                    </Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  onPress={handleRecenter}
                  style={[
                    styles.mapControlSquare,
                    {
                      backgroundColor: isDark
                        ? 'rgba(15, 23, 42, 0.88)'
                        : 'rgba(255, 255, 255, 0.94)',
                      borderColor: borderCol,
                    },
                  ]}
                  activeOpacity={0.8}
                >
                  <Text style={{ fontSize: 15 }}>🎯</Text>
                </TouchableOpacity>
              </View>

              {/* Map Bottom Right Zoom & Open Native Maps */}
              <View style={styles.mapBottomControls} pointerEvents="box-none">
                <View style={styles.zoomCol}>
                  <TouchableOpacity
                    onPress={() => handleZoom(1)}
                    style={[
                      styles.zoomBtn,
                      {
                        backgroundColor: isDark
                          ? 'rgba(15, 23, 42, 0.88)'
                          : 'rgba(255, 255, 255, 0.94)',
                        borderColor: borderCol,
                      },
                    ]}
                  >
                    <Text style={[styles.zoomBtnText, { color: inkPrimary }]}>+</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleZoom(-1)}
                    style={[
                      styles.zoomBtn,
                      {
                        backgroundColor: isDark
                          ? 'rgba(15, 23, 42, 0.88)'
                          : 'rgba(255, 255, 255, 0.94)',
                        borderColor: borderCol,
                      },
                    ]}
                  >
                    <Text style={[styles.zoomBtnText, { color: inkPrimary }]}>−</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.mapQuickActionsRow}>
                  <TouchableOpacity
                    onPress={handleShareCoords}
                    style={[
                      styles.openMapsPill,
                      {
                        backgroundColor: isDark
                          ? 'rgba(15, 23, 42, 0.88)'
                          : 'rgba(255, 255, 255, 0.94)',
                        borderColor: borderCol,
                      },
                    ]}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.openMapsPillText, { color: inkPrimary }]}>Share ↗</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleOpenInMapsApp}
                    style={[styles.openMapsPill, { backgroundColor: '#2563eb', borderColor: '#2563eb' }]}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.openMapsPillText, { color: '#ffffff' }]}>
                      Open Maps ↗
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* 2x2 Frosted Telemetry Grid */}
            <View style={styles.telemetryGrid}>
              <View style={[styles.teleTile, { backgroundColor: tileBg, borderColor: borderCol }]}>
                <Text style={[styles.teleLabel, { color: inkMuted }]}>📍 LOCATION</Text>
                <Text style={[styles.teleValue, { color: inkPrimary }]} numberOfLines={2}>
                  {resolvedLabel}
                </Text>
                <Text style={[styles.teleSub, { color: inkMuted }]} numberOfLines={1}>
                  Zone: {session.timezone || 'Asia/Kolkata'}
                </Text>
              </View>

              <View style={[styles.teleTile, { backgroundColor: tileBg, borderColor: borderCol }]}>
                <Text style={[styles.teleLabel, { color: inkMuted }]}>🎯 COORDINATES</Text>
                <Text
                  style={[
                    styles.teleValue,
                    {
                      color: inkPrimary,
                      fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
                    },
                  ]}
                  numberOfLines={1}
                >
                  {lat.toFixed(4)}° N, {lon.toFixed(4)}° E
                </Text>
                <Text style={[styles.teleSub, { color: '#16a34a' }]} numberOfLines={1}>
                  {hasCoords ? `GPS Lock (±${Math.round(accuracy)}m)` : 'Geocoded center'}
                </Text>
              </View>

              <View style={[styles.teleTile, { backgroundColor: tileBg, borderColor: borderCol }]}>
                <Text style={[styles.teleLabel, { color: inkMuted }]}>🌐 IP & NETWORK</Text>
                <Text style={[styles.teleValue, { color: inkPrimary }]} numberOfLines={1}>
                  {session.ip_address && session.ip_address !== '0.0.0.0'
                    ? session.ip_address
                    : 'Verified Client'}
                </Text>
                <Text style={[styles.teleSub, { color: inkMuted }]} numberOfLines={1}>
                  ISP: {session.isp || 'Broadband / Cellular'}
                </Text>
              </View>

              <View style={[styles.teleTile, { backgroundColor: tileBg, borderColor: borderCol }]}>
                <Text style={[styles.teleLabel, { color: inkMuted }]}>📱 CLIENT DEVICE</Text>
                <Text style={[styles.teleValue, { color: inkPrimary }]} numberOfLines={1}>
                  {cleanDevice}
                </Text>
                <Text style={[styles.teleSub, { color: inkMuted }]} numberOfLines={1}>
                  {session.operating_system || 'iOS'} • {session.browser || 'Ashirwad App'}
                </Text>
              </View>
            </View>
          </ScrollView>

          {/* Bottom Modal Actions */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.secondaryBtn,
                {
                  borderColor: borderCol,
                  backgroundColor: isDark ? 'rgba(30, 41, 59, 0.85)' : '#f1f5f9',
                },
              ]}
              activeOpacity={0.75}
            >
              <Text style={[styles.secondaryBtnText, { color: inkPrimary }]}>Close</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onRefreshLocation}
              disabled={updatingLocation}
              style={[
                styles.primaryBtn,
                { backgroundColor: updatingLocation ? '#64748b' : '#ea580c' },
              ]}
              activeOpacity={0.85}
            >
              {updatingLocation ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <ActivityIndicator size="small" color="#ffffff" />
                  <Text style={styles.primaryBtnText}>Syncing GPS...</Text>
                </View>
              ) : (
                <Text style={styles.primaryBtnText}>🛰️ Sync Live Hardware GPS</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 11, 24, 0.76)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 24,
    borderWidth: 1.3,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.3,
    shadowRadius: 24,
    elevation: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    backgroundColor: 'rgba(22, 163, 74, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.45)',
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16a34a',
  },
  liveChipText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#16a34a',
    letterSpacing: 0.4,
  },
  closeCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successBanner: {
    backgroundColor: 'rgba(22, 163, 74, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.45)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  successText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#16a34a',
  },
  mapViewport: {
    height: 245,
    borderRadius: 18,
    borderWidth: 1.2,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 12,
  },
  webView: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  mapLoadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.25)',
    gap: 8,
  },
  mapLoadingText: {
    fontSize: 12,
    fontWeight: '700',
  },
  fallbackBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  fallbackTitle: {
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  fallbackCoords: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  mapTopControls: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  layerSwitchPill: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 12,
    borderWidth: 1,
    gap: 3,
  },
  layerBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 9,
  },
  layerBtnActive: {
    backgroundColor: '#ea580c',
  },
  layerBtnText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  mapControlSquare: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapBottomControls: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  zoomCol: {
    gap: 4,
  },
  zoomBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBtnText: {
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 18,
  },
  mapQuickActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  openMapsPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  openMapsPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  telemetryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  teleTile: {
    width: '48.7%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 11,
  },
  teleLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  teleValue: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  teleSub: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  secondaryBtn: {
    paddingHorizontal: 18,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  primaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
});

