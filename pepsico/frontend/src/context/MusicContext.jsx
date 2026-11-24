import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

// Audio served from /public — no Vite import needed, avoids build errors
const welcomeAudio = '/welcome.mp3';
const dashboardAudio = '/dashboard.mp3';
// success.mp3 not available yet; reuse welcome as a pleasant fallback
const successAudio = '/welcome.mp3';

const MusicContext = createContext({ enabled: true, toggle: () => {} });
export const useMusic = () => useContext(MusicContext);

function determineTrack(pathname) {
  if (pathname === '/' || pathname === '/home') return { src: welcomeAudio, loop: true };
  if (/dashboard/.test(pathname)) return { src: dashboardAudio, loop: true };
  if (/checkout/.test(pathname)) return null;
  if (/success/.test(pathname)) return { src: successAudio, loop: false };
  return null;
}

function fadeOut(audio, duration = 500) {
  return new Promise((resolve) => {
    const startVol = audio.volume;
    const start = performance.now();
    const step = (now) => {
      const progress = Math.max(0, Math.min((now - start) / duration, 1));
      audio.volume = Math.max(0, Math.min(startVol * (1 - progress), 1));
      if (progress < 1) requestAnimationFrame(step);
      else { audio.pause(); audio.currentTime = 0; audio.volume = startVol; resolve(); }
    };
    requestAnimationFrame(step);
  });
}

function fadeIn(audio, targetVol = 0.4, duration = 500) {
  return new Promise((resolve) => {
    audio.volume = 0;
    audio.play().catch(() => {}); // ignore autoplay policy errors
    const start = performance.now();
    const step = (now) => {
      const progress = Math.max(0, Math.min((now - start) / duration, 1));
      audio.volume = Math.max(0, Math.min(targetVol * progress, 1));
      if (progress < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

export const MusicProvider = ({ children }) => {
  const location = useLocation();
  // Lazily create Audio element — avoids any eager resource fetch on mount
  const audioRef = useRef(null);
  const getAudio = () => {
    if (!audioRef.current) {
      const a = new Audio();
      a.preload = 'none'; // never prefetch audio files — they are up to 15MB
      audioRef.current = a;
    }
    return audioRef.current;
  };
  const [enabled, setEnabled] = useState(() => {
    try { const v = localStorage.getItem('musicEnabled'); return v === null ? true : v === 'true'; }
    catch { return true; }
  });
  const [hasInteraction, setHasInteraction] = useState(false);
  const currentTrackRef = useRef(null);

  useEffect(() => { try { localStorage.setItem('musicEnabled', enabled); } catch {} }, [enabled]);

  useEffect(() => {
    if (hasInteraction) return;
    const unlock = () => {
      setHasInteraction(true);
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('click', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [hasInteraction]);

  useEffect(() => {
    const desired = determineTrack(location.pathname);
    const audio = getAudio();

    if (!enabled || !hasInteraction) {
      if (!audio.paused) fadeOut(audio).then(() => { currentTrackRef.current = null; });
      return;
    }

    if (!desired) {
      if (!audio.paused) fadeOut(audio).then(() => { currentTrackRef.current = null; });
      return;
    }

    if (currentTrackRef.current && currentTrackRef.current.src === desired.src) {
      audio.loop = desired.loop;
      return;
    }

    const switchTrack = async () => {
      if (!audio.paused) await fadeOut(audio);
      audio.onerror = () => {
        if (!audio.src.endsWith('/welcome.mp3')) {
          audio.src = '/welcome.mp3';
          fadeIn(audio).catch(() => {});
        }
      };
      audio.src = desired.src;
      audio.preload = 'none'; // ensure it stays non-preloading until play is called
      audio.loop = desired.loop;
      await fadeIn(audio);
      currentTrackRef.current = desired;
    };
    switchTrack();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, enabled, hasInteraction]);

  const toggle = () => {
    setEnabled(prev => {
      const next = !prev;
      const audio = getAudio();
      if (!next && !audio.paused) { fadeOut(audio); }
      else if (next) { setHasInteraction(true); }
      return next;
    });
  };

  useEffect(() => {
    return () => { if (audioRef.current) audioRef.current.pause(); };
  }, []);

  return (
    <MusicContext.Provider value={{ enabled, toggle }}>
      {children}
    </MusicContext.Provider>
  );
};
