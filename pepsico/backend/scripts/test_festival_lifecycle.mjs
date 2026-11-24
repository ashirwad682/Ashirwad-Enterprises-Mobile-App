import {
  getFestivalContext,
  getFestiveGreetingPrefix,
  checkFestivalQueryStatus,
  toKolkataDateStr,
  getKolkataYear,
  diffKolkataDays,
  BUSINESS_TIMEZONE
} from '../lib/festivalEngine.js';
import assert from 'assert';

console.log('--- TESTING FESTIVAL LIFECYCLE & TIMEZONE ACCURACY ---');

// 1. Timezone verification
assert.strictEqual(BUSINESS_TIMEZONE, 'Asia/Kolkata', 'Timezone must be Asia/Kolkata');

// UTC 2026-11-17 19:00:00 is 2026-11-18 00:30:00 IST
const testDateUTC = new Date('2026-11-17T19:00:00Z');
const istDateStr = toKolkataDateStr(testDateUTC);
assert.strictEqual(istDateStr, '2026-11-18', 'Kolkata date must roll over correctly at 18:30 UTC');
console.log('✓ Timezone normalization to Asia/Kolkata verified');

// 2. Lunisolar Festival Expiry Test (Chhath Puja 2026 is 2026-11-13 to 2026-11-16)
// On 2026-11-15 (active - Sandhya Arghya)
const activeChhathDate = new Date('2026-11-15T16:00:00+05:30');
const activeCtx = getFestivalContext(activeChhathDate);
assert.strictEqual(activeCtx.isFestivalActive, true, 'Chhath Puja should be active on 2026-11-15');
assert.strictEqual(activeCtx.currentFestival?.id, 'chhath_puja');
const activeGreeting = getFestiveGreetingPrefix(activeChhathDate, 'Good Evening');
assert.ok(activeGreeting.includes('छठ') || activeGreeting.includes('Chhath'), 'Active greeting must contain festive wish');
console.log('✓ Active festival correctly recognized during festival period:', activeGreeting);

// On 2026-11-17 (day after Chhath Puja ended on Nov 16)
const expiredChhathDate = new Date('2026-11-17T17:04:53+05:30');
const expiredCtx = getFestivalContext(expiredChhathDate);
assert.strictEqual(expiredCtx.isFestivalActive, false, 'Festival must NOT be active after end date');
assert.strictEqual(expiredCtx.currentFestival, null, 'currentFestival must be null after expiration');
assert.strictEqual(expiredCtx.activeOrUpcomingFestival, null, 'activeOrUpcomingFestival must be null for greeting safety');

// Greeting must immediately revert to normal professional greeting
const expiredGreeting = getFestiveGreetingPrefix(expiredChhathDate, 'Good Evening');
assert.strictEqual(expiredGreeting, 'Good Evening', 'Greeting must immediately revert to standard time greeting');
console.log('✓ Greeting immediately reverts to standard greeting after expiration:', expiredGreeting);

// Check that Chhath is listed in expiredFestivals
const chhathExpired = expiredCtx.expiredFestivals.find(f => f.id === 'chhath_puja');
assert.ok(chhathExpired, 'Expired festival must be tracked in expiredFestivals');
assert.strictEqual(chhathExpired.daysSinceEnded, 1, 'Should record 1 day since ended');
console.log('✓ Expired festival tracked with daysSinceEnded =', chhathExpired.daysSinceEnded);

// 3. Festival Query Detection on Expired Festival
const queryExpired = checkFestivalQueryStatus('Happy Chhath Puja!', expiredChhathDate);
assert.ok(queryExpired, 'Query detector must match Chhath query');
assert.strictEqual(queryExpired.isExpired, true, 'Query on 2026-11-17 must be detected as expired');
assert.strictEqual(queryExpired.isActive, false, 'Expired query must not be active');
console.log('✓ checkFestivalQueryStatus correctly flags expired festival query');

// 4. Fixed Solar Festival Expiry Test (Republic Day: Jan 26)
const repDayActive = new Date('2026-01-26T14:00:00+05:30');
const repDayCtx = getFestivalContext(repDayActive);
assert.strictEqual(repDayCtx.isFestivalActive, true, 'Republic Day must be active on Jan 26');

const repDayExpired = new Date('2026-01-27T08:00:00+05:30');
const repDayExpiredCtx = getFestivalContext(repDayExpired);
assert.strictEqual(repDayExpiredCtx.isFestivalActive, false, 'Republic Day must be expired on Jan 27');
const repDayGreeting = getFestiveGreetingPrefix(repDayExpired, 'Good Morning');
assert.strictEqual(repDayGreeting, 'Good Morning', 'Republic Day greeting must expire on Jan 27');
console.log('✓ Fixed solar festival lifecycle and expiration verified');

// 5. Test Diwali 2026 (Nov 8 to Nov 10)
const postDiwaliDate = new Date('2026-11-12T10:00:00+05:30');
const diwaliExpiredCtx = getFestivalContext(postDiwaliDate);
assert.strictEqual(diwaliExpiredCtx.isFestivalActive, false, 'Diwali must be expired on Nov 12');
const diwaliQuery = checkFestivalQueryStatus('Happy Diwali', postDiwaliDate);
assert.strictEqual(diwaliQuery?.isExpired, true, 'Diwali query must be marked as expired');
console.log('✓ Diwali post-festival expiration verified');

console.log('\nALL FESTIVAL LIFECYCLE TESTS PASSED PERFECTLY! 🚀');
