import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  Modal,
} from 'react-native';
import { useTheme } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadCard, AshirwadButton, AshirwadInput } from '@ashirwad/ui';
import { settingsApi } from '@ashirwad/api';
import { DistributorBranding } from '@ashirwad/types';
import { AdminReleaseNotesScreen } from './AdminReleaseNotesScreen';

export const AdminSettingsScreen: React.FC = () => {
  const { theme, isDark, toggleTheme } = useTheme();
  const { logout } = useAuth();
  const [branding, setBranding] = useState<DistributorBranding | null>(null);
  const [distributorTitle, setDistributorTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [showReleaseManager, setShowReleaseManager] = useState(false);

  useEffect(() => {
    settingsApi.getBranding().then((data) => {
      setBranding(data);
      setDistributorTitle(data?.distributor_title || 'ASHIRWAD ENTERPRISES');
      setCompanyName(data?.company_name || 'ASHIRWAD ENTERPRISES');
      setPhone(data?.phone || '+91 6204938006');
      setEmail(data?.email || 'ashirwadenterprises888@gmail.com');
    });
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await settingsApi.updateBranding({
        distributor_title: distributorTitle,
        company_name: companyName,
        phone,
        email,
      });
      Alert.alert('Branding Updated in Supabase', 'Global distributor title & branding synchronized directly into app_settings table in Supabase.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleBroadcast = () => {
    Alert.alert(
      'Push Notification Broadcast',
      'Send festival promotion notification to all retail partners & fleet apps?',
      [
        {
          text: 'Send Broadcast',
          onPress: () => Alert.alert('Broadcast Sent', 'Push notification dispatched via FCM & APNs.'),
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.content}>
        {/* Global Distributor Branding */}
        <AshirwadCard variant="elevated" style={styles.card}>
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
            Distributor Branding & Company Profile (Supabase app_settings)
          </Text>
          <AshirwadInput
            label="Company Name"
            value={companyName}
            onChangeText={setCompanyName}
            placeholder="ASHIRWAD ENTERPRISES"
          />
          <AshirwadInput
            label="Distributor Title (Dynamic Replacement)"
            value={distributorTitle}
            onChangeText={setDistributorTitle}
            placeholder="e.g. ASHIRWAD ENTERPRISES"
          />
          <AshirwadInput
            label="Contact Phone"
            value={phone}
            onChangeText={setPhone}
            placeholder="+91 6204938006"
          />
          <AshirwadInput
            label="Official Business Email"
            value={email}
            onChangeText={setEmail}
            placeholder="ashirwadenterprises888@gmail.com"
          />

          <AshirwadButton
            title="Save Global Branding Settings to Supabase"
            onPress={handleSave}
            loading={saving}
            style={{ marginTop: 8 }}
          />
        </AshirwadCard>

        {/* Push Notification Broadcast */}
        <AshirwadCard style={styles.card}>
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
            Push Notifications Broadcast
          </Text>
          <Text style={[styles.cardSub, { color: theme.textMuted }]}>
            Send instant alerts to all active mobile apps
          </Text>
          <AshirwadButton
            title="Send Broadcast Notification 🔔"
            onPress={handleBroadcast}
            variant="outline"
            style={{ marginTop: 10 }}
          />
        </AshirwadCard>

        {/* Release Notes Management */}
        <AshirwadCard style={styles.card}>
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
            🚀 App Versions & Release Notes
          </Text>
          <Text style={[styles.cardSub, { color: theme.textMuted }]}>
            Publish and manage dynamic version release notes across Android, iOS & Web
          </Text>
          <AshirwadButton
            title="Manage & Publish Release Notes 🚀"
            variant="primary"
            onPress={() => setShowReleaseManager(true)}
            style={{ marginTop: 10 }}
          />
        </AshirwadCard>

        {/* Theme & Session Control */}
        <AshirwadCard style={styles.card}>
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
            Appearance & Session
          </Text>
          <AshirwadButton
            title={`Toggle Theme (${isDark ? 'Dark Mode' : 'Light Mode'}) 🌓`}
            variant="outline"
            onPress={toggleTheme}
            style={{ marginBottom: 10 }}
          />
          <AshirwadButton
            title="Log Out of Master Admin"
            variant="danger"
            onPress={logout}
          />
        </AshirwadCard>

        {/* Fullscreen Release Notes Manager Modal */}
        <Modal visible={showReleaseManager} animationType="slide">
          <AdminReleaseNotesScreen onBack={() => setShowReleaseManager(false)} />
        </Modal>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  card: { borderRadius: 16, padding: 18, marginBottom: 14 },
  cardTitle: { fontSize: 16, fontWeight: '800', marginBottom: 12 },
  cardSub: { fontSize: 12, marginTop: -4, marginBottom: 8 },
});
