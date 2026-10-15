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
} from 'react-native';
import { useTheme, BrandColors } from '@ashirwad/theme';
import { useAuth } from '@ashirwad/auth';
import { AshirwadCard } from '@ashirwad/ui';
import { userApi, bankAccountsApi, premiumApi, addressesApi, documentsApi, UserDocument, persistentCache } from '@ashirwad/api';
import { cleanCustomerName, isCustomerPremium, formatDate } from '@ashirwad/utils';
import { AshirwadEmailSupportModal } from '../components/AshirwadEmailSupportModal';
import { AshirwadRazorpayModal, RazorpayModalOptions, RazorpayPaymentSuccessData } from '../components/AshirwadRazorpayModal';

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
  const [fullName, setFullName] = useState(cleanCustomerName(user?.full_name) || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [memberSince, setMemberSince] = useState(
    user?.created_at
      ? new Date(user.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
      : ''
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
  const [isPremium, setIsPremium] = useState(false);
  const [isVerified, setIsVerified] = useState(user?.is_verified ?? false);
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

  // Sync profilePhotoUrl when user updates from AuthContext
  useEffect(() => {
    if (user?.profile_photo_url !== undefined) {
      setProfilePhotoUrl(user.profile_photo_url || null);
    }
  }, [user?.profile_photo_url]);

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

      const resolvedUserId = profile?.id || activeUserId;

      if (profile) {
        setFullName(cleanCustomerName(profile.full_name) || '');
        setEmail(profile.email || '');

        // Format phone: if +916204321382 -> +91 62043 21382
        let rawPhone = profile.phone || '';
        if (rawPhone.startsWith('+91') && !rawPhone.includes(' ') && rawPhone.length >= 13) {
          rawPhone = `+91 ${rawPhone.slice(3, 8)} ${rawPhone.slice(8)}`;
        }
        setPhone(rawPhone);

        // Profile Photo URL from database
        setProfilePhotoUrl(profile.profile_photo_url || null);

        // Member Since from created_at
        if (profile.created_at) {
          const cd = new Date(profile.created_at);
          setMemberSince(cd.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }));
        }

        // Account UID
        if (profile.id) {
          setAccountUid('PEP-USR-' + profile.id.replace(/-/g, '').slice(0, 8).toUpperCase());
        }

        // Last updated from updated_at
        if ((profile as any).updated_at) {
          const d = new Date((profile as any).updated_at);
          setLastUpdated(
            d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) +
              ', ' +
              d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
          );
        }

        const premiumActive = isCustomerPremium(profile);
        setIsPremium(premiumActive);

        // Set verification status from database
        setIsVerified(Boolean(profile.is_verified ?? profile.can_order ?? false));

        // Sync with shared AuthContext so HomeScreen & Drawer update immediately
        updateUser(profile);

        // 2. Subscription History
        const history = await premiumApi.getSubscriptionHistory(resolvedUserId, premiumActive);
        setSubscriptionHistory(history);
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
          isApproved && { borderColor: '#bbf7d0', backgroundColor: isDark ? '#064e3b15' : '#f0fdf4' },
          isPending && { borderColor: '#fed7aa', backgroundColor: isDark ? '#7c2d1215' : '#fffaf5' },
          isRejected && { borderColor: '#fecaca', backgroundColor: isDark ? '#7f1d1d15' : '#fef2f2' },
        ]}
      >
        <TouchableOpacity
          disabled={!doc || (!isApproved && !isPending)}
          onPress={() => doc && handleViewDocument(doc, title, icon)}
          activeOpacity={0.7}
          style={[
            styles.docIconBox,
            isApproved && { borderColor: '#86efac', backgroundColor: '#ecfdf5' },
            isPending && { borderColor: '#fde68a', backgroundColor: '#fffbeb' },
          ]}
        >
          <Text style={{ fontSize: 20 }}>{icon}</Text>
        </TouchableOpacity>

        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={[styles.docName, { color: theme.textPrimary }]}>{title}</Text>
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
              <Text style={{ fontSize: 10, color: '#0284c7', fontWeight: '700', marginLeft: 4 }}>
                (Tap to view 👁️)
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {isApproved ? (
          <TouchableOpacity
            style={styles.docViewBtnApproved}
            onPress={() => handleViewDocument(doc!, title, icon)}
            activeOpacity={0.7}
          >
            <Text style={styles.docViewBtnApprovedText}>👁️ View</Text>
          </TouchableOpacity>
        ) : isPending ? (
          <TouchableOpacity
            style={styles.docViewBtnPending}
            onPress={() => handleViewDocument(doc!, title, icon)}
            activeOpacity={0.7}
          >
            <Text style={styles.docViewBtnPendingText}>👁️ View</Text>
          </TouchableOpacity>
        ) : isRejected ? (
          <TouchableOpacity
            style={[styles.docUploadBtn, { borderColor: '#ef4444', backgroundColor: '#fee2e2' }]}
            onPress={() => handleOpenUploadModal(type)}
            activeOpacity={0.8}
          >
            <Text style={[styles.docUploadBtnText, { color: '#b91c1c' }]}>Re-upload</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.docUploadBtn}
            onPress={() => handleOpenUploadModal(type)}
            activeOpacity={0.8}
          >
            <Text style={styles.docUploadBtnText}>Upload</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const cleanName = cleanCustomerName(fullName);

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
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        ref={scrollViewRef}
        style={[styles.container, { backgroundColor: theme.background }]}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardShouldPersistTaps="handled"
        overScrollMode="always"
      >
        <View style={styles.content}>
          {/* =========================================================================
              1. AVATAR & ACCOUNT UID CARD (Matching Website Left Panel)
             ========================================================================= */}
          <AshirwadCard variant="elevated" style={styles.avatarCard}>
            {/* Avatar with glowing orange border, tap to preview in center, camera icon to capture */}
            <View style={styles.avatarWrapper}>
              <TouchableOpacity
                style={styles.avatarOuterRing}
                activeOpacity={0.8}
                onPress={() => setShowAvatarPreview(true)}
                accessibilityRole="button"
                accessibilityLabel="View enlarged profile photo"
              >
                {profilePhotoUrl ? (
                  <Image
                    source={{ uri: profilePhotoUrl }}
                    style={styles.avatarImage}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.avatarInner}>
                    <Text style={styles.avatarInitial}>{cleanName.charAt(0).toUpperCase()}</Text>
                  </View>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cameraIconBadge}
                onPress={handlePhotoCapture}
                disabled={uploadingPhoto}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Capture live photo"
              >
                <Text style={{ fontSize: 13 }}>📷</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setShowAvatarPreview(true)}
              style={{ alignItems: 'center' }}
            >
              <Text style={[styles.cardFullName, { color: theme.textPrimary }]}>{cleanName.toUpperCase()}</Text>
              <Text style={[styles.cardEmail, { color: theme.textMuted }]}>{email}</Text>
            </TouchableOpacity>

            {/* Status Badges Row */}
            <View style={styles.statusBadgesRow}>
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
            <View style={isPremium ? styles.premiumPill : styles.standardPill}>
              <Text style={isPremium ? styles.premiumPillText : styles.standardPillText}>
                {isPremium ? '👑 Premium' : '🏬 Standard'}
              </Text>
            </View>
          </View>

          {/* Capture Live Photo Button */}
          <TouchableOpacity
            style={[styles.capturePhotoBtn, uploadingPhoto && { opacity: 0.6 }]}
            disabled={uploadingPhoto}
            onPress={handlePhotoCapture}
          >
            {uploadingPhoto ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color="#3b82f6" />
                <Text style={[styles.capturePhotoText, { color: '#3b82f6' }]}>Saving to Database...</Text>
              </View>
            ) : (
              <Text style={styles.capturePhotoText}>📷 Capture Live Photo</Text>
            )}
          </TouchableOpacity>

          {/* UID & Channel Mode Info Box */}
          <View style={styles.accountInfoBox}>
            <View style={styles.accountInfoRow}>
              <Text style={styles.accountInfoLabel}>ACCOUNT UID</Text>
              <Text style={styles.accountInfoValue}>{accountUid}</Text>
            </View>
            <View style={styles.accountInfoDivider} />
            <View style={styles.accountInfoRow}>
              <Text style={styles.accountInfoLabel}>MEMBER SINCE</Text>
              <Text style={styles.accountInfoValue}>{memberSince}</Text>
            </View>
            <View style={styles.accountInfoDivider} />
            <View style={styles.accountInfoRow}>
              <Text style={styles.accountInfoLabel}>CHANNEL MODE</Text>
              <View style={styles.activeChannelRow}>
                <View style={styles.greenDot} />
                <Text style={styles.activeChannelText}>Active</Text>
              </View>
            </View>
          </View>

          {/* Sync Account Data Button */}
          <TouchableOpacity style={styles.syncBtn} onPress={handleSyncData} disabled={syncing}>
            {syncing ? (
              <ActivityIndicator size="small" color="#475569" />
            ) : (
              <Text style={styles.syncBtnText}>🔄 Sync Account Data</Text>
            )}
          </TouchableOpacity>
        </AshirwadCard>

        {/* =========================================================================
            2. PROFILE DETAILS CARD (Matching Website Right Top)
           ========================================================================= */}
        <AshirwadCard variant="elevated" style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>Profile details</Text>
            <TouchableOpacity
              style={styles.editInSettingsBtn}
              onPress={() => {
                setTempFullName(cleanName);
                setTempPhone(phone);
                setShowEditProfileModal(true);
              }}
              activeOpacity={0.7}
            >
              <Text style={styles.editInSettingsText}>✏️ Edit Profile</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.gridContainer}>
            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>FULL NAME</Text>
              <Text style={[styles.gridValue, { color: theme.textPrimary }]}>{cleanName}</Text>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>EMAIL ADDRESS</Text>
              <Text style={[styles.gridValue, { color: theme.textPrimary }]}>{email}</Text>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>PHONE NUMBER</Text>
              <View style={styles.phoneValueRow}>
                <Text style={[styles.gridValue, { color: theme.textPrimary }]}>{phone}</Text>
                <TouchableOpacity
                  onPress={() => {
                    setTempFullName(cleanName);
                    setTempPhone(phone);
                    setShowEditProfileModal(true);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.changeLinkText}>Change ↗</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>LAST UPDATED</Text>
              <Text style={[styles.gridValue, { color: theme.textPrimary }]}>{lastUpdated}</Text>
            </View>
          </View>
        </AshirwadCard>

        {/* =========================================================================
            3. ✨ UPGRADE TO B2B PREMIUM CARD (Matching Website Gold/Amber Card)
           ========================================================================= */}
        {!isPremium && (
          <View style={styles.premiumCardWrapper}>
            <View style={styles.premiumCardHeader}>
              <View style={styles.premiumTitleRow}>
                <Text style={styles.sparkleIcon}>✨</Text>
                <Text style={styles.premiumCardTitle}>Upgrade to B2B Premium</Text>
              </View>
              <View style={styles.pricePill}>
                <Text style={styles.pricePillText}>₹999 / Year</Text>
              </View>
            </View>

            <Text style={styles.premiumSubtitle}>
              Supercharge your Authorized business. Unlock premium logistics status, waiver of standard order cancellation rates, and free express deliveries.
            </Text>

            {/* Checklist of perks */}
            <View style={styles.perksList}>
              <View style={styles.perkItem}>
                <Text style={styles.checkIcon}>✓</Text>
                <Text style={styles.perkText}>
                  <Text style={styles.boldText}>5 Free Express Deliveries</Text> loaded automatically every 4 months.
                </Text>
              </View>
              <View style={styles.perkItem}>
                <Text style={styles.checkIcon}>✓</Text>
                <Text style={styles.perkText}>
                  <Text style={styles.boldText}>24-Hour Early Access</Text> to special promotional sales and allocations.
                </Text>
              </View>
              <View style={styles.perkItem}>
                <Text style={styles.checkIcon}>✓</Text>
                <Text style={styles.perkText}>
                  <Text style={styles.boldText}>VIP Priority processing:</Text> Orders flagged to receive minimum admin cancellation.
                </Text>
              </View>
              <View style={styles.perkItem}>
                <Text style={styles.checkIcon}>✓</Text>
                <Text style={styles.perkText}>
                  <Text style={styles.boldText}>1-Year Validity:</Text> Valid for 365 days. When 1 year is complete, account automatically transitions back to the Standard tier.
                </Text>
              </View>
              <View style={styles.perkItem}>
                <Text style={styles.checkIcon}>✓</Text>
                <Text style={styles.perkText}>
                  <Text style={styles.boldText}>Non-Refundable:</Text> ₹999 annual membership fee is strictly non-refundable upon activation.
                </Text>
              </View>
            </View>

            {/* Orange Upgrade Button with Razorpay Flow */}
            <TouchableOpacity
              style={styles.upgradeOrangeBtn}
              onPress={handleStartRazorpayUpgrade}
              disabled={upgrading}
              activeOpacity={0.85}
            >
              {upgrading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.upgradeOrangeBtnText}>✨ Upgrade Account to Premium</Text>
              )}
            </TouchableOpacity>

            {/* Policy notice box */}
            <View style={styles.policyNoticeBox}>
              <Text style={styles.policyIcon}>⚠️</Text>
              <Text style={styles.policyText}>
                <Text style={styles.boldText}>Subscription Policy:</Text> The ₹999 fee covers 1 full year (365 days) and is <Text style={styles.boldText}>strictly non-refundable</Text>. When one year is complete, the premium status will automatically conclude and the account will revert to the Standard tier.
              </Text>
            </View>
          </View>
        )}

        {/* =========================================================================
            4. 📦 PREMIUM SUBSCRIPTION HISTORY & LIFECYCLE LOG
           ========================================================================= */}
        <AshirwadCard variant="elevated" style={styles.sectionCard}>
          <View style={styles.historyHeaderBlock}>
            <View style={styles.historyTitleRow}>
              <View style={styles.historyIconBox}>
                <Text style={{ fontSize: 20 }}>📜</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.historyTitle, { color: theme.textPrimary }]}>
                  Premium Subscription History & Lifecycle Log
                </Text>
                <Text style={[styles.historySubtitle, { color: theme.textMuted }]}>
                  Complete record of all past and active VIP subscription cycles
                </Text>
              </View>
            </View>

            <View style={styles.historyPillRow}>
              <View style={isPremium ? styles.activeHistoryPill : styles.standardHistoryPill}>
                <Text style={isPremium ? styles.activeHistoryPillText : styles.standardHistoryPillText}>
                  {isPremium ? '👑 Active VIP Partner' : 'Standard Account • 0 Subscriptions'}
                </Text>
              </View>
            </View>
          </View>

          {isPremium && subscriptionHistory.length > 0 ? (
            /* Active VIP Cycle Card */
            <View style={styles.activeCycleCard}>
              <View style={styles.cycleHeaderRow}>
                <View style={styles.cycleBadge}>
                  <Text style={styles.cycleBadgeText}>👑 ACTIVE VIP PARTNER</Text>
                </View>
                <Text style={styles.cycleAmount}>₹999.00 / yr</Text>
              </View>
              <Text style={styles.cyclePlanTitle}>{subscriptionHistory[0]?.plan || 'Ashirwad B2B VIP Annual Partner'}</Text>
              
              <View style={styles.cycleDatesGrid}>
                <View style={styles.cycleDateCol}>
                  <Text style={styles.cycleDateLabel}>START DATE</Text>
                  <Text style={styles.cycleDateValue}>{subscriptionHistory[0]?.formattedStartDate || '21 Sept 2026'}</Text>
                </View>
                <View style={styles.cycleDateCol}>
                  <Text style={styles.cycleDateLabel}>SCHEDULED EXPIRY</Text>
                  <Text style={styles.cycleDateValue}>{subscriptionHistory[0]?.formattedScheduledExpiry || '—'}</Text>
                </View>
              </View>

              <View style={styles.cycleInvoiceBox}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cycleInvoiceLabel}>INVOICE NO.</Text>
                  <Text style={styles.cycleInvoiceValue} numberOfLines={1}>
                    {subscriptionHistory[0]?.invoiceNo || (activeUserId ? 'PEP-INV-' + activeUserId.replace(/-/g, '').substring(0, 6).toUpperCase() : 'PEP-INV-PENDING')}
                  </Text>
                </View>
                <View style={styles.cycleInvoicePill}>
                  <Text style={styles.cycleInvoicePillText}>✓ Paid & Reconciled</Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.openDashboardBtn}
                onPress={() => navigation.navigate('PremiumDashboard')}
                activeOpacity={0.85}
              >
                <Text style={styles.openDashboardText}>👑 Open VIP Premium Dashboard →</Text>
              </TouchableOpacity>
            </View>
          ) : (
            /* Empty State */
            <View style={styles.emptyHistoryBox}>
              <View style={styles.emptyHistoryTextCol}>
                <Text style={styles.emptyHistoryTitle}>No previous VIP subscription history on record</Text>
                <Text style={styles.emptyHistoryDesc}>
                  This account is currently operating under the Standard B2B tier. When you upgrade to Premium, your 1-year cycles, start/expiry dates, and invoices will be recorded here continuously.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.smallUpgradeBtn}
                onPress={handleStartRazorpayUpgrade}
                disabled={upgrading}
              >
                <Text style={styles.smallUpgradeBtnText}>✨ Upgrade (₹999/yr)</Text>
              </TouchableOpacity>
            </View>
          )}
        </AshirwadCard>

        {/* =========================================================================
            5. DOCUMENT VERIFICATION CARD (Dynamic Database Sync)
           ========================================================================= */}
        <AshirwadCard variant="elevated" style={styles.sectionCard}>
          <View style={styles.docHeaderContainer}>
            <View style={styles.docHeaderTopRow}>
              <View style={styles.docHeaderTitleRow}>
                <View style={styles.docHeaderIconBox}>
                  <Text style={{ fontSize: 18 }}>🪪</Text>
                </View>
                <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>Document verification</Text>
              </View>

              {(() => {
                const overall = getOverallDocStatus();
                return (
                  <View style={[styles.overallDocBadge, { backgroundColor: overall.bg, borderColor: overall.border }]}>
                    <View style={[styles.overallDocDot, { backgroundColor: overall.dot }]} />
                    <Text style={[styles.overallDocBadgeText, { color: overall.color }]}>
                      {overall.label}
                    </Text>
                  </View>
                );
              })()}
            </View>

            <Text style={[styles.docNoticeText, { color: theme.textMuted }]}>
              Upload Aadhaar Card, PAN Card, and GST Certificate. Once uploaded, a document is locked until admin rejection.
            </Text>
            <Text style={[styles.docSubNoticeText, { color: theme.textMuted }]}>
              Allowed formats: PDF/JPG/PNG. Maximum size: 5MB per file.
            </Text>
          </View>

          <View style={styles.docsContainer}>
            {renderDocRow('aadhaar', 'Aadhaar Card', '🪪', aadhaarDoc, true)}
            {renderDocRow('pan', 'PAN Card', '💳', panDoc, true)}
            {renderDocRow('gst_certificate', 'GST Certificate', '📜', gstDoc, false)}
          </View>
        </AshirwadCard>

        {/* =========================================================================
            6. DELIVERY ADDRESS CARD (Matching Second Screenshot)
           ========================================================================= */}
        <AshirwadCard variant="elevated" style={styles.sectionCard}>
          <View style={styles.deliverySectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary, marginBottom: 0 }]}>Delivery address</Text>
          </View>

          {addresses.length > 0 ? (
            <View style={styles.addressList}>
              {(() => {
                // Ensure strictly ONE address is marked default
                const defIdx = addresses.findIndex((a) => Boolean(a.is_default));
                const activeDefaultIndex = defIdx >= 0 ? defIdx : 0;

                return addresses.map((addr, idx) => {
                  const isThisDefault = idx === activeDefaultIndex;
                  return (
                    <View
                      key={addr.id || idx}
                      style={[
                        styles.savedAddressCard,
                        isThisDefault && styles.defaultAddressCardHighlight,
                      ]}
                    >
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text style={[styles.addressText, { color: theme.textPrimary }]}>{addr.address_line}</Text>
                        <Text style={[styles.addressSubText, { color: theme.textMuted }]}>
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
            </View>
          ) : (
            <View style={styles.emptyAddressBox}>
              <Text style={styles.emptyAddressText}>
                No address on file. Please add your delivery address to complete your profile.
              </Text>
              <TouchableOpacity
                style={styles.addAddressBtn}
                onPress={() => setShowAddAddressModal(true)}
              >
                <Text style={styles.addAddressBtnText}>Add delivery address</Text>
              </TouchableOpacity>
            </View>
          )}
        </AshirwadCard>

        {/* =========================================================================
            7. 🏦 BANK ACCOUNT DETAILS CARD (Matching Second Screenshot & IFSC Lookup)
           ========================================================================= */}
        <AshirwadCard variant="elevated" style={styles.sectionCard}>
          <Text style={[styles.sectionTitle, { color: theme.textPrimary, marginBottom: 16 }]}>
            🏦 Bank Account Details
          </Text>

          {bankSaved && (
            <View style={styles.bankSavedBanner}>
              <Text style={styles.bankSavedBannerText}>
                ✓ Bank account saved & pending Admin approval. You can update the details below.
              </Text>
            </View>
          )}

          {/* Form Fields */}
          <View style={styles.formRow}>
            <Text style={styles.fieldLabel}>
              Account Holder Name <Text style={styles.requiredStar}>*</Text>
            </Text>
            <TextInput
              style={[styles.inputField, { color: theme.textPrimary, borderColor: theme.border }]}
              placeholder="Name as in bank records"
              placeholderTextColor="#94a3b8"
              value={accountHolderName}
              onChangeText={setAccountHolderName}
            />
          </View>

          {/* IFSC Code with Razorpay Verify */}
          <View style={styles.formRow}>
            <Text style={styles.fieldLabel}>
              IFSC Code <Text style={styles.requiredStar}>*</Text>
            </Text>
            <View style={styles.ifscInputRow}>
              <TextInput
                style={[
                  styles.inputField,
                  styles.ifscInput,
                  { color: theme.textPrimary, borderColor: ifscError ? '#ef4444' : theme.border },
                ]}
                placeholder="E.G. SBIN0001234"
                placeholderTextColor="#94a3b8"
                autoCapitalize="characters"
                value={ifscCode}
                onChangeText={(text) => {
                  setIfscCode(text.toUpperCase());
                  setIfscVerified(false);
                  setIfscError('');
                }}
              />
              <TouchableOpacity
                style={styles.verifyIfscBtn}
                onPress={handleVerifyIfsc}
                disabled={verifyingIfsc || !ifscCode}
              >
                {verifyingIfsc ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.verifyIfscText}>Verify</Text>
                )}
              </TouchableOpacity>
            </View>
            {ifscError ? <Text style={styles.errorText}>{ifscError}</Text> : null}
            {ifscVerified ? <Text style={styles.successText}>✓ IFSC Verified by Razorpay</Text> : null}
          </View>

          <View style={styles.formRow}>
            <Text style={styles.fieldLabel}>
              Bank Name <Text style={styles.requiredStar}>*</Text>
            </Text>
            <TextInput
              style={[styles.inputField, { color: theme.textPrimary, borderColor: theme.border }]}
              placeholder="Verify IFSC or enter bank name"
              placeholderTextColor="#94a3b8"
              value={bankName}
              onChangeText={setBankName}
            />
          </View>

          <View style={styles.formRow}>
            <Text style={styles.fieldLabel}>Branch Name (Optional)</Text>
            <TextInput
              style={[styles.inputField, { color: theme.textPrimary, borderColor: theme.border }]}
              placeholder="Branch office"
              placeholderTextColor="#94a3b8"
              value={branchName}
              onChangeText={setBranchName}
            />
          </View>

          <View style={styles.formRow}>
            <Text style={styles.fieldLabel}>
              Account Number <Text style={styles.requiredStar}>*</Text>
            </Text>
            <TextInput
              style={[styles.inputField, { color: theme.textPrimary, borderColor: theme.border }]}
              placeholder="Enter account number"
              placeholderTextColor="#94a3b8"
              keyboardType="number-pad"
              secureTextEntry={true}
              value={accountNumber}
              onChangeText={setAccountNumber}
            />
          </View>

          <View style={styles.formRow}>
            <Text style={styles.fieldLabel}>
              Confirm Account Number <Text style={styles.requiredStar}>*</Text>
            </Text>
            <TextInput
              style={[styles.inputField, { color: theme.textPrimary, borderColor: theme.border }]}
              placeholder="Confirm account number"
              placeholderTextColor="#94a3b8"
              keyboardType="number-pad"
              value={confirmAccountNumber}
              onChangeText={setConfirmAccountNumber}
            />
          </View>

          <View style={styles.formRow}>
            <Text style={styles.fieldLabel}>UPI ID (Optional)</Text>
            <TextInput
              style={[styles.inputField, { color: theme.textPrimary, borderColor: theme.border }]}
              placeholder="username@bank"
              placeholderTextColor="#94a3b8"
              value={upiId}
              onChangeText={setUpiId}
            />
          </View>

          {/* Save Bank Details Button */}
          <TouchableOpacity
            style={styles.saveBankBtn}
            onPress={handleSaveBankDetails}
            disabled={savingBank}
          >
            {savingBank ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.saveBankBtnText}>💾 Save Bank Details</Text>
            )}
          </TouchableOpacity>
        </AshirwadCard>

        {/* =========================================================================
            8. SUPPORT & LEGAL ASSISTANCE
           ========================================================================= */}
        <AshirwadCard variant="elevated" style={styles.sectionCard}>
          <Text style={[styles.sectionTitle, { color: theme.textPrimary, marginBottom: 12 }]}>
            Support & Help Desk
          </Text>

          <View style={styles.profileMenuGrid}>
            <TouchableOpacity
              style={styles.profileActionBtn}
              onPress={() => navigation.navigate('SupportTicket')}
            >
              <Text style={styles.profileActionIcon}>🎫</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.profileActionTitle, { color: theme.textPrimary }]}>Raise Ticket</Text>
                <Text style={styles.profileActionDesc}>Submit queries & track resolution</Text>
              </View>
              <Text style={styles.profileActionArrow}>›</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.profileActionBtn}
              onPress={() => navigation.navigate('ChatAssistance')}
            >
              <Text style={styles.profileActionIcon}>💬</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.profileActionTitle, { color: theme.textPrimary }]}>Chat Assistance</Text>
                <Text style={styles.profileActionDesc}>Live Support & Ticket Assistant</Text>
              </View>
              <Text style={styles.profileActionArrow}>›</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.profileActionBtn}
              onPress={() => setShowEmailSupportModal(true)}
              activeOpacity={0.7}
            >
              <Text style={styles.profileActionIcon}>📧</Text>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.profileActionTitle, { color: theme.textPrimary }]}>Email Support Desk</Text>
                  <View style={styles.officialPillMini}>
                    <Text style={styles.officialPillMiniText}>24/7 Priority</Text>
                  </View>
                </View>
                <Text style={styles.profileActionDesc}>ashirwadenterprisesbihar@gmail.com</Text>
              </View>
              <Text style={styles.profileActionArrow}>›</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.profileActionBtn}
              onPress={() => navigation.navigate('Refunds')}
              activeOpacity={0.7}
            >
              <Text style={styles.profileActionIcon}>🛡️</Text>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.profileActionTitle, { color: theme.textPrimary }]}>Refund Status & Tracking</Text>
                  <View style={[styles.officialPillMini, { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.2)' : '#fef3c7' }]}>
                    <Text style={[styles.officialPillMiniText, { color: isDark ? '#fbbf24' : '#b45309' }]}>Protected</Text>
                  </View>
                </View>
                <Text style={styles.profileActionDesc}>Track auto-refunds & payment reconciliations</Text>
              </View>
              <Text style={styles.profileActionArrow}>›</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.divider} />

          <Text style={[styles.sectionTitle, { color: theme.textPrimary, marginBottom: 12 }]}>
            Legal & Commercial Policies
          </Text>

          <View style={styles.profileMenuGrid}>
            {[
              {
                title: 'Terms & Conditions',
                icon: '📜',
                desc: 'Commercial wholesale agreement',
                policy: 'terms',
              },
              {
                title: 'Privacy Policy',
                icon: '🔒',
                desc: 'Data protection & security',
                policy: 'privacy',
              },
              {
                title: 'Shipping Policy',
                icon: '🚚',
                desc: 'Territory dispatch & logistics',
                policy: 'shipping',
              },
              {
                title: 'Return & Refund Policy',
                icon: '↩️',
                desc: 'Claims, replacement & return rules',
                policy: 'refund',
              },
            ].map((leg, idx) => (
              <TouchableOpacity
                key={idx}
                style={styles.profileActionBtn}
                onPress={() => navigation.navigate('LegalPolicy', { policy: leg.policy })}
              >
                <Text style={styles.profileActionIcon}>{leg.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.profileActionTitle, { color: theme.textPrimary }]}>{leg.title}</Text>
                  <Text style={styles.profileActionDesc}>{leg.desc}</Text>
                </View>
                <Text style={styles.profileActionArrow}>›</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.logoutBtn} onPress={() => logout()}>
            <Text style={styles.logoutText}>🚪 Sign Out of Account</Text>
          </TouchableOpacity>
        </AshirwadCard>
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
      <Modal visible={showSuccessModal} animationType="fade" transparent={true}>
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
      <Modal visible={showEditProfileModal || showPhoneModal} animationType="fade" transparent={true}>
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
      <Modal visible={showAddAddressModal} animationType="fade" transparent={true}>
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
      <Modal visible={showDocUploadModal} animationType="slide" transparent={true}>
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
      <Modal visible={showDocViewerModal} animationType="slide" transparent={true}>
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
              {email}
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
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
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
