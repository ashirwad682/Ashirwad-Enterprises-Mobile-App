import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Dimensions,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { settingsApi } from '@ashirwad/api';

export interface IssueReporterModalProps {
  visible: boolean;
  onClose: () => void;
  user?: any;
  currentScreenName?: string;
}

const CATEGORIES = [
  'Technical Error / Crash',
  'Payment / Razorpay Gateway',
  'Order Tracking & Dispatch',
  'Catalog / Slabs Pricing',
  'UI Display / Layout Glitch',
  'Account & Verification',
];

const PRIORITIES = [
  { label: 'Low', color: '#64748b', bg: '#f1f5f9' },
  { label: 'Medium', color: '#0284c7', bg: '#e0f2fe' },
  { label: 'High', color: '#ea580c', bg: '#ffedd5' },
  { label: 'Urgent', color: '#dc2626', bg: '#fee2e2' },
];

const SECTIONS = [
  'Home / Overview',
  'Wholesale Products Catalog',
  'Shopping Cart & Slabs',
  'Checkout & Payment Gateway',
  'Live Order Tracking & OTP',
  'Distributor Wallet & Top-up',
  'VIP Membership & Passes',
  'Account Settings & Telemetry',
];

export const AshirwadIssueReporterModal: React.FC<IssueReporterModalProps> = ({
  visible,
  onClose,
  user,
  currentScreenName = 'Home / Overview',
}) => {
  const { isDark } = useTheme();
  const { width, height } = Dimensions.get('window');

  const [category, setCategory] = useState('Technical Error / Crash');
  const [priority, setPriority] = useState('Medium');
  const [section, setSection] = useState(currentScreenName);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<{ ticketId: string; errorId: string } | null>(null);

  const osInfo = `${Platform.OS === 'ios' ? 'Apple iOS' : 'Android'} ${Platform.Version}`;
  const deviceType = width >= 768 ? 'Tablet' : 'Mobile Phone';
  const screenResolution = `${Math.round(width)} × ${Math.round(height)} pt`;
  const appVersion = 'v2.8.0 (Build 29)';

  const resetForm = () => {
    setTitle('');
    setDetails('');
    setCategory('Technical Error / Crash');
    setPriority('Medium');
    setSubmittedTicket(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      Alert.alert('Required Field', 'Please enter a brief title or summary of the issue.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await settingsApi.reportIssue({
        issueTitle: title.trim(),
        issueSummary: title.trim(),
        details: details.trim(),
        category,
        priority,
        operatingSystem: osInfo,
        deviceType,
        appVersion,
        currentPage: currentScreenName,
        pageName: currentScreenName,
        section,
        screenResolution,
        userId: user?.id,
        userName: user?.full_name || 'Retail Partner',
        userEmail: user?.email || '',
        userPhone: user?.phone || '',
      });

      setSubmittedTicket({
        ticketId: res.ticketId || 'ASHR-TKT-' + Math.floor(1000 + Math.random() * 9000),
        errorId: res.errorId || 'ERR-' + Math.random().toString(16).substring(2, 8).toUpperCase(),
      });
    } catch (err: any) {
      Alert.alert('Submission Error', err?.message || 'Could not submit issue report. Please check connection.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={handleClose}>
      <View style={styles.modalOverlay}>
        <View
          style={[
            styles.modalContainer,
            {
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(234, 88, 12, 0.3)',
            },
          ]}
        >
          {/* Header */}
          <View
            style={[
              styles.modalHeader,
              {
                borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)',
              },
            ]}
          >
            <View style={styles.headerTitleRow}>
              <View style={styles.headerTitleLeft}>
                <Text style={{ fontSize: 18, marginRight: 6 }}>🚨</Text>
                <Text style={[styles.modalTitleText, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                  Report Technical Issue
                </Text>
                <View style={styles.newBadge}>
                  <Text style={styles.newBadgeText}>NEW</Text>
                </View>
              </View>
              <TouchableOpacity onPress={handleClose} style={styles.closeBtn} activeOpacity={0.7}>
                <Text style={styles.closeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={[styles.modalSubText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              Precision incident diagnostics dispatched to central depot technical desk.
            </Text>
          </View>

          {submittedTicket ? (
            /* Success confirmation screen */
            <View style={styles.successContainer}>
              <View style={styles.successIconCircle}>
                <Text style={{ fontSize: 36 }}>✅</Text>
              </View>
              <Text style={[styles.successTitle, { color: isDark ? '#ffffff' : '#0f172a' }]}>
                Issue Ticket Registered!
              </Text>
              <Text style={[styles.successDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                Your report has been logged and dispatched via secure email to central technical operations.
              </Text>

              <View
                style={[
                  styles.ticketInfoCard,
                  {
                    backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                    borderColor: isDark ? '#334155' : '#e2e8f0',
                  },
                ]}
              >
                <View style={styles.ticketInfoRow}>
                  <Text style={[styles.ticketInfoLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    Ticket ID:
                  </Text>
                  <Text style={[styles.ticketInfoVal, { color: '#ea580c' }]}>{submittedTicket.ticketId}</Text>
                </View>
                <View style={styles.ticketInfoRow}>
                  <Text style={[styles.ticketInfoLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    Reference Code:
                  </Text>
                  <Text style={[styles.ticketInfoVal, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                    {submittedTicket.errorId}
                  </Text>
                </View>
                <View style={styles.ticketInfoRow}>
                  <Text style={[styles.ticketInfoLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    Target Desk:
                  </Text>
                  <Text style={[styles.ticketInfoVal, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                    ashirwadenterprisesbihar@gmail.com
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.doneButton}
                onPress={handleClose}
                activeOpacity={0.85}
              >
                <Text style={styles.doneButtonText}>Done</Text>
              </TouchableOpacity>
            </View>
          ) : (
            /* Issue submission form */
            <ScrollView
              style={styles.modalBody}
              contentContainerStyle={styles.modalBodyContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Telemetry pill */}
              <View
                style={[
                  styles.telemetryCard,
                  {
                    backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                    borderColor: isDark ? '#334155' : '#e2e8f0',
                  },
                ]}
              >
                <View style={styles.telemetryHeader}>
                  <Text style={{ fontSize: 12, marginRight: 4 }}>📱</Text>
                  <Text style={[styles.telemetryTitle, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                    Auto-Captured Device Telemetry
                  </Text>
                </View>
                <Text style={[styles.telemetryText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  {osInfo} • {deviceType} ({screenResolution}) • {appVersion}
                </Text>
              </View>

              {/* Category selector */}
              <Text style={[styles.fieldLabel, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Issue Category
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                {CATEGORIES.map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    onPress={() => setCategory(cat)}
                    style={[
                      styles.chip,
                      category === cat
                        ? styles.chipActive
                        : {
                            backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                            borderColor: isDark ? '#334155' : '#e2e8f0',
                          },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        category === cat
                          ? styles.chipTextActive
                          : { color: isDark ? '#94a3b8' : '#64748b' },
                      ]}
                    >
                      {cat}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Priority selector */}
              <Text style={[styles.fieldLabel, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Priority Level
              </Text>
              <View style={styles.priorityRow}>
                {PRIORITIES.map((p) => (
                  <TouchableOpacity
                    key={p.label}
                    onPress={() => setPriority(p.label)}
                    style={[
                      styles.priorityBtn,
                      {
                        backgroundColor: priority === p.label ? p.color : isDark ? '#1e293b' : '#f1f5f9',
                        borderColor: priority === p.label ? p.color : isDark ? '#334155' : '#e2e8f0',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.priorityBtnText,
                        { color: priority === p.label ? '#ffffff' : isDark ? '#94a3b8' : '#64748b' },
                      ]}
                    >
                      {p.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Section picker */}
              <Text style={[styles.fieldLabel, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Affected Section / Screen
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                {SECTIONS.map((sec) => (
                  <TouchableOpacity
                    key={sec}
                    onPress={() => setSection(sec)}
                    style={[
                      styles.chip,
                      section === sec
                        ? styles.chipActive
                        : {
                            backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                            borderColor: isDark ? '#334155' : '#e2e8f0',
                          },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        section === sec
                          ? styles.chipTextActive
                          : { color: isDark ? '#94a3b8' : '#64748b' },
                      ]}
                    >
                      {sec}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Issue Title Input */}
              <Text style={[styles.fieldLabel, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Issue Title / Summary *
              </Text>
              <TextInput
                style={[
                  styles.inputSingle,
                  {
                    backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                    borderColor: isDark ? '#334155' : '#e2e8f0',
                    color: isDark ? '#f8fafc' : '#0f172a',
                  },
                ]}
                placeholder="e.g. Razorpay modal did not close after payment"
                placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                value={title}
                onChangeText={setTitle}
              />

              {/* Issue Details Input */}
              <Text style={[styles.fieldLabel, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Detailed Description (Optional)
              </Text>
              <TextInput
                style={[
                  styles.inputMulti,
                  {
                    backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                    borderColor: isDark ? '#334155' : '#e2e8f0',
                    color: isDark ? '#f8fafc' : '#0f172a',
                  },
                ]}
                placeholder="Please describe what you observed, order numbers, or steps taken..."
                placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                value={details}
                onChangeText={setDetails}
                multiline={true}
                numberOfLines={4}
                textAlignVertical="top"
              />
            </ScrollView>
          )}

          {!submittedTicket && (
            <View
              style={[
                styles.modalFooter,
                {
                  borderTopColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)',
                  backgroundColor: isDark ? '#0f172a' : '#ffffff',
                },
              ]}
            >
              <TouchableOpacity
                style={[styles.submitButton, submitting && { opacity: 0.7 }]}
                disabled={submitting}
                onPress={handleSubmit}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.submitButtonText}>🚨 Submit Issue Report</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity style={styles.cancelButton} onPress={handleClose} activeOpacity={0.7}>
                <Text style={[styles.cancelButtonText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  Cancel
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 15, 30, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  modalContainer: {
    width: '100%',
    maxHeight: Math.min(680, SCREEN_HEIGHT * 0.9),
    borderRadius: 22,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 15,
  },
  modalHeader: {
    padding: 16,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  headerTitleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalTitleText: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  newBadge: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 6,
  },
  newBadgeText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  modalSubText: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(148, 163, 184, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748b',
  },
  modalBody: {
    flex: 1,
  },
  modalBodyContent: {
    padding: 16,
    paddingBottom: 20,
  },
  telemetryCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    marginBottom: 14,
  },
  telemetryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  telemetryTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  telemetryText: {
    fontSize: 11,
    fontWeight: '600',
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    marginBottom: 6,
    marginTop: 4,
  },
  chipRow: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    marginRight: 8,
  },
  chipActive: {
    backgroundColor: '#ea580c',
    borderColor: '#ea580c',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  chipTextActive: {
    color: '#ffffff',
    fontWeight: '800',
  },
  priorityRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  priorityBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  priorityBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  inputSingle: {
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    marginBottom: 12,
  },
  inputMulti: {
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    minHeight: 80,
    marginBottom: 14,
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderTopWidth: 1,
    gap: 10,
  },
  submitButton: {
    flex: 1,
    backgroundColor: '#ea580c',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  submitButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  cancelButton: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
  },
  cancelButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  successContainer: {
    padding: 24,
    alignItems: 'center',
  },
  successIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 6,
    textAlign: 'center',
  },
  successDesc: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  ticketInfoCard: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 18,
  },
  ticketInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  ticketInfoLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  ticketInfoVal: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  doneButton: {
    width: '100%',
    backgroundColor: '#ea580c',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  doneButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
});
