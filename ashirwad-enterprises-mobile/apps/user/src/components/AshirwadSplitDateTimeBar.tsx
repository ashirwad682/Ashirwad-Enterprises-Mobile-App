import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, Dimensions } from 'react-native';
import { useTheme } from '@ashirwad/theme';

interface SplitDateTimeBarProps {
  locationLabel?: string;
  onPressLogo?: () => void;
}

export const AshirwadSplitDateTimeBar: React.FC<SplitDateTimeBarProps> = ({
  locationLabel = 'Patna, Bihar, India',
  onPressLogo,
}) => {
  const { isDark } = useTheme();
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const monthShort = now.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  const dayName = now.toLocaleDateString('en-US', { weekday: 'long' });
  const formattedDate = now.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const formattedTime = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  return (
    <View style={styles.container}>
      {/* LEFT: Date with Flip Calendar Badge */}
      <View
        style={[
          styles.sidePill,
          {
            backgroundColor: isDark ? 'rgba(30, 41, 59, 0.75)' : 'rgba(255, 255, 255, 0.85)',
            borderColor: isDark ? 'rgba(51, 65, 85, 0.6)' : 'rgba(226, 232, 240, 0.9)',
          },
        ]}
      >
        <View style={styles.calendarBadge}>
          <View style={styles.calendarTopBar}>
            <Text style={styles.calendarMonthText}>{monthShort}</Text>
          </View>
          <Text style={styles.calendarDayText}>{now.getDate()}</Text>
        </View>

        <View style={styles.dateMetaColumn}>
          <Text style={[styles.dayNameText, { color: isDark ? '#94a3b8' : '#64748b' }]} numberOfLines={1}>
            {dayName}
          </Text>
          <Text style={[styles.dateText, { color: isDark ? '#f8fafc' : '#0f172a' }]} numberOfLines={1}>
            {formattedDate}
          </Text>
        </View>
      </View>

      {/* CENTER: Official Circular Brand Logo Emblem */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onPressLogo}
        style={styles.logoBadgeTouchable}
      >
        <View
          style={[
            styles.logoBadgeContainer,
            {
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
              borderColor: '#f97316',
              shadowColor: '#f97316',
            },
          ]}
        >
          <Image
            source={require('../../assets/ashirwad_icon.png')}
            style={styles.logoImage}
            resizeMode="cover"
          />
        </View>
      </TouchableOpacity>

      {/* RIGHT: Live Green Telemetry & Digital Clock */}
      <View
        style={[
          styles.sidePill,
          {
            backgroundColor: isDark ? 'rgba(30, 41, 59, 0.75)' : 'rgba(255, 255, 255, 0.85)',
            borderColor: isDark ? 'rgba(51, 65, 85, 0.6)' : 'rgba(226, 232, 240, 0.9)',
          },
        ]}
      >
        <View style={styles.timeMetaColumn}>
          <View style={styles.liveIndicatorRow}>
            <View style={styles.liveDot} />
            <Text style={styles.liveLabel}>LIVE</Text>
          </View>
          <Text style={[styles.timeText, { color: isDark ? '#f8fafc' : '#0f172a' }]} numberOfLines={1}>
            {formattedTime}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 16,
    paddingHorizontal: 2,
  },
  sidePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 9,
    borderRadius: 14,
    borderWidth: 1,
    minHeight: 46,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  calendarBadge: {
    width: 28,
    height: 30,
    borderRadius: 6,
    backgroundColor: '#ffffff',
    overflow: 'hidden',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginRight: 7,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  calendarTopBar: {
    width: '100%',
    height: 10,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarMonthText: {
    fontSize: 6.5,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 0.3,
  },
  calendarDayText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#0f172a',
    marginTop: 1,
  },
  dateMetaColumn: {
    flex: 1,
    justifyContent: 'center',
  },
  dayNameText: {
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  dateText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  logoBadgeTouchable: {
    marginHorizontal: 8,
  },
  logoBadgeContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
    overflow: 'hidden',
  },
  logoImage: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  timeMetaColumn: {
    flex: 1,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  liveIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#22c55e',
    marginRight: 4,
    shadowColor: '#22c55e',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 2,
  },
  liveLabel: {
    fontSize: 8.5,
    fontWeight: '900',
    color: '#16a34a',
    letterSpacing: 0.6,
  },
  timeText: {
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.2,
  },
});
