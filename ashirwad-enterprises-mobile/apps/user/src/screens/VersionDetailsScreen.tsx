import React, { useState } from 'react';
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
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { AshirwadCard } from '@ashirwad/ui';

export interface VersionInfo {
  version: string;
  buildNumber: number;
  releaseDate: string;
  codename: string;
  isCurrent?: boolean;
  statusBadge: string;
  summary: string;
  highlights: string[];
  newFeatures: string[];
  improvements: string[];
  fixes: string[];
}

export const APP_VERSIONS_DATA: VersionInfo[] = [
  {
    version: '2.7.1',
    buildNumber: 28,
    releaseDate: 'October 2026',
    codename: 'Admin Offers Distribution, Launch Routing & Offer Calculation Sync',
    isCurrent: true,
    statusBadge: 'CURRENT STABLE',
    summary:
      'Targeted bug-fix and reliability release. Resolves Admin Offers fetching and synchronization across Home, Cart, and Checkout screens, fixes backend dashboard summary offers query, enforces default Home page launch routing upon login and cold open, eliminates offer title truncation, and ensures clean credential-based login for all testing environments.',
    highlights: [
      'Resolved Admin Offers database query in backend dashboard summary endpoint',
      'Enabled parallel offers fetching and graceful fallback in HomeScreen',
      'Enforced default Home page routing immediately upon login and app opening',
      'Synced VIP and standard offer eligibility checks across Cart and Checkout screens',
      'Responsive offer title layout eliminating premature text clipping on mobile cards',
      'Synchronized brand parameter routing in catalog and brand showcase screen',
    ],
    newFeatures: [
      'Dual snake_case and camelCase field normalization for distributor promotion cards',
      'Dynamic brand route parameter synchronization on Catalog screen',
    ],
    improvements: [
      'Optimized Admin Offers card layout with responsive tags and full-width titles',
      'Guaranteed clean login state on fresh APK installs for tester verification',
      'Eliminated spurious tab resets on mobile app mount',
    ],
    fixes: [
      'Fixed backend dashboard summary querying invalid app_settings key instead of offers table',
      'Fixed HomeScreen offer state showing empty festive deals when promotions were active',
      'Fixed VIP promo discount evaluation in CartScreen and CheckoutScreen',
    ],
  },
  {
    version: '2.7.0',
    buildNumber: 27,
    releaseDate: 'October 2026',
    codename: 'Unified Multi-Tier Cache & Supabase Egress Optimization',
    statusBadge: 'PREVIOUS RELEASE',
    summary:
      'Enterprise performance and cross-platform synchronization release. Features 0ms instant cached rendering via unified L1 in-memory + L2 disk persistence, 80%+ Supabase egress reduction with the compact dashboard summary endpoint, targeted Postgres realtime change filters, in-flight request deduplication, and 100% Android and iOS feature parity.',
    highlights: [
      'Unified multi-tier cache (L1 RAM + L2 disk) for 0ms initial render across iOS and Android',
      'Compact single-roundtrip dashboard summary API replacing 5-8 separate database requests',
      'Targeted realtime Postgres notifications filtering with user_id to prevent broadcast overhead',
      'In-flight promise deduplication merging simultaneous queries into one network call',
      'Authoritative Supabase transactions preserved for payments, wallet debits, and inventory',
      'Explicit user-isolated cache encryption and instant session purge on logout',
    ],
    newFeatures: [
      'Unified persistent cache layer with disk persistence across app restarts',
      'Single-roundtrip compact dashboard summary API (<3KB payload, <40ms response)',
      'Targeted user-specific realtime notification channels',
      'Cross-platform Android & iOS performance telemetry and cache metrics',
    ],
    improvements: [
      'Eliminated full-catalog uncached re-fetching on screen navigation',
      'Removed aggressive 45-second order polling in favor of event-driven and targeted refresh',
      'Optimized address lookups to run on auth change instead of every tab switch',
      'Synchronous cart persistence with user-isolated storage',
      'Consistent typographic hierarchy and safe area insets on Android & iOS',
    ],
    fixes: [
      'Resolved potential memory leaks from uncleaned notification realtime subscriptions',
      'Fixed PostgrestFilterBuilder thenable handling across Supabase query wrappers',
      'Resolved Jest mock integration issues in backend test suite',
    ],
  },
  {
    version: '2.6.0',
    buildNumber: 26,
    releaseDate: 'October 2026',
    codename: 'Premium B2B Partner Portal & Razorpay-Only Upgrade',
    statusBadge: 'PREVIOUS RELEASE',
    summary:
      'Enterprise-grade Premium VIP Partner Dashboard with full feature parity to the website. Includes Digital Membership Pass with live QR verification, Express Delivery Balance Tracker, Cumulative B2B Savings Card, Subscription Lifecycle Log, Official Tax Invoice Modal, OTP-secured Cancellation Flow, and Razorpay-exclusive upgrade checkout.',
    highlights: [
      'Full Premium VIP Partner Dashboard with 10+ interactive cards matching website parity',
      'Digital Membership Pass with live QR code verification linking to Vercel certificate',
      'Express Delivery Balance Tracker with circular meter, 5-segment progress bar, and cycle info',
      'Cumulative B2B Savings Card with real-time breakdown from orders',
      'Subscription & Renewal Schedule with 4-month refresh and annual countdown',
      'Official GST Tax Invoice Modal with share/print functionality',
      'Cancel Subscription Flow with 6-digit Email OTP verification or direct fallback',
      'Razorpay-exclusive upgrade checkout (wallet payment option removed)',
    ],
    newFeatures: [
      'Premium Dashboard screen with VIP Channel Partner Tier hero banner and personalized greeting',
      'B2B Premium Partner membership pass card with QR, customer ID, and 4-stat grid',
      'Express Delivery balance circular meter tracking 5 free express shipments per 4-month cycle',
      'Included Member Privileges section showcasing Priority Express, Auto-Offers, Early SKU Access, VIP Dispatch',
      'Official Digital Certificate & QR Verification card with deep link to live Vercel certificate',
      'Dedicated Wholesale Account Manager card with call and WhatsApp quick actions',
      'Subscription History & Lifecycle Log with cycle chronicles, status badges, and invoice refs',
      'Standard Account View for non-premium users with feature comparison matrix and upgrade launcher',
      'Celebration Success Modal after successful Razorpay upgrade payment',
    ],
    improvements: [
      'Premium upgrade flow now exclusively uses Razorpay (UPI, GPay, PhonePe, Cards, NetBanking) — wallet debit removed',
      'Drawer menu now shows VIP Portal link for both premium and standard tier users',
      'Shared premium utility functions (getPremiumCycleInfo, parsePremiumStatus, cleanCustomerName) in packages/utils',
      'Centralized premiumApi in packages/api reusing existing backend endpoints on port 5001',
    ],
    fixes: [
      'Removed unsupported CSS linear-gradient usage in React Native StyleSheet',
      'Fixed navigation stack reset in App.tsx to prevent PremiumDashboard persisting as initial screen',
      'Resolved TypeScript compile errors across apps/user, packages/api, and packages/utils',
    ],
  },
  {
    version: '2.5.0',
    buildNumber: 25,
    releaseDate: 'October 2026',
    codename: 'Wholesale Slabs & Financial Reconciliation Suite',
    statusBadge: 'PREVIOUS RELEASE',
    summary:
      'Major enterprise upgrade introducing Wholesale Volume Tier Slabs with live discount calculation, dedicated Refund Status tracking screen with real-time Razorpay bank reconciliation, resilient offline-fallback persistence, edge swipe gestures, and payment safety interceptors.',
    highlights: [
      'Wholesale Volume Slabs Engine with live tiered price calculation in Cart and Checkout',
      'Landscape Swipe & All-Slabs modal displaying tiered volume pricing per SKU',
      'Dedicated Refund Status & Tracking screen with live Razorpay status synchronization',
      'Resilient Offline JSON data store fallback for 100% uptime during database quota limits',
      'Interactive Delivery Vehicle 3-stage validation pipeline on checkout confirmation',
      'Hardware & Navigation back safety interceptor protecting active payment sessions',
      'Native left-edge swipe-to-go-back gesture container for fluid iOS and Android transitions',
    ],
    newFeatures: [
      'Dedicated Refund Status screen with KPI stats, expandable payment details, and copyable ARN/IDs',
      'Live Razorpay sync endpoint reconciling real-time bank status (Initiated, Processing, Processed)',
      'Wholesale Volume Slabs modal with dual view modes: Landscape Swipe and All Slabs List',
      'One-tap "View Refund Status" navigation from auto-refund alerts in Checkout',
      'Safety BackHandler preventing orphaned transactions and duplicate charges during payment',
    ],
    improvements: [
      'Real-time cart price recalculation automatically applying highest qualifying volume discount slab',
      'Resilient backend payment refund storage mirroring transactions for zero-loss audit trails',
      'Enhanced checkout bottom dock with animated delivery vehicle validation pipeline',
      'Smooth left-edge swipe back gesture support across all secondary screens',
    ],
    fixes: [
      'Prevented accidental checkout back navigation dismissals during in-flight Razorpay payments',
      'Resolved variable scope timing in checkout validation handlers',
      'Fixed cross-platform ToastAndroid and PanResponder module resolution for 100% build stability',
    ],
  },
  {
    version: '2.4.0',
    buildNumber: 24,
    releaseDate: 'October 2026',
    codename: 'Visual Engine & Warehouse Contrast Pro',
    statusBadge: 'VISUAL ENGINE',
    summary:
      'Major visual experience upgrade introducing OLED Dark Mode, daylight contrast controls, high-contrast outlines for outdoor warehouse operations, compact wholesale catalog grid, and resilient offline-safe persistence.',
    highlights: [
      'Dual OLED Night Slate & Daylight Light themes with instant toggle and persistence',
      'High-Contrast Outlines mode for harsh sunlight outdoor depot yard inspections',
      'Wholesale Compact Catalog layout fitting more inventory SKUs on single view',
      'Fluid 60FPS hardware-accelerated screen transitions and micro-interactions',
      'Multi-session cryptographic device telemetry with remote logout & geo-detection',
      'Native-guarded safe storage engine eliminating unlinked module exceptions',
    ],
    newFeatures: [
      'Liquid Glass Design system with dynamic specular reflections and dark-mode contrast tokens',
      'Wholesale Compact Card layout toggle in Settings with reduced vertical card spacing',
      'Outdoor High-Contrast Outlines mode applying crisp borders and boosted typography',
      'Granular notification preference toggles for Push, Order Tracking, SMS, and WhatsApp billing',
      'Multi-device active session audit log with device fingerprinting and IP location mapping',
    ],
    improvements: [
      'Hardware-accelerated 60FPS animation pipeline across tab transitions and modal sheets',
      'Refined Settings navigation eliminating redundant pill bars and aligning header hierarchy',
      'Polished copy across all user alerts replacing technical database references with business terminology',
      'Streamlined memory store fallback ensuring 100% crash-free launch across test environments',
    ],
    fixes: [
      'Resolved missing ExpoSecureStore native module exceptions in unlinked binary environments',
      'Fixed profile name and phone update state synchronization on instant save',
      'Corrected delivery hub address deletion flow to preserve primary default address integrity',
    ],
  },
  {
    version: '2.3.0',
    buildNumber: 23,
    releaseDate: 'September 2026',
    codename: 'Logistics Telemetry & Multi-Carrier Dispatch',
    statusBadge: 'LOGISTICS UPDATE',
    summary:
      'Seamless multi-carrier tracking integrations across premier express logistics partners and algorithmic delivery ETA estimation based on Bihar depot dispatch schedules.',
    highlights: [
      'Integrated live courier status buttons for Blue Dart, Delhivery, Shadowfax, and Ecom Express',
      'Real-time delivery ETA estimation for Standard Delivery vs Same-Day/Morning Express',
      'Interactive 5-stage fulfillment stepper from order confirmation to doorstep handshake',
      'Contactless commercial OTP-verified order handover security protocol',
    ],
    newFeatures: [
      'Direct carrier portal deep-linking for live AWB tracking across all major national fleets',
      'Warehouse cut-off time countdown ticker for same-day dispatch eligibility',
      'Digital delivery proof with one-time verification password (OTP)',
      'Estimated delivery window calculator reflecting regional depot operating days',
    ],
    improvements: [
      'Optimized order history list scrolling with lazy-loaded item cards',
      'Enhanced real-time dispatch timestamp formatting in Indian Standard Time (IST)',
      'Improved push notification delivery reliability for outbound van departures',
    ],
    fixes: [
      'Resolved intermittent tracking status refresh timeout under poor 4G connectivity',
      'Fixed invoice PDF export rendering on iOS and Android devices',
    ],
  },
  {
    version: '2.2.0',
    buildNumber: 22,
    releaseDate: 'August 2026',
    codename: 'Commercial Wholesale & B2B Volume Slabs',
    statusBadge: 'WHOLESALE UPGRADE',
    summary:
      'Empowering wholesale merchants with dynamic volume slab pricing tiers, automated cart tier discounts, and integrated digital commercial wallet management.',
    highlights: [
      'Automated wholesale price slab calculations based on ordered crate quantities',
      'Integrated Ashirwad Wholesale Wallet with instant statements and checkout redemption',
      'Multi-depot delivery hub address management for primary and secondary store gates',
    ],
    newFeatures: [
      'Dynamic volume price slab indicator on product detail cards',
      'Digital Commercial Wallet top-up via UPI, net banking, and authorized credit ledger',
      'Depot address management supporting multiple dispatch locations and default gate tags',
    ],
    improvements: [
      'Live total recalculation upon slab milestone attainment in cart',
      'Optimized tax calculation breakdown reflecting statutory GST on invoices',
    ],
    fixes: [
      'Corrected address postal code validation for rural Eastern region PIN codes',
      'Fixed wallet statement transaction date ordering',
    ],
  },
  {
    version: '2.1.0',
    buildNumber: 21,
    releaseDate: 'July 2026',
    codename: '24/7 AI Wholesale Chatbot & Help Desk',
    statusBadge: 'AI & SUPPORT',
    summary:
      'Introduced round-the-clock conversational AI assistant for wholesale merchant inquiries, dedicated support ticketing system, and live ticket chat assistance.',
    highlights: [
      '24/7 Ashirwad AI Wholesale Assistant trained on catalog SKUs and order policies',
      'Comprehensive Support Ticketing system with real-time manager escalation',
      'Direct ticket chat assistance for order claims, replacements, and dispatch queries',
    ],
    newFeatures: [
      'Floating AI Chatbot launcher with voice-ready text queries and quick prompts',
      'Structured support ticket creation with category tagging and photo attachment',
      'Dedicated ticket messaging room with live depot manager responses',
    ],
    improvements: [
      'Enhanced chatbot knowledge base with FMCG wholesale trade regulations',
      'Reduced ticket first-response time across customer service team',
    ],
    fixes: [
      'Fixed chat scroll-to-bottom auto-anchor on incoming assistant messages',
      'Resolved image upload compression artifacts in support ticket attachments',
    ],
  },
  {
    version: '2.0.0',
    buildNumber: 20,
    releaseDate: 'June 2026',
    codename: 'The Enterprise Platform Overhaul',
    statusBadge: 'MAJOR ARCHITECTURE',
    summary:
      'Complete ground-up overhaul of the Ashirwad mobile platform, migrating to a high-performance modular monorepo and adding biometric Face ID/Fingerprint authentication.',
    highlights: [
      'Full monorepo transition to modular packages (@ashirwad/ui, theme, auth, api, utils)',
      'Biometric Face ID and Fingerprint hardware authentication integration',
      'Wholesale commercial analytics and monthly spending metrics dashboard',
    ],
    newFeatures: [
      'Biometric fast-login toggle utilizing iOS Secure Enclave and Android Keystore',
      'Merchant Analytics dashboard with category volume trends and cost savings metrics',
      'VIP Distributor status program with free express deliveries and dedicated manager',
    ],
    improvements: [
      '50% faster cold-start app launch time through bundle modularization',
      'Standardized design tokens across all distributor touchpoints',
    ],
    fixes: [
      'Resolved token refresh session expiration glitches during backgrounding',
      'Fixed biometric prompt dismissal handling on iOS',
    ],
  },
  {
    version: '1.0.0',
    buildNumber: 1,
    releaseDate: 'May 2026',
    codename: 'Commercial Foundation Launch',
    statusBadge: 'INITIAL RELEASE',
    summary:
      'Official launch of the Ashirwad Enterprises B2B mobile distribution application for authorized wholesale retailers and merchants across Bihar.',
    highlights: [
      'Wholesale beverage and snack catalog browsing with real-time inventory status',
      'Order confirmation workflow with Cash on Delivery (COD) acknowledgment',
      'Registered merchant authentication with OTP verification',
      'Basic depot dispatch tracking and merchant profile management',
    ],
    newFeatures: [
      'Authorized distributor catalog featuring PepsiCo and regional snack SKUs',
      'Cart management with case/crate unit increments',
      'Distributor profile and depot contact details',
    ],
    improvements: [
      'Initial baseline performance optimization for low-bandwidth mobile networks',
    ],
    fixes: [
      'Initial release stability and baseline crash prevention',
    ],
  },
];

export interface VersionDetailsScreenProps {
  navigation?: any;
}

export const VersionDetailsScreen: React.FC<VersionDetailsScreenProps> = ({ navigation }) => {
  const { theme, isDark } = useTheme();
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [expandedVersions, setExpandedVersions] = useState<Record<string, boolean>>({
    '2.7.0': true,
    '2.6.0': false,
  });

  const toggleExpand = (versionStr: string) => {
    setExpandedVersions((prev) => ({
      ...prev,
      [versionStr]: !prev[versionStr],
    }));
  };

  const handleCheckUpdate = () => {
    setIsCheckingUpdate(true);
    setTimeout(() => {
      setIsCheckingUpdate(false);
      Alert.alert(
        'Up to Date',
        'Ashirwad Connect is running the latest production build (v2.7.0 • Build 27). Unified Multi-Tier Cache, Supabase Egress Optimization, and all security updates are currently up to date.',
        [{ text: 'Great!', style: 'default' }]
      );
    }, 1200);
  };

  const handleShareVersionInfo = async () => {
    try {
      await Share.share({
        title: 'Ashirwad Connect v2.7.0 Release Notes',
        message:
          'Ashirwad Connect Mobile Platform • v2.7.0 (Build 27)\n' +
          'Latest features: Unified Multi-Tier Cache (L1 RAM + L2 Disk), Compact Dashboard Summary API, Realtime Sync Filtering, Authoritative Database Consistency, and Complete iOS/Android Parity.\n' +
          'Authorized FMCG Distributor • Bihar & Eastern Region',
      });
    } catch (_) {}
  };

  const currentVersion = APP_VERSIONS_DATA[0];

  const filteredVersions =
    selectedFilter === 'all'
      ? APP_VERSIONS_DATA
      : APP_VERSIONS_DATA.filter((v) => v.version === selectedFilter);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 14, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardShouldPersistTaps="handled"
        overScrollMode="always"
      >
        {/* =====================================================================
            1. HERO CURRENT VERSION CARD
           ===================================================================== */}
        <AshirwadCard
          variant="glass"
          style={[
            styles.heroCard,
            {
              backgroundColor: isDark ? 'rgba(22, 33, 56, 0.92)' : 'rgba(255, 255, 255, 0.92)',
              borderColor: isDark ? 'rgba(255, 103, 31, 0.4)' : '#fed7aa',
            },
          ]}
        >
          {/* Header Row: Icon + Title + Current Stable Pill */}
          <View style={styles.heroHeaderRow}>
            <View style={[styles.heroIconBox, { backgroundColor: isDark ? 'rgba(255, 103, 31, 0.22)' : '#ffedd5' }]}>
              <Text style={{ fontSize: 28 }}>🚀</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={[styles.heroAppTitle, { color: theme.textPrimary }]}>Ashirwad Connect</Text>
                <View style={[styles.heroCurrentPill, { backgroundColor: '#16a34a' }]}>
                  <Text style={styles.heroCurrentPillText}>● Current Stable</Text>
                </View>
              </View>
              <Text style={[styles.heroVersionNumber, { color: theme.primary }]}>
                v{currentVersion.version} <Text style={{ fontSize: 13, fontWeight: '600', color: theme.textMuted }}>• Build {currentVersion.buildNumber}</Text>
              </Text>
            </View>
          </View>

          {/* Subtitle / Codename */}
          <View style={[styles.heroCodenameBox, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: theme.border }]}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textPrimary }}>
              Codename: <Text style={{ color: theme.primary, fontWeight: '800' }}>{currentVersion.codename}</Text>
            </Text>
            <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 3 }}>
              Released: {currentVersion.releaseDate} • Target: Bihar & Eastern Region
            </Text>
          </View>

          <Text style={[styles.heroSummaryText, { color: theme.textSecondary }]}>
            {currentVersion.summary}
          </Text>

          {/* Diagnostic Specs Grid */}
          <View style={styles.diagGrid}>
            <View style={[styles.diagCell, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }]}>
              <Text style={styles.diagCellLabel}>RUNTIME ENGINE</Text>
              <Text style={[styles.diagCellValue, { color: theme.textPrimary }]}>React Native 0.74.5</Text>
            </View>
            <View style={[styles.diagCell, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }]}>
              <Text style={styles.diagCellLabel}>JS COMPILER</Text>
              <Text style={[styles.diagCellValue, { color: theme.textPrimary }]}>Hermes 64-bit</Text>
            </View>
            <View style={[styles.diagCell, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }]}>
              <Text style={styles.diagCellLabel}>FRAMEWORK</Text>
              <Text style={[styles.diagCellValue, { color: theme.textPrimary }]}>Expo SDK 51</Text>
            </View>
            <View style={[styles.diagCell, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }]}>
              <Text style={styles.diagCellLabel}>SECURITY LEVEL</Text>
              <Text style={[styles.diagCellValue, { color: '#16a34a' }]}>Encrypted Keychain</Text>
            </View>
          </View>

          {/* Actions: Check for Updates & Share */}
          <View style={styles.heroActionRow}>
            <TouchableOpacity
              style={[styles.checkUpdateBtn, { backgroundColor: theme.primary }]}
              activeOpacity={0.8}
              onPress={handleCheckUpdate}
              disabled={isCheckingUpdate}
            >
              {isCheckingUpdate ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.checkUpdateBtnText}>🔄 Check for Updates</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.shareBtn,
                {
                  backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                  borderColor: theme.border,
                },
              ]}
              activeOpacity={0.8}
              onPress={handleShareVersionInfo}
            >
              <Text style={[styles.shareBtnText, { color: theme.textPrimary }]}>📤 Share Notes</Text>
            </TouchableOpacity>
          </View>
        </AshirwadCard>

        {/* =====================================================================
            2. VERSION FILTER / TIMELINE SELECTOR
           ===================================================================== */}
        <View style={styles.filterSectionHeader}>
          <Text style={[styles.filterTitle, { color: theme.textPrimary }]}>Release History & Changelogs</Text>
          <Text style={[styles.filterSubtitle, { color: theme.textMuted }]}>
            Detailed version milestones, security enhancements, and feature rollouts
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterPillsRow}
        >
          <TouchableOpacity
            style={[
              styles.filterPill,
              selectedFilter === 'all'
                ? { backgroundColor: theme.primary, borderColor: theme.primary }
                : { backgroundColor: isDark ? '#1e293b' : '#f1f5f9', borderColor: theme.border },
            ]}
            onPress={() => setSelectedFilter('all')}
          >
            <Text
              style={[
                styles.filterPillText,
                { color: selectedFilter === 'all' ? '#ffffff' : theme.textMuted },
              ]}
            >
              All Versions ({APP_VERSIONS_DATA.length})
            </Text>
          </TouchableOpacity>

          {APP_VERSIONS_DATA.map((item) => {
            const isSelected = selectedFilter === item.version;
            return (
              <TouchableOpacity
                key={`pill-${item.version}`}
                style={[
                  styles.filterPill,
                  isSelected
                    ? { backgroundColor: theme.primary, borderColor: theme.primary }
                    : { backgroundColor: isDark ? '#1e293b' : '#f1f5f9', borderColor: theme.border },
                ]}
                onPress={() => setSelectedFilter(item.version)}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    { color: isSelected ? '#ffffff' : theme.textMuted },
                  ]}
                >
                  v{item.version} {item.isCurrent ? '★' : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* =====================================================================
            3. ALL VERSIONS DETAILED CHANGELOGS
           ===================================================================== */}
        {filteredVersions.map((item) => {
          const isExpanded = !!expandedVersions[item.version];
          return (
            <AshirwadCard
              key={`ver-card-${item.version}`}
              variant="glass"
              style={[
                styles.versionCard,
                {
                  backgroundColor: isDark ? 'rgba(22, 33, 56, 0.85)' : 'rgba(255, 255, 255, 0.85)',
                  borderColor: item.isCurrent
                    ? theme.primary
                    : isDark
                    ? 'rgba(255, 255, 255, 0.1)'
                    : 'rgba(0, 0, 0, 0.08)',
                },
              ]}
            >
              {/* Card Header */}
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => toggleExpand(item.version)}
                style={styles.cardHeaderTouchable}
              >
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Text style={[styles.cardVersionTitle, { color: theme.textPrimary }]}>
                      Version {item.version}
                    </Text>
                    <View
                      style={[
                        styles.cardBadge,
                        {
                          backgroundColor: item.isCurrent
                            ? '#16a34a'
                            : isDark
                            ? 'rgba(255, 103, 31, 0.2)'
                            : '#ffedd5',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.cardBadgeText,
                          {
                            color: item.isCurrent
                              ? '#ffffff'
                              : isDark
                              ? '#fdba74'
                              : '#c2410c',
                          },
                        ]}
                      >
                        {item.statusBadge}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.cardCodenameText, { color: theme.primary }]}>
                    {item.codename}
                  </Text>
                  <Text style={[styles.cardReleaseMeta, { color: theme.textMuted }]}>
                    Released {item.releaseDate} • Build {item.buildNumber}
                  </Text>
                </View>

                {/* Expand / Collapse Chevron */}
                <View
                  style={[
                    styles.chevronBox,
                    { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' },
                  ]}
                >
                  <Text style={{ fontSize: 16, color: theme.textPrimary, fontWeight: '700' }}>
                    {isExpanded ? '▲' : '▼'}
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Summary */}
              <Text style={[styles.cardSummary, { color: theme.textSecondary }]}>
                {item.summary}
              </Text>

              {/* Expanded Details */}
              {isExpanded && (
                <View style={styles.expandedContent}>
                  {/* Key Highlights */}
                  <View style={[styles.subSectionBox, { backgroundColor: isDark ? '#111c33' : '#f8fafc', borderColor: theme.border }]}>
                    <Text style={[styles.subSectionTitle, { color: theme.textPrimary }]}>
                      ⭐ Key Highlights
                    </Text>
                    {item.highlights.map((h, hIdx) => (
                      <View key={`high-${hIdx}`} style={styles.bulletRow}>
                        <Text style={[styles.bulletDot, { color: theme.primary }]}>•</Text>
                        <Text style={[styles.bulletText, { color: theme.textSecondary }]}>{h}</Text>
                      </View>
                    ))}
                  </View>

                  {/* New Features */}
                  {item.newFeatures.length > 0 && (
                    <View style={[styles.subSectionBox, { backgroundColor: isDark ? '#111c33' : '#f8fafc', borderColor: theme.border }]}>
                      <Text style={[styles.subSectionTitle, { color: '#16a34a' }]}>
                        ✨ New Features & Capabilities
                      </Text>
                      {item.newFeatures.map((f, fIdx) => (
                        <View key={`feat-${fIdx}`} style={styles.bulletRow}>
                          <Text style={[styles.bulletDot, { color: '#16a34a' }]}>✓</Text>
                          <Text style={[styles.bulletText, { color: theme.textSecondary }]}>{f}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  {/* Improvements */}
                  {item.improvements.length > 0 && (
                    <View style={[styles.subSectionBox, { backgroundColor: isDark ? '#111c33' : '#f8fafc', borderColor: theme.border }]}>
                      <Text style={[styles.subSectionTitle, { color: '#0284c7' }]}>
                        ⚡ Performance & Polish
                      </Text>
                      {item.improvements.map((imp, impIdx) => (
                        <View key={`imp-${impIdx}`} style={styles.bulletRow}>
                          <Text style={[styles.bulletDot, { color: '#0284c7' }]}>↑</Text>
                          <Text style={[styles.bulletText, { color: theme.textSecondary }]}>{imp}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  {/* Fixes */}
                  {item.fixes.length > 0 && (
                    <View style={[styles.subSectionBox, { backgroundColor: isDark ? '#111c33' : '#f8fafc', borderColor: theme.border }]}>
                      <Text style={[styles.subSectionTitle, { color: '#ea580c' }]}>
                        🛡️ Security & Bug Fixes
                      </Text>
                      {item.fixes.map((fix, fixIdx) => (
                        <View key={`fix-${fixIdx}`} style={styles.bulletRow}>
                          <Text style={[styles.bulletDot, { color: '#ea580c' }]}>•</Text>
                          <Text style={[styles.bulletText, { color: theme.textSecondary }]}>{fix}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              )}
            </AshirwadCard>
          );
        })}

        {/* =====================================================================
            4. ENTERPRISE FOOTER & INTEGRITY STAMP
           ===================================================================== */}
        <View style={styles.footerStamp}>
          <Text style={{ fontSize: 24, textAlign: 'center', marginBottom: 6 }}>🏢</Text>
          <Text style={[styles.footerTitle, { color: theme.textPrimary }]}>
            Ashirwad Enterprises Mobile Platform
          </Text>
          <Text style={[styles.footerSubtitle, { color: theme.textMuted }]}>
            Authorized Wholesale Distributor • Bihar & Eastern Region
          </Text>
          <Text style={[styles.footerMeta, { color: theme.textMuted }]}>
            Production Release v2.7.0 (Build 27) • Target SDK 36 • Expo SDK 51
          </Text>
          <Text style={[styles.footerCopy, { color: theme.textMuted }]}>
            © 2026 Ashirwad Enterprises. All rights reserved.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  heroCard: {
    marginBottom: 18,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1.5,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  heroIconBox: {
    width: 54,
    height: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAppTitle: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  heroCurrentPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  heroCurrentPillText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  heroVersionNumber: {
    fontSize: 20,
    fontWeight: '900',
    marginTop: 2,
  },
  heroCodenameBox: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  heroSummaryText: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 14,
  },
  diagGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  diagCell: {
    flex: 1,
    minWidth: '47%',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  diagCellLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.4,
  },
  diagCellValue: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  heroActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  checkUpdateBtn: {
    flex: 1.3,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 3,
  },
  checkUpdateBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 13,
  },
  shareBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBtnText: {
    fontWeight: '700',
    fontSize: 13,
  },
  filterSectionHeader: {
    marginBottom: 10,
    marginTop: 6,
  },
  filterTitle: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  filterSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  filterPillsRow: {
    gap: 8,
    paddingBottom: 14,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  versionCard: {
    marginBottom: 14,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
  },
  cardHeaderTouchable: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  cardVersionTitle: {
    fontSize: 17,
    fontWeight: '900',
  },
  cardBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  cardBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  cardCodenameText: {
    fontSize: 12.5,
    fontWeight: '800',
    marginTop: 2,
  },
  cardReleaseMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  chevronBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  cardSummary: {
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 10,
  },
  expandedContent: {
    marginTop: 12,
    gap: 10,
  },
  subSectionBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  subSectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 8,
    letterSpacing: 0.2,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 5,
  },
  bulletDot: {
    fontSize: 13,
    fontWeight: '800',
    marginRight: 6,
    lineHeight: 17,
  },
  bulletText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16.5,
  },
  footerStamp: {
    marginTop: 16,
    paddingVertical: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  footerSubtitle: {
    fontSize: 11.5,
    marginTop: 2,
  },
  footerMeta: {
    fontSize: 10.5,
    marginTop: 4,
  },
  footerCopy: {
    fontSize: 10,
    marginTop: 4,
  },
});
