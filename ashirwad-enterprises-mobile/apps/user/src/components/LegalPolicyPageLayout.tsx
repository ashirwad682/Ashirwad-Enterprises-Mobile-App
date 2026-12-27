import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Linking,
  Alert,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { BlurredAmbientBackground } from './BlurredAmbientBackground';
import { AshirwadGlobalHeader } from './AshirwadGlobalHeader';

export type LegalPolicyKey = 'terms' | 'privacy' | 'shipping' | 'refund';

export interface LegalPolicySection {
  num: string;
  title: string;
  content: string;
  bullets?: string[];
  callout?: string;
}

export interface LegalPolicyPageConfig {
  policyKey: LegalPolicyKey;
  title: string;
  territory: string;
  icon: string;
  badge: string;
  accentColor: string;
  lastUpdated: string;
  effectiveScope: string;
  metricThreeLabel: string;
  metricThreeValue: string;
  intro: string;
  highlights: string[];
  sections: LegalPolicySection[];
}

export interface LegalPageNavProps {
  navigation: any;
  onOpenSidebar?: () => void;
  onOpenNotifications?: () => void;
  unreadNotificationsCount?: number;
  companyName?: string;
}

const RELATED_POLICIES: {
  key: LegalPolicyKey;
  screen: string;
  icon: string;
  title: string;
  sub: string;
}[] = [
  {
    key: 'terms',
    screen: 'TermsConditions',
    icon: '📜',
    title: 'Terms & Conditions',
    sub: 'B2B Agreement',
  },
  {
    key: 'privacy',
    screen: 'PrivacyPolicy',
    icon: '🔒',
    title: 'Privacy Policy',
    sub: 'Data & RLS Security',
  },
  {
    key: 'shipping',
    screen: 'ShippingPolicy',
    icon: '🚚',
    title: 'Shipping & Delivery',
    sub: 'Dispatch & OTP Rules',
  },
  {
    key: 'refund',
    screen: 'ReturnRefundPolicy',
    icon: '↩️',
    title: 'Return & Refund',
    sub: 'Claims & Auto-Refunds',
  },
];

export const LegalPolicyPageLayout: React.FC<
  LegalPageNavProps & { config: LegalPolicyPageConfig }
> = ({
  navigation,
  onOpenSidebar,
  onOpenNotifications,
  unreadNotificationsCount = 0,
  companyName = 'ASHIRWAD ENTERPRISES',
  config,
}) => {
  const { isDark } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');

  const glassSurface = isDark ? 'rgba(15, 23, 42, 0.84)' : 'rgba(255, 255, 255, 0.90)';
  const glassSoft = isDark ? 'rgba(30, 41, 59, 0.68)' : '#f8fafc';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.96)';
  const hairlineBorder = isDark ? 'rgba(255, 255, 255, 0.10)' : '#e2e8f0';
  const inkPrimary = isDark ? '#f8fafc' : '#0f172a';
  const inkMuted = isDark ? '#94a3b8' : '#64748b';

  const filteredSections = useMemo(() => {
    if (!searchQuery.trim()) return config.sections;
    const q = searchQuery.toLowerCase().trim();
    return config.sections.filter(
      (sec) =>
        sec.title.toLowerCase().includes(q) ||
        sec.content.toLowerCase().includes(q) ||
        sec.callout?.toLowerCase().includes(q) ||
        sec.bullets?.some((b) => b.toLowerCase().includes(q))
    );
  }, [config.sections, searchQuery]);

  const handleEmailSupport = () => {
    const subject = encodeURIComponent(
      `${config.title} Inquiry - Ashirwad Enterprises`
    );
    Linking.openURL(
      `mailto:ashirwadenterprisesbihar@gmail.com?subject=${subject}`
    ).catch(() => {
      Alert.alert('Email Support', 'Contact us at ashirwadenterprisesbihar@gmail.com');
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: 'transparent' }]}>
      <BlurredAmbientBackground />

      <AshirwadGlobalHeader
        showBack={Boolean(navigation?.goBack)}
        onBack={() => navigation?.goBack?.()}
        onOpenSidebar={onOpenSidebar || (() => navigation?.openDrawer?.())}
        onOpenNotifications={
          onOpenNotifications || (() => navigation?.navigate?.('Notifications'))
        }
        unreadNotificationsCount={unreadNotificationsCount}
        companyName={companyName}
        title={config.title}
        showNotificationBell={true}
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        overScrollMode="always"
      >
        {/* 1. FROSTED LIQUID GLASS HERO CONSOLE CARD (HomeScreenNewUI Parity) */}
        <View style={styles.heroCardShadow}>
          <View
            style={[
              styles.heroCard,
              { backgroundColor: glassSurface, borderColor: borderCol },
            ]}
          >
            <View
              style={[
                styles.heroTopSpecular,
                { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.18)' : '#ffffff' },
              ]}
            />
            <View
              style={[
                styles.heroGlowRight,
                {
                  backgroundColor: isDark
                    ? 'rgba(240, 100, 28, 0.12)'
                    : 'rgba(249, 178, 61, 0.12)',
                },
              ]}
            />

            {/* Header Identity Row */}
            <View style={styles.heroTopRow}>
              <View
                style={[
                  styles.heroEmblem,
                  {
                    backgroundColor: isDark
                      ? 'rgba(59, 130, 246, 0.16)'
                      : '#eff6ff',
                    borderColor: isDark
                      ? 'rgba(96, 165, 250, 0.35)'
                      : '#bfdbfe',
                  },
                ]}
              >
                <Text style={{ fontSize: 19 }}>{config.icon}</Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={[styles.heroTitle, { color: inkPrimary }]}>
                  {config.title}
                </Text>
                <View style={styles.badgeRow}>
                  <View
                    style={[
                      styles.categoryPill,
                      {
                        backgroundColor: isDark
                          ? 'rgba(245, 158, 11, 0.15)'
                          : '#fffbeb',
                        borderColor: isDark
                          ? 'rgba(251, 191, 36, 0.35)'
                          : '#fde68a',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryPillText,
                        { color: isDark ? '#fbbf24' : '#b45309' },
                      ]}
                    >
                      {config.badge}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            <Text style={[styles.heroIntro, { color: inkMuted }]}>{config.intro}</Text>

            {/* 3-Column Light Glass Telemetry Dock */}
            <View
              style={[
                styles.heroTelemetryDock,
                { backgroundColor: glassSoft, borderColor: hairlineBorder },
              ]}
            >
              <View style={styles.telemetryCell}>
                <Text style={[styles.telemetryLabel, { color: inkMuted }]}>
                  CLAUSES
                </Text>
                <Text style={[styles.telemetryVal, { color: inkPrimary }]}>
                  {config.sections.length} Sections
                </Text>
              </View>

              <View style={[styles.telemetrySep, { backgroundColor: hairlineBorder }]} />

              <View style={styles.telemetryCell}>
                <Text style={[styles.telemetryLabel, { color: inkMuted }]}>
                  UPDATED
                </Text>
                <Text
                  style={[styles.telemetryVal, { color: config.accentColor }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {config.lastUpdated}
                </Text>
              </View>

              <View style={[styles.telemetrySep, { backgroundColor: hairlineBorder }]} />

              <View style={styles.telemetryCell}>
                <Text style={[styles.telemetryLabel, { color: inkMuted }]}>
                  {config.metricThreeLabel}
                </Text>
                <Text
                  style={[styles.telemetryVal, { color: inkPrimary }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {config.metricThreeValue}
                </Text>
              </View>
            </View>

            {/* Key Policy Highlights */}
            {config.highlights.length > 0 && (
              <View
                style={[
                  styles.highlightsBox,
                  { backgroundColor: glassSoft, borderColor: hairlineBorder },
                ]}
              >
                <Text style={[styles.highlightsHeading, { color: inkMuted }]}>
                  KEY COMMERCIAL HIGHLIGHTS
                </Text>
                {config.highlights.map((h, i) => (
                  <View key={i} style={styles.highlightRow}>
                    <Text style={{ color: '#10b981', fontWeight: '900', fontSize: 12 }}>
                      ✓
                    </Text>
                    <Text style={[styles.highlightText, { color: inkPrimary }]}>
                      {h}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>

        {/* 2. SEARCH CLAUSES CONSOLE */}
        <View
          style={[
            styles.searchCard,
            { backgroundColor: glassSurface, borderColor: hairlineBorder },
          ]}
        >
          <View style={styles.searchInputRow}>
            <Text style={{ fontSize: 15 }}>🔍</Text>
            <TextInput
              style={[styles.searchInput, { color: inkPrimary }]}
              placeholder={`Search ${config.title.toLowerCase()} clauses...`}
              placeholderTextColor={inkMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCorrect={false}
              autoCapitalize="none"
            />
            {Boolean(searchQuery) && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                style={[styles.clearChip, { backgroundColor: glassSoft }]}
              >
                <Text style={{ fontSize: 11, fontWeight: '800', color: inkMuted }}>
                  Clear ✕
                </Text>
              </TouchableOpacity>
            )}
          </View>
          <Text style={[styles.searchCountText, { color: inkMuted }]}>
            Showing {filteredSections.length} of {config.sections.length} policy sections ({config.effectiveScope})
          </Text>
        </View>

        {/* 3. POLICY CLAUSE CARDS */}
        {filteredSections.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: glassSurface, borderColor: hairlineBorder },
            ]}
          >
            <Text style={{ fontSize: 28, marginBottom: 8 }}>🔎</Text>
            <Text style={[styles.emptyTitle, { color: inkPrimary }]}>
              No Matching Clauses
            </Text>
            <Text style={[styles.emptySub, { color: inkMuted }]}>
              Try a different keyword or clear the filter to read all sections.
            </Text>
          </View>
        ) : (
          filteredSections.map((sec) => (
            <View
              key={sec.num}
              style={[
                styles.clauseCard,
                {
                  backgroundColor: glassSurface,
                  borderColor: hairlineBorder,
                  borderLeftWidth: 3.5,
                  borderLeftColor: config.accentColor,
                },
              ]}
            >
              <View style={styles.clauseHeaderRow}>
                <View
                  style={[
                    styles.clauseNumBadge,
                    {
                      backgroundColor: isDark
                        ? 'rgba(59, 130, 246, 0.16)'
                        : '#eff6ff',
                      borderColor: isDark
                        ? 'rgba(96, 165, 250, 0.35)'
                        : '#bfdbfe',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.clauseNumText,
                      { color: isDark ? '#93c5fd' : '#004b93' },
                    ]}
                  >
                    {sec.num}
                  </Text>
                </View>
                <Text style={[styles.clauseTitle, { color: inkPrimary }]}>
                  {sec.title}
                </Text>
              </View>

              <Text style={[styles.clauseBody, { color: inkMuted }]}>
                {sec.content}
              </Text>

              {Boolean(sec.bullets?.length) && (
                <View
                  style={[
                    styles.bulletsBox,
                    { backgroundColor: glassSoft, borderColor: hairlineBorder },
                  ]}
                >
                  {sec.bullets!.map((b, bIdx) => (
                    <View key={bIdx} style={styles.bulletItem}>
                      <View
                        style={[
                          styles.bulletDot,
                          { backgroundColor: config.accentColor },
                        ]}
                      />
                      <Text style={[styles.bulletText, { color: inkPrimary }]}>
                        {b}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {Boolean(sec.callout) && (
                <View
                  style={[
                    styles.calloutBox,
                    {
                      backgroundColor: isDark
                        ? 'rgba(245, 158, 11, 0.12)'
                        : '#fffbeb',
                      borderColor: isDark
                        ? 'rgba(251, 191, 36, 0.30)'
                        : '#fde68a',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.calloutText,
                      { color: isDark ? '#fcd34d' : '#92400e' },
                    ]}
                  >
                    {sec.callout}
                  </Text>
                </View>
              )}
            </View>
          ))
        )}

        {/* 4. RELATED COMMERCIAL POLICIES RAIL */}
        <View
          style={[
            styles.relatedCard,
            { backgroundColor: glassSurface, borderColor: hairlineBorder },
          ]}
        >
          <Text style={[styles.relatedHeading, { color: inkPrimary }]}>
            Other Official Commercial Policies
          </Text>
          <View style={styles.relatedGrid}>
            {RELATED_POLICIES.filter((p) => p.key !== config.policyKey).map((p) => (
              <TouchableOpacity
                key={p.key}
                activeOpacity={0.8}
                onPress={() => navigation?.navigate?.(p.screen)}
                style={[
                  styles.relatedItem,
                  { backgroundColor: glassSoft, borderColor: hairlineBorder },
                ]}
              >
                <Text style={{ fontSize: 18 }}>{p.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.relatedItemTitle, { color: inkPrimary }]}
                    numberOfLines={1}
                  >
                    {p.title}
                  </Text>
                  <Text
                    style={[styles.relatedItemSub, { color: inkMuted }]}
                    numberOfLines={1}
                  >
                    {p.sub}
                  </Text>
                </View>
                <Text style={{ color: '#004b93', fontWeight: '800', fontSize: 14 }}>
                  →
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* 5. COMPLIANCE & ESCALATION FOOTER */}
        <View
          style={[
            styles.footerCard,
            { backgroundColor: glassSurface, borderColor: hairlineBorder },
          ]}
        >
          <Text style={[styles.footerBrand, { color: inkPrimary }]}>
            Ashirwad Enterprises — Authorized Wholesale Distributor
          </Text>
          <Text style={[styles.footerAddress, { color: inkMuted }]}>
            Depot & Logistics Operations Hub, Bihar, India
          </Text>

          <View style={styles.footerActionsRow}>
            <TouchableOpacity
              style={[
                styles.footerEmailBtn,
                {
                  backgroundColor: isDark
                    ? 'rgba(59, 130, 246, 0.16)'
                    : '#eff6ff',
                  borderColor: isDark
                    ? 'rgba(96, 165, 250, 0.35)'
                    : '#bfdbfe',
                },
              ]}
              onPress={handleEmailSupport}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.footerEmailText,
                  { color: isDark ? '#93c5fd' : '#004b93' },
                ]}
              >
                📧 Email Compliance Desk
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.footerTicketBtn}
              onPress={() => navigation?.navigate?.('SupportTicket')}
              activeOpacity={0.8}
            >
              <Text style={styles.footerTicketText}>🎫 Support Desk</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollView: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 132,
    gap: 12,
  },

  heroCardShadow: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 5,
  },
  heroCard: {
    borderRadius: 24,
    borderWidth: 1.2,
    padding: 18,
    overflow: 'hidden',
    position: 'relative',
    gap: 14,
  },
  heroTopSpecular: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1.5,
    opacity: 0.9,
  },
  heroGlowRight: {
    position: 'absolute',
    right: -30,
    top: -30,
    width: 140,
    height: 140,
    borderRadius: 70,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroEmblem: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 18.5,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  badgeRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  categoryPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  categoryPillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  heroIntro: {
    fontSize: 12.5,
    lineHeight: 18.5,
  },
  heroTelemetryDock: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 15,
    borderWidth: 1,
    padding: 6,
  },
  telemetryCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  telemetrySep: {
    width: 1,
    height: 30,
  },
  telemetryLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  telemetryVal: {
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 2,
  },
  highlightsBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  highlightsHeading: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  highlightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  highlightText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 16.5,
  },

  searchCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 13,
    gap: 8,
  },
  searchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 4,
  },
  clearChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  searchCountText: {
    fontSize: 10.5,
    fontWeight: '600',
  },

  clauseCard: {
    borderRadius: 20,
    borderWidth: 1.2,
    padding: 16,
    gap: 10,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  clauseHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  clauseNumBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clauseNumText: {
    fontSize: 11.5,
    fontWeight: '900',
  },
  clauseTitle: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '800',
    lineHeight: 19,
  },
  clauseBody: {
    fontSize: 12.5,
    lineHeight: 19,
  },
  bulletsBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    gap: 7,
  },
  bulletItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 6,
  },
  bulletText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17.5,
  },
  calloutBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
  },
  calloutText: {
    fontSize: 11.5,
    fontWeight: '700',
    lineHeight: 16.5,
  },

  emptyCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: 26,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
  },

  relatedCard: {
    borderRadius: 20,
    borderWidth: 1.2,
    padding: 16,
    gap: 10,
  },
  relatedHeading: {
    fontSize: 14,
    fontWeight: '800',
  },
  relatedGrid: {
    gap: 8,
  },
  relatedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  relatedItemTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  relatedItemSub: {
    fontSize: 11,
    marginTop: 1,
  },

  footerCard: {
    borderRadius: 20,
    borderWidth: 1.2,
    padding: 18,
    alignItems: 'center',
    gap: 6,
  },
  footerBrand: {
    fontSize: 13.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  footerAddress: {
    fontSize: 11.5,
    textAlign: 'center',
  },
  footerActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
    width: '100%',
  },
  footerEmailBtn: {
    flex: 1.3,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerEmailText: {
    fontSize: 12,
    fontWeight: '800',
  },
  footerTicketBtn: {
    flex: 1,
    backgroundColor: '#ea580c',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerTicketText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
});
