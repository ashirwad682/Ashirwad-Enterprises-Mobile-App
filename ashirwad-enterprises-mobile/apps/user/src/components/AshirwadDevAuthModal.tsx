import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Platform,
} from 'react-native';
import { DEV_TEST_ACCOUNTS, DevTestAccount } from '@ashirwad/auth';

interface AshirwadDevAuthModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectRole: (account: DevTestAccount, autoLogin?: boolean) => void;
}

export const AshirwadDevAuthModal: React.FC<AshirwadDevAuthModalProps> = ({
  visible,
  onClose,
  onSelectRole,
}) => {
  const rolesList: DevTestAccount[] = Object.values(DEV_TEST_ACCOUNTS);

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <TouchableOpacity
          style={styles.backdropDismiss}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={styles.dialogCard}>
              {/* Header matching exact styling from screenshot */}
              <View style={styles.dialogHeader}>
                <View style={styles.headerTitleGroup}>
                  <Text style={styles.flaskIcon}>🧪</Text>
                  <View>
                    <Text style={styles.headerTitle}>Local Dev Auth Credentials</Text>
                    <Text style={styles.headerSubtitle}>Bypasses cloud egress quota</Text>
                  </View>
                </View>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={onClose}
                  style={styles.closeButton}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                  <Text style={styles.closeIcon}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* Roles List */}
              <ScrollView
                style={styles.rolesScroll}
                contentContainerStyle={styles.rolesContainer}
                showsVerticalScrollIndicator={false}
              >
                {rolesList.map((account, index) => (
                  <View key={index} style={styles.accountCard}>
                    {/* Top Row: Icon + Role Name + Go to Login button */}
                    <View style={styles.cardTopRow}>
                      <View style={styles.roleTitleGroup}>
                        <Text style={styles.roleIcon}>{account.icon}</Text>
                        <Text style={styles.roleBadgeText}>{account.badge}</Text>
                      </View>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => {
                          onSelectRole(account, true);
                          onClose();
                        }}
                        style={styles.goToLoginBtn}
                      >
                        <Text style={styles.goToLoginBtnText}>Go to Login</Text>
                      </TouchableOpacity>
                    </View>

                    {/* Middle Row: ID / Email */}
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>ID / Email:</Text>
                      <View style={styles.codePillGray}>
                        <Text style={styles.codeTextDark} numberOfLines={1}>
                          {account.email}
                        </Text>
                      </View>
                    </View>

                    {/* Bottom Row: Key / Pass */}
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Key / Pass:</Text>
                      <View style={styles.codePillOrange}>
                        <Text style={styles.codeTextOrange} numberOfLines={1}>
                          {account.accessKey || account.password}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))}
              </ScrollView>

              {/* Footer matching screenshot */}
              <View style={styles.dialogFooter}>
                <Text style={styles.footerNoteText}>
                  To switch to cloud Supabase:{' '}
                  <Text style={styles.footerCodePill}>VITE_AUTH_MODE=production</Text>
                </Text>
                <Text style={styles.deviceOnlyTag}>
                  🔒 Active in local test mode on this device only
                </Text>
              </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdropDismiss: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '85%',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.3,
    shadowRadius: 28,
    elevation: 24,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  dialogHeader: {
    backgroundColor: '#0f172a',
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  flaskIcon: {
    fontSize: 20,
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  headerSubtitle: {
    color: '#94a3b8',
    fontSize: 10,
    marginTop: 1,
    fontWeight: '500',
  },
  closeButton: {
    padding: 6,
  },
  closeIcon: {
    color: '#94a3b8',
    fontSize: 16,
    fontWeight: '600',
  },
  rolesScroll: {
    maxHeight: 440,
    backgroundColor: '#f8fafc',
  },
  rolesContainer: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 10,
  },
  accountCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    gap: 8,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  roleTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  roleIcon: {
    fontSize: 15,
  },
  roleBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  goToLoginBtn: {
    backgroundColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  goToLoginBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
    width: 66,
  },
  codePillGray: {
    backgroundColor: '#f1f5f9',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 7,
    paddingVertical: 3,
    flexShrink: 1,
  },
  codeTextDark: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 11,
    fontWeight: '600',
    color: '#1e293b',
  },
  codePillOrange: {
    backgroundColor: '#fff7ed',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#fed7aa',
    paddingHorizontal: 7,
    paddingVertical: 3,
    flexShrink: 1,
  },
  codeTextOrange: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 11,
    fontWeight: '700',
    color: '#ea580c',
  },
  dialogFooter: {
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 3,
  },
  footerNoteText: {
    fontSize: 10,
    color: '#64748b',
    textAlign: 'center',
  },
  footerCodePill: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    backgroundColor: '#f1f5f9',
    color: '#0f172a',
    fontWeight: '600',
  },
  deviceOnlyTag: {
    fontSize: 9,
    color: '#16a34a',
    fontWeight: '700',
    textAlign: 'center',
  },
});
