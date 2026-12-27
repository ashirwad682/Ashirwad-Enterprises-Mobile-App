import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
  Modal,
  Animated,
  Dimensions,
  Linking,
  Platform,
  BackHandler,
  RefreshControl,
  Share,
  KeyboardAvoidingView,
  Keyboard,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import { jsPDF } from 'jspdf';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadCard } from '@ashirwad/ui';
import { userApi, bankAccountsApi, premiumApi, addressesApi, documentsApi, notificationsApi, UserDocument, persistentCache } from '@ashirwad/api';
import { cleanCustomerName, isCustomerPremium, formatDate } from '@ashirwad/utils';
import { AshirwadEmailSupportModal } from '../components/AshirwadEmailSupportModal';
import { AshirwadRazorpayModal, RazorpayModalOptions, RazorpayPaymentSuccessData } from '../components/AshirwadRazorpayModal';
import { BlurredAmbientBackground } from '../components/BlurredAmbientBackground';
import { OutlineBellIcon } from '../components/OutlineBellIcon';
import {
  AddressPinPickerModal,
  AddressPinStatusCard,
  ConfirmedPinResult,
} from '../components/AddressPinPickerModal';
import {
  requestStrictDeviceGpsLocation,
  extractCleanPincode,
} from '../services/liveLocationService';

function getImagePicker(): any {
  try {
    return require('expo-image-picker');
  } catch (err) {
    console.warn('ImagePicker not available in current native build:', err);
    return null;
  }
}

export const ProfileScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme, isDark } = useTheme();
  const { user, logout, updateUser } = useAuth();

  // Consistent Active User ID in Supabase PostgreSQL (UUID)
  const activeUserId = user?.id || '';

  // Basic User Info from Database
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(
    user?.profile_photo_url || null
  );
  const initialName = user?.full_name
    ? cleanCustomerName(user.full_name)
    : user?.email
    ? user.email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    : '';

  const [fullName, setFullName] = useState(initialName);
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [memberSince, setMemberSince] = useState(
    user?.created_at
      ? new Date(user.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
      : '1 January 2026'
  );
  const [accountUid, setAccountUid] = useState(
    user?.id ? 'PEP-USR-' + user.id.replace(/-/g, '').slice(0, 8).toUpperCase() : ''
  );
  const [lastUpdated, setLastUpdated] = useState(
    (user as any)?.updated_at
      ? new Date((user as any).updated_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
      : 'Recently'
  );
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Edit Profile Details Modal State
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [tempFullName, setTempFullName] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Premium & Verification State
  const [isPremium, setIsPremium] = useState(isCustomerPremium(user));
  const [isVerified, setIsVerified] = useState(Boolean(user?.is_verified ?? user?.can_order ?? false));
  const [upgrading, setUpgrading] = useState(false);
  const [subscriptionHistory, setSubscriptionHistory] = useState<any[]>([]);
  const [showRazorpayModal, setShowRazorpayModal] = useState(false);
  const [razorpayOptions, setRazorpayOptions] = useState<RazorpayModalOptions | null>(null);
  const [razorpayOrder, setRazorpayOrder] = useState<any>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [upiIdInput, setUpiIdInput] = useState('');
  const [processingPayment, setProcessingPayment] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successData, setSuccessData] = useState<any>(null);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  useEffect(() => {
    let isMounted = true;
    const uid = user?.id;
    if (!uid) {
      setUnreadCount(0);
      return;
    }
    notificationsApi
      .getNotifications(uid)
      .then((data: any) => {
        if (!isMounted) return;
        const list = Array.isArray(data) ? data : data?.notifications || [];
        const unread = list.filter((n: any) => !n.is_read).length;
        setUnreadCount(unread);
      })
      .catch(() => {});

    const unsub = notificationsApi.subscribeChanges((changedUid, list) => {
      if (isMounted && changedUid === uid && Array.isArray(list)) {
        setUnreadCount(list.filter((n: any) => !n.is_read).length);
      }
    });

    return () => {
      isMounted = false;
      unsub();
    };
  }, [user?.id]);

  // Synchronize all profile fields when user loads or updates in AuthContext
  useEffect(() => {
    if (!user) return;

    if (user.full_name && user.full_name !== 'Valued Customer') {
      setFullName(cleanCustomerName(user.full_name));
    } else if (user.full_name) {
      setFullName(user.full_name);
    } else if (user.email) {
      const emailPrefix = user.email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      setFullName(emailPrefix);
    }

    if (user.email) {
      setEmail(user.email);
    }

    if (user.phone) {
      let rawPhone = user.phone;
      if (rawPhone.startsWith('+91') && !rawPhone.includes(' ') && rawPhone.length >= 13) {
        rawPhone = `+91 ${rawPhone.slice(3, 8)} ${rawPhone.slice(8)}`;
      }
      setPhone(rawPhone);
    }

    if (user.profile_photo_url !== undefined) {
      setProfilePhotoUrl(user.profile_photo_url || null);
    }

    if (user.created_at) {
      const cd = new Date(user.created_at);
      setMemberSince(cd.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }));
    }

    if (user.id) {
      setAccountUid('PEP-USR-' + user.id.replace(/-/g, '').slice(0, 8).toUpperCase());
    }

    if ((user as any).updated_at) {
      const d = new Date((user as any).updated_at);
      setLastUpdated(
        d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) +
          ', ' +
          d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      );
    }

    setIsPremium(isCustomerPremium(user));
    setIsVerified(Boolean(user.is_verified ?? user.can_order ?? false));
  }, [user]);

  // Document Verification State (from Database)
  const [documents, setDocuments] = useState<UserDocument[]>([]);
  const [showDocUploadModal, setShowDocUploadModal] = useState(false);
  const [selectedDocType, setSelectedDocType] = useState<'aadhaar' | 'pan' | 'gst_certificate'>('pan');
  const [uploadDocFileName, setUploadDocFileName] = useState('');
  const [uploadDocNumber, setUploadDocNumber] = useState('');
  const [uploadDocMime, setUploadDocMime] = useState<'application/pdf' | 'image/jpeg'>('application/pdf');
  const [uploadDocUri, setUploadDocUri] = useState<string | null>(null);
  const [uploadDocBase64, setUploadDocBase64] = useState<string | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [showAvatarPreview, setShowAvatarPreview] = useState(false);
  const [showEmailSupportModal, setShowEmailSupportModal] = useState(false);

  // Document Viewer Modal State
  const [showDocViewerModal, setShowDocViewerModal] = useState(false);
  const [selectedViewerDoc, setSelectedViewerDoc] = useState<{
    doc: UserDocument;
    title: string;
    icon: string;
    url: string | null;
  } | null>(null);
  const [loadingDocUrl, setLoadingDocUrl] = useState(false);

  // Bank Account State (Directly connected to Supabase bank_accounts)
  const [bankAccountId, setBankAccountId] = useState<string | null>(null);
  const [accountHolderName, setAccountHolderName] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [branchName, setBranchName] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
  const [upiId, setUpiId] = useState('');
  const [verifyingIfsc, setVerifyingIfsc] = useState(false);
  const [ifscVerified, setIfscVerified] = useState(false);
  const [ifscError, setIfscError] = useState('');
  const [savingBank, setSavingBank] = useState(false);
  const [bankSaved, setBankSaved] = useState(false);
  const [bankStatus, setBankStatus] = useState<'approved' | 'pending' | 'rejected' | 'none'>('none');
  const [bankRejectionReason, setBankRejectionReason] = useState('');
  const [showAccountNumber, setShowAccountNumber] = useState(false);
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Addresses State (Directly connected to Supabase addresses)
  const [addresses, setAddresses] = useState<any[]>(() => {
    return (user?.id ? persistentCache.getSync<any[]>(persistentCache.getUserKey(user.id, 'addresses')) : null) || [];
  });
  const [showAddAddressModal, setShowAddAddressModal] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [newStreet, setNewStreet] = useState('');
  const [newCity, setNewCity] = useState('Patna');
  const [newState, setNewState] = useState('Bihar');
  const [newPincode, setNewPincode] = useState('800001');
  const [newLatitude, setNewLatitude] = useState<number | null>(null);
  const [newLongitude, setNewLongitude] = useState<number | null>(null);
  const [newLocationSource, setNewLocationSource] = useState<'gps_pin' | 'manual_pin' | null>(null);
  const [pinPickerVisible, setPinPickerVisible] = useState(false);
  const [pinGpsStatus, setPinGpsStatus] = useState<'idle' | 'locating' | 'granted' | 'denied' | 'unavailable'>('idle');
  const [pinGpsError, setPinGpsError] = useState<string | null>(null);
  const [savingAddress, setSavingAddress] = useState(false);

  // Phone Edit Modal
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [tempPhone, setTempPhone] = useState('');

  // Scroll ref
  const scrollViewRef = useRef<any>(null);
  const addrModalScrollRef = useRef<ScrollView>(null);
  const addrCityInputRef = useRef<TextInput>(null);
  const addrStateInputRef = useRef<TextInput>(null);
  const addrPinInputRef = useRef<TextInput>(null);
  const [isAddrKeyboardVisible, setIsAddrKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(showEv, () => setIsAddrKeyboardVisible(true));
    const s2 = Keyboard.addListener(hideEv, () => setIsAddrKeyboardVisible(false));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

  // Animation
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    scrollViewRef.current?.scrollTo({ y: 0, animated: false });
  }, []);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 1500, useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0, duration: 1500, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  // Hardware and navigation back press handling for open modal dialogs
  useEffect(() => {
    const onBackPress = () => {
      if (showAvatarPreview) {
        setShowAvatarPreview(false);
        return true;
      }
      if (showDocViewerModal) {
        setShowDocViewerModal(false);
        return true;
      }
      if (showDocUploadModal) {
        setShowDocUploadModal(false);
        return true;
      }
      if (showAddAddressModal) {
        setShowAddAddressModal(false);
        return true;
      }
      if (showEditProfileModal || showPhoneModal) {
        setShowEditProfileModal(false);
        setShowPhoneModal(false);
        return true;
      }
      if (showSuccessModal) {
        setShowSuccessModal(false);
        return true;
      }
      return false;
    };

    let unregisterNav: (() => void) | undefined;
    if (navigation?.registerBackHandler) {
      unregisterNav = navigation.registerBackHandler(onBackPress);
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => {
      unregisterNav?.();
      sub.remove();
    };
  }, [
    navigation,
    showAvatarPreview,
    showDocViewerModal,
    showDocUploadModal,
    showAddAddressModal,
    showEditProfileModal,
    showPhoneModal,
    showSuccessModal,
  ]);

  // Load User Profile, Bank Accounts, Addresses, and Subscription Status from Supabase Database
  const loadProfileData = async () => {
    setLoading(true);
    try {
      // 1. Profile: Fetch from real database by activeUserId or target email
      const targetEmail = user?.email || undefined;
      if (!activeUserId && !targetEmail) {
        setLoading(false);
        return;
      }
      const profile = await userApi.getProfile(activeUserId, targetEmail);
      const isProfileValid = Boolean(
        profile &&
        profile.id &&
        (profile.email || profile.full_name) &&
        !('error' in (profile as any))
      );

      const effectiveUser = isProfileValid ? { ...user, ...profile } : user;
      const resolvedUserId = effectiveUser?.id || activeUserId;

      if (effectiveUser) {
        if (effectiveUser.full_name && effectiveUser.full_name !== 'Valued Customer') {
          setFullName(cleanCustomerName(effectiveUser.full_name));
        } else if (effectiveUser.full_name) {
          setFullName(effectiveUser.full_name);
        } else if (effectiveUser.email) {
          const emailPrefix = effectiveUser.email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
          setFullName(emailPrefix);
        }

        if (effectiveUser.email) {
          setEmail(effectiveUser.email);
        }

        // Format phone: if +916204321382 -> +91 62043 21382
        let rawPhone = effectiveUser.phone || '';
        if (rawPhone.startsWith('+91') && !rawPhone.includes(' ') && rawPhone.length >= 13) {
          rawPhone = `+91 ${rawPhone.slice(3, 8)} ${rawPhone.slice(8)}`;
        }
        if (rawPhone) {
          setPhone(rawPhone);
        }

        // Profile Photo URL from database
        if (effectiveUser.profile_photo_url !== undefined) {
          setProfilePhotoUrl(effectiveUser.profile_photo_url || null);
        }

        // Member Since from created_at
        if (effectiveUser.created_at) {
          const cd = new Date(effectiveUser.created_at);
          setMemberSince(cd.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }));
        }

        // Account UID
        if (effectiveUser.id) {
          setAccountUid('PEP-USR-' + effectiveUser.id.replace(/-/g, '').slice(0, 8).toUpperCase());
        }

        // Last updated from updated_at
        if ((effectiveUser as any).updated_at) {
          const d = new Date((effectiveUser as any).updated_at);
          setLastUpdated(
            d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) +
              ', ' +
              d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
          );
        }

        const premiumActive = isCustomerPremium(effectiveUser);
        setIsPremium(premiumActive);

        // Set verification status from database
        setIsVerified(Boolean(effectiveUser.is_verified ?? effectiveUser.can_order ?? false));

        // Sync with shared AuthContext so HomeScreen & Drawer update immediately
        if (isProfileValid && profile) {
          updateUser(profile);
        }

        // 2. Subscription History
        if (resolvedUserId) {
          const history = await premiumApi.getSubscriptionHistory(
            resolvedUserId,
            premiumActive,
            effectiveUser.created_at
          );
          setSubscriptionHistory(history);
        }
      }

      // 3. Bank Account from Supabase bank_accounts
      const bankRes = await bankAccountsApi.get(resolvedUserId);
      if (bankRes?.approvedAccount || bankRes?.pendingRequest) {
        const acc = bankRes.approvedAccount || bankRes.pendingRequest;
        setBankAccountId(acc.id || null);
        setAccountHolderName(acc.account_holder_name || '');
        setIfscCode(acc.ifsc_code || '');
        setBankName(acc.bank_name || '');
        setBranchName(acc.branch_name || '');
        setBranchAddress(acc.branch_address || '');
        setAccountNumber(acc.account_number || '');
        setConfirmAccountNumber(acc.account_number || '');
        setUpiId(acc.upi_id || '');
        setIfscVerified(true);
        setBankSaved(true);
        if (bankRes?.approvedAccount) {
          setBankStatus('approved');
          setBankRejectionReason('');
        } else if (acc.approval_status === 'rejected' || acc.approval_status === 'changes_requested') {
          setBankStatus('rejected');
          setBankRejectionReason(String(acc.rejection_reason || acc.admin_remarks || 'Please review your bank details and re-submit.'));
        } else {
          setBankStatus('pending');
          setBankRejectionReason('');
        }
      } else {
        setBankAccountId(null);
        setBankStatus('none');
        setBankRejectionReason('');
      }

      // 4. Addresses from Supabase addresses table
      const addrs = await addressesApi.getUserAddresses(resolvedUserId);
      if (Array.isArray(addrs)) {
        setAddresses(addrs);
      }

      try {
        const docs = await documentsApi.getUserDocuments(resolvedUserId);
        setDocuments(Array.isArray(docs) ? docs : []);
      } catch (docErr) {
        console.warn('Failed loading verification documents:', docErr);
        setDocuments([]);
      }
    } catch (err) {
      console.warn('Failed loading profile data from database:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Clear account-specific state when user switches to prevent stale cross-account leaks
    setSubscriptionHistory([]);
    setDocuments([]);
    setBankAccountId(null);
    setAccountHolderName('');
    setIfscCode('');
    setBankName('');
    setBranchName('');
    setBranchAddress('');
    setAccountNumber('');
    setConfirmAccountNumber('');
    setUpiId('');
    setBankStatus('none');
    setBankRejectionReason('');
    setIfscVerified(false);
    setBankSaved(false);
    loadProfileData();
  }, [activeUserId]);

  // Handle Sync Account Data
  const handleSyncData = async () => {
    setSyncing(true);
    await loadProfileData();
    setSyncing(false);
    Alert.alert('Account Synced', 'Your profile, bank details, addresses, and subscription data have been synced with Supabase.');
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadProfileData();
    setRefreshing(false);
  };

  // Generate & Download VIP Subscription Tax Invoice PDF
  const handleDownloadSubscriptionInvoice = async (subItem?: any) => {
    const invKey = String(subItem?.id || subItem?.invoiceNo || 'vip');
    if (downloadingInvoiceId) return;
    setDownloadingInvoiceId(invKey);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const invNo = String(subItem?.invoiceNo || `PEP-INV-${(activeUserId || 'USR').replace(/-/g, '').slice(0, 6).toUpperCase()}`);
      const custUid = String(accountUid || `PEP-USR-${(activeUserId || '').replace(/-/g, '').slice(0, 8).toUpperCase()}`);
      const startLabel = String(subItem?.formattedStartDate || 'Active Cycle');
      const endLabel = String(subItem?.formattedEndDate || subItem?.formattedScheduledExpiry || 'Annual Renewal');

      doc.setFillColor(0, 45, 98);
      doc.rect(0, 0, 210, 34, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text('ASHIRWAD ENTERPRISES', 14, 14);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(147, 197, 253);
      doc.text('Authorized PepsiCo Distributor - VIP Partner Tax Invoice', 14, 20);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(251, 191, 36);
      doc.text(invNo, 196, 16, { align: 'right' });

      doc.setFillColor(234, 88, 12);
      doc.rect(0, 34, 210, 2, 'F');

      doc.setTextColor(15, 23, 42);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text('BILLED TO VIP PARTNER', 14, 48);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text(String(cleanName || 'Partner'), 14, 55);
      doc.text(`Customer ID: ${custUid}`, 14, 61);
      doc.text(`Email: ${String(email || user?.email || '-')}`, 14, 67);
      if (subItem?.membershipId) doc.text(`Membership ID: ${String(subItem.membershipId)}`, 14, 73);

      doc.setFont('helvetica', 'bold');
      doc.text('SUBSCRIPTION CYCLE DETAILS', 115, 48);
      doc.setFont('helvetica', 'normal');
      doc.text(`Plan: ${String(subItem?.plan || 'Ashirwad B2B VIP Annual Partner')}`, 115, 55);
      doc.text(`Start Date: ${startLabel}`, 115, 61);
      doc.text(`Valid Till: ${endLabel}`, 115, 67);
      doc.text(`Status: ${String(subItem?.status || 'ACTIVE')}`, 115, 73);

      doc.setDrawColor(203, 213, 225);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(14, 86, 182, 46, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('TAXABLE FEE BREAKDOWN (SAC 999799)', 18, 95);
      doc.setFont('helvetica', 'normal');
      doc.text('Annual VIP Partner Membership Base Fee', 18, 104);
      doc.text('INR 846.61', 190, 104, { align: 'right' });
      doc.text('GST @ 18% (CGST 9% + SGST 9%)', 18, 112);
      doc.text('INR 152.39', 190, 112, { align: 'right' });
      doc.line(18, 118, 190, 118);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(0, 75, 147);
      doc.text('TOTAL PAID (INCL. GST)', 18, 126);
      doc.text(`INR ${Number(subItem?.amount || 999).toFixed(2)}`, 190, 126, { align: 'right' });

      const dataUri = doc.output('datauristring');
      const base64Data = dataUri.includes(',') ? dataUri.split(',')[1] : dataUri;
      const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
      if (!baseDir) {
        throw new Error('Device temporary directory unavailable for invoice export.');
      }
      const fileUri = `${baseDir}${invNo}.pdf`;
      await FileSystem.writeAsStringAsync(fileUri, base64Data, { encoding: FileSystem.EncodingType.Base64 });

      await Share.share(
        Platform.OS === 'ios'
          ? { url: fileUri, title: `VIP Membership Invoice ${invNo}` }
          : { title: `VIP Membership Invoice ${invNo}`, message: `Ashirwad VIP Partner Tax Invoice (${invNo}): ${fileUri}` }
      );
    } catch (err: any) {
      Alert.alert('Invoice Export Notice', err?.message || 'Unable to export Tax Invoice PDF right now.');
    } finally {
      setDownloadingInvoiceId(null);
    }
  };

  // Handle IFSC Verification using Razorpay Public API
  const handleVerifyIfsc = async () => {
    if (!ifscCode.trim()) {
      setIfscError('Please enter an IFSC code');
      return;
    }
    const clean = ifscCode.trim().toUpperCase();
    setVerifyingIfsc(true);
    setIfscError('');

    const res = await bankAccountsApi.verifyIfsc(clean);
    setVerifyingIfsc(false);

    if (res.success) {
      setBankName(res.bankName);
      setBranchName(res.branchName);
      setBranchAddress(res.branchAddress);
      setIfscVerified(true);
    } else {
      setIfscVerified(false);
      setIfscError(res.error || 'Invalid or unlisted IFSC Code.');
    }
  };

  // Handle Save Bank Details directly to Supabase bank_accounts
  const handleSaveBankDetails = async () => {
    const cleanIfsc = ifscCode.trim().toUpperCase();
    const cleanAccNo = accountNumber.replace(/\s+/g, '');
    const cleanConfirmNo = confirmAccountNumber.replace(/\s+/g, '');

    if (!accountHolderName.trim()) {
      Alert.alert('Validation Error', 'Please enter Account Holder Name');
      return;
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
      Alert.alert('Validation Error', 'Please enter a valid 11-character IFSC Code (e.g. SBIN0001934)');
      return;
    }
    if (!bankName.trim()) {
      Alert.alert('Validation Error', 'Please verify IFSC Code or enter Bank Name');
      return;
    }
    if (cleanAccNo.length < 6) {
      Alert.alert('Validation Error', 'Please enter a valid Account Number (at least 6 digits)');
      return;
    }
    if (cleanAccNo !== cleanConfirmNo) {
      Alert.alert('Validation Error', 'Account Number and Confirm Account Number do not match');
      return;
    }

    setSavingBank(true);
    try {
      const res = await bankAccountsApi.save({
        id: bankAccountId || undefined,
        userId: activeUserId,
        accountHolderName: accountHolderName.trim(),
        ifscCode: cleanIfsc,
        bankName: bankName.trim(),
        branchName: branchName.trim(),
        branchAddress: branchAddress.trim(),
        accountNumber: cleanAccNo,
        upiId: upiId.trim(),
      });

      if (res?.success) {
        const savedAcc = res.account || res.data;
        if (savedAcc?.id) {
          setBankAccountId(savedAcc.id);
        }
        setBankSaved(true);
        setBankStatus('pending');
        setBankRejectionReason('');
        Alert.alert(
          'Bank Details Saved ✓',
          'Your bank account details have been securely recorded in Supabase and submitted for verification.'
        );
      } else {
        Alert.alert('Save Failed', res?.error || 'Could not save bank details to database.');
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save bank details');
    } finally {
      setSavingBank(false);
    }
  };

  const detectLiveAddressPin = async (fillBlankFields = true, forceOverwriteLocation = false) => {
    setPinGpsStatus('locating');
    setPinGpsError(null);
    try {
      const res = await requestStrictDeviceGpsLocation(true);
      if (res.ok && res.location) {
        const { latitude, longitude, city, state, street, postcode, label } = res.location;
        const cleanPin = extractCleanPincode(postcode);
        setNewLatitude(Number(latitude.toFixed(6)));
        setNewLongitude(Number(longitude.toFixed(6)));
        setNewLocationSource('gps_pin');
        setPinGpsStatus('granted');
        if (fillBlankFields || forceOverwriteLocation) {
          if (city && city !== 'Unavailable') {
            setNewCity((prev) => (forceOverwriteLocation || !prev.trim() ? city : prev));
          }
          if (state && state !== 'Unavailable') {
            setNewState((prev) => (forceOverwriteLocation || !prev.trim() ? state : prev));
          }
          if (cleanPin) {
            setNewPincode((prev) => (forceOverwriteLocation || !prev.trim() ? cleanPin : prev));
          }
          const streetSuggestion = street || (label && label !== 'Patna, Bihar, India' ? label : '');
          if (streetSuggestion) {
            setNewStreet((prev) => (!prev.trim() ? streetSuggestion : prev));
          }
        }
      } else {
        setPinGpsStatus(res.status === 'denied' ? 'denied' : 'unavailable');
        setPinGpsError(
          res.error || 'Location permission denied or GPS unavailable. Enter address manually & place the pin on the map.'
        );
      }
    } catch {
      setPinGpsStatus('unavailable');
      setPinGpsError('Unable to get GPS location. Enter address manually & place the pin on the map.');
    }
  };

  const handleOpenAddAddress = () => {
    setEditingAddressId(null);
    setNewStreet('');
    setNewCity('');
    setNewState('');
    setNewPincode('');
    setNewLatitude(null);
    setNewLongitude(null);
    setNewLocationSource(null);
    setPinGpsError(null);
    setShowAddAddressModal(true);
    detectLiveAddressPin(true, false);
  };

  const handleOpenEditAddress = (addr: any) => {
    setEditingAddressId(addr?.id || null);
    setNewStreet(addr?.address_line || '');
    setNewCity(addr?.district || addr?.city || 'Patna');
    setNewState(addr?.state || 'Bihar');
    setNewPincode(String(addr?.pincode || '800001'));
    const lat = addr?.latitude !== null && addr?.latitude !== undefined ? Number(addr.latitude) : NaN;
    const lng = addr?.longitude !== null && addr?.longitude !== undefined ? Number(addr.longitude) : NaN;
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
      setNewLatitude(lat);
      setNewLongitude(lng);
      setNewLocationSource(addr?.location_source === 'gps_pin' ? 'gps_pin' : 'manual_pin');
      setPinGpsStatus('granted');
      setPinGpsError(null);
    } else {
      setNewLatitude(null);
      setNewLongitude(null);
      setNewLocationSource(null);
      setPinGpsStatus('idle');
      setPinGpsError(null);
    }
    setShowAddAddressModal(true);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      detectLiveAddressPin(false);
    }
  };

  // Handle Save Address directly to Supabase addresses table with linked map pin
  const handleSaveAddress = async () => {
    if (!newStreet.trim()) {
      Alert.alert('Validation Error', 'Please enter your street / shop address');
      return;
    }
    if (!newCity.trim() || !newState.trim()) {
      Alert.alert('Validation Error', 'Please enter both City/District and State');
      return;
    }
    const cleanPin = newPincode.trim();
    if (!/^\d{6}$/.test(cleanPin)) {
      Alert.alert('Validation Error', 'Please enter a valid 6-digit Pincode');
      return;
    }
    setSavingAddress(true);
    try {
      const existingEdited = editingAddressId
        ? addresses.find((a) => a.id === editingAddressId)
        : null;
      await addressesApi.upsertAddress({
        id: editingAddressId || undefined,
        user_id: activeUserId,
        address_line: newStreet.trim(),
        district: newCity.trim(),
        state: newState.trim(),
        pincode: cleanPin,
        is_default: existingEdited ? Boolean(existingEdited.is_default) : addresses.length === 0,
        latitude: newLatitude,
        longitude: newLongitude,
        location_source: newLocationSource || (newLatitude && newLongitude ? 'manual_pin' : null),
      });

      setShowAddAddressModal(false);
      setEditingAddressId(null);
      setNewStreet('');
      setNewLatitude(null);
      setNewLongitude(null);
      setNewLocationSource(null);
      const updated = await addressesApi.getUserAddresses(activeUserId, true);
      if (Array.isArray(updated)) {
        setAddresses(updated);
      }
      Alert.alert(
        editingAddressId ? 'Address Updated ✓' : 'Address Saved ✓',
        newLatitude && newLongitude
          ? 'Your delivery address and doorstep map pin have been saved.'
          : 'Your delivery address has been saved in Supabase.'
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save address');
    } finally {
      setSavingAddress(false);
    }
  };

  // Handle Set Default Address in Supabase
  const handleSetDefaultAddress = async (addressId: string) => {
    if (!addressId) return;
    try {
      // Optimistic update: exactly one address becomes default immediately
      setAddresses(prev =>
        prev.map(a => ({
          ...a,
          is_default: a.id === addressId,
        }))
      );
      await addressesApi.setDefaultAddress(addressId, activeUserId);
      const updated = await addressesApi.getUserAddresses(activeUserId);
      if (Array.isArray(updated) && updated.length > 0) {
        setAddresses(updated);
      }
      Alert.alert('Default Address Updated ✓', 'This address is now set as your primary delivery address in Supabase.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to set default address');
    }
  };

  // Handle Delete Address from Supabase
  const handleDeleteAddress = async (addressId: string) => {
    Alert.alert('Delete Address', 'Are you sure you want to remove this delivery address?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await addressesApi.deleteAddress(addressId, activeUserId);
            const updated = await addressesApi.getUserAddresses(activeUserId);
            if (Array.isArray(updated)) {
              setAddresses(updated);
            }
            Alert.alert('Address Deleted ✓', 'The address has been removed from Supabase.');
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Failed to delete address');
          }
        },
      },
    ]);
  };

  // Handle Update Profile Details (Full Name + Phone Number) directly in Supabase users table
  const handleSaveProfileDetails = async () => {
    if (!tempFullName.trim()) {
      Alert.alert('Validation Error', 'Please enter your full name.');
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await userApi.updateProfile(activeUserId, {
        full_name: tempFullName.trim(),
        phone: tempPhone.trim(),
      });
      setFullName(tempFullName.trim());
      setPhone(tempPhone.trim());
      setLastUpdated(
        new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) +
          ', ' +
          new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      );
      if (updated) {
        updateUser(updated);
      }
      setShowEditProfileModal(false);
      setShowPhoneModal(false);
      Alert.alert('Profile Updated ✓', 'Your profile details have been saved to Supabase.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to update profile details.');
    } finally {
      setSavingProfile(false);
    }
  };

  // Handle Update Phone (backward compatibility)
  const handleSavePhone = async () => {
    if (!tempPhone.trim()) return;
    setPhone(tempPhone.trim());
    setShowPhoneModal(false);
    await userApi.updateProfile(activeUserId, { phone: tempPhone.trim() });
    Alert.alert('Phone Updated ✓', 'Your contact phone number has been updated in Supabase.');
  };

  // Step 1: Initiate Razorpay Upgrade
  const handleStartRazorpayUpgrade = async () => {
    setUpgrading(true);
    try {
      const order = await premiumApi.createOrder(activeUserId);
      if (!order?.order_id) {
        throw new Error('Could not create Razorpay upgrade order.');
      }
      setRazorpayOrder(order);

      const cleanUserName = cleanCustomerName(fullName || user?.full_name);

      setRazorpayOptions({
        key: order.key_id || 'rzp_test_TRIda2NzWkRfH0',
        amount: order.amount || 99900,
        currency: order.currency || 'INR',
        name: 'Ashirwad Enterprises',
        description: 'B2B VIP Premium Membership (1 Year)',
        image: 'https://pepsico-frontend.vercel.app/ashirwad_logo_icon.png',
        order_id: order.order_id,
        prefill: {
          name: cleanUserName,
          email: email || user?.email || '',
          contact: phone || user?.phone || '',
        },
        theme: {
          color: '#ff671f',
        },
        config: {
          display: {
            hide: [
              { method: 'paylater' },
              { method: 'wallet' },
            ],
          },
        },
      });
      setShowRazorpayModal(true);
    } catch (err: any) {
      Alert.alert('Razorpay Error', err?.message || 'Failed to initiate Razorpay checkout');
    } finally {
      setUpgrading(false);
    }
  };

  // Step 2: Complete Razorpay Payment & Verify Cryptographically via Backend
  const handleRazorpaySuccess = async (data: RazorpayPaymentSuccessData) => {
    setShowRazorpayModal(false);
    setProcessingPayment(true);

    try {
      const result = await premiumApi.verifyAndUpgrade({
        userId: activeUserId,
        razorpay_payment_id: data.razorpay_payment_id,
        razorpay_order_id: data.razorpay_order_id,
        razorpay_signature: data.razorpay_signature,
      });

      if (result?.success) {
        setIsPremium(true);
        updateUser({
          is_premium: true,
          full_name: result.user?.full_name || `${fullName || 'Partner'} [PREMIUM]`,
        });

        setSuccessData({
          paymentId: data.razorpay_payment_id,
          orderId: data.razorpay_order_id,
          invoiceNumber: result.invoiceNumber || (data.razorpay_payment_id ? 'PEP-INV-' + data.razorpay_payment_id.slice(-6).toUpperCase() : 'PEP-INV-SUCCESS'),
          amount: '₹999.00',
          date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        });
        setShowSuccessModal(true);

        // Refresh subscription history
        const updatedHistory = await premiumApi.getSubscriptionHistory(activeUserId, true);
        setSubscriptionHistory(updatedHistory);
      } else if (result?.refunded) {
        const refundAmt = Number(result.amount || 999);
        const refundId = result.razorpay_refund_id || 'Pending Processing';
        const refundStatus = (result.refund_status || 'Initiated').toUpperCase();
        const timeline = result.refund_timeline || '3–5 working days';

        Alert.alert(
          'Premium Upgrade Auto-Refunded ⚠️',
          `Your payment was received, but account upgrade could not be completed (${result.reason || 'Upgrade error'}).\n\n` +
          `• Refund Amount: ₹${refundAmt.toFixed(2)}\n` +
          `• Payment ID: ${data.razorpay_payment_id}\n` +
          `• Refund ID: ${refundId}\n` +
          `• Status: ${refundStatus}\n` +
          `• Processing Timeline: Typically ${timeline} for your bank to credit funds back to your source account.\n\n` +
          `Premium status was NOT activated. Funds are safe and returning to your account.`,
          [
            { text: 'Dismiss', style: 'cancel' },
            {
              text: 'View Refund Status',
              onPress: () => {
                navigation?.navigate?.('Refunds');
              },
            },
          ]
        );
      } else {
        Alert.alert(
          'Verification Notice ⛔',
          `Payment was captured (ID: ${data.razorpay_payment_id}), but backend verification failed: ${result?.error || 'Rejected by server'}.\n\n` +
          `• Premium membership was NOT activated.\n` +
          `• If funds were deducted by your bank, they will be reconciled or refunded within typically 3–5 working days according to banking processing timelines.`
        );
      }
    } catch (err: any) {
      const errData = err?.response?.data || {};
      if (errData?.refunded) {
        const refundAmt = Number(errData.amount || 999);
        const refundId = errData.razorpay_refund_id || 'Pending Processing';
        const refundStatus = (errData.refund_status || 'Initiated').toUpperCase();
        const timeline = errData.refund_timeline || '3–5 working days';

        Alert.alert(
          'Premium Upgrade Auto-Refunded ⚠️',
          `Your payment was captured, but account upgrade could not be completed.\n\n` +
          `• Refund Amount: ₹${refundAmt.toFixed(2)}\n` +
          `• Payment ID: ${data.razorpay_payment_id}\n` +
          `• Refund ID: ${refundId}\n` +
          `• Status: ${refundStatus}\n` +
          `• Processing Timeline: Typically ${timeline} according to bank processing.\n\n` +
          `Premium status was NOT activated.`,
          [
            { text: 'Dismiss', style: 'cancel' },
            {
              text: 'View Refund Status',
              onPress: () => {
                navigation?.navigate?.('Refunds');
              },
            },
          ]
        );
      } else {
        Alert.alert(
          'Payment Verification Failed ⛔',
          `Payment was captured (ID: ${data.razorpay_payment_id}) but backend verification failed: ${errData?.error || err?.message || 'Server error'}.\n\n` +
          `• Premium membership was NOT activated.\n` +
          `• If funds were debited from your bank account, they will be reconciled or refunded within typically 3–5 working days.\n\n` +
          `Please contact distributor support with Payment ID: ${data.razorpay_payment_id}.`,
          [
            { text: 'Call Support', onPress: () => Linking.openURL('tel:+917004309630') },
            { text: 'OK' }
          ]
        );
      }
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleRazorpayError = (error: any) => {
    setShowRazorpayModal(false);
    Alert.alert('Payment Incomplete', error?.description || 'Razorpay payment was not completed.');
  };

  const handleRazorpayDismiss = () => {
    setShowRazorpayModal(false);
    Alert.alert('Payment Cancelled', 'Razorpay payment session was cancelled. Your account was not charged.');
  };

  // Document Helpers & Status Calculations
  const getDoc = (type: string) => {
    const norm = type.toLowerCase();
    return documents.find((d) => (d.document_type || '').toLowerCase() === norm);
  };

  const aadhaarDoc = getDoc('aadhaar');
  const panDoc = getDoc('pan');
  const gstDoc = getDoc('gst_certificate');

  const getOverallDocStatus = () => {
    const required = [aadhaarDoc, panDoc, gstDoc];
    const approvedCount = required.filter((d) => d?.status === 'Approved').length;
    const hasRejected = required.some((d) => d?.status === 'Rejected');
    const hasPendingReview = required.some((d) => d?.status === 'Pending');

    if (approvedCount === 3) {
      return { label: 'ALL APPROVED', color: '#059669', bg: '#ECFDF5', border: '#A7F3D0', dot: '#10B981' };
    }
    if (hasRejected) {
      return { label: 'ACTION REQUIRED', color: '#dc2626', bg: '#fef2f2', border: '#fecaca', dot: '#ef4444' };
    }
    if (hasPendingReview) {
      return { label: 'UNDER REVIEW', color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', dot: '#3b82f6' };
    }
    if (approvedCount > 0) {
      return { label: `${approvedCount}/3 VERIFIED`, color: '#d97706', bg: '#fffbeb', border: '#fde68a', dot: '#f59e0b' };
    }
    return { label: 'PENDING VERIFICATION', color: '#e11d48', bg: '#fff1f2', border: '#fecdd3', dot: '#f43f5e' };
  };

  const handleOpenUploadModal = (type: 'aadhaar' | 'pan' | 'gst_certificate') => {
    setSelectedDocType(type);
    const cleanUser = cleanCustomerName(fullName).toLowerCase().replace(/\s+/g, '_');
    const defaultName =
      type === 'aadhaar'
        ? `aadhaar_card_${cleanUser}.pdf`
        : type === 'pan'
        ? `pan_card_${cleanUser}.pdf`
        : `gst_certificate_${cleanUser}.pdf`;
    setUploadDocFileName(defaultName);
    setUploadDocNumber('');
    setUploadDocMime('application/pdf');
    setUploadDocUri(null);
    setUploadDocBase64(null);
    setShowDocUploadModal(true);
  };

  const handlePickDocumentAsset = async (mode: 'camera' | 'gallery') => {
    const picker = getImagePicker();
    if (!picker) {
      Alert.alert('Picker Unavailable', 'Media picker is not available in this build.');
      return;
    }
    try {
      const perm =
        mode === 'camera'
          ? await picker.requestCameraPermissionsAsync()
          : await picker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert(
          'Permission Required',
          `Please enable ${mode === 'camera' ? 'camera' : 'photo library'} access in Settings to attach a document scan.`
        );
        return;
      }

      const result =
        mode === 'camera'
          ? await picker.launchCameraAsync({
              mediaTypes: picker.MediaTypeOptions.Images,
              quality: 0.85,
              base64: true,
            })
          : await picker.launchImageLibraryAsync({
              mediaTypes: picker.MediaTypeOptions.Images,
              quality: 0.85,
              base64: true,
            });

      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        const cleanUser = cleanCustomerName(fullName).toLowerCase().replace(/\s+/g, '_');
        const ext =
          asset.mimeType === 'image/png' || String(asset.uri || '').toLowerCase().endsWith('.png')
            ? 'png'
            : 'jpg';
        const pickedName =
          asset.fileName ||
          `${selectedDocType}_${cleanUser}.${ext}`;
        setUploadDocUri(asset.uri || null);
        setUploadDocBase64(asset.base64 || null);
        setUploadDocMime('image/jpeg');
        setUploadDocFileName(pickedName);
      }
    } catch (err: any) {
      Alert.alert('Attachment Notice', err?.message || 'Unable to attach document image.');
    }
  };

  const handleUploadDocument = async () => {
    const userId = user?.id || activeUserId;
    if (!userId) {
      Alert.alert('Authentication Required', 'Please log in to upload verification documents.');
      return;
    }
    if (!uploadDocFileName.trim()) {
      Alert.alert('File Name Required', 'Please enter or select a valid document file name.');
      return;
    }
    const trimmedDocNum = uploadDocNumber.trim().toUpperCase();
    if (trimmedDocNum) {
      if (selectedDocType === 'pan' && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(trimmedDocNum)) {
        Alert.alert('Invalid PAN Format', 'PAN number must follow the 10-character format (e.g. ABCDE1234F).');
        return;
      }
      if (selectedDocType === 'gst_certificate' && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(trimmedDocNum)) {
        Alert.alert('Invalid GSTIN Format', 'Please enter a valid 15-character GSTIN (e.g. 10ABCDE1234F1Z5).');
        return;
      }
    }

    setUploadingDoc(true);
    try {
      const uploaded = await documentsApi.uploadDocument(userId, selectedDocType, {
        fileName: uploadDocFileName.trim(),
        mimeType: uploadDocMime,
        uri: uploadDocUri || undefined,
        base64OrBlob: uploadDocBase64 || undefined,
      });

      const updatedDocs = await documentsApi.getUserDocuments(userId);
      if (Array.isArray(updatedDocs) && updatedDocs.length > 0) {
        setDocuments(updatedDocs);
      } else if (uploaded) {
        setDocuments((prev) => {
          const filtered = prev.filter((d) => d.document_type !== selectedDocType);
          return [...filtered, uploaded];
        });
      }
      setUploadDocUri(null);
      setUploadDocBase64(null);
      setShowDocUploadModal(false);

      Alert.alert(
        'Document Submitted Successfully',
        `Your ${
          selectedDocType === 'aadhaar'
            ? 'Aadhaar Card'
            : selectedDocType === 'pan'
            ? 'PAN Card'
            : 'GST Certificate'
        } has been stored in the verification database and is now pending admin approval.`
      );
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.message || 'Failed to upload document. Please try again.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleViewDocument = async (doc: UserDocument, title: string, icon: string) => {
    let initialUrl = doc.download_url || null;
    setSelectedViewerDoc({
      doc,
      title,
      icon,
      url: initialUrl,
    });
    setShowDocViewerModal(true);

    if (!initialUrl) {
      setLoadingDocUrl(true);
      try {
        const freshUrl = await documentsApi.getDocumentViewUrl(doc);
        if (freshUrl) {
          setSelectedViewerDoc((prev) => (prev ? { ...prev, url: freshUrl } : null));
        }
      } catch (err) {
        console.warn('Could not fetch document view URL:', err);
      } finally {
        setLoadingDocUrl(false);
      }
    }
  };

  const handleOpenDocInExternalViewer = async (url: string | null) => {
    if (!url) {
      Alert.alert('Notice', 'Generating secure link. Please wait a moment...');
      return;
    }
    try {
      await Linking.openURL(url);
    } catch (err: any) {
      Alert.alert('Cannot Open Document', err?.message || 'Unable to open file in external viewer.');
    }
  };

  const renderDocRow = (
    type: 'aadhaar' | 'pan' | 'gst_certificate',
    title: string,
    icon: string,
    doc: UserDocument | undefined,
    iconBg: string,
    isMandatory: boolean
  ) => {
    const isApproved = doc?.status === 'Approved';
    const isPending = doc?.status === 'Pending';
    const isRejected = doc?.status === 'Rejected';

    const subtitleMap: Record<'aadhaar' | 'pan' | 'gst_certificate', string> = {
      aadhaar: 'Government Identity Proof • Required for wholesale dispatch',
      pan: 'Permanent Account Number • Required for B2B credit & tax compliance',
      gst_certificate: 'GSTIN Business Certificate • Optional for non-GST retailers',
    };

    const statusBadge = isApproved
      ? {
          text: 'APPROVED',
          bg: isDark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5',
          border: isDark ? 'rgba(52, 211, 153, 0.35)' : '#A7F3D0',
          color: isDark ? '#6EE7B7' : '#059669',
        }
      : isPending
      ? {
          text: 'UNDER REVIEW',
          bg: isDark ? 'rgba(245, 158, 11, 0.16)' : '#FEF3C7',
          border: isDark ? 'rgba(251, 191, 36, 0.35)' : '#FDE68A',
          color: isDark ? '#FCD34D' : '#D97706',
        }
      : isRejected
      ? {
          text: 'REJECTED',
          bg: isDark ? 'rgba(239, 68, 68, 0.16)' : '#FEF2F2',
          border: isDark ? 'rgba(248, 113, 113, 0.35)' : '#FECACA',
          color: isDark ? '#FCA5A5' : '#DC2626',
        }
      : {
          text: isMandatory ? 'NOT UPLOADED' : 'OPTIONAL',
          bg: isDark ? 'rgba(148, 163, 184, 0.14)' : '#F8FAFC',
          border: isDark ? 'rgba(148, 163, 184, 0.28)' : '#E2E8F0',
          color: isDark ? '#CBD5E1' : '#64748B',
        };

    const docIconName: keyof typeof Ionicons.glyphMap =
      type === 'aadhaar'
        ? 'card-outline'
        : type === 'pan'
        ? 'id-card-outline'
        : 'document-text-outline';

    const cardBorder = isApproved
      ? isDark
        ? 'rgba(52, 211, 153, 0.32)'
        : '#A7F3D0'
      : isPending
      ? isDark
        ? 'rgba(251, 191, 36, 0.32)'
        : '#FDE68A'
      : isRejected
      ? isDark
        ? 'rgba(248, 113, 113, 0.32)'
        : '#FECACA'
      : isDark
      ? 'rgba(255, 255, 255, 0.10)'
      : '#E2E8F0';

    const cardBg = isDark ? 'rgba(15, 23, 42, 0.58)' : '#FFFDFB';

    return (
      <View
        key={type}
        style={[
          styles.docV2Card,
          {
            backgroundColor: cardBg,
            borderColor: cardBorder,
            borderRadius: 14,
            padding: 13,
          },
        ]}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, marginRight: 8 }}>
            <Ionicons name={docIconName} size={16} color={isDark ? '#E2E8F0' : '#0F172A'} />
            <Text
              style={{
                fontSize: 12.5,
                fontWeight: '800',
                color: isDark ? '#F8FAFC' : '#0F172A',
                letterSpacing: 0.3,
              }}
              numberOfLines={1}
            >
              {title.toUpperCase()}
            </Text>
          </View>
          <View
            style={{
              paddingVertical: 3,
              paddingHorizontal: 8,
              borderRadius: 999,
              backgroundColor: statusBadge.bg,
              borderWidth: 1,
              borderColor: statusBadge.border,
            }}
          >
            <Text style={{ fontSize: 10, fontWeight: '800', color: statusBadge.color, letterSpacing: 0.3 }}>
              {statusBadge.text}
            </Text>
          </View>
        </View>

        <Text
          style={{
            fontSize: 11.5,
            color: isRejected ? (isDark ? '#FCA5A5' : '#DC2626') : (isDark ? '#94A3B8' : '#64748B'),
            lineHeight: 16,
            marginBottom: 8,
          }}
          numberOfLines={2}
        >
          {isRejected
            ? `Reason: ${doc?.rejection_reason || 'Document check failed — please upload a clearer copy'}`
            : subtitleMap[type]}
        </Text>

        {isApproved || isPending ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <TouchableOpacity
              onPress={() => doc && handleViewDocument(doc, title, icon)}
              activeOpacity={0.75}
              style={{ flex: 1, minWidth: 0 }}
            >
              <Text
                style={{ fontSize: 12, color: isDark ? '#94A3B8' : '#475569', fontWeight: '500' }}
                numberOfLines={1}
              >
                File:{' '}
                <Text style={{ color: isDark ? '#60A5FA' : '#2563EB', fontWeight: '700' }}>
                  {doc?.file_name || `${type}_document.pdf`}
                </Text>
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}>
                <Ionicons
                  name={isApproved ? 'lock-closed-outline' : 'time-outline'}
                  size={12}
                  color={isDark ? '#94A3B8' : '#64748B'}
                />
                <Text style={{ fontSize: 11, color: isDark ? '#94A3B8' : '#64748B', fontWeight: '600' }} numberOfLines={1}>
                  {isApproved ? 'Approved & locked permanently' : 'Submitted • awaiting admin review'}
                  {doc?.uploaded_at ? ` • ${formatDate(doc.uploaded_at)}` : ''}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: isApproved ? '#059669' : '#2563EB',
                paddingVertical: 7,
                paddingHorizontal: 12,
                borderRadius: 9,
              }}
              onPress={() => handleViewDocument(doc!, title, icon)}
              activeOpacity={0.82}
            >
              <Ionicons name="eye-outline" size={14} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' }}>View</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={() => handleOpenUploadModal(type)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              borderWidth: 1.2,
              borderColor: isRejected ? '#FCA5A5' : (isDark ? 'rgba(148, 163, 184, 0.35)' : '#CBD5E1'),
              borderStyle: 'dashed',
              borderRadius: 10,
              paddingVertical: 11,
              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.45)' : '#FFFFFF',
            }}
          >
            <Ionicons
              name={isRejected ? 'refresh-outline' : 'cloud-upload-outline'}
              size={16}
              color={isRejected ? '#DC2626' : (isDark ? '#818CF8' : '#4F46E5')}
            />
            <Text
              style={{
                fontSize: 12.5,
                fontWeight: '700',
                color: isRejected ? '#DC2626' : (isDark ? '#A5B4FC' : '#4F46E5'),
              }}
            >
              {isRejected ? 'Re-upload Document' : 'Upload Document'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const cleanName = cleanCustomerName(
    fullName && fullName !== 'Valued Customer'
      ? fullName
      : user?.full_name && user.full_name !== 'Valued Customer'
      ? user.full_name
      : user?.email
      ? user.email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : fullName || 'Valued Customer'
  );

  /**
   * Capture live photo via Camera or choose from gallery, upload to storage,
   * and update the user's database record.
   */
  const handlePhotoCapture = () => {
    const picker = getImagePicker();
    if (!picker) {
      Alert.alert(
        'Camera Module Notice',
        'Camera module is initializing. Please rebuild or restart the application.'
      );
      return;
    }

    const processPhotoUpload = async (asset: any, source: string) => {
      const targetUserId = user?.id || activeUserId;
      if (!targetUserId) {
        Alert.alert('Authentication Required', 'Please log in to upload a profile photo.');
        return;
      }
      setUploadingPhoto(true);
      try {
        const uploadResult = await userApi.uploadProfilePhoto(
          targetUserId,
          asset.uri,
          asset.mimeType || 'image/jpeg',
          asset.base64,
          source
        );

        if (uploadResult.success && uploadResult.profile_photo_url) {
          setProfilePhotoUrl(uploadResult.profile_photo_url);
          updateUser({ profile_photo_url: uploadResult.profile_photo_url });
          Alert.alert(
            'Profile Photo Updated ✓',
            'Your new profile photo has been captured and successfully saved to the database!'
          );
        } else {
          Alert.alert(
            'Upload Failed',
            uploadResult.error || 'Failed to upload photo to storage. Please try again.'
          );
        }
      } catch (uploadErr: any) {
        Alert.alert('Upload Error', uploadErr?.message || 'Failed to process photo.');
      } finally {
        setUploadingPhoto(false);
      }
    };

    const launchLiveCamera = async () => {
      try {
        const perm = await picker.requestCameraPermissionsAsync();
        if (perm.status !== 'granted') {
          Alert.alert(
            'Camera Permission Required',
            'Please allow camera access in your device Settings to capture a live profile photo.'
          );
          return;
        }

        const result = await picker.launchCameraAsync({
          mediaTypes: picker.MediaTypeOptions.Images,
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.85,
          base64: true,
        });

        if (!result.canceled && result.assets?.[0]) {
          await processPhotoUpload(result.assets[0], 'camera');
        }
      } catch (cameraErr: any) {
        // Fallback gracefully if camera hardware is missing (e.g. iOS Simulator)
        Alert.alert(
          'Live Camera Notice',
          'Camera hardware is not available on this simulator. Would you like to select a photo from your gallery instead?',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Choose from Gallery',
              onPress: launchGallery,
            },
          ]
        );
      }
    };

    const launchGallery = async () => {
      try {
        const perm = await picker.requestMediaLibraryPermissionsAsync();
        if (perm.status !== 'granted') {
          Alert.alert(
            'Gallery Permission Required',
            'Please allow photo library access in your device Settings.'
          );
          return;
        }

        const result = await picker.launchImageLibraryAsync({
          mediaTypes: picker.MediaTypeOptions.Images,
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.85,
          base64: true,
        });

        if (!result.canceled && result.assets?.[0]) {
          await processPhotoUpload(result.assets[0], 'gallery');
        }
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Failed to select photo.');
      }
    };

    Alert.alert(
      'Update Profile Photo',
      'Capture a live photo using camera or choose from your photo gallery:',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: '📸 Take Live Photo', onPress: launchLiveCamera },
        { text: '🖼️ Choose from Gallery', onPress: launchGallery },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: 'transparent' }]}>
      {/* ✦ Liquid Frosted Glass Blurred Ambient Glow */}
      <BlurredAmbientBackground />

      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardShouldPersistTaps="handled"
        overScrollMode="always"
      >
        {/* =========================================================================
            CARD 1: EXECUTIVE PROFILE HERO PANEL (Delivery Partner UI Parity)
           ========================================================================= */}
        <View
          style={[
            styles.cardBase,
            styles.dpHeroPanel,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.88)' : '#FFF9F2',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : '#F0E6DE',
            },
          ]}
        >
          {/* Top-right Settings Gear Button */}
          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.dpHeroSettingsBtn,
              {
                backgroundColor: isDark ? 'rgba(30, 41, 59, 0.85)' : '#FFFFFF',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : '#E2E8F0',
              },
            ]}
            onPress={() => navigation?.navigate?.('Settings')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="settings-outline" size={20} color={isDark ? '#E2E8F0' : '#334155'} />
          </TouchableOpacity>

          {/* Centered Circular Avatar with Status/Camera Corner Badge */}
          <View style={styles.dpAvatarWrapper}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setShowAvatarPreview(true)}
              style={[
                styles.dpAvatarRing,
                {
                  borderColor: isPremium
                    ? '#F59E0B'
                    : isVerified
                    ? '#10B981'
                    : isDark
                    ? 'rgba(255, 255, 255, 0.22)'
                    : '#E2E8F0',
                },
              ]}
            >
              <View
                style={[
                  styles.dpAvatarInner,
                  { backgroundColor: isDark ? '#1E293B' : '#0F172A' },
                ]}
              >
                {profilePhotoUrl ? (
                  <Image source={{ uri: profilePhotoUrl }} style={styles.dpAvatarImage} resizeMode="cover" />
                ) : (
                  <Text style={styles.dpAvatarText}>{(cleanName || 'A').charAt(0).toUpperCase()}</Text>
                )}
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.82}
              onPress={isVerified ? () => setShowAvatarPreview(true) : handlePhotoCapture}
              disabled={uploadingPhoto}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={[
                styles.dpAvatarCornerBadge,
                {
                  backgroundColor: isVerified ? '#059669' : '#2563EB',
                  borderColor: isDark ? '#0F172A' : '#FFFFFF',
                },
              ]}
            >
              {uploadingPhoto ? (
                <ActivityIndicator size="small" color="#FFFFFF" style={{ transform: [{ scale: 0.65 }] }} />
              ) : (
                <Ionicons
                  name={isVerified ? 'checkmark' : 'camera'}
                  size={14}
                  color="#FFFFFF"
                />
              )}
            </TouchableOpacity>
          </View>

          {/* Centered Name & Account ID */}
          <Text
            style={[styles.dpHeroName, { color: isDark ? '#F8FAFC' : '#0F172A' }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {cleanName || 'Valued Partner'}
          </Text>
          <Text style={[styles.dpHeroId, { color: isDark ? '#94A3B8' : '#64748B' }]}>
            ID: {accountUid || 'Syncing...'}
          </Text>

          {/* Verification & Tier Status Row (Never shows Verified before approval) */}
          <View style={styles.dpStatusPillsRow}>
            <Text style={[styles.dpVerificationText, { color: isDark ? '#CBD5E1' : '#475569' }]}>
              Verification:{' '}
              <Text
                style={{
                  color: isVerified ? '#059669' : '#D97706',
                  fontWeight: '900',
                }}
              >
                {isVerified ? 'VERIFIED' : 'UNDER REVIEW'}
              </Text>
            </Text>

            {isPremium ? (
              <View
                style={[
                  styles.dpStatusBadge,
                  {
                    backgroundColor: isDark ? 'rgba(245, 158, 11, 0.18)' : '#FEF3C7',
                    borderColor: isDark ? 'rgba(251, 191, 36, 0.4)' : '#FDE68A',
                  },
                ]}
              >
                <Ionicons name="ribbon-outline" size={12} color={isDark ? '#FCD34D' : '#B45309'} />
                <Text style={[styles.dpStatusBadgeText, { color: isDark ? '#FCD34D' : '#B45309' }]}>
                  VIP GOLD
                </Text>
              </View>
            ) : (
              <View
                style={[
                  styles.dpStatusBadge,
                  {
                    backgroundColor: isVerified
                      ? isDark
                        ? 'rgba(16, 185, 129, 0.16)'
                        : '#ECFDF5'
                      : isDark
                      ? 'rgba(245, 158, 11, 0.16)'
                      : '#FEF3C7',
                    borderColor: isVerified
                      ? isDark
                        ? 'rgba(52, 211, 153, 0.35)'
                        : '#A7F3D0'
                      : isDark
                      ? 'rgba(251, 191, 36, 0.35)'
                      : '#FDE68A',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dpStatusBadgeText,
                    { color: isVerified ? '#059669' : '#B45309' },
                  ]}
                >
                  {isVerified ? 'ACTIVE • STANDARD' : 'STANDARD'}
                </Text>
              </View>
            )}
          </View>

          {/* Under Review / Order Placement Notice (Shown strictly when NOT approved) */}
          {!isVerified && (
            <View
              style={[
                styles.dpReviewBanner,
                {
                  backgroundColor: isDark ? 'rgba(245, 158, 11, 0.12)' : '#FEF3C7',
                  borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#FDE68A',
                },
              ]}
            >
              <View
                style={[
                  styles.dpReviewIconWrap,
                  { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.2)' : '#FFFFFF' },
                ]}
              >
                <Ionicons name="time-outline" size={18} color={isDark ? '#FCD34D' : '#D97706'} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.dpReviewTitle, { color: isDark ? '#FDE68A' : '#92400E' }]}>
                  Account Under Review
                </Text>
                <Text style={[styles.dpReviewDesc, { color: isDark ? '#FCD34D' : '#78350F' }]}>
                  Your account is currently under review by our verification team. After approval, your account will be able to place orders.
                </Text>
              </View>
            </View>
          )}

          {/* Update Live Profile Photo Action */}
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={handlePhotoCapture}
            disabled={uploadingPhoto}
            style={[
              styles.dpUpdatePhotoBtn,
              {
                backgroundColor: isDark ? 'rgba(37, 99, 235, 0.18)' : '#EFF6FF',
                borderColor: isDark ? 'rgba(96, 165, 250, 0.35)' : '#BFDBFE',
              },
            ]}
          >
            {uploadingPhoto ? (
              <ActivityIndicator size="small" color={isDark ? '#60A5FA' : '#2563EB'} />
            ) : (
              <>
                <Ionicons name="camera-outline" size={15} color={isDark ? '#60A5FA' : '#2563EB'} />
                <Text style={[styles.dpUpdatePhotoBtnText, { color: isDark ? '#93C5FD' : '#2563EB' }]}>
                  {profilePhotoUrl ? 'Update Profile Photo' : 'Take Live Profile Photo'}
                </Text>
              </>
            )}
          </TouchableOpacity>

          {/* Account Metadata Box with Crisp Ionicons */}
          <View
            style={[
              styles.dpAccountMetaBox,
              { borderTopColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#F1E8DF' },
            ]}
          >
            <View style={styles.dpMetaItemRow}>
              <Ionicons name="calendar-outline" size={14} color="#FF5C77" />
              <Text style={[styles.dpMetaLine, { color: isDark ? '#CBD5E1' : '#475569' }]}>
                <Text style={[styles.dpMetaKey, { color: isDark ? '#94A3B8' : '#64748B' }]}>Member Since: </Text>
                <Text style={[styles.dpMetaVal, { color: isDark ? '#F8FAFC' : '#0F172A' }]}>{memberSince || 'Active'}</Text>
              </Text>
            </View>
            <View style={styles.dpMetaItemRow}>
              <Ionicons name="call-outline" size={14} color="#059669" />
              <Text style={[styles.dpMetaLine, { color: isDark ? '#CBD5E1' : '#475569' }]} numberOfLines={1}>
                <Text style={[styles.dpMetaKey, { color: isDark ? '#94A3B8' : '#64748B' }]}>Phone: </Text>
                <Text style={[styles.dpMetaVal, { color: isDark ? '#F8FAFC' : '#0F172A' }]}>{phone || 'Not linked'}</Text>
              </Text>
            </View>
            <View style={styles.dpMetaItemRow}>
              <Ionicons name="mail-outline" size={14} color="#2563EB" />
              <Text style={[styles.dpMetaLine, { color: isDark ? '#CBD5E1' : '#475569' }]} numberOfLines={1}>
                <Text style={[styles.dpMetaKey, { color: isDark ? '#94A3B8' : '#64748B' }]}>Registered Email: </Text>
                <Text style={[styles.dpMetaVal, { color: isDark ? '#F8FAFC' : '#0F172A' }]}>
                  {email || user?.email || 'No email linked'}
                </Text>
              </Text>
            </View>
          </View>

          {/* 3-Column Quick Stats Bar (Delivery Partner Parity) */}
          <View
            style={[
              styles.dpHeroStatsBar,
              {
                backgroundColor: isDark ? 'rgba(30, 41, 59, 0.72)' : '#FFFFFF',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#F3EAE2',
              },
            ]}
          >
            <View style={styles.dpHeroStatItem}>
              <Text
                style={[styles.dpHeroStatVal, { color: isVerified ? '#059669' : '#D97706' }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {isVerified ? 'Enabled' : 'Pending'}
              </Text>
              <Text style={[styles.dpHeroStatLbl, { color: isDark ? '#94A3B8' : '#64748B' }]}>Ordering</Text>
            </View>
            <View style={[styles.dpHeroStatDivider, { backgroundColor: isDark ? 'rgba(255,255,255,0.10)' : '#F1E8DF' }]} />
            <View style={styles.dpHeroStatItem}>
              <Text
                style={[styles.dpHeroStatVal, { color: isDark ? '#F8FAFC' : '#0F172A' }]}
                numberOfLines={1}
              >
                Wholesale
              </Text>
              <Text style={[styles.dpHeroStatLbl, { color: isDark ? '#94A3B8' : '#64748B' }]}>Channel</Text>
            </View>
            <View style={[styles.dpHeroStatDivider, { backgroundColor: isDark ? 'rgba(255,255,255,0.10)' : '#F1E8DF' }]} />
            <View style={styles.dpHeroStatItem}>
              <Text
                style={[styles.dpHeroStatVal, { color: isPremium ? '#D97706' : (isDark ? '#F8FAFC' : '#0F172A') }]}
                numberOfLines={1}
              >
                {isPremium ? 'VIP Gold' : 'Standard'}
              </Text>
              <Text style={[styles.dpHeroStatLbl, { color: isDark ? '#94A3B8' : '#64748B' }]}>Tier</Text>
            </View>
          </View>

          {/* Clean Non-Wrapping Action Buttons: Sync & Edit Profile */}
          <View style={styles.dpCardActionsRow}>
            <TouchableOpacity
              style={[
                styles.dpSyncBtn,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#FFFFFF',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : '#E2E8F0',
                },
              ]}
              onPress={handleSyncData}
              disabled={syncing}
              activeOpacity={0.8}
            >
              {syncing ? (
                <ActivityIndicator size="small" color={isDark ? '#93C5FD' : '#2563EB'} />
              ) : (
                <>
                  <Ionicons name="sync-outline" size={15} color={isDark ? '#E2E8F0' : '#0F172A'} />
                  <Text
                    style={[styles.dpSyncBtnText, { color: isDark ? '#E2E8F0' : '#0F172A' }]}
                    numberOfLines={1}
                  >
                    Sync Data
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.dpEditBtn,
                {
                  backgroundColor: isDark ? '#1D4ED8' : '#0F172A',
                  borderColor: isDark ? '#2563EB' : '#0F172A',
                },
              ]}
              onPress={() => {
                setTempFullName(cleanName);
                setTempPhone(phone);
                setShowEditProfileModal(true);
              }}
              activeOpacity={0.82}
            >
              <Ionicons name="create-outline" size={15} color="#FFFFFF" />
              <Text style={styles.dpEditBtnText} numberOfLines={1}>
                Edit Profile
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.dpLastSyncedCaption, { color: isDark ? '#94A3B8' : '#64748B' }]}>
            Last Synced: {lastUpdated || 'Recently'}
          </Text>
        </View>

        {/* =========================================================================
            QUICK ACTIONS STRIP (Delivery Partner UI Parity)
           ========================================================================= */}
        <View style={styles.dpQuickActionsStrip}>
          {[
            { icon: 'cube-outline' as const, label: 'Orders', target: 'Orders', color: '#2563EB', bg: isDark ? 'rgba(37,99,235,0.18)' : '#EFF6FF' },
            { icon: 'wallet-outline' as const, label: 'Wallet', target: 'Wallet', color: '#059669', bg: isDark ? 'rgba(5,150,105,0.18)' : '#ECFDF5' },
            { icon: 'stats-chart-outline' as const, label: 'Analytics', target: 'Analytics', color: '#4F46E5', bg: isDark ? 'rgba(79,70,229,0.18)' : '#EEF2FF' },
            { icon: 'settings-outline' as const, label: 'Settings', target: 'Settings', color: '#FF5C77', bg: isDark ? 'rgba(255,92,119,0.18)' : '#FFF1F2' },
          ].map((q) => (
            <TouchableOpacity
              key={q.target}
              onPress={() => navigation?.navigate?.(q.target)}
              activeOpacity={0.78}
              style={[
                styles.dpQuickTile,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.86)' : '#FFFFFF',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#F0E6DE',
                },
              ]}
            >
              <View style={[styles.dpQuickTileIcon, { backgroundColor: q.bg }]}>
                <Ionicons name={q.icon} size={18} color={q.color} />
              </View>
              <Text style={[styles.dpQuickTileLabel, { color: isDark ? '#F8FAFC' : '#0F172A' }]}>
                {q.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* =========================================================================
            CARD 2: VIP SUBSCRIPTION HUB (When Premium) OR BUY PREMIUM UPGRADE (When Standard)
           ========================================================================= */}
        {isPremium ? (() => {
          const activeCycle =
            subscriptionHistory.find((s: any) => s?.status === 'ACTIVE') || subscriptionHistory[0];
          const activeCycleInvKey = String(activeCycle?.id || activeCycle?.invoiceNo || 'vip');
          return (
          <View
            style={[
              styles.cardBase,
              styles.vipHubCard,
              {
                backgroundColor: isDark ? 'rgba(15, 23, 42, 0.84)' : 'rgba(255, 255, 255, 0.90)',
                borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : 'rgba(253, 230, 138, 0.85)',
              },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionTitleWithIcon}>
                <View style={styles.goldSquircleIcon}>
                  <Text style={{ fontSize: 16 }}>📦</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sectionTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                    VIP Subscription Hub
                  </Text>
                  <Text style={[styles.sectionSubtitleText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    Active Wholesale Tier Cycle
                  </Text>
                </View>
              </View>
              <View style={styles.activePillBadge}>
                <Text style={styles.activePillBadgeText}>● Active</Text>
              </View>
            </View>

            {/* Inner Card Box */}
            <View
              style={[
                styles.vipInnerBox,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.55)' : 'rgba(255, 255, 255, 0.75)',
                  borderColor: isDark ? 'rgba(251, 191, 36, 0.25)' : 'rgba(253, 230, 138, 0.75)',
                },
              ]}
            >
              <View style={styles.vipInnerTopRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={[styles.vipPlanTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                    {activeCycle?.plan || 'Ashirwad B2B VIP Annual Partner'}
                  </Text>
                  <View style={styles.priorityDispatchBadge}>
                    <Text style={styles.priorityDispatchText}>Priority Dispatch & Credit</Text>
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.vipPriceText}>₹{Number(activeCycle?.amount || 999).toFixed(2)}</Text>
                  <Text style={[styles.vipPriceUnit, isDark && { color: '#fbbf24' }]}>/ yr</Text>
                </View>
              </View>

              {/* 2-Column Dates Box */}
              <View
                style={[
                  styles.datesGridBox,
                  {
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(254, 243, 199, 0.45)',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(253, 230, 138, 0.60)',
                  },
                ]}
              >
                <View style={[styles.dateCol, { paddingRight: 6 }]}>
                  <Text style={styles.dateColLabel}>START DATE</Text>
                  <Text
                    style={[styles.dateColValue, { color: isDark ? '#f8fafc' : '#0f172a' }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {activeCycle?.formattedStartDate || 'Active Cycle'}
                  </Text>
                </View>
                <View style={[styles.dateDivider, { backgroundColor: isDark ? 'rgba(255,255,255,0.12)' : '#fde68a' }]} />
                <View style={[styles.dateCol, { paddingLeft: 6 }]}>
                  <Text style={styles.dateColLabel}>SCHEDULED EXPIRY</Text>
                  <Text
                    style={[styles.dateColValue, { color: isDark ? '#f8fafc' : '#0f172a' }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {activeCycle?.formattedScheduledExpiry || 'Annual Renewal'}
                  </Text>
                </View>
              </View>

              {/* Invoice & Reconciled Row */}
              <View style={styles.invoiceReconcileRow}>
                <Text style={[styles.invoiceNoText, { color: isDark ? '#94a3b8' : '#475569', flexShrink: 1 }]} numberOfLines={1}>
                  INVOICE: {activeCycle?.invoiceNo || (activeUserId ? 'PEP-INV-' + activeUserId.replace(/-/g, '').substring(0, 6).toUpperCase() : 'PEP-INV-ACTIVE')}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={styles.paidReconciledBadge}>
                    <Text style={styles.paidReconciledText}>✓ Paid & Reconciled</Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.vipQuickInvoiceBtn,
                      isDark && { backgroundColor: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.18)' },
                    ]}
                    onPress={() => handleDownloadSubscriptionInvoice(activeCycle)}
                    disabled={downloadingInvoiceId === activeCycleInvKey}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.vipQuickInvoiceBtnText, isDark && { color: '#93c5fd' }]}>
                      {downloadingInvoiceId === activeCycleInvKey ? '...' : '📄 PDF'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* Full-width Orange Button (Strictly for active VIP Premium accounts) */}
            <TouchableOpacity
              style={styles.openVipDashboardBtn}
              onPress={() => navigation.navigate('PremiumDashboard')}
              activeOpacity={0.85}
            >
              <Text style={styles.openVipDashboardBtnText}>
                👑 Open VIP Premium Dashboard →
              </Text>
            </TouchableOpacity>
          </View>
          );
        })() : (
          <View
            style={[
              styles.cardBase,
              styles.premiumCardWrapper,
              isDark && {
                backgroundColor: 'rgba(30, 41, 59, 0.78)',
                borderColor: 'rgba(251, 191, 36, 0.35)',
              },
            ]}
          >
            <View style={[styles.premiumCardHeader, { alignItems: 'flex-start', gap: 10 }]}>
              <View style={[styles.premiumTitleRow, { flex: 1, minWidth: 0 }]}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 11,
                    backgroundColor: isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Ionicons name="sparkles-outline" size={18} color={isDark ? '#FCD34D' : '#B45309'} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={[styles.premiumCardTitle, { fontSize: 16.5 }, isDark && { color: '#fde68a' }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    Buy B2B VIP Premium
                  </Text>
                  <Text
                    style={{ fontSize: 11, fontWeight: '700', color: isDark ? '#94a3b8' : '#92400e', marginTop: 1 }}
                    numberOfLines={1}
                  >
                    Currently on Standard Wholesale Tier
                  </Text>
                </View>
              </View>
              <View style={[styles.pricePill, { flexShrink: 0, paddingHorizontal: 10, paddingVertical: 5 }]}>
                <Text style={[styles.pricePillText, { fontSize: 11 }]}>₹999 / Yr</Text>
              </View>
            </View>

            <Text style={[styles.premiumSubtitle, isDark && { color: '#cbd5e1' }]}>
              Unlock Ashirwad Enterprises VIP wholesale membership privileges for 1 full year across all orders:
            </Text>

            <View style={styles.perksList}>
              <View style={styles.perkItem}>
                <Text style={styles.checkIcon}>✓</Text>
                <Text style={[styles.perkText, isDark && { color: '#e2e8f0' }]}>
                  <Text style={styles.boldText}>5 Free Express Deliveries</Text> every 4 months (15/yr, standard ₹500 freight waived)
                </Text>
              </View>
              <View style={styles.perkItem}>
                <Text style={styles.checkIcon}>✓</Text>
                <Text style={[styles.perkText, isDark && { color: '#e2e8f0' }]}>
                  <Text style={styles.boldText}>Exclusive VIP Auto-Offers & Higher Volume Slabs</Text> on beverages & snacks
                </Text>
              </View>
              <View style={styles.perkItem}>
                <Text style={styles.checkIcon}>✓</Text>
                <Text style={[styles.perkText, isDark && { color: '#e2e8f0' }]}>
                  <Text style={styles.boldText}>Priority Warehouse Dispatch</Text> & Digital VIP Partner QR Pass + GST Invoice
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.upgradeOrangeBtn, (upgrading || processingPayment) && { opacity: 0.7 }]}
              onPress={handleStartRazorpayUpgrade}
              disabled={upgrading || processingPayment}
              activeOpacity={0.85}
            >
              {upgrading || processingPayment ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.upgradeOrangeBtnText}>
                  👑 Buy VIP Premium Account (₹999/yr) →
                </Text>
              )}
            </TouchableOpacity>

            <View
              style={[
                styles.policyNoticeBox,
                isDark && {
                  backgroundColor: 'rgba(245, 158, 11, 0.12)',
                  borderColor: 'rgba(245, 158, 11, 0.30)',
                },
              ]}
            >
              <Text style={styles.policyIcon}>🛡️</Text>
              <Text style={[styles.policyText, isDark && { color: '#fcd34d' }]}>
                Secured by Razorpay. Instant VIP badge, VIP Dashboard & benefits unlock automatically right after payment.
              </Text>
            </View>
          </View>
        )}

        {/* =========================================================================
            CARD 2B: PREMIUM SUBSCRIPTION HISTORY & LIFECYCLE LOG
           ========================================================================= */}
        <View
          style={[
            styles.cardBase,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.84)' : 'rgba(255, 255, 255, 0.90)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.96)',
            },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <View style={[styles.sectionTitleWithIcon, { flex: 1, marginRight: 8 }]}>
              <View style={[styles.docSquircleIcon, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff', borderWidth: 1, borderColor: isDark ? 'rgba(59, 130, 246, 0.3)' : '#bfdbfe' }]}>
                <Text style={{ fontSize: 16 }}>📜</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  Premium Subscription History & Lifecycle Log
                </Text>
                <Text style={styles.sectionSubtitleText}>
                  Complete record of all past and active VIP subscription cycles
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.historyCountRow}>
            <View
              style={[
                styles.historyTotalPill,
                {
                  backgroundColor: subscriptionHistory.length > 0
                    ? (isDark ? 'rgba(59, 130, 246, 0.18)' : '#e0e7ff')
                    : (isDark ? 'rgba(148, 163, 184, 0.14)' : '#f1f5f9'),
                  borderColor: subscriptionHistory.length > 0
                    ? (isDark ? 'rgba(99, 102, 241, 0.35)' : '#c7d2fe')
                    : (isDark ? 'rgba(148, 163, 184, 0.25)' : '#e2e8f0'),
                },
              ]}
            >
              <Text
                style={[
                  styles.historyTotalPillText,
                  {
                    color: subscriptionHistory.length > 0
                      ? (isDark ? '#93c5fd' : '#0a1d53')
                      : (isDark ? '#94a3b8' : '#64748b'),
                  },
                ]}
              >
                {subscriptionHistory.length > 0
                  ? `👑 Total Subscribed: ${subscriptionHistory.length} ${subscriptionHistory.length === 1 ? 'Time' : 'Times'}`
                  : 'Standard Account • 0 Subscriptions'}
              </Text>
            </View>
          </View>

          {loading && subscriptionHistory.length === 0 ? (
            <View
              style={[
                styles.historyEmptyBox,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.50)' : '#f8fafc',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : '#cbd5e1',
                  alignItems: 'center',
                  paddingVertical: 20,
                },
              ]}
            >
              <ActivityIndicator size="small" color="#0284c7" />
              <Text style={[styles.historyEmptySub, { color: isDark ? '#94a3b8' : '#64748b', textAlign: 'center' }]}>
                Syncing subscription cycles & lifecycle records...
              </Text>
            </View>
          ) : subscriptionHistory.length === 0 ? (
            <View
              style={[
                styles.historyEmptyBox,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.50)' : '#f8fafc',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : '#cbd5e1',
                },
              ]}
            >
              <Text style={[styles.historyEmptyTitle, { color: isDark ? '#f8fafc' : '#334155' }]}>
                No previous VIP subscription history on record
              </Text>
              <Text style={[styles.historyEmptySub, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                This account is currently on the Standard B2B tier. When you upgrade to Premium, your 1-year cycles, start/expiry dates, and tax invoices are logged here continuously.
              </Text>
              {!isPremium && (
                <TouchableOpacity
                  style={styles.historyUpgradeBtn}
                  onPress={handleStartRazorpayUpgrade}
                  disabled={upgrading || processingPayment}
                  activeOpacity={0.85}
                >
                  <Text style={styles.historyUpgradeBtnText}>👑 Upgrade (₹999/yr)</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {subscriptionHistory.map((item: any, idx: number) => {
                const isActiveCycle = item.status === 'ACTIVE';
                const isCancelledCycle =
                  item.status === 'USER_CANCELLED' || item.terminationType === 'CANCELLED_BEFORE_EXPIRY';
                const badgeBg = isActiveCycle ? '#ecfdf5' : isCancelledCycle ? '#fef2f2' : '#fffbeb';
                const badgeBorder = isActiveCycle ? '#a7f3d0' : isCancelledCycle ? '#fecaca' : '#fde68a';
                const badgeColor = isActiveCycle ? '#065f46' : isCancelledCycle ? '#991b1b' : '#92400e';
                const invKey = String(item.id || item.invoiceNo || idx);

                return (
                  <View
                    key={invKey}
                    style={[
                      styles.historyCycleCard,
                      {
                        backgroundColor: isDark ? 'rgba(15, 23, 42, 0.58)' : '#f8fafc',
                        borderColor: isActiveCycle
                          ? (isDark ? 'rgba(250, 204, 21, 0.45)' : '#fde047')
                          : (isDark ? 'rgba(255, 255, 255, 0.10)' : '#e2e8f0'),
                      },
                    ]}
                  >
                    <View style={styles.historyCycleTopRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                        <Text style={{ fontSize: 16 }}>{isActiveCycle ? '👑' : isCancelledCycle ? '🚫' : '⌛'}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.historyCycleTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                            Cycle #{item.cycleNumber || (subscriptionHistory.length - idx)}: {item.plan || 'Ashirwad B2B VIP Annual Partner'}
                          </Text>
                          <Text style={[styles.historyCyclePrice, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                            ₹{Number(item.amount || 999).toFixed(2)} / Year
                            {item.membershipId ? ` • ID: ${item.membershipId}` : ''}
                          </Text>
                        </View>
                      </View>

                      <View style={[styles.historyStatusBadge, { backgroundColor: badgeBg, borderColor: badgeBorder }]}>
                        <View style={[styles.historyStatusDot, { backgroundColor: badgeColor }]} />
                        <Text style={[styles.historyStatusText, { color: badgeColor }]} numberOfLines={1}>
                          {isActiveCycle ? 'ACTIVE' : isCancelledCycle ? 'CANCELLED' : 'EXPIRED'}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.historyDatesGrid,
                        {
                          backgroundColor: isDark ? 'rgba(30, 41, 59, 0.72)' : '#ffffff',
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
                        },
                      ]}
                    >
                      <View style={styles.historyGridCell}>
                        <Text style={styles.historyGridLabel}>📅 START DATE (FROM)</Text>
                        <Text style={[styles.historyGridValue, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                          {item.formattedStartDate || 'N/A'}
                        </Text>
                      </View>

                      <View style={styles.historyGridCell}>
                        <Text style={styles.historyGridLabel}>
                          🏁 {isActiveCycle ? 'SCHEDULED EXPIRY' : isCancelledCycle ? 'CANCELLED DATE' : 'EXPIRED DATE'}
                        </Text>
                        <Text
                          style={[
                            styles.historyGridValue,
                            { color: isCancelledCycle ? '#dc2626' : (isDark ? '#93c5fd' : '#0a1d53') },
                          ]}
                        >
                          {isCancelledCycle
                            ? (item.formattedEndDate || 'N/A')
                            : (item.formattedScheduledExpiry || item.formattedEndDate || 'N/A')}
                        </Text>
                      </View>

                      <View style={styles.historyGridCell}>
                        <Text style={styles.historyGridLabel}>⏱️ ACTIVE DURATION</Text>
                        <Text style={[styles.historyGridValue, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                          {item.activeDays || 1} {(item.activeDays || 1) === 1 ? 'Day' : 'Days'}
                        </Text>
                      </View>

                      <View style={styles.historyGridCell}>
                        <Text style={styles.historyGridLabel}>🏷️ INVOICE REF</Text>
                        <Text style={[styles.historyGridValue, { color: isDark ? '#cbd5e1' : '#475569' }]} numberOfLines={1}>
                          {item.invoiceNo || 'PEP-INV-D59A27'}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.historyLifecycleBanner,
                        {
                          backgroundColor: isActiveCycle
                            ? (isDark ? 'rgba(245, 158, 11, 0.14)' : 'rgba(254, 243, 199, 0.45)')
                            : isCancelledCycle
                              ? (isDark ? 'rgba(239, 68, 68, 0.14)' : '#fff1f2')
                              : (isDark ? 'rgba(255, 255, 255, 0.05)' : '#f1f5f9'),
                          borderColor: isActiveCycle
                            ? (isDark ? 'rgba(251, 191, 36, 0.35)' : '#fde68a')
                            : isCancelledCycle
                              ? (isDark ? 'rgba(248, 113, 113, 0.35)' : '#fecdd3')
                              : (isDark ? 'rgba(255, 255, 255, 0.10)' : '#e2e8f0'),
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 13 }}>{isActiveCycle ? 'ℹ️' : isCancelledCycle ? '⚠️' : '✓'}</Text>
                      <Text style={[styles.historyLifecycleText, { color: isCancelledCycle ? '#b91c1c' : (isDark ? '#cbd5e1' : '#475569') }]}>
                        <Text style={{ fontWeight: '800' }}>Lifecycle Status: </Text>
                        {item.cancellationReason ||
                          item.terminationDetail ||
                          item.statusLabel ||
                          (isActiveCycle
                            ? 'Active 1-Year term. Automatically reverts to Standard tier at 12:00 AM on expiry date.'
                            : 'Completed.')}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={[
                        styles.historyInvoiceBtn,
                        {
                          backgroundColor: isDark ? '#1e293b' : '#ffffff',
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.16)' : '#cbd5e1',
                        },
                      ]}
                      onPress={() => handleDownloadSubscriptionInvoice(item)}
                      disabled={downloadingInvoiceId === invKey}
                      activeOpacity={0.8}
                    >
                      {downloadingInvoiceId === invKey ? (
                        <ActivityIndicator size="small" color="#0a1d53" />
                      ) : (
                        <Text style={[styles.historyInvoiceBtnText, { color: isDark ? '#93c5fd' : '#0a1d53' }]}>
                          📄 Download Tax Invoice PDF
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* =========================================================================
            CARD 3: DOCUMENT VERIFICATION (Statutory KYC Vault - New Glass UI)
           ========================================================================= */}
        <View
          style={[
            styles.cardBase,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.84)' : 'rgba(255, 255, 255, 0.90)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.96)',
            },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithIcon}>
              <View
                style={[
                  styles.docSquircleIcon,
                  {
                    backgroundColor: isDark ? 'rgba(59, 130, 246, 0.18)' : '#eff6ff',
                    borderWidth: 1,
                    borderColor: isDark ? 'rgba(96, 165, 250, 0.35)' : '#bfdbfe',
                  },
                ]}
              >
                <Text style={{ fontSize: 18 }}>🛡️</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.sectionTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  Document Verification
                </Text>
                <Text style={[styles.sectionSubtitleText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  Encrypted Statutory KYC Vault
                </Text>
              </View>
            </View>
            {(() => {
              const docStatus = getOverallDocStatus();
              return (
                <View style={[styles.pendingReviewBadge, { backgroundColor: docStatus.bg, borderColor: docStatus.border }]}>
                  <Text style={[styles.pendingReviewBadgeText, { color: docStatus.color }]} numberOfLines={1}>
                    ● {docStatus.label}
                  </Text>
                </View>
              );
            })()}
          </View>

          {/* KYC Progress Meter + 3-Step Checklist Strip */}
          {(() => {
            const slots = [
              { label: 'Aadhaar', doc: aadhaarDoc },
              { label: 'PAN', doc: panDoc },
              { label: 'GST', doc: gstDoc },
            ];
            const approvedCnt = slots.filter((s) => s.doc?.status === 'Approved').length;
            const submittedCnt = slots.filter((s) => s.doc?.status === 'Approved' || s.doc?.status === 'Pending').length;
            const pct = Math.round((approvedCnt / 3) * 100);
            const submittedPct = Math.round((submittedCnt / 3) * 100);
            return (
              <View
                style={[
                  styles.kycMeterBox,
                  {
                    backgroundColor: isDark ? 'rgba(30, 41, 59, 0.70)' : '#f8fafc',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#e2e8f0',
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8 }}>
                  <Text
                    style={{ flex: 1, fontSize: 11.5, fontWeight: '800', color: isDark ? '#e2e8f0' : '#334155' }}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    KYC Completion • {submittedCnt}/3 Uploaded • {approvedCnt}/3 Verified
                  </Text>
                  <View
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 2.5,
                      borderRadius: 999,
                      backgroundColor: approvedCnt === 3
                        ? (isDark ? 'rgba(16,185,129,0.2)' : '#dcfce7')
                        : (isDark ? 'rgba(59,130,246,0.2)' : '#dbeafe'),
                    }}
                  >
                    <Text style={{ fontSize: 10.5, fontWeight: '900', color: approvedCnt === 3 ? '#059669' : '#004b93' }}>
                      {pct}%
                    </Text>
                  </View>
                </View>

                <View style={[styles.kycMeterTrack, { backgroundColor: isDark ? '#1e293b' : '#e2e8f0' }]}>
                  <View
                    style={[
                      styles.kycMeterPendingFill,
                      { width: `${submittedPct}%`, backgroundColor: '#93c5fd' },
                    ]}
                  />
                  <View
                    style={[
                      styles.kycMeterApprovedFill,
                      { width: `${pct}%`, backgroundColor: '#10b981' },
                    ]}
                  />
                </View>

                <View style={styles.kycMiniStepsRow}>
                  {slots.map((s) => {
                    const ok = s.doc?.status === 'Approved';
                    const rev = s.doc?.status === 'Pending';
                    return (
                      <View key={s.label} style={styles.kycMiniStepItem}>
                        <View
                          style={[
                            styles.kycMiniStepDot,
                            { backgroundColor: ok ? '#10b981' : rev ? '#f59e0b' : (isDark ? '#475569' : '#cbd5e1') },
                          ]}
                        />
                        <Text
                          style={[
                            styles.kycMiniStepText,
                            { color: ok ? '#059669' : rev ? '#d97706' : (isDark ? '#94a3b8' : '#64748b') },
                          ]}
                        >
                          {s.label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            );
          })()}

          {/* 3 Modern Full-Width Document Cards */}
          <View style={styles.docsList}>
            {renderDocRow('aadhaar', 'Aadhaar Card', '🪪', aadhaarDoc, '#f3e8ff', true)}
            {renderDocRow('pan', 'PAN Card', '💳', panDoc, '#fef3c7', true)}
            {renderDocRow('gst_certificate', 'GST Certificate', '📜', gstDoc, '#ffedd5', false)}
          </View>
        </View>

        {/* =========================================================================
            CARD 4: DELIVERY ADDRESS (New Glass UI — Clean Primary Destination Card)
           ========================================================================= */}
        <View
          style={[
            styles.cardBase,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.84)' : 'rgba(255, 255, 255, 0.90)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.96)',
            },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithIcon}>
              <Text style={{ fontSize: 16, marginRight: 8 }}>📍</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  Delivery Address
                </Text>
                <Text style={[styles.sectionSubtitleText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  Primary Warehouse / Shop Destination
                </Text>
              </View>
            </View>
          </View>

          {addresses.length === 0 ? (
            <View
              style={[
                styles.emptyAddressContainer,
                {
                  backgroundColor: isDark ? 'rgba(30, 41, 59, 0.55)' : '#f8fafc',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
                  borderRadius: 14,
                  borderWidth: 1,
                },
              ]}
            >
              <Text style={{ fontSize: 24, marginBottom: 8 }}>🚚</Text>
              <Text style={[styles.emptyAddressDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                No address on file. Please add your registered warehouse or shop delivery address to streamline dispatch routing.
              </Text>
              <TouchableOpacity
                style={styles.addAddressPrimaryBtn}
                onPress={handleOpenAddAddress}
                activeOpacity={0.85}
              >
                <Text style={styles.addAddressPrimaryBtnText}>+ Add Delivery Address</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.addressList}>
              {(() => {
                const defIdx = addresses.findIndex((a) => Boolean(a.is_default));
                const activeDefaultIndex = defIdx >= 0 ? defIdx : 0;

                return addresses.map((addr, idx) => {
                  const isThisDefault = idx === activeDefaultIndex;
                  return (
                    <View
                      key={addr.id || idx}
                      style={[
                        styles.savedAddressCard,
                        {
                          backgroundColor: isDark ? 'rgba(30, 41, 59, 0.60)' : '#f8fafc',
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#e2e8f0',
                        },
                        isThisDefault && styles.defaultAddressCardHighlight,
                        isThisDefault && isDark && { backgroundColor: 'rgba(30, 58, 138, 0.25)', borderColor: 'rgba(96, 165, 250, 0.45)' },
                      ]}
                    >
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text style={[styles.addressText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>{addr.address_line}</Text>
                        <Text style={[styles.addressSubText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                          {addr.district || addr.city}, {addr.state} - {addr.pincode}
                        </Text>
                        {Number.isFinite(Number(addr.latitude)) && Number.isFinite(Number(addr.longitude)) && Number(addr.latitude) !== 0 ? (
                          <Text style={{ fontSize: 10.5, fontWeight: '700', color: isDark ? '#6ee7b7' : '#047857', marginTop: 3 }}>
                            📍 Doorstep Pin: {Number(addr.latitude).toFixed(5)}, {Number(addr.longitude).toFixed(5)}
                          </Text>
                        ) : (
                          <Text style={{ fontSize: 10.5, fontWeight: '600', color: isDark ? '#fbbf24' : '#b45309', marginTop: 3 }}>
                            🗺️ Tap ✏️ to confirm doorstep map pin
                          </Text>
                        )}
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {isThisDefault ? (
                          <View style={styles.defaultPill}>
                            <Text style={styles.defaultPillText}>Default</Text>
                          </View>
                        ) : (
                          <TouchableOpacity
                            style={styles.setDefaultBtn}
                            onPress={() => handleSetDefaultAddress(addr.id)}
                            activeOpacity={0.7}
                          >
                            <Text style={styles.setDefaultBtnText}>Set Default</Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          style={[
                            styles.editAddressBtn,
                            isDark && { backgroundColor: 'rgba(59, 130, 246, 0.16)', borderColor: 'rgba(96, 165, 250, 0.35)' },
                          ]}
                          onPress={() => handleOpenEditAddress(addr)}
                          activeOpacity={0.7}
                        >
                          <Text style={{ fontSize: 12 }}>✏️</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.deleteAddressBtn}
                          onPress={() => handleDeleteAddress(addr.id)}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.deleteAddressBtnText}>🗑️</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                });
              })()}
            </View>
          )}
        </View>

        {/* =========================================================================
            CARD 5: BANK ACCOUNT DETAILS (New Glass UI)
           ========================================================================= */}
        <View
          style={[
            styles.cardBase,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.84)' : 'rgba(255, 255, 255, 0.90)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.96)',
            },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <View style={[styles.sectionTitleWithIcon, { flex: 1 }]}>
              <View style={[styles.bankSquircleIcon, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(254, 243, 199, 0.75)' }]}>
                <Text style={{ fontSize: 16 }}>🏛️</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  Bank Account Details
                </Text>
                <Text style={styles.sectionSubtitleText}>Payouts, Khata & VIP Rebate Reversal</Text>
              </View>
            </View>
            {bankStatus !== 'none' && (
              <View
                style={[
                  styles.pendingReviewBadge,
                  bankStatus === 'approved'
                    ? { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }
                    : bankStatus === 'rejected'
                      ? { backgroundColor: '#fef2f2', borderColor: '#fecaca' }
                      : { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
                ]}
              >
                <Text
                  style={[
                    styles.pendingReviewBadgeText,
                    bankStatus === 'approved'
                      ? { color: '#059669' }
                      : bankStatus === 'rejected'
                        ? { color: '#dc2626' }
                        : { color: '#d97706' },
                  ]}
                >
                  {bankStatus === 'approved' ? '✓ APPROVED' : bankStatus === 'rejected' ? '✕ REJECTED' : '● IN REVIEW'}
                </Text>
              </View>
            )}
          </View>

            {bankStatus !== 'none' && (
              <View
                style={[
                  styles.bankSavedBanner,
                  bankStatus === 'approved'
                    ? { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.14)' : '#f0fdf4', borderColor: isDark ? 'rgba(52, 211, 153, 0.35)' : '#bbf7d0' }
                    : bankStatus === 'rejected'
                      ? { backgroundColor: isDark ? 'rgba(239, 68, 68, 0.14)' : '#fef2f2', borderColor: isDark ? 'rgba(248, 113, 113, 0.35)' : '#fecaca' }
                      : { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.14)' : '#fffbeb', borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#fde68a' },
                ]}
              >
                <Text
                  style={[
                    styles.bankSavedBannerText,
                    bankStatus === 'approved'
                      ? { color: isDark ? '#6ee7b7' : '#166534' }
                      : bankStatus === 'rejected'
                        ? { color: isDark ? '#fca5a5' : '#b91c1c' }
                        : { color: isDark ? '#fcd34d' : '#92400e' },
                  ]}
                >
                  {bankStatus === 'approved'
                    ? '✓ Bank account approved for refunds, payouts & VIP rebate settlements.'
                    : bankStatus === 'rejected'
                      ? `✕ Verification feedback: ${bankRejectionReason || 'Please check details and re-submit.'}`
                      : '⏳ Submitted for admin verification. You can update details anytime before approval.'}
                </Text>
              </View>
            )}

          {/* Form Fields */}
          <View style={styles.bankForm}>
            <Text style={[styles.inputLabelText, { color: isDark ? '#cbd5e1' : '#334155' }]}>Account Holder Name *</Text>
            <TextInput
              style={[
                styles.formInput,
                {
                  color: isDark ? '#f8fafc' : '#0f172a',
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.50)' : 'rgba(255, 255, 255, 0.75)',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(203, 213, 225, 0.80)',
                },
              ]}
              value={accountHolderName}
              onChangeText={setAccountHolderName}
              placeholder="Enter registered account holder name"
              placeholderTextColor="#94a3b8"
            />

            <Text style={[styles.inputLabelText, { marginTop: 12, color: isDark ? '#cbd5e1' : '#334155' }]}>IFSC Code *</Text>
            <View style={styles.ifscRow}>
              <TextInput
                style={[
                  styles.formInput,
                  styles.ifscInputFlex,
                  {
                    color: isDark ? '#f8fafc' : '#0f172a',
                    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.50)' : 'rgba(255, 255, 255, 0.75)',
                    borderColor: ifscError ? '#ef4444' : isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(203, 213, 225, 0.80)',
                  },
                ]}
                value={ifscCode}
                onChangeText={(t) => {
                  setIfscCode(t.toUpperCase());
                  setIfscVerified(false);
                  setIfscError('');
                }}
                autoCapitalize="characters"
                placeholder="E.G. SBIN0001934"
                placeholderTextColor="#94a3b8"
              />
              <TouchableOpacity
                style={styles.ifscVerifyNavyBtn}
                onPress={handleVerifyIfsc}
                disabled={verifyingIfsc || !ifscCode}
                activeOpacity={0.8}
              >
                {verifyingIfsc ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.ifscVerifyNavyText}>Verify</Text>
                )}
              </TouchableOpacity>
            </View>
            {ifscError ? <Text style={styles.fieldErrorText}>{ifscError}</Text> : null}
            {ifscVerified ? (
              <Text style={styles.fieldSuccessText}>
                ✓ IFSC Verified{bankName ? ` • ${bankName}${branchName ? ` (${branchName})` : ''}` : ''}
              </Text>
            ) : null}
            {ifscVerified && branchAddress ? (
              <Text style={{ fontSize: 10.5, color: isDark ? '#94a3b8' : '#64748b', marginTop: -4 }}>
                {branchAddress}
              </Text>
            ) : null}

            <Text style={[styles.inputLabelText, { marginTop: 12, color: isDark ? '#cbd5e1' : '#334155' }]}>Bank Name *</Text>
            <TextInput
              style={[
                styles.formInput,
                {
                  color: isDark ? '#f8fafc' : '#0f172a',
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.50)' : 'rgba(255, 255, 255, 0.75)',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(203, 213, 225, 0.80)',
                },
              ]}
              value={bankName}
              onChangeText={setBankName}
              placeholder="Verify IFSC or enter bank name"
              placeholderTextColor="#94a3b8"
            />

            <Text style={[styles.inputLabelText, { marginTop: 12, color: isDark ? '#cbd5e1' : '#334155' }]}>Branch Name (Optional)</Text>
            <TextInput
              style={[
                styles.formInput,
                {
                  color: isDark ? '#f8fafc' : '#0f172a',
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.50)' : 'rgba(255, 255, 255, 0.75)',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(203, 213, 225, 0.80)',
                },
              ]}
              value={branchName}
              onChangeText={setBranchName}
              placeholder="Branch office"
              placeholderTextColor="#94a3b8"
            />

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
              <Text style={[styles.inputLabelText, { color: isDark ? '#cbd5e1' : '#334155' }]}>Account Number *</Text>
              <TouchableOpacity onPress={() => setShowAccountNumber((v) => !v)} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#0284c7' }}>
                  {showAccountNumber ? '🙈 Hide' : '👁️ Show'}
                </Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={[
                styles.formInput,
                {
                  color: isDark ? '#f8fafc' : '#0f172a',
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.50)' : 'rgba(255, 255, 255, 0.75)',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(203, 213, 225, 0.80)',
                },
              ]}
              value={accountNumber}
              onChangeText={setAccountNumber}
              keyboardType="number-pad"
              secureTextEntry={!showAccountNumber}
              placeholder="Enter account number"
              placeholderTextColor="#94a3b8"
            />

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
              <Text style={[styles.inputLabelText, { color: isDark ? '#cbd5e1' : '#334155' }]}>Confirm Account Number *</Text>
              {confirmAccountNumber.length > 0 && (
                <Text
                  style={{
                    fontSize: 10.5,
                    fontWeight: '700',
                    color: accountNumber.trim() === confirmAccountNumber.trim() ? '#16a34a' : '#ef4444',
                  }}
                >
                  {accountNumber.trim() === confirmAccountNumber.trim() ? '✓ Matched' : '✕ Mismatch'}
                </Text>
              )}
            </View>
            <TextInput
              style={[
                styles.formInput,
                {
                  color: isDark ? '#f8fafc' : '#0f172a',
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.50)' : 'rgba(255, 255, 255, 0.75)',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(203, 213, 225, 0.80)',
                },
              ]}
              value={confirmAccountNumber}
              onChangeText={setConfirmAccountNumber}
              keyboardType="number-pad"
              placeholder="Confirm account number"
              placeholderTextColor="#94a3b8"
            />

            <Text style={[styles.inputLabelText, { marginTop: 12, color: isDark ? '#cbd5e1' : '#334155' }]}>UPI ID (Optional)</Text>
            <TextInput
              style={[
                styles.formInput,
                {
                  color: isDark ? '#f8fafc' : '#0f172a',
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.50)' : 'rgba(255, 255, 255, 0.75)',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(203, 213, 225, 0.80)',
                },
              ]}
              value={upiId}
              onChangeText={setUpiId}
              placeholder="username@bank"
              placeholderTextColor="#94a3b8"
            />

            {/* Save Bank Details Button */}
            <TouchableOpacity
              style={styles.saveBankOrangeBtn}
              onPress={handleSaveBankDetails}
              disabled={savingBank}
              activeOpacity={0.85}
            >
              {savingBank ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.saveBankOrangeText}>🔒 SAVE BANK DETAILS</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* =========================================================================
            CARD 6: SUPPORT, SETTINGS & SIGN OUT (New Glass UI)
           ========================================================================= */}
        <View
          style={[
            styles.cardBase,
            styles.menuGroupCard,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.84)' : 'rgba(255, 255, 255, 0.90)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.96)',
            },
          ]}
        >
          <TouchableOpacity
            style={styles.menuRowItem}
            onPress={() => navigation?.navigate?.('Settings')}
            activeOpacity={0.7}
          >
            <View style={[styles.menuSquircleIcon, { backgroundColor: isDark ? 'rgba(99, 102, 241, 0.18)' : '#eef2ff' }]}>
              <Text style={{ fontSize: 16 }}>⚙️</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Settings & Security Center
              </Text>
              <Text style={styles.menuSubtitleText}>App lock, active sessions, delivery hubs & theme</Text>
            </View>
            <Text style={styles.menuChevron}>›</Text>
          </TouchableOpacity>

          <View style={[styles.menuDivider, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(226, 232, 240, 0.70)' }]} />
          <TouchableOpacity
            style={styles.menuRowItem}
            onPress={() => navigation?.navigate?.('SupportTicket')}
            activeOpacity={0.7}
          >
            <View style={[styles.menuSquircleIcon, { backgroundColor: isDark ? 'rgba(2, 132, 199, 0.15)' : 'rgba(240, 249, 255, 0.85)' }]}>
              <Text style={{ fontSize: 16 }}>💡</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Support & Help Desk
              </Text>
              <Text style={styles.menuSubtitleText}>24/7 dedicated wholesale assistance hotline</Text>
            </View>
            <Text style={styles.menuChevron}>›</Text>
          </TouchableOpacity>

          <View style={[styles.menuDivider, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(226, 232, 240, 0.70)' }]} />

          <TouchableOpacity
            style={styles.menuRowItem}
            onPress={() => setShowEmailSupportModal(true)}
            activeOpacity={0.7}
          >
            <View style={[styles.menuSquircleIcon, { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : 'rgba(236, 253, 245, 0.85)' }]}>
              <Text style={{ fontSize: 16 }}>✉️</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                Email Distributor Support
              </Text>
              <Text style={styles.menuSubtitleText}>Send priority commercial queries directly to admin desk</Text>
            </View>
            <Text style={styles.menuChevron}>›</Text>
          </TouchableOpacity>

          <View style={[styles.menuDivider, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(226, 232, 240, 0.70)' }]} />

          <TouchableOpacity
            style={styles.menuRowItem}
            onPress={() =>
              Alert.alert('Sign Out', 'Are you sure you want to sign out of your B2B partner session?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Sign Out', style: 'destructive', onPress: () => logout() },
              ])
            }
            activeOpacity={0.7}
          >
            <View style={[styles.menuSquircleIcon, { backgroundColor: isDark ? 'rgba(239, 68, 68, 0.15)' : 'rgba(254, 242, 242, 0.85)' }]}>
              <Text style={{ fontSize: 16 }}>🚪</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitleText, { color: '#ef4444' }]}>
                Sign Out of Account
              </Text>
              <Text style={styles.menuSubtitleText}>Active B2B session on this portal</Text>
            </View>
            <Text style={styles.menuChevron}>›</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* =========================================================================
          RAZORPAY CHECKOUT MODAL (Official Mobile Flow)
         ========================================================================= */}
      <AshirwadRazorpayModal
        visible={showRazorpayModal}
        options={razorpayOptions}
        onSuccess={handleRazorpaySuccess}
        onError={handleRazorpayError}
        onDismiss={handleRazorpayDismiss}
      />

      {/* =========================================================================
          CELEBRATION SUCCESS MODAL
         ========================================================================= */}
      <Modal
        visible={showSuccessModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowSuccessModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.successModalCard, isDark && { backgroundColor: '#1e293b', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }]}>
            <Text style={styles.successEmoji}>👑</Text>
            <Text style={[styles.successTitle, isDark && { color: '#f8fafc' }]}>Premium Upgrade Successful!</Text>
            <Text style={[styles.successSubtitle, isDark && { color: '#94a3b8' }]}>
              Welcome to Ashirwad Enterprises B2B VIP Premium Partner status.
            </Text>

            <View style={[styles.successDetailsBox, isDark && { backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.1)' }]}>
              <View style={styles.successDetailRow}>
                <Text style={styles.successDetailLabel}>INVOICE NO.</Text>
                <Text style={[styles.successDetailValue, isDark && { color: '#f8fafc' }]}>{successData?.invoiceNumber}</Text>
              </View>
              <View style={styles.successDetailRow}>
                <Text style={styles.successDetailLabel}>PAYMENT ID</Text>
                <Text style={[styles.successDetailValue, isDark && { color: '#f8fafc' }]}>{successData?.paymentId}</Text>
              </View>
              <View style={styles.successDetailRow}>
                <Text style={styles.successDetailLabel}>AMOUNT PAID</Text>
                <Text style={[styles.successDetailValue, isDark && { color: '#f8fafc' }]}>₹999.00</Text>
              </View>
              <View style={styles.successDetailRow}>
                <Text style={styles.successDetailLabel}>VALIDITY</Text>
                <Text style={[styles.successDetailValue, isDark && { color: '#f8fafc' }]}>365 Days (1 Full Year)</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.goToDashboardBtn}
              onPress={() => {
                setShowSuccessModal(false);
                navigation.navigate('PremiumDashboard');
              }}
            >
              <Text style={styles.goToDashboardBtnText}>👑 Open VIP Premium Dashboard</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dismissSuccessBtn}
              onPress={() => setShowSuccessModal(false)}
            >
              <Text style={[styles.dismissSuccessText, isDark && { color: '#cbd5e1' }]}>Return to Profile</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* =========================================================================
          PROFILE DETAILS (FULL NAME & PHONE) EDIT MODAL
         ========================================================================= */}
      <Modal
        visible={showEditProfileModal || showPhoneModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => {
          Keyboard.dismiss();
          setShowEditProfileModal(false);
          setShowPhoneModal(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.editPhoneCard, isDark && { backgroundColor: '#1e293b', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }]}>
              <Text style={[styles.editPhoneTitle, isDark && { color: '#f8fafc' }]}>Edit Profile Details</Text>

              <Text style={[styles.modalInputLabel, isDark && { color: '#94a3b8' }]}>Full Name</Text>
              <TextInput
                style={[styles.phoneInput, isDark && { backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.14)', color: '#f8fafc' }]}
                value={tempFullName}
                onChangeText={setTempFullName}
                placeholder="e.g. Ashirwad Kumar"
                placeholderTextColor="#94a3b8"
              />

              <Text style={[styles.modalInputLabel, { marginTop: 8 }, isDark && { color: '#94a3b8' }]}>Phone Number</Text>
              <TextInput
                style={[styles.phoneInput, isDark && { backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.14)', color: '#f8fafc' }]}
                value={tempPhone}
                onChangeText={setTempPhone}
                keyboardType="phone-pad"
                placeholder="+91 62043 21382"
                placeholderTextColor="#94a3b8"
              />

              <View style={styles.modalButtonsRow}>
                <TouchableOpacity
                  style={styles.cancelModalBtn}
                  onPress={() => {
                    Keyboard.dismiss();
                    setShowEditProfileModal(false);
                    setShowPhoneModal(false);
                  }}
                >
                  <Text style={[styles.cancelModalText, isDark && { color: '#94a3b8' }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.saveModalBtn}
                  onPress={() => {
                    Keyboard.dismiss();
                    handleSaveProfileDetails();
                  }}
                  disabled={savingProfile}
                >
                  <Text style={styles.saveModalText}>
                    {savingProfile ? 'Saving...' : 'Save to Database'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* =========================================================================
          ADD / EDIT ADDRESS & DOORSTEP PIN MODAL (Advanced Glass Sheet + KeyboardSafe)
         ========================================================================= */}
      <Modal
        visible={showAddAddressModal}
        animationType="slide"
        transparent={true}
        statusBarTranslucent={true}
        onRequestClose={() => {
          Keyboard.dismiss();
          setShowAddAddressModal(false);
          setEditingAddressId(null);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.addrSheetCard,
                {
                  backgroundColor: isDark ? '#0f172a' : '#ffffff',
                  borderColor: isDark ? 'rgba(255,255,255,0.16)' : '#e2e8f0',
                },
              ]}
            >
              <View style={[styles.sheetGrabHandle, { backgroundColor: isDark ? '#334155' : '#cbd5e1' }]} />

              {/* Sheet Header */}
              <View style={[styles.addrSheetHeader, { borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9' }]}>
                <View
                  style={[
                    styles.addrSheetIconBadge,
                    {
                      backgroundColor: isDark ? 'rgba(234, 88, 12, 0.18)' : '#fff7ed',
                      borderColor: isDark ? 'rgba(251, 146, 60, 0.35)' : '#fed7aa',
                    },
                  ]}
                >
                  <Text style={{ fontSize: 18 }}>📍</Text>
                </View>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={[styles.addrSheetTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                    {editingAddressId ? 'Edit Delivery Address & Pin' : 'Add Delivery Address & Pin'}
                  </Text>
                  <Text style={[styles.addrSheetSub, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                    Exact GPS & map pin linked for doorstep dispatch
                  </Text>
                </View>
                {isAddrKeyboardVisible && (
                  <TouchableOpacity
                    onPress={() => Keyboard.dismiss()}
                    style={[
                      styles.addrKbDoneBtn,
                      {
                        backgroundColor: isDark ? '#1e293b' : '#eff6ff',
                        borderColor: isDark ? '#334155' : '#bfdbfe',
                      },
                    ]}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={[styles.addrKbDoneText, { color: isDark ? '#60a5fa' : '#004b93' }]}>Done</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={() => {
                    Keyboard.dismiss();
                    setShowAddAddressModal(false);
                    setEditingAddressId(null);
                  }}
                  style={[
                    styles.addrSheetCloseCircle,
                    { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' },
                  ]}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '900', color: isDark ? '#e2e8f0' : '#475569' }}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* Scrollable Form Fields */}
              <ScrollView
                ref={addrModalScrollRef}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                contentContainerStyle={styles.addrSheetScrollContent}
              >
                <AddressPinStatusCard
                  latitude={newLatitude}
                  longitude={newLongitude}
                  locationSource={newLocationSource}
                  gpsStatus={pinGpsStatus}
                  gpsError={pinGpsError}
                  onOpenMapPicker={() => {
                    Keyboard.dismiss();
                    setPinPickerVisible(true);
                  }}
                  onRequestLiveGps={() => {
                    Keyboard.dismiss();
                    detectLiveAddressPin(true, true);
                  }}
                />

                {/* Field 1: Street / Shop Address */}
                <View style={styles.addrFieldGroup}>
                  <Text style={[styles.addrFieldLabel, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                    SHOP / STREET ADDRESS <Text style={{ color: '#ea580c' }}>*</Text>
                  </Text>
                  <TextInput
                    style={[
                      styles.addrTextInput,
                      styles.addrTextInputMulti,
                      {
                        backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                        borderColor: isDark ? '#334155' : '#cbd5e1',
                        color: isDark ? '#f8fafc' : '#0f172a',
                      },
                    ]}
                    value={newStreet}
                    onChangeText={setNewStreet}
                    placeholder="e.g. Shop 14, Main Market, Ashok Rajpath"
                    placeholderTextColor="#94a3b8"
                    returnKeyType="next"
                    blurOnSubmit={false}
                    onFocus={() => {
                      setTimeout(() => addrModalScrollRef.current?.scrollTo({ y: 90, animated: true }), 120);
                    }}
                    onSubmitEditing={() => addrCityInputRef.current?.focus()}
                  />
                </View>

                {/* Field 2 & 3: City + State Side-by-Side */}
                <View style={styles.addrTwoColRow}>
                  <View style={[styles.addrFieldGroup, { flex: 1 }]}>
                    <Text style={[styles.addrFieldLabel, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                      CITY / DISTRICT <Text style={{ color: '#ea580c' }}>*</Text>
                    </Text>
                    <TextInput
                      ref={addrCityInputRef}
                      style={[
                        styles.addrTextInput,
                        {
                          backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                          borderColor: isDark ? '#334155' : '#cbd5e1',
                          color: isDark ? '#f8fafc' : '#0f172a',
                        },
                      ]}
                      value={newCity}
                      onChangeText={setNewCity}
                      placeholder="Patna"
                      placeholderTextColor="#94a3b8"
                      returnKeyType="next"
                      blurOnSubmit={false}
                      onFocus={() => {
                        setTimeout(() => addrModalScrollRef.current?.scrollTo({ y: 175, animated: true }), 120);
                      }}
                      onSubmitEditing={() => addrStateInputRef.current?.focus()}
                    />
                  </View>

                  <View style={[styles.addrFieldGroup, { flex: 1 }]}>
                    <Text style={[styles.addrFieldLabel, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                      STATE <Text style={{ color: '#ea580c' }}>*</Text>
                    </Text>
                    <TextInput
                      ref={addrStateInputRef}
                      style={[
                        styles.addrTextInput,
                        {
                          backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                          borderColor: isDark ? '#334155' : '#cbd5e1',
                          color: isDark ? '#f8fafc' : '#0f172a',
                        },
                      ]}
                      value={newState}
                      onChangeText={setNewState}
                      placeholder="Bihar"
                      placeholderTextColor="#94a3b8"
                      returnKeyType="next"
                      blurOnSubmit={false}
                      onFocus={() => {
                        setTimeout(() => addrModalScrollRef.current?.scrollTo({ y: 175, animated: true }), 120);
                      }}
                      onSubmitEditing={() => addrPinInputRef.current?.focus()}
                    />
                  </View>
                </View>

                {/* Field 4: Pincode */}
                <View style={styles.addrFieldGroup}>
                  <Text style={[styles.addrFieldLabel, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                    6-DIGIT PINCODE <Text style={{ color: '#ea580c' }}>*</Text>
                  </Text>
                  <TextInput
                    ref={addrPinInputRef}
                    style={[
                      styles.addrTextInput,
                      {
                        backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                        borderColor: isDark ? '#334155' : '#cbd5e1',
                        color: isDark ? '#f8fafc' : '#0f172a',
                      },
                    ]}
                    value={newPincode}
                    onChangeText={(txt) => setNewPincode(txt.replace(/\D/g, '').slice(0, 6))}
                    keyboardType="number-pad"
                    maxLength={6}
                    returnKeyType="done"
                    onFocus={() => {
                      setTimeout(() => addrModalScrollRef.current?.scrollToEnd({ animated: true }), 120);
                    }}
                    onSubmitEditing={() => Keyboard.dismiss()}
                    placeholder="800001"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </ScrollView>

              {/* Sticky Footer Actions */}
              <View
                style={[
                  styles.addrSheetFooter,
                  {
                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                    borderTopColor: isDark ? 'rgba(255,255,255,0.08)' : '#f1f5f9',
                    paddingBottom: isAddrKeyboardVisible ? 12 : Platform.OS === 'ios' ? 24 : 14,
                  },
                ]}
              >
                <TouchableOpacity
                  style={[
                    styles.addrCancelBtn,
                    {
                      backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                      borderColor: isDark ? '#334155' : '#cbd5e1',
                    },
                  ]}
                  onPress={() => {
                    Keyboard.dismiss();
                    setShowAddAddressModal(false);
                    setEditingAddressId(null);
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.addrCancelBtnText, { color: isDark ? '#cbd5e1' : '#334155' }]}>
                    Cancel
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.addrSaveBtn, savingAddress && { opacity: 0.7 }]}
                  onPress={() => {
                    Keyboard.dismiss();
                    handleSaveAddress();
                  }}
                  disabled={savingAddress}
                  activeOpacity={0.85}
                >
                  {savingAddress ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Text style={styles.addrSaveBtnText}>
                      {editingAddressId ? '✓ Update Address & Pin' : '✓ Save Address & Pin'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <AddressPinPickerModal
        visible={pinPickerVisible}
        initialLatitude={newLatitude}
        initialLongitude={newLongitude}
        initialSource={newLocationSource}
        addressHint={{ street: newStreet, district: newCity, state: newState, pincode: newPincode }}
        onConfirm={(res: ConfirmedPinResult) => {
          const pinMoved =
            newLatitude === null ||
            newLongitude === null ||
            Math.abs(newLatitude - res.latitude) > 0.0005 ||
            Math.abs(newLongitude - res.longitude) > 0.0005;
          const shouldRefreshLocationFields = !editingAddressId || pinMoved;

          setNewLatitude(res.latitude);
          setNewLongitude(res.longitude);
          setNewLocationSource(res.location_source);
          setPinGpsStatus('granted');
          setPinGpsError(null);

          const cleanPin = extractCleanPincode(res.suggestedPincode);
          if (res.suggestedDistrict && res.suggestedDistrict !== 'Unavailable') {
            setNewCity((prev) => (shouldRefreshLocationFields || !prev.trim() ? res.suggestedDistrict! : prev));
          }
          if (res.suggestedState && res.suggestedState !== 'Unavailable') {
            setNewState((prev) => (shouldRefreshLocationFields || !prev.trim() ? res.suggestedState! : prev));
          }
          if (cleanPin) {
            setNewPincode((prev) => (shouldRefreshLocationFields || !prev.trim() ? cleanPin : prev));
          }
          if (res.suggestedStreet) {
            setNewStreet((prev) => (!prev.trim() ? res.suggestedStreet! : prev));
          }
          setPinPickerVisible(false);
        }}
        onClose={() => setPinPickerVisible(false)}
      />

      {/* ─── 5. Document Upload Bottom Sheet Modal (New Glass UI) ─── */}
      <Modal
        visible={showDocUploadModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowDocUploadModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.docSheetCard,
              {
                backgroundColor: isDark ? '#0f172a' : '#ffffff',
                borderColor: isDark ? 'rgba(255,255,255,0.14)' : '#e2e8f0',
              },
            ]}
          >
            <View style={[styles.sheetGrabHandle, { backgroundColor: isDark ? '#334155' : '#cbd5e1' }]} />

            <View style={styles.docModalHeader}>
              <View
                style={[
                  styles.docModalIconBox,
                  {
                    backgroundColor: isDark ? 'rgba(59,130,246,0.16)' : '#eff6ff',
                    borderColor: isDark ? 'rgba(96,165,250,0.35)' : '#bfdbfe',
                  },
                ]}
              >
                <Text style={{ fontSize: 22 }}>
                  {selectedDocType === 'aadhaar' ? '🪪' : selectedDocType === 'pan' ? '💳' : '📜'}
                </Text>
              </View>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={[styles.docModalTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  Upload {selectedDocType === 'aadhaar' ? 'Aadhaar Card' : selectedDocType === 'pan' ? 'PAN Card' : 'GST Certificate'}
                </Text>
                <Text style={[styles.docModalSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  Statutory Compliance & Encrypted KYC Vault
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowDocUploadModal(false)}
                style={[styles.docViewerCloseBtn, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }]}
              >
                <Text style={{ fontSize: 15, color: isDark ? '#94a3b8' : '#64748b', fontWeight: '800' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
              {/* Interactive Scan Dropzone */}
              <Text style={[styles.docModalFieldLabel, { color: isDark ? '#94a3b8' : '#475569' }]}>
                1. DOCUMENT SCAN ATTACHMENT
              </Text>
              {uploadDocUri ? (
                <View
                  style={[
                    styles.docUploadPreviewCard,
                    {
                      backgroundColor: isDark ? '#1e293b' : '#f0fdf4',
                      borderColor: isDark ? 'rgba(52, 211, 153, 0.4)' : '#86efac',
                    },
                  ]}
                >
                  <Image
                    source={{ uri: uploadDocUri }}
                    style={styles.docUploadPreviewThumb}
                    resizeMode="cover"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#059669' }}>
                      ✓ Scan Attached & Ready
                    </Text>
                    <Text
                      style={{ fontSize: 11, color: isDark ? '#cbd5e1' : '#475569', marginTop: 2 }}
                      numberOfLines={1}
                    >
                      {uploadDocFileName}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => {
                      setUploadDocUri(null);
                      setUploadDocBase64(null);
                    }}
                    style={styles.docRemoveAttachmentBtn}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#dc2626' }}>✕</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View
                  style={[
                    styles.docDropzoneBox,
                    {
                      backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                      borderColor: isDark ? 'rgba(96, 165, 250, 0.35)' : '#cbd5e1',
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#cbd5e1' : '#334155', textAlign: 'center', marginBottom: 8 }}>
                    Capture a live photo or select a clear document scan
                  </Text>
                  <View style={styles.docFormatPillRow}>
                    <TouchableOpacity
                      style={[styles.docFormatPill, { backgroundColor: isDark ? '#0f172a' : '#ffffff', borderColor: isDark ? '#334155' : '#cbd5e1' }]}
                      onPress={() => handlePickDocumentAsset('camera')}
                    >
                      <Text style={[styles.docFormatPillText, { color: isDark ? '#e2e8f0' : '#0f172a' }]}>📸 Camera Scan</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.docFormatPill, { backgroundColor: isDark ? '#0f172a' : '#ffffff', borderColor: isDark ? '#334155' : '#cbd5e1' }]}
                      onPress={() => handlePickDocumentAsset('gallery')}
                    >
                      <Text style={[styles.docFormatPillText, { color: isDark ? '#e2e8f0' : '#0f172a' }]}>🖼️ Photo Library</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* File Format Toggle */}
              <Text style={[styles.docModalFieldLabel, { color: isDark ? '#94a3b8' : '#475569' }]}>
                2. FILE FORMAT & METADATA
              </Text>
              <View style={styles.docFormatPillRow}>
                <TouchableOpacity
                  style={[
                    styles.docFormatPill,
                    { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: isDark ? '#334155' : '#cbd5e1' },
                    uploadDocMime === 'application/pdf' && styles.docFormatPillActive,
                  ]}
                  onPress={() => {
                    setUploadDocMime('application/pdf');
                    if (!uploadDocFileName.endsWith('.pdf')) {
                      setUploadDocFileName(uploadDocFileName.replace(/\.[^/.]+$/, '') + '.pdf');
                    }
                  }}
                >
                  <Text
                    style={[
                      styles.docFormatPillText,
                      { color: isDark ? '#94a3b8' : '#475569' },
                      uploadDocMime === 'application/pdf' && styles.docFormatPillTextActive,
                    ]}
                  >
                    📄 PDF Document
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.docFormatPill,
                    { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: isDark ? '#334155' : '#cbd5e1' },
                    uploadDocMime === 'image/jpeg' && styles.docFormatPillActive,
                  ]}
                  onPress={() => {
                    setUploadDocMime('image/jpeg');
                    if (!uploadDocFileName.endsWith('.jpg') && !uploadDocFileName.endsWith('.png')) {
                      setUploadDocFileName(uploadDocFileName.replace(/\.[^/.]+$/, '') + '.jpg');
                    }
                  }}
                >
                  <Text
                    style={[
                      styles.docFormatPillText,
                      { color: isDark ? '#94a3b8' : '#475569' },
                      uploadDocMime === 'image/jpeg' && styles.docFormatPillTextActive,
                    ]}
                  >
                    🖼️ JPG / PNG Scan
                  </Text>
                </TouchableOpacity>
              </View>

              {/* File Name input */}
              <Text style={[styles.docModalFieldLabel, { color: isDark ? '#94a3b8' : '#475569' }]}>FILE NAME</Text>
              <TextInput
                style={[
                  styles.docModalInput,
                  {
                    backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                    borderColor: isDark ? '#334155' : '#cbd5e1',
                    color: isDark ? '#f8fafc' : '#0f172a',
                  },
                ]}
                value={uploadDocFileName}
                onChangeText={setUploadDocFileName}
                placeholder="e.g. pan_card_ashirwad.pdf"
                placeholderTextColor="#94a3b8"
              />

              {/* Optional Document Identification Number */}
              <Text style={[styles.docModalFieldLabel, { color: isDark ? '#94a3b8' : '#475569' }]}>
                {selectedDocType === 'aadhaar'
                  ? 'AADHAAR NUMBER (LAST 4 DIGITS / OPTIONAL)'
                  : selectedDocType === 'pan'
                  ? 'PAN NUMBER (10 CHARACTERS / OPTIONAL)'
                  : 'GSTIN REGISTRATION NUMBER (OPTIONAL)'}
              </Text>
              <TextInput
                style={[
                  styles.docModalInput,
                  {
                    backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                    borderColor: isDark ? '#334155' : '#cbd5e1',
                    color: isDark ? '#f8fafc' : '#0f172a',
                  },
                ]}
                value={uploadDocNumber}
                onChangeText={setUploadDocNumber}
                placeholder={
                  selectedDocType === 'aadhaar'
                    ? 'e.g. XXXX-XXXX-4321'
                    : selectedDocType === 'pan'
                    ? 'e.g. ABCDE1234F'
                    : 'e.g. 10ABCDE1234F1Z5'
                }
                placeholderTextColor="#94a3b8"
                autoCapitalize="characters"
              />

              {/* Security Guarantee */}
              <View
                style={[
                  styles.docSecurityNote,
                  {
                    backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                    borderColor: isDark ? '#334155' : '#e2e8f0',
                  },
                ]}
              >
                <Text style={{ fontSize: 13 }}>🔒</Text>
                <Text style={[styles.docSecurityText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  Encrypted via Supabase Storage Vault. Locked during wholesale buyer verification.
                </Text>
              </View>
            </ScrollView>

            {/* Footer Action Buttons */}
            <View style={styles.sheetFooterRow}>
              <TouchableOpacity
                style={[
                  styles.sheetCancelBtn,
                  {
                    backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                    borderColor: isDark ? '#334155' : '#cbd5e1',
                  },
                ]}
                onPress={() => setShowDocUploadModal(false)}
              >
                <Text style={[styles.sheetCancelBtnText, { color: isDark ? '#cbd5e1' : '#334155' }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.sheetPrimarySubmitBtn}
                onPress={handleUploadDocument}
                disabled={uploadingDoc}
              >
                {uploadingDoc ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.sheetPrimaryBtnText}>🛡️ Submit for Verification</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* =========================================================================
          DOCUMENTS VIEWER BOTTOM SHEET MODAL (Clean New Glass UI)
         ========================================================================= */}
      <Modal
        visible={showDocViewerModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowDocViewerModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.docSheetCard,
              {
                backgroundColor: isDark ? '#0f172a' : '#ffffff',
                borderColor: isDark ? 'rgba(255,255,255,0.14)' : '#e2e8f0',
              },
            ]}
          >
            <View style={[styles.sheetGrabHandle, { backgroundColor: isDark ? '#334155' : '#cbd5e1' }]} />

            {/* Header */}
            <View style={styles.docModalHeader}>
              <View
                style={[
                  styles.docModalIconBox,
                  {
                    backgroundColor: selectedViewerDoc?.doc.status === 'Approved'
                      ? (isDark ? 'rgba(16,185,129,0.16)' : '#ecfdf5')
                      : (isDark ? 'rgba(245,158,11,0.16)' : '#fffbeb'),
                    borderColor: selectedViewerDoc?.doc.status === 'Approved'
                      ? (isDark ? 'rgba(52,211,153,0.35)' : '#a7f3d0')
                      : (isDark ? 'rgba(251,191,36,0.35)' : '#fde68a'),
                  },
                ]}
              >
                <Text style={{ fontSize: 22 }}>{selectedViewerDoc?.icon || '📄'}</Text>
              </View>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={[styles.docModalTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  {selectedViewerDoc?.title || 'Document'}
                </Text>
                <Text style={[styles.docModalSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                  Statutory Compliance & KYC Vault
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowDocViewerModal(false)}
                style={[styles.docViewerCloseBtn, { backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }]}
              >
                <Text style={{ fontSize: 15, color: isDark ? '#94a3b8' : '#64748b', fontWeight: '800' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
              {/* Status Pill Banner */}
              {selectedViewerDoc?.doc.status === 'Approved' ? (
                <View style={[styles.docViewerApprovedBanner, isDark && { backgroundColor: 'rgba(16,185,129,0.14)', borderColor: 'rgba(52,211,153,0.35)' }]}>
                  <Text style={{ fontSize: 16 }}>🛡️</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.docViewerApprovedBannerTitle, isDark && { color: '#6ee7b7' }]}>Verified & Approved • Locked</Text>
                    <Text style={[styles.docViewerApprovedBannerSubtitle, isDark && { color: '#a7f3d0' }]}>
                      Verified by Ashirwad Enterprises Official Distributor Compliance.
                    </Text>
                  </View>
                </View>
              ) : selectedViewerDoc?.doc.status === 'Pending' ? (
                <View style={[styles.docViewerPendingBanner, isDark && { backgroundColor: 'rgba(245,158,11,0.14)', borderColor: 'rgba(251,191,36,0.35)' }]}>
                  <Text style={{ fontSize: 16 }}>⏳</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.docViewerPendingBannerTitle, isDark && { color: '#fcd34d' }]}>In Review (Awaiting Admin)</Text>
                    <Text style={[styles.docViewerPendingBannerSubtitle, isDark && { color: '#fde68a' }]}>
                      Uploaded and queued for compliance team review.
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={[styles.docViewerRejectedBanner, isDark && { backgroundColor: 'rgba(239,68,68,0.14)', borderColor: 'rgba(248,113,113,0.35)' }]}>
                  <Text style={{ fontSize: 16 }}>✕</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.docViewerRejectedBannerTitle, isDark && { color: '#fca5a5' }]}>Rejected</Text>
                    <Text style={[styles.docViewerRejectedBannerSubtitle, isDark && { color: '#fecaca' }]}>
                      {selectedViewerDoc?.doc.rejection_reason || 'Please re-upload a clear copy.'}
                    </Text>
                  </View>
                </View>
              )}

              {/* Document Details Metadata Box */}
              <View style={[styles.docMetaBox, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
                <View style={styles.docMetaRow}>
                  <Text style={[styles.docMetaLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>FILE NAME</Text>
                  <Text style={[styles.docMetaValue, { color: isDark ? '#f8fafc' : '#0f172a' }]} numberOfLines={1}>
                    📄 {selectedViewerDoc?.doc.file_name || 'document.pdf'}
                  </Text>
                </View>

                <View style={styles.docMetaRow}>
                  <Text style={[styles.docMetaLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>UPLOAD DATE</Text>
                  <Text style={[styles.docMetaValue, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                    📅 {formatDate(selectedViewerDoc?.doc.uploaded_at)}
                  </Text>
                </View>

                {selectedViewerDoc?.doc.file_size_bytes ? (
                  <View style={styles.docMetaRow}>
                    <Text style={[styles.docMetaLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>FILE SIZE</Text>
                    <Text style={[styles.docMetaValue, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                      📦 {Math.max(1, Math.round(selectedViewerDoc.doc.file_size_bytes / 1024))} KB
                    </Text>
                  </View>
                ) : null}

                <View style={styles.docMetaRow}>
                  <Text style={[styles.docMetaLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>SECURITY</Text>
                  <Text style={[styles.docMetaValue, { color: '#059669', fontWeight: '700' }]}>
                    🔒 Encrypted Storage Vault
                  </Text>
                </View>
              </View>

              {/* Visual Document Preview (Single Clean Preview Box without Duplicate Button) */}
              <View style={[styles.docPreviewArea, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
                {loadingDocUrl ? (
                  <View style={{ alignItems: 'center', justifyContent: 'center', padding: 28, gap: 8 }}>
                    <ActivityIndicator size="large" color={BrandColors.saffron} />
                    <Text style={{ fontSize: 12.5, color: isDark ? '#94a3b8' : '#64748b', fontWeight: '600' }}>
                      Fetching secure signed link from storage vault...
                    </Text>
                  </View>
                ) : selectedViewerDoc?.url && (selectedViewerDoc?.doc?.mime_type?.startsWith('image/') || /\.(jpe?g|png|webp)(\?|$)/i.test(selectedViewerDoc.url)) ? (
                  <Image
                    source={{ uri: selectedViewerDoc.url }}
                    style={styles.docPreviewImage}
                    resizeMode="contain"
                  />
                ) : (
                  <View style={styles.docPdfPreviewBox}>
                    <View style={[styles.docPdfIconBadge, isDark && { backgroundColor: 'rgba(59,130,246,0.16)' }]}>
                      <Text style={{ fontSize: 30 }}>📑</Text>
                    </View>
                    <Text style={[styles.docPdfPreviewTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                      {selectedViewerDoc?.doc.file_name || 'Document'}
                    </Text>
                    <Text style={[styles.docPdfPreviewSubtitle, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                      {selectedViewerDoc?.url
                        ? 'Encrypted PDF KYC Record • Tap below to view full document'
                        : 'Metadata recorded in compliance vault'}
                    </Text>
                  </View>
                )}
              </View>
            </ScrollView>

            {/* Modal Bottom Single Clean Action Bar */}
            <View style={styles.sheetFooterRow}>
              <TouchableOpacity
                style={[
                  styles.sheetCancelBtn,
                  {
                    backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
                    borderColor: isDark ? '#334155' : '#cbd5e1',
                  },
                ]}
                onPress={() => setShowDocViewerModal(false)}
              >
                <Text style={[styles.sheetCancelBtnText, { color: isDark ? '#cbd5e1' : '#334155' }]}>Close</Text>
              </TouchableOpacity>

              {selectedViewerDoc?.url ? (
                <TouchableOpacity
                  style={styles.openExternalDocBtn}
                  onPress={() => handleOpenDocInExternalViewer(selectedViewerDoc?.url || null)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.openExternalDocBtnText}>📄 Open Full Document ↗</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>

      {/* =========================================================================
          PROFILE IMAGE CENTERED ENLARGED PREVIEW MODAL
         ========================================================================= */}
      <Modal
        visible={showAvatarPreview}
        animationType="fade"
        transparent={true}
        statusBarTranslucent={true}
        onRequestClose={() => setShowAvatarPreview(false)}
      >
        <View style={styles.avatarPreviewBackdrop}>
          {/* Backdrop Tap to Close */}
          <TouchableOpacity
            style={styles.modalBackdropTap}
            onPress={() => setShowAvatarPreview(false)}
            activeOpacity={1}
            accessibilityRole="button"
            accessibilityLabel="Close profile image preview"
          />

          <View style={[styles.avatarPreviewCenterContainer, isDark && { backgroundColor: '#1e293b', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }]}>
            {/* Close Button */}
            <TouchableOpacity
              style={[styles.avatarPreviewCloseBtn, isDark && { backgroundColor: '#334155' }]}
              onPress={() => setShowAvatarPreview(false)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Text style={[styles.avatarPreviewCloseBtnText, isDark && { color: '#cbd5e1' }]}>✕</Text>
            </TouchableOpacity>

            {/* Glowing Big Circular Avatar */}
            <View style={styles.avatarPreviewRing}>
              {profilePhotoUrl ? (
                <Image
                  source={{ uri: profilePhotoUrl }}
                  style={styles.avatarPreviewImage}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.avatarPreviewInitialBox}>
                  <Text style={styles.avatarPreviewInitialText}>
                    {cleanName.charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
            </View>

            {/* User Name & Status */}
            <Text style={[styles.avatarPreviewName, { color: isDark ? '#ffffff' : '#0f172a' }]}>
              {cleanName.toUpperCase()}
            </Text>
            <Text style={[styles.avatarPreviewEmail, { color: isDark ? '#94a3b8' : '#64748b' }]}>
              {email || user?.email || ''}
            </Text>

            <View style={styles.avatarPreviewBadgeRow}>
              {isVerified ? (
                <View style={styles.verifiedBadge}>
                  <View style={styles.greenDot} />
                  <Text style={styles.verifiedBadgeText}>VERIFIED PARTNER</Text>
                </View>
              ) : (
                <View style={styles.pendingBadge}>
                  <View style={styles.redDot} />
                  <Text style={styles.pendingBadgeText}>PENDING VERIFICATION</Text>
                </View>
              )}
              {isPremium && (
                <View style={styles.premiumPill}>
                  <Text style={styles.premiumPillText}>👑 Premium</Text>
                </View>
              )}
            </View>

            {/* Action Buttons */}
            <View style={styles.avatarPreviewBtnRow}>
              <TouchableOpacity
                style={styles.avatarPreviewChangeBtn}
                activeOpacity={0.8}
                onPress={() => {
                  setShowAvatarPreview(false);
                  setTimeout(() => {
                    handlePhotoCapture();
                  }, 250);
                }}
              >
                <Text style={styles.avatarPreviewChangeBtnText}>📷 Change Photo</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.avatarPreviewDismissBtn}
                activeOpacity={0.8}
                onPress={() => setShowAvatarPreview(false)}
              >
                <Text style={styles.avatarPreviewDismissBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* =========================================================================
          PROFESSIONAL WHOLESALE EMAIL SUPPORT MODAL
         ========================================================================= */}
      <AshirwadEmailSupportModal
        visible={showEmailSupportModal}
        onClose={() => setShowEmailSupportModal(false)}
        user={{
          id: activeUserId,
          full_name: fullName,
          phone,
          email,
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 160, gap: 16 },

  // Top Custom Header
  topHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 4 : 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    zIndex: 10,
  },
  headerBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  headerBackText: {
    fontSize: 22,
    fontWeight: '600',
    marginTop: -2,
  },
  headerTitleCenter: {
    alignItems: 'center',
    flex: 1,
    marginHorizontal: 12,
  },
  headerMainTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  headerSubTitle: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginTop: 2,
  },
  headerNotifBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
    position: 'relative',
  },
  headerNotifBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: '#ef4444',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  headerNotifBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900',
    textAlign: 'center',
  },
  headerEditPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    backgroundColor: '#eff6ff',
  },
  headerEditPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563eb',
  },

  // Main Scroll View & Base Card
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingTop: 8,
    paddingBottom: 156,
    gap: 16,
  },
  cardBase: {
    borderRadius: 24,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.90)',
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 3,
  },

  // Card 1: Executive Hero Profile (HomeScreenNewUI Parity)
  retailerCard: {
    alignItems: 'center',
  },
  heroProfileCard: {
    overflow: 'hidden',
    position: 'relative',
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
  heroIdentityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
  },
  avatarCompactContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCompactRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    padding: 2.5,
    backgroundColor: '#f59e0b',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 4,
  },
  avatarCompactInner: {
    width: 67,
    height: 67,
    borderRadius: 33.5,
    backgroundColor: '#0c1a30',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarCompactImg: {
    width: 67,
    height: 67,
    borderRadius: 33.5,
  },
  avatarCompactInitial: {
    fontSize: 26,
    fontWeight: '900',
    color: '#ffffff',
  },
  heroIdentityName: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  heroIdentitySub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  heroBadgesInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    flexWrap: 'wrap',
  },
  heroTelemetryDock: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 15,
    borderWidth: 1,
    padding: 6,
    marginBottom: 10,
  },
  heroTelemetryCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  heroTelemetryDivider: {
    width: 1,
    height: 30,
  },
  heroTelemetryVal: {
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 2,
  },
  lastSyncedCaption: {
    fontSize: 10.5,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 12,
  },
  quickNavStrip: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  quickNavTile: {
    flex: 1,
    borderRadius: 13,
    borderWidth: 1,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  quickNavLabel: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  kycMeterBox: {
    borderRadius: 13,
    borderWidth: 1,
    padding: 11,
    marginBottom: 12,
  },
  kycMeterTrack: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  kycMeterPendingFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    borderRadius: 4,
  },
  kycMeterApprovedFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    borderRadius: 4,
  },
  docMetaChip: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  docMetaChipText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#475569',
  },
  docUploadPreviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 8,
  },
  docUploadPreviewThumb: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#e2e8f0',
  },
  docRemoveAttachmentBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#fef2f2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  avatarGradientRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    padding: 3,
    backgroundColor: '#f59e0b',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  avatarInnerCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#0c1a30',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: 90,
    height: 90,
    borderRadius: 45,
  },
  avatarInitialText: {
    fontSize: 34,
    fontWeight: '900',
    color: '#ffffff',
  },
  cameraPillBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 4,
  },
  retailerNameText: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  retailerContactText: {
    fontSize: 12,
    marginTop: 4,
    marginBottom: 12,
    textAlign: 'center',
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
    flexWrap: 'wrap',
  },
  verifiedPartnerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#a7f3d0',
    backgroundColor: '#ecfdf5',
  },
  verifiedPartnerText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.4,
  },
  premiumVipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#fde68a',
    backgroundColor: '#fffbeb',
  },
  premiumVipText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#b45309',
    letterSpacing: 0.3,
  },
  standardTierPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
  },
  standardTierText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  insetDetailsBox: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
  },
  insetDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  insetLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  insetValueBold: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  insetDivider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginVertical: 4,
  },
  insetValue: {
    fontSize: 12,
    fontWeight: '600',
  },
  insetValueActive: {
    fontSize: 12,
    fontWeight: '700',
    color: '#16a34a',
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    gap: 12,
  },
  syncAccountBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncAccountText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  changeProfileBtn: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  changeProfileText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563eb',
  },

  // Card 2: VIP Subscription Hub
  vipHubCard: {
    shadowColor: '#d97706',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  sectionTitleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  goldSquircleIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitleText: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  sectionSubtitleText: {
    fontSize: 11,
    marginTop: 2,
  },
  activePillBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#f59e0b',
    backgroundColor: '#fef3c7',
  },
  activePillBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#b45309',
  },
  vipInnerBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#fde68a',
    padding: 16,
    gap: 14,
  },
  vipInnerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  vipPlanTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  priorityDispatchBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    marginTop: 4,
  },
  priorityDispatchText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#b45309',
  },
  vipPriceText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#b45309',
  },
  vipPriceUnit: {
    fontSize: 10,
    fontWeight: '700',
    color: '#92400e',
    textAlign: 'right',
  },
  datesGridBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fde68a',
    padding: 11,
    gap: 12,
  },
  dateDivider: {
    width: 1,
    height: 28,
  },
  dateCol: {
    flex: 1,
  },
  dateColLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.5,
  },
  dateColValue: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  invoiceReconcileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 4,
  },
  invoiceNoText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 0.3,
  },
  paidReconciledBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#ecfdf5',
  },
  paidReconciledText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
  },
  vipQuickInvoiceBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  vipQuickInvoiceBtnText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0a1d53',
  },
  openVipDashboardBtn: {
    backgroundColor: '#ea580c',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    marginBottom: 2,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.30,
    shadowRadius: 10,
    elevation: 4,
  },
  openVipDashboardBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 0.2,
  },

  // Card 3: Document Verification
  docSquircleIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingReviewBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fca5a5',
    backgroundColor: '#fef2f2',
  },
  pendingReviewBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#dc2626',
    letterSpacing: 0.3,
  },
  docNoticeParagraph: {
    fontSize: 11.5,
    lineHeight: 16.5,
    marginBottom: 14,
  },
  docsList: {
    gap: 12,
  },
  kycMiniStepsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 9,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.18)',
  },
  kycMiniStepItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  kycMiniStepDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  kycMiniStepText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  docV2Card: {
    borderRadius: 18,
    borderWidth: 1.2,
    padding: 13,
    gap: 10,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  docV2TopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
  },
  docV2IconBadge: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  docV2TitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  docV2Title: {
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  docV2StatusChip: {
    borderWidth: 1,
    paddingHorizontal: 7.5,
    paddingVertical: 2.5,
    borderRadius: 999,
    flexShrink: 0,
  },
  docV2StatusChipText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  docV2Sub: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 3,
  },
  docV2BottomStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
    gap: 10,
  },
  docV2FileName: {
    fontSize: 12,
    fontWeight: '800',
  },
  docV2MetaLine: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 1.5,
  },
  docV2ActionBtn: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  docV2ActionBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  docRowIconSquircle: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docPillBtn: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  docPillBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#2563eb',
  },

  // Card 4: Delivery Address
  emptyAddressContainer: {
    alignItems: 'center',
    paddingVertical: 18,
    gap: 10,
  },
  emptyAddressDesc: {
    fontSize: 11.5,
    textAlign: 'center',
    lineHeight: 16,
    paddingHorizontal: 12,
  },
  addAddressPrimaryBtn: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  addAddressPrimaryBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700',
  },
  addAnotherAddressBtn: {
    borderWidth: 1,
    borderColor: '#bfdbfe',
    backgroundColor: '#eff6ff',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  addAnotherAddressText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563eb',
  },

  // Card 5: Bank Account Details
  bankSquircleIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bankForm: {
    gap: 10,
  },
  inputLabelText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
    marginBottom: -4,
  },
  formInput: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
  },
  ifscRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  ifscInputFlex: {
    flex: 1,
    textTransform: 'uppercase',
  },
  ifscVerifyNavyBtn: {
    backgroundColor: '#0c1a30',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ifscVerifyNavyText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700',
  },
  fieldErrorText: {
    fontSize: 11,
    color: '#ef4444',
    marginTop: -4,
  },
  fieldSuccessText: {
    fontSize: 11,
    color: '#16a34a',
    marginTop: -4,
    fontWeight: '700',
  },
  saveBankOrangeBtn: {
    backgroundColor: '#ea580c',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  saveBankOrangeText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6,
  },

  // Card 6: Support & Sign Out Menu
  menuGroupCard: {
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  menuRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  menuSquircleIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTitleText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  menuSubtitleText: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
  },
  menuChevron: {
    fontSize: 18,
    color: '#cbd5e1',
    fontWeight: '600',
  },
  menuDivider: {
    height: 1,
  },

  // Avatar Card Styles
  avatarCard: {
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  avatarWrapper: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatarOuterRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: '#f59e0b',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 4,
    backgroundColor: '#ffffff',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 90,
    height: 90,
    borderRadius: 45,
  },
  avatarInner: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#0a1d53',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { color: '#ffffff', fontSize: 34, fontWeight: '900' },
  cameraIconBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#f59e0b',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 6,
    zIndex: 20,
  },
  cardFullName: { fontSize: 20, fontWeight: '900', letterSpacing: 0.5, marginTop: 4 },
  cardEmail: { fontSize: 13, marginTop: 2, marginBottom: 12 },

  statusBadgesRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 14 },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fee2e2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  redDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#ef4444', marginRight: 6 },
  pendingBadgeText: { color: '#dc2626', fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },

  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  verifiedBadgeText: { color: '#15803d', fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },

  standardPill: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  standardPillText: { color: '#475569', fontSize: 11, fontWeight: '700' },
  premiumPill: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fcd34d',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  premiumPillText: { color: '#b45309', fontSize: 11, fontWeight: '800' },

  capturePhotoBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 10,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  capturePhotoText: { fontSize: 12, fontWeight: '700', color: '#334155' },

  accountInfoBox: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
  },
  accountInfoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  accountInfoLabel: { fontSize: 11, fontWeight: '800', color: '#64748b' },
  accountInfoValue: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  accountInfoDivider: { height: 1, backgroundColor: '#e2e8f0', marginVertical: 8 },
  activeChannelRow: { flexDirection: 'row', alignItems: 'center' },
  greenDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#22c55e', marginRight: 5 },
  activeChannelText: { fontSize: 12, fontWeight: '700', color: '#16a34a' },

  syncBtn: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncBtnText: { fontSize: 12.5, fontWeight: '700', color: '#334155' },

  // Section Card
  sectionCard: {
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  editInSettingsBtn: {
    borderWidth: 1,
    borderColor: '#bfdbfe',
    backgroundColor: '#eff6ff',
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  editInSettingsText: { fontSize: 11.5, fontWeight: '700', color: '#1d4ed8' },

  gridContainer: { gap: 14 },
  gridItem: { gap: 3 },
  gridLabel: { fontSize: 10.5, fontWeight: '800', color: '#64748b', letterSpacing: 0.5 },
  gridValue: { fontSize: 13.5, fontWeight: '700' },
  phoneValueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  changeLinkText: { fontSize: 12, fontWeight: '700', color: '#2563eb' },

  // ✨ Upgrade to B2B Premium Card
  premiumCardWrapper: {
    backgroundColor: '#fffbeb',
    borderWidth: 1.5,
    borderColor: '#fcd34d',
    borderRadius: 20,
    padding: 22,
    gap: 14,
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  premiumCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  premiumTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sparkleIcon: { fontSize: 20 },
  premiumCardTitle: { fontSize: 17, fontWeight: '900', color: '#92400e' },
  pricePill: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  pricePillText: { fontSize: 11, fontWeight: '800', color: '#b45309' },
  premiumSubtitle: { fontSize: 12.5, color: '#b45309', lineHeight: 18, opacity: 0.95 },

  perksList: { gap: 8, marginVertical: 4 },
  perkItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  checkIcon: { color: '#d97706', fontSize: 13, fontWeight: '900', marginTop: 1 },
  perkText: { fontSize: 12, color: '#78350f', lineHeight: 17, flex: 1 },
  boldText: { fontWeight: '800' },

  upgradeOrangeBtn: {
    backgroundColor: '#d97706',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#d97706',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  upgradeOrangeBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '900', letterSpacing: 0.3 },

  policyNoticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(254, 243, 199, 0.75)',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  policyIcon: { fontSize: 14, marginTop: 1 },
  policyText: { fontSize: 11, color: '#92400e', lineHeight: 15, flex: 1 },

  // Subscription History Card
  historyHeaderBlock: {
    gap: 8,
    marginBottom: 14,
  },
  historyTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  historyIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyTitle: { fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  historySubtitle: { fontSize: 11.5, marginTop: 2, lineHeight: 16 },
  historyPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  standardHistoryPill: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  standardHistoryPillText: { fontSize: 10.5, fontWeight: '700', color: '#64748b' },
  activeHistoryPill: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  activeHistoryPillText: { fontSize: 10.5, fontWeight: '800', color: '#065f46' },

  emptyHistoryBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  emptyHistoryTextCol: { gap: 4 },
  emptyHistoryTitle: { fontSize: 13, fontWeight: '800', color: '#334155' },
  emptyHistoryDesc: { fontSize: 11.5, color: '#64748b', lineHeight: 16 },
  smallUpgradeBtn: {
    backgroundColor: '#d97706',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  smallUpgradeBtnText: { color: '#ffffff', fontSize: 11.5, fontWeight: '800' },

  activeCycleCard: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 14,
    padding: 16,
    gap: 12,
  },
  cycleHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cycleBadge: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 6,
  },
  cycleBadgeText: { fontSize: 10, fontWeight: '800', color: '#065f46' },
  cycleAmount: { fontSize: 13.5, fontWeight: '800', color: '#b45309' },
  cyclePlanTitle: { fontSize: 14.5, fontWeight: '800', color: '#78350f' },

  cycleDatesGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.65)',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 10,
    padding: 10,
  },
  cycleDateCol: { flex: 1 },
  cycleDateLabel: { fontSize: 9.5, fontWeight: '800', color: '#92400e', letterSpacing: 0.5 },
  cycleDateValue: { fontSize: 12, fontWeight: '700', color: '#451a03', marginTop: 2 },

  cycleInvoiceBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  cycleInvoiceLabel: { fontSize: 9.5, fontWeight: '800', color: '#92400e', letterSpacing: 0.5 },
  cycleInvoiceValue: { fontSize: 12, fontWeight: '800', color: '#78350f', marginTop: 1 },
  cycleInvoicePill: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  cycleInvoicePillText: { fontSize: 9.5, fontWeight: '800', color: '#065f46' },

  openDashboardBtn: {
    backgroundColor: 'rgba(217, 119, 6, 0.12)',
    borderWidth: 1,
    borderColor: '#d97706',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  openDashboardText: { color: '#b45309', fontSize: 12.5, fontWeight: '800' },

  // Document Verification
  docHeaderContainer: { gap: 6, marginBottom: 14 },
  docHeaderTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  docHeaderTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  docHeaderIconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overallDocBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  overallDocDot: { width: 6, height: 6, borderRadius: 3, marginRight: 5 },
  overallDocBadgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },

  docNoticeText: { fontSize: 12, lineHeight: 16 },
  docSubNoticeText: { fontSize: 11, opacity: 0.8 },
  docsContainer: { gap: 10 },
  docItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 12,
    gap: 12,
  },
  docIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  docName: { fontSize: 13.5, fontWeight: '800' },
  approvedCheckPill: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  approvedCheckText: { fontSize: 9, fontWeight: '800', color: '#059669' },
  docStatusText: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  docFileDetail: { fontSize: 10.5, marginTop: 2 },

  docVerifiedBadge: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#86efac',
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  docVerifiedBadgeText: { fontSize: 11, fontWeight: '800', color: '#059669' },

  docPendingBadge: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  docPendingBadgeText: { fontSize: 11, fontWeight: '700', color: '#b45309' },

  docUploadBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#0284c7',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  docUploadBtnText: { fontSize: 12, fontWeight: '800', color: '#0284c7' },

  docViewBtnApproved: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1.5,
    borderColor: '#10b981',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  docViewBtnApprovedText: { fontSize: 12, fontWeight: '800', color: '#059669' },
  docViewBtnPending: {
    backgroundColor: '#fffbeb',
    borderWidth: 1.5,
    borderColor: '#f59e0b',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  docViewBtnPendingText: { fontSize: 12, fontWeight: '800', color: '#d97706' },
  docFileDetailTouchable: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
  },
  docViewerCard: {
    width: '92%',
    maxWidth: 440,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 22,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  docViewerCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  docViewerApprovedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 12,
    padding: 10,
  },
  docViewerApprovedBannerTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#059669',
  },
  docViewerApprovedBannerSubtitle: {
    fontSize: 11,
    color: '#065f46',
    marginTop: 1,
  },
  docViewerPendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 12,
    padding: 10,
  },
  docViewerPendingBannerTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#b45309',
  },
  docViewerPendingBannerSubtitle: {
    fontSize: 11,
    color: '#92400e',
    marginTop: 1,
  },
  docViewerRejectedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 12,
    padding: 10,
  },
  docViewerRejectedBannerTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#dc2626',
  },
  docViewerRejectedBannerSubtitle: {
    fontSize: 11,
    color: '#991b1b',
    marginTop: 1,
  },
  docMetaBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  docMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  docMetaLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  docMetaValue: {
    fontSize: 12,
    fontWeight: '600',
    maxWidth: '65%',
  },
  docPreviewArea: {
    borderRadius: 14,
    borderWidth: 1,
    minHeight: 150,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  docPreviewImage: {
    width: '100%',
    height: 180,
  },
  docPdfPreviewBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 6,
    width: '100%',
  },
  docPdfIconBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  docPdfPreviewTitle: {
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  docPdfPreviewSubtitle: {
    fontSize: 11,
    textAlign: 'center',
  },
  docOpenPdfBtn: {
    marginTop: 8,
    backgroundColor: '#0284c7',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  docOpenPdfBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  openExternalDocBtn: {
    flex: 1.5,
    backgroundColor: '#059669',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openExternalDocBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
  docSheetCard: {
    width: '100%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 28 : 18,
    maxHeight: '88%',
    gap: 10,
  },
  sheetGrabHandle: {
    width: 44,
    height: 4.5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 4,
  },
  docDropzoneBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 14,
    padding: 12,
  },
  sheetFooterRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 6,
  },
  sheetCancelBtn: {
    flex: 0.9,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCancelBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  sheetPrimarySubmitBtn: {
    flex: 1.6,
    backgroundColor: '#004b93',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetPrimaryBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },

  // Document Upload Modal
  docModalCard: {
    width: '92%',
    maxWidth: 440,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 22,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  docModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 4,
  },
  docModalIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  docModalTitle: { fontSize: 16.5, fontWeight: '800', color: '#0f172a' },
  docModalSubtitle: { fontSize: 11.5, color: '#64748b', marginTop: 1 },
  docModalFieldLabel: { fontSize: 10.5, fontWeight: '800', color: '#475569', letterSpacing: 0.5 },
  docFormatPillRow: { flexDirection: 'row', gap: 8 },
  docFormatPill: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
  },
  docFormatPillActive: {
    borderColor: '#0284c7',
    backgroundColor: '#f0f9ff',
  },
  docFormatPillText: { fontSize: 11, fontWeight: '700', color: '#64748b' },
  docFormatPillTextActive: { color: '#0284c7', fontWeight: '800' },
  docModalInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
    backgroundColor: '#ffffff',
    color: '#0f172a',
  },
  docSecurityNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 8,
  },
  docSecurityText: { fontSize: 10.5, color: '#64748b', lineHeight: 14, flex: 1 },
  saveDocModalBtn: {
    backgroundColor: '#0284c7',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 140,
  },

  // Delivery Address
  addressList: { gap: 10 },
  deliverySectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  addAddressHeaderBtn: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    backgroundColor: '#eff6ff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  addAddressHeaderBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563eb',
  },
  savedAddressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    padding: 14,
  },
  defaultAddressCardHighlight: {
    borderColor: '#93c5fd',
    backgroundColor: '#f8fafc',
  },
  addressText: { fontSize: 13, fontWeight: '700' },
  addressSubText: { fontSize: 11.5, marginTop: 2 },
  defaultPill: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#93c5fd',
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  defaultPillText: { fontSize: 11, fontWeight: '700', color: '#1d4ed8' },
  setDefaultBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  setDefaultBtnText: { fontSize: 11, fontWeight: '600', color: '#64748b' },
  editAddressBtn: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteAddressBtn: {
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteAddressBtnText: {
    fontSize: 12,
  },

  emptyAddressBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    gap: 12,
  },
  emptyAddressText: { fontSize: 12.5, color: '#64748b', textAlign: 'center', lineHeight: 18 },
  addAddressBtn: {
    backgroundColor: '#2563eb',
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  addAddressBtnText: { color: '#ffffff', fontSize: 12.5, fontWeight: '800' },

  // Bank Account Form
  bankSavedBanner: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
  },
  bankSavedBannerText: { color: '#166534', fontSize: 11.5, fontWeight: '600', lineHeight: 16 },

  formRow: { marginBottom: 12 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 5 },
  requiredStar: { color: '#ef4444' },
  inputField: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    backgroundColor: '#ffffff',
  },
  ifscInputRow: { flexDirection: 'row', gap: 8 },
  ifscInput: { flex: 1, textTransform: 'uppercase' },
  verifyIfscBtn: {
    backgroundColor: '#475569',
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyIfscText: { color: '#ffffff', fontSize: 12.5, fontWeight: '700' },
  errorText: { color: '#ef4444', fontSize: 11, marginTop: 3 },
  successText: { color: '#16a34a', fontSize: 11, marginTop: 3, fontWeight: '700' },

  saveBankBtn: {
    backgroundColor: '#d97706',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  saveBankBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '800' },

  // Logout & Action Buttons
  divider: { height: 1, backgroundColor: 'rgba(0,0,0,0.06)', marginVertical: 14 },
  profileMenuGrid: { gap: 8 },
  profileActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  profileActionIcon: { fontSize: 20, marginRight: 10 },
  profileActionTitle: { fontSize: 13, fontWeight: '700' },
  officialPillMini: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  officialPillMiniText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#059669',
  },
  profileActionDesc: { fontSize: 11, color: '#64748b', marginTop: 1 },
  profileActionArrow: { fontSize: 16, color: '#94a3b8' },
  logoutBtn: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  logoutText: { fontSize: 13, fontWeight: '800', color: '#dc2626' },

  // Razorpay Checkout Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  razorpayContainer: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
    maxHeight: Dimensions.get('window').height * 0.85,
  },
  razorpayHeader: {
    backgroundColor: '#0c2340',
    padding: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  razorpayBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  razorpayLogo: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#00BAF2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  razorpayLogoText: { color: '#ffffff', fontSize: 22, fontWeight: '900' },
  razorpayCompany: { color: '#ffffff', fontSize: 15, fontWeight: '800' },
  razorpayOrderSub: { color: '#94a3b8', fontSize: 11, marginTop: 2 },
  razorpayAmountCol: { alignItems: 'flex-end' },
  razorpayAmountLabel: { color: '#94a3b8', fontSize: 10, fontWeight: '800' },
  razorpayAmountVal: { color: '#22c55e', fontSize: 18, fontWeight: '900' },

  razorpayOrderBar: {
    backgroundColor: '#07182c',
    paddingHorizontal: 20,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  razorpayOrderIdText: { color: '#94a3b8', fontSize: 10.5 },
  razorpaySecuredText: { color: '#cbd5e1', fontSize: 10.5, fontWeight: '700' },

  razorpayBody: { padding: 20, gap: 12 },
  paymentMethodTitle: { fontSize: 13, fontWeight: '800', color: '#475569', marginBottom: 4 },
  paymentOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 14,
  },
  paymentOptionActive: {
    borderColor: '#0c2340',
    backgroundColor: '#f1f5f9',
  },
  optionRadio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#0c2340',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionRadioInner: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: '#0c2340' },
  optionTitle: { fontSize: 13, fontWeight: '800', color: '#0f172a' },
  optionSub: { fontSize: 11, color: '#64748b', marginTop: 1 },

  upiInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },

  payRazorpayBtn: {
    backgroundColor: '#0c2340',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  payRazorpayBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '900' },
  processingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  processingText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },

  cancelPayBtn: { paddingVertical: 10, alignItems: 'center' },
  cancelPayText: { color: '#64748b', fontSize: 12.5, fontWeight: '600' },

  // Celebration Modal
  successModalCard: {
    backgroundColor: '#ffffff',
    margin: 20,
    borderRadius: 24,
    padding: 26,
    alignItems: 'center',
    alignSelf: 'center',
    width: '90%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
  },
  successEmoji: { fontSize: 48, marginBottom: 10 },
  successTitle: { fontSize: 19, fontWeight: '900', color: '#0f172a', textAlign: 'center' },
  successSubtitle: { fontSize: 12.5, color: '#64748b', textAlign: 'center', marginTop: 4, marginBottom: 18 },
  successDetailsBox: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 20,
  },
  successDetailRow: { flexDirection: 'row', justifyContent: 'space-between' },
  successDetailLabel: { fontSize: 11, fontWeight: '800', color: '#64748b' },
  successDetailValue: { fontSize: 11.5, fontWeight: '700', color: '#0f172a' },
  goToDashboardBtn: {
    width: '100%',
    backgroundColor: '#d97706',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 10,
  },
  goToDashboardBtnText: { color: '#ffffff', fontSize: 13.5, fontWeight: '900' },
  dismissSuccessBtn: { paddingVertical: 8 },
  dismissSuccessText: { color: '#64748b', fontSize: 12.5, fontWeight: '700' },

  // Simple Edit Modal
  editPhoneCard: {
    backgroundColor: '#ffffff',
    margin: 20,
    borderRadius: 16,
    padding: 20,
    width: '90%',
    alignSelf: 'center',
    gap: 12,
  },
  editPhoneTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  modalInputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginBottom: -4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  phoneInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  modalButtonsRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
  cancelModalBtn: { paddingVertical: 8, paddingHorizontal: 14 },
  cancelModalText: { fontSize: 13, fontWeight: '700', color: '#64748b' },
  saveModalBtn: { backgroundColor: '#2563eb', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8 },
  saveModalText: { fontSize: 13, fontWeight: '800', color: '#ffffff' },

  // Profile Image Centered Preview Modal
  modalBackdropTap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  addrSheetCard: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1.2,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    maxHeight: '88%',
    paddingTop: 10,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 16,
  },
  addrSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  addrSheetIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  addrSheetTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  addrSheetSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  addrKbDoneBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    marginRight: 8,
  },
  addrKbDoneText: {
    fontSize: 12,
    fontWeight: '800',
  },
  addrSheetCloseCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addrSheetScrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 11,
  },
  addrFieldGroup: {
    gap: 5,
  },
  addrFieldLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  addrTextInput: {
    borderWidth: 1.2,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 13.5,
    fontWeight: '600',
  },
  addrTextInputMulti: {
    minHeight: 48,
  },
  addrTwoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  addrSheetFooter: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  addrCancelBtn: {
    flex: 0.9,
    height: 46,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addrCancelBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  addrSaveBtn: {
    flex: 1.6,
    height: 46,
    borderRadius: 13,
    backgroundColor: '#004b93',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addrSaveBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '900',
  },
  avatarPreviewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.88)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  avatarPreviewCenterContainer: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#ffffff',
    borderRadius: 28,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 12,
  },
  avatarPreviewCloseBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  avatarPreviewCloseBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#64748b',
  },
  avatarPreviewRing: {
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 4,
    borderColor: '#f97316',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: '#0f172a',
    shadowColor: '#f97316',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
    marginBottom: 16,
  },
  avatarPreviewImage: {
    width: '100%',
    height: '100%',
    borderRadius: 110,
  },
  avatarPreviewInitialBox: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3b82f6',
  },
  avatarPreviewInitialText: {
    fontSize: 72,
    fontWeight: '900',
    color: '#ffffff',
  },
  avatarPreviewName: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.4,
    textAlign: 'center',
    marginBottom: 3,
  },
  avatarPreviewEmail: {
    fontSize: 12.5,
    textAlign: 'center',
    marginBottom: 12,
  },
  avatarPreviewBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
  },
  avatarPreviewBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
  },
  avatarPreviewChangeBtn: {
    flex: 1,
    backgroundColor: '#f97316',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPreviewChangeBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
  avatarPreviewDismissBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPreviewDismissBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#64748b',
  },

  // Subscription History & Lifecycle Log Section
  historyCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  historyTotalPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  historyTotalPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  historyEmptyBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: 16,
    gap: 8,
  },
  historyEmptyTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  historyEmptySub: {
    fontSize: 12,
    lineHeight: 17,
  },
  historyUpgradeBtn: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: '#d97706',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  historyUpgradeBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  historyCycleCard: {
    borderRadius: 16,
    borderWidth: 1.3,
    padding: 14,
    gap: 11,
  },
  historyCycleTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  historyCycleTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    lineHeight: 18,
  },
  historyCyclePrice: {
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 2,
  },
  historyStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  historyStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  historyStatusText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  historyDatesGrid: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  historyGridCell: {
    width: '47%',
  },
  historyGridLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.3,
  },
  historyGridValue: {
    fontSize: 12.5,
    fontWeight: '800',
    marginTop: 2,
  },
  historyLifecycleBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  historyLifecycleText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
  },
  historyInvoiceBtn: {
    alignSelf: 'flex-end',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  historyInvoiceBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },

  // ==================== DELIVERY PARTNER UI PARITY STYLES ====================
  dpHeroPanel: {
    borderRadius: 24,
    borderWidth: 1.2,
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 18,
    alignItems: 'center',
    position: 'relative',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 3,
  },
  dpHeroSettingsBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    zIndex: 5,
  },
  dpAvatarWrapper: {
    position: 'relative',
    marginBottom: 12,
  },
  dpAvatarRing: {
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 3.5,
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dpAvatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: 50,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dpAvatarImage: {
    width: '100%',
    height: '100%',
  },
  dpAvatarText: {
    fontSize: 38,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  dpAvatarCornerBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 3,
  },
  dpHeroName: {
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: -0.3,
    textAlign: 'center',
    maxWidth: '90%',
  },
  dpHeroId: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
    letterSpacing: 0.3,
  },
  dpStatusPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
  },
  dpVerificationText: {
    fontSize: 12,
    fontWeight: '700',
  },
  dpStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 3.5,
    paddingHorizontal: 10,
  },
  dpStatusBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  dpReviewBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    width: '100%',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginTop: 14,
  },
  dpReviewIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dpReviewTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
  },
  dpReviewDesc: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
  },
  dpUpdatePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    width: '100%',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    marginTop: 12,
  },
  dpUpdatePhotoBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  dpAccountMetaBox: {
    width: '100%',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 6,
  },
  dpMetaItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dpMetaLine: {
    fontSize: 12.5,
    flex: 1,
  },
  dpMetaKey: {
    fontWeight: '600',
  },
  dpMetaVal: {
    fontWeight: '700',
  },
  dpHeroStatsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 11,
    marginTop: 14,
  },
  dpHeroStatItem: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  dpHeroStatVal: {
    fontSize: 14.5,
    fontWeight: '900',
  },
  dpHeroStatLbl: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 2,
  },
  dpHeroStatDivider: {
    width: 1,
    height: 26,
  },
  dpCardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    marginTop: 12,
  },
  dpSyncBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
  dpSyncBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  dpEditBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
  dpEditBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  dpLastSyncedCaption: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 9,
  },
  dpQuickActionsStrip: {
    flexDirection: 'row',
    gap: 10,
  },
  dpQuickTile: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  dpQuickTileIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dpQuickTileLabel: {
    fontSize: 11.5,
    fontWeight: '700',
  },
});
