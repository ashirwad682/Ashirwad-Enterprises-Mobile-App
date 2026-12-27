import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SessionRecord, LoginHistoryRecord } from '@ashirwad/api';

interface AshirwadActiveSessionsSectionProps {
  isDark: boolean;
  theme: any;
  sessions: SessionRecord[];
  history: LoginHistoryRecord[];
  currentSession?: SessionRecord;
  otherSessions: SessionRecord[];
  loadingSessions: boolean;
  showMaskedIp: boolean;
  expandedDetails: boolean;
  revokingId: string;
  revokingAll: boolean;
  updatingLocation?: boolean;
  onToggleMaskIp: () => void;
  onToggleExpandedDetails: () => void;
  onRefreshSessions: () => void;
  onSyncCurrentGps?: () => void;
  onOpenMap: (session: any) => void;
  onSignOutCurrent: () => void;
  onSignOutOther: (sessionId: string) => void;
  onSignOutAllOthers: () => void;
  formatActivityTime: (iso?: string) => string;
  formatLoginDate: (iso?: string) => string;
  maskIp: (ip?: string) => string;
  cleanDeviceName: (name?: string) => string;
}

export const AshirwadActiveSessionsSection: React.FC<AshirwadActiveSessionsSectionProps> = ({
  isDark,
  theme,
  sessions,
  history,
  currentSession,
  otherSessions,
  loadingSessions,
  showMaskedIp,
  expandedDetails,
  revokingId,
  revokingAll,
  updatingLocation = false,
  onToggleMaskIp,
  onToggleExpandedDetails,
  onRefreshSessions,
  onSyncCurrentGps,
  onOpenMap,
  onSignOutCurrent,
  onSignOutOther,
  onSignOutAllOthers,
  formatActivityTime,
  formatLoginDate,
  maskIp,
  cleanDeviceName,
}) => {
  const [historyFilter, setHistoryFilter] = useState<'all' | 'active' | 'signed_out'>('all');

  const glassSurface = isDark ? 'rgba(15, 23, 42, 0.84)' : 'rgba(255, 255, 255, 0.92)';
  const glassSoft = isDark ? 'rgba(30, 41, 59, 0.72)' : '#f8fafc';
  const glassBorder = isDark ? 'rgba(255, 255, 255, 0.13)' : 'rgba(255, 255, 255, 0.96)';
  const hairline = isDark ? 'rgba(255, 255, 255, 0.10)' : '#e2e8f0';
  const inkPrimary = isDark ? '#f8fafc' : '#0f172a';
  const inkMuted = isDark ? '#94a3b8' : '#64748b';

  const currentLocLabel =
    currentSession?.location_label && currentSession.location_label !== 'Unavailable'
      ? currentSession.location_label
      : currentSession?.city && currentSession.city !== 'Unavailable'
        ? [currentSession.city, currentSession.state, currentSession.country].filter(Boolean).join(', ')
        : 'Location unavailable';

  const hasCurrentGps =
    currentSession?.latitude != null &&
    currentSession?.longitude != null &&
    Number.isFinite(Number(currentSession.latitude));

  // Enrich login history items with matching session's lat/lon when opening interactive map
  const resolveMapTarget = (evt: any) => {
    const matched =
      sessions.find((s) => s.session_id && evt.session_id && s.session_id === evt.session_id) ||
      currentSession;
    return {
      ...evt,
      latitude: evt.latitude ?? matched?.latitude ?? null,
      longitude: evt.longitude ?? matched?.longitude ?? null,
      city: evt.city ?? matched?.city,
      state: evt.state ?? matched?.state,
      country: evt.country ?? matched?.country,
      timezone: evt.timezone ?? matched?.timezone,
      isp: evt.isp ?? matched?.isp,
    };
  };

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'all') return history;
    return history.filter((evt) => {
      const active = Boolean(evt.is_active && !evt.logout_at && evt.status !== 'Signed out');
      return historyFilter === 'active' ? active : !active;
    });
  }, [history, historyFilter]);

  return (
    <View style={{ gap: 14 }}>
      {/* 1. FROSTED SECURITY POSTURE CONSOLE CARD */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: glassSurface, borderColor: glassBorder },
        ]}
      >
        <View
          pointerEvents="none"
          style={[
            styles.topSheen,
            { backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.95)' },
          ]}
        />

        <View style={styles.heroHeaderRow}>
          <View
            style={[
              styles.heroIconBox,
              {
                backgroundColor: isDark ? 'rgba(2, 132, 199, 0.2)' : '#e0f2fe',
                borderColor: isDark ? 'rgba(56, 189, 248, 0.35)' : '#bae6fd',
              },
            ]}
          >
            <Text style={{ fontSize: 20 }}>🛡️</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
              <Text style={[styles.heroTitle, { color: inkPrimary }]}>
                Active Sessions & Security
              </Text>
              <View style={styles.liveCountPill}>
                <View style={styles.liveGreenDot} />
                <Text style={styles.liveCountText}>{sessions.length} LIVE</Text>
              </View>
            </View>
            <Text style={[styles.heroSub, { color: inkMuted }]}>
              Real-time GPS telemetry, active devices & audited login timeline.
            </Text>
          </View>
        </View>

        {/* 3 Frosted KPI Pills */}
        <View style={styles.kpiRow}>
          <View style={[styles.kpiTile, { backgroundColor: glassSoft, borderColor: hairline }]}>
            <Text style={[styles.kpiVal, { color: inkPrimary }]}>{sessions.length}</Text>
            <Text style={[styles.kpiLabel, { color: inkMuted }]}>Active Devices</Text>
          </View>
          <View style={[styles.kpiTile, { backgroundColor: glassSoft, borderColor: hairline }]}>
            <Text style={[styles.kpiVal, { color: hasCurrentGps ? '#16a34a' : '#f59e0b' }]}>
              {hasCurrentGps ? 'GPS ✓' : 'IP Only'}
            </Text>
            <Text style={[styles.kpiLabel, { color: inkMuted }]}>Telemetry Lock</Text>
          </View>
          <View style={[styles.kpiTile, { backgroundColor: glassSoft, borderColor: hairline }]}>
            <Text style={[styles.kpiVal, { color: '#0284c7' }]}>{history.length}</Text>
            <Text style={[styles.kpiLabel, { color: inkMuted }]}>Audit Events</Text>
          </View>
        </View>

        {/* Quick Toolbar Actions */}
        <View style={styles.toolbarRow}>
          <TouchableOpacity
            onPress={onRefreshSessions}
            activeOpacity={0.75}
            style={[styles.toolBtn, { backgroundColor: glassSoft, borderColor: hairline }]}
          >
            <Text style={[styles.toolBtnText, { color: inkPrimary }]}>
              {loadingSessions ? '↻ Syncing...' : '↻ Refresh'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onToggleMaskIp}
            activeOpacity={0.75}
            style={[styles.toolBtn, { backgroundColor: glassSoft, borderColor: hairline }]}
          >
            <Text style={[styles.toolBtnText, { color: inkPrimary }]}>
              {showMaskedIp ? '👁️ Unmask IP' : '🔒 Mask IP'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onSignOutCurrent}
            activeOpacity={0.75}
            style={[
              styles.toolBtn,
              {
                backgroundColor: isDark ? 'rgba(220, 38, 38, 0.16)' : '#fef2f2',
                borderColor: isDark ? 'rgba(248, 113, 113, 0.4)' : '#fecaca',
              },
            ]}
          >
            <Text style={[styles.toolBtnText, { color: isDark ? '#fca5a5' : '#dc2626' }]}>
              ⏻ Sign Out
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. CURRENT ACTIVE SESSION HERO CARD */}
      {loadingSessions && sessions.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: glassSurface, borderColor: glassBorder }]}>
          <ActivityIndicator size="small" color={theme.primary} />
          <Text style={[styles.emptyCardText, { color: inkMuted }]}>
            Loading live session telemetry...
          </Text>
        </View>
      ) : currentSession ? (
        <View
          style={[
            styles.currentCard,
            {
              backgroundColor: glassSurface,
              borderColor: isDark ? 'rgba(74, 222, 128, 0.4)' : '#86efac',
            },
          ]}
        >
          <View
            pointerEvents="none"
            style={[
              styles.topSheen,
              { backgroundColor: isDark ? 'rgba(74, 222, 128, 0.25)' : 'rgba(255,255,255,0.95)' },
            ]}
          />

          {/* Header Row */}
          <View style={styles.currentHeaderRow}>
            <View
              style={[
                styles.deviceCrest,
                {
                  backgroundColor: isDark ? 'rgba(22, 163, 74, 0.18)' : '#dcfce7',
                  borderColor: isDark ? 'rgba(74, 222, 128, 0.4)' : '#86efac',
                },
              ]}
            >
              <Text style={{ fontSize: 22 }}>{currentSession.device_icon || '📱'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={[styles.deviceTitle, { color: inkPrimary }]} numberOfLines={1}>
                  {cleanDeviceName(currentSession.device_name)}
                </Text>
                <View style={styles.currentPill}>
                  <Text style={styles.currentPillText}>THIS DEVICE</Text>
                </View>
              </View>
              <Text style={[styles.deviceSubtitle, { color: inkMuted }]} numberOfLines={1}>
                {currentSession.browser || 'Ashirwad Mobile App'} •{' '}
                {currentSession.operating_system || 'iOS'}
              </Text>
            </View>
            <View
              style={[
                styles.activeAgePill,
                { backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#f0fdf4' },
              ]}
            >
              <Text style={styles.activeAgeText}>
                ● {formatActivityTime(currentSession.last_activity_at || currentSession.created_at)}
              </Text>
            </View>
          </View>

          {/* Interactive Map Preview Banner */}
          <TouchableOpacity
            onPress={() => onOpenMap(currentSession)}
            activeOpacity={0.85}
            style={[
              styles.mapPreviewStrip,
              {
                backgroundColor: isDark ? 'rgba(30, 58, 138, 0.26)' : '#eff6ff',
                borderColor: isDark ? 'rgba(96, 165, 250, 0.35)' : '#bfdbfe',
              },
            ]}
          >
            <View
              style={[
                styles.mapPinCircle,
                { backgroundColor: isDark ? 'rgba(37, 99, 235, 0.3)' : '#dbeafe' },
              ]}
            >
              <Text style={{ fontSize: 18 }}>🗺️</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={[styles.mapStripTitle, { color: inkPrimary }]}
                numberOfLines={1}
              >
                {currentLocLabel}
              </Text>
              <Text
                style={[
                  styles.mapStripCoords,
                  { color: isDark ? '#93c5fd' : '#2563eb' },
                ]}
                numberOfLines={1}
              >
                {hasCurrentGps
                  ? `GPS: ${Number(currentSession.latitude).toFixed(4)}° N, ${Number(
                      currentSession.longitude
                    ).toFixed(4)}° E • Tap to open Interactive Map`
                  : 'Tap to open Live Map & Sync Hardware GPS'}
              </Text>
            </View>
            <View style={styles.openMapChip}>
              <Text style={styles.openMapChipText}>Map ↗</Text>
            </View>
          </TouchableOpacity>

          {/* 2x2 Frosted Telemetry Tiles */}
          <View style={styles.grid2x2}>
            <View style={[styles.tile, { backgroundColor: glassSoft, borderColor: hairline }]}>
              <Text style={[styles.tileLabel, { color: inkMuted }]}>🌐 IP ADDRESS</Text>
              <Text style={[styles.tileVal, { color: inkPrimary }]} numberOfLines={1}>
                {maskIp(currentSession.ip_address)}
              </Text>
              <Text style={[styles.tileSub, { color: inkMuted }]} numberOfLines={1}>
                {currentSession.isp || 'Detected client IP'}
              </Text>
            </View>

            <View style={[styles.tile, { backgroundColor: glassSoft, borderColor: hairline }]}>
              <Text style={[styles.tileLabel, { color: inkMuted }]}>🕐 SIGNED IN</Text>
              <Text style={[styles.tileVal, { color: inkPrimary }]} numberOfLines={1}>
                {formatLoginDate(currentSession.created_at)}
              </Text>
              <Text style={[styles.tileSub, { color: inkMuted }]} numberOfLines={1}>
                {currentSession.timezone || 'Asia/Kolkata'}
              </Text>
            </View>

            <View style={[styles.tile, { backgroundColor: glassSoft, borderColor: hairline }]}>
              <Text style={[styles.tileLabel, { color: inkMuted }]}>📱 DEVICE MODEL</Text>
              <Text style={[styles.tileVal, { color: inkPrimary }]} numberOfLines={1}>
                {currentSession.device_model && currentSession.device_model !== 'Unavailable'
                  ? currentSession.device_model
                  : cleanDeviceName(currentSession.device_name)}
              </Text>
              <Text style={[styles.tileSub, { color: inkMuted }]} numberOfLines={1}>
                {currentSession.device_type || 'Mobile Phone'}
              </Text>
            </View>

            <View style={[styles.tile, { backgroundColor: glassSoft, borderColor: hairline }]}>
              <Text style={[styles.tileLabel, { color: inkMuted }]}>🔑 SESSION KEY</Text>
              <Text
                style={[
                  styles.tileVal,
                  {
                    color: inkPrimary,
                    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
                  },
                ]}
                numberOfLines={1}
              >
                ••••{String(currentSession.session_id || '').slice(-6).toUpperCase()}
              </Text>
              <Text style={[styles.tileSub, { color: '#16a34a' }]} numberOfLines={1}>
                Encrypted & Verified
              </Text>
            </View>
          </View>

          {/* Bottom Controls */}
          <View style={[styles.cardActionsRow, { borderTopColor: hairline }]}>
            <TouchableOpacity
              onPress={onToggleExpandedDetails}
              activeOpacity={0.75}
              style={[
                styles.actionPillBtn,
                {
                  backgroundColor: isDark ? 'rgba(37, 99, 235, 0.16)' : '#eff6ff',
                  borderColor: isDark ? 'rgba(96, 165, 250, 0.35)' : '#bfdbfe',
                },
              ]}
            >
              <Text style={[styles.actionPillText, { color: isDark ? '#93c5fd' : '#2563eb' }]}>
                {expandedDetails ? '▲ Hide Specs' : '▼ Device Specs'}
              </Text>
            </TouchableOpacity>

            {onSyncCurrentGps && (
              <TouchableOpacity
                onPress={onSyncCurrentGps}
                disabled={updatingLocation}
                activeOpacity={0.75}
                style={[
                  styles.actionPillBtn,
                  {
                    backgroundColor: isDark ? 'rgba(234, 88, 12, 0.16)' : '#fff7ed',
                    borderColor: isDark ? 'rgba(251, 146, 60, 0.35)' : '#fed7aa',
                  },
                ]}
              >
                <Text style={[styles.actionPillText, { color: isDark ? '#fdba74' : '#ea580c' }]}>
                  {updatingLocation ? 'Syncing...' : '🛰️ Sync GPS'}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => onOpenMap(currentSession)}
              activeOpacity={0.75}
              style={[
                styles.actionPillBtn,
                { backgroundColor: glassSoft, borderColor: hairline },
              ]}
            >
              <Text style={[styles.actionPillText, { color: inkPrimary }]}>🗺️ Map</Text>
            </TouchableOpacity>
          </View>

          {/* Expandable Diagnostics */}
          {expandedDetails && (
            <View
              style={[
                styles.expandedBox,
                { backgroundColor: glassSoft, borderColor: hairline },
              ]}
            >
              <View style={styles.diagRow}>
                <Text style={[styles.diagKey, { color: inkMuted }]}>Operating System</Text>
                <Text style={[styles.diagVal, { color: inkPrimary }]}>
                  {currentSession.operating_system || 'iOS'}
                </Text>
              </View>
              <View style={styles.diagRow}>
                <Text style={[styles.diagKey, { color: inkMuted }]}>Screen Resolution</Text>
                <Text style={[styles.diagVal, { color: inkPrimary }]}>
                  {currentSession.screen_resolution || 'Mobile Retina'}
                </Text>
              </View>
              <View style={styles.diagRow}>
                <Text style={[styles.diagKey, { color: inkMuted }]}>GPS Coordinates</Text>
                <Text style={[styles.diagVal, { color: inkPrimary }]}>
                  {hasCurrentGps
                    ? `${Number(currentSession.latitude).toFixed(5)}, ${Number(
                        currentSession.longitude
                      ).toFixed(5)}`
                    : 'Not captured'}
                </Text>
              </View>
              <View style={styles.diagRow}>
                <Text style={[styles.diagKey, { color: inkMuted }]}>Session Identifier</Text>
                <Text style={[styles.diagVal, { color: inkPrimary }]} numberOfLines={1}>
                  {currentSession.session_id}
                </Text>
              </View>
            </View>
          )}
        </View>
      ) : null}

      {/* 3. OTHER ACTIVE DEVICES CARD */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: glassSurface, borderColor: glassBorder },
        ]}
      >
        <View style={styles.subSectionHeader}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
              <Text style={[styles.subTitle, { color: inkPrimary }]}>Other Active Devices</Text>
              {otherSessions.length > 0 && (
                <View
                  style={[
                    styles.liveCountPill,
                    {
                      backgroundColor: isDark ? 'rgba(234, 88, 12, 0.18)' : '#fff7ed',
                      borderColor: isDark ? 'rgba(251, 146, 60, 0.4)' : '#fed7aa',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.liveCountText,
                      { color: isDark ? '#fdba74' : '#ea580c' },
                    ]}
                  >
                    {otherSessions.length} ACTIVE
                  </Text>
                </View>
              )}
            </View>
            <Text style={[styles.subDesc, { color: inkMuted }]}>
              Sessions logged in from other browsers or phones.
            </Text>
          </View>
          {otherSessions.length > 0 && (
            <TouchableOpacity
              onPress={onSignOutAllOthers}
              disabled={revokingAll}
              activeOpacity={0.8}
              style={styles.revokeAllBtn}
            >
              <Text style={styles.revokeAllText}>
                {revokingAll ? 'Signing out...' : 'Sign Out All'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {otherSessions.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: glassSoft, borderColor: hairline }]}>
            <Text style={[styles.emptyText, { color: inkMuted }]}>
              🛡️ No other active sessions detected. Only this device is logged in.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {otherSessions.map((oth) => (
              <View
                key={oth.session_id || oth.id}
                style={[styles.otherCard, { backgroundColor: glassSoft, borderColor: hairline }]}
              >
                <View style={styles.otherTopRow}>
                  <View
                    style={[
                      styles.otherIcon,
                      { backgroundColor: isDark ? '#0f172a' : '#ffffff', borderColor: hairline },
                    ]}
                  >
                    <Text style={{ fontSize: 18 }}>{oth.device_icon || '💻'}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.otherName, { color: inkPrimary }]} numberOfLines={1}>
                      {cleanDeviceName(oth.device_name)}
                    </Text>
                    <Text style={[styles.otherMeta, { color: inkMuted }]} numberOfLines={1}>
                      {oth.browser || 'Web'} • {oth.operating_system || 'OS'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => onSignOutOther(oth.session_id || oth.id!)}
                    disabled={revokingId === (oth.session_id || oth.id)}
                    style={styles.revokeOneBtn}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.revokeOneText}>
                      {revokingId === (oth.session_id || oth.id) ? '...' : 'Sign Out'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={[styles.otherFooterRow, { borderTopColor: hairline }]}>
                  <TouchableOpacity
                    onPress={() => onOpenMap(oth)}
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 }}
                  >
                    <Text style={{ fontSize: 11 }}>📍</Text>
                    <Text style={[styles.otherLocLink, { color: '#2563eb' }]} numberOfLines={1}>
                      {oth.location_label || 'View on Map'} • {maskIp(oth.ip_address)}
                    </Text>
                  </TouchableOpacity>
                  <Text style={styles.otherActiveTime}>
                    {formatActivityTime(oth.last_activity_at)}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* 4. LOGIN HISTORY & AUDIT TIMELINE CARD */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: glassSurface, borderColor: glassBorder },
        ]}
      >
        <View style={styles.subSectionHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.subTitle, { color: inkPrimary }]}>
              Login History & Security Log
            </Text>
            <Text style={[styles.subDesc, { color: inkMuted }]}>
              Tap any event location to inspect it on the interactive map
            </Text>
          </View>
        </View>

        {/* Filter Pills */}
        <View style={styles.filterRow}>
          {[
            { id: 'all' as const, label: `All (${history.length})` },
            {
              id: 'active' as const,
              label: `Active (${history.filter((e) => e.is_active && !e.logout_at && e.status !== 'Signed out').length})`,
            },
            {
              id: 'signed_out' as const,
              label: `Signed Out (${history.filter((e) => !(e.is_active && !e.logout_at && e.status !== 'Signed out')).length})`,
            },
          ].map((tab) => {
            const active = historyFilter === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                onPress={() => setHistoryFilter(tab.id)}
                activeOpacity={0.8}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? '#ea580c' : glassSoft,
                    borderColor: active ? '#ea580c' : hairline,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? '#ffffff' : inkMuted },
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {filteredHistory.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: glassSoft, borderColor: hairline }]}>
            <Text style={[styles.emptyText, { color: inkMuted }]}>
              No matching login events found.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {filteredHistory.slice(0, 12).map((evt) => {
              const isSessionActive = Boolean(
                evt.is_active && !evt.logout_at && evt.status !== 'Signed out'
              );
              const loginLoc = evt.location_label || 'Location unavailable';
              const logoutLoc = evt.logout_location || loginLoc;

              return (
                <View
                  key={evt.id || evt.session_id}
                  style={[
                    styles.historyCard,
                    {
                      backgroundColor: isSessionActive
                        ? isDark
                          ? 'rgba(20, 83, 45, 0.25)'
                          : '#f0fdf4'
                        : glassSoft,
                      borderColor: isSessionActive
                        ? isDark
                          ? 'rgba(74, 222, 128, 0.42)'
                          : '#86efac'
                        : hairline,
                    },
                  ]}
                >
                  <View style={styles.historyHeaderRow}>
                    <View
                      style={[
                        styles.historyIconBox,
                        {
                          backgroundColor: isSessionActive
                            ? isDark
                              ? 'rgba(34, 197, 94, 0.22)'
                              : '#dcfce7'
                            : isDark
                              ? '#1e293b'
                              : '#e2e8f0',
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 15 }}>
                        {evt.device_icon ||
                          (evt.device_type?.toLowerCase().includes('mobile') ? '📱' : '💻')}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.historyDevice, { color: inkPrimary }]} numberOfLines={1}>
                        {cleanDeviceName(evt.device_name || 'Mobile Device')} •{' '}
                        {evt.browser || 'Ashirwad App'}
                      </Text>
                      <Text style={[styles.historyOsIp, { color: inkMuted }]} numberOfLines={1}>
                        {evt.operating_system || 'iOS'} • IP: {maskIp(evt.ip_address)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        {
                          backgroundColor: isSessionActive
                            ? 'rgba(22, 163, 74, 0.16)'
                            : isDark
                              ? 'rgba(148, 163, 184, 0.16)'
                              : '#e2e8f0',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          { color: isSessionActive ? '#16a34a' : inkMuted },
                        ]}
                      >
                        {isSessionActive ? '● ACTIVE' : '⏻ SIGNED OUT'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.historyCols}>
                    <View
                      style={[
                        styles.historyMiniTile,
                        {
                          backgroundColor: isDark ? 'rgba(15, 23, 42, 0.72)' : '#ffffff',
                          borderColor: hairline,
                        },
                      ]}
                    >
                      <Text style={[styles.miniLabel, { color: '#16a34a' }]}>🟢 SIGNED IN</Text>
                      <Text style={[styles.miniTime, { color: inkPrimary }]}>
                        {formatLoginDate(evt.login_at)}
                      </Text>
                      <TouchableOpacity
                        onPress={() => onOpenMap(resolveMapTarget(evt))}
                        activeOpacity={0.75}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}
                      >
                        <Text style={{ fontSize: 10 }}>🗺️</Text>
                        <Text style={[styles.miniLoc, { color: '#2563eb' }]} numberOfLines={1}>
                          {loginLoc}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <View
                      style={[
                        styles.historyMiniTile,
                        {
                          backgroundColor: isDark ? 'rgba(15, 23, 42, 0.72)' : '#ffffff',
                          borderColor: hairline,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.miniLabel,
                          { color: isSessionActive ? '#2563eb' : '#ef4444' },
                        ]}
                      >
                        {isSessionActive ? '🛡️ SESSION STATE' : '🔴 SIGNED OUT'}
                      </Text>
                      <Text style={[styles.miniTime, { color: inkPrimary }]}>
                        {isSessionActive
                          ? 'In Progress'
                          : evt.logout_at
                            ? formatLoginDate(evt.logout_at)
                            : 'Closed'}
                      </Text>
                      <Text style={[styles.miniReason, { color: inkMuted }]} numberOfLines={1}>
                        {isSessionActive
                          ? logoutLoc
                          : evt.logout_reason || 'Logged out due to new login'}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: 22,
    borderWidth: 1.2,
    padding: 16,
    position: 'relative',
    overflow: 'hidden',
    shadowColor: '#8c7e6c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  topSheen: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1.4,
    borderRadius: 1,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 16.5,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  heroSub: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 2,
    fontWeight: '500',
  },
  liveCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    backgroundColor: 'rgba(22, 163, 74, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.4)',
  },
  liveGreenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16a34a',
  },
  liveCountText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#16a34a',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  kpiTile: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  kpiVal: {
    fontSize: 15,
    fontWeight: '900',
  },
  kpiLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    marginTop: 2,
  },
  toolbarRow: {
    flexDirection: 'row',
    gap: 8,
  },
  toolBtn: {
    flex: 1,
    paddingVertical: 8.5,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
  },

  emptyCard: {
    borderRadius: 20,
    borderWidth: 1.2,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  emptyCardText: {
    fontSize: 12.5,
    fontWeight: '600',
  },

  currentCard: {
    borderRadius: 22,
    borderWidth: 1.5,
    padding: 16,
    position: 'relative',
    overflow: 'hidden',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  currentHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  deviceCrest: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deviceTitle: {
    fontSize: 15,
    fontWeight: '900',
  },
  currentPill: {
    backgroundColor: '#16a34a',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  currentPillText: {
    color: '#ffffff',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  deviceSubtitle: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
  activeAgePill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  activeAgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#16a34a',
  },
  mapPreviewStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 15,
    borderWidth: 1.2,
    marginBottom: 12,
  },
  mapPinCircle: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapStripTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  mapStripCoords: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 1.5,
  },
  openMapChip: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  openMapChipText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  grid2x2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tile: {
    width: '48.7%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
  },
  tileLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  tileVal: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  tileSub: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },
  cardActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  actionPillBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 11,
    borderWidth: 1,
  },
  actionPillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  expandedBox: {
    marginTop: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 11,
    gap: 7,
  },
  diagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  diagKey: {
    fontSize: 11,
    fontWeight: '600',
  },
  diagVal: {
    fontSize: 11,
    fontWeight: '800',
    flexShrink: 1,
    textAlign: 'right',
  },

  sectionCard: {
    borderRadius: 22,
    borderWidth: 1.2,
    padding: 16,
    shadowColor: '#8c7e6c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  subSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  subTitle: {
    fontSize: 15,
    fontWeight: '900',
  },
  subDesc: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  revokeAllBtn: {
    backgroundColor: '#dc2626',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },
  revokeAllText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  emptyBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 17,
  },
  otherCard: {
    borderRadius: 15,
    borderWidth: 1,
    padding: 12,
    gap: 9,
  },
  otherTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  otherIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otherName: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  otherMeta: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  revokeOneBtn: {
    backgroundColor: 'rgba(220, 38, 38, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.35)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
  },
  revokeOneText: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '800',
  },
  otherFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  otherLocLink: {
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
  },
  otherActiveTime: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#16a34a',
  },

  filterRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  historyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  historyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  historyIconBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyDevice: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  historyOsIp: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 1,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  statusPillText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  historyCols: {
    flexDirection: 'row',
    gap: 8,
  },
  historyMiniTile: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 9,
  },
  miniLabel: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.3,
    marginBottom: 3,
  },
  miniTime: {
    fontSize: 11,
    fontWeight: '700',
  },
  miniLoc: {
    fontSize: 10.5,
    fontWeight: '700',
    flex: 1,
  },
  miniReason: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 4,
  },
});

