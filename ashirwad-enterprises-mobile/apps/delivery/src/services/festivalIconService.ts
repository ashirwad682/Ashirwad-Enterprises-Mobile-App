import { NativeModules, Platform } from 'react-native';
import { safeStore } from '@ashirwad/auth';

const APPLIED_ICON_KEY = 'ashirwad_go_applied_festival_icon_v12';

export type FestivalId =
  | 'new_year'
  | 'makar_sankranti'
  | 'republic_day'
  | 'holi'
  | 'independence_day'
  | 'raksha_bandhan'
  | 'ganesh_chaturthi'
  | 'dussehra'
  | 'diwali'
  | 'christmas';

export interface FestivalDefinition {
  id: FestivalId;
  name: string;
  month: number; // 1-12
  day: number; // 1-31
  year?: number; // omit for fixed annual dates
  daysBefore: number; // default 3
  daysAfter: number; // default 7
  accentColor: string;
  secondaryColor: string;
  tagline: string;
  iconKey: string;
}

export interface ActiveFestivalMatch {
  festival: FestivalDefinition;
  festivalDate: Date;
  windowStart: Date;
  windowEnd: Date;
  daysUntilFestival: number; // negative = days after festival
}

/**
 * Festival calendar for Ashirwad Go dynamic app icons & festive branding.
 * Rule: Activates 3 days BEFORE the festival date and stays active until
 * 7 days AFTER the festival date.
 */
export const FESTIVAL_CALENDAR: FestivalDefinition[] = [
  {
    id: 'new_year',
    name: 'New Year',
    month: 1,
    day: 1,
    daysBefore: 3,
    daysAfter: 7,
    accentColor: '#D97706',
    secondaryColor: '#2563EB',
    tagline: 'Happy New Year! Wishing fast & safe deliveries.',
    iconKey: 'AppIconNewYear',
  },
  {
    id: 'makar_sankranti',
    name: 'Makar Sankranti',
    month: 1,
    day: 14,
    daysBefore: 3,
    daysAfter: 7,
    accentColor: '#EA580C',
    secondaryColor: '#F59E0B',
    tagline: 'Happy Makar Sankranti!',
    iconKey: 'AppIconDefault',
  },
  {
    id: 'republic_day',
    name: 'Republic Day',
    month: 1,
    day: 26,
    daysBefore: 3,
    daysAfter: 7,
    accentColor: '#F97316',
    secondaryColor: '#16A34A',
    tagline: 'Proudly serving India — Happy Republic Day!',
    iconKey: 'AppIconTricolor',
  },
  {
    id: 'holi',
    name: 'Holi',
    month: 3,
    day: 22,
    year: 2027,
    daysBefore: 3,
    daysAfter: 7,
    accentColor: '#EC4899',
    secondaryColor: '#8B5CF6',
    tagline: 'Happy Holi! Spreading colors & joy.',
    iconKey: 'AppIconHoli',
  },
  {
    id: 'independence_day',
    name: 'Independence Day',
    month: 8,
    day: 15,
    daysBefore: 3,
    daysAfter: 7,
    accentColor: '#F97316',
    secondaryColor: '#15803D',
    tagline: 'Happy Independence Day!',
    iconKey: 'AppIconTricolor',
  },
  {
    id: 'raksha_bandhan',
    name: 'Raksha Bandhan',
    month: 8,
    day: 17,
    year: 2027,
    daysBefore: 3,
    daysAfter: 7,
    accentColor: '#E11D48',
    secondaryColor: '#F59E0B',
    tagline: 'Happy Raksha Bandhan!',
    iconKey: 'AppIconDefault',
  },
  {
    id: 'ganesh_chaturthi',
    name: 'Ganesh Chaturthi',
    month: 9,
    day: 4,
    year: 2027,
    daysBefore: 3,
    daysAfter: 7,
    accentColor: '#EA580C',
    secondaryColor: '#DC2626',
    tagline: 'Ganpati Bappa Morya!',
    iconKey: 'AppIconDiwali',
  },
  {
    id: 'dussehra',
    name: 'Dussehra',
    month: 10,
    day: 11,
    year: 2027,
    daysBefore: 3,
    daysAfter: 7,
    accentColor: '#D97706',
    secondaryColor: '#DC2626',
    tagline: 'Happy Dussehra!',
    iconKey: 'AppIconDiwali',
  },
  {
    id: 'diwali',
    name: 'Diwali',
    month: 10,
    day: 29,
    year: 2027,
    daysBefore: 3,
    daysAfter: 7,
    accentColor: '#F59E0B',
    secondaryColor: '#E11D48',
    tagline: 'Shubh Deepavali!',
    iconKey: 'AppIconDiwali',
  },
  {
    id: 'christmas',
    name: 'Christmas',
    month: 12,
    day: 25,
    daysBefore: 3,
    daysAfter: 7,
    accentColor: '#DC2626',
    secondaryColor: '#15803D',
    tagline: 'Merry Christmas!',
    iconKey: 'AppIconChristmas',
  },
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function startOfDayIst(date: Date): Date {
  const ist = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

/**
 * Resolve the currently active festival based on IST date.
 * Active window: [festivalDate - 3 days, festivalDate + 7 days].
 *
 * Overlap Priority Rule:
 * - If a previous festival's +7 day window overlaps with an upcoming festival's
 *   -3 day window, the previous festival (+7 days) KEEPS priority until the
 *   actual day of the new festival.
 * - On the actual day of the new festival (daysUntilFestival === 0), the icon
 *   immediately switches to the new festival!
 *
 * Example (Christmas Dec 25 & New Year Jan 1):
 *   Dec 22–Dec 31 -> Christmas (+7 window wins over New Year's -3 window)
 *   Jan 1–Jan 8   -> New Year (takes over on New Year's actual day)
 */
export function getActiveFestival(now: Date = new Date()): ActiveFestivalMatch | null {
  const today = startOfDayIst(now);
  const currentYear = today.getUTCFullYear();
  const matches: ActiveFestivalMatch[] = [];

  for (const fest of FESTIVAL_CALENDAR) {
    const candidateYears = fest.year ? [fest.year] : [currentYear - 1, currentYear, currentYear + 1];
    for (const yr of candidateYears) {
      const festivalDate = new Date(Date.UTC(yr, fest.month - 1, fest.day));
      const windowStart = new Date(festivalDate.getTime() - fest.daysBefore * MS_PER_DAY);
      const windowEnd = new Date(festivalDate.getTime() + fest.daysAfter * MS_PER_DAY);

      if (today >= windowStart && today <= windowEnd) {
        const daysUntilFestival = Math.round((festivalDate.getTime() - today.getTime()) / MS_PER_DAY);
        matches.push({
          festival: fest,
          festivalDate,
          windowStart,
          windowEnd,
          daysUntilFestival,
        });
      }
    }
  }

  if (matches.length === 0) return null;

  // Priority order:
  // 1) A festival happening TODAY (daysUntilFestival === 0) always wins immediately
  // 2) An ongoing +7 day post-festival window (daysUntilFestival < 0) wins over an upcoming -3 day window
  // 3) Otherwise pick the closest upcoming festival (daysUntilFestival > 0)
  matches.sort((a, b) => {
    const rank = (m: ActiveFestivalMatch) => {
      if (m.daysUntilFestival === 0) return 0; // On festival day: switch immediately
      if (m.daysUntilFestival < 0) return 1;   // +7 day window keeps priority over -3 day window
      return 2;                                // -3 day early window (only when no +7 window active)
    };
    const rA = rank(a);
    const rB = rank(b);
    if (rA !== rB) return rA - rB;
    return Math.abs(a.daysUntilFestival) - Math.abs(b.daysUntilFestival);
  });

  return matches[0];
}

export interface FestivalThemePalette {
  id: FestivalId | 'default';
  name: string;
  bg: string;
  heroBg: string;
  surface: string;
  primary: string;
  primarySoft: string;
  primaryBorder: string;
  accent: string;
  accentSoft: string;
  accentBorder: string;
  border: string;
  tabBg: string;
  isWinter: boolean;
}

export const FESTIVAL_THEMES: Record<FestivalId | 'default', FestivalThemePalette> = {
  default: {
    id: 'default',
    name: 'Ashirwad Go',
    bg: '#FDF4F5',
    heroBg: '#FFF9F2',
    surface: '#FFFFFF',
    primary: '#E11D48',
    primarySoft: '#FFF1F2',
    primaryBorder: '#FECDD3',
    accent: '#2563EB',
    accentSoft: '#EFF6FF',
    accentBorder: '#BFDBFE',
    border: '#F0E6DE',
    tabBg: 'rgba(255, 255, 255, 0.97)',
    isWinter: false,
  },
  new_year: {
    id: 'new_year',
    name: 'New Year 2027',
    bg: '#F0F7FF',
    heroBg: '#FFF9EE',
    surface: '#FFFFFF',
    primary: '#0284C7',
    primarySoft: '#E0F2FE',
    primaryBorder: '#BAE6FD',
    accent: '#D97706',
    accentSoft: '#FEF3C7',
    accentBorder: '#FDE68A',
    border: '#DBEAFE',
    tabBg: 'rgba(255, 255, 255, 0.97)',
    isWinter: true,
  },
  christmas: {
    id: 'christmas',
    name: 'Christmas',
    bg: '#F2FAF5',
    heroBg: '#FFFDF7',
    surface: '#FFFFFF',
    primary: '#15803D',
    primarySoft: '#DCFCE7',
    primaryBorder: '#BBF7D0',
    accent: '#DC2626',
    accentSoft: '#FEE2E2',
    accentBorder: '#FECACA',
    border: '#D1FAE5',
    tabBg: 'rgba(255, 255, 255, 0.97)',
    isWinter: true,
  },
  holi: {
    id: 'holi',
    name: 'Holi',
    bg: '#FDF4FF',
    heroBg: '#FFF7FA',
    surface: '#FFFFFF',
    primary: '#DB2777',
    primarySoft: '#FCE7F3',
    primaryBorder: '#FBCFE8',
    accent: '#0891B2',
    accentSoft: '#CFFAFE',
    accentBorder: '#A5F3FC',
    border: '#F5D0FE',
    tabBg: 'rgba(255, 255, 255, 0.97)',
    isWinter: false,
  },
  diwali: {
    id: 'diwali',
    name: 'Diwali',
    bg: '#FFFBEB',
    heroBg: '#FFF7ED',
    surface: '#FFFFFF',
    primary: '#D97706',
    primarySoft: '#FEF3C7',
    primaryBorder: '#FDE68A',
    accent: '#B91C1C',
    accentSoft: '#FEE2E2',
    accentBorder: '#FECACA',
    border: '#FDE68A',
    tabBg: 'rgba(255, 255, 255, 0.97)',
    isWinter: false,
  },
  dussehra: {
    id: 'dussehra',
    name: 'Dussehra',
    bg: '#FFFBEB',
    heroBg: '#FFF7ED',
    surface: '#FFFFFF',
    primary: '#D97706',
    primarySoft: '#FEF3C7',
    primaryBorder: '#FDE68A',
    accent: '#B91C1C',
    accentSoft: '#FEE2E2',
    accentBorder: '#FECACA',
    border: '#FDE68A',
    tabBg: 'rgba(255, 255, 255, 0.97)',
    isWinter: false,
  },
  ganesh_chaturthi: {
    id: 'ganesh_chaturthi',
    name: 'Ganesh Chaturthi',
    bg: '#FFF7ED',
    heroBg: '#FFFBEB',
    surface: '#FFFFFF',
    primary: '#EA580C',
    primarySoft: '#FFEDD5',
    primaryBorder: '#FED7AA',
    accent: '#DC2626',
    accentSoft: '#FEE2E2',
    accentBorder: '#FECACA',
    border: '#FED7AA',
    tabBg: 'rgba(255, 255, 255, 0.97)',
    isWinter: false,
  },
  republic_day: {
    id: 'republic_day',
    name: 'Republic Day',
    bg: '#FFF8F2',
    heroBg: '#F4FBF6',
    surface: '#FFFFFF',
    primary: '#EA580C',
    primarySoft: '#FFEDD5',
    primaryBorder: '#FED7AA',
    accent: '#15803D',
    accentSoft: '#DCFCE7',
    accentBorder: '#BBF7D0',
    border: '#FED7AA',
    tabBg: 'rgba(255, 255, 255, 0.97)',
    isWinter: true,
  },
  independence_day: {
    id: 'independence_day',
    name: 'Independence Day',
    bg: '#FFF8F2',
    heroBg: '#F4FBF6',
    surface: '#FFFFFF',
    primary: '#EA580C',
    primarySoft: '#FFEDD5',
    primaryBorder: '#FED7AA',
    accent: '#15803D',
    accentSoft: '#DCFCE7',
    accentBorder: '#BBF7D0',
    border: '#FED7AA',
    tabBg: 'rgba(255, 255, 255, 0.97)',
    isWinter: false,
  },
  makar_sankranti: {
    id: 'makar_sankranti',
    name: 'Makar Sankranti',
    bg: '#FFF8F1',
    heroBg: '#FFFBEB',
    surface: '#FFFFFF',
    primary: '#EA580C',
    primarySoft: '#FFEDD5',
    primaryBorder: '#FED7AA',
    accent: '#D97706',
    accentSoft: '#FEF3C7',
    accentBorder: '#FDE68A',
    border: '#FED7AA',
    tabBg: 'rgba(255, 255, 255, 0.97)',
    isWinter: true,
  },
  raksha_bandhan: {
    id: 'raksha_bandhan',
    name: 'Raksha Bandhan',
    bg: '#FDF4F5',
    heroBg: '#FFF9F2',
    surface: '#FFFFFF',
    primary: '#E11D48',
    primarySoft: '#FFF1F2',
    primaryBorder: '#FECDD3',
    accent: '#D97706',
    accentSoft: '#FEF3C7',
    accentBorder: '#FDE68A',
    border: '#FECDD3',
    tabBg: 'rgba(255, 255, 255, 0.97)',
    isWinter: false,
  },
};

export function isWinterSeason(now: Date = new Date()): boolean {
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  const month = ist.getUTCMonth() + 1; // 1..12
  return month === 11 || month === 12 || month === 1 || month === 2;
}

export function getActiveFestivalTheme(now: Date = new Date()): FestivalThemePalette {
  const active = getActiveFestival(now);
  const base = active ? FESTIVAL_THEMES[active.festival.id] : FESTIVAL_THEMES.default;
  return {
    ...base,
    isWinter: base.isWinter || isWinterSeason(now),
  };
}

export function getActiveFestivalIconKey(now: Date = new Date()): string {
  return getActiveFestival(now)?.festival.iconKey || 'AppIconDefault';
}

/**
 * Automatically switches the native Home Screen app icon at runtime
 * WITHOUT requiring an app update, based on the IST date window:
 *   [festivalDate - 3 days, festivalDate + 7 days]
 *
 * Outside any festival window, reverts automatically to `AppIconDefault`.
 */
export async function syncFestivalAppIcon(now: Date = new Date()): Promise<void> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  const nativeModule = NativeModules?.FestivalIconModule;
  if (!nativeModule?.setFestivalIcon) return;

  try {
    const active = getActiveFestival(now);
    const targetIcon = active ? active.festival.iconKey : 'AppIconDefault';

    const lastApplied = await safeStore.getItemAsync(APPLIED_ICON_KEY);
    if (lastApplied === targetIcon) return;

    await nativeModule.setFestivalIcon(targetIcon);
    await safeStore.setItemAsync(APPLIED_ICON_KEY, targetIcon);
  } catch (err) {
    console.warn('[FestivalIcon] Auto switch skipped:', err);
  }
}
