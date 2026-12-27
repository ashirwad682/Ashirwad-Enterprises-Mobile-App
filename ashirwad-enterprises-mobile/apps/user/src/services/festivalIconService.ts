import { NativeModules, Platform } from 'react-native';
import { safeStore } from '@ashirwad/auth';

const APPLIED_ICON_KEY = 'ashirwad_connect_applied_festival_icon_v2';

export type FestivalId =
  | 'new_year'
  | 'makar_sankranti'
  | 'guru_gobind_singh_jayanti'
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
 * Festival calendar for Ashirwad Connect dynamic app icons & festive branding.
 * Rule: Activates 3 days BEFORE the festival date and stays active until
 * 7 days AFTER the festival date (IST / UTC+05:30 boundaries).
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
    tagline: 'Happy New Year! Wishing your store growth & prosperity.',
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
    iconKey: 'AppIconMakarSankranti',
  },
  {
    id: 'guru_gobind_singh_jayanti',
    name: 'Guru Gobind Singh Jayanti',
    month: 1,
    day: 15,
    daysBefore: 3,
    daysAfter: 7,
    accentColor: '#F59E0B',
    secondaryColor: '#1E3A8A',
    tagline: 'Warm wishes on Guru Gobind Singh Jayanti Prakash Purab!',
    iconKey: 'AppIconGuruGobindSingh',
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
    iconKey: 'AppIconRakshaBandhan',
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
    iconKey: 'AppIconGaneshChaturthi',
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
    iconKey: 'AppIconDussehra',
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
 * Exact Overlap Priority Rule:
 *  - Rank 0 (daysUntilFestival === 0): A festival happening TODAY always switches immediately.
 *  - Rank 1 (daysUntilFestival < 0): An ongoing +7 day post-festival window keeps priority
 *    over any overlapping upcoming festival's -3 day early start.
 *  - Rank 2 (daysUntilFestival > 0): An upcoming -3 day early window activates only when
 *    no previous festival's +7 day window is active.
 *
 * Example (Christmas Dec 25 & New Year Jan 1):
 *   Dec 22–Dec 31 -> AppIconChristmas
 *   Jan 1–Jan 8   -> AppIconNewYear
 *   Jan 9+        -> AppIconDefault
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

  matches.sort((a, b) => {
    const rank = (m: ActiveFestivalMatch) => {
      if (m.daysUntilFestival === 0) return 0;
      if (m.daysUntilFestival < 0) return 1;
      return 2;
    };
    const rA = rank(a);
    const rB = rank(b);
    if (rA !== rB) return rA - rB;
    return Math.abs(a.daysUntilFestival) - Math.abs(b.daysUntilFestival);
  });

  return matches[0];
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
