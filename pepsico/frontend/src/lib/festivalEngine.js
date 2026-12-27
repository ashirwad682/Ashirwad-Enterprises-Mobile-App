/**
 * festivalEngine.js - Advanced Multi-Year Dynamic Festival Detection Engine (Frontend)
 * 
 * Provides automated detection of current and upcoming Indian national and regional
 * festivals (with special prominence for Bihar & Eastern India regional celebrations
 * such as Chhath Puja, Makar Sankranti, and Bihar Diwas).
 */

const LUNISOLAR_FESTIVAL_CALENDAR = {
  chhath_puja: {
    name: 'Chhath Puja',
    hindiName: 'छठ महापर्व',
    icon: '🌅',
    category: 'regional_bihar',
    leadDays: 6,
    durationDays: 4,
    conclusionHour: 12, // Concludes after morning Usha Arghya & Parana at sunrise
    theme: {
      gradient: 'linear-gradient(135deg, #f97316 0%, #ea580c 50%, #c2410c 100%)',
      glow: 'rgba(249, 115, 22, 0.45)',
      border: 'rgba(251, 146, 60, 0.8)',
      badgeBg: 'linear-gradient(135deg, #ffedd5 0%, #fef3c7 100%)',
      badgeText: '#9a3412',
      badgeLabel: '🌅 CHHATH MAHAPARV'
    },
    dates: {
      2024: { start: '2024-11-05', end: '2024-11-08' },
      2025: { start: '2025-10-25', end: '2025-10-28' },
      2026: { start: '2026-11-13', end: '2026-11-16' },
      2027: { start: '2027-11-02', end: '2027-11-05' },
      2028: { start: '2028-10-21', end: '2028-10-24' },
      2029: { start: '2029-11-09', end: '2029-11-12' },
      2030: { start: '2030-10-30', end: '2030-11-02' },
      2031: { start: '2031-11-18', end: '2031-11-21' },
      2032: { start: '2032-11-06', end: '2032-11-09' }
    },
    wishes: {
      active: '🌅 Shubh Chhath Mahaparv to you, your family, and your wholesale enterprise! May Lord Surya and Chhathi Maiya bless your business with prosperity, abundance, and successful trade.',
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
      badgeBg: 'linear-gradient(135deg, #fef3c7 0%, #fffbeb 100%)',
      badgeText: '#92400e',
      badgeLabel: '🪔 SHUBH DEEPAWALI'
    },
    dates: {
      2024: { start: '2024-10-29', end: '2024-11-02' },
      2025: { start: '2025-10-18', end: '2025-10-22' },
      2026: { start: '2026-11-06', end: '2026-11-10' },
      2027: { start: '2027-10-27', end: '2027-10-31' },
      2028: { start: '2028-10-15', end: '2028-10-19' },
      2029: { start: '2029-11-03', end: '2029-11-07' },
      2030: { start: '2030-10-24', end: '2030-10-28' },
      2031: { start: '2031-11-12', end: '2031-11-16' },
      2032: { start: '2032-10-30', end: '2032-11-03' }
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
      badgeBg: 'linear-gradient(135deg, #fee2e2 0%, #fef2f2 100%)',
      badgeText: '#991b1b',
      badgeLabel: '🏹 SHUBH VIJAYADASHAMI'
    },
    dates: {
      2024: { start: '2024-10-09', end: '2024-10-13' },
      2025: { start: '2025-09-29', end: '2025-10-03' },
      2026: { start: '2026-10-17', end: '2026-10-21' },
      2027: { start: '2027-10-07', end: '2027-10-11' },
      2028: { start: '2028-09-26', end: '2028-09-30' },
      2029: { start: '2029-10-15', end: '2029-10-19' },
      2030: { start: '2030-10-04', end: '2030-10-08' },
      2031: { start: '2031-10-23', end: '2031-10-27' },
      2032: { start: '2032-10-12', end: '2032-10-16' }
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
      badgeBg: 'linear-gradient(135deg, #fce7f3 0%, #ede9fe 100%)',
      badgeText: '#831843',
      badgeLabel: '🎨 HAPPY HOLI'
    },
    dates: {
      2024: { start: '2024-03-24', end: '2024-03-26' },
      2025: { start: '2025-03-13', end: '2025-03-15' },
      2026: { start: '2026-03-03', end: '2026-03-05' },
      2027: { start: '2027-03-22', end: '2027-03-24' },
      2028: { start: '2028-03-10', end: '2028-03-12' },
      2029: { start: '2029-02-28', end: '2029-03-02' },
      2030: { start: '2030-03-19', end: '2030-03-21' },
      2031: { start: '2031-03-08', end: '2031-03-10' },
      2032: { start: '2032-03-26', end: '2032-03-28' }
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
      badgeBg: 'linear-gradient(135deg, #d1fae5 0%, #ecfdf5 100%)',
      badgeText: '#065f46',
      badgeLabel: '🌙 EID MUBARAK'
    },
    dates: {
      2024: { start: '2024-04-10', end: '2024-04-12' },
      2025: { start: '2025-03-30', end: '2025-04-01' },
      2026: { start: '2026-03-20', end: '2026-03-22' },
      2027: { start: '2027-03-09', end: '2027-03-11' },
      2028: { start: '2028-02-26', end: '2028-02-28' },
      2029: { start: '2029-02-15', end: '2029-02-17' },
      2030: { start: '2030-02-04', end: '2030-02-06' },
      2031: { start: '2031-01-25', end: '2031-01-27' },
      2032: { start: '2032-01-14', end: '2032-01-16' }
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
  },

  eid_ul_adha: {
    name: 'Eid ul-Adha',
    hindiName: 'ईद-उल-अज़हा मुबारक',
    icon: '🕌',
    category: 'national',
    leadDays: 3,
    durationDays: 2,
    theme: {
      gradient: 'linear-gradient(135deg, #0d9488 0%, #14b8a6 50%, #0f766e 100%)',
      glow: 'rgba(20, 184, 166, 0.45)',
      border: 'rgba(45, 212, 191, 0.8)',
      badgeBg: 'linear-gradient(135deg, #ccfbf1 0%, #f0fdfa 100%)',
      badgeText: '#115e59',
      badgeLabel: '🕌 EID-UL-ADHA MUBARAK'
    },
    dates: {
      2024: { start: '2024-06-16', end: '2024-06-18' },
      2025: { start: '2025-06-06', end: '2025-06-08' },
      2026: { start: '2026-05-26', end: '2026-05-28' },
      2027: { start: '2027-05-16', end: '2027-05-18' },
      2028: { start: '2028-05-05', end: '2028-05-07' },
      2029: { start: '2029-04-24', end: '2029-04-26' },
      2030: { start: '2030-04-13', end: '2030-04-15' },
      2031: { start: '2031-04-03', end: '2031-04-05' },
      2032: { start: '2032-03-22', end: '2032-03-24' }
    },
    wishes: {
      active: '🕌 Eid ul-Adha Mubarak! Wishing you and your family immense peace, happiness, and thriving commercial success.',
      upcoming: '🕌 Advance Eid ul-Adha greetings! Ensure timely restock of refreshing beverages and packaged snacks for festive celebrations.'
    },
    quickActions: [
      'Festive Wholesale Beverage Offers',
      'Check Delivery Route Timelines',
      'Track Live Fleet Dispatch'
    ]
  },

  raksha_bandhan: {
    name: 'Raksha Bandhan',
    hindiName: 'रक्षाबंधन पर्व',
    icon: '🧵',
    category: 'national',
    leadDays: 3,
    durationDays: 1,
    theme: {
      gradient: 'linear-gradient(135deg, #f59e0b 0%, #ef4444 60%, #b91c1c 100%)',
      glow: 'rgba(245, 158, 11, 0.45)',
      border: 'rgba(252, 211, 77, 0.8)',
      badgeBg: 'linear-gradient(135deg, #fef3c7 0%, #fee2e2 100%)',
      badgeText: '#991b1b',
      badgeLabel: '🧵 SHUBH RAKSHABANDHAN'
    },
    dates: {
      2024: { start: '2024-08-19', end: '2024-08-19' },
      2025: { start: '2025-08-09', end: '2025-08-09' },
      2026: { start: '2026-08-28', end: '2026-08-28' },
      2027: { start: '2027-08-17', end: '2027-08-17' },
      2028: { start: '2028-08-05', end: '2028-08-05' },
      2029: { start: '2029-08-24', end: '2029-08-24' },
      2030: { start: '2030-08-13', end: '2030-08-13' }
    },
    wishes: {
      active: '🧵 Happy Raksha Bandhan! Celebrating the cherished bond of trust and protection. Wishing you and your business lasting prosperity and growth.',
      upcoming: '🧵 Advance Raksha Bandhan wishes! Prepare for high retail gift and celebration purchases with bulk snack packs and soft drinks.'
    },
    quickActions: [
      'Browse Festive Gift Packs',
      'Check Wholesale Snack Offers',
      'Same-Day Express Dispatch'
    ]
  },

  janmashtami: {
    name: 'Krishna Janmashtami',
    hindiName: 'श्रीकृष्ण जन्माष्टमी',
    icon: '🦚',
    category: 'national',
    leadDays: 3,
    durationDays: 1,
    theme: {
      gradient: 'linear-gradient(135deg, #0284c7 0%, #0369a1 50%, #075985 100%)',
      glow: 'rgba(2, 132, 199, 0.45)',
      border: 'rgba(56, 189, 248, 0.8)',
      badgeBg: 'linear-gradient(135deg, #e0f2fe 0%, #f0f9ff 100%)',
      badgeText: '#075985',
      badgeLabel: '🦚 SHUBH JANMASHTAMI'
    },
    dates: {
      2024: { start: '2024-08-26', end: '2024-08-26' },
      2025: { start: '2025-08-16', end: '2025-08-16' },
      2026: { start: '2026-09-04', end: '2026-09-04' },
      2027: { start: '2027-08-25', end: '2027-08-25' },
      2028: { start: '2028-08-13', end: '2028-08-13' },
      2029: { start: '2029-09-01', end: '2029-09-01' },
      2030: { start: '2030-08-21', end: '2030-08-21' }
    },
    wishes: {
      active: '🦚 Shubh Krishna Janmashtami! May Lord Krishna shower blessings of wisdom, abundance, and prosperity upon you and your business.',
      upcoming: '🦚 Advance Janmashtami greetings! Ensure your inventory is prepared for seasonal retail restock demands.'
    },
    quickActions: [
      'Janmashtami Wholesale Slabs',
      'Check Dispatch Timelines',
      'View Full Product Catalog'
    ]
  }
};

const FIXED_ANNUAL_FESTIVALS = [
  {
    id: 'new_year',
    name: 'New Year Celebration',
    hindiName: 'नव वर्ष की शुभकामनाएं',
    icon: '✨',
    category: 'national',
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
      badgeBg: 'linear-gradient(135deg, #ede9fe 0%, #fdf2f8 100%)',
      badgeText: '#4c1d95',
      badgeLabel: '✨ HAPPY NEW YEAR'
    },
    wishes: {
      active: '✨ Happy New Year! Wishing you and your wholesale enterprise remarkable commercial growth, strong margins, and great prosperity throughout the coming year.',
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
    category: 'regional_bihar',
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
      badgeBg: 'linear-gradient(135deg, #ffedd5 0%, #fef3c7 100%)',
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
    category: 'national',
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
      badgeBg: 'linear-gradient(135deg, #fff7ed 0%, #f0fdf4 100%)',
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
    category: 'regional_bihar',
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
      badgeBg: 'linear-gradient(135deg, #eff6ff 0%, #fff7ed 100%)',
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
    category: 'national',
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
      badgeBg: 'linear-gradient(135deg, #fff7ed 0%, #f0fdf4 100%)',
      badgeText: '#0a1d53',
      badgeLabel: '🇮🇳 HAPPY INDEPENDENCE DAY'
    },
    wishes: {
      active: '🇮🇳 Happy Independence Day! Celebrating India’s commercial strength, freedom, and enterprise. Wishing all partner distributors enduring growth.',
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
    category: 'national',
    month: 10,
    day: 2,
    startMonth: 10,
    startDay: 2,
    endMonth: 10,
    endDay: 2,
    leadDays: 2,
    theme: {
      gradient: 'linear-gradient(135deg, #475569 0%, #334155 50%, #1e293b 100%)',
      glow: 'rgba(71, 85, 105, 0.35)',
      border: 'rgba(148, 163, 184, 0.7)',
      badgeBg: 'linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%)',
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
    category: 'national',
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
      badgeBg: 'linear-gradient(135deg, #fee2e2 0%, #f0fdf4 100%)',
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

/**
 * Normalizes any Date or timestamp into 'YYYY-MM-DD' formatted in Asia/Kolkata timezone.
 */
export function toKolkataDateStr(targetDate = new Date()) {
  const d = new Date(targetDate);
  if (isNaN(d.getTime())) return '';
  try {
    return d.toLocaleDateString('en-CA', { timeZone: BUSINESS_TIMEZONE });
  } catch {
    const istMs = d.getTime() + (5 * 60 + 30) * 60 * 1000;
    const istDate = new Date(istMs);
    const y = istDate.getUTCFullYear();
    const m = String(istDate.getUTCMonth() + 1).padStart(2, '0');
    const day = String(istDate.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}

/**
 * Extracts year in Asia/Kolkata timezone.
 */
export function getKolkataYear(targetDate = new Date()) {
  const str = toKolkataDateStr(targetDate);
  return str ? parseInt(str.slice(0, 4), 10) : new Date().getFullYear();
}

/**
 * Extracts hour (0-23) in Asia/Kolkata timezone.
 */
export function getKolkataHour(targetDate = new Date()) {
  const d = new Date(targetDate);
  if (isNaN(d.getTime())) return 0;
  const timeStr = d.toLocaleTimeString('en-US', { timeZone: BUSINESS_TIMEZONE, hour12: false, hour: '2-digit' });
  return parseInt(timeStr, 10) || 0;
}

/**
 * Calculates calendar day difference between two YYYY-MM-DD date strings (d2 - d1).
 */
export function diffKolkataDays(dateStr1, dateStr2) {
  if (!dateStr1 || !dateStr2) return 0;
  const [y1, m1, d1] = dateStr1.split('-').map(Number);
  const [y2, m2, d2] = dateStr2.split('-').map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
}

/**
 * Resolves all active, upcoming, and expired festivals for a target date in Asia/Kolkata timezone.
 * 
 * Strict Expiry Rule:
 * Festival greetings, banners, and messages are active ONLY when current date is within [startDate, endDate].
 * Once endDate has passed (or conclusionHour on final day), the festival is marked 'expired' and deactivated.
 */
export function getFestivalContext(targetDate = new Date()) {
  const currentStr = toKolkataDateStr(targetDate);
  const currentYear = getKolkataYear(targetDate);
  const currentHour = getKolkataHour(targetDate);

  const activeFestivals = [];
  const upcomingFestivals = [];
  const expiredFestivals = [];

  // 1. Process Lunisolar Festivals (Multi-year accurately calculated)
  for (const [festKey, festDef] of Object.entries(LUNISOLAR_FESTIVAL_CALENDAR)) {
    const yearsToCheck = [currentYear - 1, currentYear, currentYear + 1];

    for (const yr of yearsToCheck) {
      const yearDates = festDef.dates[yr];
      if (!yearDates) continue;

      const startDate = yearDates.start;
      const endDate = yearDates.end;
      const leadDays = festDef.leadDays || 4;

      const isPastEndDate = currentStr > endDate;
      const isPastConclusionHour = currentStr === endDate && festDef.conclusionHour !== undefined && currentHour >= festDef.conclusionHour;
      const isExpired = isPastEndDate || isPastConclusionHour;
      const isCurrentlyActive = currentStr >= startDate && currentStr <= endDate && !isPastConclusionHour;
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
      } else if (isExpired && diffKolkataDays(endDate, currentStr) <= 30) {
        expiredFestivals.push({
          ...baseFest,
          status: 'expired',
          daysSinceEnded: Math.max(0, diffKolkataDays(endDate, currentStr)),
          isExpired: true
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
      const isPastEndDate = currentStr > endDate;
      const isPastConclusionHour = currentStr === endDate && festDef.conclusionHour !== undefined && currentHour >= festDef.conclusionHour;
      const isExpired = isPastEndDate || isPastConclusionHour;
      const isCurrentlyActive = currentStr >= startDate && currentStr <= endDate && !isPastConclusionHour;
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
      } else if (isExpired && diffKolkataDays(endDate, currentStr) <= 30) {
        expiredFestivals.push({
          ...baseFest,
          status: 'expired',
          daysSinceEnded: diffKolkataDays(endDate, currentStr),
          isExpired: true
        });
      }
    }
  }

  const prioritySort = (a, b) => {
    if (a.category === 'regional_bihar' && b.category !== 'regional_bihar') return -1;
    if (b.category === 'regional_bihar' && a.category !== 'regional_bihar') return 1;
    return (a.daysUntil || 0) - (b.daysUntil || 0);
  };

  activeFestivals.sort(prioritySort);
  upcomingFestivals.sort(prioritySort);

  // Active festival only for greeting/banner display
  const currentFestival = activeFestivals[0] || null;
  const isFestivalActive = Boolean(currentFestival);

  return {
    timezone: BUSINESS_TIMEZONE,
    currentDateStr: currentStr,
    hasFestival: isFestivalActive,
    isFestivalActive,
    isFestivalUpcoming: upcomingFestivals.length > 0 && !isFestivalActive,
    currentFestival,
    upcomingFestival: upcomingFestivals[0] || null,
    // activeOrUpcomingFestival is currentFestival if active, otherwise null for greeting safety
    activeOrUpcomingFestival: currentFestival,
    allActiveFestivals: activeFestivals,
    allUpcomingFestivals: upcomingFestivals,
    expiredFestivals
  };
}

/**
 * Formats a dynamic festival-aware greeting banner string.
 * Strictly returns baseTimeGreeting (e.g. 'Good Morning') if no festival is currently active.
 */
export function getFestiveGreetingPrefix(targetDate = new Date(), baseTimeGreeting = 'Hello') {
  const ctx = getFestivalContext(targetDate);
  const fest = ctx.currentFestival;

  // STRICT REQUIREMENT: Only display festival greetings during the actual active period.
  // When expired or between festivals, return the normal professional greeting immediately.
  if (!ctx.isFestivalActive || !fest || fest.status !== 'active') {
    return baseTimeGreeting;
  }

  return `${fest.icon} ${fest.hindiName || fest.name} Greetings • ${baseTimeGreeting}`;
}

/**
 * Detects if a query asks about a specific festival and returns its current status
 * (active, expired, upcoming, or null).
 */
export function checkFestivalQueryStatus(queryText, targetDate = new Date()) {
  if (!queryText || typeof queryText !== 'string') return null;
  const lower = queryText.toLowerCase();

  const FEST_KEYWORDS = {
    chhath_puja: ['chhath', 'chhat', 'chath', 'chhathi maiya'],
    diwali: ['diwali', 'deepavali', 'dhanteras', 'deepawali'],
    dussehra: ['dussehra', 'durga puja', 'vijayadashami', 'dashami', 'navratri'],
    holi: ['holi', 'dhulandi', 'rangwali'],
    eid_ul_fitr: ['eid ul-fitr', 'eid-ul-fitr', 'eid ul fitr', 'ramadan eid', 'meethi eid'],
    eid_ul_adha: ['eid ul-adha', 'eid-ul-adha', 'eid ul adha', 'bakrid', 'bakra eid'],
    raksha_bandhan: ['raksha bandhan', 'rakshabandhan', 'rakhi'],
    janmashtami: ['janmashtami', 'gokulashtami', 'krishna janmashtami'],
    makar_sankranti: ['makar sankranti', 'sankranti', 'pongal', 'lohri', 'khichdi'],
    bihar_diwas: ['bihar diwas', 'bihar day'],
    new_year: ['new year', 'happy new year', 'nawa saal'],
    republic_day: ['republic day', '26 january', '26th january', 'gantantra diwas'],
    independence_day: ['independence day', '15 august', '15th august', 'swatantrata diwas'],
    gandhi_jayanti: ['gandhi jayanti', '2 october', '2nd october'],
    christmas: ['christmas', 'xmas', 'bada din']
  };

  let matchedId = null;
  for (const [id, terms] of Object.entries(FEST_KEYWORDS)) {
    if (terms.some(t => lower.includes(t))) {
      matchedId = id;
      break;
    }
  }

  if (!matchedId) return null;

  const ctx = getFestivalContext(targetDate);
  const activeMatch = ctx.allActiveFestivals.find(f => f.id === matchedId);
  if (activeMatch) {
    return {
      festival: activeMatch,
      status: 'active',
      isActive: true,
      isExpired: false
    };
  }

  const expiredMatch = ctx.expiredFestivals.find(f => f.id === matchedId);
  if (expiredMatch) {
    return {
      festival: expiredMatch,
      status: 'expired',
      isActive: false,
      isExpired: true
    };
  }

  const upcomingMatch = ctx.allUpcomingFestivals.find(f => f.id === matchedId);
  if (upcomingMatch) {
    return {
      festival: upcomingMatch,
      status: 'upcoming',
      isActive: false,
      isExpired: false
    };
  }

  return null;
}

const DEAL_CARD_FESTIVAL_PALETTES = {
  new_year: {
    badgeLabel: '✨ NEW YEAR 2027',
    animationStyle: 'fireworks',
    isDarkSurface: true,
    bgGradient: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #312e81 100%)',
    borderColor: '#fbbf24',
    titleColor: '#ffffff',
    subtitleColor: '#e2e8f0',
    specBg: 'rgba(15, 23, 42, 0.55)',
    specBorder: 'rgba(251, 191, 36, 0.35)',
    specLabelColor: '#fde68a',
    specValueColor: '#ffffff',
    badgeBg: '#fbbf24',
    badgeText: '#0f172a',
    particleColors: ['#fbbf24', '#f472b6', '#38bdf8', '#fde047']
  },
  diwali: {
    badgeLabel: '🪔 SHUBH DEEPAWALI',
    animationStyle: 'diyas',
    isDarkSurface: true,
    bgGradient: 'linear-gradient(135deg, #451a03 0%, #7c2d12 55%, #9a3412 100%)',
    borderColor: '#f59e0b',
    titleColor: '#fffbeb',
    subtitleColor: '#fed7aa',
    specBg: 'rgba(69, 26, 3, 0.55)',
    specBorder: 'rgba(251, 191, 36, 0.38)',
    specLabelColor: '#fde68a',
    specValueColor: '#ffffff',
    badgeBg: '#fbbf24',
    badgeText: '#451a03',
    particleColors: ['#fbbf24', '#fb923c', '#fde047', '#f97316']
  },
  chhath_puja: {
    badgeLabel: '🌅 CHHATH MAHAPARV',
    animationStyle: 'surya',
    isDarkSurface: true,
    bgGradient: 'linear-gradient(135deg, #7c2d12 0%, #c2410c 55%, #d97706 100%)',
    borderColor: '#fb923c',
    titleColor: '#ffffff',
    subtitleColor: '#ffedd5',
    specBg: 'rgba(124, 45, 18, 0.55)',
    specBorder: 'rgba(253, 186, 116, 0.4)',
    specLabelColor: '#fde68a',
    specValueColor: '#ffffff',
    badgeBg: '#fbbf24',
    badgeText: '#7c2d12',
    particleColors: ['#fde047', '#fb923c', '#f59e0b', '#ffffff']
  },
  holi: {
    badgeLabel: '🎨 HAPPY HOLI',
    animationStyle: 'holi',
    isDarkSurface: true,
    bgGradient: 'linear-gradient(135deg, #3b0764 0%, #701a75 55%, #831843 100%)',
    borderColor: '#f472b6',
    titleColor: '#ffffff',
    subtitleColor: '#fae8ff',
    specBg: 'rgba(59, 7, 100, 0.55)',
    specBorder: 'rgba(244, 114, 182, 0.4)',
    specLabelColor: '#f9a8d4',
    specValueColor: '#ffffff',
    badgeBg: '#ec4899',
    badgeText: '#ffffff',
    particleColors: ['#ec4899', '#22d3ee', '#facc15', '#a3e635']
  },
  christmas: {
    badgeLabel: '🎄 MERRY CHRISTMAS',
    animationStyle: 'snow',
    isDarkSurface: true,
    bgGradient: 'linear-gradient(135deg, #064e3b 0%, #14532d 60%, #7f1d1d 100%)',
    borderColor: '#fca5a5',
    titleColor: '#ffffff',
    subtitleColor: '#dcfce7',
    specBg: 'rgba(6, 78, 59, 0.58)',
    specBorder: 'rgba(254, 202, 202, 0.35)',
    specLabelColor: '#fef08a',
    specValueColor: '#ffffff',
    badgeBg: '#dc2626',
    badgeText: '#ffffff',
    particleColors: ['#ffffff', '#fca5a5', '#fde047', '#86efac']
  },
  republic_day: {
    badgeLabel: '🇮🇳 REPUBLIC DAY',
    animationStyle: 'tricolor',
    isDarkSurface: true,
    bgGradient: 'linear-gradient(135deg, #0a1d53 0%, #172554 55%, #064e3b 100%)',
    borderColor: '#fb923c',
    titleColor: '#ffffff',
    subtitleColor: '#e2e8f0',
    specBg: 'rgba(10, 29, 83, 0.55)',
    specBorder: 'rgba(253, 186, 116, 0.4)',
    specLabelColor: '#fed7aa',
    specValueColor: '#ffffff',
    badgeBg: '#ff671f',
    badgeText: '#ffffff',
    particleColors: ['#ff9933', '#ffffff', '#138808', '#fbbf24']
  },
  independence_day: {
    badgeLabel: '🇮🇳 INDEPENDENCE DAY',
    animationStyle: 'tricolor',
    isDarkSurface: true,
    bgGradient: 'linear-gradient(135deg, #0a1d53 0%, #172554 55%, #064e3b 100%)',
    borderColor: '#fb923c',
    titleColor: '#ffffff',
    subtitleColor: '#e2e8f0',
    specBg: 'rgba(10, 29, 83, 0.55)',
    specBorder: 'rgba(253, 186, 116, 0.4)',
    specLabelColor: '#fed7aa',
    specValueColor: '#ffffff',
    badgeBg: '#ff671f',
    badgeText: '#ffffff',
    particleColors: ['#ff9933', '#ffffff', '#138808', '#fbbf24']
  },
  eid_ul_fitr: {
    badgeLabel: '🌙 EID MUBARAK',
    animationStyle: 'crescent',
    isDarkSurface: true,
    bgGradient: 'linear-gradient(135deg, #022c22 0%, #064e3b 60%, #047857 100%)',
    borderColor: '#34d399',
    titleColor: '#ffffff',
    subtitleColor: '#d1fae5',
    specBg: 'rgba(2, 44, 34, 0.58)',
    specBorder: 'rgba(110, 231, 183, 0.4)',
    specLabelColor: '#fde68a',
    specValueColor: '#ffffff',
    badgeBg: '#10b981',
    badgeText: '#022c22',
    particleColors: ['#fde047', '#34d399', '#a7f3d0', '#ffffff']
  },
  dussehra: {
    badgeLabel: '🏹 VIJAYADASHAMI',
    animationStyle: 'lanterns',
    isDarkSurface: true,
    bgGradient: 'linear-gradient(135deg, #450a0a 0%, #991b1b 60%, #b45309 100%)',
    borderColor: '#fca5a5',
    titleColor: '#ffffff',
    subtitleColor: '#fee2e2',
    specBg: 'rgba(69, 10, 10, 0.55)',
    specBorder: 'rgba(252, 165, 165, 0.4)',
    specLabelColor: '#fde68a',
    specValueColor: '#ffffff',
    badgeBg: '#fbbf24',
    badgeText: '#450a0a',
    particleColors: ['#fbbf24', '#f87171', '#fb923c', '#ffffff']
  },
  makar_sankranti: {
    badgeLabel: '🪁 MAKAR SANKRANTI',
    animationStyle: 'kites',
    isDarkSurface: true,
    bgGradient: 'linear-gradient(135deg, #7c2d12 0%, #b45309 60%, #0284c7 100%)',
    borderColor: '#fcd34d',
    titleColor: '#ffffff',
    subtitleColor: '#fef3c7',
    specBg: 'rgba(124, 45, 18, 0.55)',
    specBorder: 'rgba(252, 211, 77, 0.45)',
    specLabelColor: '#fde68a',
    specValueColor: '#ffffff',
    badgeBg: '#fbbf24',
    badgeText: '#451a03',
    particleColors: ['#fde047', '#38bdf8', '#fb7185', '#ffffff']
  },
  bihar_diwas: {
    badgeLabel: '🏛️ BIHAR DIWAS',
    animationStyle: 'heritage',
    isDarkSurface: true,
    bgGradient: 'linear-gradient(135deg, #0a1d53 0%, #1e3a8a 60%, #7c2d12 100%)',
    borderColor: '#38bdf8',
    titleColor: '#ffffff',
    subtitleColor: '#dbeafe',
    specBg: 'rgba(10, 29, 83, 0.55)',
    specBorder: 'rgba(125, 211, 252, 0.4)',
    specLabelColor: '#fde68a',
    specValueColor: '#ffffff',
    badgeBg: '#f97316',
    badgeText: '#ffffff',
    particleColors: ['#38bdf8', '#fb923c', '#fde047', '#ffffff']
  },
  gandhi_jayanti: {
    badgeLabel: '🕊️ GANDHI JAYANTI',
    animationStyle: 'tricolor',
    isDarkSurface: true,
    bgGradient: 'linear-gradient(135deg, #1e293b 0%, #334155 60%, #475569 100%)',
    borderColor: '#cbd5e1',
    titleColor: '#ffffff',
    subtitleColor: '#e2e8f0',
    specBg: 'rgba(30, 41, 59, 0.58)',
    specBorder: 'rgba(203, 213, 225, 0.4)',
    specLabelColor: '#fed7aa',
    specValueColor: '#ffffff',
    badgeBg: '#ea580c',
    badgeText: '#ffffff',
    particleColors: ['#fb923c', '#ffffff', '#22c55e']
  }
};

const EXACT_LUNISOLAR_PEAK_MAP = {
  guru_nanak_jayanti: { 2024: '2024-11-15', 2025: '2025-11-05', 2026: '2026-11-24', 2027: '2027-11-14', 2028: '2028-11-02' },
  chhath_puja: { 2024: '2024-11-07', 2025: '2025-10-27', 2026: '2026-11-15', 2027: '2027-11-04', 2028: '2028-10-23', 2029: '2029-11-11', 2030: '2030-11-01' },
  diwali: { 2024: '2024-11-01', 2025: '2025-10-20', 2026: '2026-11-08', 2027: '2027-10-29', 2028: '2028-10-17' },
  dussehra: { 2024: '2024-10-12', 2025: '2025-10-02', 2026: '2026-10-20', 2027: '2027-10-09', 2028: '2028-09-28' },
  holi: { 2024: '2024-03-25', 2025: '2025-03-14', 2026: '2026-03-04', 2027: '2027-03-22', 2028: '2028-03-11' },
  eid_ul_fitr: { 2024: '2024-04-11', 2025: '2025-03-31', 2026: '2026-03-21', 2027: '2027-03-10', 2028: '2028-02-27' }
};

/**
 * Resolves the animated festival theme for Dashboard Offer cards.
 * Active strictly from 4 days before the festival through the festival day.
 */
export function getDealCardFestivalTheme(targetDate = new Date(), windowDaysBefore = 4) {
  const currentStr = toKolkataDateStr(targetDate);
  const currentYear = getKolkataYear(targetDate);
  const years = [currentYear - 1, currentYear, currentYear + 1];
  const candidates = [];

  for (const [festKey, festDef] of Object.entries(LUNISOLAR_FESTIVAL_CALENDAR)) {
    const palette = DEAL_CARD_FESTIVAL_PALETTES[festKey] || DEAL_CARD_FESTIVAL_PALETTES.diwali;
    for (const yr of years) {
      const yearDates = festDef.dates?.[yr];
      if (!yearDates) continue;
      const exactDate = EXACT_LUNISOLAR_PEAK_MAP[festKey]?.[yr] || yearDates.end || yearDates.start;
      const daysUntil = diffKolkataDays(currentStr, exactDate);
      if (daysUntil >= 0 && daysUntil <= windowDaysBefore) {
        candidates.push({
          ...palette,
          id: festKey,
          name: festDef.name,
          icon: festDef.icon,
          daysUntil,
          isFestivalDay: daysUntil === 0,
          exactDate
        });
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
          exactDate
        });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.daysUntil - b.daysUntil);
  return candidates[0];
}

