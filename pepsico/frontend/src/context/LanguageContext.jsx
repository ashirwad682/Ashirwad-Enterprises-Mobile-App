import React, { createContext, useContext, useState, useEffect } from 'react';
import { dashboardTranslations, getDashboardText } from '../lib/dashboardTranslations';

const LanguageContext = createContext();

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    try {
      return localStorage.getItem('app_language') || localStorage.getItem('user_language') || 'en';
    } catch {
      return 'en';
    }
  });

  const setLanguage = (newLang) => {
    const valid = newLang === 'hi' ? 'hi' : 'en';
    setLanguageState(valid);
    try {
      localStorage.setItem('app_language', valid);
      localStorage.setItem('user_language', valid);
      document.documentElement.setAttribute('lang', valid);
      window.dispatchEvent(new CustomEvent('language-updated', { detail: valid }));
    } catch (e) {
      console.warn('Could not save language to storage:', e);
    }
  };

  useEffect(() => {
    try {
      document.documentElement.setAttribute('lang', language);
    } catch (_) {}

    const handleExternalUpdate = (e) => {
      if (e?.detail && (e.detail === 'en' || e.detail === 'hi')) {
        setLanguageState(e.detail);
      } else {
        const stored = localStorage.getItem('app_language') || 'en';
        setLanguageState(stored);
      }
    };

    window.addEventListener('language-updated', handleExternalUpdate);
    window.addEventListener('storage', handleExternalUpdate);
    return () => {
      window.removeEventListener('language-updated', handleExternalUpdate);
      window.removeEventListener('storage', handleExternalUpdate);
    };
  }, [language]);

  const strings = getDashboardText(language);

  const t = (path, fallback = '') => {
    if (!path) return fallback;
    const parts = path.split('.');
    let current = strings;
    for (const part of parts) {
      if (current && typeof current === 'object' && part in current) {
        current = current[part];
      } else {
        return fallback || path;
      }
    }
    return typeof current === 'string' ? current : fallback || path;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, strings, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    const fallbackLang = typeof window !== 'undefined' ? (localStorage.getItem('app_language') || 'en') : 'en';
    const fallbackStrings = getDashboardText(fallbackLang);
    return {
      language: fallbackLang,
      setLanguage: () => {},
      strings: fallbackStrings,
      t: (path, fallback) => fallback || path
    };
  }
  return ctx;
}
