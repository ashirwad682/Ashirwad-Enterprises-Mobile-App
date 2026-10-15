import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  TextInput,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { OutlineBellIcon } from './OutlineBellIcon';

export interface AshirwadGlobalHeaderProps {
  onOpenSidebar?: () => void;
  onOpenNotifications?: () => void;
  unreadNotificationsCount?: number;
  companyName?: string;
  territory?: string;
  title?: string;
  subtitle?: string;
  titleAlign?: 'left' | 'center';
  rightActionText?: string;
  onRightAction?: () => void;
  rightActionDestructive?: boolean;
  showNotificationBell?: boolean;
  showSearchAndFilter?: boolean;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  onOpenFilter?: () => void;
  activeFilterCount?: number;
  searchPlaceholder?: string;
  onBack?: () => void;
  showBack?: boolean;
}

const HeaderSearchIcon: React.FC<{ size?: number; color: string }> = ({ size = 18, color }) => {
  const scale = size / 18;
  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
      <View
        style={{
          width: 11 * scale,
          height: 11 * scale,
          borderRadius: 5.5 * scale,
          borderWidth: 1.8 * scale,
          borderColor: color,
          marginTop: -2 * scale,
          marginLeft: -2 * scale,
        }}
      />
      <View
        style={{
          position: 'absolute',
          bottom: 2 * scale,
          right: 2 * scale,
          width: 5.5 * scale,
          height: 2 * scale,
          backgroundColor: color,
          borderRadius: 1 * scale,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
};

const HeaderFilterIcon: React.FC<{ size?: number; color: string }> = ({ size = 18, color }) => {
  const scale = size / 18;
  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
      {/* Top track + knob */}
      <View style={{ width: 14 * scale, height: 3.5 * scale, justifyContent: 'center', position: 'relative' }}>
        <View style={{ width: '100%', height: 1.5 * scale, backgroundColor: color, borderRadius: 1 }} />
        <View
          style={{
            position: 'absolute',
            left: 2 * scale,
            width: 4 * scale,
            height: 4 * scale,
            borderRadius: 2 * scale,
            backgroundColor: color,
          }}
        />
      </View>
      {/* Middle track + knob */}
      <View style={{ width: 14 * scale, height: 3.5 * scale, justifyContent: 'center', position: 'relative', marginVertical: 2 * scale }}>
        <View style={{ width: '100%', height: 1.5 * scale, backgroundColor: color, borderRadius: 1 }} />
        <View
          style={{
            position: 'absolute',
            right: 2 * scale,
            width: 4 * scale,
            height: 4 * scale,
            borderRadius: 2 * scale,
            backgroundColor: color,
          }}
        />
      </View>
      {/* Bottom track + knob */}
      <View style={{ width: 14 * scale, height: 3.5 * scale, justifyContent: 'center', position: 'relative' }}>
        <View style={{ width: '100%', height: 1.5 * scale, backgroundColor: color, borderRadius: 1 }} />
        <View
          style={{
            position: 'absolute',
            left: 6 * scale,
            width: 4 * scale,
            height: 4 * scale,
            borderRadius: 2 * scale,
            backgroundColor: color,
          }}
        />
      </View>
    </View>
  );
};

const TrashMiniIcon: React.FC<{ size?: number; color: string }> = ({ size = 12, color }) => {
  const scale = size / 12;
  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
      {/* Top Handle */}
      <View
        style={{
          width: 4 * scale,
          height: 1.2 * scale,
          borderTopLeftRadius: 1 * scale,
          borderTopRightRadius: 1 * scale,
          backgroundColor: color,
          marginBottom: 0.8 * scale,
        }}
      />
      {/* Lid Rim */}
      <View
        style={{
          width: 10 * scale,
          height: 1.3 * scale,
          borderRadius: 0.65 * scale,
          backgroundColor: color,
        }}
      />
      {/* Can Body */}
      <View
        style={{
          width: 8 * scale,
          height: 6.8 * scale,
          borderBottomLeftRadius: 2 * scale,
          borderBottomRightRadius: 2 * scale,
          borderWidth: 1.1 * scale,
          borderColor: color,
          borderTopWidth: 0,
          marginTop: 0.8 * scale,
          flexDirection: 'row',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 1.5 * scale,
        }}
      >
        <View style={{ width: 0.9 * scale, height: 3.5 * scale, backgroundColor: color, borderRadius: 0.45 }} />
        <View style={{ width: 0.9 * scale, height: 3.5 * scale, backgroundColor: color, borderRadius: 0.45 }} />
      </View>
    </View>
  );
};

export const AshirwadGlobalHeader: React.FC<AshirwadGlobalHeaderProps> = ({
  onOpenSidebar,
  onOpenNotifications,
  unreadNotificationsCount = 0,
  companyName = 'ASHIRWAD ENTERPRISES',
  territory = 'Bihar & Eastern Region',
  title,
  subtitle,
  titleAlign = 'center',
  rightActionText,
  onRightAction,
  rightActionDestructive = false,
  showNotificationBell = true,
  showSearchAndFilter = false,
  searchQuery = '',
  onSearchChange,
  onOpenFilter,
  activeFilterCount = 0,
  searchPlaceholder = 'Search snacks, beverages, chips...',
  onBack,
  showBack = false,
}) => {
  const { isDark } = useTheme();
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);

  // Automatically collapse expanded search if navigated away from Products / Orders
  useEffect(() => {
    if (!showSearchAndFilter) {
      setIsSearchExpanded(false);
    }
  }, [showSearchAndFilter]);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: isDark
            ? 'rgba(15, 23, 42, 0.65)'
            : 'rgba(255, 255, 255, 0.62)',
          borderBottomColor: isDark
            ? 'rgba(255, 255, 255, 0.16)'
            : 'rgba(255, 255, 255, 0.88)',
        },
      ]}
    >
      {/* Top Specular Glare Reflection Highlight */}
      <View
        style={[
          styles.topSpecularStreak,
          {
            backgroundColor: isDark
              ? 'rgba(255, 255, 255, 0.22)'
              : 'rgba(255, 255, 255, 0.95)',
          },
        ]}
      />

      {/* Inset Sub-surface Frosted Light Rim */}
      <View
        style={[
          styles.innerGlassBevel,
          {
            borderColor: isDark
              ? 'rgba(255, 255, 255, 0.08)'
              : 'rgba(255, 255, 255, 0.70)',
          },
        ]}
      />

      {/* EXPANDED SEARCH VIEW (When search is active on Product or Order page) */}
      {showSearchAndFilter && isSearchExpanded ? (
        <View style={styles.contentRow}>
          {/* Back/Collapse Search Button */}
          <TouchableOpacity
            style={[
              styles.glassIconButton,
              {
                backgroundColor: isDark
                  ? 'rgba(30, 41, 59, 0.60)'
                  : 'rgba(255, 255, 255, 0.68)',
                borderColor: isDark
                  ? 'rgba(255, 255, 255, 0.28)'
                  : 'rgba(255, 255, 255, 0.95)',
              },
            ]}
            onPress={() => setIsSearchExpanded(false)}
            activeOpacity={0.7}
            accessibilityLabel="Close Search"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <View style={styles.buttonSpecularStreak} />
            <Text style={{ fontSize: 20, color: isDark ? '#f8fafc' : '#0f172a', fontWeight: '600', lineHeight: 22 }}>
              ←
            </Text>
          </TouchableOpacity>

          {/* Interactive Frosted Search Input Box */}
          <View
            style={[
              styles.searchBarContainer,
              {
                backgroundColor: isDark
                  ? 'rgba(30, 41, 59, 0.75)'
                  : 'rgba(255, 255, 255, 0.85)',
                borderColor: isDark
                  ? 'rgba(255, 255, 255, 0.25)'
                  : 'rgba(0, 0, 0, 0.12)',
              },
            ]}
          >
            <View style={styles.searchIconPrefix}>
              <HeaderSearchIcon size={16} color={isDark ? '#94a3b8' : '#64748b'} />
            </View>
            <TextInput
              style={[
                styles.searchTextInput,
                { color: isDark ? '#ffffff' : '#0f172a' },
              ]}
              placeholder={searchPlaceholder}
              placeholderTextColor={isDark ? '#94a3b8' : '#64748b'}
              value={searchQuery}
              onChangeText={onSearchChange}
              autoFocus={true}
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => onSearchChange?.('')}
                style={styles.searchClearBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <View style={[styles.clearCircle, { backgroundColor: isDark ? '#475569' : '#cbd5e1' }]}>
                  <Text style={styles.clearCrossText}>✕</Text>
                </View>
              </TouchableOpacity>
            )}
          </View>

          {/* Filter Button in Search Bar */}
          <TouchableOpacity
            style={[
              styles.glassIconButton,
              activeFilterCount > 0 && {
                borderColor: '#f0641c',
                backgroundColor: isDark ? 'rgba(240, 100, 28, 0.25)' : 'rgba(254, 215, 170, 0.50)',
              },
              {
                backgroundColor: activeFilterCount > 0
                  ? (isDark ? 'rgba(240, 100, 28, 0.25)' : 'rgba(254, 215, 170, 0.50)')
                  : (isDark ? 'rgba(30, 41, 59, 0.60)' : 'rgba(255, 255, 255, 0.68)'),
                borderColor: activeFilterCount > 0
                  ? '#f0641c'
                  : (isDark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.95)'),
              },
            ]}
            onPress={onOpenFilter}
            activeOpacity={0.7}
            accessibilityLabel="Filter Products"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <View style={styles.buttonSpecularStreak} />
            <HeaderFilterIcon
              size={18}
              color={activeFilterCount > 0 ? '#f0641c' : (isDark ? '#f8fafc' : '#0f172a')}
            />
            {activeFilterCount > 0 && (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      ) : (
        /* STANDARD GLOBAL HEADER VIEW */
        <View style={styles.contentRow}>
          {/* Left Drawer / Back Button (Frosted Crystal Glass Squircle) */}
          <TouchableOpacity
            style={[
              styles.glassIconButton,
              {
                backgroundColor: isDark
                  ? 'rgba(30, 41, 59, 0.60)'
                  : 'rgba(255, 255, 255, 0.68)',
                borderColor: isDark
                  ? 'rgba(255, 255, 255, 0.28)'
                  : 'rgba(255, 255, 255, 0.95)',
              },
            ]}
            onPress={showBack && onBack ? onBack : onOpenSidebar}
            activeOpacity={0.7}
            delayPressIn={0}
            accessibilityLabel={showBack ? 'Go Back' : 'Open Navigation Menu'}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            {/* Specular button top glare */}
            <View style={styles.buttonSpecularStreak} />
            
            {showBack && onBack ? (
              <View style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 24, color: isDark ? '#f8fafc' : '#0f172a', fontWeight: '700', marginTop: -3, marginLeft: -1 }}>
                  ‹
                </Text>
              </View>
            ) : (
              <View style={styles.hamburgerBox}>
                <View
                  style={[
                    styles.hamburgerBar,
                    { width: 17, backgroundColor: isDark ? '#f8fafc' : '#0f172a' },
                  ]}
                />
                <View
                  style={[
                    styles.hamburgerBar,
                    { width: 13, backgroundColor: isDark ? '#f8fafc' : '#0f172a' },
                  ]}
                />
                <View
                  style={[
                    styles.hamburgerBar,
                    { width: 15, backgroundColor: isDark ? '#f8fafc' : '#0f172a' },
                  ]}
                />
              </View>
            )}
          </TouchableOpacity>

          {/* Center Brand Identity or Specific Page Title */}
          <View
            style={[
              styles.centerCol,
              titleAlign === 'left' && styles.centerColLeft,
            ]}
          >
            {title ? (
              <View
                style={[
                  styles.titleCenterBox,
                  titleAlign === 'left' && styles.titleLeftBox,
                ]}
              >
                <Text
                  style={[
                    styles.pageTitleHeading,
                    { color: isDark ? '#ffffff' : '#0f172a' },
                    showSearchAndFilter && { fontSize: 15, letterSpacing: -0.2 },
                    titleAlign === 'left' && { textAlign: 'left' },
                  ]}
                  numberOfLines={1}
                >
                  {title}
                </Text>
                {subtitle ? (
                  <Text
                    style={[
                      styles.pageSubtitleHeading,
                      { color: isDark ? '#94a3b8' : '#64748b' },
                      showSearchAndFilter && { fontSize: 10.5, marginTop: 1 },
                      titleAlign === 'left' && { textAlign: 'left' },
                    ]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {subtitle}
                  </Text>
                ) : null}
              </View>
            ) : (
              <>
                <Text
                  style={[
                    styles.companyTitle,
                    { color: isDark ? '#ffffff' : '#0f172a' },
                    showSearchAndFilter && { fontSize: 13.5, letterSpacing: 0.4 },
                  ]}
                  numberOfLines={1}
                >
                  {companyName}
                </Text>

                {/* Micro-Pill Tag with Jewel Aura */}
                <View
                  style={[
                    styles.authorizedPill,
                    {
                      backgroundColor: isDark
                        ? 'rgba(234, 88, 12, 0.18)'
                        : 'rgba(254, 215, 170, 0.40)',
                      borderColor: isDark
                        ? 'rgba(234, 88, 12, 0.48)'
                        : 'rgba(251, 146, 60, 0.55)',
                    },
                  ]}
                >
                  <View style={styles.pulsingDot} />
                  <Text style={styles.authorizedText}>
                    {showSearchAndFilter ? 'AUTHORIZED' : 'AUTHORIZED DISTRIBUTOR'}
                  </Text>
                </View>

                {/* Location Line */}
                <Text
                  style={[
                    styles.territoryText,
                    { color: isDark ? '#94a3b8' : '#64748b' },
                    territory.toLowerCase().includes('checkout') && {
                      fontWeight: '700',
                      letterSpacing: 0.4,
                      color: isDark ? '#fb923c' : '#ea580c',
                    },
                  ]}
                  numberOfLines={1}
                >
                  {territory.startsWith('📍') || territory.startsWith('👑') || territory.toLowerCase().includes('checkout')
                    ? territory
                    : `📍 ${territory}`}
                </Text>
              </>
            )}
          </View>

          {/* Right Action Buttons */}
          <View style={styles.rightActionsRow}>
            {/* Custom Right Action (e.g., Clear All button for Cart) */}
            {rightActionText && onRightAction ? (
              <TouchableOpacity
                style={[
                  styles.glassActionBtn,
                  {
                    backgroundColor: rightActionDestructive
                      ? (isDark ? 'rgba(239, 68, 68, 0.16)' : 'rgba(254, 242, 242, 0.94)')
                      : (isDark ? 'rgba(30, 41, 59, 0.60)' : 'rgba(255, 255, 255, 0.68)'),
                    borderColor: rightActionDestructive
                      ? (isDark ? 'rgba(239, 68, 68, 0.38)' : 'rgba(252, 165, 165, 0.70)')
                      : (isDark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.95)'),
                  },
                ]}
                onPress={onRightAction}
                activeOpacity={0.7}
                accessibilityLabel={rightActionText}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <View
                  style={[
                    styles.buttonSpecularStreak,
                    {
                      backgroundColor: rightActionDestructive
                        ? (isDark ? 'rgba(248, 113, 113, 0.35)' : 'rgba(255, 255, 255, 0.90)')
                        : (isDark ? 'rgba(255, 255, 255, 0.45)' : 'rgba(255, 255, 255, 0.90)'),
                    },
                  ]}
                />
                <View style={styles.actionBtnInnerRow}>
                  {rightActionDestructive && (
                    <TrashMiniIcon
                      size={12}
                      color={isDark ? '#f87171' : '#ef4444'}
                    />
                  )}
                  <Text
                    style={[
                      styles.actionBtnText,
                      {
                        color: rightActionDestructive
                          ? (isDark ? '#f87171' : '#ef4444')
                          : (isDark ? '#f8fafc' : '#0f172a'),
                      },
                    ]}
                  >
                    {rightActionText}
                  </Text>
                </View>
              </TouchableOpacity>
            ) : null}

            {/* Search Icon & Filter Icon - VISIBLE ONLY FOR PRODUCT PAGE */}
            {showSearchAndFilter && (
              <>
                {/* Search Toggle Button */}
                <TouchableOpacity
                  style={[
                    styles.glassIconButtonSmall,
                    {
                      backgroundColor: searchQuery.length > 0
                        ? (isDark ? 'rgba(240, 100, 28, 0.22)' : 'rgba(254, 215, 170, 0.45)')
                        : (isDark ? 'rgba(30, 41, 59, 0.60)' : 'rgba(255, 255, 255, 0.68)'),
                      borderColor: searchQuery.length > 0
                        ? '#f0641c'
                        : (isDark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.95)'),
                    },
                  ]}
                  onPress={() => setIsSearchExpanded(true)}
                  activeOpacity={0.7}
                  delayPressIn={0}
                  accessibilityLabel="Search Products"
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                >
                  <View style={styles.buttonSpecularStreak} />
                  <HeaderSearchIcon
                    size={17}
                    color={searchQuery.length > 0 ? '#f0641c' : (isDark ? '#f8fafc' : '#0f172a')}
                  />
                  {searchQuery.length > 0 && (
                    <View style={styles.activeQueryDot} />
                  )}
                </TouchableOpacity>

                {/* Filter Modal Trigger Button */}
                <TouchableOpacity
                  style={[
                    styles.glassIconButtonSmall,
                    {
                      backgroundColor: activeFilterCount > 0
                        ? (isDark ? 'rgba(240, 100, 28, 0.22)' : 'rgba(254, 215, 170, 0.45)')
                        : (isDark ? 'rgba(30, 41, 59, 0.60)' : 'rgba(255, 255, 255, 0.68)'),
                      borderColor: activeFilterCount > 0
                        ? '#f0641c'
                        : (isDark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.95)'),
                    },
                  ]}
                  onPress={onOpenFilter}
                  activeOpacity={0.7}
                  delayPressIn={0}
                  accessibilityLabel="Filter Products"
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                >
                  <View style={styles.buttonSpecularStreak} />
                  <HeaderFilterIcon
                    size={17}
                    color={activeFilterCount > 0 ? '#f0641c' : (isDark ? '#f8fafc' : '#0f172a')}
                  />
                  {activeFilterCount > 0 && (
                    <View style={styles.filterBadge}>
                      <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              </>
            )}

            {/* Right Notification Bell Button (Frosted Crystal Glass Squircle) */}
            {showNotificationBell && (
              <TouchableOpacity
                style={[
                  showSearchAndFilter ? styles.glassIconButtonSmall : styles.glassIconButton,
                  {
                    backgroundColor: isDark
                      ? 'rgba(30, 41, 59, 0.60)'
                      : 'rgba(255, 255, 255, 0.68)',
                    borderColor: isDark
                      ? 'rgba(255, 255, 255, 0.28)'
                      : 'rgba(255, 255, 255, 0.95)',
                  },
                ]}
                onPress={onOpenNotifications}
                activeOpacity={0.7}
                delayPressIn={0}
                accessibilityLabel="Open Notifications"
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                {/* Specular button top glare */}
                <View style={styles.buttonSpecularStreak} />
                
                <OutlineBellIcon
                  size={showSearchAndFilter ? 19 : 21}
                  color={isDark ? '#f8fafc' : '#0f172a'}
                />
                
                {unreadNotificationsCount > 0 && (
                  <View
                    style={[
                      styles.badge,
                      {
                        borderColor: isDark ? '#0f172a' : '#ffffff',
                      },
                    ]}
                  >
                    <Text style={styles.badgeText}>
                      {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 14,
    paddingTop: Platform.OS === 'ios' ? 8 : 10,
    paddingBottom: 11,
    borderBottomWidth: 1.2,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
    zIndex: 20,
    position: 'relative',
    overflow: 'hidden',
  },
  topSpecularStreak: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 1.5,
    borderRadius: 1,
  },
  innerGlassBevel: {
    position: 'absolute',
    top: 1,
    left: 1,
    right: 1,
    bottom: 1,
    borderTopWidth: 1,
    borderLeftWidth: 0.5,
    borderRightWidth: 0.5,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2,
  },
  glassIconButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
    position: 'relative',
    overflow: 'hidden',
  },
  glassIconButtonSmall: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
    position: 'relative',
    overflow: 'hidden',
  },
  rightActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  buttonSpecularStreak: {
    position: 'absolute',
    top: 1.5,
    left: 6,
    right: 6,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.90)',
    borderRadius: 0.5,
  },
  hamburgerBox: {
    height: 14,
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  hamburgerBar: {
    height: 2,
    borderRadius: 1,
  },
  centerCol: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    flex: 1,
  },
  centerColLeft: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingLeft: 10,
    flex: 1,
  },
  titleCenterBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  titleLeftBox: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingVertical: 1,
  },
  pageTitleHeading: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  pageSubtitleHeading: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.1,
    marginTop: 1.5,
  },
  glassActionBtn: {
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
    elevation: 2,
    position: 'relative',
    overflow: 'hidden',
  },
  actionBtnInnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5.5,
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  companyTitle: {
    fontSize: 14.5,
    fontWeight: '900',
    letterSpacing: 0.7,
    textAlign: 'center',
  },
  authorizedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 2.2,
    borderRadius: 11,
    borderWidth: 1,
    marginTop: 2.5,
    gap: 5,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
  },
  pulsingDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#ea580c',
  },
  authorizedText: {
    color: '#ea580c',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  territoryText: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 2.5,
    textAlign: 'center',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#ef4444',
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900',
    textAlign: 'center',
  },
  filterBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: '#f0641c',
    borderWidth: 1.5,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2.5,
  },
  filterBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900',
    textAlign: 'center',
  },
  activeQueryDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#f0641c',
  },
  searchBarContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 42,
    marginHorizontal: 8,
    borderRadius: 13,
    borderWidth: 1.2,
    paddingHorizontal: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  searchIconPrefix: {
    marginRight: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchTextInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
    paddingVertical: 0,
    height: '100%',
  },
  searchClearBtn: {
    marginLeft: 6,
    padding: 2,
  },
  clearCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearCrossText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#ffffff',
  },
});

