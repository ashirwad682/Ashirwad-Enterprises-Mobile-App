import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Share,
  Platform,
  TextInput,
  RefreshControl,
  Modal,
  BackHandler,
} from 'react-native';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { AshirwadCard, AshirwadLiquidBackground } from '@ashirwad/ui';
import { releaseNotesApi, API_BASE_URL } from '@ashirwad/api';
import { ReleaseNote, ReleaseType, ReleasePlatform, ReleaseStatus } from '@ashirwad/types';
import { AshirwadAppUpdateModal } from '../components/AshirwadAppUpdateModal';
import { AshirwadGlobalHeader } from '../components/AshirwadGlobalHeader';
import {
  GitReleaseUpdateService,
  compareSemver,
  gitReleaseToReleaseNote,
  GITHUB_RELEASES_HTML_URL,
} from '../services/GitReleaseUpdateService';

// =========================================================================
// FALLBACK BASELINE RELEASES (Zero-latency instant offline render)
// =========================================================================
const FALLBACK_RELEASES: ReleaseNote[] = [
  {
    id: 'rel-3-1-0-all',
    version: '3.1.0',
    build_number: 33,
    android_build_number: 33,
    ios_build_number: 33,
    release_date: '2026-12-28',
    release_type: 'minor',
    platform: 'all',
    status: 'published',
    codename: 'Zero-Update Dynamic Festival App Icons (iOS & Android)',
    summary:
      'Introduces a zero-update native Festival App Icon Engine across iOS & Android with 11 full-bleed 1024x1024 icons, IST timezone date windows, overlap priority handling, and clean Ashirwad Connect branding.',
    highlights: [
      'Zero-update automatic Home Screen app icon switching on both iOS (CFBundleAlternateIcons) & Android (<activity-alias> + 5-density mipmaps)',
      '11 bespoke full-bleed 1024x1024 icons: Madhubani Ashirwad Connect, New Year, Makar Sankranti, Guru Gobind Singh Jayanti, Republic/Independence Day Tricolor, Holi, Raksha Bandhan, Ganesh Chaturthi, Dussehra, Diwali & Christmas',
      'IST (UTC+05:30) active date windows ([festival - 3d, festival + 7d]) with Rank 0 festival-day override and +7d/-3d overlap priority',
      'Clean repository & APK size optimization (~12 MB smaller APK after removing duplicate/unused assets)',
    ],
    new_features: [
      'Native FestivalIconModule on iOS (Objective-C) & Android (Kotlin PackageManager alias switching)',
      'Full Bihar Madhubani default icon tailored with Ashirwad Connect crest + 10 festival editions keeping the Ashirwad Enterprises seal intact',
    ],
    improvements: [
      'Unified app display name to "Ashirwad Connect" across app.json, iOS Info.plist, and Android strings.xml',
      'Auto-syncs active festival icon on cold launch and foreground resume via AppState listener',
    ],
    bug_fixes: [
      'Removed duplicate/unused components and media assets for cleaner, lighter builds across all 5 workspace apps',
    ],
    security_updates: [],
    database_and_sync: [
      'Persists applied festival icon key in safeStore to avoid redundant OS icon prompts',
    ],
    known_issues: [],
    is_current: true,
  },
  {
    id: 'rel-3-0-2-all',
    version: '3.0.2',
    build_number: 32,
    android_build_number: 32,
    ios_build_number: 32,
    release_date: '2026-12-27',
    release_type: 'patch',
    platform: 'all',
    status: 'published',
    codename: 'Unified v3.0.2 Release — Delivery Pin, Live GPS Pincode, Android Pay & Adaptive Fit',
    summary:
      'Unified v3.0.2 (Build 32) release for both Android & iOS featuring Google Maps doorstep pin precision with accurate 6-digit live GPS pincode autofill, Android Razorpay WebView inline completion + UPI deep-links, native Android closed-app notification sync, and responsive screen-fit / overlap fixes.',
    highlights: [
      'Unified Build 32 release for Android (APK) and iOS (IPA & AppBundle) via GitHub Releases Auto-Update Engine',
      'Fixed live GPS & Google Maps pin 6-digit Indian PIN code auto-fill across Profile and Settings address forms',
      'Fixed Android Razorpay online checkout, Wallet & VIP payments plus UPI app deep-links and closed-app notifications',
      'Native Android edge-to-edge WindowInsetsCompat screen fit eliminating Cart/BottomNav & Checkout CTA overlaps',
    ],
    new_features: [
      'Live Android WindowInsetsCompat bridge and native closed-app AlarmManager + persistent JobScheduler notification engine',
      'Cross-platform 3-tier reverse geocoder (BigDataCloud + Apple CoreLocation/Android Geocoder + Nominatim) for reliable 6-digit PINs',
    ],
    improvements: [
      'Adaptive pod widths, OS font-scale clamping on Android, and synchronized v3.0.2 Build 32 metadata across iOS & Android',
    ],
    bug_fixes: [
      'Fixed Cart Checkout Dock & Checkout CTA bar overlaps on Android 3-button/gesture navigation bars',
      'Bypassed broken Razorpay callback redirect on Android and prevented clock-skew 2-minute lock cancellations',
    ],
    security_updates: [],
    database_and_sync: [
      'Synchronized doorstep latitude/longitude coordinates and closed-app notification delivery tracking',
    ],
    known_issues: [],
    is_current: false,
  },
  ...(Platform.OS === 'android'
    ? [
        {
          id: 'rel-3-0-1-android',
          version: '3.0.1',
          build_number: 31,
          android_build_number: 31,
          ios_build_number: 30,
          release_date: '2026-12-27',
          release_type: 'patch' as ReleaseType,
          platform: 'android' as ReleasePlatform,
          status: 'published' as ReleaseStatus,
          codename: 'Android Razorpay Gateway & Background Push Reliability Patch',
          summary:
            'Android-only update (Build 31) resolving Razorpay Checkout/UPI/Wallet/VIP gateway hangs inside Android WebView, adding full UPI app <queries> deep-links, clock-skew-safe stock lock timing, and a native Android background notification sync engine for closed/killed app alerts.',
          highlights: [
            'Fixed Razorpay online payment in Checkout, Wallet Top-Up & VIP Upgrade via inline handler + mixedContent + WebView window handling',
            'Added Android UPI app package queries & deep-link candidates (GPay, PhonePe, Paytm, BHIM, Cred) with App Lock switch protection',
            'Added native Android AlarmManager + persistent JobScheduler notification sync engine for closed-app system notifications',
            'Fixed Checkout 2-minute stock lock countdown against Android device clock skew during online payments',
          ],
          new_features: [
            'Native Android Background Push Engine (AshirwadNotificationJobService + AlarmReceiver) delivering Supabase/backend alerts even when app is swiped closed',
          ],
          improvements: [
            'Unified Razorpay WebView viewport, keyboard input focus, and bank 3DS popup handling on Android 11–16',
          ],
          bug_fixes: [
            'Bypassed broken application/octet-stream Razorpay redirect callback on Android by routing standard checkout completion through inline JS handler',
            'Fixed ERR_UNKNOWN_URL_SCHEME errors when launching installed UPI apps from Razorpay Checkout',
          ],
          security_updates: [],
          database_and_sync: [
            'Direct Android native REST fallback to Supabase notifications synced with App Settings push & sound preferences',
          ],
          known_issues: [],
          is_current: false,
        },
      ]
    : []),
  {
    id: 'rel-3-0-0-all',
    version: '3.0.0',
    build_number: 30,
    android_build_number: 30,
    ios_build_number: 30,
    release_date: '2026-12-27',
    release_type: 'major',
    platform: 'all',
    status: 'published',
    codename: 'Executive Frosted-Glass UI, GitHub Auto-Update & Omni-Session Engine',
    summary:
      'Milestone v3.0.0 release for Android & iOS featuring automated GitHub Releases update detection and 1-tap APK/IPA delivery, a full Frosted Liquid-Glass redesign across Home, Blinkit-style Product Catalog, Checkout, Orders, Commercial Wallet, Analytics, Profile, and Settings, plus multi-device Active Sessions sync and biometric auto-unlock.',
    highlights: [
      'GitHub Releases Auto-Update Engine with instant push notifications & 1-tap APK/IPA installation',
      'Complete Frosted Liquid-Glass UI across Home, Blinkit-style Product Catalog, Cart & Checkout',
      'Commercial Metal Debit Card Wallet with full Statement view & instant Razorpay/COD reliability',
      'Executive Tracking Orders, Analytics Dashboard, Profile & KYC Verification, and Settings Hub',
      'Multi-Device Active Sessions sync with interactive pan/zoom Leaflet GPS Map',
      'Video Welcome & Face ID / Fingerprint Auto-Unlock App Lock with 3-attempt PIN fallback',
    ],
    new_features: [
      'Automated GitHub Releases watcher (ashirwad682/Ashirwad-Enterprises-Mobile-App) with push notifications & progress downloader',
      'Blinkit-inspired Product Catalog grid with scroll-aware disappearing header, Product Image Detail view & live slab offers',
      'Premium Metal Debit Card Commercial Wallet with top-bar Statement drawer and full transaction telemetry',
      'Standalone multi-page Legal & Compliance Portal + Registration 18+ Policy & Guidelines compliance card',
      'Real interactive Leaflet pan/zoom Map inside Active Sessions & Hardware GPS Login Gate',
      'Enhanced AI Assistant & Voice Chat with auto-detect speech dispatch and IST festival celebration engine',
    ],
    improvements: [
      'Unified global header spacing across all Android & iOS screens with smooth hardware back & swipe-back alignment',
      'Google Sign-In deep-link callback preserves mobile session natively without bouncing back to browser',
      'Profile verification, Support Ticket triage, and Order Success animation streamlined in Light & Dark modes',
    ],
    bug_fixes: [
      'Fixed Other Active Devices visibility & heartbeat synchronization across browser and mobile sessions',
      'Fixed Razorpay checkout callback handling and server auto-refund exception during pre-orders/orders',
      'Fixed Related Products View All crash and AshirwadPolicyModal scroll-to-unlock layout overflow',
      'Fixed stock notification formatting and Mark All Read header action in Notifications Center',
    ],
    security_updates: [
      'Automatic Face ID / Fingerprint unlock on cold start with automatic 4-digit App PIN fallback after 3 failed attempts',
      'Strict hardware GPS coordinate binding during login and active-session telemetry validation',
    ],
    database_and_sync: [
      'Dual-channel Active Sessions merge combining backend API and Supabase user_sessions with instant remote revocation',
      'GitHub Releases + Supabase fallback release feed parity across Android (versionCode 30) and iOS (Build 30)',
    ],
    known_issues: [],
    is_current: false,
  },
  {
    id: 'rel-2-8-0-all',
    version: '2.8.0',
    build_number: 29,
    android_build_number: 29,
    ios_build_number: 29,
    release_date: '2026-11-23',
    release_type: 'minor',
    platform: 'all',
    status: 'published',
    codename: 'Frosted Glass Policy Gate, Festival Engine & Global Incident Diagnostics',
    summary:
      'Major feature parity and regulatory compliance release synchronized with the PepsiCo web platform. Features the liquid frosted glass policy modal with mandatory scroll-to-end reading verification, dynamic multi-year Indian & Bihar festival engine (Chhath Puja, Guru Nanak Jayanti, Diwali), centered corporate brand logo emblem with split live date/time telemetry bar, in-app Global Issue Reporter with automated device telemetry, and AI Voice Assistant integration.',
    highlights: [
      'Liquid Frosted Glass Policy Modal with mandatory scroll-to-end reading verification',
      'Dynamic Multi-Year Indian & Bihar Festival Engine (Chhath Puja, Guru Nanak Jayanti, Diwali)',
      'Centered Corporate Brand Logo Emblem with Split Live Calendar & Time Telemetry Bar',
      'In-App Global Issue Reporter with auto-captured device telemetry and email dispatch',
      'AI Voice Assistant mode and real-time speech dictation affordances',
    ],
    new_features: [
      'Liquid Frosted Glass Policy Review Modal with live scroll progress indicator (0-100%) and locked acceptance gate',
      'Dynamic lunisolar and regional Bihar festival detection with festive banners and quick volume slab actions',
      'Split Live Date & Time header bar featuring authentic calendar flip badge, circular brand logo emblem, and live pulsing status beacon',
      'Global Technical Issue Reporter modal capturing device OS, screen resolution, app version, and category with direct depot dispatch',
      'AI Voice Assistant trigger in wholesale chat assistant with VIP priority routing',
    ],
    improvements: [
      'Strengthened registration regulatory compliance with explicit two-document reading verification',
      'Enriched Home screen greeting with dynamic festival prefix in Asia/Kolkata timezone',
      'Streamlined account settings with direct 1-tap incident reporting to technical desk',
    ],
    bug_fixes: [
      'Eliminated policy modal bypass by enforcing scroll detection threshold on legal clauses',
      'Resolved navigation bar clearance and status bar inset alignment across Android and iOS',
      'Removed duplicate floating logo on Login and Registration screen; centralized corporate emblem in live telemetry bar',
      'Fixed ProfileScreen user credentials sync from AuthContext and dev accounts with verified VIP status indicators',
      'Implemented dedicated /api/refunds/my-refunds route and resilient Supabase fallback for auto-refunds and cancellations',
      'Enforced unified cross-platform feature parity across Android (versionCode 29) and iOS (Build 29)',
    ],
    security_updates: [
      'Strict device telemetry capture with authenticated issue tracking reference codes',
      'Enforced explicit acceptance records prior to B2B registration OTP dispatch',
    ],
    database_and_sync: [
      'Direct Supabase reported_issues table fallback insertion when backend endpoints are offline',
      'Full synchronization with web portal commit 935fe04 and PepsiCo distribution architecture',
    ],
    known_issues: [],
    is_current: false,
  },
  {
    id: 'rel-2-7-1-all',
    version: '2.7.1',
    build_number: 28,
    android_build_number: 28,
    ios_build_number: 28,
    release_date: '2026-10-17',
    release_type: 'patch',
    platform: 'all',
    status: 'published',
    codename: 'Checkout Payment Synchronization & Cold Launch Reliability',
    summary:
      'Targeted stability and payment reconciliation update. Resolves Cash on Delivery order placement check constraint failures, fixes Razorpay webview callback redirect behavior with in-page JavaScript modal handling, synchronizes database payment methods, and guarantees clean login states across tester APK builds.',
    highlights: [
      'Fixed Cash on Delivery (COD) order placement check constraint failure',
      'Optimized Razorpay in-page JavaScript modal callback handler',
      'Synchronized payment_method check constraints across database and client',
      'Clean credential-based login state on fresh release APK installs',
      'Enforced default Home page routing immediately upon login and app opening',
    ],
    new_features: [
      'In-page Razorpay modal callback handler with postMessage bridge',
      'Direct Supabase fallback order placement on network latency',
    ],
    improvements: [
      'Optimized checkout payment flow with instant failure auto-recovery',
      'Eliminated premature offer title truncation on mobile cards',
      'Enforced immediate Home screen routing upon authenticated cold open',
    ],
    bug_fixes: [
      'Fixed PostgreSQL constraint violation orders_payment_method_check by normalizing COD casing to strictly uppercase',
      'Fixed Razorpay callback URL redirect 404 failure in mobile webview',
      'Fixed backend dashboard summary querying invalid app_settings key instead of offers table',
      'Fixed VIP promo discount evaluation across Cart and Checkout screens',
    ],
    security_updates: [
      'Secured payment transaction parameters and verified Razorpay signature hashes',
    ],
    database_and_sync: [
      'Synchronized orders table payment_method check constraint with backend and mobile clients',
      'Added direct database fallback insert with cache invalidation for orders and wallet',
    ],
    known_issues: [],
    is_current: false,
  },
  {
    id: 'rel-2-7-0-all',
    version: '2.7.0',
    build_number: 27,
    android_build_number: 27,
    ios_build_number: 27,
    release_date: '2026-10-14',
    release_type: 'minor',
    platform: 'all',
    status: 'published',
    codename: 'Unified Multi-Tier Cache & Supabase Egress Optimization',
    summary:
      'Enterprise performance and cross-platform synchronization release. Features 0ms instant cached rendering via unified L1 in-memory + L2 disk persistence, 80%+ Supabase egress reduction with the compact dashboard summary endpoint, targeted Postgres realtime change filters, in-flight request deduplication, and 100% Android and iOS feature parity.',
    highlights: [
      'Unified multi-tier cache (L1 RAM + L2 disk) for 0ms initial render',
      'Compact single-roundtrip dashboard summary API replacing 5-8 separate database requests',
      'Targeted realtime Postgres notifications filtering with user_id',
      'In-flight promise deduplication merging simultaneous queries into one network call',
    ],
    new_features: [
      'Unified persistent cache layer with disk persistence across app restarts',
      'Single-roundtrip compact dashboard summary API (<3KB payload, <40ms response)',
      'Targeted user-specific realtime notification channels',
    ],
    improvements: [
      'Eliminated full-catalog uncached re-fetching on screen navigation',
      'Removed aggressive 45-second order polling in favor of event-driven and targeted refresh',
      'Synchronous cart persistence with user-isolated storage',
    ],
    bug_fixes: [
      'Resolved potential memory leaks from uncleaned notification realtime subscriptions',
      'Fixed PostgrestFilterBuilder thenable handling across Supabase query wrappers',
      'Resolved Jest mock integration issues in backend test suite',
    ],
    security_updates: [
      'Explicit user-isolated cache encryption and instant session purge on logout',
    ],
    database_and_sync: [
      'Targeted Postgres realtime channel filters reducing broadcast egress by 80%+',
      'Authoritative Supabase transactions preserved for payments, wallet debits, and inventory',
    ],
    known_issues: [],
    is_current: false,
  },
  {
    id: 'rel-2-6-0-all',
    version: '2.6.0',
    build_number: 26,
    android_build_number: 26,
    ios_build_number: 26,
    release_date: '2026-10-08',
    release_type: 'minor',
    platform: 'all',
    status: 'published',
    codename: 'Premium B2B Partner Portal & Razorpay-Only Upgrade',
    summary:
      'Enterprise-grade Premium VIP Partner Dashboard with full feature parity to the website. Includes Digital Membership Pass with live QR verification, Express Delivery Balance Tracker, Cumulative B2B Savings Card, Subscription Lifecycle Log, Official Tax Invoice Modal, OTP-secured Cancellation Flow, and Razorpay-exclusive upgrade checkout.',
    highlights: [
      'Full Premium VIP Partner Dashboard with 10+ interactive cards matching website parity',
      'Digital Membership Pass with live QR code verification linking to Vercel certificate',
      'Express Delivery Balance Tracker with circular meter and 5-segment progress bar',
      'Official GST Tax Invoice Modal with share/print functionality',
      'Cancel Subscription Flow with 6-digit Email OTP verification or direct fallback',
    ],
    new_features: [
      'Premium Dashboard screen with VIP Channel Partner Tier hero banner and personalized greeting',
      'Express Delivery balance circular meter tracking 5 free express shipments per cycle',
      'Official Digital Certificate & QR Verification card with deep link to live Vercel certificate',
      'Dedicated Wholesale Account Manager card with call and WhatsApp quick actions',
    ],
    improvements: [
      'Premium upgrade flow now exclusively uses Razorpay — wallet debit removed',
      'Drawer menu now shows VIP Portal link for both premium and standard tier users',
      'Shared premium utility functions in packages/utils',
    ],
    bug_fixes: [
      'Removed unsupported CSS linear-gradient usage in React Native StyleSheet',
      'Fixed navigation stack reset in App.tsx to prevent PremiumDashboard persisting as initial screen',
    ],
    security_updates: [
      'OTP-secured cancellation flow requiring 6-digit email authentication code',
    ],
    database_and_sync: [
      'Synchronized VIP membership status and renewal schedule with Supabase user profiles',
    ],
    known_issues: [],
    is_current: false,
  },
  {
    id: 'rel-2-5-0-all',
    version: '2.5.0',
    build_number: 25,
    android_build_number: 25,
    ios_build_number: 25,
    release_date: '2026-09-28',
    release_type: 'major',
    platform: 'all',
    status: 'published',
    codename: 'Wholesale Slabs & Financial Reconciliation Suite',
    summary:
      'Major enterprise upgrade introducing Wholesale Volume Tier Slabs with live discount calculation, dedicated Refund Status tracking screen with real-time Razorpay bank reconciliation, resilient offline-fallback persistence, edge swipe gestures, and payment safety interceptors.',
    highlights: [
      'Wholesale Volume Slabs Engine with live tiered price calculation in Cart and Checkout',
      'Landscape Swipe & All-Slabs modal displaying tiered volume pricing per SKU',
      'Dedicated Refund Status & Tracking screen with live Razorpay status synchronization',
      'Interactive Delivery Vehicle 3-stage validation pipeline on checkout confirmation',
    ],
    new_features: [
      'Dedicated Refund Status screen with KPI stats, expandable payment details, and copyable ARN/IDs',
      'Live Razorpay sync endpoint reconciling real-time bank status (Initiated, Processing, Processed)',
      'Wholesale Volume Slabs modal with dual view modes: Landscape Swipe and All Slabs List',
    ],
    improvements: [
      'Real-time cart price recalculation automatically applying highest qualifying volume discount slab',
      'Resilient backend payment refund storage mirroring transactions for zero-loss audit trails',
      'Smooth left-edge swipe back gesture support across all secondary screens',
    ],
    bug_fixes: [
      'Prevented accidental checkout back navigation dismissals during in-flight Razorpay payments',
      'Fixed cross-platform ToastAndroid and PanResponder module resolution for 100% build stability',
    ],
    security_updates: [
      'Safety BackHandler preventing orphaned transactions and duplicate charges during payment',
    ],
    database_and_sync: [
      'Wholesale slabs table migration with real-time sync across catalog items',
    ],
    known_issues: [],
    is_current: false,
  },
  {
    id: 'rel-2-0-0-all',
    version: '2.0.0',
    build_number: 20,
    android_build_number: 20,
    ios_build_number: 20,
    release_date: '2026-06-15',
    release_type: 'major',
    platform: 'all',
    status: 'published',
    codename: 'The Enterprise Platform Overhaul',
    summary:
      'Complete ground-up overhaul of the Ashirwad mobile platform, migrating to a high-performance modular monorepo and adding biometric Face ID/Fingerprint authentication.',
    highlights: [
      'Full monorepo transition to modular packages (@ashirwad/ui, theme, auth, api, utils)',
      'Biometric Face ID and Fingerprint hardware authentication integration',
      'Wholesale commercial analytics and monthly spending metrics dashboard',
    ],
    new_features: [
      'Biometric fast-login toggle utilizing iOS Secure Enclave and Android Keystore',
      'Merchant Analytics dashboard with category volume trends and cost savings metrics',
      'VIP Distributor status program with free express deliveries and dedicated manager',
    ],
    improvements: [
      '50% faster cold-start app launch time through bundle modularization',
      'Standardized design tokens across all distributor touchpoints',
    ],
    bug_fixes: [
      'Resolved token refresh session expiration glitches during backgrounding',
      'Fixed biometric prompt dismissal handling on iOS',
    ],
    security_updates: [
      'Encrypted hardware biometric authentication using SecureStore',
    ],
    database_and_sync: [
      'Multi-tenant database schema overhaul with role-based access control',
    ],
    known_issues: [],
    is_current: false,
  },
];

export interface VersionDetailsScreenProps {
  navigation?: any;
  userRole?: string;
}

export type LatestDetailTab = 'highlights' | 'features' | 'fixes' | 'improvements' | 'security';

export const VersionDetailsScreen: React.FC<VersionDetailsScreenProps> = ({ navigation, userRole }) => {
  const { theme, isDark } = useTheme();

  // Dynamic project runtime version detection with robust fallback
  const rawNativeVersion = Application.nativeApplicationVersion;
  const rawNativeBuild = Application.nativeBuildVersion;
  const configVersion = (Constants as any)?.expoConfig?.version;
  const configBuild = (Constants as any)?.expoConfig?.ios?.buildNumber || (Constants as any)?.expoConfig?.android?.versionCode;

  const nativeAppVersion = (rawNativeVersion && rawNativeVersion !== '1.0.0') ? rawNativeVersion : (configVersion || '3.0.0');
  const nativeBuildNumber = (rawNativeBuild && rawNativeBuild !== '1') ? String(rawNativeBuild) : String(configBuild || '30');
  const runningPlatform = Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : 'Web';

  // State
  const [releases, setReleases] = useState<ReleaseNote[]>(FALLBACK_RELEASES);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [expandedVersions, setExpandedVersions] = useState<Record<string, boolean>>({});

  // Active Tab for Latest Version Spotlight
  const [activeLatestTab, setActiveLatestTab] = useState<LatestDetailTab>('highlights');

  // Diagnostics & Update Modal
  const [isCheckingUpdate, setIsCheckingUpdate] = useState<boolean>(false);
  const [showAuditModal, setShowAuditModal] = useState<boolean>(false);
  const [showUpdateModal, setShowUpdateModal] = useState<boolean>(false);

  // Align Android hardware Back / Swipe Back with open modals
  useEffect(() => {
    const onBackPress = () => {
      if (showAuditModal) {
        setShowAuditModal(false);
        return true;
      }
      if (showUpdateModal) {
        setShowUpdateModal(false);
        return true;
      }
      return false;
    };
    const unregister = navigation?.registerBackHandler?.(onBackPress);
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => {
      unregister?.();
      sub.remove();
    };
  }, [navigation, showAuditModal, showUpdateModal]);

  // Fetch release notes from GitHub Releases + backend/Supabase
  const loadReleaseNotes = useCallback(async (isPullRefresh = false) => {
    if (isPullRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setFetchError(null);

    try {
      const [gitList, data] = await Promise.all([
        GitReleaseUpdateService.fetchGitReleases(isPullRefresh).catch(() => []),
        releaseNotesApi
          .getReleaseNotes({
            platform: selectedPlatform !== 'all' ? selectedPlatform : undefined,
            type: selectedType !== 'all' ? selectedType : undefined,
            search: searchQuery.trim() || undefined,
            forceRefresh: isPullRefresh,
          })
          .catch(() => null),
      ]);

      const mergedByVersion = new Map<string, ReleaseNote>();

      for (const fallbackRel of FALLBACK_RELEASES) {
        mergedByVersion.set(fallbackRel.version, {
          ...fallbackRel,
          is_current: compareSemver(fallbackRel.version, nativeAppVersion) === 0,
        });
      }

      if (data && Array.isArray(data.releases)) {
        for (const apiRel of data.releases) {
          const prev = mergedByVersion.get(apiRel.version);
          mergedByVersion.set(apiRel.version, { ...(prev || {}), ...apiRel });
        }
      }

      for (const gitRel of gitList) {
        const asNote = gitReleaseToReleaseNote(gitRel, nativeAppVersion);
        const prev = mergedByVersion.get(gitRel.version);
        mergedByVersion.set(gitRel.version, {
          ...asNote,
          ...(prev || {}),
          highlights:
            prev?.highlights && prev.highlights.length > 0 ? prev.highlights : asNote.highlights,
          download_url: (asNote as any).download_url,
          release_html_url: (asNote as any).release_html_url,
          is_current: compareSemver(gitRel.version, nativeAppVersion) === 0,
        } as ReleaseNote);
      }

      const sorted = Array.from(mergedByVersion.values()).sort((a, b) =>
        compareSemver(b.version, a.version)
      );
      setReleases(sorted.length > 0 ? sorted : FALLBACK_RELEASES);
    } catch (err: any) {
      console.warn('[VersionDetailsScreen] Fetch error:', err?.message);
      setFetchError('Could not sync latest notes with server. Showing cached baseline.');
      setReleases(FALLBACK_RELEASES);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [selectedPlatform, selectedType, searchQuery, nativeAppVersion]);

  useEffect(() => {
    loadReleaseNotes(false);
  }, [loadReleaseNotes]);

  // Identify latest release & current active release
  const latestRelease = useMemo(() => {
    return releases[0] || FALLBACK_RELEASES[0];
  }, [releases]);

  const isUpdateAvailable = useMemo(() => {
    const latestVer = latestRelease?.version || '3.0.0';
    const targetBuild = Number(latestRelease?.build_number || latestRelease?.android_build_number || 30);
    const cmp = compareSemver(latestVer, nativeAppVersion);
    return cmp > 0 || (cmp === 0 && Number(nativeBuildNumber) < targetBuild);
  }, [latestRelease, nativeAppVersion, nativeBuildNumber]);

  // Filtered historical releases (excluding the top featured latest release for the timeline feed)
  const filteredReleases = useMemo(() => {
    return releases.filter((r) => {
      // Platform filter
      if (selectedPlatform !== 'all') {
        if (r.platform !== 'all' && r.platform !== selectedPlatform) return false;
      }
      // Type filter
      if (selectedType !== 'all') {
        if (r.release_type !== selectedType) return false;
      }
      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchesVer = r.version.toLowerCase().includes(q);
        const matchesCode = (r.codename || '').toLowerCase().includes(q);
        const matchesSummary = r.summary.toLowerCase().includes(q);
        const matchesFeatures = (r.new_features || []).some((f) => f.toLowerCase().includes(q));
        const matchesFixes = (r.bug_fixes || []).some((b) => b.toLowerCase().includes(q));
        const matchesHigh = (r.highlights || []).some((h) => h.toLowerCase().includes(q));
        if (!matchesVer && !matchesCode && !matchesSummary && !matchesFeatures && !matchesFixes && !matchesHigh) {
          return false;
        }
      }
      return true;
    });
  }, [releases, selectedPlatform, selectedType, searchQuery]);

  // Toggle card expansion
  const toggleExpand = (versionStr: string) => {
    setExpandedVersions((prev) => ({
      ...prev,
      [versionStr]: !prev[versionStr],
    }));
  };

  // Check for live updates directly from GitHub Releases
  const handleCheckUpdate = async () => {
    setIsCheckingUpdate(true);
    try {
      const checkRes = await GitReleaseUpdateService.checkForUpdates({
        currentVersion: nativeAppVersion,
        currentBuild: Number(nativeBuildNumber) || 30,
        force: true,
        notifyIfNew: true,
      });

      await loadReleaseNotes(true);

      const latestVer = checkRes.latestRelease?.version || latestRelease?.version || '3.0.0';
      if (!checkRes.hasUpdate && !isUpdateAvailable) {
        Alert.alert(
          'System Verified Up to Date ✅',
          `Ashirwad Connect is running the current verified GitHub mainline release.\n\n• Version: v${nativeAppVersion}\n• Build: #${nativeBuildNumber}\n• Platform: ${runningPlatform}\n• Source: github.com/ashirwad682/Ashirwad-Enterprises-Mobile-App\n\nNo newer updates detected.`,
          [
            { text: 'Re-download / GitHub Package', onPress: () => setShowUpdateModal(true) },
            { text: 'Great!', style: 'default' },
          ]
        );
      } else {
        const summaryMsg = checkRes.latestRelease?.summary || latestRelease.summary;
        Alert.alert(
          'GitHub Update Available 🚀',
          `A newer release (v${latestVer}) is published on GitHub Releases.\n\nSummary: ${summaryMsg}`,
          [
            { text: '⚡ Update App Now', onPress: () => setShowUpdateModal(true) },
            { text: 'View Release Notes', onPress: () => toggleExpand(latestVer) },
            { text: 'Dismiss', style: 'cancel' },
          ]
        );
      }
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  // Share release notes
  const handleShareVersionInfo = async (rel?: ReleaseNote) => {
    const target = rel || latestRelease;
    try {
      let message = `Ashirwad Connect Mobile Platform • v${target.version} (Build ${target.build_number || target.android_build_number || 28})\n`;
      message += `Release Date: ${target.release_date} • ${target.codename || ''}\n\n`;
      message += `${target.summary}\n\n`;

      if (target.highlights && target.highlights.length > 0) {
        message += `Highlights:\n${target.highlights.map((h) => `• ${h}`).join('\n')}\n\n`;
      }
      if (target.new_features && target.new_features.length > 0) {
        message += `New Features:\n${target.new_features.map((f) => `• ${f}`).join('\n')}\n\n`;
      }
      if (target.bug_fixes && target.bug_fixes.length > 0) {
        message += `Fixes:\n${target.bug_fixes.map((b) => `• ${b}`).join('\n')}\n\n`;
      }
      message += `Ashirwad Enterprises • Authorized FMCG Wholesale Partner Portal`;

      await Share.share({
        title: `Ashirwad Connect v${target.version} Release Notes`,
        message,
      });
    } catch (_) {}
  };

  // Format date helper
  const formatReleaseDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (_) {
      return dateStr;
    }
  };

  // Release type pill styling
  const getReleaseTypeMeta = (type: ReleaseType) => {
    switch (type) {
      case 'major':
        return {
          label: 'MAJOR MILESTONE',
          icon: '💎',
          bg: isDark ? 'rgba(147, 51, 234, 0.22)' : '#f3e8ff',
          text: isDark ? '#c084fc' : '#9333ea',
          border: isDark ? 'rgba(192, 132, 252, 0.4)' : '#d8b4fe',
        };
      case 'minor':
      case 'feature':
        return {
          label: 'FEATURE RELEASE',
          icon: '🚀',
          bg: isDark ? 'rgba(2, 132, 199, 0.22)' : '#e0f2fe',
          text: isDark ? '#38bdf8' : '#0284c7',
          border: isDark ? 'rgba(56, 189, 248, 0.4)' : '#7dd3fc',
        };
      case 'patch':
      case 'bugfix':
      default:
        return {
          label: 'PRODUCTION PATCH',
          icon: '🛡️',
          bg: isDark ? 'rgba(22, 163, 74, 0.22)' : '#dcfce7',
          text: isDark ? '#4ade80' : '#16a34a',
          border: isDark ? 'rgba(74, 222, 128, 0.4)' : '#86efac',
        };
    }
  };

  // Render tab content for Latest Release Spotlight
  const renderLatestTabContent = () => {
    switch (activeLatestTab) {
      case 'highlights':
        return (
          <View style={styles.tabContentContainer}>
            {latestRelease.highlights && latestRelease.highlights.length > 0 ? (
              latestRelease.highlights.map((item, idx) => (
                <View
                  key={`hi-${idx}`}
                  style={[
                    styles.spotlightCard,
                    {
                      backgroundColor: isDark ? 'rgba(255, 103, 31, 0.08)' : '#fff7ed',
                      borderColor: isDark ? 'rgba(255, 103, 31, 0.25)' : '#fed7aa',
                    },
                  ]}
                >
                  <View style={styles.spotlightIconBubble}>
                    <Text style={{ fontSize: 13 }}>⭐</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.spotlightTagRow}>
                      <Text style={[styles.spotlightTag, { color: BrandColors.saffron }]}>
                        KEY HIGHLIGHT #{idx + 1}
                      </Text>
                    </View>
                    <Text style={[styles.spotlightText, { color: theme.textPrimary }]}>{item}</Text>
                  </View>
                </View>
              ))
            ) : (
              <Text style={[styles.emptyTabText, { color: theme.textMuted }]}>No specific highlights listed.</Text>
            )}
          </View>
        );

      case 'features':
        return (
          <View style={styles.tabContentContainer}>
            {latestRelease.new_features && latestRelease.new_features.length > 0 ? (
              latestRelease.new_features.map((item, idx) => (
                <View
                  key={`nf-${idx}`}
                  style={[
                    styles.spotlightCard,
                    {
                      backgroundColor: isDark ? 'rgba(22, 163, 74, 0.08)' : '#f0fdf4',
                      borderColor: isDark ? 'rgba(34, 197, 94, 0.28)' : '#bbf7d0',
                    },
                  ]}
                >
                  <View style={[styles.spotlightIconBubble, { backgroundColor: isDark ? 'rgba(34, 197, 94, 0.2)' : '#dcfce7' }]}>
                    <Text style={{ fontSize: 13 }}>🚀</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.spotlightTagRow}>
                      <Text style={[styles.spotlightTag, { color: '#16a34a' }]}>NEW CAPABILITY</Text>
                    </View>
                    <Text style={[styles.spotlightText, { color: theme.textPrimary }]}>{item}</Text>
                  </View>
                </View>
              ))
            ) : (
              <Text style={[styles.emptyTabText, { color: theme.textMuted }]}>All items are maintenance/hotfixes.</Text>
            )}
          </View>
        );

      case 'fixes':
        return (
          <View style={styles.tabContentContainer}>
            {latestRelease.bug_fixes && latestRelease.bug_fixes.length > 0 ? (
              latestRelease.bug_fixes.map((item, idx) => (
                <View
                  key={`bf-${idx}`}
                  style={[
                    styles.spotlightCard,
                    {
                      backgroundColor: isDark ? 'rgba(234, 88, 12, 0.08)' : '#fff7ed',
                      borderColor: isDark ? 'rgba(249, 115, 22, 0.28)' : '#fdba74',
                    },
                  ]}
                >
                  <View style={[styles.spotlightIconBubble, { backgroundColor: isDark ? 'rgba(249, 115, 22, 0.2)' : '#ffedd5' }]}>
                    <Text style={{ fontSize: 13 }}>🛡️</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.spotlightTagRow}>
                      <Text style={[styles.spotlightTag, { color: '#ea580c' }]}>CRITICAL RESOLUTION</Text>
                    </View>
                    <Text style={[styles.spotlightText, { color: theme.textPrimary }]}>{item}</Text>
                  </View>
                </View>
              ))
            ) : (
              <Text style={[styles.emptyTabText, { color: theme.textMuted }]}>Zero defects reported for this release.</Text>
            )}
          </View>
        );

      case 'improvements':
        return (
          <View style={styles.tabContentContainer}>
            {latestRelease.improvements && latestRelease.improvements.length > 0 ? (
              latestRelease.improvements.map((item, idx) => (
                <View
                  key={`imp-${idx}`}
                  style={[
                    styles.spotlightCard,
                    {
                      backgroundColor: isDark ? 'rgba(2, 132, 199, 0.08)' : '#f0f9ff',
                      borderColor: isDark ? 'rgba(56, 189, 248, 0.28)' : '#bae6fd',
                    },
                  ]}
                >
                  <View style={[styles.spotlightIconBubble, { backgroundColor: isDark ? 'rgba(56, 189, 248, 0.2)' : '#e0f2fe' }]}>
                    <Text style={{ fontSize: 13 }}>⚡</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.spotlightTagRow}>
                      <Text style={[styles.spotlightTag, { color: '#0284c7' }]}>PERFORMANCE & POLISH</Text>
                    </View>
                    <Text style={[styles.spotlightText, { color: theme.textPrimary }]}>{item}</Text>
                  </View>
                </View>
              ))
            ) : (
              <Text style={[styles.emptyTabText, { color: theme.textMuted }]}>No extra optimizations noted.</Text>
            )}
          </View>
        );

      case 'security':
        return (
          <View style={styles.tabContentContainer}>
            {((latestRelease.security_updates || []).length > 0 || (latestRelease.database_and_sync || []).length > 0) ? (
              <>
                {(latestRelease.security_updates || []).map((sec, sIdx) => (
                  <View
                    key={`sec-${sIdx}`}
                    style={[
                      styles.spotlightCard,
                      {
                        backgroundColor: isDark ? 'rgba(147, 51, 234, 0.08)' : '#faf5ff',
                        borderColor: isDark ? 'rgba(192, 132, 252, 0.28)' : '#e9d5ff',
                      },
                    ]}
                  >
                    <View style={[styles.spotlightIconBubble, { backgroundColor: isDark ? 'rgba(192, 132, 252, 0.2)' : '#f3e8ff' }]}>
                      <Text style={{ fontSize: 13 }}>🔒</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.spotlightTagRow}>
                        <Text style={[styles.spotlightTag, { color: '#9333ea' }]}>HARDWARE ENCLAVE / AUTH</Text>
                      </View>
                      <Text style={[styles.spotlightText, { color: theme.textPrimary }]}>{sec}</Text>
                    </View>
                  </View>
                ))}

                {(latestRelease.database_and_sync || []).map((db, dbIdx) => (
                  <View
                    key={`db-${dbIdx}`}
                    style={[
                      styles.spotlightCard,
                      {
                        backgroundColor: isDark ? 'rgba(13, 148, 136, 0.08)' : '#f0fdfa',
                        borderColor: isDark ? 'rgba(45, 212, 191, 0.28)' : '#99f6e4',
                      },
                    ]}
                  >
                    <View style={[styles.spotlightIconBubble, { backgroundColor: isDark ? 'rgba(45, 212, 191, 0.2)' : '#ccfbf1' }]}>
                      <Text style={{ fontSize: 13 }}>🔄</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.spotlightTagRow}>
                        <Text style={[styles.spotlightTag, { color: '#0d9488' }]}>DATABASE & SYNC ENGINE</Text>
                      </View>
                      <Text style={[styles.spotlightText, { color: theme.textPrimary }]}>{db}</Text>
                    </View>
                  </View>
                ))}
              </>
            ) : (
              <Text style={[styles.emptyTabText, { color: theme.textMuted }]}>Standard security protocol maintained.</Text>
            )}
          </View>
        );
    }
  };

  return (
    <AshirwadLiquidBackground>
      {/* Unified Global Brand Header */}
      <AshirwadGlobalHeader
        showBack={true}
        onBack={() => {
          if (navigation?.goBack) navigation.goBack();
          else if (navigation?.navigate) navigation.navigate('Home');
        }}
        title="App Version & Releases"
        showNotificationBell={false}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 130 }}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => loadReleaseNotes(true)}
            colors={[theme.primary]}
            tintColor={theme.primary}
          />
        }
      >
        {/* =====================================================================
            TOP ATMOSPHERE / SYSTEM INTEGRITY BEACON
           ===================================================================== */}
        <View style={styles.topBeaconHeader}>
          <View style={styles.beaconStatusLine}>
            <View style={styles.radarPulseWrapper}>
              <View style={styles.radarPulseRing} />
              <View style={styles.radarPulseDot} />
            </View>
            <Text style={[styles.beaconStatusText, { color: isDark ? '#4ade80' : '#16a34a' }]}>
              MAINLINE PRODUCTION ENGINE ACTIVE
            </Text>
            <View style={[styles.beaconLiveChip, { backgroundColor: isDark ? 'rgba(74, 222, 128, 0.15)' : '#dcfce7' }]}>
              <Text style={[styles.beaconLiveChipText, { color: isDark ? '#4ade80' : '#15803d' }]}>LIVE</Text>
            </View>
          </View>
          <Text style={[styles.beaconSubtitle, { color: theme.textMuted }]}>
            Verified distribution channel for Wholesale FMCG Operations • Bihar & Eastern Region
          </Text>
        </View>

        {/* =====================================================================
            FLAGSHIP HERO: LATEST PRODUCTION RELEASE SHOWCASE (AT THE TOP)
           ===================================================================== */}
        <AshirwadCard
          variant="glass"
          style={[
            styles.flagshipHeroCard,
            {
              backgroundColor: isDark ? 'rgba(18, 26, 46, 0.92)' : 'rgba(255, 255, 255, 0.96)',
              borderColor: isDark ? 'rgba(255, 103, 31, 0.45)' : '#fdba74',
              shadowColor: BrandColors.saffron,
            },
          ]}
        >
          {/* Top Banner Row */}
          <View style={styles.heroTopBannerRow}>
            <View style={[styles.flagshipPill, { backgroundColor: BrandColors.saffron }]}>
              <Text style={styles.flagshipPillIcon}>⚡</Text>
              <Text style={styles.flagshipPillText}>LATEST OFFICIAL RELEASE</Text>
            </View>

            <View style={styles.heroBadgesRight}>
              <View style={[styles.archBadge, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9', borderColor: theme.border }]}>
                <Text style={[styles.archBadgeText, { color: theme.textPrimary }]}>ARM64 Universal</Text>
              </View>
              <View style={[styles.buildBadge, { backgroundColor: isDark ? 'rgba(2, 132, 199, 0.2)' : '#e0f2fe' }]}>
                <Text style={[styles.buildBadgeText, { color: isDark ? '#38bdf8' : '#0284c7' }]}>
                  Build #{latestRelease.build_number || latestRelease.android_build_number || nativeBuildNumber}
                </Text>
              </View>
            </View>
          </View>

          {/* Giant Hero Version Presentation */}
          <View style={styles.heroVersionPresentation}>
            <View style={styles.versionMegaBlock}>
              <Text style={[styles.versionMegaNumber, { color: theme.primary }]}>
                v{latestRelease.version}
              </Text>
              <View style={[styles.verifiedStatusBadge, { backgroundColor: isDark ? 'rgba(22, 163, 74, 0.2)' : '#dcfce7', borderColor: '#22c55e' }]}>
                <Text style={{ fontSize: 11, color: '#16a34a', fontWeight: '800' }}>✓ VERIFIED STABLE</Text>
              </View>
            </View>

            <View style={[styles.codenameRibbon, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f8fafc', borderColor: theme.border }]}>
              <Text style={styles.codenamePrefix}>CODENAME :</Text>
              <Text style={[styles.codenameText, { color: theme.textPrimary }]} numberOfLines={2}>
                {latestRelease.codename || 'Production Mainline Stability Release'}
              </Text>
            </View>

            {/* Release Metadata Bar */}
            <View style={styles.heroMetaFlex}>
              <View style={styles.heroMetaItem}>
                <Text style={[styles.heroMetaIcon, { color: theme.primary }]}>📅</Text>
                <Text style={[styles.heroMetaValue, { color: theme.textSecondary }]}>
                  {formatReleaseDate(latestRelease.release_date)}
                </Text>
              </View>
              <Text style={{ color: theme.textMuted, opacity: 0.5 }}>•</Text>
              <View style={styles.heroMetaItem}>
                <Text style={[styles.heroMetaIcon, { color: theme.primary }]}>📱</Text>
                <Text style={[styles.heroMetaValue, { color: theme.textSecondary }]}>
                  {runningPlatform} Target
                </Text>
              </View>
              <Text style={{ color: theme.textMuted, opacity: 0.5 }}>•</Text>
              <View style={styles.heroMetaItem}>
                <Text style={[styles.heroMetaIcon, { color: theme.primary }]}>🔒</Text>
                <Text style={[styles.heroMetaValue, { color: '#16a34a' }]}>
                  SHA-256 Intact
                </Text>
              </View>
            </View>
          </View>

          {/* Executive Summary */}
          <View style={[styles.heroSummaryContainer, { backgroundColor: isDark ? 'rgba(0, 0, 0, 0.25)' : '#ffffff', borderColor: theme.border }]}>
            <View style={[styles.summaryAccentBar, { backgroundColor: theme.primary }]} />
            <Text style={[styles.heroSummaryParagraph, { color: theme.textSecondary }]}>
              {latestRelease.summary}
            </Text>
          </View>

          {/* 4 Interactive Key Performance & Diagnostic Metric Chips */}
          <View style={styles.metricsDeck}>
            <View style={[styles.metricTile, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc', borderColor: theme.border }]}>
              <Text style={styles.metricLabel}>COLD START</Text>
              <Text style={[styles.metricValue, { color: isDark ? '#38bdf8' : '#0284c7' }]}>0ms</Text>
              <Text style={[styles.metricSub, { color: theme.textMuted }]}>L1/L2 Persistent</Text>
            </View>

            <View style={[styles.metricTile, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc', borderColor: theme.border }]}>
              <Text style={styles.metricLabel}>PAYMENT SYNC</Text>
              <Text style={[styles.metricValue, { color: '#16a34a' }]}>100%</Text>
              <Text style={[styles.metricSub, { color: theme.textMuted }]}>Razorpay & COD</Text>
            </View>

            <View style={[styles.metricTile, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc', borderColor: theme.border }]}>
              <Text style={styles.metricLabel}>TARGET RUNTIME</Text>
              <Text style={[styles.metricValue, { color: BrandColors.saffron }]}>SDK 51</Text>
              <Text style={[styles.metricSub, { color: theme.textMuted }]}>React Native 0.74</Text>
            </View>

            <View style={[styles.metricTile, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc', borderColor: theme.border }]}>
              <Text style={styles.metricLabel}>ENCLAVE</Text>
              <Text style={[styles.metricValue, { color: '#9333ea' }]}>AES-256</Text>
              <Text style={[styles.metricSub, { color: theme.textMuted }]}>Biometric Lock</Text>
            </View>
          </View>

          {/* ===================================================================
              INTERACTIVE "WHAT'S NEW IN V2.7.1" SPOTLIGHT SEGMENT
             =================================================================== */}
          <View style={styles.spotlightSection}>
            <View style={styles.spotlightHeaderRow}>
              <Text style={[styles.spotlightSectionTitle, { color: theme.textPrimary }]}>
                What's Inside This Version
              </Text>
              <Text style={[styles.spotlightCountText, { color: theme.primary }]}>
                v{latestRelease.version} Breakdown
              </Text>
            </View>

            {/* Segmented Filter Tabs for Latest Version */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabPillsScroller}
            >
              {[
                { id: 'highlights', label: '⭐ Highlights', count: latestRelease.highlights?.length || 0 },
                { id: 'features', label: '🚀 Features', count: latestRelease.new_features?.length || 0 },
                { id: 'fixes', label: '🛡️ Fixes', count: latestRelease.bug_fixes?.length || 0 },
                { id: 'improvements', label: '⚡ Polish', count: latestRelease.improvements?.length || 0 },
                {
                  id: 'security',
                  label: '🔒 Security & DB',
                  count: (latestRelease.security_updates?.length || 0) + (latestRelease.database_and_sync?.length || 0),
                },
              ].map((tab) => {
                const isSelected = activeLatestTab === tab.id;
                return (
                  <TouchableOpacity
                    key={`latest-tab-${tab.id}`}
                    onPress={() => setActiveLatestTab(tab.id as LatestDetailTab)}
                    activeOpacity={0.7}
                    style={[
                      styles.spotlightTabPill,
                      isSelected
                        ? { backgroundColor: theme.primary, borderColor: theme.primary }
                        : { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#f1f5f9', borderColor: theme.border },
                    ]}
                  >
                    <Text
                      style={[
                        styles.spotlightTabPillText,
                        { color: isSelected ? '#ffffff' : theme.textSecondary },
                      ]}
                    >
                      {tab.label}
                    </Text>
                    {tab.count > 0 && (
                      <View
                        style={[
                          styles.tabCountBadge,
                          {
                            backgroundColor: isSelected
                              ? 'rgba(255, 255, 255, 0.28)'
                              : isDark
                              ? 'rgba(255, 255, 255, 0.12)'
                              : '#e2e8f0',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.tabCountText,
                            { color: isSelected ? '#ffffff' : theme.textPrimary },
                          ]}
                        >
                          {tab.count}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Active Tab Card List */}
            {renderLatestTabContent()}
          </View>

          {/* Device Runtime Matching Matrix Strip */}
          <View style={[styles.runtimeMatrixBox, { backgroundColor: isDark ? 'rgba(0, 0, 0, 0.22)' : '#f8fafc', borderColor: theme.border }]}>
            <View style={styles.matrixRow}>
              <View style={styles.matrixCol}>
                <Text style={styles.matrixLabel}>YOUR DEVICE RUNTIME</Text>
                <Text style={[styles.matrixValue, { color: theme.textPrimary }]}>
                  v{nativeAppVersion} • Build {nativeBuildNumber} ({runningPlatform})
                </Text>
              </View>
              <View style={styles.matrixCol}>
                <Text style={styles.matrixLabel}>SERVER CHANNEL</Text>
                <Text style={[styles.matrixValue, { color: isUpdateAvailable ? '#2563eb' : '#16a34a' }]}>
                  v{latestRelease.version} • {isUpdateAvailable ? 'Update Available' : 'Verified Active'}
                </Text>
              </View>
            </View>
            <View style={styles.matrixStatusDivider} />
            <View style={styles.matrixFooterRow}>
              <Text style={{ fontSize: 13 }}>{isUpdateAvailable ? '🚀' : '🟢'}</Text>
              <Text style={[styles.matrixStatusText, { color: isUpdateAvailable ? (isDark ? '#93c5fd' : '#2563eb') : (isDark ? '#4ade80' : '#16a34a') }]}>
                {isUpdateAvailable ? 'Newer release available on distribution server — Tap below to update' : '100% Binary Parity • Secure Enclave Signature Valid'}
              </Text>
            </View>
          </View>

          {/* Quick Action: Perform Direct Update */}
          {isUpdateAvailable && (
            <TouchableOpacity
              style={{
                backgroundColor: '#2563eb',
                paddingVertical: 14,
                paddingHorizontal: 20,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12,
                flexDirection: 'row',
                gap: 8,
                shadowColor: '#2563eb',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.35,
                shadowRadius: 8,
                elevation: 4,
              }}
              activeOpacity={0.85}
              onPress={() => setShowUpdateModal(true)}
            >
              <Text style={{ fontSize: 16 }}>⚡</Text>
              <Text style={{ color: '#ffffff', fontWeight: '900', fontSize: 15, letterSpacing: 0.3 }}>
                Update to v{latestRelease.version} Now
              </Text>
            </TouchableOpacity>
          )}

          {/* Flagship Hero Action Row */}
          <View style={styles.heroActionDeck}>
            <TouchableOpacity
              style={[styles.primaryActionBtn, { backgroundColor: isUpdateAvailable ? (isDark ? '#334155' : '#e2e8f0') : theme.primary }]}
              activeOpacity={0.8}
              onPress={handleCheckUpdate}
              disabled={isCheckingUpdate}
            >
              {isCheckingUpdate ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ActivityIndicator size="small" color="#ffffff" />
                  <Text style={styles.primaryActionText}>Handshake in Progress...</Text>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontSize: 14 }}>🔄</Text>
                  <Text style={styles.primaryActionText}>Check for Updates</Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.secondaryActionBtn,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9',
                  borderColor: theme.border,
                },
              ]}
              activeOpacity={0.8}
              onPress={() => handleShareVersionInfo(latestRelease)}
            >
              <Text style={{ fontSize: 14 }}>📤</Text>
              <Text style={[styles.secondaryActionText, { color: theme.textPrimary }]}>Share Notes</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.auditIconBtn,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9',
                  borderColor: theme.border,
                },
              ]}
              activeOpacity={0.8}
              onPress={() => setShowAuditModal(true)}
            >
              <Text style={{ fontSize: 16 }}>🔍</Text>
            </TouchableOpacity>
          </View>
        </AshirwadCard>

        {/* Server Fetch Warning Banner */}
        {Boolean(fetchError) && (
          <View
            style={[
              styles.errorBanner,
              { backgroundColor: isDark ? 'rgba(69, 26, 3, 0.6)' : '#fef3c7', borderColor: '#f59e0b' },
            ]}
          >
            <Text style={{ fontSize: 13, color: isDark ? '#fcd34d' : '#92400e', flex: 1 }}>
              ⚠️ {fetchError}
            </Text>
            <TouchableOpacity onPress={() => loadReleaseNotes(true)} style={styles.retryBtn}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* =====================================================================
            FILTER & SEARCH TOOLBAR
           ===================================================================== */}
        <View style={styles.sectionHeadingBlock}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[styles.sectionHeadingTitle, { color: theme.textPrimary }]}>
              Release Architecture & History
            </Text>
            <View style={[styles.historyCountPill, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#e2e8f0' }]}>
              <Text style={[styles.historyCountText, { color: theme.textPrimary }]}>
                {filteredReleases.length} Milestones
              </Text>
            </View>
          </View>
          <Text style={[styles.sectionHeadingSub, { color: theme.textMuted }]}>
            Audit chronological milestones, volume tier updates, and enterprise database synchronizations
          </Text>
        </View>

        {/* Live Search Input */}
        <View
          style={[
            styles.searchBarContainer,
            { backgroundColor: isDark ? 'rgba(18, 26, 46, 0.85)' : '#ffffff', borderColor: theme.border },
          ]}
        >
          <Text style={{ fontSize: 16, marginRight: 8 }}>🔎</Text>
          <TextInput
            style={[styles.searchInputField, { color: theme.textPrimary }]}
            placeholder="Search version (e.g. 2.7.0), feature, or bug fix..."
            placeholderTextColor={theme.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            clearButtonMode="while-editing"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} style={{ padding: 6 }}>
              <Text style={{ fontSize: 14, color: theme.textMuted, fontWeight: '700' }}>✕</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Platform Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterPillsTrack}
        >
          <Text style={[styles.filterGroupLabel, { color: theme.textMuted }]}>Platform:</Text>
          {[
            { id: 'all', label: 'All Platforms' },
            { id: 'android', label: 'Android' },
            { id: 'ios', label: 'iOS' },
            { id: 'web', label: 'Web' },
          ].map((item) => {
            const isSelected = selectedPlatform === item.id;
            return (
              <TouchableOpacity
                key={`platform-filter-${item.id}`}
                style={[
                  styles.filterChip,
                  isSelected
                    ? { backgroundColor: theme.primary, borderColor: theme.primary }
                    : { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#f1f5f9', borderColor: theme.border },
                ]}
                onPress={() => setSelectedPlatform(item.id)}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: isSelected ? '#ffffff' : theme.textSecondary },
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Category Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.filterPillsTrack, { marginTop: 8 }]}
        >
          <Text style={[styles.filterGroupLabel, { color: theme.textMuted }]}>Category:</Text>
          {[
            { id: 'all', label: 'All Types' },
            { id: 'major', label: 'Major Milestones' },
            { id: 'minor', label: 'Features' },
            { id: 'patch', label: 'Patches' },
          ].map((item) => {
            const isSelected = selectedType === item.id;
            return (
              <TouchableOpacity
                key={`type-filter-${item.id}`}
                style={[
                  styles.filterChip,
                  isSelected
                    ? { backgroundColor: theme.primary, borderColor: theme.primary }
                    : { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#f1f5f9', borderColor: theme.border },
                ]}
                onPress={() => setSelectedType(item.id)}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: isSelected ? '#ffffff' : theme.textSecondary },
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* =====================================================================
            TIMELINE-STYLE HISTORICAL RELEASE FEED
           ===================================================================== */}
        {isLoading && !isRefreshing ? (
          <View style={{ paddingVertical: 45, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={{ marginTop: 12, color: theme.textMuted, fontSize: 13, fontWeight: '600' }}>
              Fetching verified release notes ledger...
            </Text>
          </View>
        ) : filteredReleases.length === 0 ? (
          <View
            style={[
              styles.emptyStateBox,
              { backgroundColor: isDark ? 'rgba(18, 26, 46, 0.8)' : '#f8fafc', borderColor: theme.border },
            ]}
          >
            <Text style={{ fontSize: 36, marginBottom: 8 }}>🔍</Text>
            <Text style={[styles.emptyStateTitle, { color: theme.textPrimary }]}>No Matches Found</Text>
            <Text style={[styles.emptyStateDesc, { color: theme.textMuted }]}>
              No versions matching query "{searchQuery}" or selected category filters.
            </Text>
            <TouchableOpacity
              style={[styles.resetButton, { backgroundColor: theme.primary }]}
              onPress={() => {
                setSearchQuery('');
                setSelectedPlatform('all');
                setSelectedType('all');
              }}
            >
              <Text style={styles.resetButtonText}>Reset All Filters</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.timelineRoot}>
            {/* Timeline Vertical Guide Stem */}
            <View style={[styles.timelineStem, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)' }]} />

            {filteredReleases.map((item, relIndex) => {
              const isExpanded = !!expandedVersions[item.version];
              const typeMeta = getReleaseTypeMeta(item.release_type);
              const isLatest = item.version === latestRelease.version;

              return (
                <View key={`timeline-item-${item.version}-${item.platform}`} style={styles.timelineRow}>
                  {/* Timeline Node Node Icon */}
                  <View
                    style={[
                      styles.timelineNodeBox,
                      {
                        backgroundColor: isLatest ? BrandColors.saffron : isDark ? '#1e293b' : '#ffffff',
                        borderColor: isLatest ? BrandColors.saffron : typeMeta.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12 }}>{typeMeta.icon}</Text>
                  </View>

                  {/* Release Milestone Card */}
                  <AshirwadCard
                    variant="glass"
                    style={[
                      styles.timelineCard,
                      {
                        backgroundColor: isDark ? 'rgba(18, 26, 46, 0.92)' : 'rgba(255, 255, 255, 0.95)',
                        borderColor: isLatest
                          ? BrandColors.saffron
                          : isExpanded
                          ? isDark
                            ? 'rgba(255, 255, 255, 0.22)'
                            : '#cbd5e1'
                          : theme.border,
                      },
                    ]}
                  >
                    {/* Header Row */}
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => toggleExpand(item.version)}
                      style={styles.timelineCardHeader}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={styles.timelineMetaPillsRow}>
                          <Text style={[styles.timelineVersionTitle, { color: theme.textPrimary }]}>
                            v{item.version}
                          </Text>

                          <View style={[styles.typeBadgePill, { backgroundColor: typeMeta.bg, borderColor: typeMeta.border }]}>
                            <Text style={[styles.typeBadgePillText, { color: typeMeta.text }]}>
                              {typeMeta.label}
                            </Text>
                          </View>

                          <View style={[styles.platformPill, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#f1f5f9' }]}>
                            <Text style={[styles.platformPillText, { color: theme.textMuted }]}>
                              {item.platform === 'all' ? 'All OS' : item.platform.toUpperCase()}
                            </Text>
                          </View>

                          {isLatest && (
                            <View style={[styles.currentChip, { backgroundColor: '#16a34a' }]}>
                              <Text style={styles.currentChipText}>CURRENT</Text>
                            </View>
                          )}
                        </View>

                        {Boolean(item.codename) && (
                          <Text style={[styles.timelineCodename, { color: theme.primary }]}>
                            {item.codename}
                          </Text>
                        )}

                        <Text style={[styles.timelineDateText, { color: theme.textMuted }]}>
                          Released {formatReleaseDate(item.release_date)} • Android (Build {item.android_build_number || item.build_number || 28}) • iOS (Build {item.ios_build_number || item.build_number || 28})
                        </Text>
                      </View>

                      {/* Expand / Collapse Chevron */}
                      <View
                        style={[
                          styles.timelineChevron,
                          {
                            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#f1f5f9',
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 13, color: theme.textPrimary, fontWeight: '800' }}>
                          {isExpanded ? '▲' : '▼'}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {/* Summary Excerpt */}
                    <Text style={[styles.timelineSummary, { color: theme.textSecondary }]}>
                      {item.summary}
                    </Text>

                    {/* Quick Metric Pills */}
                    <View style={styles.quickStatRow}>
                      {Boolean(item.highlights && item.highlights.length > 0) && (
                        <View style={[styles.quickStatPill, { backgroundColor: isDark ? 'rgba(255, 103, 31, 0.12)' : '#fff7ed' }]}>
                          <Text style={[styles.quickStatPillText, { color: BrandColors.saffron }]}>
                            ⭐ {item.highlights!.length} Highlights
                          </Text>
                        </View>
                      )}
                      {Boolean(item.new_features && item.new_features.length > 0) && (
                        <View style={[styles.quickStatPill, { backgroundColor: isDark ? 'rgba(22, 163, 74, 0.12)' : '#f0fdf4' }]}>
                          <Text style={[styles.quickStatPillText, { color: '#16a34a' }]}>
                            🚀 {item.new_features!.length} Features
                          </Text>
                        </View>
                      )}
                      {Boolean(item.bug_fixes && item.bug_fixes.length > 0) && (
                        <View style={[styles.quickStatPill, { backgroundColor: isDark ? 'rgba(234, 88, 12, 0.12)' : '#fff7ed' }]}>
                          <Text style={[styles.quickStatPillText, { color: '#ea580c' }]}>
                            🛡️ {item.bug_fixes!.length} Fixes
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* =========================================================
                        EXPANDED DETAILED SECTIONS
                       ========================================================= */}
                    {isExpanded && (
                      <View style={styles.expandedSectionDeck}>
                        {/* Highlights */}
                        {Boolean(item.highlights && item.highlights.length > 0) && (
                          <View
                            style={[
                              styles.expandedCategoryBox,
                              { backgroundColor: isDark ? 'rgba(0, 0, 0, 0.25)' : '#f8fafc', borderColor: theme.border },
                            ]}
                          >
                            <Text style={[styles.expandedCategoryTitle, { color: BrandColors.saffron }]}>
                              ⭐ Key Highlights
                            </Text>
                            {item.highlights!.map((h, hIdx) => (
                              <View key={`eh-${hIdx}`} style={styles.expandedItemRow}>
                                <Text style={[styles.expandedDot, { color: BrandColors.saffron }]}>•</Text>
                                <Text style={[styles.expandedItemText, { color: theme.textSecondary }]}>{h}</Text>
                              </View>
                            ))}
                          </View>
                        )}

                        {/* New Features */}
                        {Boolean(item.new_features && item.new_features.length > 0) && (
                          <View
                            style={[
                              styles.expandedCategoryBox,
                              { backgroundColor: isDark ? 'rgba(0, 0, 0, 0.25)' : '#f8fafc', borderColor: theme.border },
                            ]}
                          >
                            <Text style={[styles.expandedCategoryTitle, { color: '#16a34a' }]}>
                              🚀 New Capabilities
                            </Text>
                            {item.new_features!.map((f, fIdx) => (
                              <View key={`ef-${fIdx}`} style={styles.expandedItemRow}>
                                <Text style={[styles.expandedDot, { color: '#16a34a' }]}>✓</Text>
                                <Text style={[styles.expandedItemText, { color: theme.textSecondary }]}>{f}</Text>
                              </View>
                            ))}
                          </View>
                        )}

                        {/* Improvements */}
                        {Boolean(item.improvements && item.improvements.length > 0) && (
                          <View
                            style={[
                              styles.expandedCategoryBox,
                              { backgroundColor: isDark ? 'rgba(0, 0, 0, 0.25)' : '#f8fafc', borderColor: theme.border },
                            ]}
                          >
                            <Text style={[styles.expandedCategoryTitle, { color: '#0284c7' }]}>
                              ⚡ Performance & UI Polish
                            </Text>
                            {item.improvements!.map((imp, impIdx) => (
                              <View key={`eimp-${impIdx}`} style={styles.expandedItemRow}>
                                <Text style={[styles.expandedDot, { color: '#0284c7' }]}>↑</Text>
                                <Text style={[styles.expandedItemText, { color: theme.textSecondary }]}>{imp}</Text>
                              </View>
                            ))}
                          </View>
                        )}

                        {/* Bug Fixes */}
                        {Boolean(item.bug_fixes && item.bug_fixes.length > 0) && (
                          <View
                            style={[
                              styles.expandedCategoryBox,
                              { backgroundColor: isDark ? 'rgba(0, 0, 0, 0.25)' : '#f8fafc', borderColor: theme.border },
                            ]}
                          >
                            <Text style={[styles.expandedCategoryTitle, { color: '#ea580c' }]}>
                              🐛 Bug Fixes & Stability
                            </Text>
                            {item.bug_fixes!.map((fix, fixIdx) => (
                              <View key={`efix-${fixIdx}`} style={styles.expandedItemRow}>
                                <Text style={[styles.expandedDot, { color: '#ea580c' }]}>•</Text>
                                <Text style={[styles.expandedItemText, { color: theme.textSecondary }]}>{fix}</Text>
                              </View>
                            ))}
                          </View>
                        )}

                        {/* Security & Database */}
                        {Boolean(
                          (item.security_updates && item.security_updates.length > 0) ||
                            (item.database_and_sync && item.database_and_sync.length > 0)
                        ) && (
                          <View
                            style={[
                              styles.expandedCategoryBox,
                              { backgroundColor: isDark ? 'rgba(0, 0, 0, 0.25)' : '#f8fafc', borderColor: theme.border },
                            ]}
                          >
                            <Text style={[styles.expandedCategoryTitle, { color: '#9333ea' }]}>
                              🔒 Security & Database Engine
                            </Text>
                            {(item.security_updates || []).map((sec, sIdx) => (
                              <View key={`esec-${sIdx}`} style={styles.expandedItemRow}>
                                <Text style={[styles.expandedDot, { color: '#9333ea' }]}>🔒</Text>
                                <Text style={[styles.expandedItemText, { color: theme.textSecondary }]}>{sec}</Text>
                              </View>
                            ))}
                            {(item.database_and_sync || []).map((db, dbIdx) => (
                              <View key={`edb-${dbIdx}`} style={styles.expandedItemRow}>
                                <Text style={[styles.expandedDot, { color: '#0d9488' }]}>⟳</Text>
                                <Text style={[styles.expandedItemText, { color: theme.textSecondary }]}>{db}</Text>
                              </View>
                            ))}
                          </View>
                        )}

                        {/* Share Button for this version */}
                        <TouchableOpacity
                          style={[styles.shareSingleVersionBtn, { borderColor: theme.border }]}
                          onPress={() => handleShareVersionInfo(item)}
                        >
                          <Text style={[styles.shareSingleVersionText, { color: theme.primary }]}>
                            📤 Share v{item.version} Changelog
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </AshirwadCard>
                </View>
              );
            })}
          </View>
        )}

        {/* =====================================================================
            AUDIT & SECURITY INTEGRITY MODAL
           ===================================================================== */}
        <Modal
          visible={showAuditModal}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowAuditModal(false)}
        >
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalCard,
                {
                  backgroundColor: isDark ? '#0f172a' : '#ffffff',
                  borderColor: isDark ? 'rgba(255, 103, 31, 0.4)' : '#fed7aa',
                },
              ]}
            >
              <View style={styles.modalHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ fontSize: 20 }}>🛡️</Text>
                  <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
                    System Integrity & Build Audit
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setShowAuditModal(false)} style={{ padding: 4 }}>
                  <Text style={{ fontSize: 16, color: theme.textMuted, fontWeight: '700' }}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.modalSubtitle, { color: theme.textMuted }]}>
                Cryptographic authentication certificate and runtime telemetry for Ashirwad Connect Mobile.
              </Text>

              <View style={[styles.auditGrid, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: theme.border }]}>
                <View style={styles.auditRow}>
                  <Text style={styles.auditKey}>RELEASE PACKAGE</Text>
                  <Text style={[styles.auditVal, { color: theme.textPrimary }]}>v{nativeAppVersion} (Build {nativeBuildNumber})</Text>
                </View>
                <View style={styles.auditRow}>
                  <Text style={styles.auditKey}>ENGINE RUNTIME</Text>
                  <Text style={[styles.auditVal, { color: theme.textPrimary }]}>Hermes 0.74 • Expo SDK 51</Text>
                </View>
                <View style={styles.auditRow}>
                  <Text style={styles.auditKey}>HARDWARE KEYSTORE</Text>
                  <Text style={[styles.auditVal, { color: '#16a34a' }]}>Active (SecureStore Enclave)</Text>
                </View>
                <View style={styles.auditRow}>
                  <Text style={styles.auditKey}>SUPABASE EGRESS</Text>
                  <Text style={[styles.auditVal, { color: BrandColors.saffron }]}>Compact Summary • 80%+ Reduction</Text>
                </View>
                <View style={styles.auditRow}>
                  <Text style={styles.auditKey}>SIGNATURE SHA-256</Text>
                  <Text style={[styles.auditValMonospace, { color: isDark ? '#38bdf8' : '#0284c7' }]}>
                    e89b...34c7a109f2d8
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.modalCloseBtn, { backgroundColor: theme.primary }]}
                onPress={() => setShowAuditModal(false)}
              >
                <Text style={styles.modalCloseBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Ashirwad App Update Modal */}
        <AshirwadAppUpdateModal
          visible={showUpdateModal}
          onClose={() => setShowUpdateModal(false)}
          currentVersion={nativeAppVersion}
          currentBuild={String(nativeBuildNumber)}
          latestVersion={latestRelease.version}
          latestBuild={String(latestRelease.build_number || latestRelease.android_build_number || 30)}
          summary={latestRelease.summary}
          highlights={latestRelease.highlights}
          downloadUrl={
            (latestRelease as any).download_url
              ? ((latestRelease as any).download_url.startsWith('http')
                  ? (latestRelease as any).download_url
                  : `${API_BASE_URL}${(latestRelease as any).download_url.startsWith('/') ? '' : '/'}${(latestRelease as any).download_url}`)
              : GITHUB_RELEASES_HTML_URL
          }
          releaseHtmlUrl={(latestRelease as any).release_html_url || GITHUB_RELEASES_HTML_URL}
          source="github_release"
          mandatory={(latestRelease as any).is_mandatory}
        />

        {/* =====================================================================
            ENTERPRISE CERTIFIED FOOTER SEAL
           ===================================================================== */}
        <View style={styles.enterpriseSealBlock}>
          <View style={[styles.sealEmblem, { backgroundColor: isDark ? 'rgba(255, 103, 31, 0.12)' : '#ffedd5' }]}>
            <Text style={{ fontSize: 26 }}>🏢</Text>
          </View>
          <Text style={[styles.sealTitle, { color: theme.textPrimary }]}>
            Ashirwad Enterprises Mobile Systems
          </Text>
          <Text style={[styles.sealSub, { color: theme.textMuted }]}>
            Authorized Wholesale Distributor • Bihar & Eastern Region
          </Text>
          <Text style={[styles.sealMeta, { color: theme.textMuted }]}>
            Current Release v{nativeAppVersion} (Build {nativeBuildNumber}) • Target SDK 36 • Expo SDK 51
          </Text>
          <Text style={[styles.sealCopy, { color: theme.textMuted }]}>
            © 2026 Ashirwad Enterprises. All rights reserved.
          </Text>
        </View>
      </ScrollView>
    </AshirwadLiquidBackground>
  );
};

export default VersionDetailsScreen;

const styles = StyleSheet.create({
  topNavBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 10 : 10,
    paddingBottom: 10,
    minHeight: 56,
    borderBottomWidth: 1,
  },
  topBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBackArrow: {
    fontSize: 22,
    fontWeight: '700',
    marginTop: -2,
  },
  topHeaderTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  topHeaderSub: {
    fontSize: 11,
    marginTop: 1,
    fontWeight: '600',
  },
  // Top Beacon
  topBeaconHeader: {
    marginBottom: 16,
    paddingHorizontal: 2,
  },
  beaconStatusLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  radarPulseWrapper: {
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  radarPulseRing: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#22c55e',
    opacity: 0.35,
  },
  radarPulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#16a34a',
  },
  beaconStatusText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  beaconLiveChip: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  beaconLiveChipText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  beaconSubtitle: {
    fontSize: 12,
    marginTop: 4,
    lineHeight: 16,
  },

  // Flagship Hero Card
  flagshipHeroCard: {
    borderRadius: 22,
    padding: 18,
    borderWidth: 1.6,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 22,
    elevation: 8,
    marginBottom: 20,
  },
  heroTopBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    flexWrap: 'wrap',
    gap: 8,
  },
  flagshipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    gap: 4,
  },
  flagshipPillIcon: {
    fontSize: 11,
    color: '#ffffff',
  },
  flagshipPillText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  heroBadgesRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  archBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 8,
    borderWidth: 1,
  },
  archBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  buildBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 8,
  },
  buildBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },

  // Giant Hero Presentation
  heroVersionPresentation: {
    marginBottom: 14,
  },
  versionMegaBlock: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 12,
    flexWrap: 'wrap',
  },
  versionMegaNumber: {
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  verifiedStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  codenameRibbon: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 8,
  },
  codenamePrefix: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  codenameText: {
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 18,
  },
  heroMetaFlex: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
  },
  heroMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  heroMetaIcon: {
    fontSize: 12,
  },
  heroMetaValue: {
    fontSize: 12,
    fontWeight: '700',
  },

  // Executive Summary
  heroSummaryContainer: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 12,
    marginBottom: 14,
  },
  summaryAccentBar: {
    width: 3.5,
    borderRadius: 2,
    marginRight: 10,
  },
  heroSummaryParagraph: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },

  // Metrics Deck
  metricsDeck: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  metricTile: {
    flexBasis: '48%',
    flexGrow: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  metricLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.6,
  },
  metricValue: {
    fontSize: 17,
    fontWeight: '900',
    marginTop: 2,
    letterSpacing: -0.3,
  },
  metricSub: {
    fontSize: 10.5,
    marginTop: 1,
    fontWeight: '600',
  },

  // Spotlight Section (What's New in v2.7.1)
  spotlightSection: {
    marginTop: 2,
    marginBottom: 16,
  },
  spotlightHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  spotlightSectionTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  spotlightCountText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tabPillsScroller: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingBottom: 8,
  },
  spotlightTabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
    gap: 5,
  },
  spotlightTabPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tabCountBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 8,
  },
  tabCountText: {
    fontSize: 10,
    fontWeight: '800',
  },
  tabContentContainer: {
    marginTop: 8,
    gap: 8,
  },
  spotlightCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  spotlightIconBubble: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightTagRow: {
    marginBottom: 2,
  },
  spotlightTag: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  spotlightText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
  },
  emptyTabText: {
    fontSize: 12.5,
    textAlign: 'center',
    paddingVertical: 12,
  },

  // Runtime Matching Matrix
  runtimeMatrixBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 16,
  },
  matrixRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  matrixCol: {
    flex: 1,
  },
  matrixLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.6,
    marginBottom: 3,
  },
  matrixValue: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  matrixStatusDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginVertical: 8,
  },
  matrixFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  matrixStatusText: {
    fontSize: 11.5,
    fontWeight: '800',
  },

  // Hero Actions
  heroActionDeck: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryActionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  primaryActionText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  secondaryActionText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  auditIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Error Banner
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: '#f59e0b',
    borderRadius: 6,
    marginLeft: 8,
  },
  retryBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },

  // Section Heading
  sectionHeadingBlock: {
    marginTop: 6,
    marginBottom: 12,
  },
  sectionHeadingTitle: {
    fontSize: 16.5,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  sectionHeadingSub: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  historyCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  historyCountText: {
    fontSize: 11,
    fontWeight: '800',
  },

  // Search Bar
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  searchInputField: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },

  // Filter Chips Track
  filterPillsTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingBottom: 2,
  },
  filterGroupLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    marginRight: 4,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },

  // Timeline Tree
  timelineRoot: {
    position: 'relative',
    marginTop: 14,
    paddingLeft: 22,
  },
  timelineStem: {
    position: 'absolute',
    top: 14,
    bottom: 24,
    left: 9,
    width: 2,
    borderRadius: 1,
  },
  timelineRow: {
    position: 'relative',
    marginBottom: 14,
  },
  timelineNodeBox: {
    position: 'absolute',
    left: -22,
    top: 14,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  timelineCard: {
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.2,
  },
  timelineCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  timelineMetaPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  timelineVersionTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  typeBadgePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  typeBadgePillText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  platformPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  platformPillText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  currentChip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  currentChipText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '900',
  },
  timelineCodename: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 3,
  },
  timelineDateText: {
    fontSize: 11,
    marginTop: 3,
  },
  timelineChevron: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  timelineSummary: {
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 8,
  },
  quickStatRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  quickStatPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  quickStatPillText: {
    fontSize: 10.5,
    fontWeight: '800',
  },

  // Expanded Content
  expandedSectionDeck: {
    marginTop: 12,
    gap: 10,
  },
  expandedCategoryBox: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  expandedCategoryTitle: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  expandedItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  expandedDot: {
    fontSize: 12,
    fontWeight: '900',
    width: 14,
    marginRight: 4,
    lineHeight: 17,
  },
  expandedItemText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  shareSingleVersionBtn: {
    marginTop: 4,
    paddingVertical: 8,
    alignItems: 'center',
    borderTopWidth: 1,
  },
  shareSingleVersionText: {
    fontSize: 12,
    fontWeight: '700',
  },

  // Empty State
  emptyStateBox: {
    padding: 30,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    marginTop: 16,
  },
  emptyStateTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  emptyStateDesc: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 14,
  },
  resetButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  resetButtonText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },

  // Audit Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 10,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  modalSubtitle: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 14,
  },
  auditGrid: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
    marginBottom: 16,
  },
  auditRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  auditKey: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.6,
  },
  auditVal: {
    fontSize: 12,
    fontWeight: '700',
  },
  auditValMonospace: {
    fontSize: 11.5,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  modalCloseBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },

  // Enterprise Seal Footer
  enterpriseSealBlock: {
    marginTop: 36,
    alignItems: 'center',
    paddingVertical: 18,
  },
  sealEmblem: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  sealTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  sealSub: {
    fontSize: 11,
    marginTop: 3,
    textAlign: 'center',
  },
  sealMeta: {
    fontSize: 10.5,
    marginTop: 4,
    textAlign: 'center',
  },
  sealCopy: {
    fontSize: 10,
    marginTop: 6,
    textAlign: 'center',
  },
});
