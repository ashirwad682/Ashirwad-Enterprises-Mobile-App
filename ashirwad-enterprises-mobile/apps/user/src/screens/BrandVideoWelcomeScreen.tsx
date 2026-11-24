import React, { useMemo, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Platform,
  SafeAreaView,
  Image,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { HD_VIDEO_BASE64, HD_POSTER_BASE64 } from '../assets/brandVideoData';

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
  const webViewRef = useRef<WebView>(null);

  // Resume or maintain continuous video playback when screen becomes active
  useEffect(() => {
    if (isActive && webViewRef.current) {
      webViewRef.current.injectJavaScript(
        'var v = document.getElementById("brandVideo"); if (v && v.paused) { v.play().catch(function(){}); }; true;'
      );
    }
  }, [isActive]);

  // Resolve native asset source via React Native bundler
  const resolvedHdUri = useMemo(() => {
    try {
      const asset = require('../../assets/Ashirwad_Enterprises_GuruNanak_Janti.mp4');
      const resolved = Image.resolveAssetSource(asset);
      return resolved ? resolved.uri : '';
    } catch {
      return '';
    }
  }, []);

  // Construct optimized, zero-timeout HTML with Full HD resolution and crisp rendering
  const videoHtml = useMemo(() => {
    const videoSources = [
      // 1. Guaranteed Full HD (1280x720) in-memory stream from Ashirwad_Enterprises_GuruNanak_Janti.mp4
      `data:video/mp4;base64,${HD_VIDEO_BASE64}`,
      // 2. Metro / local asset resolver URI
      resolvedHdUri,
      // 3. Local asset references
      'Ashirwad_Enterprises_GuruNanak_Janti.mp4',
      'file:///android_asset/Ashirwad_Enterprises_GuruNanak_Janti.mp4',
      'brand_video.mp4',
      'file:///android_asset/brand_video.mp4',
      '/Ashirwad_Enterprises_GuruNanak_Janti.mp4',
      '/brand_video.mp4',
    ].filter(Boolean);

    const sourcesTags = videoSources
      .map((url) => `<source src="${url}" type="video/mp4">`)
      .join('\n');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #050914;
      -webkit-font-smoothing: antialiased;
    }
    .video-container {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
    }
    /* Full HD Native Scaling: Pixel-perfect, zero-blur GPU rendering */
    video {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center center;
      background: #050914;
      image-rendering: -webkit-optimize-contrast;
      image-rendering: high-quality;
      filter: none;
      -webkit-filter: none;
      transform: none;
      will-change: auto;
    }
    /* Crystal-Clear Subtle Scrim: Keeps the Full HD video vibrant while ensuring text readability */
    .scrim {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: linear-gradient(
        180deg,
        rgba(5, 9, 20, 0.55) 0%,
        rgba(5, 9, 20, 0.16) 24%,
        rgba(5, 9, 20, 0.10) 50%,
        rgba(5, 9, 20, 0.38) 72%,
        rgba(5, 9, 20, 0.88) 100%
      );
      pointer-events: none;
      z-index: 2;
    }
  </style>
</head>
<body>
  <div class="video-container">
    <video
      id="brandVideo"
      autoplay
      loop
      muted
      playsinline
      webkit-playsinline
      preload="auto"
      poster="data:image/jpeg;base64,${HD_POSTER_BASE64}"
      x5-video-player-type="h5"
      x5-video-player-fullscreen="true"
    >
      ${sourcesTags}
    </video>
    <div class="scrim"></div>
  </div>
  <script>
    (function() {
      var v = document.getElementById('brandVideo');
      if (!v) return;

      v.muted = true;
      v.defaultMuted = true;
      v.setAttribute('muted', '');
      v.setAttribute('playsinline', '');
      v.setAttribute('webkit-playsinline', '');
      v.loop = true;

      function forcePlay() {
        if (v && v.paused) {
          var p = v.play();
          if (p !== undefined) {
            p.catch(function() {});
          }
        }
      }

      // Initial instant play
      forcePlay();

      // Continuous loop handler: seamless restart on end
      v.addEventListener('ended', function() {
        v.currentTime = 0;
        forcePlay();
      });

      // Seamless loop anticipation: prevent freeze frame near end
      v.addEventListener('timeupdate', function() {
        if (v.duration && v.currentTime >= (v.duration - 0.25)) {
          v.currentTime = 0;
          forcePlay();
        }
      });

      // Guard against background auto-pausing
      v.addEventListener('pause', function() {
        setTimeout(forcePlay, 80);
      });

      // Unlock on initial touch if browser policies require user gesture
      document.addEventListener('touchstart', function() {
        forcePlay();
      }, { once: true });

      // Continuous playback heartbeat watcher
      setInterval(forcePlay, 1200);
    })();
  </script>
</body>
</html>`;
  }, [resolvedHdUri]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" translucent={true} backgroundColor="transparent" />

      {/* ── 1. Full-Screen Continuous Looping Full HD Video Background ── */}
      <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
        {Platform.OS === 'web' ? (
          <View style={{ flex: 1, position: 'relative' }}>
            <video
              autoPlay
              loop
              muted
              playsInline
              poster={`data:image/jpeg;base64,${HD_POSTER_BASE64}`}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
              }}
              src={`data:video/mp4;base64,${HD_VIDEO_BASE64}`}
            />
            <View
              style={{
                ...StyleSheet.absoluteFillObject,
                backgroundColor: 'rgba(5, 9, 20, 0.35)',
              }}
            />
          </View>
        ) : (
          <WebView
            ref={webViewRef as any}
            originWhitelist={['*']}
            source={{
              html: videoHtml,
              baseUrl: Platform.OS === 'android' ? 'file:///android_asset/' : 'about:blank',
            }}
            allowsInlineMediaPlayback={true}
            mediaPlaybackRequiresUserAction={false}
            allowFileAccess={true}
            allowFileAccessFromFileURLs={true}
            allowUniversalAccessFromFileURLs={true}
            androidHardwareAccelerationDisabled={false}
            mixedContentMode="always"
            javaScriptEnabled={true}
            domStorageEnabled={true}
            scrollEnabled={false}
            bounces={false}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            style={styles.webView}
          />
        )}
      </View>

      {/* ── 2. Foreground User Interface ── */}
      <SafeAreaView style={styles.safeArea}>
        {/* Top Brand Crest & Header */}
        <View style={styles.topSection}>
          {/* Brand Crest & B2B Verification Pill */}
          <View style={styles.brandCrestRow}>
            <View style={styles.brandIconWrapper}>
              <Image
                source={require('../../assets/ashirwad_icon.png')}
                style={styles.brandIconImg}
                resizeMode="cover"
              />
            </View>
            <View style={styles.badgeColumn}>
              <View style={styles.pillBadge}>
                <View style={styles.pulsingDot} />
                <Text style={styles.pillBadgeText}>AUTHORIZED B2B NETWORK</Text>
              </View>
              <Text style={styles.subRegionText}>📍 Bihar & Eastern Wholesale Region</Text>
            </View>
          </View>

          {/* Hero Typography */}
          <View style={styles.heroTitleBox}>
            <Text style={styles.heroTitleMain}>Ashirwad</Text>
            <Text style={styles.heroTitleAccent}>Wholesale</Text>
          </View>

          {/* Hero Subtitle Description */}
          <Text style={styles.heroSubtitle}>
            Empowering verified retail partners across Bihar with authentic FMCG carton inventory, direct distributor pricing, and express logistics.
          </Text>
        </View>

        {/* Bottom Actions Section (ALL 100% TRANSPARENT BUTTONS) */}
        <View style={styles.bottomSection}>
          {/* 1. Transparent Frosted Glass Login Button */}
          <TouchableOpacity
            style={styles.glassLoginBtn}
            onPress={onSelectLogin}
            activeOpacity={0.75}
            delayPressIn={0}
            accessibilityRole="button"
            accessibilityLabel="Login to account"
          >
            <View style={styles.specularShine} />
            <Text style={styles.glassLoginBtnText}>Login to Account</Text>
            <Text style={styles.btnArrow}>→</Text>
          </TouchableOpacity>

          {/* 2. Transparent Frosted Glass Get Started Button */}
          <TouchableOpacity
            style={styles.glassGetStartedBtn}
            onPress={onSelectRegister}
            activeOpacity={0.75}
            delayPressIn={0}
            accessibilityRole="button"
            accessibilityLabel="Get started and create partner account"
          >
            <View style={styles.specularShineSubtle} />
            <Text style={styles.glassGetStartedBtnText}>Get Started (New Retailer)</Text>
          </TouchableOpacity>

          {/* 3. Transparent Mini Register Pill */}
          <TouchableOpacity
            style={styles.registerPillLink}
            onPress={onSelectRegister}
            activeOpacity={0.7}
            hitSlop={{ top: 10, bottom: 10, left: 20, right: 20 }}
            accessibilityRole="button"
            accessibilityLabel="Register new partner store"
          >
            <Text style={styles.registerPillLinkText}>
              Don’t have an account? <Text style={styles.registerPillLinkBold}>Register</Text>
            </Text>
          </TouchableOpacity>

          {/* 4. Depot Support Hotline */}
          <View style={styles.supportFooterRow}>
            <Text style={styles.supportFooterText}>
              🏢 Patna Central Depot Desk • 24/7 B2B Logistics Support
            </Text>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#050914',
    position: 'relative',
  },
  webView: {
    flex: 1,
    backgroundColor: 'transparent',
  },

  safeArea: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
  },

  topSection: {
    paddingTop: Platform.OS === 'ios' ? 16 : 30,
  },
  brandCrestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  brandIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 180, 50, 0.45)',
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 3,
  },
  brandIconImg: {
    width: 44,
    height: 44,
  },
  badgeColumn: {
    flex: 1,
    gap: 3,
  },
  pillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderRadius: 999,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  pulsingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#f59e0b',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
  },
  pillBadgeText: {
    color: '#fed7aa',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  subRegionText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.72)',
    marginLeft: 2,
  },

  heroTitleBox: {
    marginBottom: 8,
  },
  heroTitleMain: {
    fontSize: 38,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: -0.6,
    lineHeight: 44,
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  heroTitleAccent: {
    fontSize: 38,
    fontWeight: '900',
    color: '#fed7aa',
    letterSpacing: -0.6,
    lineHeight: 44,
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  heroSubtitle: {
    fontSize: 13.5,
    lineHeight: 20.5,
    color: 'rgba(255, 255, 255, 0.90)',
    fontWeight: '500',
    marginBottom: 16,
    textShadowColor: 'rgba(0, 0, 0, 0.65)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },

  /* Bottom Actions Section */
  bottomSection: {
    paddingBottom: Platform.OS === 'ios' ? 14 : 24,
    gap: 10,
  },

  /* 1. Transparent Frosted Glass Login Button */
  glassLoginBtn: {
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
    position: 'relative',
    overflow: 'hidden',
  },
  specularShine: {
    position: 'absolute',
    top: 1.5,
    left: 20,
    right: 20,
    height: 1.5,
    backgroundColor: 'rgba(255, 255, 255, 0.65)',
    borderRadius: 1,
  },
  glassLoginBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  btnArrow: {
    color: '#fed7aa',
    fontSize: 16,
    fontWeight: '800',
  },

  /* 2. Transparent Frosted Glass Get Started Button */
  glassGetStartedBtn: {
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.30)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 3,
    position: 'relative',
    overflow: 'hidden',
  },
  specularShineSubtle: {
    position: 'absolute',
    top: 1.5,
    left: 20,
    right: 20,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.38)',
    borderRadius: 1,
  },
  glassGetStartedBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },

  /* 3. Transparent Mini Register Pill */
  registerPillLink: {
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 20,
    paddingVertical: 7,
    paddingHorizontal: 16,
    marginTop: 2,
  },
  registerPillLinkText: {
    color: 'rgba(255, 255, 255, 0.90)',
    fontSize: 12.5,
    fontWeight: '500',
  },
  registerPillLinkBold: {
    fontWeight: '800',
    color: '#fed7aa',
    textDecorationLine: 'underline',
  },

  /* 4. Support Footer */
  supportFooterRow: {
    alignItems: 'center',
    marginTop: 4,
  },
  supportFooterText: {
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.65)',
    letterSpacing: 0.3,
  },
});
