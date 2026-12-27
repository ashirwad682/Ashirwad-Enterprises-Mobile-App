/**
 * festivalEngine.ts - Advanced Multi-Year Dynamic Festival Detection Engine (Mobile)
 *
 * Provides automated detection of current and upcoming Indian national and regional
 * festivals (with special prominence for Bihar & Eastern India regional celebrations
 * such as Chhath Puja, Makar Sankranti, Bihar Diwas, and Guru Nanak Jayanti).
 */

export interface FestivalTheme {
  gradient: string;
  glow: string;
  border: string;
  badgeBg: string;
  badgeText: string;
  badgeLabel: string;
}

export interface FestivalData {
  id: string;
  name: string;
  hindiName: string;
  icon: string;
  category: 'regional_bihar' | 'national';
  theme: FestivalTheme;
  wishes: {
    active: string;
    upcoming: string;
  };
  quickActions: string[];
  startDate: string;
  endDate: string;
  status: 'active' | 'upcoming' | 'expired';
  wish: string;
  daysUntil?: number;
  daysSinceEnded?: number;
  isExpired: boolean;
}

export const LUNISOLAR_FESTIVAL_CALENDAR: Record<string, any> = {
  guru_nanak_jayanti: {
    name: 'Guru Nanak Jayanti',
    hindiName: 'गुरु नानक जयंती (प्रकाश पर्व)',
    icon: '🪯',
    category: 'national',
    leadDays: 4,
    durationDays: 2,
    theme: {
      gradient: 'linear-gradient(135deg, #f59e0b 0%, #d97706 50%, #b45309 100%)',
      glow: 'rgba(245, 158, 11, 0.45)',
      border: 'rgba(251, 191, 36, 0.8)',
      badgeBg: '#fef3c7',
      badgeText: '#92400e',
      badgeLabel: '🪯 GURU NANAK JAYANTI'
    },
    dates: {
      2024: { start: '2024-11-15', end: '2024-11-15', exact: ['2024-11-15'] },
      2025: { start: '2025-11-05', end: '2025-11-05', exact: ['2025-11-05'] },
      2026: { start: '2026-11-23', end: '2026-11-25', exact: ['2026-11-24'] },
      2027: { start: '2027-11-14', end: '2027-11-14', exact: ['2027-11-14'] },
      2028: { start: '2028-11-02', end: '2028-11-02', exact: ['2028-11-02'] }
    },
    wishes: {
      active: '🪯 Warm greetings on Guru Nanak Jayanti (Gurpurab)! May the divine teachings of Guru Nanak Dev Ji inspire peace, prosperity, and truthful trade for your wholesale enterprise.',
      upcoming: '🪯 Warm advance greetings for Guru Nanak Jayanti! Ensure early festive replenishment for upcoming wholesale dispatches.'
    },
    quickActions: [
      'Festive Beverage Volume Slabs',
      'Gurpurab Delivery Timelines',
      'Explore Juice & Drink Crates'
    ]
  },

  chhath_puja: {
    name: 'Chhath Puja',
    hindiName: 'छठ महापर्व',
    icon: '🌅',
    category: 'regional_bihar',
    leadDays: 6,
    durationDays: 4,
    conclusionHour: 12,
    theme: {
      gradient: 'linear-gradient(135deg, #f97316 0%, #ea580c 50%, #c2410c 100%)',
      glow: 'rgba(249, 115, 22, 0.45)',
      border: 'rgba(251, 146, 60, 0.8)',
      badgeBg: '#ffedd5',
      badgeText: '#9a3412',
      badgeLabel: '🌅 CHHATH MAHAPARV'
    },
    dates: {
      2024: { start: '2024-11-05', end: '2024-11-08', exact: ['2024-11-07'] },
      2025: { start: '2025-10-25', end: '2025-10-28', exact: ['2025-10-27'] },
      2026: { start: '2026-11-13', end: '2026-11-16', exact: ['2026-11-15'] },
      2027: { start: '2027-11-02', end: '2027-11-05', exact: ['2027-11-04'] },
      2028: { start: '2028-10-21', end: '2028-10-24', exact: ['2028-10-23'] },
      2029: { start: '2029-11-09', end: '2029-11-12', exact: ['2029-11-11'] },
      2030: { start: '2030-10-30', end: '2030-11-02', exact: ['2030-11-01'] }
    },
    wishes: {
      active: '🌅 Shubh Chhath Mahaparv! May Lord Surya and Chhathi Maiya bless your business with prosperity, abundance, and successful trade.',
      upcoming: '🌅 Warm advance wishes for the holy Chhath Mahaparv! Prepare your wholesale beverage and snack inventory early for high festive demand across Bihar ghats.'
    },
    quickActions: [
      'Check Chhath Puja Festive Volume Slabs',
      'Delivery schedules during Chhath Puja',
      'Wholesale Juice & Beverage Crates'
    ]
  },

  diwali: {
    name: 'Diwali & Dhanteras',
    hindiName: 'शुभ दीपावली व धनतेरस',
    icon: '🪔',
    category: 'national',
    leadDays: 5,
    durationDays: 4,
    theme: {
      gradient: 'linear-gradient(135deg, #d97706 0%, #ea580c 55%, #b45309 100%)',
      glow: 'rgba(217, 119, 6, 0.45)',
      border: 'rgba(251, 191, 36, 0.8)',
      badgeBg: '#fef3c7',
      badgeText: '#92400e',
      badgeLabel: '🪔 SHUBH DEEPAWALI'
    },
    dates: {
      2024: { start: '2024-10-29', end: '2024-11-02', exact: ['2024-11-01'] },
      2025: { start: '2025-10-18', end: '2025-10-22', exact: ['2025-10-20'] },
      2026: { start: '2026-11-06', end: '2026-11-10', exact: ['2026-11-08'] },
      2027: { start: '2027-10-27', end: '2027-10-31', exact: ['2027-10-29'] },
      2028: { start: '2028-10-15', end: '2028-10-19', exact: ['2028-10-17'] }
    },
    wishes: {
      active: '🪔 Shubh Deepawali & Dhanteras! Wishing you, your family, and your enterprise immense wealth, joy, and fruitful trade during this auspicious season of lights.',
      upcoming: '🪔 Warm advance wishes for Shubh Deepawali & Dhanteras! Lock in your wholesale festive stock and maximum slab discounts before pre-Diwali route cutoffs.'
    },
    quickActions: [
      'Check Diwali Bulk Volume Slabs',
      'Diwali Delivery cut-off times',
      'Best-selling festive snacks & drinks'
    ]
  },

  dussehra: {
    name: 'Durga Puja & Dussehra',
    hindiName: 'दुर्गा पूजा व विजयादशमी',
    icon: '🏹',
    category: 'national',
    leadDays: 4,
    durationDays: 4,
    theme: {
      gradient: 'linear-gradient(135deg, #dc2626 0%, #b91c1c 50%, #991b1b 100%)',
      glow: 'rgba(220, 38, 38, 0.4)',
      border: 'rgba(248, 113, 113, 0.8)',
      badgeBg: '#fee2e2',
      badgeText: '#991b1b',
      badgeLabel: '🏹 SHUBH VIJAYADASHAMI'
    },
    dates: {
      2024: { start: '2024-10-09', end: '2024-10-13', exact: ['2024-10-12'] },
      2025: { start: '2025-09-29', end: '2025-10-03', exact: ['2025-10-02'] },
      2026: { start: '2026-10-17', end: '2026-10-21', exact: ['2026-10-20'] },
      2027: { start: '2027-10-07', end: '2027-10-11', exact: ['2027-10-09'] },
      2028: { start: '2028-09-26', end: '2028-09-30', exact: ['2028-09-28'] }
    },
    wishes: {
      active: '🏹 Joyful Durga Puja & Vijayadashami greetings! May Maa Durga bless your business with victory over challenges, vibrant growth, and lasting prosperity.',
      upcoming: '🏹 Warm advance greetings for Durga Puja and Dussehra! Pre-book festive replenishment crates for pandal routes and retail footfall.'
    },
    quickActions: [
      'Durga Puja Bulk Crate Offers',
      'Pandal season delivery schedules',
      'Check wholesale snack packs'
    ]
  },

  holi: {
    name: 'Holi Mahotsav',
    hindiName: 'रंगोत्सव होली',
    icon: '🎨',
    category: 'national',
    leadDays: 4,
    durationDays: 2,
    theme: {
      gradient: 'linear-gradient(135deg, #ec4899 0%, #8b5cf6 50%, #3b82f6 100%)',
      glow: 'rgba(236, 72, 153, 0.45)',
      border: 'rgba(244, 114, 182, 0.8)',
      badgeBg: '#fce7f3',
      badgeText: '#831843',
      badgeLabel: '🎨 HAPPY HOLI'
    },
    dates: {
      2024: { start: '2024-03-24', end: '2024-03-26', exact: ['2024-03-25'] },
      2025: { start: '2025-03-13', end: '2025-03-15', exact: ['2025-03-14'] },
      2026: { start: '2026-03-03', end: '2026-03-05', exact: ['2026-03-04'] },
      2027: { start: '2027-03-22', end: '2027-03-24', exact: ['2027-03-22'] },
      2028: { start: '2028-03-10', end: '2028-03-12', exact: ['2028-03-11'] }
    },
    wishes: {
      active: '🎨 Happy Holi! Wishing you, your family, and your team a vibrant, joyful festival filled with the colors of happiness, health, and commercial success.',
      upcoming: '🎨 Advance Happy Holi greetings! Stock up on cold beverages, packaged water, and savory snacks before festive warehouse holidays.'
    },
    quickActions: [
      'Holi Cold Drinks Bulk Slabs',
      'Pre-Holi warehouse dispatch cutoff',
      'Browse Kurkure & Lay\'s stock'
    ]
  },

  eid_ul_fitr: {
    name: 'Eid ul-Fitr',
    hindiName: 'ईद-उल-फ़ित्र मुबारक',
    icon: '🌙',
    category: 'national',
    leadDays: 3,
    durationDays: 2,
    theme: {
      gradient: 'linear-gradient(135deg, #059669 0%, #10b981 50%, #047857 100%)',
      glow: 'rgba(16, 185, 129, 0.45)',
      border: 'rgba(52, 211, 153, 0.8)',
      badgeBg: '#d1fae5',
      badgeText: '#065f46',
      badgeLabel: '🌙 EID MUBARAK'
    },
    dates: {
      2024: { start: '2024-04-10', end: '2024-04-12', exact: ['2024-04-11'] },
      2025: { start: '2025-03-30', end: '2025-04-01', exact: ['2025-03-31'] },
      2026: { start: '2026-03-20', end: '2026-03-22', exact: ['2026-03-21'] },
      2027: { start: '2027-03-09', end: '2027-03-11', exact: ['2027-03-10'] },
      2028: { start: '2028-02-26', end: '2028-02-28', exact: ['2028-02-27'] }
    },
    wishes: {
      active: '🌙 Eid Mubarak! May this joyous day bring peace, divine blessings, prosperity, and success to your enterprise and your loved ones.',
      upcoming: '🌙 Advance Eid Mubarak greetings! Check active beverage crates and volume slab offers for your festive commercial replenishment.'
    },
    quickActions: [
      'Eid Festive Beverage Slabs',
      'Check Express Delivery Availability',
      'Explore Juice & Mango Drinks'
    ]
  }
};

export const FIXED_ANNUAL_FESTIVALS = [
  {
    id: 'new_year',
    name: 'New Year Celebration',
    hindiName: 'नव वर्ष की शुभकामनाएं',
    icon: '✨',
    category: 'national' as const,
    month: 1,
    day: 1,
    startMonth: 12,
    startDay: 31,
    endMonth: 1,
    endDay: 2,
    leadDays: 4,
    theme: {
      gradient: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 50%, #db2777 100%)',
      glow: 'rgba(79, 70, 229, 0.45)',
      border: 'rgba(167, 139, 250, 0.8)',
      badgeBg: '#ede9fe',
      badgeText: '#4c1d95',
      badgeLabel: '✨ HAPPY NEW YEAR'
    },
    wishes: {
      active: '✨ Happy New Year! Wishing you and your wholesale enterprise remarkable commercial growth, strong margins, and great prosperity.',
      upcoming: '✨ Warm advance wishes for the New Year! Ring in the festive celebrations with early volume crate bookings.'
    },
    quickActions: [
      'New Year Party Beverage Crates',
      'Check VIP Annual Savings',
      'Pre-Book Early January Deliveries'
    ]
  },
  {
    id: 'makar_sankranti',
    name: 'Makar Sankranti & Pongal',
    hindiName: 'मकर संक्रांति',
    icon: '🪁',
    category: 'regional_bihar' as const,
    month: 1,
    day: 14,
    startMonth: 1,
    startDay: 13,
    endMonth: 1,
    endDay: 15,
    leadDays: 4,
    theme: {
      gradient: 'linear-gradient(135deg, #ea580c 0%, #f59e0b 60%, #eab308 100%)',
      glow: 'rgba(234, 88, 12, 0.45)',
      border: 'rgba(251, 191, 36, 0.8)',
      badgeBg: '#ffedd5',
      badgeText: '#9a3412',
      badgeLabel: '🪁 SHUBH MAKAR SANKRANTI'
    },
    wishes: {
      active: '🪁 Shubh Makar Sankranti! May the harvest festival bring new joy, rising horizons, and prosperous trade for your enterprise.',
      upcoming: '🪁 Warm advance greetings for Makar Sankranti! Check our Chura-Dahi and festive beverage volume slabs.'
    },
    quickActions: [
      'Makar Sankranti Volume Offers',
      'Check Winter Delivery Schedules',
      'Explore Snack & Drink Crates'
    ]
  },
  {
    id: 'republic_day',
    name: 'Republic Day',
    hindiName: 'गणतंत्र दिवस',
    icon: '🇮🇳',
    category: 'national' as const,
    month: 1,
    day: 26,
    startMonth: 1,
    startDay: 26,
    endMonth: 1,
    endDay: 26,
    leadDays: 3,
    theme: {
      gradient: 'linear-gradient(135deg, #ff671f 0%, #ffffff 50%, #046a38 100%)',
      glow: 'rgba(255, 103, 31, 0.35)',
      border: 'rgba(255, 103, 31, 0.7)',
      badgeBg: '#fff7ed',
      badgeText: '#0a1d53',
      badgeLabel: '🇮🇳 HAPPY REPUBLIC DAY'
    },
    wishes: {
      active: '🇮🇳 Happy Republic Day! Saluting the spirit of the world’s largest democracy. Ashirwad Enterprises honors our commercial partners across Bihar.',
      upcoming: '🇮🇳 Advance Republic Day greetings! Note our January 26th central warehouse dispatch hours.'
    },
    quickActions: [
      'Republic Day Holiday Dispatch Notice',
      'Book Pre-Holiday Stock',
      'Download Verified GST Invoices'
    ]
  },
  {
    id: 'bihar_diwas',
    name: 'Bihar Diwas',
    hindiName: 'बिहार दिवस',
    icon: '🏛️',
    category: 'regional_bihar' as const,
    month: 3,
    day: 22,
    startMonth: 3,
    startDay: 22,
    endMonth: 3,
    endDay: 22,
    leadDays: 3,
    theme: {
      gradient: 'linear-gradient(135deg, #004b93 0%, #0a1d53 60%, #ff671f 100%)',
      glow: 'rgba(0, 75, 147, 0.4)',
      border: 'rgba(56, 189, 248, 0.8)',
      badgeBg: '#eff6ff',
      badgeText: '#0a1d53',
      badgeLabel: '🏛️ BIHAR DIWAS'
    },
    wishes: {
      active: '🏛️ Proud Bihar Diwas Greetings! Celebrating the rich heritage, commercial vigor, and resilient enterprise of our beloved state of Bihar.',
      upcoming: '🏛️ Advance Bihar Diwas greetings! Proudly serving retailers and wholesalers across all 38 districts of Bihar.'
    },
    quickActions: [
      'Bihar State Distribution Network',
      'Patna Central Hub Logistics',
      'Special Regional Bulk Slabs'
    ]
  },
  {
    id: 'independence_day',
    name: 'Independence Day',
    hindiName: 'स्वतंत्रता दिवस',
    icon: '🇮🇳',
    category: 'national' as const,
    month: 8,
    day: 15,
    startMonth: 8,
    startDay: 15,
    endMonth: 8,
    endDay: 15,
    leadDays: 4,
    theme: {
      gradient: 'linear-gradient(135deg, #ff671f 0%, #ffffff 50%, #046a38 100%)',
      glow: 'rgba(255, 103, 31, 0.35)',
      border: 'rgba(255, 103, 31, 0.7)',
      badgeBg: '#fff7ed',
      badgeText: '#0a1d53',
      badgeLabel: '🇮🇳 HAPPY INDEPENDENCE DAY'
    },
    wishes: {
      active: '🇮🇳 Happy Independence Day! Celebrating India’s commercial strength, freedom, and enterprise.',
      upcoming: '🇮🇳 Advance Independence Day greetings! Review August 15th holiday dispatch schedules for your routes.'
    },
    quickActions: [
      'Independence Day Dispatch Schedule',
      'Pre-Holiday Bulk Crate Booking',
      'Explore Wholesale Slabs'
    ]
  },
  {
    id: 'gandhi_jayanti',
    name: 'Gandhi Jayanti',
    hindiName: 'गांधी जयंती',
    icon: '🕊️',
    category: 'national' as const,
    month: 10,
    day: 2,
    startMonth: 10,
    startDay: 2,
    endMonth: 10,
    endDay: 2,
    leadDays: 3,
    theme: {
      gradient: 'linear-gradient(135deg, #475569 0%, #94a3b8 50%, #334155 100%)',
      glow: 'rgba(71, 85, 105, 0.35)',
      border: 'rgba(148, 163, 184, 0.7)',
      badgeBg: '#f1f5f9',
      badgeText: '#1e293b',
      badgeLabel: '🕊️ GANDHI JAYANTI'
    },
    wishes: {
      active: '🕊️ Remembering Mahatma Gandhi on Gandhi Jayanti. Honoring truth, ethics, and integrity in commerce and community partnership.',
      upcoming: '🕊️ Advance Gandhi Jayanti greetings. Note October 2nd warehouse operational timings.'
    },
    quickActions: [
      'Holiday Warehouse Schedule',
      'Check Next-Day Dispatches',
      'Browse Product Catalog'
    ]
  },
  {
    id: 'christmas',
    name: 'Christmas',
    hindiName: 'क्रिसमस की शुभकामनाएं',
    icon: '🎄',
    category: 'national' as const,
    month: 12,
    day: 25,
    startMonth: 12,
    startDay: 24,
    endMonth: 12,
    endDay: 25,
    leadDays: 4,
    theme: {
      gradient: 'linear-gradient(135deg, #dc2626 0%, #15803d 50%, #166534 100%)',
      glow: 'rgba(220, 38, 38, 0.4)',
      border: 'rgba(248, 113, 113, 0.8)',
      badgeBg: '#fee2e2',
      badgeText: '#991b1b',
      badgeLabel: '🎄 MERRY CHRISTMAS'
    },
    wishes: {
      active: '🎄 Merry Christmas! Wishing you, your family, and your team peace, warmth, and joyful commercial milestones during this holiday season.',
      upcoming: '🎄 Advance Merry Christmas greetings! Prepare your holiday inventory with festive beverage and confectionery slabs.'
    },
    quickActions: [
      'Christmas Festive Beverage Deals',
      'Year-End Delivery Timelines',
      'Check VIP Express Shipment Balance'
    ]
  }
];

export const BUSINESS_TIMEZONE = 'Asia/Kolkata';

export function toKolkataDateStr(targetDate: Date | string = new Date()): string {
  const d = typeof targetDate === 'string' ? new Date(targetDate) : targetDate;
  if (isNaN(d.getTime())) return '';
  try {
    return d.toLocaleDateString('en-CA', { timeZone: BUSINESS_TIMEZONE });
  } catch {
    // Robust fallback for runtimes (e.g. React Native / Hermes on iOS) lacking IANA timezone database
    const istMs = d.getTime() + (5 * 60 + 30) * 60 * 1000;
    const istDate = new Date(istMs);
    const y = istDate.getUTCFullYear();
    const m = String(istDate.getUTCMonth() + 1).padStart(2, '0');
    const day = String(istDate.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}

export function getKolkataYear(targetDate: Date | string = new Date()): number {
  const str = toKolkataDateStr(targetDate);
  return str ? parseInt(str.slice(0, 4), 10) : new Date().getFullYear();
}

export function diffKolkataDays(dateStr1: string, dateStr2: string): number {
  if (!dateStr1 || !dateStr2) return 0;
  const [y1, m1, d1] = dateStr1.split('-').map(Number);
  const [y2, m2, d2] = dateStr2.split('-').map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
}

export function getFestivalContext(targetDate: Date | string = new Date()): {
  allActiveFestivals: FestivalData[];
  primaryFestival: FestivalData | null;
  currentFestival: FestivalData | null;
  allUpcomingFestivals: FestivalData[];
  primaryUpcomingFestival: FestivalData | null;
  upcomingFestival: FestivalData | null;
  isAnyFestivalActive: boolean;
  isFestivalActive: boolean;
  isAnyFestivalUpcoming: boolean;
  businessDate: string;
} {
  const currentStr = toKolkataDateStr(targetDate);
  const currentYear = getKolkataYear(targetDate);

  const activeFestivals: FestivalData[] = [];
  const upcomingFestivals: FestivalData[] = [];

  // 1. Process Lunisolar Festivals
  for (const [festKey, festDef] of Object.entries(LUNISOLAR_FESTIVAL_CALENDAR)) {
    const yearsToCheck = [currentYear - 1, currentYear, currentYear + 1];

    for (const yr of yearsToCheck) {
      const yearDates = festDef.dates[yr];
      if (!yearDates) continue;

      const startDate = yearDates.start;
      const endDate = yearDates.end;
      const leadDays = festDef.leadDays || 4;

      const isExpired = currentStr > endDate;
      const isCurrentlyActive = currentStr >= startDate && currentStr <= endDate;
      const daysUntilStart = diffKolkataDays(currentStr, startDate);
      const isUpcoming = !isCurrentlyActive && !isExpired && daysUntilStart > 0 && daysUntilStart <= leadDays;

      const baseFest = {
        id: festKey,
        name: festDef.name,
        hindiName: festDef.hindiName,
        icon: festDef.icon,
        category: festDef.category,
        theme: festDef.theme,
        wishes: festDef.wishes,
        quickActions: festDef.quickActions,
        startDate,
        endDate
      };

      if (isCurrentlyActive) {
        activeFestivals.push({
          ...baseFest,
          status: 'active',
          wish: festDef.wishes.active,
          daysUntil: 0,
          isExpired: false
        });
      } else if (isUpcoming) {
        upcomingFestivals.push({
          ...baseFest,
          status: 'upcoming',
          wish: festDef.wishes.upcoming,
          daysUntil: daysUntilStart,
          isExpired: false
        });
      }
    }
  }

  // 2. Process Fixed-Date Solar Festivals
  for (const festDef of FIXED_ANNUAL_FESTIVALS) {
    const yearsToCheck = [currentYear - 1, currentYear, currentYear + 1];

    for (const yr of yearsToCheck) {
      let startYear = yr;
      let endYear = yr;

      if (festDef.id === 'new_year' && festDef.startMonth === 12) {
        startYear = yr - 1;
      }

      const sMonth = String(festDef.startMonth || festDef.month).padStart(2, '0');
      const sDay = String(festDef.startDay || festDef.day).padStart(2, '0');
      const eMonth = String(festDef.endMonth || festDef.month).padStart(2, '0');
      const eDay = String(festDef.endDay || festDef.day).padStart(2, '0');

      const startDate = `${startYear}-${sMonth}-${sDay}`;
      const endDate = `${endYear}-${eMonth}-${eDay}`;
      const leadDays = festDef.leadDays || 3;

      const isExpired = currentStr > endDate;
      const isCurrentlyActive = currentStr >= startDate && currentStr <= endDate;
      const daysUntilStart = diffKolkataDays(currentStr, startDate);
      const isUpcoming = !isCurrentlyActive && !isExpired && daysUntilStart > 0 && daysUntilStart <= leadDays;

      const baseFest = {
        id: festDef.id,
        name: festDef.name,
        hindiName: festDef.hindiName,
        icon: festDef.icon,
        category: festDef.category,
        theme: festDef.theme,
        wishes: festDef.wishes,
        quickActions: festDef.quickActions,
        startDate,
        endDate
      };

      if (isCurrentlyActive) {
        activeFestivals.push({
          ...baseFest,
          status: 'active',
          wish: festDef.wishes.active,
          daysUntil: 0,
          isExpired: false
        });
      } else if (isUpcoming) {
        upcomingFestivals.push({
          ...baseFest,
          status: 'upcoming',
          wish: festDef.wishes.upcoming,
          daysUntil: daysUntilStart,
          isExpired: false
        });
      }
    }
  }

  const primaryFestival = activeFestivals[0] || null;
  const primaryUpcomingFestival = upcomingFestivals[0] || null;

  return {
    allActiveFestivals: activeFestivals,
    primaryFestival,
    currentFestival: primaryFestival,
    allUpcomingFestivals: upcomingFestivals,
    primaryUpcomingFestival,
    upcomingFestival: primaryUpcomingFestival,
    isAnyFestivalActive: activeFestivals.length > 0,
    isFestivalActive: activeFestivals.length > 0,
    isAnyFestivalUpcoming: upcomingFestivals.length > 0,
    businessDate: currentStr
  };
}

export function getExactFestivalContext(targetDate: Date | string = new Date()): {
  isFestivalToday: boolean;
  festival: FestivalData | null;
  businessDate: string;
} {
  const currentStr = toKolkataDateStr(targetDate);
  const currentYear = getKolkataYear(targetDate);

  for (const [festKey, festDef] of Object.entries(LUNISOLAR_FESTIVAL_CALENDAR)) {
    const yearDates = festDef.dates?.[currentYear];
    if (!yearDates) continue;
    const exactList: string[] = Array.isArray(yearDates.exact)
      ? yearDates.exact
      : [yearDates.end || yearDates.start];

    if (exactList.includes(currentStr)) {
      return {
        isFestivalToday: true,
        festival: {
          id: festKey,
          name: festDef.name,
          hindiName: festDef.hindiName,
          icon: festDef.icon,
          category: festDef.category,
          theme: festDef.theme,
          wishes: festDef.wishes,
          quickActions: festDef.quickActions,
          startDate: currentStr,
          endDate: currentStr,
          status: 'active',
          wish: festDef.wishes.active,
          daysUntil: 0,
          isExpired: false,
        },
        businessDate: currentStr,
      };
    }
  }

  for (const festDef of FIXED_ANNUAL_FESTIVALS) {
    const mm = String(festDef.month).padStart(2, '0');
    const dd = String(festDef.day).padStart(2, '0');
    const exactDateStr = `${currentYear}-${mm}-${dd}`;
    if (currentStr === exactDateStr) {
      return {
        isFestivalToday: true,
        festival: {
          id: festDef.id,
          name: festDef.name,
          hindiName: festDef.hindiName,
          icon: festDef.icon,
          category: festDef.category,
          theme: festDef.theme,
          wishes: festDef.wishes,
          quickActions: festDef.quickActions,
          startDate: exactDateStr,
          endDate: exactDateStr,
          status: 'active',
          wish: festDef.wishes.active,
          daysUntil: 0,
          isExpired: false,
        },
        businessDate: currentStr,
      };
    }
  }

  return {
    isFestivalToday: false,
    festival: null,
    businessDate: currentStr,
  };
}

export type DealCardAnimationStyle =
  | 'fireworks'
  | 'diyas'
  | 'holi'
  | 'surya'
  | 'snow'
  | 'tricolor'
  | 'crescent'
  | 'kites'
  | 'lanterns'
  | 'heritage';

export interface DealCardFestivalTheme {
  id: string;
  name: string;
  icon: string;
  badgeLabel: string;
  daysUntil: number;
  isFestivalDay: boolean;
  exactDate: string;
  animationStyle: DealCardAnimationStyle;
  isDarkSurface: boolean;
  bgPrimary: string;
  bgSecondary: string;
  borderColor: string;
  glowColor: string;
  titleColor: string;
  subtitleColor: string;
  metaColor: string;
  badgeBg: string;
  badgeText: string;
  validityBg: string;
  validityBorder: string;
  validityText: string;
  buttonBg: string;
  buttonText: string;
  particleColors: string[];
}

const DEAL_CARD_FESTIVAL_PALETTES: Record<
  string,
  Omit<DealCardFestivalTheme, 'id' | 'name' | 'icon' | 'daysUntil' | 'isFestivalDay' | 'exactDate'>
> = {
  new_year: {
    badgeLabel: '✨ NEW YEAR EVE & 2027',
    animationStyle: 'fireworks',
    isDarkSurface: true,
    bgPrimary: '#0f172a',
    bgSecondary: '#1e1b4b',
    borderColor: '#fbbf24',
    glowColor: 'rgba(251, 191, 36, 0.35)',
    titleColor: '#ffffff',
    subtitleColor: '#e2e8f0',
    metaColor: '#fde68a',
    badgeBg: '#f59e0b',
    badgeText: '#0f172a',
    validityBg: 'rgba(251, 191, 36, 0.18)',
    validityBorder: 'rgba(251, 191, 36, 0.55)',
    validityText: '#fef3c7',
    buttonBg: '#fbbf24',
    buttonText: '#0f172a',
    particleColors: ['#fbbf24', '#f472b6', '#38bdf8', '#fde047'],
  },
  diwali: {
    badgeLabel: '🪔 SHUBH DEEPAWALI',
    animationStyle: 'diyas',
    isDarkSurface: true,
    bgPrimary: '#451a03',
    bgSecondary: '#7c2d12',
    borderColor: '#f59e0b',
    glowColor: 'rgba(245, 158, 11, 0.4)',
    titleColor: '#fffbeb',
    subtitleColor: '#fed7aa',
    metaColor: '#fde68a',
    badgeBg: '#f59e0b',
    badgeText: '#451a03',
    validityBg: 'rgba(251, 191, 36, 0.2)',
    validityBorder: 'rgba(251, 191, 36, 0.5)',
    validityText: '#fef3c7',
    buttonBg: '#fbbf24',
    buttonText: '#451a03',
    particleColors: ['#fbbf24', '#fb923c', '#fde047', '#f97316'],
  },
  chhath_puja: {
    badgeLabel: '🌅 CHHATH MAHAPARV',
    animationStyle: 'surya',
    isDarkSurface: true,
    bgPrimary: '#7c2d12',
    bgSecondary: '#c2410c',
    borderColor: '#fb923c',
    glowColor: 'rgba(251, 146, 60, 0.45)',
    titleColor: '#ffffff',
    subtitleColor: '#ffedd5',
    metaColor: '#fde68a',
    badgeBg: '#fbbf24',
    badgeText: '#7c2d12',
    validityBg: 'rgba(255, 237, 213, 0.2)',
    validityBorder: 'rgba(253, 186, 116, 0.55)',
    validityText: '#ffedd5',
    buttonBg: '#fbbf24',
    buttonText: '#7c2d12',
    particleColors: ['#fde047', '#fb923c', '#f59e0b', '#ffffff'],
  },
  holi: {
    badgeLabel: '🎨 HAPPY HOLI',
    animationStyle: 'holi',
    isDarkSurface: true,
    bgPrimary: '#3b0764',
    bgSecondary: '#701a75',
    borderColor: '#f472b6',
    glowColor: 'rgba(236, 72, 153, 0.4)',
    titleColor: '#ffffff',
    subtitleColor: '#fae8ff',
    metaColor: '#f9a8d4',
    badgeBg: '#ec4899',
    badgeText: '#ffffff',
    validityBg: 'rgba(244, 114, 182, 0.22)',
    validityBorder: 'rgba(249, 168, 212, 0.55)',
    validityText: '#fdf2f8',
    buttonBg: '#f472b6',
    buttonText: '#3b0764',
    particleColors: ['#ec4899', '#22d3ee', '#facc15', '#a3e635'],
  },
  christmas: {
    badgeLabel: '🎄 MERRY CHRISTMAS',
    animationStyle: 'snow',
    isDarkSurface: true,
    bgPrimary: '#064e3b',
    bgSecondary: '#14532d',
    borderColor: '#fca5a5',
    glowColor: 'rgba(220, 38, 38, 0.35)',
    titleColor: '#ffffff',
    subtitleColor: '#dcfce7',
    metaColor: '#fef08a',
    badgeBg: '#dc2626',
    badgeText: '#ffffff',
    validityBg: 'rgba(255, 255, 255, 0.16)',
    validityBorder: 'rgba(254, 202, 202, 0.5)',
    validityText: '#fef2f2',
    buttonBg: '#ef4444',
    buttonText: '#ffffff',
    particleColors: ['#ffffff', '#fca5a5', '#fde047', '#86efac'],
  },
  republic_day: {
    badgeLabel: '🇮🇳 REPUBLIC DAY',
    animationStyle: 'tricolor',
    isDarkSurface: true,
    bgPrimary: '#0a1d53',
    bgSecondary: '#172554',
    borderColor: '#fb923c',
    glowColor: 'rgba(255, 103, 31, 0.35)',
    titleColor: '#ffffff',
    subtitleColor: '#e2e8f0',
    metaColor: '#fed7aa',
    badgeBg: '#ff671f',
    badgeText: '#ffffff',
    validityBg: 'rgba(255, 255, 255, 0.14)',
    validityBorder: 'rgba(253, 186, 116, 0.5)',
    validityText: '#ffedd5',
    buttonBg: '#ff671f',
    buttonText: '#ffffff',
    particleColors: ['#ff9933', '#ffffff', '#138808', '#fbbf24'],
  },
  independence_day: {
    badgeLabel: '🇮🇳 INDEPENDENCE DAY',
    animationStyle: 'tricolor',
    isDarkSurface: true,
    bgPrimary: '#0a1d53',
    bgSecondary: '#064e3b',
    borderColor: '#fb923c',
    glowColor: 'rgba(255, 103, 31, 0.35)',
    titleColor: '#ffffff',
    subtitleColor: '#e2e8f0',
    metaColor: '#fed7aa',
    badgeBg: '#ff671f',
    badgeText: '#ffffff',
    validityBg: 'rgba(255, 255, 255, 0.14)',
    validityBorder: 'rgba(253, 186, 116, 0.5)',
    validityText: '#ffedd5',
    buttonBg: '#ff671f',
    buttonText: '#ffffff',
    particleColors: ['#ff9933', '#ffffff', '#138808', '#fbbf24'],
  },
  eid_ul_fitr: {
    badgeLabel: '🌙 EID MUBARAK',
    animationStyle: 'crescent',
    isDarkSurface: true,
    bgPrimary: '#022c22',
    bgSecondary: '#065f46',
    borderColor: '#34d399',
    glowColor: 'rgba(16, 185, 129, 0.4)',
    titleColor: '#ffffff',
    subtitleColor: '#d1fae5',
    metaColor: '#fde68a',
    badgeBg: '#10b981',
    badgeText: '#022c22',
    validityBg: 'rgba(52, 211, 153, 0.2)',
    validityBorder: 'rgba(110, 231, 183, 0.5)',
    validityText: '#ecfdf5',
    buttonBg: '#34d399',
    buttonText: '#022c22',
    particleColors: ['#fde047', '#34d399', '#a7f3d0', '#ffffff'],
  },
  dussehra: {
    badgeLabel: '🏹 VIJAYADASHAMI',
    animationStyle: 'lanterns',
    isDarkSurface: true,
    bgPrimary: '#450a0a',
    bgSecondary: '#991b1b',
    borderColor: '#fca5a5',
    glowColor: 'rgba(220, 38, 38, 0.4)',
    titleColor: '#ffffff',
    subtitleColor: '#fee2e2',
    metaColor: '#fde68a',
    badgeBg: '#f59e0b',
    badgeText: '#450a0a',
    validityBg: 'rgba(254, 202, 202, 0.18)',
    validityBorder: 'rgba(252, 165, 165, 0.5)',
    validityText: '#fef2f2',
    buttonBg: '#fbbf24',
    buttonText: '#450a0a',
    particleColors: ['#fbbf24', '#f87171', '#fb923c', '#ffffff'],
  },
  makar_sankranti: {
    badgeLabel: '🪁 MAKAR SANKRANTI',
    animationStyle: 'kites',
    isDarkSurface: true,
    bgPrimary: '#7c2d12',
    bgSecondary: '#b45309',
    borderColor: '#fcd34d',
    glowColor: 'rgba(245, 158, 11, 0.4)',
    titleColor: '#ffffff',
    subtitleColor: '#fef3c7',
    metaColor: '#fde68a',
    badgeBg: '#f59e0b',
    badgeText: '#451a03',
    validityBg: 'rgba(254, 243, 199, 0.2)',
    validityBorder: 'rgba(252, 211, 77, 0.55)',
    validityText: '#fef3c7',
    buttonBg: '#fbbf24',
    buttonText: '#451a03',
    particleColors: ['#fde047', '#38bdf8', '#fb7185', '#ffffff'],
  },
  guru_nanak_jayanti: {
    badgeLabel: '🪯 GURPURAB',
    animationStyle: 'diyas',
    isDarkSurface: true,
    bgPrimary: '#78350f',
    bgSecondary: '#b45309',
    borderColor: '#fde047',
    glowColor: 'rgba(245, 158, 11, 0.4)',
    titleColor: '#ffffff',
    subtitleColor: '#fef3c7',
    metaColor: '#fde68a',
    badgeBg: '#fbbf24',
    badgeText: '#451a03',
    validityBg: 'rgba(254, 243, 199, 0.2)',
    validityBorder: 'rgba(253, 224, 71, 0.55)',
    validityText: '#fef3c7',
    buttonBg: '#fbbf24',
    buttonText: '#451a03',
    particleColors: ['#fde047', '#fb923c', '#ffffff'],
  },
  bihar_diwas: {
    badgeLabel: '🏛️ BIHAR DIWAS',
    animationStyle: 'heritage',
    isDarkSurface: true,
    bgPrimary: '#0a1d53',
    bgSecondary: '#1e3a8a',
    borderColor: '#38bdf8',
    glowColor: 'rgba(56, 189, 248, 0.35)',
    titleColor: '#ffffff',
    subtitleColor: '#dbeafe',
    metaColor: '#fde68a',
    badgeBg: '#f97316',
    badgeText: '#ffffff',
    validityBg: 'rgba(255, 255, 255, 0.16)',
    validityBorder: 'rgba(125, 211, 252, 0.5)',
    validityText: '#e0f2fe',
    buttonBg: '#f97316',
    buttonText: '#ffffff',
    particleColors: ['#38bdf8', '#fb923c', '#fde047', '#ffffff'],
  },
  gandhi_jayanti: {
    badgeLabel: '🕊️ GANDHI JAYANTI',
    animationStyle: 'tricolor',
    isDarkSurface: true,
    bgPrimary: '#1e293b',
    bgSecondary: '#334155',
    borderColor: '#cbd5e1',
    glowColor: 'rgba(148, 163, 184, 0.35)',
    titleColor: '#ffffff',
    subtitleColor: '#e2e8f0',
    metaColor: '#fed7aa',
    badgeBg: '#ea580c',
    badgeText: '#ffffff',
    validityBg: 'rgba(255, 255, 255, 0.16)',
    validityBorder: 'rgba(203, 213, 225, 0.5)',
    validityText: '#f1f5f9',
    buttonBg: '#ea580c',
    buttonText: '#ffffff',
    particleColors: ['#fb923c', '#ffffff', '#22c55e'],
  },
};

/**
 * Resolves the Exclusive Deals Card animated festival theme.
 * Strictly active from 4 days before each festival (`daysUntil === 4`) through
 * the festival day itself (`daysUntil === 0`). Afterward returns `null` so the
 * card transitions smoothly back to its default background.
 */
export function getDealCardFestivalTheme(
  targetDate: Date | string = new Date(),
  windowDaysBefore = 4
): DealCardFestivalTheme | null {
  const currentStr = toKolkataDateStr(targetDate);
  const currentYear = getKolkataYear(targetDate);
  const years = [currentYear - 1, currentYear, currentYear + 1];

  const candidates: DealCardFestivalTheme[] = [];

  for (const [festKey, festDef] of Object.entries(LUNISOLAR_FESTIVAL_CALENDAR)) {
    const palette = DEAL_CARD_FESTIVAL_PALETTES[festKey] || DEAL_CARD_FESTIVAL_PALETTES.diwali;
    for (const yr of years) {
      const yearDates = festDef.dates?.[yr];
      if (!yearDates) continue;
      const exactList: string[] = Array.isArray(yearDates.exact)
        ? yearDates.exact
        : [yearDates.end || yearDates.start];

      for (const exactDate of exactList) {
        const daysUntil = diffKolkataDays(currentStr, exactDate);
        if (daysUntil >= 0 && daysUntil <= windowDaysBefore) {
          candidates.push({
            ...palette,
            id: festKey,
            name: festDef.name,
            icon: festDef.icon,
            daysUntil,
            isFestivalDay: daysUntil === 0,
            exactDate,
          });
        }
      }
    }
  }

  for (const festDef of FIXED_ANNUAL_FESTIVALS) {
    const palette = DEAL_CARD_FESTIVAL_PALETTES[festDef.id] || DEAL_CARD_FESTIVAL_PALETTES.new_year;
    const mm = String(festDef.month).padStart(2, '0');
    const dd = String(festDef.day).padStart(2, '0');
    for (const yr of years) {
      const exactDate = `${yr}-${mm}-${dd}`;
      const daysUntil = diffKolkataDays(currentStr, exactDate);
      if (daysUntil >= 0 && daysUntil <= windowDaysBefore) {
        candidates.push({
          ...palette,
          id: festDef.id,
          name: festDef.name,
          icon: festDef.icon,
          daysUntil,
          isFestivalDay: daysUntil === 0,
          exactDate,
        });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.daysUntil - b.daysUntil);
  return candidates[0];
}

export function getFestiveGreetingPrefix(
  targetDate: Date | string = new Date(),
  baseGreeting: string = 'Welcome back'
): string {
  const ctx = getExactFestivalContext(targetDate);
  const fest = ctx.festival;
  if (!ctx.isFestivalToday || !fest) {
    return baseGreeting;
  }
  return `${fest.icon || '✨'} ${baseGreeting}`;
}
