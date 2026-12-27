import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
  TextInput,
  KeyboardAvoidingView,
  Keyboard,
  Linking,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAndroidSystemInsets } from '../utils/responsive';
import {
  requestStrictDeviceGpsLocation,
  reverseGeocodeCoordinates,
  extractCleanPincode,
  ASHIRWAD_CENTRAL_DEPOT,
} from '../services/liveLocationService';

let WebView: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  WebView = require('react-native-webview').WebView;
} catch (_) {
  WebView = null;
}

export interface ConfirmedPinResult {
  latitude: number;
  longitude: number;
  location_source: 'gps_pin' | 'manual_pin';
  suggestedStreet?: string;
  suggestedDistrict?: string;
  suggestedState?: string;
  suggestedPincode?: string;
}

interface AddressPinPickerModalProps {
  visible: boolean;
  initialLatitude?: number | null;
  initialLongitude?: number | null;
  initialSource?: string | null;
  addressHint?: {
    street?: string;
    district?: string;
    state?: string;
    pincode?: string;
  };
  onConfirm: (result: ConfirmedPinResult) => void;
  onClose: () => void;
}

interface PinStatusCardProps {
  latitude?: number | null;
  longitude?: number | null;
  locationSource?: string | null;
  gpsStatus: 'idle' | 'locating' | 'granted' | 'denied' | 'unavailable';
  gpsError?: string | null;
  onOpenMapPicker: () => void;
  onRequestLiveGps: () => void;
}

const DEFAULT_PATNA_LAT = ASHIRWAD_CENTRAL_DEPOT.latitude; // 25.5941
const DEFAULT_PATNA_LNG = ASHIRWAD_CENTRAL_DEPOT.longitude; // 85.1376

async function forwardGeocodeAddressQuery(query: string): Promise<{ lat: number; lng: number } | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;
  try {
    let timeoutId: any;
    const timeout = new Promise<null>((resolve) => {
      timeoutId = setTimeout(() => resolve(null), 4000);
    });
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(trimmed)}`;
    const req = fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AshirwadConnect/3.0',
      },
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length > 0) {
          const lat = Number(rows[0].lat);
          const lng = Number(rows[0].lon);
          if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
        }
        return null;
      })
      .catch(() => null);

    const out = await Promise.race([req, timeout]);
    if (timeoutId) clearTimeout(timeoutId);
    return out;
  } catch {
    return null;
  }
}

export const AddressPinStatusCard: React.FC<PinStatusCardProps> = ({
  latitude,
  longitude,
  locationSource,
  gpsStatus,
  gpsError,
  onOpenMapPicker,
  onRequestLiveGps,
}) => {
  const { isDark } = useTheme();
  const hasValidPin =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude !== 0 &&
    longitude !== 0;

  const isDeniedOrOff = gpsStatus === 'denied' || gpsStatus === 'unavailable';
  const isManual = locationSource === 'manual_pin';

  return (
    <View
      style={[
        ps.card,
        {
          backgroundColor: hasValidPin
            ? isDark
              ? 'rgba(16, 185, 129, 0.12)'
              : '#ecfdf5'
            : isDeniedOrOff
              ? isDark
                ? 'rgba(217, 119, 6, 0.15)'
                : '#fffbeb'
              : isDark
                ? 'rgba(30, 41, 59, 0.72)'
                : '#f8fafc',
          borderColor: hasValidPin
            ? isDark
              ? 'rgba(52, 211, 153, 0.35)'
              : '#86efac'
            : isDeniedOrOff
              ? isDark
                ? 'rgba(251, 191, 36, 0.38)'
                : '#fcd34d'
              : isDark
                ? 'rgba(148, 163, 184, 0.24)'
                : '#cbd5e1',
        },
      ]}
    >
      <View style={ps.topRow}>
        <View
          style={[
            ps.iconBox,
            {
              backgroundColor: hasValidPin
                ? isDark
                  ? 'rgba(16, 185, 129, 0.22)'
                  : '#dcfce7'
                : isDark
                  ? 'rgba(245, 158, 11, 0.20)'
                  : '#fef3c7',
            },
          ]}
        >
          <Text style={{ fontSize: 16 }}>{hasValidPin ? '📍' : gpsStatus === 'locating' ? '📡' : '🗺️'}</Text>
        </View>

        <View style={{ flex: 1 }}>
          <View style={ps.titleLine}>
            <Text
              style={[
                ps.title,
                {
                  color: hasValidPin
                    ? isDark
                      ? '#6ee7b7'
                      : '#065f46'
                    : isDeniedOrOff
                      ? isDark
                        ? '#fbbf24'
                        : '#b45309'
                      : isDark
                        ? '#f8fafc'
                        : '#0f172a',
                },
              ]}
            >
              {gpsStatus === 'locating'
                ? 'Acquiring Live GPS Location…'
                : hasValidPin
                  ? isManual
                    ? 'Doorstep Pin Placed on Map'
                    : 'Live GPS Delivery Pin Confirmed'
                  : isDeniedOrOff
                    ? 'GPS Unavailable / Denied — Use Manual Pin'
                    : 'Confirm Delivery Pin on Map'}
            </Text>
          </View>

          {hasValidPin ? (
            <Text style={[ps.coordsText, { color: isDark ? '#a7f3d0' : '#047857' }]}>
              Coordinates: {latitude!.toFixed(5)}, {longitude!.toFixed(5)}
            </Text>
          ) : (
            <Text style={[ps.descText, { color: isDark ? '#cbd5e1' : '#64748b' }]}>
              {gpsError ||
                (isDeniedOrOff
                  ? 'Enter your address manually and tap below to place the pin on the map.'
                  : 'Capture your live location or adjust the doorstep pin on the map for accurate delivery.')}
            </Text>
          )}
        </View>
      </View>

      <View style={ps.actionsRow}>
        <TouchableOpacity
          onPress={onOpenMapPicker}
          activeOpacity={0.82}
          style={[ps.primaryBtn, { backgroundColor: hasValidPin ? '#004b93' : '#ea580c' }]}
        >
          <Text style={ps.primaryBtnText}>
            {hasValidPin ? '🗺️ Adjust Pin on Map' : '🗺️ Place Pin on Map'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onRequestLiveGps}
          disabled={gpsStatus === 'locating'}
          activeOpacity={0.8}
          style={[
            ps.secondaryBtn,
            {
              backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#ffffff',
              borderColor: isDark ? 'rgba(255,255,255,0.16)' : '#cbd5e1',
            },
          ]}
        >
          {gpsStatus === 'locating' ? (
            <ActivityIndicator size="small" color="#004b93" />
          ) : (
            <Text style={[ps.secondaryBtnText, { color: isDark ? '#e2e8f0' : '#0f172a' }]}>
              📡 Live GPS
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

export const AddressPinPickerModal: React.FC<AddressPinPickerModalProps> = ({
  visible,
  initialLatitude,
  initialLongitude,
  initialSource,
  addressHint,
  onConfirm,
  onClose,
}) => {
  const { isDark } = useTheme();
  const androidInsets = useAndroidSystemInsets();
  const isAndroid = Platform.OS === 'android';
  const webViewRef = useRef<any>(null);

  const hasInitial =
    typeof initialLatitude === 'number' &&
    typeof initialLongitude === 'number' &&
    Number.isFinite(initialLatitude) &&
    Number.isFinite(initialLongitude) &&
    initialLatitude !== 0 &&
    initialLongitude !== 0;

  const [pinLat, setPinLat] = useState<number>(hasInitial ? initialLatitude! : DEFAULT_PATNA_LAT);
  const [pinLng, setPinLng] = useState<number>(hasInitial ? initialLongitude! : DEFAULT_PATNA_LNG);
  const [pinSource, setPinSource] = useState<'gps_pin' | 'manual_pin'>(
    initialSource === 'gps_pin' ? 'gps_pin' : 'manual_pin'
  );
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string>('');
  const [gpsPermissionDenied, setGpsPermissionDenied] = useState(false);
  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mapLayer, setMapLayer] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [resolvedMeta, setResolvedMeta] = useState<{
    label: string;
    street?: string;
    city?: string;
    state?: string;
    postcode?: string;
    coordKey?: string;
  } | null>(null);
  const [confirmingPin, setConfirmingPin] = useState(false);

  const updateReverseInfo = useCallback(async (lat: number, lng: number) => {
    try {
      const rev = await reverseGeocodeCoordinates(lat, lng);
      if (rev) {
        const cleanPin = extractCleanPincode(rev.postcode);
        setResolvedMeta({
          label: rev.label || `${rev.city}, ${rev.state}`,
          street: rev.street || rev.locality,
          city: rev.city && rev.city !== 'Unavailable' ? rev.city : undefined,
          state: rev.state && rev.state !== 'Unavailable' ? rev.state : undefined,
          postcode: cleanPin || undefined,
          coordKey: `${lat.toFixed(5)},${lng.toFixed(5)}`,
        });
      }
    } catch (_) {}
  }, []);

  const recenterMapWebView = useCallback((lat: number, lng: number, zoom = 17) => {
    const js = `if (window.__setDeliveryPin) { window.__setDeliveryPin(${lat}, ${lng}, ${zoom}); } true;`;
    webViewRef.current?.injectJavaScript(js);
  }, []);

  const switchGoogleMapLayer = useCallback((layer: 'roadmap' | 'hybrid') => {
    setMapLayer(layer);
    const js = `if (window.__setMapLayer) { window.__setMapLayer('${layer}'); } true;`;
    webViewRef.current?.injectJavaScript(js);
  }, []);

  const zoomMapWebView = useCallback((delta: number) => {
    const js = `if (window.__zoomMap) { window.__zoomMap(${delta}); } true;`;
    webViewRef.current?.injectJavaScript(js);
  }, []);

  const openExternalGoogleMaps = useCallback(() => {
    const url = `https://www.google.com/maps/search/?api=1&query=${pinLat},${pinLng}`;
    Linking.openURL(url).catch(() => {});
  }, [pinLat, pinLng]);

  const locateLiveGps = useCallback(async () => {
    setLocating(true);
    setGpsStatusMsg('Requesting live GPS location…');
    try {
      const res = await requestStrictDeviceGpsLocation(true);
      if (res.ok && res.location) {
        const { latitude, longitude, label, street, locality, city, state, postcode } = res.location;
        const cleanPin = extractCleanPincode(postcode);
        setPinLat(latitude);
        setPinLng(longitude);
        setPinSource('gps_pin');
        setGpsPermissionDenied(false);
        setGpsStatusMsg(`Live GPS locked (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`);
        setResolvedMeta({
          label,
          street: street || locality,
          city: city && city !== 'Unavailable' ? city : undefined,
          state: state && state !== 'Unavailable' ? state : undefined,
          postcode: cleanPin || undefined,
          coordKey: `${latitude.toFixed(5)},${longitude.toFixed(5)}`,
        });
        recenterMapWebView(latitude, longitude, 17);
        if (!cleanPin) {
          updateReverseInfo(latitude, longitude);
        }
      } else {
        setGpsPermissionDenied(true);
        setGpsStatusMsg(
          res.error ||
            'Location permission denied or GPS unavailable. Search or tap anywhere on the map to place your pin.'
        );
      }
    } catch {
      setGpsPermissionDenied(true);
      setGpsStatusMsg('GPS unavailable. Tap or drag the marker on the map to place your pin manually.');
    } finally {
      setLocating(false);
    }
  }, [recenterMapWebView]);

  useEffect(() => {
    if (!visible) return;
    const hintText = [addressHint?.street, addressHint?.district, addressHint?.pincode, addressHint?.state]
      .filter(Boolean)
      .join(', ');
    setSearchQuery(hintText);

    if (
      typeof initialLatitude === 'number' &&
      typeof initialLongitude === 'number' &&
      Number.isFinite(initialLatitude) &&
      Number.isFinite(initialLongitude) &&
      initialLatitude !== 0 &&
      initialLongitude !== 0
    ) {
      setPinLat(initialLatitude);
      setPinLng(initialLongitude);
      setPinSource(initialSource === 'gps_pin' ? 'gps_pin' : 'manual_pin');
      setGpsPermissionDenied(false);
      setGpsStatusMsg('Showing saved delivery pin. Drag marker or tap "Live GPS" to update.');
      recenterMapWebView(initialLatitude, initialLongitude, 17);
      updateReverseInfo(initialLatitude, initialLongitude);
      return;
    }

    // No pin saved yet — attempt live GPS first, or fallback to geocoding hint
    locateLiveGps().then(() => {
      // If hint exists and GPS failed, try geocoding entered address cleanly
      if (hintText && !hasInitial) {
        forwardGeocodeAddressQuery(hintText).then((geo) => {
          if (geo) {
            setPinLat((prev) => {
              if (prev === DEFAULT_PATNA_LAT) {
                recenterMapWebView(geo.lat, geo.lng, 15);
                updateReverseInfo(geo.lat, geo.lng);
                return geo.lat;
              }
              return prev;
            });
            setPinLng((prev) => (prev === DEFAULT_PATNA_LNG ? geo.lng : prev));
          }
        });
      }
    });
  }, [visible]);

  const handleManualSearch = async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const coords = await forwardGeocodeAddressQuery(searchQuery);
      if (coords) {
        setPinLat(coords.lat);
        setPinLng(coords.lng);
        setPinSource('manual_pin');
        setGpsStatusMsg(`Moved map to "${searchQuery.trim()}". Drag or tap to fine-tune pin.`);
        recenterMapWebView(coords.lat, coords.lng, 16);
        updateReverseInfo(coords.lat, coords.lng);
      } else {
        setGpsStatusMsg('Could not find that exact area. Tap or drag the map pin manually.');
      }
    } finally {
      setSearching(false);
    }
  };

  // Interactive Google Maps UI (Google Roadmap & Google Hybrid Satellite with seamless pan/tap/drag)
  const mapHtml = useMemo(() => {
    const startLat = hasInitial ? initialLatitude! : DEFAULT_PATNA_LAT;
    const startLng = hasInitial ? initialLongitude! : DEFAULT_PATNA_LNG;
    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>
  html, body, #map {
    margin: 0; padding: 0; width: 100%; height: 100%;
    background: #e5e7eb;
    font-family: -apple-system, BlinkMacSystemFont, 'Roboto', sans-serif;
  }
  .gpin-wrap {
    position: relative; width: 42px; height: 50px;
    display: flex; flex-direction: column; align-items: center; justify-content: flex-start;
  }
  .gpin-head {
    width: 32px; height: 32px;
    border-radius: 50% 50% 50% 0;
    background: linear-gradient(135deg, #ea4335 0%, #c5221f 100%);
    border: 3px solid #ffffff;
    transform: rotate(-45deg);
    box-shadow: 0 6px 16px rgba(15, 23, 42, 0.40);
    display: flex; align-items: center; justify-content: center;
  }
  .gpin-inner {
    width: 11px; height: 11px; border-radius: 50%;
    background: #ffffff;
    transform: rotate(45deg);
    box-shadow: inset 0 1px 2px rgba(0,0,0,0.2);
  }
  .gpin-shadow {
    width: 18px; height: 6px; border-radius: 50%;
    background: rgba(15, 23, 42, 0.34);
    margin-top: 3px;
    animation: gpinPulse 1.8s ease-in-out infinite;
  }
  @keyframes gpinPulse {
    0%, 100% { transform: scale(1); opacity: 0.45; }
    50% { transform: scale(1.32); opacity: 0.20; }
  }
  .gmap-watermark {
    position: fixed; left: 10px; bottom: 8px; z-index: 900;
    background: rgba(255, 255, 255, 0.88);
    backdrop-filter: blur(6px);
    padding: 3px 8px; border-radius: 6px;
    font-size: 10.5px; font-weight: 700; color: #3c4043;
    box-shadow: 0 1px 4px rgba(0,0,0,0.16);
    pointer-events: none;
  }
</style>
</head>
<body>
<div id="map"></div>
<div class="gmap-watermark">Google Maps View</div>
<script>
  var map = L.map('map', { zoomControl: false, attributionControl: false }).setView([${startLat}, ${startLng}], 17);

  var googleRoad = L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&hl=en&scale=2&x={x}&y={y}&z={z}', {
    subdomains: ['0', '1', '2', '3'],
    maxZoom: 21,
    detectRetina: true
  });

  var googleHybrid = L.tileLayer('https://mt{s}.google.com/vt/lyrs=y&hl=en&scale=2&x={x}&y={y}&z={z}', {
    subdomains: ['0', '1', '2', '3'],
    maxZoom: 21,
    detectRetina: true
  });

  var activeLayer = googleRoad.addTo(map);
  var accuracyHalo = L.circle([${startLat}, ${startLng}], {
    radius: 55,
    color: '#1a73e8',
    weight: 1.5,
    fillColor: '#1a73e8',
    fillOpacity: 0.12
  }).addTo(map);

  var pinIcon = L.divIcon({
    className: 'google-delivery-pin',
    html: '<div class="gpin-wrap"><div class="gpin-head"><div class="gpin-inner"></div></div><div class="gpin-shadow"></div></div>',
    iconSize: [42, 50],
    iconAnchor: [21, 46]
  });

  var marker = L.marker([${startLat}, ${startLng}], { icon: pinIcon, draggable: true }).addTo(map);

  function postPin(lat, lng) {
    accuracyHalo.setLatLng([lat, lng]);
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'PIN_MOVED',
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6))
      }));
    }
  }

  marker.on('dragend', function() {
    var pos = marker.getLatLng();
    map.panTo(pos, { animate: true });
    postPin(pos.lat, pos.lng);
  });

  map.on('click', function(e) {
    marker.setLatLng(e.latlng);
    map.panTo(e.latlng, { animate: true });
    postPin(e.latlng.lat, e.latlng.lng);
  });

  window.__setDeliveryPin = function(lat, lng, z) {
    marker.setLatLng([lat, lng]);
    accuracyHalo.setLatLng([lat, lng]);
    map.setView([lat, lng], z || 17, { animate: true });
  };

  window.__setMapLayer = function(layer) {
    if (layer === 'hybrid') {
      if (map.hasLayer(googleRoad)) map.removeLayer(googleRoad);
      if (!map.hasLayer(googleHybrid)) googleHybrid.addTo(map);
    } else {
      if (map.hasLayer(googleHybrid)) map.removeLayer(googleHybrid);
      if (!map.hasLayer(googleRoad)) googleRoad.addTo(map);
    }
  };

  window.__zoomMap = function(delta) {
    var z = map.getZoom();
    map.setZoom(Math.max(4, Math.min(21, z + delta)));
  };
</script>
</body>
</html>`;
  }, []);

  const surface = isDark ? '#0f172a' : '#ffffff';
  const borderCol = isDark ? 'rgba(148,163,184,0.22)' : '#e2e8f0';
  const inkPrimary = isDark ? '#f8fafc' : '#0f172a';
  const inkMuted = isDark ? '#94a3b8' : '#64748b';

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            m.root,
            { backgroundColor: surface },
            isAndroid && { paddingTop: Math.max(14, androidInsets.top + 6) },
          ]}
        >
        {/* Top Bar */}
        <View style={[m.header, { borderBottomColor: borderCol }]}>
          <View style={m.headerGoogleBadge}>
            <Text style={{ fontSize: 16 }}>📍</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[m.headerTitle, { color: inkPrimary }]}>
              Set Delivery Location
            </Text>
            <Text style={[m.headerSub, { color: inkMuted }]} numberOfLines={1}>
              Google Maps • Tap map or drag red pin to your shop gate
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={m.closeBtn}>
            <Text style={[m.closeText, { color: inkPrimary }]}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* Google-Style Rounded Search Pill + Live GPS Button */}
        <View style={[m.searchBarWrap, { borderBottomColor: borderCol }]}>
          <View
            style={[
              m.searchPillBox,
              {
                backgroundColor: isDark ? '#1e293b' : '#f1f3f4',
                borderColor: isDark ? '#334155' : '#dadce0',
              },
            ]}
          >
            <Text style={{ fontSize: 13, marginRight: 6 }}>🔍</Text>
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search street, market, landmark or PIN..."
              placeholderTextColor="#5f6368"
              returnKeyType="search"
              onSubmitEditing={() => {
                Keyboard.dismiss();
                handleManualSearch();
              }}
              style={[m.searchInput, { color: inkPrimary }]}
            />
            {Boolean(searchQuery) && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={m.clearSearchBtn}
              >
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#5f6368' }}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            onPress={() => {
              Keyboard.dismiss();
              handleManualSearch();
            }}
            disabled={searching}
            style={m.searchBtn}
            activeOpacity={0.85}
          >
            {searching ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={m.searchBtnText}>Search</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Interactive Google Map Canvas with Floating Controls */}
        <View style={{ flex: 1, position: 'relative' }}>
          <WebView
            ref={webViewRef}
            source={{ html: mapHtml }}
            style={{ flex: 1 }}
            javaScriptEnabled={true}
            domStorageEnabled={true}
            onLoadEnd={() => {
              recenterMapWebView(pinLat, pinLng, 17);
            }}
            onMessage={(event) => {
              try {
                const msg = JSON.parse(event.nativeEvent.data || '{}');
                if (msg.type === 'PIN_MOVED' && Number.isFinite(msg.latitude) && Number.isFinite(msg.longitude)) {
                  setPinLat(msg.latitude);
                  setPinLng(msg.longitude);
                  setPinSource('manual_pin');
                  setGpsPermissionDenied(false);
                  setGpsStatusMsg(`Pin placed: ${msg.latitude.toFixed(5)}, ${msg.longitude.toFixed(5)}`);
                  updateReverseInfo(msg.latitude, msg.longitude);
                }
              } catch (_) {}
            }}
          />

          {/* Top Floating Google Status + Map / Satellite Segmented Control */}
          <View style={m.topOverlayRow} pointerEvents="box-none">
            <View
              style={[
                m.layerSwitchPill,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.96)',
                  borderColor: borderCol,
                },
              ]}
            >
              <TouchableOpacity
                onPress={() => switchGoogleMapLayer('roadmap')}
                style={[m.layerBtn, mapLayer === 'roadmap' && m.layerBtnActive]}
                activeOpacity={0.8}
              >
                <Text style={[m.layerBtnText, { color: mapLayer === 'roadmap' ? '#ffffff' : inkPrimary }]}>
                  🗺️ Map
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => switchGoogleMapLayer('hybrid')}
                style={[m.layerBtn, mapLayer === 'hybrid' && m.layerBtnActive]}
                activeOpacity={0.8}
              >
                <Text style={[m.layerBtnText, { color: mapLayer === 'hybrid' ? '#ffffff' : inkPrimary }]}>
                  🛰️ Satellite
                </Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                m.liveChipOverlay,
                {
                  backgroundColor: gpsPermissionDenied
                    ? 'rgba(254, 243, 199, 0.96)'
                    : 'rgba(236, 253, 245, 0.96)',
                  borderColor: gpsPermissionDenied ? '#fcd34d' : '#a7f3d0',
                },
              ]}
            >
              <View
                style={[
                  m.liveDotOverlay,
                  { backgroundColor: gpsPermissionDenied ? '#d97706' : '#188038' },
                ]}
              />
              <Text
                style={[
                  m.liveTextOverlay,
                  { color: gpsPermissionDenied ? '#b45309' : '#137333' },
                ]}
                numberOfLines={1}
              >
                {locating
                  ? 'Acquiring GPS…'
                  : pinSource === 'gps_pin'
                    ? 'Live GPS'
                    : gpsPermissionDenied
                      ? 'Manual Pin'
                      : 'Pin Set'}
              </Text>
            </View>
          </View>

          {/* Bottom-Right Floating Google Controls (Zoom +/- & Current Location FAB) */}
          <View style={m.floatingRightControls} pointerEvents="box-none">
            <View
              style={[
                m.zoomCluster,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.96)',
                  borderColor: borderCol,
                },
              ]}
            >
              <TouchableOpacity onPress={() => zoomMapWebView(1)} style={m.zoomBtn} activeOpacity={0.75}>
                <Text style={[m.zoomBtnText, { color: inkPrimary }]}>+</Text>
              </TouchableOpacity>
              <View style={[m.zoomDivider, { backgroundColor: borderCol }]} />
              <TouchableOpacity onPress={() => zoomMapWebView(-1)} style={m.zoomBtn} activeOpacity={0.75}>
                <Text style={[m.zoomBtnText, { color: inkPrimary }]}>−</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={locateLiveGps}
              disabled={locating}
              activeOpacity={0.82}
              style={[
                m.gpsFab,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.94)' : '#ffffff',
                  borderColor: borderCol,
                },
              ]}
            >
              {locating ? (
                <ActivityIndicator size="small" color="#1a73e8" />
              ) : (
                <Text style={{ fontSize: 18 }}>🎯</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Professional Google Maps Address Confirmation Bottom Card */}
        <View
          style={[
            m.footer,
            { backgroundColor: surface, borderTopColor: borderCol },
            isAndroid && { paddingBottom: Math.max(16, androidInsets.bottom + 10) },
          ]}
        >
          {Boolean(gpsStatusMsg) && gpsPermissionDenied && (
            <View style={m.warningNoteBar}>
              <Text style={m.warningNoteText} numberOfLines={2}>
                ⚠️ {gpsStatusMsg}
              </Text>
            </View>
          )}

          <View style={m.footerLocationRow}>
            <View style={m.footerPinCircle}>
              <Text style={{ fontSize: 17 }}>📍</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[m.footerAreaLabel, { color: inkPrimary }]} numberOfLines={1}>
                {resolvedMeta?.city || resolvedMeta?.label || 'Pinned Delivery Location'}
              </Text>
              <Text style={[m.footerFullAddr, { color: inkMuted }]} numberOfLines={2}>
                {resolvedMeta?.label || 'Selected doorstep coordinate on Google Maps'}
              </Text>
              <Text style={[m.footerCoords, { color: '#1a73e8' }]}>
                {pinLat.toFixed(6)}, {pinLng.toFixed(6)}
                {resolvedMeta?.postcode ? ` • PIN ${resolvedMeta.postcode}` : ''} •{' '}
                {pinSource === 'gps_pin' ? 'GPS Verified' : 'Map Pin'}
              </Text>
            </View>

            <TouchableOpacity
              onPress={openExternalGoogleMaps}
              activeOpacity={0.8}
              style={[
                m.openGmapsChip,
                {
                  backgroundColor: isDark ? '#1e293b' : '#e8f0fe',
                  borderColor: isDark ? '#334155' : '#d2e3fc',
                },
              ]}
            >
              <Text style={[m.openGmapsChipText, { color: isDark ? '#8ab4f8' : '#1a73e8' }]}>
                Maps ↗
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            activeOpacity={0.88}
            style={[m.confirmBtn, confirmingPin && { opacity: 0.8 }]}
            disabled={confirmingPin}
            onPress={async () => {
              Keyboard.dismiss();
              const currentKey = `${pinLat.toFixed(5)},${pinLng.toFixed(5)}`;
              let meta = resolvedMeta;
              if (!meta || meta.coordKey !== currentKey || !extractCleanPincode(meta.postcode)) {
                setConfirmingPin(true);
                try {
                  const rev = await reverseGeocodeCoordinates(pinLat, pinLng);
                  if (rev) {
                    const cleanPin = extractCleanPincode(rev.postcode);
                    meta = {
                      label: rev.label || `${rev.city}, ${rev.state}`,
                      street: rev.street || rev.locality,
                      city: rev.city && rev.city !== 'Unavailable' ? rev.city : undefined,
                      state: rev.state && rev.state !== 'Unavailable' ? rev.state : undefined,
                      postcode: cleanPin || undefined,
                      coordKey: currentKey,
                    };
                    setResolvedMeta(meta);
                  }
                } catch (_) {
                } finally {
                  setConfirmingPin(false);
                }
              }
              onConfirm({
                latitude: Number(pinLat.toFixed(6)),
                longitude: Number(pinLng.toFixed(6)),
                location_source: pinSource,
                suggestedStreet: meta?.street || undefined,
                suggestedDistrict: meta?.city && meta.city !== 'Unavailable' ? meta.city : undefined,
                suggestedState: meta?.state && meta.state !== 'Unavailable' ? meta.state : undefined,
                suggestedPincode: extractCleanPincode(meta?.postcode) || undefined,
              });
            }}
          >
            {confirmingPin ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={m.confirmBtnText}>✓ Confirm Doorstep Pin</Text>
            )}
          </TouchableOpacity>
        </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const ps = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1.2,
    padding: 12,
    gap: 10,
    marginTop: 4,
    marginBottom: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
  },
  coordsText: {
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  descText: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  primaryBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  secondaryBtn: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 96,
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});

const m = StyleSheet.create({
  root: {
    flex: 1,
    paddingTop: Platform.OS === 'ios' ? 48 : 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerGoogleBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#e8f0fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  headerSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(148,163,184,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontSize: 15,
    fontWeight: '900',
  },
  searchBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    gap: 8,
  },
  searchPillBox: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
    paddingVertical: 0,
  },
  clearSearchBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(15, 23, 42, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  searchBtn: {
    height: 42,
    paddingHorizontal: 15,
    borderRadius: 21,
    backgroundColor: '#1a73e8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  topOverlayRow: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  layerSwitchPill: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 3,
    shadowColor: '#0f172a',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  layerBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  layerBtnActive: {
    backgroundColor: '#1a73e8',
  },
  layerBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  liveChipOverlay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
    shadowColor: '#0f172a',
    shadowOpacity: 0.10,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  liveDotOverlay: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  liveTextOverlay: {
    fontSize: 11,
    fontWeight: '800',
  },
  floatingRightControls: {
    position: 'absolute',
    right: 12,
    bottom: 14,
    gap: 10,
    alignItems: 'center',
  },
  zoomCluster: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#0f172a',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  zoomBtn: {
    width: 40,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBtnText: {
    fontSize: 19,
    fontWeight: '700',
  },
  zoomDivider: {
    height: 1,
  },
  gpsFab: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0f172a',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  footer: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
    gap: 10,
  },
  warningNoteBar: {
    backgroundColor: '#fffbeb',
    borderColor: '#fcd34d',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  warningNoteText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#b45309',
  },
  footerLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  footerPinCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#fce8e6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerAreaLabel: {
    fontSize: 14.5,
    fontWeight: '900',
  },
  footerFullAddr: {
    fontSize: 11.5,
    marginTop: 1,
  },
  footerCoords: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  openGmapsChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  openGmapsChipText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  confirmBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: '#188038',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#188038',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  confirmBtnText: {
    color: '#ffffff',
    fontSize: 14.5,
    fontWeight: '900',
  },
});
