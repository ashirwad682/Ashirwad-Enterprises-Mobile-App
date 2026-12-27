import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Image,
  ActivityIndicator,
  Linking,
  TextInput,
  Modal,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFestivalTheme } from '../context/FestivalThemeContext';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { deliveryApi } from '@ashirwad/api';

const COLORS = {
  brand: '#FF5C77',
  brandDark: '#E11D48',
  brandSoft: '#FFF1F2',
  primary: '#2563EB',
  primaryDark: '#1D4ED8',
  primarySoft: '#EFF6FF',
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  emerald: '#059669',
  emeraldSoft: '#ECFDF5',
  indigo: '#4F46E5',
  indigoSoft: '#EEF2FF',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  bg: '#FDF4F5',
  heroBg: '#FFF9F2',
  surface: '#FFFFFF',
  surfaceSubtle: '#FFFDFB',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  border: '#F0E6DE',
  borderLight: '#F7F1EC',
};

const VEHICLE_TYPES = [
  'Two-Wheeler / Bike',
  'Three-Wheeler / Auto',
  'Mini Truck / Tata Ace',
  'Delivery Van',
];

const DOC_TYPES: Array<{
  key: 'aadhaar' | 'driving_license' | 'vehicle_rc';
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { key: 'aadhaar', label: 'AADHAAR', icon: 'card-outline' },
  { key: 'driving_license', label: 'DRIVING LICENSE', icon: 'id-card-outline' },
  { key: 'vehicle_rc', label: 'VEHICLE RC', icon: 'document-text-outline' },
];

const maskAccountNumber = (acc?: string | null): string => {
  if (!acc) return '—';
  const s = String(acc).trim();
  if (s.length <= 4) return s;
  return `${'X'.repeat(Math.max(4, s.length - 4))}${s.slice(-4)}`;
};

const formatJoinedDate = (iso?: string | null): string => {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
};

export const DeliveryProfileScreen: React.FC<{
  partner?: any;
  navigation?: any;
  onLogout?: () => void;
}> = ({ partner, navigation, onLogout }) => {
  const ft = useFestivalTheme();
  const partnerUuid = partner?.id || '';
  const [profile, setProfile] = useState<any>(partner || {});
  const [documents, setDocuments] = useState<any[]>([]);
  const [approvedBank, setApprovedBank] = useState<any | null>(null);
  const [pendingBank, setPendingBank] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Editable Personal & Vehicle form state
  const [phoneInput, setPhoneInput] = useState(partner?.mobile_number || partner?.phone || '');
  const [addressInput, setAddressInput] = useState(partner?.address_line || '');
  const [cityInput, setCityInput] = useState(partner?.address_city || '');
  const [stateInput, setStateInput] = useState(partner?.address_state || '');
  const [pincodeInput, setPincodeInput] = useState(partner?.address_pincode || '');
  const [vehicleTypeInput, setVehicleTypeInput] = useState(partner?.vehicle_type || '');
  const [vehicleNumberInput, setVehicleNumberInput] = useState(partner?.vehicle_number || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [showVehiclePicker, setShowVehiclePicker] = useState(false);

  // Document Camera Upload Modal
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<any>(null);
  const [docModalType, setDocModalType] = useState<'aadhaar' | 'driving_license' | 'vehicle_rc' | null>(null);
  const [docCapture, setDocCapture] = useState<{ uri: string; base64?: string } | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Live Profile Photo Camera Modal (Camera-Only, No Gallery)
  const profileCameraRef = useRef<any>(null);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [profileCameraFacing, setProfileCameraFacing] = useState<'front' | 'back'>('front');
  const [profileCapture, setProfileCapture] = useState<{ uri: string; base64?: string } | null>(null);
  const [uploadingProfilePhoto, setUploadingProfilePhoto] = useState(false);

  // Bank Account Update Modal
  const [bankModalVisible, setBankModalVisible] = useState(false);
  const [bankHolder, setBankHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNo, setBankAccountNo] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [bankBranch, setBankBranch] = useState('');
  const [bankUpi, setBankUpi] = useState('');
  const [verifyingIfsc, setVerifyingIfsc] = useState(false);
  const [ifscVerified, setIfscVerified] = useState(false);
  const [submittingBank, setSubmittingBank] = useState(false);

  // Phone Change 6-Digit Email OTP Modal
  const [phoneEditModal, setPhoneEditModal] = useState(false);
  const [phoneOtpModal, setPhoneOtpModal] = useState(false);
  const [phoneOtpDigits, setPhoneOtpDigits] = useState(['', '', '', '', '', '']);
  const [phoneOtpBusy, setPhoneOtpBusy] = useState(false);
  const [phoneOtpError, setPhoneOtpError] = useState<string | null>(null);
  const [phoneOtpTimer, setPhoneOtpTimer] = useState(0);
  const [phoneMaskedEmail, setPhoneMaskedEmail] = useState('');
  const [phoneFallbackOtp, setPhoneFallbackOtp] = useState<string | null>(null);
  const [phoneFocusedIdx, setPhoneFocusedIdx] = useState(0);
  const phoneOtpRefs = useRef<Array<TextInput | null>>([]);

  useEffect(() => {
    if (phoneOtpTimer <= 0) return;
    const t = setInterval(() => {
      setPhoneOtpTimer((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [phoneOtpTimer]);

  const loadAllProfileData = useCallback(
    async (silent = false) => {
      const lookupId = partner?.id || partner?.delivery_partner_id;
      if (!lookupId) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (!silent) setLoading(true);
      if (silent) setRefreshing(true);

      try {
        const fetchedProfile = await deliveryApi.getProfile(lookupId);
        const resolvedUuid = fetchedProfile?.id || partnerUuid;

        if (fetchedProfile) {
          setProfile((prev: any) => ({ ...prev, ...fetchedProfile }));
          setPhoneInput(fetchedProfile.mobile_number || fetchedProfile.phone || '');
          setAddressInput(fetchedProfile.address_line || '');
          setCityInput(fetchedProfile.address_city || '');
          setStateInput(fetchedProfile.address_state || '');
          setPincodeInput(fetchedProfile.address_pincode || '');
          setVehicleTypeInput(fetchedProfile.vehicle_type || '');
          setVehicleNumberInput(fetchedProfile.vehicle_number || '');
        }

        if (resolvedUuid) {
          const [docs, bank] = await Promise.all([
            deliveryApi.getDocuments(resolvedUuid),
            deliveryApi.getBankAccount(resolvedUuid),
          ]);
          setDocuments(Array.isArray(docs) ? docs : []);
          setApprovedBank(bank.approvedAccount);
          setPendingBank(bank.pendingRequest);
        }
      } catch (err) {
        console.warn('Profile load error:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [partner?.id, partner?.delivery_partner_id, partnerUuid]
  );

  useEffect(() => {
    loadAllProfileData(false);
  }, [loadAllProfileData]);

  const name = profile?.name || 'Delivery Partner';
  const partnerCode =
    profile?.delivery_partner_id ||
    (profile?.id ? `DP-${profile.id.slice(0, 8).toUpperCase()}` : 'PARTNER');
  const email = profile?.email || 'Not recorded';
  const area = profile?.assigned_area || 'Patna';
  const salaryPerDay = profile?.salary_per_day ?? 100;
  const payPerDelivery = profile?.pay_per_delivery ?? 50;
  const photoUrl = profile?.profile_photo_url || null;
  const photoLocked = Boolean(profile?.profile_photo_locked);
  const allDetailsFilled = Boolean(
    String(profile?.address_line || '').trim() &&
      String(profile?.address_city || '').trim() &&
      String(profile?.address_state || '').trim() &&
      String(profile?.address_pincode || '').trim() &&
      String(profile?.vehicle_type || '').trim() &&
      String(profile?.vehicle_number || '').trim()
  );
  const detailsLocked = Boolean(profile?.profile_details_locked) || allDetailsFilled;
  const savedPhone = String(profile?.mobile_number || profile?.phone || '').trim();
  const verificationStatus = String(
    profile?.overall_approval_status || profile?.verification_status || 'APPROVED'
  ).toUpperCase();
  const accountStatus = String(profile?.status || 'ACTIVE').toUpperCase();
  const joinedStr = formatJoinedDate(profile?.created_at);

  // Send 6-Digit Email OTP for Phone Number Change
  const triggerPhoneChangeOtp = async () => {
    const nextPhone = phoneInput.trim();
    if (!nextPhone || !/^\+?\d{8,15}$/.test(nextPhone)) {
      Alert.alert('Invalid Phone', 'Please enter a valid 8–15 digit phone number.');
      return;
    }
    if (nextPhone === savedPhone) {
      Alert.alert('No Change', 'Please enter a new phone number different from your current number.');
      return;
    }

    setPhoneOtpError(null);
    setPhoneOtpDigits(['', '', '', '', '', '']);
    setPhoneFallbackOtp(null);
    setPhoneOtpBusy(true);
    setPhoneOtpModal(true);

    try {
      const res = await deliveryApi.sendPhoneChangeOtp(profile.id, email, nextPhone);
      if (res.success) {
        setPhoneMaskedEmail(res.maskedEmail || email);
        setPhoneFallbackOtp(!res.emailSent && res.otp ? res.otp : null);
        setPhoneOtpTimer(60);
        setTimeout(() => phoneOtpRefs.current[0]?.focus(), 350);
      } else {
        setPhoneOtpError(res.error || 'Could not send OTP to registered email.');
      }
    } finally {
      setPhoneOtpBusy(false);
    }
  };

  const handlePhoneOtpChange = (val: string, idx: number) => {
    setPhoneOtpError(null);
    const clean = val.replace(/[^0-9]/g, '');
    if (clean.length === 6) {
      setPhoneOtpDigits(clean.split(''));
      setPhoneFocusedIdx(5);
      return;
    }
    const next = [...phoneOtpDigits];
    next[idx] = clean.slice(-1);
    setPhoneOtpDigits(next);
    if (clean && idx < 5) {
      setPhoneFocusedIdx(idx + 1);
      phoneOtpRefs.current[idx + 1]?.focus();
    }
  };

  const handleVerifyPhoneOtp = async () => {
    const code = phoneOtpDigits.join('');
    if (code.length !== 6) {
      setPhoneOtpError('Please enter all 6 digits of the OTP code.');
      return;
    }
    setPhoneOtpBusy(true);
    setPhoneOtpError(null);
    try {
      const res = await deliveryApi.verifyPhoneChangeOtpAndUpdate(
        profile.id,
        phoneInput.trim(),
        code
      );
      if (res.success) {
        if (res.partner) {
          setProfile((prev: any) => ({ ...prev, ...res.partner }));
        } else {
          setProfile((prev: any) => ({ ...prev, mobile_number: phoneInput.trim() }));
        }
        setPhoneOtpModal(false);
        Alert.alert(
          'Phone Updated',
          'Your phone number has been verified via email OTP and updated in the database.'
        );
      } else {
        setPhoneOtpError(res.error || 'Invalid or expired OTP code.');
      }
    } finally {
      setPhoneOtpBusy(false);
    }
  };

  // Save Profile Details to Supabase (locks permanently once all details are filled)
  const handleSaveProfile = async () => {
    if (!profile?.id) return;
    if (detailsLocked) {
      // Only phone number can change, and it REQUIRES 6-digit email OTP verification
      await triggerPhoneChangeOtp();
      return;
    }

    if (!phoneInput.trim()) {
      Alert.alert('Required Field', 'Please enter your phone number.');
      return;
    }
    if (
      !addressInput.trim() ||
      !cityInput.trim() ||
      !stateInput.trim() ||
      !pincodeInput.trim() ||
      !vehicleTypeInput.trim() ||
      !vehicleNumberInput.trim()
    ) {
      Alert.alert(
        'Complete All Details',
        'Please fill address, city, state, pincode, vehicle type, and vehicle number. Once saved, these details will be locked for security.'
      );
      return;
    }

    setSavingProfile(true);
    try {
      const updates: any = {
        mobile_number: phoneInput.trim(),
        address_line: addressInput.trim(),
        address_city: cityInput.trim(),
        address_state: stateInput.trim(),
        address_pincode: pincodeInput.trim(),
        vehicle_type: vehicleTypeInput.trim(),
        vehicle_number: vehicleNumberInput.trim().toUpperCase(),
        profile_details_locked: true,
      };

      const res = await deliveryApi.updateProfile(profile.id, updates);
      if (res.success) {
        if (res.partner) {
          setProfile((prev: any) => ({ ...prev, ...res.partner }));
        }
        Alert.alert(
          'Profile Saved & Locked',
          'All personal & vehicle details have been saved and locked. You can update only your phone number later via Email OTP verification.'
        );
      } else {
        Alert.alert('Update Failed', res.error || 'Could not save profile details.');
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  // Document Capture & Upload
  const openDocUpload = async (docType: 'aadhaar' | 'driving_license' | 'vehicle_rc') => {
    setDocCapture(null);
    setDocModalType(docType);
    if (!permission?.granted) {
      try {
        await requestPermission();
      } catch {}
    }
  };

  const handleCaptureDoc = async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 1.0,
        base64: true,
      });
      if (photo?.uri) {
        setDocCapture({ uri: photo.uri, base64: photo.base64 });
      }
    } catch {
      Alert.alert('Camera Error', 'Could not capture document photo. Please try again.');
    }
  };

  const handleUploadCapturedDoc = async () => {
    if (!docModalType || !docCapture || !profile?.id) return;
    setUploadingDoc(true);
    try {
      const fileName = `${docModalType}_${Date.now()}.jpg`;
      const res = await deliveryApi.submitDocument(profile.id, docModalType, {
        fileName,
        base64: docCapture.base64,
      });
      if (res.success) {
        setDocModalType(null);
        setDocCapture(null);
        Alert.alert('Document Submitted', 'Your document has been uploaded for Admin verification.');
        loadAllProfileData(true);
      } else {
        Alert.alert('Upload Failed', res.error || 'Could not submit document.');
      }
    } finally {
      setUploadingDoc(false);
    }
  };

  // Bank Account Update Modal helpers
  const openBankModal = () => {
    const src = pendingBank || approvedBank || {};
    setBankHolder(src.account_holder_name || '');
    setBankName(src.bank_name || '');
    setBankAccountNo('');
    setBankIfsc(src.ifsc_code || '');
    setBankBranch(src.branch_name || '');
    setBankUpi(src.upi_id || '');
    setIfscVerified(false);
    setBankModalVisible(true);
  };

  const handleVerifyIfsc = async () => {
    if (!bankIfsc.trim()) {
      Alert.alert('IFSC Required', 'Enter your 11-character IFSC code first.');
      return;
    }
    setVerifyingIfsc(true);
    try {
      const res = await deliveryApi.verifyIfscCode(bankIfsc);
      if (res.valid) {
        if (res.bank) setBankName(res.bank);
        if (res.branch) setBankBranch(res.branch);
        setIfscVerified(true);
        Alert.alert('IFSC Verified', `${res.bank}\nBranch: ${res.branch}`);
      } else {
        setIfscVerified(false);
        Alert.alert('Invalid IFSC', res.error || 'Could not verify IFSC code.');
      }
    } finally {
      setVerifyingIfsc(false);
    }
  };

  const handleSubmitBank = async () => {
    if (!profile?.id) return;
    if (!bankHolder.trim() || !bankName.trim() || !bankAccountNo.trim() || !bankIfsc.trim()) {
      Alert.alert('Missing Fields', 'Please fill Account Holder, Bank Name, Account Number, and IFSC Code.');
      return;
    }
    setSubmittingBank(true);
    try {
      const res = await deliveryApi.submitBankAccountRequest(profile.id, {
        account_holder_name: bankHolder,
        bank_name: bankName,
        account_number: bankAccountNo,
        ifsc_code: bankIfsc,
        branch_name: bankBranch,
        upi_id: bankUpi,
      });
      if (res.success) {
        setBankModalVisible(false);
        Alert.alert(
          'Bank Request Submitted',
          'Your bank account update request has been saved and sent for Admin approval.'
        );
        loadAllProfileData(true);
      } else {
        Alert.alert('Submission Failed', res.error || 'Could not submit bank account request.');
      }
    } finally {
      setSubmittingBank(false);
    }
  };

  const handleLogoutConfirm = () => {
    Alert.alert('Sign Out', 'Are you sure you want to log out of the Delivery Partner portal?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: () => onLogout?.() },
    ]);
  };

  // Live Profile Photo handlers (strictly live camera only)
  const openLivePhotoModal = async () => {
    if (photoLocked) {
      Alert.alert(
        'Photo Locked',
        'Your profile photo has been verified and locked by Admin. Contact support if you need to replace it.'
      );
      return;
    }
    setProfileCapture(null);
    setProfileCameraFacing('front');
    setPhotoModalOpen(true);
    if (!permission?.granted) {
      try {
        await requestPermission();
      } catch {}
    }
  };

  const handleCaptureProfilePhoto = async () => {
    if (!profileCameraRef.current) return;
    try {
      const photo = await profileCameraRef.current.takePictureAsync({
        quality: 1.0,
        base64: true,
        skipProcessing: false,
      });
      if (photo?.uri && photo?.base64) {
        setProfileCapture({ uri: photo.uri, base64: photo.base64 });
      }
    } catch {
      Alert.alert('Camera Error', 'Could not capture live selfie. Please try again.');
    }
  };

  const handleSaveProfilePhoto = async () => {
    if (!profile?.id || !profileCapture?.base64) return;
    setUploadingProfilePhoto(true);
    try {
      const res = await deliveryApi.uploadProfilePhoto(profile.id, profileCapture.base64);
      if (res.success && res.url) {
        setProfile((prev: any) => ({ ...prev, profile_photo_url: res.url }));
        setPhotoModalOpen(false);
        setProfileCapture(null);
        Alert.alert(
          'Profile Photo Updated',
          'Your live photo has been saved to the database and submitted for verification.'
        );
        loadAllProfileData(true);
      } else {
        Alert.alert('Upload Failed', res.error || 'Could not update profile photo.');
      }
    } finally {
      setUploadingProfilePhoto(false);
    }
  };

  const displayedBank = approvedBank || pendingBank;

  return (
    <View style={[styles.screen, { backgroundColor: ft.bg }]}>
      <ScrollView
        style={[styles.scroll, { backgroundColor: ft.bg }]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadAllProfileData(true)}
            tintColor={ft.primary}
            colors={[ft.primary]}
          />
        }
      >
        {/* ==================== 1. PROFILE SUMMARY HERO CARD ==================== */}
        <View style={[styles.heroPanel, { backgroundColor: ft.heroBg, borderColor: ft.border }]}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.heroSettingsBtn}
            onPress={() => navigation?.navigate?.('Settings')}
          >
            <Ionicons name="settings-outline" size={20} color="#334155" />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={photoLocked ? 0.9 : 0.78}
            onPress={openLivePhotoModal}
            style={styles.avatarWrapper}
          >
            <View style={styles.avatarRing}>
              <View style={styles.avatar}>
                {photoUrl ? (
                  <Image source={{ uri: photoUrl }} style={styles.avatarImage} resizeMode="cover" />
                ) : (
                  <Text style={styles.avatarText}>{name.charAt(0).toUpperCase()}</Text>
                )}
              </View>
            </View>
            <View style={[styles.verifiedBadge, !photoLocked && styles.cameraBadge]}>
              <Ionicons
                name={photoLocked ? 'checkmark' : 'camera'}
                size={13}
                color="#FFFFFF"
              />
            </View>
          </TouchableOpacity>

          <Text style={styles.heroName}>{name}</Text>
          <Text style={styles.heroId}>ID: {partnerCode}</Text>

          <View style={styles.statusPillsRow}>
            <Text style={styles.verificationText}>
              Verification:{' '}
              <Text
                style={{
                  color: verificationStatus === 'APPROVED' ? COLORS.emerald : COLORS.amber,
                  fontWeight: '900',
                }}
              >
                {verificationStatus}
              </Text>
            </Text>
            <View style={styles.activeBadge}>
              <Text style={styles.activeBadgeText}>Status: {accountStatus}</Text>
            </View>
          </View>

          {photoLocked ? (
            <View style={styles.lockedPhotoBanner}>
              <Ionicons name="lock-closed-outline" size={13} color={COLORS.textMuted} />
              <Text style={styles.lockedPhotoText}>Profile Photo is verified and locked</Text>
            </View>
          ) : (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={openLivePhotoModal}
              style={styles.updatePhotoBtn}
            >
              <Ionicons name="camera-outline" size={14} color={COLORS.primary} />
              <Text style={styles.updatePhotoBtnText}>
                {photoUrl ? 'Update Live Profile Photo' : 'Take Live Profile Photo'}
              </Text>
            </TouchableOpacity>
          )}

          {/* Account Metadata with crisp icons */}
          <View style={styles.accountMetaBox}>
            <View style={styles.metaItemRow}>
              <Ionicons name="calendar-outline" size={13} color={COLORS.brand} />
              <Text style={styles.metaLine}>
                <Text style={styles.metaKey}>Joined: </Text>
                <Text style={styles.metaVal}>{joinedStr}</Text>
              </Text>
            </View>
            <View style={styles.metaItemRow}>
              <Ionicons name="location-outline" size={13} color={COLORS.primary} />
              <Text style={styles.metaLine}>
                <Text style={styles.metaKey}>Assigned Area: </Text>
                <Text style={styles.metaVal}>{area}</Text>
              </Text>
            </View>
            <View style={styles.metaItemRow}>
              <Ionicons name="mail-outline" size={13} color={COLORS.emerald} />
              <Text style={styles.metaLine} numberOfLines={1}>
                <Text style={styles.metaKey}>Registered Email: </Text>
                <Text style={styles.metaVal}>{email}</Text>
              </Text>
            </View>
          </View>

          {/* Payout Quick Stats */}
          <View style={styles.heroStatsBar}>
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatVal}>₹{salaryPerDay}</Text>
              <Text style={styles.heroStatLbl}>Daily Base</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatVal}>₹{payPerDelivery}</Text>
              <Text style={styles.heroStatLbl}>Per Order</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatVal}>17:30</Text>
              <Text style={styles.heroStatLbl}>Cash Cutoff</Text>
            </View>
          </View>
        </View>

        <View style={styles.bodyPad}>
          {/* Quick Actions */}
          <View style={styles.quickActionsStrip}>
            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.quickTile}
              onPress={() => navigation?.navigate?.('Attendance')}
            >
              <View style={[styles.quickTileIcon, { backgroundColor: COLORS.primarySoft }]}>
                <Ionicons name="time-outline" size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.quickTileLabel}>Attendance</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.quickTile}
              onPress={() => navigation?.navigate?.('Settings')}
            >
              <View style={[styles.quickTileIcon, { backgroundColor: COLORS.brandSoft }]}>
                <Ionicons name="settings-outline" size={18} color={COLORS.brand} />
              </View>
              <Text style={styles.quickTileLabel}>Settings</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.quickTile}
              onPress={() =>
                Linking.openURL(
                  'mailto:support@ashirwadenterprises.com?subject=Delivery%20Partner%20Support'
                ).catch(() => Alert.alert('Support', 'support@ashirwadenterprises.com'))
              }
            >
              <View style={[styles.quickTileIcon, { backgroundColor: COLORS.emeraldSoft }]}>
                <Ionicons name="headset-outline" size={18} color={COLORS.emerald} />
              </View>
              <Text style={styles.quickTileLabel}>Support</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator color={COLORS.primary} />
              <Text style={styles.loadingTxt}>Syncing profile, documents & bank details...</Text>
            </View>
          ) : (
            <>
              {/* ==================== 2. PERSONAL & VEHICLE DETAILS ==================== */}
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>Personal & Vehicle Details</Text>
                  <View style={[styles.lockBadge, detailsLocked ? styles.lockBadgeOn : styles.lockBadgeOff]}>
                    <Ionicons
                      name={detailsLocked ? 'lock-closed' : 'create-outline'}
                      size={11}
                      color={detailsLocked ? COLORS.textMuted : COLORS.primary}
                    />
                    <Text
                      style={[
                        styles.lockBadgeText,
                        { color: detailsLocked ? COLORS.textMuted : COLORS.primary },
                      ]}
                    >
                      {detailsLocked ? 'Locked' : 'Editable'}
                    </Text>
                  </View>
                </View>

                {detailsLocked ? (
                  /* Clean Read-Only Column Layout (Matches Original Profile UI) */
                  <View style={styles.detailRowsWrap}>
                    {/* Phone Number — ONLY editable field (via 6-digit Email OTP) */}
                    <View style={styles.detailRow}>
                      <View style={[styles.detailIconBox, { backgroundColor: COLORS.emeraldSoft }]}>
                        <Ionicons name="call-outline" size={16} color={COLORS.emerald} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.detailLabel}>Phone Number</Text>
                        <Text style={styles.detailValue}>{savedPhone || 'Not recorded'}</Text>
                      </View>
                      <TouchableOpacity
                        activeOpacity={0.78}
                        style={styles.inlineEditBtn}
                        onPress={() => {
                          setPhoneInput(savedPhone);
                          setPhoneEditModal(true);
                        }}
                      >
                        <Ionicons name="create-outline" size={13} color={COLORS.primary} />
                        <Text style={styles.inlineEditText}>Change</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.detailRow}>
                      <View style={[styles.detailIconBox, { backgroundColor: COLORS.primarySoft }]}>
                        <Ionicons name="mail-outline" size={16} color={COLORS.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.detailLabel}>Email Address</Text>
                        <Text style={styles.detailValue} numberOfLines={1}>{email}</Text>
                      </View>
                    </View>

                    <View style={styles.detailRow}>
                      <View style={[styles.detailIconBox, { backgroundColor: COLORS.brandSoft }]}>
                        <Ionicons name="home-outline" size={16} color={COLORS.brand} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.detailLabel}>Residential Address</Text>
                        <Text style={styles.detailValue}>{profile?.address_line || '—'}</Text>
                      </View>
                    </View>

                    <View style={styles.detailGrid2}>
                      <View style={styles.detailColBox}>
                        <Text style={styles.detailColLabel}>CITY</Text>
                        <Text style={styles.detailColVal}>{profile?.address_city || '—'}</Text>
                      </View>
                      <View style={styles.detailColBox}>
                        <Text style={styles.detailColLabel}>STATE</Text>
                        <Text style={styles.detailColVal}>{profile?.address_state || '—'}</Text>
                      </View>
                    </View>

                    <View style={styles.detailGrid2}>
                      <View style={styles.detailColBox}>
                        <Text style={styles.detailColLabel}>PINCODE</Text>
                        <Text style={styles.detailColVal}>{profile?.address_pincode || '—'}</Text>
                      </View>
                      <View style={styles.detailColBox}>
                        <Text style={styles.detailColLabel}>OPERATING ZONE</Text>
                        <Text style={styles.detailColVal}>{area}</Text>
                      </View>
                    </View>

                    <View style={styles.detailRow}>
                      <View style={[styles.detailIconBox, { backgroundColor: COLORS.indigoSoft }]}>
                        <Ionicons name="bicycle-outline" size={16} color={COLORS.indigo} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.detailLabel}>Vehicle Type</Text>
                        <Text style={styles.detailValue}>{profile?.vehicle_type || '—'}</Text>
                      </View>
                    </View>

                    <View style={[styles.detailRow, { borderBottomWidth: 0, paddingBottom: 2 }]}>
                      <View style={[styles.detailIconBox, { backgroundColor: COLORS.amberSoft }]}>
                        <Ionicons name="card-outline" size={16} color={COLORS.amber} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.detailLabel}>Vehicle Number</Text>
                        <View style={styles.vehiclePlatePill}>
                          <Text style={styles.vehiclePlateText}>
                            {profile?.vehicle_number || '—'}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <Text style={styles.phoneOnlyHint}>
                      Personal & vehicle details are verified and locked. Tap Change on Phone Number to update via 6-digit email OTP.
                    </Text>
                  </View>
                ) : (
                  /* First-Time Setup Form (Only shown when details are not yet filled/locked) */
                  <>
                    <Text style={styles.fieldLabel}>Phone Number *</Text>
                    <TextInput
                      style={styles.input}
                      value={phoneInput}
                      onChangeText={setPhoneInput}
                      keyboardType="phone-pad"
                      placeholder="Enter phone number"
                      placeholderTextColor="#94A3B8"
                    />

                    <Text style={styles.fieldLabel}>Residential Address</Text>
                    <TextInput
                      style={styles.input}
                      value={addressInput}
                      onChangeText={setAddressInput}
                      placeholder="Street / Locality"
                      placeholderTextColor="#94A3B8"
                    />

                    <View style={styles.twoCol}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>City</Text>
                        <TextInput
                          style={styles.input}
                          value={cityInput}
                          onChangeText={setCityInput}
                          placeholder="City"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>State</Text>
                        <TextInput
                          style={styles.input}
                          value={stateInput}
                          onChangeText={setStateInput}
                          placeholder="State"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>
                    </View>

                    <Text style={styles.fieldLabel}>Pincode</Text>
                    <TextInput
                      style={styles.input}
                      value={pincodeInput}
                      onChangeText={setPincodeInput}
                      keyboardType="number-pad"
                      maxLength={6}
                      placeholder="6-digit Pincode"
                      placeholderTextColor="#94A3B8"
                    />

                    <View style={styles.twoCol}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>Vehicle Type</Text>
                        <TouchableOpacity
                          activeOpacity={0.75}
                          onPress={() => setShowVehiclePicker((p) => !p)}
                          style={[styles.input, styles.selectInput]}
                        >
                          <Text
                            style={[
                              styles.selectText,
                              !vehicleTypeInput && { color: '#94A3B8' },
                            ]}
                            numberOfLines={1}
                          >
                            {vehicleTypeInput || 'Select vehicle'}
                          </Text>
                          <Ionicons name="chevron-down" size={16} color={COLORS.textMuted} />
                        </TouchableOpacity>
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>Vehicle Number</Text>
                        <TextInput
                          style={styles.input}
                          value={vehicleNumberInput}
                          onChangeText={setVehicleNumberInput}
                          autoCapitalize="characters"
                          placeholder="BR-01-XX-0000"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>
                    </View>

                    {showVehiclePicker && (
                      <View style={styles.vehicleChipsWrap}>
                        {VEHICLE_TYPES.map((vt) => (
                          <TouchableOpacity
                            key={vt}
                            onPress={() => {
                              setVehicleTypeInput(vt);
                              setShowVehiclePicker(false);
                            }}
                            style={[
                              styles.vehicleChip,
                              vehicleTypeInput === vt && styles.vehicleChipActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.vehicleChipText,
                                vehicleTypeInput === vt && { color: '#FFFFFF' },
                              ]}
                            >
                              {vt}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}

                    <TouchableOpacity
                      activeOpacity={0.85}
                      disabled={savingProfile}
                      onPress={handleSaveProfile}
                      style={[styles.saveDarkBtn, savingProfile && { opacity: 0.7 }]}
                    >
                      {savingProfile ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <Text style={styles.saveDarkBtnText}>Save & Lock Profile Details</Text>
                      )}
                    </TouchableOpacity>
                  </>
                )}
              </View>

              {/* ==================== 3. VERIFICATION DOCUMENTS ==================== */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Verification Documents</Text>
                <Text style={styles.cardSubDesc}>
                  Upload your Aadhaar Card, Driving License, and Vehicle RC. Approved documents are locked permanently.
                </Text>

                <View style={styles.docsList}>
                  {DOC_TYPES.map((docDef) => {
                    const found = documents.find(
                      (d) => String(d.document_type || '').toLowerCase() === docDef.key
                    );
                    const status = String(found?.status || 'NOT UPLOADED').toUpperCase();
                    const isApproved = status === 'APPROVED';
                    const isPending = status === 'PENDING';
                    const statusColor = isApproved
                      ? COLORS.emerald
                      : isPending
                        ? COLORS.amber
                        : status === 'REJECTED'
                          ? COLORS.danger
                          : COLORS.textMuted;

                    return (
                      <View key={docDef.key} style={styles.docCard}>
                        <View style={styles.docHeaderRow}>
                          <View style={styles.docTitleWrap}>
                            <Ionicons name={docDef.icon} size={15} color={COLORS.textPrimary} />
                            <Text style={styles.docTitle}>{docDef.label}</Text>
                          </View>
                          <Text style={[styles.docStatusText, { color: statusColor }]}>
                            {status}
                          </Text>
                        </View>

                        {found && status !== 'REJECTED' ? (
                          <View style={styles.docMetaBody}>
                            <TouchableOpacity
                              disabled={!found.file_url}
                              onPress={() => {
                                if (found.file_url) Linking.openURL(found.file_url).catch(() => {});
                              }}
                            >
                              <Text style={styles.docFileLine} numberOfLines={1}>
                                File:{' '}
                                <Text style={styles.docFileLink}>
                                  {found.file_name || `${docDef.key}_document`}
                                </Text>
                              </Text>
                            </TouchableOpacity>
                            <View style={styles.docLockRow}>
                              <Ionicons
                                name={isApproved ? 'lock-closed-outline' : 'time-outline'}
                                size={12}
                                color={COLORS.textMuted}
                              />
                              <Text style={styles.docLockText}>
                                {isApproved
                                  ? 'Approved and locked permanently'
                                  : 'Submitted • awaiting admin review'}
                              </Text>
                            </View>
                          </View>
                        ) : (
                          <View style={styles.docMetaBody}>
                            {found && status === 'REJECTED' && found.rejection_reason ? (
                              <Text style={{ fontSize: 11.5, color: COLORS.danger, fontWeight: '600', marginBottom: 4 }}>
                                Reason: {found.rejection_reason}
                              </Text>
                            ) : null}
                            <TouchableOpacity
                              activeOpacity={0.75}
                              style={styles.uploadDocBtn}
                              onPress={() => openDocUpload(docDef.key)}
                            >
                              <Ionicons name="cloud-upload-outline" size={16} color={COLORS.indigo} />
                              <Text style={styles.uploadDocText}>
                                {status === 'REJECTED' ? 'Re-upload Document' : 'Upload Document'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* ==================== 4. BANK ACCOUNT DETAILS ==================== */}
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.bankTitleRow}>
                    <Ionicons name="business-outline" size={18} color={COLORS.emerald} />
                    <Text style={styles.cardTitle}>Bank Account Details</Text>
                  </View>
                </View>

                {approvedBank && (
                  <View style={styles.bankBannerApproved}>
                    <Ionicons name="checkmark-circle" size={16} color={COLORS.emerald} />
                    <Text style={styles.bankBannerApprovedText}>
                      Your bank account has been approved by the Admin. To change your bank details, please submit a new bank account update request for approval.
                    </Text>
                  </View>
                )}

                {!approvedBank && pendingBank && (
                  <View style={styles.bankBannerPending}>
                    <Ionicons name="time" size={16} color={COLORS.amber} />
                    <Text style={styles.bankBannerPendingText}>
                      Your bank account update request is currently pending Admin approval.
                    </Text>
                  </View>
                )}

                {displayedBank ? (
                  <View style={styles.bankGrid}>
                    <View style={styles.bankField}>
                      <Text style={styles.bankFieldLbl}>ACCOUNT HOLDER</Text>
                      <Text style={styles.bankFieldVal}>{displayedBank.account_holder_name || '—'}</Text>
                    </View>
                    <View style={styles.bankField}>
                      <Text style={styles.bankFieldLbl}>BANK NAME</Text>
                      <Text style={styles.bankFieldVal}>{displayedBank.bank_name || '—'}</Text>
                    </View>
                    <View style={styles.bankField}>
                      <Text style={styles.bankFieldLbl}>ACCOUNT NUMBER</Text>
                      <Text style={styles.bankFieldVal}>
                        {maskAccountNumber(displayedBank.account_number)}
                      </Text>
                    </View>
                    <View style={styles.bankField}>
                      <Text style={styles.bankFieldLbl}>IFSC CODE</Text>
                      <Text style={styles.bankFieldVal}>{displayedBank.ifsc_code || '—'}</Text>
                    </View>
                    <View style={styles.bankField}>
                      <Text style={styles.bankFieldLbl}>BRANCH NAME</Text>
                      <Text style={styles.bankFieldVal}>{displayedBank.branch_name || '—'}</Text>
                    </View>
                    <View style={styles.bankField}>
                      <Text style={styles.bankFieldLbl}>UPI ID</Text>
                      <Text style={styles.bankFieldVal}>{displayedBank.upi_id || '—'}</Text>
                    </View>
                  </View>
                ) : (
                  <Text style={styles.emptyBankText}>
                    No bank account added yet. Add your payout account details below.
                  </Text>
                )}

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.bankUpdateBtn}
                  onPress={openBankModal}
                >
                  <Ionicons name="sync-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.bankUpdateBtnText}>
                    {displayedBank ? 'Request Bank Account Update' : 'Add Bank Account Details'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* ==================== 5. INCENTIVE BONUS STRUCTURE ==================== */}
              <View style={styles.incentiveCard}>
                <View style={styles.incentiveTop}>
                  <View style={styles.trophyCircle}>
                    <Ionicons name="trophy" size={18} color="#B45309" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.incentiveTitle}>Bonus Incentive Structure</Text>
                    <Text style={styles.incentiveSub}>Extra rewards on every 5 deliveries</Text>
                  </View>
                </View>

                <Text style={styles.incentiveDesc}>
                  For every <Text style={styles.boldAmber}>5 successful deliveries</Text> completed within the shift window, an additional bonus of{' '}
                  <Text style={styles.boldGreen}>₹50</Text> is credited to your payout.
                </Text>

                <View style={styles.tierRow}>
                  {[
                    { orders: '5 Orders', bonus: '+₹50' },
                    { orders: '10 Orders', bonus: '+₹100' },
                    { orders: '15 Orders', bonus: '+₹150' },
                  ].map((tier) => (
                    <View key={tier.orders} style={styles.tierBox}>
                      <Text style={styles.tierOrders}>{tier.orders}</Text>
                      <Text style={styles.tierBonus}>{tier.bonus}</Text>
                    </View>
                  ))}
                </View>
              </View>

              {/* ==================== 6. SIGN OUT ==================== */}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={handleLogoutConfirm}
                style={styles.logoutBtn}
              >
                <Ionicons name="log-out-outline" size={18} color={COLORS.danger} />
                <Text style={styles.logoutBtnText}>Sign Out of Delivery Portal</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>

      {/* ==================== ENTER NEW PHONE MODAL (TRIGGERS EMAIL OTP) ==================== */}
      <Modal
        visible={phoneEditModal}
        transparent
        animationType="slide"
        onRequestClose={() => setPhoneEditModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Change Phone Number</Text>
                <Text style={styles.livePhotoSub}>
                  We will send a 6-digit OTP to {email} to verify this change
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setPhoneEditModal(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={18} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>New Phone Number *</Text>
            <TextInput
              style={styles.input}
              value={phoneInput}
              onChangeText={setPhoneInput}
              keyboardType="phone-pad"
              placeholder="Enter new 10-digit phone number"
              placeholderTextColor="#94A3B8"
              autoFocus
            />

            <View style={styles.twoCol}>
              <TouchableOpacity
                style={styles.cancelModalBtn}
                onPress={() => setPhoneEditModal(false)}
              >
                <Text style={styles.cancelModalBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryModalBtn, { flex: 1.7 }]}
                onPress={() => {
                  const nextPhone = phoneInput.trim();
                  if (!nextPhone || !/^\+?\d{8,15}$/.test(nextPhone)) {
                    Alert.alert('Invalid Phone', 'Please enter a valid 8–15 digit phone number.');
                    return;
                  }
                  if (nextPhone === savedPhone) {
                    Alert.alert('No Change', 'Please enter a different phone number.');
                    return;
                  }
                  setPhoneEditModal(false);
                  setTimeout(() => {
                    triggerPhoneChangeOtp();
                  }, 180);
                }}
              >
                <Ionicons name="paper-plane-outline" size={16} color="#FFFFFF" />
                <Text style={styles.primaryModalBtnText}>Send Email OTP</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ==================== PHONE CHANGE 6-DIGIT EMAIL OTP MODAL ==================== */}
      <Modal
        visible={phoneOtpModal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!phoneOtpBusy) setPhoneOtpModal(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Verify Phone Change</Text>
                <Text style={styles.livePhotoSub}>
                  Enter the 6-digit OTP sent to {phoneMaskedEmail || email}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  if (!phoneOtpBusy) setPhoneOtpModal(false);
                }}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={18} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.phoneChangeSummary}>
              <Text style={styles.phoneSummaryLbl}>NEW PHONE NUMBER</Text>
              <Text style={styles.phoneSummaryVal}>{phoneInput.trim()}</Text>
            </View>

            {phoneFallbackOtp && (
              <View style={styles.phoneFallbackBox}>
                <Text style={styles.phoneFallbackLbl}>FALLBACK OTP CODE</Text>
                <Text style={styles.phoneFallbackVal}>{phoneFallbackOtp}</Text>
              </View>
            )}

            {phoneOtpError && (
              <View style={styles.phoneOtpErrBox}>
                <Ionicons name="alert-circle" size={15} color={COLORS.danger} />
                <Text style={styles.phoneOtpErrTxt}>{phoneOtpError}</Text>
              </View>
            )}

            <View style={styles.phonePinRow}>
              {phoneOtpDigits.map((d, idx) => (
                <TextInput
                  key={idx}
                  ref={(r) => {
                    phoneOtpRefs.current[idx] = r;
                  }}
                  value={d}
                  onChangeText={(val) => handlePhoneOtpChange(val, idx)}
                  onFocus={() => setPhoneFocusedIdx(idx)}
                  keyboardType="number-pad"
                  maxLength={1}
                  selectTextOnFocus
                  style={[
                    styles.phonePinBox,
                    d ? styles.phonePinFilled : null,
                    phoneFocusedIdx === idx ? styles.phonePinActive : null,
                  ]}
                />
              ))}
            </View>

            <View style={styles.phoneResendRow}>
              {phoneOtpTimer > 0 ? (
                <Text style={styles.phoneResendMuted}>
                  Resend OTP in <Text style={{ color: COLORS.brand, fontWeight: '800' }}>{phoneOtpTimer}s</Text>
                </Text>
              ) : (
                <TouchableOpacity onPress={triggerPhoneChangeOtp} disabled={phoneOtpBusy}>
                  <Text style={styles.phoneResendLink}>Resend 6-Digit OTP</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.twoCol}>
              <TouchableOpacity
                style={styles.cancelModalBtn}
                disabled={phoneOtpBusy}
                onPress={() => setPhoneOtpModal(false)}
              >
                <Text style={styles.cancelModalBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryModalBtn, { flex: 1.7, backgroundColor: COLORS.emerald }]}
                onPress={handleVerifyPhoneOtp}
                disabled={phoneOtpBusy || phoneOtpDigits.join('').length !== 6}
              >
                {phoneOtpBusy ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Ionicons name="checkmark-done" size={17} color="#FFFFFF" />
                    <Text style={styles.primaryModalBtnText}>Verify & Update</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ==================== LIVE PROFILE PHOTO MODAL (CAMERA ONLY) ==================== */}
      <Modal
        visible={photoModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!uploadingProfilePhoto) setPhotoModalOpen(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Live Profile Photo</Text>
                <Text style={styles.livePhotoSub}>
                  Capture a clear HD selfie (gallery uploads disabled for security)
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  if (!uploadingProfilePhoto) setPhotoModalOpen(false);
                }}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={18} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.profileCamBox}>
              {profileCapture?.uri ? (
                <Image
                  source={{ uri: profileCapture.uri }}
                  style={StyleSheet.absoluteFillObject}
                  resizeMode="cover"
                />
              ) : (
                <CameraView
                  ref={profileCameraRef}
                  style={StyleSheet.absoluteFillObject}
                  facing={profileCameraFacing}
                  mode="picture"
                />
              )}

              <View style={styles.camOverlay} pointerEvents="box-none">
                <View style={styles.camTopRow}>
                  <View style={styles.camLivePill}>
                    <View
                      style={[
                        styles.camLiveDot,
                        { backgroundColor: profileCapture ? '#10B981' : '#EF4444' },
                      ]}
                    />
                    <Text style={styles.camLiveText}>
                      {profileCapture ? 'HD SELFIE READY' : 'LIVE CAMERA ONLY'}
                    </Text>
                  </View>

                  {!profileCapture && (
                    <TouchableOpacity
                      style={styles.camFlipBtn}
                      onPress={() =>
                        setProfileCameraFacing((p) => (p === 'front' ? 'back' : 'front'))
                      }
                    >
                      <Ionicons name="camera-reverse-outline" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                  )}
                </View>

                {!profileCapture && (
                  <View style={styles.profileOvalGuide} pointerEvents="none" />
                )}

                <View style={styles.camHintPill}>
                  <Text style={styles.camHintText}>
                    {profileCapture
                      ? 'Confirm to save this photo to your profile'
                      : 'Keep your face centered with good lighting'}
                  </Text>
                </View>
              </View>
            </View>

            {!profileCapture ? (
              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.primaryModalBtn}
                onPress={handleCaptureProfilePhoto}
              >
                <Ionicons name="camera" size={19} color="#FFFFFF" />
                <Text style={styles.primaryModalBtnText}>Capture Live HD Photo</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.twoCol}>
                <TouchableOpacity
                  style={styles.cancelModalBtn}
                  disabled={uploadingProfilePhoto}
                  onPress={() => setProfileCapture(null)}
                >
                  <Text style={styles.cancelModalBtnText}>Retake</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.primaryModalBtn,
                    { flex: 1.7, backgroundColor: COLORS.emerald },
                  ]}
                  onPress={handleSaveProfilePhoto}
                  disabled={uploadingProfilePhoto}
                >
                  {uploadingProfilePhoto ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                      <Text style={styles.primaryModalBtnText}>Save Profile Photo</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* ==================== DOCUMENT CAMERA UPLOAD MODAL ==================== */}
      <Modal
        visible={docModalType !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setDocModalType(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Capture {docModalType?.replace('_', ' ').toUpperCase()}
              </Text>
              <TouchableOpacity onPress={() => setDocModalType(null)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={18} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.docCamBox}>
              {docCapture?.uri ? (
                <Image source={{ uri: docCapture.uri }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
              ) : (
                <CameraView
                  ref={cameraRef}
                  style={StyleSheet.absoluteFillObject}
                  facing="back"
                  mode="picture"
                />
              )}
            </View>

            {!docCapture ? (
              <TouchableOpacity style={styles.primaryModalBtn} onPress={handleCaptureDoc}>
                <Ionicons name="camera" size={18} color="#FFFFFF" />
                <Text style={styles.primaryModalBtnText}>Capture Clear Photo</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.twoCol}>
                <TouchableOpacity
                  style={styles.cancelModalBtn}
                  onPress={() => setDocCapture(null)}
                >
                  <Text style={styles.cancelModalBtnText}>Retake</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryModalBtn, { flex: 1.5, backgroundColor: COLORS.emerald }]}
                  onPress={handleUploadCapturedDoc}
                  disabled={uploadingDoc}
                >
                  {uploadingDoc ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Ionicons name="cloud-upload" size={17} color="#FFFFFF" />
                      <Text style={styles.primaryModalBtnText}>Submit Document</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* ==================== BANK UPDATE REQUEST MODAL ==================== */}
      <Modal
        visible={bankModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setBankModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Bank Account Update Request</Text>
              <TouchableOpacity
                onPress={() => setBankModalVisible(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={18} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.fieldLabel}>Account Holder Name *</Text>
              <TextInput
                style={styles.input}
                value={bankHolder}
                onChangeText={setBankHolder}
                placeholder="Full name as on bank passbook"
                placeholderTextColor="#94A3B8"
              />

              <Text style={styles.fieldLabel}>Account Number *</Text>
              <TextInput
                style={styles.input}
                value={bankAccountNo}
                onChangeText={setBankAccountNo}
                keyboardType="number-pad"
                placeholder="Enter full account number"
                placeholderTextColor="#94A3B8"
              />

              <Text style={styles.fieldLabel}>IFSC Code *</Text>
              <View style={styles.ifscRow}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  value={bankIfsc}
                  onChangeText={(v) => {
                    setBankIfsc(v.toUpperCase());
                    setIfscVerified(false);
                  }}
                  autoCapitalize="characters"
                  maxLength={11}
                  placeholder="e.g. BARB0GULZAR"
                  placeholderTextColor="#94A3B8"
                />
                <TouchableOpacity
                  style={[
                    styles.verifyIfscBtn,
                    ifscVerified && { backgroundColor: COLORS.emerald },
                  ]}
                  onPress={handleVerifyIfsc}
                  disabled={verifyingIfsc}
                >
                  {verifyingIfsc ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.verifyIfscText}>
                      {ifscVerified ? 'Verified ✓' : 'Verify'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>

              <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Bank Name *</Text>
              <TextInput
                style={styles.input}
                value={bankName}
                onChangeText={setBankName}
                placeholder="Auto-filled on IFSC verify"
                placeholderTextColor="#94A3B8"
              />

              <Text style={styles.fieldLabel}>Branch Name</Text>
              <TextInput
                style={styles.input}
                value={bankBranch}
                onChangeText={setBankBranch}
                placeholder="Auto-filled on IFSC verify"
                placeholderTextColor="#94A3B8"
              />

              <Text style={styles.fieldLabel}>UPI ID (Optional)</Text>
              <TextInput
                style={styles.input}
                value={bankUpi}
                onChangeText={setBankUpi}
                autoCapitalize="none"
                placeholder="example@upi"
                placeholderTextColor="#94A3B8"
              />
            </ScrollView>

            <View style={[styles.twoCol, { marginTop: 12 }]}>
              <TouchableOpacity
                style={styles.cancelModalBtn}
                onPress={() => setBankModalVisible(false)}
              >
                <Text style={styles.cancelModalBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryModalBtn, { flex: 1.8 }]}
                onPress={handleSubmitBank}
                disabled={submittingBank}
              >
                {submittingBank ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.primaryModalBtnText}>Submit Request</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 112,
  },
  heroPanel: {
    backgroundColor: COLORS.heroBg,
    marginHorizontal: 14,
    marginTop: 10,
    padding: 18,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#F3E5D8',
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 3,
  },
  heroSettingsBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  avatarWrapper: {
    position: 'relative',
    marginBottom: 10,
  },
  avatarRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2.5,
    borderColor: '#FECDD3',
    padding: 3,
    backgroundColor: '#FFFFFF',
    shadowColor: COLORS.brand,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 4,
  },
  avatar: {
    flex: 1,
    borderRadius: 44,
    backgroundColor: COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontSize: 34,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#10B981',
    borderWidth: 2.5,
    borderColor: COLORS.heroBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBadge: {
    backgroundColor: COLORS.primary,
  },
  updatePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    width: '100%',
    backgroundColor: COLORS.primarySoft,
    borderRadius: 11,
    paddingVertical: 8,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  updatePhotoBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },
  metaItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  livePhotoSub: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    marginTop: 2,
    fontWeight: '500',
  },
  profileCamBox: {
    height: 360,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    marginBottom: 14,
    position: 'relative',
  },
  camOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
  },
  camTopRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  camLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  camLiveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  camLiveText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  camFlipBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(15, 23, 42, 0.68)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileOvalGuide: {
    width: 196,
    height: 236,
    borderRadius: 110,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.9)',
    borderStyle: 'dashed',
  },
  camHintPill: {
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  camHintText: {
    color: '#F8FAFC',
    fontSize: 11.5,
    fontWeight: '700',
  },
  heroName: {
    fontSize: 21,
    fontWeight: '900',
    color: COLORS.textPrimary,
  },
  heroId: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
    marginTop: 2,
  },
  statusPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  verificationText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  activeBadge: {
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 10,
  },
  activeBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  lockedPhotoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingVertical: 7,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  lockedPhotoText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  accountMetaBox: {
    width: '100%',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1E8DF',
    gap: 4,
  },
  metaLine: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
  },
  metaKey: {
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  metaVal: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  heroStatsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F3EAE2',
    paddingVertical: 11,
    marginTop: 14,
  },
  heroStatItem: {
    flex: 1,
    alignItems: 'center',
  },
  heroStatVal: {
    fontSize: 16.5,
    fontWeight: '900',
    color: COLORS.textPrimary,
  },
  heroStatLbl: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginTop: 1,
  },
  heroStatDivider: {
    width: 1,
    height: 26,
    backgroundColor: '#F1E8DF',
  },
  bodyPad: {
    paddingHorizontal: 14,
    paddingTop: 14,
  },
  quickActionsStrip: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  quickTile: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickTileIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTileLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  loadingCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  loadingTxt: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  cardSubDesc: {
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 17,
    marginTop: 4,
    marginBottom: 12,
  },
  lockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
  },
  lockBadgeOn: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  lockBadgeOff: {
    backgroundColor: COLORS.primarySoft,
    borderColor: '#BFDBFE',
  },
  lockBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 5,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: 10,
  },
  inputLocked: {
    backgroundColor: '#F8FAFC',
    color: COLORS.textMuted,
    borderColor: '#E2E8F0',
  },
  selectInput: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
    flex: 1,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  vehicleChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 10,
  },
  vehicleChip: {
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  vehicleChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  vehicleChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  saveDarkBtn: {
    backgroundColor: '#0F172A',
    borderRadius: 13,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  saveDarkBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  detailRowsWrap: {
    gap: 2,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  detailIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  detailValue: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 1,
  },
  inlineEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 9,
  },
  inlineEditText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.primary,
  },
  detailGrid2: {
    flexDirection: 'row',
    gap: 9,
    paddingVertical: 6,
  },
  detailColBox: {
    flex: 1,
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: 11,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  detailColLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
  },
  detailColVal: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  vehiclePlatePill: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 7,
    paddingVertical: 2,
    paddingHorizontal: 8,
    marginTop: 2,
  },
  vehiclePlateText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#92400E',
    letterSpacing: 0.5,
  },
  phoneOnlyHint: {
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 15,
    fontWeight: '500',
  },
  phoneChangeSummary: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 11,
    alignItems: 'center',
    marginBottom: 12,
  },
  phoneSummaryLbl: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.6,
  },
  phoneSummaryVal: {
    fontSize: 16,
    fontWeight: '900',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  phoneFallbackBox: {
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    paddingVertical: 7,
    alignItems: 'center',
    marginBottom: 10,
  },
  phoneFallbackLbl: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#92400E',
    letterSpacing: 0.5,
  },
  phoneFallbackVal: {
    fontSize: 21,
    fontWeight: '900',
    color: '#B45309',
    letterSpacing: 6,
  },
  phoneOtpErrBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 9,
    marginBottom: 10,
  },
  phoneOtpErrTxt: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  phonePinRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 7,
    marginBottom: 10,
  },
  phonePinBox: {
    flex: 1,
    height: 50,
    borderRadius: 12,
    borderWidth: 1.8,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  phonePinActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  phonePinFilled: {
    borderColor: COLORS.emerald,
    backgroundColor: COLORS.emeraldSoft,
    color: '#065F46',
  },
  phoneResendRow: {
    alignItems: 'center',
    marginBottom: 12,
  },
  phoneResendMuted: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  phoneResendLink: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.primary,
  },
  // ==================== DOCUMENTS ====================
  docsList: {
    gap: 10,
  },
  docCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 13,
    backgroundColor: COLORS.surfaceSubtle,
  },
  docHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  docTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  docTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: 0.3,
  },
  docStatusText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  docMetaBody: {
    gap: 5,
  },
  docFileLine: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  docFileLink: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  docLockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  docLockText: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  uploadDocBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.2,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 11,
    backgroundColor: '#FFFFFF',
  },
  uploadDocText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.indigo,
  },
  // ==================== BANK ====================
  bankTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  bankBannerApproved: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  bankBannerApprovedText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#065F46',
    lineHeight: 16,
  },
  bankBannerPending: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  bankBannerPendingText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#92400E',
    lineHeight: 16,
  },
  bankGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  bankField: {
    width: '48%',
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: 10,
    padding: 9,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  bankFieldLbl: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  bankFieldVal: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  emptyBankText: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    marginBottom: 12,
  },
  bankUpdateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#D97706',
    borderRadius: 12,
    paddingVertical: 12,
  },
  bankUpdateBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  // ==================== INCENTIVE ====================
  incentiveCard: {
    backgroundColor: '#FFF7ED',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.2,
    borderColor: '#FDBA74',
    marginBottom: 14,
  },
  incentiveTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  trophyCircle: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  incentiveTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#9A3412',
  },
  incentiveSub: {
    fontSize: 11.5,
    color: '#9A3412',
  },
  incentiveDesc: {
    fontSize: 12.5,
    color: '#78350F',
    lineHeight: 18,
  },
  boldAmber: {
    fontWeight: '900',
    color: '#B45309',
  },
  boldGreen: {
    fontWeight: '900',
    color: COLORS.emerald,
  },
  tierRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  tierBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  tierOrders: {
    fontSize: 11,
    fontWeight: '700',
    color: '#78350F',
  },
  tierBonus: {
    fontSize: 15,
    fontWeight: '900',
    color: COLORS.emerald,
    marginTop: 2,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerSoft,
    borderColor: '#FECACA',
    borderWidth: 1.2,
    paddingVertical: 14,
    borderRadius: 16,
  },
  logoutBtnText: {
    color: COLORS.danger,
    fontSize: 14,
    fontWeight: '800',
  },
  // ==================== MODALS ====================
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFDFB',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 18,
    paddingBottom: Platform.OS === 'ios' ? 28 : 18,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: COLORS.textPrimary,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  docCamBox: {
    height: 280,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    marginBottom: 14,
  },
  primaryModalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    borderRadius: 13,
    paddingVertical: 14,
  },
  primaryModalBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  cancelModalBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  cancelModalBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  ifscRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  verifyIfscBtn: {
    backgroundColor: COLORS.indigo,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyIfscText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
});
