import React, { createContext, useContext, useState, useEffect } from 'react';
import { AppState } from 'react-native';
import {
  FestivalThemePalette,
  getActiveFestivalTheme,
  syncFestivalAppIcon,
} from '../services/festivalIconService';

const FestivalThemeContext = createContext<FestivalThemePalette>(getActiveFestivalTheme());

export const FestivalThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<FestivalThemePalette>(() => getActiveFestivalTheme());

  useEffect(() => {
    const sync = () => {
      setTheme(getActiveFestivalTheme());
      syncFestivalAppIcon().catch(() => {});
    };
    sync();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => sub.remove();
  }, []);

  return (
    <FestivalThemeContext.Provider value={theme}>
      {children}
    </FestivalThemeContext.Provider>
  );
};

export function useFestivalTheme(): FestivalThemePalette {
  return useContext(FestivalThemeContext);
}
