import React, { useMemo, useRef, useEffect, useCallback } from 'react';
import {
  View,
  StyleSheet,
  Platform,
  Image,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { HD_VIDEO_BASE64, HD_POSTER_BASE64 } from '../assets/brandVideoData';

export interface AshirwadVideoBackgroundProps {
  /** Whether the parent screen is currently visible/active (resumes playback cleanly). */
  isActive?: boolean;
  /** Optional custom CSS linear-gradient scrim over the video for text legibility. */
  scrimGradient?: string;
}

const DEFAULT_SCRIM_GRADIENT = `linear-gradient(
  180deg,
  rgba(5, 9, 20, 0.55) 0%,
  rgba(5, 9, 20, 0.16) 24%,
  rgba(5, 9, 20, 0.10) 50%,
  rgba(5, 9, 20, 0.38) 72%,
  rgba(5, 9, 20, 0.88) 100%
)`;

export const AshirwadVideoBackground: React.FC<AshirwadVideoBackgroundProps> = ({
  isActive = true,
  scrimGradient = DEFAULT_SCRIM_GRADIENT,
}) => {
  const webViewRef = useRef<WebView>(null);

  const resumePlayback = useCallback(() => {
    if (webViewRef.current) {
      webViewRef.current.injectJavaScript(
        'var v = document.getElementById("brandVideo"); if (v && v.paused) { v.play().catch(function(){}); }; true;'
      );
    }
  }, []);

  // Resume playback whenever parent screen becomes active
  useEffect(() => {
    if (isActive) {
      resumePlayback();
    }
  }, [isActive, resumePlayback]);

  // Native bundled asset resolver URI for Ashirwad_mobile_video.mp4
  const resolvedMobileVideoUri = useMemo(() => {
    try {
      const asset = require('../../assets/Ashirwad_mobile_video.mp4');
      const resolved = Image.resolveAssetSource(asset);
      return resolved ? resolved.uri : '';
    } catch {
      return '';
    }
  }, []);

  // Bundled Ashirwad_mobile_video.mp4 (offline embedded MP4 first for instant zero-latency start, native asset fallback)
  const orderedVideoSources = useMemo(() => {
    const raw = [
      `data:video/mp4;base64,${HD_VIDEO_BASE64}`,
      resolvedMobileVideoUri,
    ];
    return Array.from(new Set(raw.filter(Boolean)));
  }, [resolvedMobileVideoUri]);

  const videoHtml = useMemo(() => {
    const safeSourcesJson = JSON.stringify(orderedVideoSources);
    const offlinePoster = `data:image/jpeg;base64,${HD_POSTER_BASE64}`;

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
    .poster-underlay {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center center;
      z-index: 1;
      transition: opacity 0.35s ease-out;
    }
    video {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center center;
      background: transparent;
      image-rendering: -webkit-optimize-contrast;
      image-rendering: high-quality;
      z-index: 2;
    }
    video::-webkit-media-controls,
    video::-webkit-media-controls-panel,
    video::-webkit-media-controls-play-button,
    video::-webkit-media-controls-start-playback-button {
      display: none !important;
      -webkit-appearance: none !important;
      opacity: 0 !important;
    }
    .scrim {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: ${scrimGradient};
      pointer-events: none;
      z-index: 3;
    }
  </style>
</head>
<body>
  <div class="video-container">
    <img
      id="posterUnderlay"
      class="poster-underlay"
      src="${offlinePoster}"
      alt="Ashirwad Enterprises"
    />
    <video
      id="brandVideo"
      autoplay
      loop
      muted
      playsinline
      webkit-playsinline
      preload="auto"
      disablePictureInPicture
      x5-video-player-type="h5"
      x5-video-player-fullscreen="true"
    ></video>
    <div class="scrim"></div>
  </div>
  <script>
    (function() {
      var sources = ${safeSourcesJson};
      var v = document.getElementById('brandVideo');
      var posterEl = document.getElementById('posterUnderlay');
      if (!v || !sources || !sources.length) return;

      v.muted = true;
      v.defaultMuted = true;
      v.setAttribute('muted', '');
      v.setAttribute('playsinline', '');
      v.setAttribute('webkit-playsinline', '');
      v.loop = true;

      var srcIndex = 0;
      var stallTimer = null;
      var startedPlaying = false;

      function forcePlay() {
        if (v && v.paused) {
          var p = v.play();
          if (p !== undefined) {
            p.catch(function() {});
          }
        }
      }

      function tryNextSource() {
        if (srcIndex + 1 < sources.length) {
          srcIndex += 1;
          loadSource(srcIndex);
        }
      }

      function loadSource(idx) {
        if (stallTimer) clearTimeout(stallTimer);
        startedPlaying = false;
        v.src = sources[idx];
        try { v.load(); } catch (_) {}
        forcePlay();

        if (idx < sources.length - 1) {
          stallTimer = setTimeout(function() {
            if (!startedPlaying && v.readyState < 2) {
              tryNextSource();
            }
          }, 4500);
        }
      }

      v.addEventListener('error', function() {
        tryNextSource();
      });

      v.addEventListener('playing', function() {
        startedPlaying = true;
        if (stallTimer) clearTimeout(stallTimer);
        if (posterEl) posterEl.style.opacity = '0';
      });

      v.addEventListener('loadeddata', function() {
        forcePlay();
      });

      v.addEventListener('ended', function() {
        v.currentTime = 0;
        forcePlay();
      });

      v.addEventListener('timeupdate', function() {
        if (v.currentTime > 0.08 && posterEl && posterEl.style.opacity !== '0') {
          startedPlaying = true;
          posterEl.style.opacity = '0';
        }
        if (v.duration && v.currentTime >= (v.duration - 0.25)) {
          v.currentTime = 0;
          forcePlay();
        }
      });

      v.addEventListener('pause', function() {
        setTimeout(forcePlay, 80);
      });

      document.addEventListener('touchstart', function() {
        forcePlay();
      }, { once: true });

      loadSource(0);
      setInterval(forcePlay, 1200);
    })();
  </script>
</body>
</html>`;
  }, [orderedVideoSources, scrimGradient]);

  return (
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
            src={resolvedMobileVideoUri || `data:video/mp4;base64,${HD_VIDEO_BASE64}`}
          />
          <View
            style={{
              ...StyleSheet.absoluteFillObject,
              backgroundColor: 'rgba(5, 9, 20, 0.45)',
            }}
          />
        </View>
      ) : (
        <WebView
          ref={webViewRef as any}
          originWhitelist={['*']}
          source={{
            html: videoHtml,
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
  );
};

const styles = StyleSheet.create({
  webView: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
