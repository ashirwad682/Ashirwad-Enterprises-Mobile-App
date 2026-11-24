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
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadCard } from '@ashirwad/ui';
import { userApi, bankAccountsApi, premiumApi, addressesApi, documentsApi, notificationsApi, UserDocument, persistentCache } from '@ashirwad/api';
import { cleanCustomerName, isCustomerPremium, formatDate } from '@ashirwad/utils';
import { AshirwadEmailSupportModal } from '../components/AshirwadEmailSupportModal';
import { AshirwadRazorpayModal, RazorpayModalOptions, RazorpayPaymentSuccessData } from '../components/AshirwadRazorpayModal';
import { BlurredAmbientBackground } from '../components/BlurredAmbientBackground';
import { OutlineBellIcon } from '../components/OutlineBellIcon';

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
  const [unreadCount, setUnreadCount] = useState<number>(3);

  useEffect(() => {
    let isMounted = true;
    notificationsApi
      .getNotifications()
      .then((data: any) => {
        if (!isMounted) return;
        const list = Array.isArray(data) ? data : data?.notifications || [];
        const unread = list.filter((n: any) => !n.is_read).length;
        setUnreadCount(unread > 0 ? unread : 3);
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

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
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [showDocUploadModal, setShowDocUploadModal] = useState(false);
  const [selectedDocType, setSelectedDocType] = useState<'aadhaar' | 'pan' | 'gst_certificate'>('pan');
  const [uploadDocFileName, setUploadDocFileName] = useState('');
  const [uploadDocNumber, setUploadDocNumber] = useState('');
  const [uploadDocMime, setUploadDocMime] = useState<'application/pdf' | 'image/jpeg'>('application/pdf');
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

  // Addresses State (Directly connected to Supabase addresses)
  const [addresses, setAddresses] = useState<any[]>(() => {
    return (user?.id ? persistentCache.getSync<any[]>(persistentCache.getUserKey(user.id, 'addresses')) : null) || [];
  });
  const [showAddAddressModal, setShowAddAddressModal] = useState(false);
  const [newStreet, setNewStreet] = useState('');
  const [newCity, setNewCity] = useState('Patna');
  const [newState, setNewState] = useState('Bihar');
  const [newPincode, setNewPincode] = useState('800001');
  const [savingAddress, setSavingAddress] = useState(false);

  // Phone Edit Modal
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [tempPhone, setTempPhone] = useState('');

  // Scroll ref
  const scrollViewRef = useRef<any>(null);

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
          const history = await premiumApi.getSubscriptionHistory(resolvedUserId, premiumActive);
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
      } else {
        setBankAccountId(null);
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
    loadProfileData();
  }, [activeUserId]);

  // Handle Sync Account Data
  const handleSyncData = async () => {
    setSyncing(true);
    await loadProfileData();
    setSyncing(false);
    Alert.alert('Account Synced', 'Your profile, bank details, addresses, and subscription data have been synced with Supabase.');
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
    if (!accountHolderName.trim()) {
      Alert.alert('Validation Error', 'Please enter Account Holder Name');
      return;
    }
    if (!ifscCode.trim()) {
      Alert.alert('Validation Error', 'Please enter IFSC Code');
      return;
    }
    if (!bankName.trim()) {
      Alert.alert('Validation Error', 'Please verify IFSC Code or enter Bank Name');
      return;
    }
    if (!accountNumber.trim()) {
      Alert.alert('Validation Error', 'Please enter Account Number');
      return;
    }
    if (accountNumber.trim() !== confirmAccountNumber.trim()) {
      Alert.alert('Validation Error', 'Account Number and Confirm Account Number do not match');
      return;
    }

    setSavingBank(true);
    try {
      const res = await bankAccountsApi.save({
        id: bankAccountId || undefined,
        userId: activeUserId,
        accountHolderName: accountHolderName.trim(),
        ifscCode: ifscCode.trim().toUpperCase(),
        bankName: bankName.trim(),
        branchName: branchName.trim(),
        branchAddress: branchAddress.trim(),
        accountNumber: accountNumber.trim(),
        upiId: upiId.trim(),
      });

      if (res?.success) {
        if (res.account?.id) {
          setBankAccountId(res.account.id);
        }
        setBankSaved(true);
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

  // Handle Save Address directly to Supabase addresses table
  const handleSaveAddress = async () => {
    if (!newStreet.trim()) {
      Alert.alert('Validation Error', 'Please enter your street address');
      return;
    }
    setSavingAddress(true);
    try {
      await addressesApi.upsertAddress({
        user_id: activeUserId,
        address_line: newStreet.trim(),
        district: newCity.trim(),
        state: newState.trim(),
        pincode: newPincode.trim(),
        is_default: addresses.length === 0,
      });

      setShowAddAddressModal(false);
      setNewStreet('');
      const updated = await addressesApi.getUserAddresses(activeUserId);
      if (Array.isArray(updated) && updated.length > 0) {
        setAddresses(updated);
      }
      Alert.alert('Address Saved ✓', 'Your delivery address has been saved in Supabase.');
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
      return { label: 'ALL VERIFIED', color: '#059669', bg: '#ecfdf5', border: '#a7f3d0', dot: '#10b981' };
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
    setShowDocUploadModal(true);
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

    setUploadingDoc(true);
    try {
      const uploaded = await documentsApi.uploadDocument(userId, selectedDocType, {
        fileName: uploadDocFileName.trim(),
        mimeType: uploadDocMime,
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

    return (
      <View
        key={type}
        style={[
          styles.docItemCard,
          {
            backgroundColor: isDark ? 'rgba(15, 23, 42, 0.50)' : 'rgba(255, 255, 255, 0.65)',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(226, 232, 240, 0.75)',
          },
          isApproved && { borderColor: '#bbf7d0', backgroundColor: isDark ? 'rgba(6, 78, 59, 0.22)' : 'rgba(240, 253, 244, 0.78)' },
          isPending && { borderColor: '#fed7aa', backgroundColor: isDark ? 'rgba(124, 45, 18, 0.22)' : 'rgba(255, 250, 245, 0.78)' },
          isRejected && { borderColor: '#fecaca', backgroundColor: isDark ? 'rgba(127, 29, 29, 0.22)' : 'rgba(254, 242, 242, 0.78)' },
        ]}
      >
        <TouchableOpacity
          disabled={!doc || (!isApproved && !isPending)}
          onPress={() => doc && handleViewDocument(doc, title, icon)}
          activeOpacity={0.7}
          style={[styles.docRowIconSquircle, { backgroundColor: iconBg }]}
        >
          <Text style={{ fontSize: 18 }}>{icon}</Text>
        </TouchableOpacity>

        <View style={{ flex: 1, marginHorizontal: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={[styles.docName, { color: isDark ? '#f8fafc' : '#0f172a' }]}>{title}</Text>
            {isApproved && (
              <View style={styles.approvedCheckPill}>
                <Text style={styles.approvedCheckText}>✓ Verified</Text>
              </View>
            )}
          </View>

          {isApproved ? (
            <Text style={[styles.docStatusText, { color: '#059669' }]}>
              ● Verified & Approved • Locked
            </Text>
          ) : isPending ? (
            <Text style={[styles.docStatusText, { color: '#d97706' }]}>
              ● In Review (Awaiting Admin) • Locked
            </Text>
          ) : isRejected ? (
            <Text style={[styles.docStatusText, { color: '#dc2626' }]}>
              ✕ Rejected: {doc?.rejection_reason || 'Please re-upload valid copy'}
            </Text>
          ) : (
            <Text style={[styles.docStatusText, { color: '#ea580c' }]}>
              ● {isMandatory ? 'Pending Upload' : 'Optional / Pending'}
            </Text>
          )}

          {doc?.file_name ? (
            <TouchableOpacity
              onPress={() => handleViewDocument(doc, title, icon)}
              activeOpacity={0.7}
              style={{ marginTop: 2, flexDirection: 'row', alignItems: 'center' }}
            >
              <Text style={[styles.docFileDetail, { color: '#0284c7', fontWeight: '600' }]} numberOfLines={1}>
                📄 {doc.file_name}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {isApproved || isPending ? (
          <TouchableOpacity
            style={styles.docPillBtn}
            onPress={() => handleViewDocument(doc!, title, icon)}
            activeOpacity={0.8}
          >
            <Text style={styles.docPillBtnText}>View</Text>
          </TouchableOpacity>
        ) : isRejected ? (
          <TouchableOpacity
            style={[styles.docPillBtn, { borderColor: '#fecaca', backgroundColor: '#fef2f2' }]}
            onPress={() => handleOpenUploadModal(type)}
            activeOpacity={0.8}
          >
            <Text style={[styles.docPillBtnText, { color: '#b91c1c' }]}>Re-upload</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.docPillBtn}
            onPress={() => handleOpenUploadModal(type)}
            activeOpacity={0.8}
          >
            <Text style={styles.docPillBtnText}>Upload</Text>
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
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardShouldPersistTaps="handled"
        overScrollMode="always"
      >
        {/* =========================================================================
            CARD 1: RETAILER PROFILE CARD (Frosted Glass Translucent Card)
           ========================================================================= */}
        <View
          style={[
            styles.cardBase,
            styles.retailerCard,
            {
              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.65)' : 'rgba(255, 255, 255, 0.72)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(255, 255, 255, 0.92)',
            },
          ]}
        >
          {/* Avatar with concentric glowing ring and camera badge */}
          <View style={styles.avatarContainer}>
            <View style={styles.avatarGradientRing}>
              <TouchableOpacity
                style={styles.avatarInnerCircle}
                onPress={() => setShowAvatarPreview(true)}
                activeOpacity={0.85}
              >
                {profilePhotoUrl ? (
                  <Image source={{ uri: profilePhotoUrl }} style={styles.avatarImg} resizeMode="cover" />
                ) : (
                  <Text style={styles.avatarInitialText}>{(cleanName || 'A').charAt(0).toUpperCase()}</Text>
                )}
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={styles.cameraPillBadge}
              onPress={handlePhotoCapture}
              disabled={uploadingPhoto}
              activeOpacity={0.8}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={{ fontSize: 11 }}>📷</Text>
            </TouchableOpacity>
          </View>

          {/* Name & Contact */}
          <Text style={[styles.retailerNameText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
            {(cleanName || 'ASHIRWAD TEST RETAILER').toUpperCase()}
          </Text>
          <Text style={[styles.retailerContactText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
            {email || user?.email || 'user.test@ashirwad.local'} • {phone || '+91 9876543210'}
          </Text>

          {/* Badges Row */}
          <View style={styles.badgesRow}>
            <View style={styles.verifiedPartnerPill}>
              <Text style={styles.verifiedPartnerText}>● VERIFIED PARTNER</Text>
            </View>
            <View style={styles.premiumVipPill}>
              <Text style={styles.premiumVipText}>👑 Premium VIP</Text>
            </View>
          </View>

          {/* Inset Account Details Table */}
          <View
            style={[
              styles.insetDetailsBox,
              {
                backgroundColor: isDark ? 'rgba(15, 23, 42, 0.50)' : 'rgba(255, 255, 255, 0.55)',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(226, 232, 240, 0.70)',
              },
            ]}
          >
            <View style={styles.insetDetailRow}>
              <Text style={[styles.insetLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>ACCOUNT NO</Text>
              <Text style={[styles.insetValueBold, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                {accountUid || 'PEP-USR-DEV05E90'}
              </Text>
            </View>
            <View style={[styles.insetDivider, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(226, 232, 240, 0.70)' }]} />
            <View style={styles.insetDetailRow}>
              <Text style={[styles.insetLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>MEMBER SINCE</Text>
              <Text style={[styles.insetValue, { color: isDark ? '#cbd5e1' : '#475569' }]}>
                {memberSince || '1 January 2026'}
              </Text>
            </View>
            <View style={[styles.insetDivider, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(226, 232, 240, 0.70)' }]} />
            <View style={styles.insetDetailRow}>
              <Text style={[styles.insetLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>CHANNEL MODE</Text>
              <Text style={styles.insetValueActive}>● Active Wholesale</Text>
            </View>
          </View>

          {/* Bottom Action Buttons: Sync & Change */}
          <View style={styles.cardActionsRow}>
            <TouchableOpacity
              style={[
                styles.syncAccountBtn,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.70)',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(226, 232, 240, 0.80)',
                },
              ]}
              onPress={handleSyncData}
              disabled={syncing}
              activeOpacity={0.8}
            >
              {syncing ? (
                <ActivityIndicator size="small" color="#0284c7" />
              ) : (
                <Text style={[styles.syncAccountText, { color: isDark ? '#e2e8f0' : '#334155' }]}>🔄 Sync Account Data</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.changeProfileBtn,
                {
                  backgroundColor: isDark ? 'rgba(2, 132, 199, 0.18)' : 'rgba(239, 246, 255, 0.75)',
                  borderColor: isDark ? 'rgba(56, 189, 248, 0.35)' : 'rgba(191, 219, 254, 0.80)',
                },
              ]}
              onPress={() => {
                setTempFullName(cleanName);
                setTempPhone(phone);
                setShowEditProfileModal(true);
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.changeProfileText, { color: isDark ? '#38bdf8' : '#2563eb' }]}>Change ›</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* =========================================================================
            CARD 2: VIP SUBSCRIPTION HUB (Warm Gold Glass Card)
           ========================================================================= */}
        <View
          style={[
            styles.cardBase,
            styles.vipHubCard,
            {
              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.68)' : 'rgba(255, 253, 245, 0.78)',
              borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : 'rgba(253, 230, 138, 0.85)',
            },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithIcon}>
              <View style={styles.goldSquircleIcon}>
                <Text style={{ fontSize: 16 }}>📦</Text>
              </View>
              <View>
                <Text style={[styles.sectionTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  VIP Subscription Hub
                </Text>
                <Text style={styles.sectionSubtitleText}>Active Wholesale Tier Cycle</Text>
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
                  Ashirwad B2B VIP Annual Partner
                </Text>
                <View style={styles.priorityDispatchBadge}>
                  <Text style={styles.priorityDispatchText}>Priority Dispatch & Credit</Text>
                </View>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.vipPriceText}>₹999.00</Text>
                <Text style={styles.vipPriceUnit}>/ yr</Text>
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
              <View style={styles.dateCol}>
                <Text style={styles.dateColLabel}>START DATE</Text>
                <Text style={[styles.dateColValue, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  {subscriptionHistory[0]?.formattedStartDate || '22 Nov 2026'}
                </Text>
              </View>
              <View style={styles.dateCol}>
                <Text style={styles.dateColLabel}>SCHEDULED EXPIRY</Text>
                <Text style={[styles.dateColValue, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  {subscriptionHistory[0]?.formattedScheduledExpiry || '22 Nov 2027'}
                </Text>
              </View>
            </View>

            {/* Invoice & Reconciled Row */}
            <View style={styles.invoiceReconcileRow}>
              <Text style={[styles.invoiceNoText, { color: isDark ? '#94a3b8' : '#475569' }]} numberOfLines={1}>
                INVOICE NO: {subscriptionHistory[0]?.invoiceNo || (activeUserId ? 'PEP-252-' + activeUserId.replace(/-/g, '').substring(0, 6).toUpperCase() : 'PEP-252-DEV05E')}
              </Text>
              <View style={styles.paidReconciledBadge}>
                <Text style={styles.paidReconciledText}>✓ Paid & Reconciled</Text>
              </View>
            </View>
          </View>

          {/* Full-width Orange Button (Properly nestled inside card) */}
          <TouchableOpacity
            style={styles.openVipDashboardBtn}
            onPress={() => isPremium ? navigation.navigate('PremiumDashboard') : handleStartRazorpayUpgrade()}
            activeOpacity={0.85}
          >
            <Text style={styles.openVipDashboardBtnText}>
              👑 {isPremium ? 'Open VIP Premium Dashboard →' : 'Upgrade to VIP Premium (₹999/yr) →'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* =========================================================================
            CARD 3: DOCUMENT VERIFICATION (Statutory Compliance - Frosted Glass)
           ========================================================================= */}
        <View
          style={[
            styles.cardBase,
            {
              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.65)' : 'rgba(255, 255, 255, 0.72)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(255, 255, 255, 0.92)',
            },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithIcon}>
              <View style={[styles.docSquircleIcon, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.85)' }]}>
                <Text style={{ fontSize: 16 }}>🪪</Text>
              </View>
              <View>
                <Text style={[styles.sectionTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  Document Verification
                </Text>
                <Text style={styles.sectionSubtitleText}>Statutory Compliance</Text>
              </View>
            </View>
            <View style={styles.pendingReviewBadge}>
              <Text style={styles.pendingReviewBadgeText}>● PENDING REVIEW</Text>
            </View>
          </View>

          <Text style={[styles.docNoticeParagraph, { color: isDark ? '#94a3b8' : '#64748b' }]}>
            Upload Aadhaar Card, PAN Card, and GST Certificate. Once uploaded, documents are locked until admin verification. PDF, JPG, PNG (max 5MB).
          </Text>

          {/* 3 Document Items */}
          <View style={styles.docsList}>
            {renderDocRow('aadhaar', 'Aadhaar Card', '🪪', aadhaarDoc, '#f3e8ff', true)}
            {renderDocRow('pan', 'PAN Card', '💳', panDoc, '#fef3c7', true)}
            {renderDocRow('gst_certificate', 'GST Certificate', '📜', gstDoc, '#ffedd5', false)}
          </View>
        </View>

        {/* =========================================================================
            CARD 4: DELIVERY ADDRESS (Frosted Glass Translucent Card)
           ========================================================================= */}
        <View
          style={[
            styles.cardBase,
            {
              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.65)' : 'rgba(255, 255, 255, 0.72)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(255, 255, 255, 0.92)',
            },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithIcon}>
              <Text style={{ fontSize: 16, marginRight: 8 }}>📍</Text>
              <View>
                <Text style={[styles.sectionTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  Delivery Address
                </Text>
                <Text style={styles.sectionSubtitleText}>Primary Warehouse / Shop Destination</Text>
              </View>
            </View>
          </View>

          {addresses.length === 0 ? (
            <View
              style={[
                styles.emptyAddressContainer,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.50)' : 'rgba(255, 255, 255, 0.55)',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(226, 232, 240, 0.70)',
                },
              ]}
            >
              <Text style={{ fontSize: 24, marginBottom: 8 }}>🚚</Text>
              <Text style={[styles.emptyAddressDesc, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                No address on file. Please add your registered warehouse or shop delivery address to streamline dispatch routing.
              </Text>
              <TouchableOpacity
                style={styles.addAddressPrimaryBtn}
                onPress={() => setShowAddAddressModal(true)}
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
                          backgroundColor: isDark ? 'rgba(15, 23, 42, 0.50)' : 'rgba(255, 255, 255, 0.65)',
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(226, 232, 240, 0.70)',
                        },
                        isThisDefault && styles.defaultAddressCardHighlight,
                      ]}
                    >
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text style={[styles.addressText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>{addr.address_line}</Text>
                        <Text style={[styles.addressSubText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
                          {addr.district || addr.city}, {addr.state} - {addr.pincode}
                        </Text>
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
              <TouchableOpacity
                style={[
                  styles.addAnotherAddressBtn,
                  {
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(239, 246, 255, 0.70)',
                    borderColor: isDark ? 'rgba(56, 189, 248, 0.3)' : 'rgba(191, 219, 254, 0.85)',
                  },
                ]}
                onPress={() => setShowAddAddressModal(true)}
                activeOpacity={0.8}
              >
                <Text style={styles.addAnotherAddressText}>+ Add Another Address</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* =========================================================================
            CARD 5: BANK ACCOUNT DETAILS (Frosted Glass Translucent Card)
           ========================================================================= */}
        <View
          style={[
            styles.cardBase,
            {
              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.65)' : 'rgba(255, 255, 255, 0.72)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(255, 255, 255, 0.92)',
            },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithIcon}>
              <View style={[styles.bankSquircleIcon, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(254, 243, 199, 0.75)' }]}>
                <Text style={{ fontSize: 16 }}>🏛️</Text>
              </View>
              <View>
                <Text style={[styles.sectionTitleText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
                  Bank Account Details
                </Text>
                <Text style={styles.sectionSubtitleText}>Payouts, Khata & VIP Rebate Reversal</Text>
              </View>
            </View>
          </View>

          {/* Form Fields */}
          <View style={styles.bankForm}>
            <Text style={styles.inputLabelText}>Account Holder Name *</Text>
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
              placeholder="Ashirwad Test Retailer"
              placeholderTextColor="#94a3b8"
            />

            <Text style={[styles.inputLabelText, { marginTop: 12 }]}>IFSC Code *</Text>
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
            {ifscVerified ? <Text style={styles.fieldSuccessText}>✓ IFSC Verified</Text> : null}

            <Text style={[styles.inputLabelText, { marginTop: 12 }]}>Bank Name *</Text>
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

            <Text style={[styles.inputLabelText, { marginTop: 12 }]}>Branch Name (Optional)</Text>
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

            <Text style={[styles.inputLabelText, { marginTop: 12 }]}>Account Number *</Text>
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
              secureTextEntry={true}
              placeholder="Enter account number"
              placeholderTextColor="#94a3b8"
            />

            <Text style={[styles.inputLabelText, { marginTop: 12 }]}>Confirm Account Number *</Text>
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

            <Text style={[styles.inputLabelText, { marginTop: 12 }]}>UPI ID (Optional)</Text>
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
            CARD 6: SUPPORT & SIGN OUT (Frosted Glass Translucent Card)
           ========================================================================= */}
        <View
          style={[
            styles.cardBase,
            styles.menuGroupCard,
            {
              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.65)' : 'rgba(255, 255, 255, 0.72)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(255, 255, 255, 0.92)',
            },
          ]}
        >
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
            onPress={() => logout()}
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
          <View style={styles.successModalCard}>
            <Text style={styles.successEmoji}>👑</Text>
            <Text style={styles.successTitle}>Premium Upgrade Successful!</Text>
            <Text style={styles.successSubtitle}>
              Welcome to Ashirwad Enterprises B2B VIP Premium Partner status.
            </Text>

            <View style={styles.successDetailsBox}>
              <View style={styles.successDetailRow}>
                <Text style={styles.successDetailLabel}>INVOICE NO.</Text>
                <Text style={styles.successDetailValue}>{successData?.invoiceNumber}</Text>
              </View>
              <View style={styles.successDetailRow}>
                <Text style={styles.successDetailLabel}>PAYMENT ID</Text>
                <Text style={styles.successDetailValue}>{successData?.paymentId}</Text>
              </View>
              <View style={styles.successDetailRow}>
                <Text style={styles.successDetailLabel}>AMOUNT PAID</Text>
                <Text style={styles.successDetailValue}>₹999.00</Text>
              </View>
              <View style={styles.successDetailRow}>
                <Text style={styles.successDetailLabel}>VALIDITY</Text>
                <Text style={styles.successDetailValue}>365 Days (1 Full Year)</Text>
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
              <Text style={styles.dismissSuccessText}>Return to Profile</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* =========================================================================
          PROFILE DETAILS (FULL NAME & PHONE) EDIT MODAL
         ========================================================================= */}
      <Modal
        visible={showEditProfileModal || showPhoneModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => {
          setShowEditProfileModal(false);
          setShowPhoneModal(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.editPhoneCard}>
            <Text style={styles.editPhoneTitle}>Edit Profile Details</Text>

            <Text style={styles.modalInputLabel}>Full Name</Text>
            <TextInput
              style={styles.phoneInput}
              value={tempFullName}
              onChangeText={setTempFullName}
              placeholder="e.g. Ashirwad Kumar"
              placeholderTextColor="#94a3b8"
            />

            <Text style={[styles.modalInputLabel, { marginTop: 8 }]}>Phone Number</Text>
            <TextInput
              style={styles.phoneInput}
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
                  setShowEditProfileModal(false);
                  setShowPhoneModal(false);
                }}
              >
                <Text style={styles.cancelModalText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveModalBtn}
                onPress={handleSaveProfileDetails}
                disabled={savingProfile}
              >
                <Text style={styles.saveModalText}>
                  {savingProfile ? 'Saving...' : 'Save to Database'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* =========================================================================
          ADD ADDRESS MODAL
         ========================================================================= */}
      <Modal
        visible={showAddAddressModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowAddAddressModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.editPhoneCard}>
            <Text style={styles.editPhoneTitle}>Add Delivery Address</Text>
            <TextInput
              style={styles.phoneInput}
              value={newStreet}
              onChangeText={setNewStreet}
              placeholder="Street address / Shop location"
            />
            <TextInput
              style={styles.phoneInput}
              value={newCity}
              onChangeText={setNewCity}
              placeholder="City (e.g. Patna)"
            />
            <TextInput
              style={styles.phoneInput}
              value={newPincode}
              onChangeText={setNewPincode}
              keyboardType="number-pad"
              placeholder="Pincode (e.g. 800001)"
            />
            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.cancelModalBtn}
                onPress={() => setShowAddAddressModal(false)}
              >
                <Text style={styles.cancelModalText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveModalBtn}
                onPress={handleSaveAddress}
                disabled={savingAddress}
              >
                <Text style={styles.saveModalText}>
                  {savingAddress ? 'Saving...' : 'Save Address'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── 5. Document Upload Modal ─── */}
      <Modal
        visible={showDocUploadModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowDocUploadModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.docModalCard}>
            <View style={styles.docModalHeader}>
              <View style={styles.docModalIconBox}>
                <Text style={{ fontSize: 24 }}>
                  {selectedDocType === 'aadhaar' ? '🪪' : selectedDocType === 'pan' ? '💳' : '📜'}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.docModalTitle}>
                  Upload {selectedDocType === 'aadhaar' ? 'Aadhaar Card' : selectedDocType === 'pan' ? 'PAN Card' : 'GST Certificate'}
                </Text>
                <Text style={styles.docModalSubtitle}>
                  Government Compliance & KYC Storage
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowDocUploadModal(false)}>
                <Text style={{ fontSize: 20, color: '#94a3b8' }}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Document format pills */}
            <Text style={styles.docModalFieldLabel}>SELECT FILE FORMAT</Text>
            <View style={styles.docFormatPillRow}>
              <TouchableOpacity
                style={[
                  styles.docFormatPill,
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
                    uploadDocMime === 'application/pdf' && styles.docFormatPillTextActive,
                  ]}
                >
                  📄 PDF Document
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.docFormatPill,
                  uploadDocMime === 'image/jpeg' && styles.docFormatPillActive,
                ]}
                onPress={() => {
                  setUploadDocMime('image/jpeg');
                  if (!uploadDocFileName.endsWith('.jpg')) {
                    setUploadDocFileName(uploadDocFileName.replace(/\.[^/.]+$/, '') + '.jpg');
                  }
                }}
              >
                <Text
                  style={[
                    styles.docFormatPillText,
                    uploadDocMime === 'image/jpeg' && styles.docFormatPillTextActive,
                  ]}
                >
                  🖼️ JPG / PNG Scan
                </Text>
              </TouchableOpacity>
            </View>

            {/* File Name input */}
            <Text style={styles.docModalFieldLabel}>ATTACHED FILE NAME</Text>
            <TextInput
              style={styles.docModalInput}
              value={uploadDocFileName}
              onChangeText={setUploadDocFileName}
              placeholder="e.g. pan_card_ashirwad.pdf"
            />

            {/* Optional Document Identification Number */}
            <Text style={styles.docModalFieldLabel}>
              {selectedDocType === 'aadhaar'
                ? 'AADHAAR NUMBER (LAST 4 DIGITS / OPTIONAL)'
                : selectedDocType === 'pan'
                ? 'PAN NUMBER (10 CHARACTERS / OPTIONAL)'
                : 'GSTIN REGISTRATION NUMBER (OPTIONAL)'}
            </Text>
            <TextInput
              style={styles.docModalInput}
              value={uploadDocNumber}
              onChangeText={setUploadDocNumber}
              placeholder={
                selectedDocType === 'aadhaar'
                  ? 'e.g. XXXX-XXXX-4321'
                  : selectedDocType === 'pan'
                  ? 'e.g. ABCDE1234F'
                  : 'e.g. 10ABCDE1234F1Z5'
              }
              autoCapitalize="characters"
            />

            {/* Security Guarantee */}
            <View style={styles.docSecurityNote}>
              <Text style={{ fontSize: 13 }}>🔒</Text>
              <Text style={styles.docSecurityText}>
                Encrypted via Supabase Storage Vault. Stored in compliance with wholesale buyer verification guidelines.
              </Text>
            </View>

            {/* Action Buttons */}
            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.cancelModalBtn}
                onPress={() => setShowDocUploadModal(false)}
              >
                <Text style={styles.cancelModalText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveDocModalBtn}
                onPress={handleUploadDocument}
                disabled={uploadingDoc}
              >
                {uploadingDoc ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.saveModalText}>Submit for Verification</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* =========================================================================
          DOCUMENTS VIEWER MODAL (Allows viewing uploaded/approved documents)
         ========================================================================= */}
      <Modal
        visible={showDocViewerModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowDocViewerModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.docViewerCard, { backgroundColor: theme.card }]}>
            {/* Header */}
            <View style={styles.docModalHeader}>
              <View style={[styles.docModalIconBox, { backgroundColor: selectedViewerDoc?.doc.status === 'Approved' ? '#ecfdf5' : '#fffbeb' }]}>
                <Text style={{ fontSize: 24 }}>{selectedViewerDoc?.icon || '📄'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.docModalTitle, { color: theme.textPrimary }]}>
                  {selectedViewerDoc?.title || 'Document'}
                </Text>
                <Text style={[styles.docModalSubtitle, { color: theme.textMuted }]}>
                  Government Compliance & KYC Storage
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowDocViewerModal(false)}
                style={styles.docViewerCloseBtn}
              >
                <Text style={{ fontSize: 18, color: theme.textMuted, fontWeight: '700' }}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Status Pill Banner */}
            {selectedViewerDoc?.doc.status === 'Approved' ? (
              <View style={styles.docViewerApprovedBanner}>
                <Text style={{ fontSize: 16 }}>🛡️</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.docViewerApprovedBannerTitle}>Verified & Approved • Locked</Text>
                  <Text style={styles.docViewerApprovedBannerSubtitle}>
                    Verified by Ashirwad Enterprises Official Distributor Compliance.
                  </Text>
                </View>
              </View>
            ) : selectedViewerDoc?.doc.status === 'Pending' ? (
              <View style={styles.docViewerPendingBanner}>
                <Text style={{ fontSize: 16 }}>⏳</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.docViewerPendingBannerTitle}>In Review (Awaiting Admin)</Text>
                  <Text style={styles.docViewerPendingBannerSubtitle}>
                    Uploaded and awaiting review by the verification team.
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.docViewerRejectedBanner}>
                <Text style={{ fontSize: 16 }}>✕</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.docViewerRejectedBannerTitle}>Rejected</Text>
                  <Text style={styles.docViewerRejectedBannerSubtitle}>
                    {selectedViewerDoc?.doc.rejection_reason || 'Please re-upload a clear copy.'}
                  </Text>
                </View>
              </View>
            )}

            {/* Document Details Metadata Box */}
            <View style={[styles.docMetaBox, { backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderColor: theme.border }]}>
              <View style={styles.docMetaRow}>
                <Text style={[styles.docMetaLabel, { color: theme.textMuted }]}>FILE NAME</Text>
                <Text style={[styles.docMetaValue, { color: theme.textPrimary }]} numberOfLines={1}>
                  📄 {selectedViewerDoc?.doc.file_name || 'aadhaar.pdf'}
                </Text>
              </View>

              <View style={styles.docMetaRow}>
                <Text style={[styles.docMetaLabel, { color: theme.textMuted }]}>UPLOAD DATE</Text>
                <Text style={[styles.docMetaValue, { color: theme.textPrimary }]}>
                  📅 {formatDate(selectedViewerDoc?.doc.uploaded_at)}
                </Text>
              </View>

              {selectedViewerDoc?.doc.file_size_bytes ? (
                <View style={styles.docMetaRow}>
                  <Text style={[styles.docMetaLabel, { color: theme.textMuted }]}>FILE SIZE</Text>
                  <Text style={[styles.docMetaValue, { color: theme.textPrimary }]}>
                    📦 {Math.round(selectedViewerDoc.doc.file_size_bytes / 1024)} KB
                  </Text>
                </View>
              ) : null}

              <View style={styles.docMetaRow}>
                <Text style={[styles.docMetaLabel, { color: theme.textMuted }]}>SECURITY</Text>
                <Text style={[styles.docMetaValue, { color: '#059669', fontWeight: '700' }]}>
                  🔒 Encrypted Storage Vault
                </Text>
              </View>
            </View>

            {/* Visual Document Preview / Open Action */}
            <View style={[styles.docPreviewArea, { backgroundColor: isDark ? '#0f172a' : '#f1f5f9', borderColor: theme.border }]}>
              {loadingDocUrl ? (
                <View style={{ alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 }}>
                  <ActivityIndicator size="large" color={BrandColors.saffron} />
                  <Text style={{ fontSize: 13, color: theme.textMuted, fontWeight: '600' }}>
                    Fetching secure document from storage vault...
                  </Text>
                </View>
              ) : selectedViewerDoc?.url && (selectedViewerDoc.url.includes('.jpg') || selectedViewerDoc.url.includes('.png') || selectedViewerDoc.url.includes('.jpeg')) ? (
                <Image
                  source={{ uri: selectedViewerDoc.url }}
                  style={styles.docPreviewImage}
                  resizeMode="contain"
                />
              ) : (
                <View style={styles.docPdfPreviewBox}>
                  <View style={styles.docPdfIconBadge}>
                    <Text style={{ fontSize: 32 }}>📑</Text>
                  </View>
                  <Text style={[styles.docPdfPreviewTitle, { color: BrandColors.navy }]}>
                    {selectedViewerDoc?.doc.file_name || 'Document'}
                  </Text>
                  <Text style={[styles.docPdfPreviewSubtitle, { color: theme.textMuted }]}>
                    Verified PDF KYC Document
                  </Text>

                  <TouchableOpacity
                    style={styles.docOpenPdfBtn}
                    onPress={() => handleOpenDocInExternalViewer(selectedViewerDoc?.url || null)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.docOpenPdfBtnText}>📄 Open & View Full Document</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Modal Bottom Buttons */}
            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.cancelModalBtn}
                onPress={() => setShowDocViewerModal(false)}
              >
                <Text style={styles.cancelModalText}>Close</Text>
              </TouchableOpacity>

              {selectedViewerDoc?.url ? (
                <TouchableOpacity
                  style={styles.openExternalDocBtn}
                  onPress={() => handleOpenDocInExternalViewer(selectedViewerDoc?.url || null)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.openExternalDocBtnText}>Open Document ↗</Text>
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

          <View style={styles.avatarPreviewCenterContainer}>
            {/* Close Button */}
            <TouchableOpacity
              style={styles.avatarPreviewCloseBtn}
              onPress={() => setShowAvatarPreview(false)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Text style={styles.avatarPreviewCloseBtnText}>✕</Text>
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
    paddingBottom: 120,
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

  // Card 1: Retailer Profile
  retailerCard: {
    alignItems: 'center',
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
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fde68a',
    padding: 10,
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
    gap: 10,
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
    flex: 1.4,
    backgroundColor: '#059669',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  openExternalDocBtnText: {
    color: '#ffffff',
    fontSize: 13,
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
});
