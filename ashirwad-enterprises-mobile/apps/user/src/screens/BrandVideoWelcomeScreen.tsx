import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Image,
  Platform,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AshirwadVideoBackground } from '../components/AshirwadVideoBackground';
import { AshirwadFestiveLogo } from '../components/AshirwadFestiveLogo';
import { useResponsiveLayout, useAndroidSystemInsets } from '../utils/responsive';

const EXECUTIVE_WELCOME_SCRIM =
  'linear-gradient(180deg, rgba(7,10,20,0.52) 0%, rgba(7,10,20,0.06) 26%, rgba(7,10,20,0.08) 54%, rgba(7,10,20,0.88) 100%)';

interface BrandVideoWelcomeScreenProps {
  onSelectLogin: () => void;
  onSelectRegister: () => void;
  isActive?: boolean;
}

export const BrandVideoWelcomeScreen: React.FC<BrandVideoWelcomeScreenProps> = ({
  onSelectLogin,
  onSelectRegister,
  isActive = true,
}) => {
  const responsive = useResponsiveLayout();
  const androidInsets = useAndroidSystemInsets();
  const isAndroid = Platform.OS === 'android';
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 520,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 520,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      <AshirwadVideoBackground
        isActive={isActive}
        scrimGradient={EXECUTIVE_WELCOME_SCRIM}
      />

      <SafeAreaView
        style={[
          styles.safeArea,
          { paddingHorizontal: responsive.isSmallPhone ? 16 : 22 },
          isAndroid && {
            paddingTop: Math.max(36, androidInsets.top + 8),
            paddingBottom: Math.max(20, androidInsets.bottom + 12),
          },
        ]}
      >
        {/* Sleek Top Brand Bar */}
        <Animated.View style={[styles.topBar, { opacity: fadeAnim }]}>
          <View style={styles.brandBadge}>
            <View style={styles.logoFrame}>
              <AshirwadFestiveLogo size={30} shape="circle" backgroundColor="#FFFFFF" />
            </View>
            <View>
              <Text style={styles.brandName}>ASHIRWAD</Text>
              <Text style={styles.brandSub}>ENTERPRISES</Text>
            </View>
          </View>

          <View style={styles.portalPill}>
            <View style={styles.portalDot} />
            <Text style={styles.portalText}>B2B PORTAL</Text>
          </View>
        </Animated.View>

        {/* Open Center Stage for Looping Brand Video */}
        <View style={styles.videoSpacer} pointerEvents="none" />

        {/* Frosted Liquid-Glass Bottom Card */}
        <Animated.View
          style={[
            styles.bottomWrap,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
              maxWidth: responsive.isTablet ? 440 : 400,
            },
          ]}
        >
          <View
            style={[
              styles.glassDockCard,
              {
                paddingHorizontal: responsive.isSmallPhone ? 18 : 22,
                paddingVertical: responsive.isSmallPhone ? 18 : 22,
              },
            ]}
          >
            <View style={styles.cardSpecularTop} />
            <View style={styles.accentBar} />

            <Text
              style={[
                styles.title,
                { fontSize: responsive.ms(24) },
              ]}
            >
              Ashirwad Connect
            </Text>
            <Text
              style={[
                styles.subtitle,
                { fontSize: responsive.ms(12.5) },
              ]}
            >
              Authorized B2B Wholesale & Express Dispatch
            </Text>

            <View style={styles.actionsColumn}>
              <TouchableOpacity
                activeOpacity={0.86}
                onPress={onSelectLogin}
                style={styles.primaryButton}
                accessibilityRole="button"
                accessibilityLabel="Sign In"
              >
                <Text style={styles.primaryButtonText}>Sign In</Text>
                <View style={styles.arrowChip}>
                  <Text style={styles.primaryButtonArrow}>→</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.82}
                onPress={onSelectRegister}
                style={styles.secondaryButton}
                accessibilityRole="button"
                accessibilityLabel="Create Account"
              >
                <Text style={styles.secondaryButtonText}>Create Account</Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.copyrightText}>
            © {new Date().getFullYear()} Ashirwad Enterprises. All rights reserved.
          </Text>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#070A14',
  },
  safeArea: {
    flex: 1,
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'android' ? 40 : 12,
    paddingBottom: Platform.OS === 'ios' ? 18 : 22,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(9, 14, 26, 0.48)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 999,
    paddingVertical: 5,
    paddingLeft: 6,
    paddingRight: 14,
  },
  logoFrame: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  brandLogo: {
    width: 24,
    height: 24,
  },
  brandName: {
    fontSize: 12,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 1.3,
    lineHeight: 14,
  },
  brandSub: {
    fontSize: 8,
    fontWeight: '700',
    color: '#FDBA74',
    letterSpacing: 1.6,
    lineHeight: 10,
  },
  portalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(9, 14, 26, 0.48)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  portalDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FF671F',
  },
  portalText: {
    fontSize: 10,
    fontWeight: '800',
    color: 'rgba(255, 255, 255, 0.9)',
    letterSpacing: 0.9,
  },
  videoSpacer: {
    flex: 1,
  },
  bottomWrap: {
    width: '100%',
    alignSelf: 'center',
    alignItems: 'center',
    gap: 12,
  },
  glassDockCard: {
    width: '100%',
    backgroundColor: 'rgba(9, 14, 26, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.20)',
    borderRadius: 28,
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.36,
    shadowRadius: 24,
    elevation: 10,
  },
  cardSpecularTop: {
    position: 'absolute',
    top: 0,
    left: 28,
    right: 28,
    height: 1.2,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
  accentBar: {
    width: 28,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#FF671F',
    marginBottom: 10,
  },
  title: {
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  subtitle: {
    fontWeight: '600',
    color: 'rgba(226, 232, 240, 0.78)',
    letterSpacing: 0.2,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  actionsColumn: {
    width: '80%',
    maxWidth: 254,
    gap: 8,
  },
  primaryButton: {
    height: 43,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 5,
  },
  primaryButtonText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 0.2,
  },
  arrowChip: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FF671F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonArrow: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  secondaryButton: {
    height: 39,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  copyrightText: {
    fontSize: 10.5,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.56)',
    textAlign: 'center',
    letterSpacing: 0.2,
  },
});
