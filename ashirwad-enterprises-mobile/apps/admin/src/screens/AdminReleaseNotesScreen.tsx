import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { AshirwadCard, AshirwadButton, AshirwadInput } from '@ashirwad/ui';
import { releaseNotesApi } from '@ashirwad/api';
import { ReleaseNote, ReleaseType, ReleasePlatform, ReleaseStatus } from '@ashirwad/types';

export const AdminReleaseNotesScreen: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const { theme, isDark } = useTheme();

  // List State
  const [releases, setReleases] = useState<ReleaseNote[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Editor Modal State
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form Fields
  const [version, setVersion] = useState<string>('');
  const [codename, setCodename] = useState<string>('');
  const [summary, setSummary] = useState<string>('');
  const [releaseType, setReleaseType] = useState<ReleaseType>('patch');
  const [targetPlatform, setTargetPlatform] = useState<ReleasePlatform>('all');
  const [releaseDate, setReleaseDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [buildNumber, setBuildNumber] = useState<string>('28');
  const [androidBuild, setAndroidBuild] = useState<string>('28');
  const [iosBuild, setIosBuild] = useState<string>('28');
  const [isCurrent, setIsCurrent] = useState<boolean>(false);

  // Categorized Items (one per line in multiline input)
  const [featuresText, setFeaturesText] = useState<string>('');
  const [improvementsText, setImprovementsText] = useState<string>('');
  const [fixesText, setFixesText] = useState<string>('');
  const [securityText, setSecurityText] = useState<string>('');
  const [dbSyncText, setDbSyncText] = useState<string>('');
  const [knownIssuesText, setKnownIssuesText] = useState<string>('');

  const [saving, setSaving] = useState<boolean>(false);

  // Preview Modal State
  const [isPreviewOpen, setIsPreviewOpen] = useState<boolean>(false);
  const [previewDevice, setPreviewDevice] = useState<'android' | 'ios' | 'web'>('android');

  const loadReleases = useCallback(async () => {
    setLoading(true);
    try {
      const data = await releaseNotesApi.getReleaseNotes({
        status: statusFilter,
        forceRefresh: true,
      });
      if (data && Array.isArray(data.releases)) {
        setReleases(data.releases);
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to load release notes.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadReleases();
  }, [loadReleases]);

  const resetForm = () => {
    setEditingId(null);
    setVersion('');
    setCodename('');
    setSummary('');
    setReleaseType('patch');
    setTargetPlatform('all');
    setReleaseDate(new Date().toISOString().split('T')[0]);
    setBuildNumber('28');
    setAndroidBuild('28');
    setIosBuild('28');
    setIsCurrent(false);
    setFeaturesText('');
    setImprovementsText('');
    setFixesText('');
    setSecurityText('');
    setDbSyncText('');
    setKnownIssuesText('');
  };

  const handleOpenCreate = () => {
    resetForm();
    setIsEditorOpen(true);
  };

  const handleOpenEdit = (rel: ReleaseNote) => {
    setEditingId(rel.id);
    setVersion(rel.version);
    setCodename(rel.codename || '');
    setSummary(rel.summary);
    setReleaseType(rel.release_type);
    setTargetPlatform(rel.platform);
    setReleaseDate(rel.release_date);
    setBuildNumber(String(rel.build_number || 28));
    setAndroidBuild(String(rel.android_build_number || rel.build_number || 28));
    setIosBuild(String(rel.ios_build_number || rel.build_number || 28));
    setIsCurrent(Boolean(rel.is_current));

    setFeaturesText((rel.new_features || []).join('\n'));
    setImprovementsText((rel.improvements || []).join('\n'));
    setFixesText((rel.bug_fixes || []).join('\n'));
    setSecurityText((rel.security_updates || []).join('\n'));
    setDbSyncText((rel.database_and_sync || []).join('\n'));
    setKnownIssuesText((rel.known_issues || []).join('\n'));

    setIsEditorOpen(true);
  };

  const parseLines = (text: string) => {
    return text
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
  };

  const handleSave = async (status: ReleaseStatus) => {
    if (!version.trim() || !summary.trim()) {
      Alert.alert('Required Fields', 'Please provide at least a Version Number (e.g. 2.7.2) and Summary.');
      return;
    }

    setSaving(true);
    try {
      const payload: Partial<ReleaseNote> = {
        version: version.trim(),
        codename: codename.trim() || undefined,
        summary: summary.trim(),
        release_type: releaseType,
        platform: targetPlatform,
        status,
        release_date: releaseDate.trim() || new Date().toISOString().split('T')[0],
        build_number: parseInt(buildNumber, 10) || 28,
        android_build_number: parseInt(androidBuild, 10) || 28,
        ios_build_number: parseInt(iosBuild, 10) || 28,
        is_current: isCurrent,
        highlights: parseLines(featuresText).slice(0, 5),
        new_features: parseLines(featuresText),
        improvements: parseLines(improvementsText),
        bug_fixes: parseLines(fixesText),
        security_updates: parseLines(securityText),
        database_and_sync: parseLines(dbSyncText),
        known_issues: parseLines(knownIssuesText),
      };

      if (editingId) {
        const res = await releaseNotesApi.updateReleaseNote(editingId, payload);
        if (!res.ok) throw new Error(res.error);
        Alert.alert('Updated', `Release v${version} has been saved as ${status.toUpperCase()}.`);
      } else {
        const res = await releaseNotesApi.createReleaseNote(payload);
        if (!res.ok) throw new Error(res.error);
        Alert.alert('Created', `Release v${version} has been created and ${status === 'published' ? 'published' : 'saved as draft'}.`);
      }

      setIsEditorOpen(false);
      loadReleases();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save release note.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = (id: string, ver: string) => {
    Alert.alert(
      'Archive Release Note',
      `Are you sure you want to archive release v${ver}? It will no longer appear to ordinary users.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: async () => {
            const res = await releaseNotesApi.archiveReleaseNote(id);
            if (res.ok) {
              Alert.alert('Archived', `Release v${ver} has been archived.`);
              loadReleases();
            } else {
              Alert.alert('Error', res.error || 'Failed to archive.');
            }
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Top Header */}
      <View style={[styles.header, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {Boolean(onBack) && (
            <TouchableOpacity onPress={onBack} style={{ marginRight: 10 }}>
              <Text style={{ fontSize: 18, color: theme.primary }}>← Back</Text>
            </TouchableOpacity>
          )}
          <View>
            <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
              Release Notes Manager
            </Text>
            <Text style={[styles.headerSubtitle, { color: theme.textMuted }]}>
              Publish, update, and manage versions across Android, iOS & Web
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.createBtn, { backgroundColor: theme.primary }]}
          onPress={handleOpenCreate}
        >
          <Text style={styles.createBtnText}>+ New Release</Text>
        </TouchableOpacity>
      </View>

      {/* Filter Bar */}
      <View style={[styles.filterBar, { borderColor: theme.border }]}>
        <Text style={[styles.filterLabel, { color: theme.textMuted }]}>Status:</Text>
        {['all', 'published', 'draft', 'archived'].map((st) => {
          const isSelected = statusFilter === st;
          return (
            <TouchableOpacity
              key={`st-${st}`}
              style={[
                styles.statusPill,
                isSelected
                  ? { backgroundColor: theme.primary, borderColor: theme.primary }
                  : { backgroundColor: isDark ? '#1e293b' : '#f1f5f9', borderColor: theme.border },
              ]}
              onPress={() => setStatusFilter(st)}
            >
              <Text
                style={[
                  styles.statusPillText,
                  { color: isSelected ? '#ffffff' : theme.textMuted },
                ]}
              >
                {st.toUpperCase()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Releases List */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 14, paddingBottom: 100 }}
      >
        {loading ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={{ marginTop: 10, color: theme.textMuted }}>Loading releases...</Text>
          </View>
        ) : releases.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={{ fontSize: 36, marginBottom: 8 }}>📝</Text>
            <Text style={[styles.emptyText, { color: theme.textPrimary }]}>No Releases Found</Text>
            <Text style={{ color: theme.textMuted, fontSize: 13, textAlign: 'center', marginTop: 4 }}>
              Tap "+ New Release" to create your first release note.
            </Text>
          </View>
        ) : (
          releases.map((rel) => (
            <AshirwadCard
              key={`admin-rel-${rel.id}`}
              variant="elevated"
              style={[styles.relCard, { borderColor: rel.is_current ? theme.primary : theme.border }]}
            >
              <View style={styles.relCardHeader}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={[styles.relVersion, { color: theme.textPrimary }]}>
                      v{rel.version}
                    </Text>
                    <View
                      style={[
                        styles.badge,
                        {
                          backgroundColor:
                            rel.status === 'published'
                              ? '#dcfce7'
                              : rel.status === 'draft'
                              ? '#fef3c7'
                              : '#f1f5f9',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          {
                            color:
                              rel.status === 'published'
                                ? '#16a34a'
                                : rel.status === 'draft'
                                ? '#d97706'
                                : '#64748b',
                          },
                        ]}
                      >
                        {rel.status.toUpperCase()}
                      </Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: '#e0f2fe' }]}>
                      <Text style={[styles.badgeText, { color: '#0284c7' }]}>
                        {rel.release_type.toUpperCase()}
                      </Text>
                    </View>
                    {rel.is_current && (
                      <View style={[styles.badge, { backgroundColor: '#16a34a' }]}>
                        <Text style={[styles.badgeText, { color: '#ffffff' }]}>★ CURRENT</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.relCodename, { color: theme.primary }]}>
                    {rel.codename || 'General Update'}
                  </Text>
                  <Text style={[styles.relMeta, { color: theme.textMuted }]}>
                    Date: {rel.release_date} • Target: {rel.platform.toUpperCase()} • Build: {rel.build_number || 28}
                  </Text>
                </View>

                {/* Actions */}
                <View style={styles.cardActionRow}>
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: '#0284c7' }]}
                    onPress={() => handleOpenEdit(rel)}
                  >
                    <Text style={styles.smallBtnText}>Edit</Text>
                  </TouchableOpacity>
                  {rel.status !== 'archived' && (
                    <TouchableOpacity
                      style={[styles.smallBtn, { backgroundColor: '#ef4444' }]}
                      onPress={() => handleArchive(rel.id, rel.version)}
                    >
                      <Text style={styles.smallBtnText}>Archive</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <Text style={[styles.relSummary, { color: theme.textSecondary }]} numberOfLines={2}>
                {rel.summary}
              </Text>

              {/* Categorized Count Pill Strip */}
              <View style={styles.pillStrip}>
                {Boolean(rel.new_features?.length) && (
                  <View style={styles.countPill}>
                    <Text style={styles.countPillText}>✨ {rel.new_features!.length} Features</Text>
                  </View>
                )}
                {Boolean(rel.improvements?.length) && (
                  <View style={styles.countPill}>
                    <Text style={styles.countPillText}>⚡ {rel.improvements!.length} Improvements</Text>
                  </View>
                )}
                {Boolean(rel.bug_fixes?.length) && (
                  <View style={styles.countPill}>
                    <Text style={styles.countPillText}>🐛 {rel.bug_fixes!.length} Fixes</Text>
                  </View>
                )}
                {Boolean(rel.security_updates?.length) && (
                  <View style={styles.countPill}>
                    <Text style={styles.countPillText}>🛡️ {rel.security_updates!.length} Security</Text>
                  </View>
                )}
              </View>
            </AshirwadCard>
          ))
        )}
      </ScrollView>

      {/* =====================================================================
          EDITOR MODAL (CREATE / EDIT)
         ===================================================================== */}
      <Modal visible={isEditorOpen} animationType="slide" transparent={false}>
        <View style={[styles.modalContainer, { backgroundColor: theme.background }]}>
          {/* Modal Header */}
          <View style={[styles.modalHeader, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              {editingId ? `Edit Release v${version}` : 'Create New Release Note'}
            </Text>
            <TouchableOpacity onPress={() => setIsEditorOpen(false)} style={styles.closeBtn}>
              <Text style={{ fontSize: 16, color: theme.textMuted }}>✕ Close</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
            {/* Version & Codename */}
            <View style={styles.formRow}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={[styles.inputLabel, { color: theme.textPrimary }]}>Version Number *</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.textPrimary }]}
                  placeholder="e.g. 2.7.2"
                  placeholderTextColor={theme.textMuted}
                  value={version}
                  onChangeText={setVersion}
                />
              </View>
              <View style={{ flex: 1.5 }}>
                <Text style={[styles.inputLabel, { color: theme.textPrimary }]}>Codename / Title</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.textPrimary }]}
                  placeholder="e.g. Performance & Reliability"
                  placeholderTextColor={theme.textMuted}
                  value={codename}
                  onChangeText={setCodename}
                />
              </View>
            </View>

            {/* Release Type & Platform */}
            <View style={styles.formRow}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={[styles.inputLabel, { color: theme.textPrimary }]}>Release Type</Text>
                <View style={styles.segmentRow}>
                  {(['patch', 'minor', 'major'] as ReleaseType[]).map((t) => (
                    <TouchableOpacity
                      key={`t-${t}`}
                      style={[
                        styles.segmentBtn,
                        releaseType === t && { backgroundColor: theme.primary },
                      ]}
                      onPress={() => setReleaseType(t)}
                    >
                      <Text style={[styles.segmentText, releaseType === t && { color: '#ffffff' }]}>
                        {t.toUpperCase()}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={[styles.inputLabel, { color: theme.textPrimary }]}>Target Platform</Text>
                <View style={styles.segmentRow}>
                  {(['all', 'android', 'ios'] as ReleasePlatform[]).map((p) => (
                    <TouchableOpacity
                      key={`p-${p}`}
                      style={[
                        styles.segmentBtn,
                        targetPlatform === p && { backgroundColor: theme.primary },
                      ]}
                      onPress={() => setTargetPlatform(p)}
                    >
                      <Text style={[styles.segmentText, targetPlatform === p && { color: '#ffffff' }]}>
                        {p.toUpperCase()}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>

            {/* Release Date & Build Numbers */}
            <View style={styles.formRow}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={[styles.inputLabel, { color: theme.textPrimary }]}>Release Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.textPrimary }]}
                  value={releaseDate}
                  onChangeText={setReleaseDate}
                />
              </View>
              <View style={{ flex: 0.8, marginRight: 8 }}>
                <Text style={[styles.inputLabel, { color: theme.textPrimary }]}>Android Build #</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.textPrimary }]}
                  value={androidBuild}
                  onChangeText={setAndroidBuild}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 0.8 }}>
                <Text style={[styles.inputLabel, { color: theme.textPrimary }]}>iOS Build #</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.textPrimary }]}
                  value={iosBuild}
                  onChangeText={setIosBuild}
                  keyboardType="numeric"
                />
              </View>
            </View>

            {/* Summary */}
            <Text style={[styles.inputLabel, { color: theme.textPrimary }]}>Executive Summary *</Text>
            <TextInput
              style={[styles.multilineInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.textPrimary, height: 75 }]}
              placeholder="Provide a high-level summary of this release..."
              placeholderTextColor={theme.textMuted}
              multiline
              value={summary}
              onChangeText={setSummary}
            />

            {/* Current Stable Switch */}
            <TouchableOpacity
              style={[styles.checkboxRow, { borderColor: theme.border }]}
              onPress={() => setIsCurrent(!isCurrent)}
            >
              <View style={[styles.checkbox, isCurrent && { backgroundColor: theme.primary, borderColor: theme.primary }]}>
                {isCurrent && <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '900' }}>✓</Text>}
              </View>
              <View style={{ marginLeft: 10 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: theme.textPrimary }}>
                  Mark as Current Production Release
                </Text>
                <Text style={{ fontSize: 11, color: theme.textMuted }}>
                  Will highlight this release as the active stable version in the user app.
                </Text>
              </View>
            </TouchableOpacity>

            {/* Categorized Multi-line Sections */}
            <Text style={[styles.categoryHeader, { color: '#16a34a' }]}>🚀 New Features (One per line)</Text>
            <TextInput
              style={[styles.multilineInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.textPrimary }]}
              placeholder="Feature 1 description&#10;Feature 2 description"
              placeholderTextColor={theme.textMuted}
              multiline
              value={featuresText}
              onChangeText={setFeaturesText}
            />

            <Text style={[styles.categoryHeader, { color: '#0284c7' }]}>⚡ Improvements & Polish (One per line)</Text>
            <TextInput
              style={[styles.multilineInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.textPrimary }]}
              placeholder="Improvement 1 description&#10;Improvement 2 description"
              placeholderTextColor={theme.textMuted}
              multiline
              value={improvementsText}
              onChangeText={setImprovementsText}
            />

            <Text style={[styles.categoryHeader, { color: '#ea580c' }]}>🐛 Bug Fixes & Stability (One per line)</Text>
            <TextInput
              style={[styles.multilineInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.textPrimary }]}
              placeholder="Bug fix 1 description&#10;Bug fix 2 description"
              placeholderTextColor={theme.textMuted}
              multiline
              value={fixesText}
              onChangeText={setFixesText}
            />

            <Text style={[styles.categoryHeader, { color: '#9333ea' }]}>🛡️ Security Updates (One per line)</Text>
            <TextInput
              style={[styles.multilineInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.textPrimary }]}
              placeholder="Security enhancement without exposing sensitive details"
              placeholderTextColor={theme.textMuted}
              multiline
              value={securityText}
              onChangeText={setSecurityText}
            />

            <Text style={[styles.categoryHeader, { color: '#0d9488' }]}>🔄 Database & Synchronization (One per line)</Text>
            <TextInput
              style={[styles.multilineInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.textPrimary }]}
              placeholder="Database migration or sync optimization details"
              placeholderTextColor={theme.textMuted}
              multiline
              value={dbSyncText}
              onChangeText={setDbSyncText}
            />

            <Text style={[styles.categoryHeader, { color: '#dc2626' }]}>⚠️ Known Issues (One per line)</Text>
            <TextInput
              style={[styles.multilineInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.textPrimary }]}
              placeholder="Any known issues being tracked for future patch"
              placeholderTextColor={theme.textMuted}
              multiline
              value={knownIssuesText}
              onChangeText={setKnownIssuesText}
            />

            {/* Action Buttons */}
            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: '#64748b' }]}
                onPress={() => handleSave('draft')}
                disabled={saving}
              >
                <Text style={styles.actionBtnText}>Save as Draft</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: theme.primary }]}
                onPress={() => handleSave('published')}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.actionBtnText}>Publish Now 🚀</Text>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  headerSubtitle: { fontSize: 11.5, marginTop: 2 },
  createBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  createBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 6,
  },
  filterLabel: { fontSize: 12, fontWeight: '700', marginRight: 4 },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
  },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: { fontSize: 16, fontWeight: '800' },
  relCard: {
    marginBottom: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  relCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  relVersion: { fontSize: 16, fontWeight: '900' },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: { fontSize: 9.5, fontWeight: '800' },
  relCodename: { fontSize: 13, fontWeight: '700', marginTop: 3 },
  relMeta: { fontSize: 11, marginTop: 3 },
  cardActionRow: { flexDirection: 'row', gap: 6, marginLeft: 8 },
  smallBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  smallBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  relSummary: { fontSize: 12.5, lineHeight: 17, marginTop: 8 },
  pillStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  countPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: 'rgba(0,0,0,0.05)',
    borderRadius: 6,
  },
  countPillText: { fontSize: 10.5, fontWeight: '700', color: '#64748b' },
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 16.5, fontWeight: '800' },
  closeBtn: { padding: 4 },
  formRow: { flexDirection: 'row', marginBottom: 12 },
  inputLabel: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  textInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  segmentRow: { flexDirection: 'row', gap: 4 },
  segmentBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.05)',
    alignItems: 'center',
  },
  segmentText: { fontSize: 10.5, fontWeight: '800', color: '#64748b' },
  multilineInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12.5,
    height: 70,
    textAlignVertical: 'top',
    marginBottom: 12,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderWidth: 1,
    borderRadius: 8,
    marginBottom: 14,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryHeader: { fontSize: 12, fontWeight: '800', marginBottom: 4, marginTop: 4 },
  modalActionRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  actionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
});
