import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Platform,
  Image,
  Animated,
} from 'react-native';

const useWindowDimensions: () => { width: number; height: number } =
  (require('react-native') as any).useWindowDimensions || (() => Dimensions.get('window'));
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadFestiveLogo } from './AshirwadFestiveLogo';
import { getAndroidFloatingNavBottom, useAndroidSystemInsets } from '../utils/responsive';

export type NavTab = 'Home' | 'Products' | 'Cart' | 'Orders' | 'Profile';

interface GlassmorphicBottomNavProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  cartCount?: number;
  profilePhotoUrl?: string | null;
  onOpenAiAssistant?: () => void;
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface TabIconProps {
  isActive: boolean;
  isDark?: boolean;
}

// ─── 1. Home Icon: Clean Minimalist Modern House ───
const SimpleHomeIcon: React.FC<TabIconProps> = ({ isActive, isDark }) => {
  const color = isActive ? (isDark ? '#ffffff' : '#0f172a') : (isDark ? '#94a3b8' : '#64748b');

  return (
    <View style={iconStyles.frame}>
      {/* 90° Precision Roof Peak */}
      <View
        style={[
          iconStyles.homeRoof,
          {
            borderColor: color,
            backgroundColor: isActive ? color : 'transparent',
          },
        ]}
      />
      {/* House Body Base */}
      <View
        style={[
          iconStyles.homeBase,
          {
            borderColor: color,
            backgroundColor: isActive ? color : 'transparent',
          },
        ]}
      >
        {/* Arched Doorway */}
        <View
          style={[
            iconStyles.homeDoor,
            {
              backgroundColor: isActive
                ? (isDark ? '#0f172a' : '#ffffff')
                : color,
            },
          ]}
        />
      </View>
    </View>
  );
};

// ─── 2. Products Icon: Minimalist 4-Tile Category Grid ───
const SimpleProductsIcon: React.FC<TabIconProps> = ({ isActive, isDark }) => {
  const color = isActive ? (isDark ? '#ffffff' : '#0f172a') : (isDark ? '#94a3b8' : '#64748b');

  return (
    <View style={iconStyles.gridContainer}>
      <View style={iconStyles.gridRow}>
        <View
          style={[
            iconStyles.gridTile,
            {
              borderColor: color,
              backgroundColor: isActive ? color : 'transparent',
            },
          ]}
        />
        <View
          style={[
            iconStyles.gridTile,
            {
              borderColor: color,
              backgroundColor: isActive ? color : 'transparent',
            },
          ]}
        />
      </View>
      <View style={iconStyles.gridRow}>
        <View
          style={[
            iconStyles.gridTile,
            {
              borderColor: color,
              backgroundColor: isActive ? color : 'transparent',
            },
          ]}
        />
        <View
          style={[
            iconStyles.gridTile,
            {
              borderColor: color,
              backgroundColor: isActive ? color : 'transparent',
            },
          ]}
        />
      </View>
    </View>
  );
};

// ─── 3. Center AI Assistant Circular Medallion ───
const CenterAiMedallion: React.FC<{ onPress?: () => void }> = ({ onPress }) => {
  const bounceAnim = useRef(new Animated.Value(1)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 1500,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1.0,
          duration: 1500,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  const handlePressIn = () => {
    Animated.spring(bounceAnim, {
      toValue: 1.15,
      friction: 4,
      tension: 100,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(bounceAnim, {
      toValue: 1.0,
      friction: 4,
      tension: 100,
      useNativeDriver: true,
    }).start();
  };

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      delayPressIn={0}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onPress}
      style={centerAiStyles.wrapper}
      accessibilityLabel="Open Ashirwad AI Assistant"
    >
      <Animated.View style={{ transform: [{ scale: bounceAnim }] }}>
        {/* Outer Two-Tone Ring (Left Blue, Right Orange) */}
        <View style={centerAiStyles.splitOuterRing}>
          <View style={centerAiStyles.ringHalfLeft} />
          <View style={centerAiStyles.ringHalfRight} />

          {/* Inner White Disc with Festive-Aware Locked Logo */}
          <View style={centerAiStyles.innerWhiteDisc}>
            <AshirwadFestiveLogo size={26} shape="circle" backgroundColor="#ffffff" />
          </View>
        </View>
      </Animated.View>

      {/* Subtle Breathing Aura */}
      <Animated.View
        style={[
          centerAiStyles.glowAura,
          { transform: [{ scale: pulseAnim }] },
        ]}
      />
    </TouchableOpacity>
  );
};

// ─── 4. Cart Icon: Professional Modern Shopping Cart Trolley ───
const SimpleCartIcon: React.FC<TabIconProps> = ({ isActive, isDark }) => {
  const color = isActive ? (isDark ? '#ffffff' : '#0f172a') : (isDark ? '#94a3b8' : '#64748b');
  const accentDetail = isActive ? (isDark ? '#0f172a' : '#ffffff') : color;

  return (
    <View style={iconStyles.frame}>
      <View style={cartIconStyles.container}>
        {/* Rear Push Handle Bar */}
        <View style={[cartIconStyles.handleBar, { backgroundColor: color }]} />

        {/* Diagonal Cart Strut */}
        <View style={[cartIconStyles.handleStem, { backgroundColor: color }]} />

        {/* Cart Wire Basket */}
        <View
          style={[
            cartIconStyles.basket,
            {
              borderColor: color,
              backgroundColor: isActive ? color : 'transparent',
            },
          ]}
        >
          {/* Basket Mesh Detail Line */}
          <View
            style={[
              cartIconStyles.basketWireH,
              { backgroundColor: accentDetail },
            ]}
          />
        </View>

        {/* Undercarriage Axle */}
        <View style={[cartIconStyles.undercarriage, { backgroundColor: color }]} />

        {/* Left Wheel */}
        <View style={[cartIconStyles.wheel, cartIconStyles.wheelLeft, { backgroundColor: color }]}>
          <View style={[cartIconStyles.wheelDot, { backgroundColor: isDark ? '#0f172a' : '#ffffff' }]} />
        </View>

        {/* Right Wheel */}
        <View style={[cartIconStyles.wheel, cartIconStyles.wheelRight, { backgroundColor: color }]}>
          <View style={[cartIconStyles.wheelDot, { backgroundColor: isDark ? '#0f172a' : '#ffffff' }]} />
        </View>
      </View>
    </View>
  );
};

// ─── 5. Orders Icon: Clean Minimalist Document with Detail Lines ───
const SimpleOrdersIcon: React.FC<TabIconProps> = ({ isActive, isDark }) => {
  const color = isActive ? (isDark ? '#ffffff' : '#0f172a') : (isDark ? '#94a3b8' : '#64748b');
  const lineBg = isActive ? (isDark ? '#0f172a' : '#ffffff') : color;

  return (
    <View style={iconStyles.frame}>
      <View
        style={[
          iconStyles.orderDoc,
          {
            borderColor: color,
            backgroundColor: isActive ? color : 'transparent',
          },
        ]}
      >
        <View style={[iconStyles.orderDocLine, { width: 10, backgroundColor: lineBg }]} />
        <View style={[iconStyles.orderDocLine, { width: 10, backgroundColor: lineBg, marginTop: 2.5 }]} />
        <View style={[iconStyles.orderDocLine, { width: 6, backgroundColor: lineBg, marginTop: 2.5 }]} />
      </View>
    </View>
  );
};

// ─── 6. Profile Icon: Displays User Profile Photo or Minimalist Profile Silhouette ───
const UserProfileAvatarIcon: React.FC<{ profilePhotoUrl?: string | null; isActive: boolean; isDark?: boolean }> = ({
  profilePhotoUrl,
  isActive,
  isDark,
}) => {
  const color = isActive ? (isDark ? '#ffffff' : '#0f172a') : (isDark ? '#94a3b8' : '#64748b');

  if (profilePhotoUrl) {
    return (
      <View style={avatarIconStyles.wrapper}>
        <View
          style={[
            avatarIconStyles.photoRing,
            {
              borderColor: isActive ? (isDark ? '#ffffff' : '#0f172a') : '#cbd5e1',
              borderWidth: isActive ? 2 : 1.5,
            },
          ]}
        >
          <Image
            source={{ uri: profilePhotoUrl }}
            style={avatarIconStyles.photoImg}
            resizeMode="cover"
          />
        </View>
      </View>
    );
  }

  return (
    <View style={avatarIconStyles.wrapper}>
      <View
        style={[
          avatarIconStyles.silhouetteCircle,
          {
            borderColor: color,
            backgroundColor: isActive ? color : 'transparent',
          },
        ]}
      >
        <View
          style={[
            avatarIconStyles.silhouetteHead,
            {
              borderColor: isActive ? (isDark ? '#0f172a' : '#ffffff') : color,
              backgroundColor: isActive ? (isDark ? '#0f172a' : '#ffffff') : 'transparent',
            },
          ]}
        />
        <View
          style={[
            avatarIconStyles.silhouetteShoulders,
            {
              borderColor: isActive ? (isDark ? '#0f172a' : '#ffffff') : color,
              backgroundColor: isActive ? (isDark ? '#0f172a' : '#ffffff') : 'transparent',
            },
          ]}
        />
      </View>
    </View>
  );
};

// ─── Animated Tab Item Component ───
const AnimatedNavTab: React.FC<{
  isActive: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  badgeCount?: number;
  podWidth?: number;
  podHeight?: number;
  renderIcon: (active: boolean) => React.ReactNode;
}> = ({ isActive, onPress, accessibilityLabel, badgeCount = 0, podWidth, podHeight, renderIcon }) => {
  const scaleAnim = useRef(new Animated.Value(isActive ? 1.08 : 0.92)).current;
  const opacityAnim = useRef(new Animated.Value(isActive ? 1.0 : 0.8)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: isActive ? 1.08 : 0.92,
        friction: 6,
        tension: 100,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: isActive ? 1.0 : 0.8,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();
  }, [isActive]);

  const responsivePodSize =
    podWidth && podHeight ? { width: podWidth, height: podHeight } : undefined;

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      delayPressIn={0}
      onPress={onPress}
      style={[
        styles.tabTouchCell,
        isActive ? styles.activeSquircleCapsule : styles.inactiveIconWrapper,
        responsivePodSize,
      ]}
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View
        style={[
          styles.animatedIconBox,
          {
            transform: [{ scale: scaleAnim }],
            opacity: opacityAnim,
          },
        ]}
      >
        {renderIcon(isActive)}
      </Animated.View>

      {Boolean(badgeCount > 0) && (
        <View style={styles.cartBadgeBubble}>
          <Text style={styles.cartBadgeBubbleText}>
            {badgeCount > 99 ? '99+' : badgeCount}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

// ─── Main Glassmorphic Bottom Navigation Component ───
export const GlassmorphicBottomNav: React.FC<GlassmorphicBottomNavProps> = ({
  currentTab,
  onSelectTab,
  cartCount = 0,
  profilePhotoUrl,
  onOpenAiAssistant,
}) => {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const effectivePhoto = profilePhotoUrl || user?.profile_photo_url;
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const androidInsets = useAndroidSystemInsets();
  const isAndroid = Platform.OS === 'android';
  const isLandscape = windowWidth > windowHeight;
  const bottomOffset = isAndroid
    ? getAndroidFloatingNavBottom(androidInsets.bottom, isLandscape)
    : isLandscape
      ? 10
      : 24;
  const pillWidth = Math.min(windowWidth - (isAndroid && windowWidth < 360 ? 16 : 24), 430);
  const compactAndroidPod = isAndroid && windowWidth < 370;
  const podWidth = compactAndroidPod ? Math.min(48, Math.floor((pillWidth - 20) / 6)) : undefined;
  const podHeight = compactAndroidPod ? 44 : undefined;

  return (
    <View style={[styles.floatingWrapper, { bottom: bottomOffset }]} pointerEvents="box-none">
      {/* ─── Ultra-Sleek White Frosted Glass Capsule Pill ─── */}
      <View
        style={[
          styles.pillContainer,
          {
            width: pillWidth,
            backgroundColor: isDark ? 'rgba(30, 41, 59, 0.85)' : 'rgba(255, 255, 255, 0.84)',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.95)',
          },
        ]}
      >
        {/* Top Specular Glare Reflection Highlight Streak */}
        <View style={styles.glassReflectionStreak} />

        {/* Inset Sub-surface Light Refraction Rim */}
        <View
          style={[
            styles.innerGlassBevelRing,
            {
              borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.70)',
            },
          ]}
        />

        {/* 6 Icons: Home, Product, [Center AI Medallion], Cart, Orders, Profile */}
        <View style={styles.tabIconsRow}>
          {/* 1. Home */}
          <AnimatedNavTab
            isActive={currentTab === 'Home'}
            onPress={() => onSelectTab('Home')}
            accessibilityLabel="Home"
            podWidth={podWidth}
            podHeight={podHeight}
            renderIcon={(active) => <SimpleHomeIcon isActive={active} isDark={isDark} />}
          />

          {/* 2. Product */}
          <AnimatedNavTab
            isActive={currentTab === 'Products'}
            onPress={() => onSelectTab('Products')}
            accessibilityLabel="Product"
            podWidth={podWidth}
            podHeight={podHeight}
            renderIcon={(active) => <SimpleProductsIcon isActive={active} isDark={isDark} />}
          />

          {/* 3. Center AI Medallion */}
          <View style={[styles.centerMedallionCell, compactAndroidPod && { width: 42, height: 42 }]}>
            <CenterAiMedallion onPress={onOpenAiAssistant} />
          </View>

          {/* 4. Cart */}
          <AnimatedNavTab
            isActive={currentTab === 'Cart'}
            onPress={() => onSelectTab('Cart')}
            accessibilityLabel="Cart"
            badgeCount={cartCount}
            podWidth={podWidth}
            podHeight={podHeight}
            renderIcon={(active) => <SimpleCartIcon isActive={active} isDark={isDark} />}
          />

          {/* 5. Orders */}
          <AnimatedNavTab
            isActive={currentTab === 'Orders'}
            onPress={() => onSelectTab('Orders')}
            accessibilityLabel="Orders"
            podWidth={podWidth}
            podHeight={podHeight}
            renderIcon={(active) => <SimpleOrdersIcon isActive={active} isDark={isDark} />}
          />

          {/* 6. Profile with User Photo */}
          <AnimatedNavTab
            isActive={currentTab === 'Profile'}
            onPress={() => onSelectTab('Profile')}
            accessibilityLabel="Profile"
            podWidth={podWidth}
            podHeight={podHeight}
            renderIcon={(active) => (
              <UserProfileAvatarIcon profilePhotoUrl={effectivePhoto} isActive={active} isDark={isDark} />
            )}
          />
        </View>
      </View>
    </View>
  );
};

// ─── Precision Minimalist Icon Styles ───
const iconStyles = StyleSheet.create({
  frame: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  // Home
  homeRoof: {
    width: 15,
    height: 15,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    transform: [{ rotate: '45deg' }],
    position: 'absolute',
    top: 4,
    borderTopLeftRadius: 2,
  },
  homeBase: {
    width: 17,
    height: 12,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    position: 'absolute',
    bottom: 3.5,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  homeDoor: {
    width: 5,
    height: 6,
    borderTopLeftRadius: 2.5,
    borderTopRightRadius: 2.5,
  },
  // Products (4-Tile Category Grid)
  gridContainer: {
    width: 22,
    height: 22,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  gridRow: {
    flexDirection: 'row',
    width: 22,
    justifyContent: 'space-between',
  },
  gridTile: {
    width: 9.5,
    height: 9.5,
    borderRadius: 2.8,
    borderWidth: 1.8,
  },
  // Orders (Clean Document)
  orderDoc: {
    width: 17,
    height: 21,
    borderRadius: 3.5,
    borderWidth: 1.8,
    paddingHorizontal: 2.5,
    paddingTop: 4,
    alignItems: 'flex-start',
  },
  orderDocLine: {
    height: 1.8,
    borderRadius: 1,
  },
});

// ─── Professional Cart Trolley Icon Styles ───
const cartIconStyles = StyleSheet.create({
  container: {
    width: 24,
    height: 24,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleBar: {
    position: 'absolute',
    top: 2.8,
    left: 0.5,
    width: 4.5,
    height: 2,
    borderRadius: 1,
  },
  handleStem: {
    position: 'absolute',
    top: 3.8,
    left: 3.5,
    width: 2,
    height: 11,
    borderRadius: 1,
    transform: [{ rotate: '-24deg' }],
  },
  basket: {
    position: 'absolute',
    top: 4.5,
    left: 6.2,
    width: 16.5,
    height: 10.5,
    borderWidth: 1.8,
    borderTopRightRadius: 3,
    borderBottomLeftRadius: 3.5,
    borderBottomRightRadius: 2,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  basketWireH: {
    height: 1.2,
    width: '100%',
    borderRadius: 0.6,
    opacity: 0.6,
  },
  undercarriage: {
    position: 'absolute',
    top: 15.8,
    left: 8,
    width: 12.5,
    height: 1.8,
    borderRadius: 1,
  },
  wheel: {
    position: 'absolute',
    top: 17.5,
    width: 4.8,
    height: 4.8,
    borderRadius: 2.4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelLeft: {
    left: 7.5,
  },
  wheelRight: {
    left: 15.5,
  },
  wheelDot: {
    width: 1.4,
    height: 1.4,
    borderRadius: 0.7,
  },
});

const avatarIconStyles = StyleSheet.create({
  wrapper: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoRing: {
    width: 30,
    height: 30,
    borderRadius: 15,
    overflow: 'hidden',
    backgroundColor: '#cbd5e1',
  },
  photoImg: {
    width: '100%',
    height: '100%',
    borderRadius: 15,
  },
  silhouetteCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'hidden',
    paddingBottom: 0,
  },
  silhouetteHead: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    borderWidth: 1.5,
    marginBottom: 1,
  },
  silhouetteShoulders: {
    width: 14,
    height: 6,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    borderWidth: 1.5,
    borderBottomWidth: 0,
  },
});

// ─── Center AI Medallion Styles ───
const centerAiStyles = StyleSheet.create({
  wrapper: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  splitOuterRing: {
    width: 32,
    height: 32,
    borderRadius: 16,
    position: 'relative',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#dc2626',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  ringHalfLeft: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: '50%',
    backgroundColor: '#1e3a8a', // Ashirwad Emblem Navy Blue
  },
  ringHalfRight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: '50%',
    backgroundColor: '#dc2626', // Ashirwad Emblem Crimson Red
  },
  innerWhiteDisc: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    padding: 1,
  },
  logoImage: {
    width: 21,
    height: 21,
  },
  glowAura: {
    position: 'absolute',
    top: -2,
    bottom: -2,
    left: -2,
    right: -2,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(234, 88, 12, 0.28)',
  },
});

// ─── Main Glassmorphic Container & Pod Styles ───
const styles = StyleSheet.create({
  floatingWrapper: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 24 : 56,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  pillContainer: {
    maxWidth: 430,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 22,
    elevation: 12,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  glassReflectionStreak: {
    position: 'absolute',
    top: 0,
    left: 28,
    right: 28,
    height: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.98)',
    borderRadius: 1,
  },
  innerGlassBevelRing: {
    position: 'absolute',
    top: 1,
    left: 1,
    right: 1,
    bottom: 1,
    borderRadius: 31,
    borderWidth: 1,
  },
  tabIconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
  },
  tabTouchCell: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  animatedIconBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerMedallionCell: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    width: 46,
    height: 46,
  },
  activeSquircleCapsule: {
    width: 52,
    height: 48,
    borderRadius: 20,
    backgroundColor: '#ffffff', // Crisp pearl white squircle pod
    borderWidth: 1.2,
    borderColor: 'rgba(226, 232, 240, 0.90)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  inactiveIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  cartBadgeBubble: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: '#ef4444',
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#ffffff',
    elevation: 5,
  },
  cartBadgeBubbleText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900',
  },
});
