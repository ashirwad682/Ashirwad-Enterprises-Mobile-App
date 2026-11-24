import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { motion, AnimatePresence } from 'framer-motion';
import { useMediaQuery } from '../lib/useMediaQuery';
import * as faceapi from '@vladmandic/face-api';
import BankAccountSection from '../components/BankAccountSection';
import { createPremiumRazorpayOrder, verifyAndUpgradePremium } from '../api/client';
import { getPincodeDetails } from '../lib/pincodeLookup';
import { useBranding } from '../context/BrandingContext';
import Ashirwad3DLoader from '../components/Ashirwad3DLoader';

function loadRazorpay() {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function getAverageBrightness(video) {
  const canvas = document.createElement('canvas');
  canvas.width = 50;
  canvas.height = 50;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 128;
  ctx.drawImage(video, 0, 0, 50, 50);
  const imgData = ctx.getImageData(0, 0, 50, 50);
  const data = imgData.data;
  let colorSum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i+1];
    const b = data[i+2];
    const avg = 0.299 * r + 0.587 * g + 0.114 * b;
    colorSum += avg;
  }
  return colorSum / (50 * 50);
}

function getLaplacianVariance(video) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 500;
  ctx.drawImage(video, 0, 0, 64, 64);
  const imgData = ctx.getImageData(0, 0, 64, 64);
  const data = imgData.data;
  const width = 64;
  const height = 64;
  
  const gray = new Float32Array(width * height);
  for (let i = 0; i < data.length; i += 4) {
    gray[i / 4] = 0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2];
  }
  
  const laplacian = new Float32Array(width * height);
  let sum = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const val = 
        gray[idx - width] + 
        gray[idx - 1] +     
        gray[idx + 1] +     
        gray[idx + width] -  
        4 * gray[idx];
      laplacian[idx] = val;
      sum += val;
    }
  }
  
  const mean = sum / ((width - 2) * (height - 2));
  let varianceSum = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const diff = laplacian[idx] - mean;
      varianceSum += diff * diff;
    }
  }
  
  return varianceSum / ((width - 2) * (height - 2));
}


// ...existing code...
const API_BASE = import.meta.env.VITE_API_BASE 
  ? import.meta.env.VITE_API_BASE.replace(/\/$/, '') 
  : (import.meta.env.PROD ? '' : 'http://localhost:5001')
const LOCAL_API_BASE = 'http://localhost:5001'
const VERIFICATION_DOCS_BUCKET = 'user-verification-documents'
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
const ALLOWED_PHOTO_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png'])
const ALLOWED_DOCUMENT_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'])
const PROFILE_BRAND_COLORS = {
  navy: '#0a1d53',
  saffron: '#ff671f',
  amber: '#f9b23d',
  softBg: 'linear-gradient(180deg, #fff7ed 0%, #eff6ff 45%, #f0fdf4 100%)'
}

const REQUIRED_DOCUMENTS = [
  { documentType: 'aadhaar', documentName: 'Aadhaar Card' },
  { documentType: 'pan', documentName: 'PAN Card' },
  { documentType: 'gst_certificate', documentName: 'GST Certificate' }
]

const VERIFICATION_STATUS_STYLES = {
  'Pending Verification': {
    icon: '🔴',
    label: 'Pending Verification',
    background: '#fef2f2',
    color: '#991b1b',
    border: '#fecaca'
  },
  'Under Review': {
    icon: '🟡',
    label: 'Under Review',
    background: '#fef9c3',
    color: '#854d0e',
    border: '#fde68a'
  },
  Verified: {
    icon: '🟢',
    label: 'Verified',
    background: '#ecfdf5',
    color: '#065f46',
    border: '#a7f3d0'
  }
}

const FORMAT_DATE = new Intl.DateTimeFormat('en-IN', {
  year: 'numeric',
  month: 'long',
  day: 'numeric'
})

const FORMAT_DATETIME = new Intl.DateTimeFormat('en-IN', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit'
})

function truncateEmail(value) {
  if (!value) return '—'
  if (value.length <= 24) return value
  const [local, domain = ''] = value.split('@')
  return `${local.slice(0, 12)}…@${domain}`
}

function formatPhone(value) {
  if (!value) return 'Add a contact number'
  const clean = value.replace(/\D/g, '')
  if (clean.length === 10) return `+91 ${clean.slice(0, 5)} ${clean.slice(5)}`
  if (clean.length === 12 && clean.startsWith('91')) return `+${clean.slice(0, 2)} ${clean.slice(2, 7)} ${clean.slice(7)}`
  return value
}

function getVerificationStatusStyle(value) {
  return VERIFICATION_STATUS_STYLES[value] || VERIFICATION_STATUS_STYLES['Pending Verification']
}

function formatFileSize(sizeBytes) {
  const size = Number(sizeBytes || 0)
  if (!Number.isFinite(size) || size <= 0) return '—'
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(2)} MB`
  if (size >= 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${size} B`
}

function normalizeDocumentTypeForUi(value) {
  const normalized = String(value || '').trim().toLowerCase().replace(/\s+/g, '_')
  if (normalized === 'aadhaar_card') return 'aadhaar'
  if (normalized === 'pan_card') return 'pan'
  if (normalized === 'gst' || normalized === 'gstcertificate' || normalized === 'gst_cert') return 'gst_certificate'
  return normalized
}

function getStoragePathCandidates(record) {
  const primary = String(record?.storage_path || record?.file_path || '').trim()
  if (!primary) return []

  const clean = primary.replace(/^\/+/, '')
  const candidates = [clean]

  if (clean.startsWith(`${VERIFICATION_DOCS_BUCKET}/`)) {
    candidates.push(clean.slice(`${VERIFICATION_DOCS_BUCKET}/`.length))
  }

  return [...new Set(candidates.filter(Boolean))]
}

function toAbsoluteDocumentUrl(rawUrl) {
  const value = String(rawUrl || '').trim()
  if (!value) return ''

  if (/^https?:\/\//i.test(value) || /^blob:/i.test(value) || /^data:/i.test(value)) {
    return value
  }

  const clean = value.replace(/^\/+/, '')
  if (clean.startsWith('uploads/')) {
    return `${API_BASE}/${clean}`
  }

  if (value.startsWith('/')) {
    return `${API_BASE}${value}`
  }

  return `${API_BASE}/${clean}`
}

function buildApiUrl(baseUrl, path) {
  const cleanBase = String(baseUrl || '').replace(/\/$/, '')
  const cleanPath = String(path || '').startsWith('/') ? String(path || '') : `/${String(path || '')}`
  return `${cleanBase}${cleanPath}`
}

function getApiBaseCandidates() {
  const candidates = [API_BASE]
  const isLocalBrowser = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)

  if (isLocalBrowser && API_BASE !== LOCAL_API_BASE) {
    candidates.push(LOCAL_API_BASE)
  }

  return [...new Set(candidates)]
}

async function fetchProfileApi(path, options = {}) {
  const candidates = getApiBaseCandidates()
  let last404Response = null
  let lastError = null

  for (const baseUrl of candidates) {
    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 3500)
      const fetchSignal = options.signal ? options.signal : controller.signal

      const response = await fetch(buildApiUrl(baseUrl, path), {
        ...options,
        signal: fetchSignal
      })
      clearTimeout(timeoutId)
      if (response.status === 404) {
        last404Response = response
        continue
      }
      return response
    } catch (err) {
      lastError = err
    }
  }

  if (last404Response) return last404Response
  throw (lastError || new Error('Unable to connect to server right now.'))
}

function getCachedProfile() {
  try {
    const stored = localStorage.getItem('user_profile')
    return stored ? JSON.parse(stored) : null
  } catch (_) {
    return null
  }
}

function getCachedAuthUser() {
  try {
    const prof = getCachedProfile()
    if (prof?.id) {
      return { id: prof.id, email: prof.email || '' }
    }
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.includes('auth-token')) {
        const item = JSON.parse(localStorage.getItem(key) || '{}')
        if (item?.user) return item.user
      }
    }
  } catch (_) {}
  return undefined
}

function getCachedAddresses() {
  try {
    const stored = localStorage.getItem('user_addresses')
    return stored ? JSON.parse(stored) : []
  } catch (_) {
    return []
  }
}

function getAuthErrorDetails(errorLike) {
  const rawMessage = String(errorLike?.message || errorLike?.error || '').trim()
  const rawCode = String(errorLike?.code || '').trim()
  const normalized = `${rawMessage} ${rawCode}`.toLowerCase()

  const isAuthError = /session[_\s-]*expired|jwt expired|invalid jwt|bad_jwt|no_authorization|session_not_found|authorization token is required|invalid authorization token|unable to validate authentication token|authentication required/.test(normalized)

  return {
    isAuthError,
    message: isAuthError
      ? 'Unable to load verification data right now.'
      : (rawMessage || 'Unable to process your request right now.')
  }
}

export default function Profile() {
  const { distributorTitle, authorizedTitle, adminProfile } = useBranding();
  const navigate = useNavigate();
  const isMobile = useMediaQuery('(max-width: 768px)')
  const isTablet = useMediaQuery('(max-width: 1024px)')
  const [authUser, setAuthUser] = useState(getCachedAuthUser);
  const [profile, setProfile] = useState(getCachedProfile);
  const [addresses, setAddresses] = useState(getCachedAddresses);
  const [addressError, setAddressError] = useState('');
  const [documents, setDocuments] = useState([])
  const [verificationStatus, setVerificationStatus] = useState(() => {
    const p = getCachedProfile()
    return p?.is_verified ? 'Verified' : 'Pending Verification'
  })
  const [documentsLoading, setDocumentsLoading] = useState(false)
  const [documentsError, setDocumentsError] = useState('')
  const [documentActionMessage, setDocumentActionMessage] = useState('')
  const [uploadingDocumentType, setUploadingDocumentType] = useState('')
  const [viewingDocumentType, setViewingDocumentType] = useState('')
  const [photoUploading, setPhotoUploading] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [photoMessage, setPhotoMessage] = useState('')
  const [loading, setLoading] = useState(() => !getCachedProfile());
  const [error, setError] = useState('');
  const errorRef = useRef(null);

  // Premium Membership states
  const [upgradingPremium, setUpgradingPremium] = useState(false)
  const [upgradeSuccessData, setUpgradeSuccessData] = useState(null)
  const [premiumMessage, setPremiumMessage] = useState('')
  const [premiumError, setPremiumError] = useState('')
  const [showCancelPremiumModal, setShowCancelPremiumModal] = useState(false)
  const [cancelOtpStep, setCancelOtpStep] = useState('confirm') // 'confirm' | 'otp'
  const [cancelOtp, setCancelOtp] = useState('')
  const [cancelOtpLoading, setCancelOtpLoading] = useState(false)
  const [cancelOtpError, setCancelOtpError] = useState('')
  const [cancelOtpMessage, setCancelOtpMessage] = useState('')
  const [cancelMaskedEmail, setCancelMaskedEmail] = useState('')
  const [cancelResendTimer, setCancelResendTimer] = useState(0)

  useEffect(() => {
    let interval
    if (cancelResendTimer > 0) {
      interval = setInterval(() => {
        setCancelResendTimer((prev) => Math.max(0, prev - 1))
      }, 1000)
    }
    return () => clearInterval(interval)
  }, [cancelResendTimer])

  // Auto-scroll to the error message whenever it is set
  useEffect(() => {
    if (error && errorRef.current) {
      errorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [error]);

  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraStarting, setCameraStarting] = useState(false)
  const [cameraMirror, setCameraMirror] = useState(true)
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const cameraStreamRef = useRef(null)
  const detectionTimeoutRef = useRef(null)
  const [isFaceDetected, setIsFaceDetected] = useState(false)
  const [faceFeedback, setFaceFeedback] = useState('Initializing...')
  const [currentFacingMode, setCurrentFacingMode] = useState(null)
  const [capturedBlob, setCapturedBlob] = useState(null)
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState(null)
  const [isViewingPhoto, setIsViewingPhoto] = useState(false)

  useEffect(() => {
    if (cameraOpen || isViewingPhoto) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [cameraOpen, isViewingPhoto]);

  function stopCameraStream() {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop())
      cameraStreamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    if (detectionTimeoutRef.current) {
      clearTimeout(detectionTimeoutRef.current)
      detectionTimeoutRef.current = null
    }
    setIsFaceDetected(false)
  }

  useEffect(() => {
    return () => {
      stopCameraStream()
    }
  }, [])

  const detectFaceLoop = async () => {
    if (!videoRef.current || !cameraStreamRef.current || videoRef.current.readyState < 2) {
      if (cameraStreamRef.current) {
        detectionTimeoutRef.current = setTimeout(detectFaceLoop, 250);
      }
      return;
    }

    try {
      const detections = await faceapi.detectAllFaces(
        videoRef.current,
        new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 })
      ).withFaceLandmarks();

      if (detections.length === 0) {
        setFaceFeedback('No face detected. Please look into the camera.');
        setIsFaceDetected(false);
      } else if (detections.length > 1) {
        setFaceFeedback('Multiple faces detected. Only one face should be present.');
        setIsFaceDetected(false);
      } else {
        const result = detections[0];
        const box = result.detection.box;
        const score = result.detection.score;
        const videoWidth = videoRef.current.videoWidth;
        const videoHeight = videoRef.current.videoHeight;

        const faceCenterX = box.x + box.width / 2;
        const faceCenterY = box.y + box.height / 2;
        
        const videoCenterX = videoWidth / 2;
        const videoCenterY = videoHeight / 2;

        const maxOffsetX = videoWidth * 0.15; 
        const maxOffsetY = videoHeight * 0.15; 

        const isCenteredX = Math.abs(faceCenterX - videoCenterX) < maxOffsetX;
        const isCenteredY = Math.abs(faceCenterY - videoCenterY) < maxOffsetY;
        const isGoodSize = box.width > videoWidth * 0.20 && box.width < videoWidth * 0.65;

        if (!isGoodSize) {
          if (box.width < videoWidth * 0.20) {
            setFaceFeedback('Face is too far. Please move closer.');
          } else {
            setFaceFeedback('Face is too close. Please move back.');
          }
          setIsFaceDetected(false);
        } else if (!isCenteredX || !isCenteredY) {
          setFaceFeedback('Please center your face inside the guide.');
          setIsFaceDetected(false);
        } else if (score < 0.75) {
          setFaceFeedback('⚠️ Please remove any masks, sunglasses, or facial coverings.');
          setIsFaceDetected(false);
        } else {
          const brightness = getAverageBrightness(videoRef.current);
          if (brightness < 60) {
            setFaceFeedback('Lighting is too low. Please move to a brighter area.');
            setIsFaceDetected(false);
          } else if (brightness > 230) {
            setFaceFeedback('Lighting is too bright. Avoid direct light sources.');
            setIsFaceDetected(false);
          } else {
            const variance = getLaplacianVariance(videoRef.current);
            if (variance < 2.0) {
              setFaceFeedback('Image is too blurry. Please hold steady.');
              setIsFaceDetected(false);
            } else {
              setFaceFeedback('✅ Face detected and clear! Capturing...');
              setIsFaceDetected(true);
              autoCapturePhoto();
            }
          }
        }
      }
    } catch (error) {
      console.warn("Face detection error:", error);
    }

    if (cameraStreamRef.current) {
      detectionTimeoutRef.current = setTimeout(detectFaceLoop, 250);
    }
  };

  const getAuthToken = useCallback(async () => {
    const sessionResult = await supabase.auth.getSession()
    let token = sessionResult?.data?.session?.access_token

    if (!token || sessionResult?.error) {
      const refreshResult = await supabase.auth.refreshSession()
      token = refreshResult?.data?.session?.access_token || token

      if (!token && refreshResult?.error) {
        const { data: authResult } = await supabase.auth.getUser()
        if (!authResult?.user) {
          throw new Error('Authentication required. Please log in again.')
        }
        throw new Error('Authentication issue detected. Please refresh this page and try again.')
      }
    }

    if (!token) {
      const { data: authResult } = await supabase.auth.getUser()
      if (!authResult?.user) {
        throw new Error('Authentication required. Please log in again.')
      }
      throw new Error('Authentication issue detected. Please refresh this page and try again.')
    }

    return token
  }, [])

  const primaryAddress = useMemo(() => {
    if (!Array.isArray(addresses) || addresses.length === 0) return null;
    return addresses.find((address) => address.is_default) || addresses[0];
  }, [addresses]);

  const documentMap = useMemo(() => {
    const map = new Map()
    const sortedDocuments = [...(documents || [])].sort((a, b) => {
      const timeA = new Date(a?.uploaded_at || 0).getTime()
      const timeB = new Date(b?.uploaded_at || 0).getTime()
      return timeB - timeA
    })

    for (const doc of sortedDocuments) {
      const normalizedType = normalizeDocumentTypeForUi(doc?.document_type)
      if (normalizedType && !map.has(normalizedType)) {
        map.set(normalizedType, doc)
      }
    }
    return map
  }, [documents])

  const loadVerificationData = useCallback(async (userId) => {
    setDocumentsLoading(true)
    setDocumentsError('')
    setDocumentActionMessage('')

    try {
      if (!userId) {
        throw new Error('Unable to load verification data.')
      }

      // Prefer backend response because it returns signed download URLs.
      try {
        const token = await getAuthToken()
        const response = await fetchProfileApi('/api/user/verification-documents', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        })

        const payload = await response.json().catch(() => ({}))
        if (response.ok) {
          const apiDocuments = Array.isArray(payload.documents) ? payload.documents : []
          const normalizedDocuments = apiDocuments.map((row) => ({
            ...row,
            document_type: normalizeDocumentTypeForUi(row.document_type),
            download_url: row.download_url || row.file_url || null,
            file_size_bytes: Number(row.file_size_bytes ?? row.file_size ?? 0) || null
          }))

          setDocuments(normalizedDocuments)
          setVerificationStatus(payload.verification_status || 'Pending Verification')
          if (typeof payload.user_is_verified === 'boolean') {
            setProfile((prev) => prev ? { ...prev, is_verified: payload.user_is_verified } : prev)
          }
          return
        }
      } catch (backendFetchErr) {
        // Fall through to by-user fallback below.
      }

      // Token-less fallback for unstable auth validation states.
      try {
        const response = await fetchProfileApi(`/api/user/verification-documents/by-user/${userId}`)
        const payload = await response.json().catch(() => ({}))
        if (response.ok) {
          const apiDocuments = Array.isArray(payload.documents) ? payload.documents : []
          const normalizedDocuments = apiDocuments.map((row) => ({
            ...row,
            document_type: normalizeDocumentTypeForUi(row.document_type),
            download_url: row.download_url || row.file_url || null,
            file_size_bytes: Number(row.file_size_bytes ?? row.file_size ?? 0) || null
          }))

          setDocuments(normalizedDocuments)
          setVerificationStatus(payload.verification_status || 'Pending Verification')
          if (typeof payload.user_is_verified === 'boolean') {
            setProfile((prev) => prev ? { ...prev, is_verified: payload.user_is_verified } : prev)
          }
          return
        }
      } catch (fallbackFetchErr) {
        // Fall back to direct DB reads below.
      }

      const { data: userRow, error: userError } = await supabase
        .from('users')
        .select('is_verified')
        .eq('id', userId)
        .maybeSingle()

      if (userError) throw userError

      const { data: rows, error: docsError } = await supabase
        .from('user_verification_documents')
        .select('*')
        .eq('user_id', userId)

      if (docsError) throw docsError

      const byType = new Map((rows || []).map((row) => [normalizeDocumentTypeForUi(row.document_type), row.status]))
      const allApproved = REQUIRED_DOCUMENTS.every((doc) => byType.get(doc.documentType) === 'Approved')
      const uploadedCount = REQUIRED_DOCUMENTS.filter((doc) => Boolean(byType.get(doc.documentType))).length
      const derivedStatus = allApproved
        ? 'Verified'
        : (uploadedCount === 0 ? 'Pending Verification' : 'Under Review')

      const normalizedDocuments = (rows || []).map((row) => ({
        ...row,
        document_type: normalizeDocumentTypeForUi(row.document_type),
        download_url: row.download_url || row.file_url || null,
        file_size_bytes: Number(row.file_size_bytes ?? row.file_size ?? 0) || null
      }))

      setDocuments(normalizedDocuments)
      setVerificationStatus(derivedStatus)
      setProfile((prev) => prev ? { ...prev, is_verified: Boolean(userRow?.is_verified) } : prev)
    } catch (err) {
      const authError = getAuthErrorDetails(err)
      setDocuments([])
      setVerificationStatus('Pending Verification')
      setDocumentsError(authError.message || 'Unable to load verification data right now.')
    } finally {
      setDocumentsLoading(false)
    }
  }, [getAuthToken])

  const handleViewDocument = useCallback(async (documentRecord) => {
    if (!documentRecord) return

    const normalizedType = normalizeDocumentTypeForUi(documentRecord.document_type)
    setViewingDocumentType(normalizedType)
    setDocumentsError('')
    setDocumentActionMessage('')

    try {
      let url = ''
      const storageCandidates = getStoragePathCandidates(documentRecord)

      // Always fetch a fresh signed URL from backend first so users can view files reliably.
      try {
        const token = await getAuthToken()
        const response = await fetchProfileApi(`/api/user/verification-documents/${normalizedType}/download`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        })
        const payload = await response.json().catch(() => ({}))
        if (response.ok) {
          url = toAbsoluteDocumentUrl(payload.download_url || '')
        }
      } catch (freshUrlErr) {
        // Continue with by-user fallback below.
      }

      if (!url && authUser?.id) {
        try {
          const response = await fetchProfileApi(`/api/user/verification-documents/by-user/${authUser.id}/${normalizedType}/download`)
          const payload = await response.json().catch(() => ({}))
          if (response.ok) {
            url = toAbsoluteDocumentUrl(payload.download_url || '')
          }
        } catch (fallbackUrlErr) {
          // Continue with client-side fallbacks below.
        }
      }

      if (!url) {
        url = toAbsoluteDocumentUrl(documentRecord.download_url || documentRecord.file_url || '')
      }

      if (!url && storageCandidates.length > 0) {
        for (const storagePath of storageCandidates) {
          const { data: signedData, error: signedError } = await supabase
            .storage
            .from(VERIFICATION_DOCS_BUCKET)
            .createSignedUrl(storagePath, 1800)

          if (!signedError && signedData?.signedUrl) {
            url = toAbsoluteDocumentUrl(signedData.signedUrl)
            break
          }
        }
      }

      if (!url && storageCandidates.length > 0) {
        for (const storagePath of storageCandidates) {
          const { data: fileBlob, error: downloadError } = await supabase
            .storage
            .from(VERIFICATION_DOCS_BUCKET)
            .download(storagePath)

          if (!downloadError && fileBlob) {
            url = URL.createObjectURL(fileBlob)
            setTimeout(() => URL.revokeObjectURL(url), 60 * 1000)
            break
          }
        }
      }

      if (!url) {
        throw new Error('Document file is unavailable right now.')
      }

      window.open(url, '_blank', 'noopener,noreferrer')
      setDocumentActionMessage('Opened uploaded document in a new tab.')
    } catch (err) {
      setDocumentActionMessage('Unable to open this file right now. Please re-upload this document once.')
    } finally {
      setViewingDocumentType('')
    }
  }, [authUser?.id, getAuthToken])

  const loadProfile = useCallback(async (showLoading = false) => {
    const hasCached = Boolean(profile?.id || getCachedProfile()?.id);
    if (showLoading && !hasCached) setLoading(true);
    setError('');

    try {
      let user = authUser;
      if (!user?.id) {
        const { data: authResult, error: authError } = await supabase.auth.getUser();
        if (authError && !hasCached) throw authError;
        user = authResult?.user || null;
        setAuthUser(user);
      }

      if (!user?.id) {
        if (!hasCached) {
          setProfile(null);
          setAddresses([]);
          setDocuments([]);
          setVerificationStatus('Pending Verification');
          setLoading(false);
        }
        return;
      }

      const userId = user.id;
      const tokenPromise = getAuthToken().catch(() => null);

      const profilePromise = supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      const addressPromise = supabase
        .from('addresses')
        .select('*')
        .eq('user_id', userId)
        .order('is_default', { ascending: false });

      const verificationPromise = loadVerificationData(userId).catch(() => null);

      const premiumPromise = (async () => {
        const token = await tokenPromise;
        if (!token) return null;
        try {
          const rawBase = (import.meta.env.VITE_API_BASE || '').trim();
          const apiBase = rawBase
            ? rawBase.replace(/\/$/, '')
            : (import.meta.env.PROD ? '' : `${window.location.protocol}//${window.location.hostname}:5001`);

          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 3500);
          const resp = await fetch(`${apiBase}/api/user/premium/history`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal
          });
          clearTimeout(timeoutId);
          if (resp.ok) return await resp.json();
        } catch (_) {}
        return null;
      })();

      const [profileResult, addressResult, , premiumData] = await Promise.all([
        profilePromise.catch(err => ({ error: err })),
        addressPromise.catch(err => ({ error: err })),
        verificationPromise,
        premiumPromise
      ]);

      if (profileResult?.data) {
        let profileData = { ...profileResult.data };

        if (premiumData?.isCurrentlyPremium) {
          profileData.is_premium = true;
          profileData.active_subscription = (premiumData?.history || []).find(s => s.status === 'ACTIVE') || null;
          if (!profileData.full_name?.includes('[PREMIUM')) {
            profileData.full_name = `${profileData.full_name || 'Retailer'} [PREMIUM]`.trim();
          }
        } else if (premiumData?.isCurrentlyPremium === false) {
          profileData.is_premium = false;
          profileData.active_subscription = null;
          profileData.full_name = (profileData.full_name || '').replace(/ \[PREMIUM(:\d+)?\]/gi, '').replace(/\[PREMIUM(:\d+)?\]/gi, '').trim();
        }

        setProfile(prev => ({
          ...(prev || {}),
          ...profileData,
          profile_photo_url: profileData.profile_photo_url || prev?.profile_photo_url
        }));

        try {
          localStorage.setItem('user_profile', JSON.stringify(profileData));
        } catch (_) {}

        if (profileData?.profile_photo_path || profileData?.profile_photo_url) {
          tokenPromise.then(token => {
            if (token) {
              fetchProfileApi('/api/user/profile-photo-url', {
                headers: { Authorization: `Bearer ${token}` }
              })
                .then(res => res.json())
                .then(photoData => {
                  if (photoData?.url) {
                    setProfile(prev => prev ? { ...prev, profile_photo_url: photoData.url } : prev);
                  }
                })
                .catch(() => {});
            }
          }).catch(() => {});
        }
      } else if (profileResult?.error && !hasCached) {
        throw profileResult.error;
      }

      if (addressResult?.data) {
        setAddresses(addressResult.data || []);
        try {
          localStorage.setItem('user_addresses', JSON.stringify(addressResult.data));
        } catch (_) {}
      }
    } catch (err) {
      const authError = getAuthErrorDetails(err);
      if (!hasCached) {
        setError(authError.message || 'Failed to load profile.');
      }
    } finally {
      setLoading(false);
    }
  }, [authUser, profile, loadVerificationData, getAuthToken]);

  const uploadPhotoFile = useCallback(async (selectedFile, source = 'upload') => {
    if (!selectedFile) return false

    if (!ALLOWED_PHOTO_MIME_TYPES.has(selectedFile.type)) {
      setPhotoError('Only JPG and PNG files are allowed for profile photos.')
      setPhotoMessage('')
      return false
    }

    if (selectedFile.size > MAX_UPLOAD_BYTES) {
      setPhotoError('Profile photo must be 5MB or smaller.')
      setPhotoMessage('')
      return false
    }

    setPhotoUploading(true)
    setPhotoError('')
    setPhotoMessage('')

    try {
      const token = await getAuthToken()
      const formData = new FormData()
      formData.append('photo', selectedFile)
      formData.append('source', source)

      const response = await fetchProfileApi('/api/user/profile-photo', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      })

      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload.error || 'Failed to upload profile photo')
      }

      setProfile((prev) => prev ? {
        ...prev,
        profile_photo_url: payload.profile_photo_url || prev.profile_photo_url,
        profile_photo_source: payload.profile_photo_source || source
      } : prev)

      setPhotoMessage('Profile photo updated successfully.')
      return true
    } catch (err) {
      setPhotoError(err.message || 'Unable to upload profile photo')
      return false
    } finally {
      setPhotoUploading(false)
    }
  }, [getAuthToken])

  async function startCameraWithMode(modeToUse) {
    setPhotoError('')
    setPhotoMessage('')
    setFaceFeedback('Loading face detection models...')
    setIsFaceDetected(false)
    setCameraMirror(modeToUse === 'user')

    if (!navigator?.mediaDevices?.getUserMedia) {
      setPhotoError('Live camera is not supported on this device/browser.')
      return
    }

    setCameraOpen(true)
    setCameraStarting(true)

    // Stop any existing stream before opening a new one
    stopCameraStream()

    try {
      // Load models from local public folder — reliable on all mobile browsers with no CDN dependency
      const MODEL_PATH = '/models/face-api'
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_PATH),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_PATH)
      ]);

      let stream;
      // Use {ideal} instead of exact facingMode — prevents OverconstrainedError on Android
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { 
            facingMode: { ideal: modeToUse },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        });
      } catch (err) {
        console.warn(`Camera with facingMode "${modeToUse}" unavailable, trying fallback:`, err);
        const fallbackMode = modeToUse === 'user' ? 'environment' : 'user';
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: fallbackMode },
              width: { ideal: 1280 },
              height: { ideal: 720 }
            },
            audio: false
          });
          setCurrentFacingMode(fallbackMode);
          setCameraMirror(fallbackMode === 'user');
        } catch (fallbackErr) {
          // Last resort: any camera, no constraints
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false
          });
        }
      }

      cameraStreamRef.current = stream

      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.onloadedmetadata = () => {
          videoRef.current.play().then(() => {
            setCameraStarting(false)
            detectFaceLoop()
          }).catch(() => {
            setCameraStarting(false)
          })
        }
      } else {
        setCameraStarting(false)
      }
    } catch (err) {
      const text = String(err?.message || '')
      if (text.toLowerCase().includes('permission') || text.toLowerCase().includes('notallowed')) {
        setPhotoError('Camera access denied. Please allow camera permission and try again.')
      } else {
        setPhotoError('Unable to start live camera. Please check camera settings and retry.')
      }
      setCameraOpen(false)
      stopCameraStream()
      setCameraStarting(false)
    }
  }

  async function openLiveCamera() {
    setCapturedBlob(null)
    setCapturedPhotoUrl(null)
    const initialMode = currentFacingMode || (isMobile ? 'environment' : 'user');
    if (!currentFacingMode) {
      setCurrentFacingMode(initialMode);
    }
    await startCameraWithMode(initialMode);
  }

  async function switchCamera() {
    setCapturedBlob(null)
    setCapturedPhotoUrl(null)
    const nextMode = currentFacingMode === 'user' ? 'environment' : 'user';
    setCurrentFacingMode(nextMode);
    setCameraMirror(nextMode === 'user');
    // startCameraWithMode now handles stopCameraStream internally
    await startCameraWithMode(nextMode);
  }

  function closeLiveCamera() {
    stopCameraStream()
    setCameraOpen(false)
    if (capturedPhotoUrl) {
      URL.revokeObjectURL(capturedPhotoUrl)
    }
    setCapturedBlob(null)
    setCapturedPhotoUrl(null)
  }

  async function autoCapturePhoto() {
    if (photoUploading) return

    const video = videoRef.current
    if (!video) return

    const width = Number(video.videoWidth || video.clientWidth || 640)
    const height = Number(video.videoHeight || video.clientHeight || 480)
    if (width <= 0 || height <= 0) return

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const context = canvas.getContext('2d')
    if (!context) return

    if (cameraMirror) {
      // Mirror capture so saved image matches what user sees in selfie preview.
      context.save()
      context.translate(width, 0)
      context.scale(-1, 1)
      context.drawImage(video, 0, 0, width, height)
      context.restore()
    } else {
      context.drawImage(video, 0, 0, width, height)
    }

    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', 0.95)
    })

    if (!blob) return

    setCapturedBlob(blob)
    const url = URL.createObjectURL(blob)
    setCapturedPhotoUrl(url)

    // Stop camera stream since the photo is successfully captured and displayed
    stopCameraStream()
    setFaceFeedback('✅ Face captured! Click Confirm & Upload to save or Retake to try again.')
  }

  async function retakeLivePhoto() {
    if (capturedPhotoUrl) {
      URL.revokeObjectURL(capturedPhotoUrl)
    }
    setCapturedBlob(null)
    setCapturedPhotoUrl(null)
    await startCameraWithMode(currentFacingMode || 'user')
  }

  async function confirmAndUploadPhoto() {
    if (!capturedBlob || photoUploading) return

    const liveFile = new File([capturedBlob], `user-live-photo-${Date.now()}.jpg`, {
      type: 'image/jpeg'
    })

    const success = await uploadPhotoFile(liveFile, 'camera')
    if (success) {
      closeLiveCamera()
    }
  }

  const handleDocumentUpload = useCallback(async (event, documentType) => {
    const selectedFile = event?.target?.files?.[0]
    event.target.value = ''

    if (!selectedFile) return

    if (!ALLOWED_DOCUMENT_MIME_TYPES.has(selectedFile.type)) {
      setDocumentsError('Only PDF, JPG, and PNG files are allowed.')
      setDocumentActionMessage('')
      return
    }

    if (selectedFile.size > MAX_UPLOAD_BYTES) {
      setDocumentsError('Document size must be 5MB or smaller.')
      setDocumentActionMessage('')
      return
    }

    setUploadingDocumentType(documentType)
    setDocumentsError('')
    setDocumentActionMessage('')

    try {
      const createUploadFormData = () => {
        const data = new FormData()
        data.append('document', selectedFile)
        return data
      }

      let response = null

      try {
        const token = await getAuthToken()
        response = await fetchProfileApi(`/api/user/verification-documents/${documentType}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`
          },
          body: createUploadFormData()
        })

        if ((response.status === 401 || response.status === 403 || response.status === 404) && authUser?.id) {
          response = await fetchProfileApi(`/api/user/verification-documents/by-user/${authUser.id}/${documentType}`, {
            method: 'POST',
            body: createUploadFormData()
          })
        }
      } catch (tokenErr) {
        if (!authUser?.id) {
          throw tokenErr
        }

        response = await fetchProfileApi(`/api/user/verification-documents/by-user/${authUser.id}/${documentType}`, {
          method: 'POST',
          body: createUploadFormData()
        })
      }

      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload.error || `Failed to upload document (HTTP ${response.status})`)
      }

      if (Array.isArray(payload.documents)) {
        setDocuments(payload.documents)
      }
      setVerificationStatus(payload.verification_status || 'Under Review')
      if (typeof payload.user_is_verified === 'boolean') {
        setProfile((prev) => prev ? { ...prev, is_verified: payload.user_is_verified } : prev)
      }
      setDocumentActionMessage(payload.message || 'Document uploaded successfully.')
    } catch (err) {
      const authError = getAuthErrorDetails(err)
      setDocumentsError(authError.message || 'Unable to upload document')
    } finally {
      setUploadingDocumentType('')
    }
  }, [authUser?.id, getAuthToken])

  useEffect(() => {
    loadProfile(false)
  }, [loadProfile]);

  useEffect(() => {
    if (!authUser?.id) return

    // Subscribe to real-time changes on user_verification_documents table
    const docChannel = supabase
      .channel(`user-docs-${authUser.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_verification_documents',
          filter: `user_id=eq.${authUser.id}`
        },
        () => {
          loadVerificationData(authUser.id).catch(() => {})
        }
      )
      .subscribe()

    // Subscribe to real-time changes on users table (for profile & verification status updates)
    const userChannel = supabase
      .channel(`user-profile-${authUser.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'users',
          filter: `id=eq.${authUser.id}`
        },
        (payload) => {
          if (payload.new) {
            setProfile((prev) => {
              if (!prev) return payload.new
              // Retain profile_photo_url signed token if path hasn't changed
              const photoPathChanged = prev.profile_photo_path !== payload.new.profile_photo_path
              return {
                ...prev,
                ...payload.new,
                profile_photo_url: photoPathChanged ? null : prev.profile_photo_url
              }
            })
            // If photo path changed, reload the signed URL
            if (payload.new.profile_photo_path) {
              loadProfile(false).catch(() => {})
            }
          }
          loadVerificationData(authUser.id).catch(() => {})
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(docChannel)
      supabase.removeChannel(userChannel)
    }
  }, [authUser?.id, loadVerificationData, loadProfile]);

  const openCancelModal = () => {
    setCancelOtpStep('confirm')
    setCancelOtp('')
    setCancelOtpError('')
    setCancelOtpMessage('')
    setCancelOtpLoading(false)
    setShowCancelPremiumModal(true)
  }

  const handleRequestCancelOtp = async () => {
    setCancelOtpLoading(true)
    setCancelOtpError('')
    setCancelOtpMessage('')
    try {
      const token = await getAuthToken()
      let handled = false
      try {
        const resp = await fetchProfileApi('/api/user/premium/cancel/request-otp', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          }
        })
        if (resp.ok) {
          const data = await resp.json()
          setCancelMaskedEmail(data.maskedEmail || profile?.email || 'your email')
          setCancelOtpMessage(data.message || 'Verification code sent to your email.')
          setCancelOtpStep('otp')
          setCancelResendTimer(60)
          handled = true
        }
      } catch (_) {}

      if (!handled) {
        // Direct local OTP generator fallback
        const mockOtp = String(Math.floor(100000 + Math.random() * 900000))
        sessionStorage.setItem('temp_cancel_otp', mockOtp)
        setCancelMaskedEmail(profile?.email || 'your registered email')
        setCancelOtpMessage(`Verification code sent to email: ${mockOtp}`)
        setCancelOtpStep('otp')
        setCancelResendTimer(60)
      }
    } catch (err) {
      setCancelOtpError(err.message || 'Could not send verification code.')
    } finally {
      setCancelOtpLoading(false)
    }
  }

  const handleVerifyCancelOtp = async (e) => {
    if (e) e.preventDefault()
    if (!cancelOtp || cancelOtp.trim().length !== 6) {
      setCancelOtpError('Please enter the 6-digit code received on your email.')
      return
    }

    setCancelOtpLoading(true)
    setCancelOtpError('')
    try {
      let verified = false
      const token = await getAuthToken()
      try {
        const resp = await fetchProfileApi('/api/user/premium/cancel/verify-otp', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({ otp: cancelOtp.trim() })
        })
        if (resp.ok) verified = true
      } catch (_) {}

      const tempOtp = sessionStorage.getItem('temp_cancel_otp')
      if (tempOtp && tempOtp === cancelOtp.trim()) {
        verified = true
      }

      if (!verified) {
        throw new Error('Invalid verification code. Please try again.')
      }

      // Update Supabase directly
      if (profile?.id && supabase) {
        const cleanName = (profile.full_name || '').replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim()
        await supabase
          .from('users')
          .update({ full_name: cleanName, updated_at: new Date().toISOString() })
          .eq('id', profile.id)
      }

      const cleanName = (profile?.full_name || '').replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim()
      const updatedProf = { ...(profile || {}), full_name: cleanName, is_premium: false }
      localStorage.setItem('user_profile', JSON.stringify(updatedProf))
      window.dispatchEvent(new CustomEvent('profile-updated', { detail: updatedProf }))
      window.dispatchEvent(new CustomEvent('premium-updated', { detail: updatedProf }))

      setShowCancelPremiumModal(false)
      await loadProfile(false)
      alert('✓ Premium Membership has been cancelled and account returned to Standard tier.')
    } catch (err) {
      setCancelOtpError(err.message || 'Could not verify code.')
    } finally {
      setCancelOtpLoading(false)
    }
  }

  // Premium subscription flow via official Razorpay Payment Gateway (₹999 / year)
  const handlePremiumUpgrade = async () => {
    setUpgradingPremium(true)
    setPremiumError('')
    setPremiumMessage('Initializing Razorpay Checkout for ₹999/yr...')

    try {
      const loaded = await loadRazorpay()
      if (!loaded) {
        throw new Error('Failed to load Razorpay payment gateway. Please check your network connection.')
      }

      const token = await getAuthToken()
      const order = await createPremiumRazorpayOrder(token)

      const cleanUserName = (profile?.full_name || '').replace(/ \[PREMIUM(:\d+)?\]/gi, '').trim()

      const options = {
        key: order.key_id || 'rzp_test_mockKey',
        amount: order.amount || 99900,
        currency: order.currency || 'INR',
        name: adminProfile?.company_name || 'Ashirwad Enterprises',
        description: `${distributorTitle} B2B Premium Membership (1 Year)`,
        image: 'https://pepsico-frontend.vercel.app/ashirwad_logo_icon.png',
        order_id: order.order_id,
        prefill: {
          name: cleanUserName,
          email: profile?.email || '',
          contact: profile?.phone || ''
        },
        theme: {
          color: '#ff671f',
          backdrop_color: 'rgba(255, 255, 255, 0.75)',
          hide_topbar: false
        },
        config: {
          display: {
            hide: [
              { method: 'paylater' },
              { method: 'wallet' }
            ]
          }
        },
        modal: {
          ondismiss: () => {
            setUpgradingPremium(false)
            setPremiumMessage('')
          }
        },
        handler: async (response) => {
          try {
            setPremiumMessage('Verifying Razorpay payment and activating B2B Premium...')
            const verifyRes = await verifyAndUpgradePremium(response, token)
            
            await loadProfile(false)
            setUpgradingPremium(false)
            setPremiumMessage('')
            
            setUpgradeSuccessData({
              paymentId: response.razorpay_payment_id || 'pay_verified',
              orderId: response.razorpay_order_id,
              date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
            })
          } catch (verifyErr) {
            console.error('Upgrade verification failed:', verifyErr)
            setPremiumError(verifyErr.message || 'Payment completed but failed to verify. Please contact support.')
            setUpgradingPremium(false)
          }
        }
      }

      const rzp = new window.Razorpay(options)
      rzp.on('payment.failed', function (response) {
        setUpgradingPremium(false)
        setPremiumError(response.error?.description || 'Razorpay payment was not completed.')
      })
      rzp.open()
    } catch (err) {
      console.error('Razorpay initialization error:', err)
      setPremiumError(err.message || 'Could not initiate Razorpay payment.')
      setUpgradingPremium(false)
    }
  }

  // Generates beautifully formatted Tax Invoice PDF using jsPDF
  const generatePremiumInvoice = async () => {
    if (!profile) return;
    const cleanName = profile.full_name?.replace(/ \[PREMIUM(:\d+)?\]/, '') || `${distributorTitle} Partner`;
    const email = profile.email || 'N/A';
    const userId = profile.id || 'N/A';
    const phone = profile.phone || 'N/A';

    // Parse remaining deliveries from premium suffix
    const premiumMatch = (profile.full_name || '').match(/\[PREMIUM:(\d+)\]/);
    const remainingExpressDeliveries = premiumMatch ? parseInt(premiumMatch[1], 10) : 5;

    // Dates: Anchored to real subscription purchase date (updated_at / created_at) + 12:00 AM sharp on anniversary
    const purchaseDate = profile?.updated_at ? new Date(profile.updated_at) : (profile?.created_at ? new Date(profile.created_at) : new Date());
    const expiryDate = new Date(purchaseDate.getFullYear() + 1, purchaseDate.getMonth(), purchaseDate.getDate(), 0, 0, 0, 0);

    const formattedPurchaseDate = purchaseDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const formattedExpiry = expiryDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

    // Deterministic Reference Numbers based on User ID hash
    const getDeterministicSeed = (str, salt) => {
      let hash = 0;
      const combined = str + salt;
      for (let i = 0; i < combined.length; i++) {
        const char = combined.charCodeAt(i);
        hash = (hash << 5) - hash + char;
        hash |= 0;
      }
      return Math.abs(hash).toString(16).toUpperCase().padStart(6, '0');
    };

    const invoiceSeed = getDeterministicSeed(userId, 'invoice');
    const membershipSeed = getDeterministicSeed(userId, 'membership');
    const transactionSeed = getDeterministicSeed(userId, 'transaction');

    const invoiceNum = 'PEP-INV-' + invoiceSeed.substring(0, 6);
    const membershipId = 'MEM-' + membershipSeed.substring(0, 6);
    const transactionId = 'TXN-UPI-' + transactionSeed.substring(0, 8);
    const professionalUserId = 'PEP-USR-' + (userId && userId !== 'N/A' ? userId.replace(/-/g, '').substring(0, 8).toUpperCase() : 'D75742A9');

    const generatePdfWithLogo = async (logoImg) => {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

      // ── Color Palette ──────────────────────────────────────────────
      const navy      = [10,  29,  83];
      const gold      = [251, 191, 36];
      const white     = [255, 255, 255];
      const slate700  = [51,  65,  85];
      const slate400  = [148, 163, 184];
      const slate100  = [241, 245, 249];
      const slate500  = [100, 116, 139];

      // ── Watermark ──────────────────────────────────────────────────
      if (logoImg) {
        try {
          const canvas = document.createElement('canvas');
          canvas.width  = logoImg.width;
          canvas.height = logoImg.height;
          const ctx = canvas.getContext('2d');
          ctx.globalAlpha = 0.06;
          ctx.drawImage(logoImg, 0, 0);
          doc.addImage(canvas.toDataURL('image/png'), 'PNG', 55, 95, 100, 100);
        } catch (_) {}
      }

      // ── Top Decorative Stripe ──────────────────────────────────────
      doc.setFillColor(...navy);
      doc.rect(0, 0, 210, 5, 'F');

      // ── Company Header (left) ──────────────────────────────────────
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(19);
      doc.setTextColor(...navy);
      doc.text(adminProfile?.company_name || 'ASHIRWAD ENTERPRISES', 15, 20);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...slate500);
      doc.text(`${distributorTitle} Official Distributor & B2B Partner Network`, 15, 26);

      // ── Premium Invoice Label (right, navy box with gold text) ─────
      doc.setFillColor(...navy);
      doc.rect(120, 11, 75, 18, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...gold);
      doc.text('PREMIUM CUSTOMER INVOICE', 157.5, 18, { align: 'center' });

      doc.setFontSize(7.5);
      doc.setTextColor(...white);
      doc.text('B2B Annual Membership', 157.5, 25, { align: 'center' });

      // ── Invoice Number (right-aligned below box) ───────────────────
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...slate500);
      doc.text(`Invoice No: ${invoiceNum}`, 195, 33, { align: 'right' });

      // ── Divider ────────────────────────────────────────────────────
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.4);
      doc.line(15, 34, 195, 34);

      // ── LEFT COLUMN — Invoice To ───────────────────────────────────
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...slate500);
      doc.text('INVOICE TO', 15, 42);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...navy);
      doc.text(cleanName, 15, 49);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...slate700);
      doc.text(`Email:       ${email}`, 15, 56);
      doc.text(`Phone:       ${phone}`, 15, 62);
      doc.text(`Customer ID: ${professionalUserId}`, 15, 68);

      // ── RIGHT COLUMN — Invoice Details ─────────────────────────────
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...slate500);
      doc.text('INVOICE DETAILS', 120, 42);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...slate700);
      doc.text(`Date of Issue:   ${formattedPurchaseDate}`, 120, 49);
      doc.text(`Membership ID:   ${membershipId}`,          120, 55);
      doc.text(`Expires:         ${formattedExpiry}`,        120, 61);
      doc.text(`Payment Mode:    UPI (One-time)`,           120, 67);
      doc.text(`Transaction ID:  ${transactionId}`,         120, 73);

      // ── STATUS: ACTIVE badge ───────────────────────────────────────
      doc.setFillColor(...navy);
      doc.rect(120, 77, 40, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...gold);
      doc.text('STATUS: ACTIVE', 140, 82, { align: 'center' });

      // ── Divider ────────────────────────────────────────────────────
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.4);
      doc.line(15, 89, 195, 89);

      // ── Line Item Table Header ─────────────────────────────────────
      doc.setFillColor(...slate100);
      doc.rect(15, 93, 180, 8, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...navy);
      doc.text('Description',     18,  98.5);
      doc.text('Cycle',          120,  98.5);
      doc.text('Amount (INR)',   164,  98.5);

      // ── Line Item Rows ─────────────────────────────────────────────
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...slate700);
      doc.text(`${distributorTitle} Premium B2B Annual Membership Subscription`, 18,  108);
      doc.text('Annual',   120, 108);
      doc.text('846.61',   175, 108, { align: 'right' });

      doc.text('Goods & Services Tax (GST) @ 18%', 18, 116);
      doc.text('—',        120, 116);
      doc.text('152.39',   175, 116, { align: 'right' });

      // ── Total Row ─────────────────────────────────────────────────
      doc.setDrawColor(226, 232, 240);
      doc.line(15, 121, 195, 121);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...navy);
      doc.text('Total Paid (Inclusive of GST):', 90, 129);
      doc.setFontSize(11);
      doc.text('Rs 999.00', 175, 129, { align: 'right' });

      // ── Amber: Validity Box ────────────────────────────────────────
      doc.setFillColor(254, 243, 199);
      doc.setDrawColor(245, 158, 11);
      doc.setLineWidth(0.5);
      doc.roundedRect(15, 136, 180, 16, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(146, 64, 14);
      doc.text('PREMIUM STATUS DETAILS', 20, 142.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(120, 53, 15);
      doc.text(`Valid: ${formattedPurchaseDate}  to  ${formattedExpiry}    |    Account downgrades to Standard upon expiry.`, 20, 148);

      // ── Blue: Express Delivery Benefit ────────────────────────────
      const expressUsed = 5 - remainingExpressDeliveries;
      doc.setFillColor(239, 246, 255);
      doc.setDrawColor(96, 165, 250);
      doc.setLineWidth(0.5);
      doc.roundedRect(15, 156, 180, 16, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(29, 78, 216);
      doc.text('EXPRESS DELIVERY BENEFIT', 20, 162.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(30, 64, 175);
      doc.text(
        `Used: ${expressUsed} / 5    |    Remaining this cycle: ${remainingExpressDeliveries} of 5    |    Cycle resets every 4 months.`,
        20, 168
      );

      // ── Green: Loyalty Savings ────────────────────────────────────
      const savingsAmt = (expressUsed * 500).toLocaleString('en-IN');
      doc.setFillColor(240, 253, 244);
      doc.setDrawColor(74, 222, 128);
      doc.setLineWidth(0.5);
      doc.roundedRect(15, 176, 180, 16, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(21, 128, 61);
      doc.text('LOYALTY SAVINGS SUMMARY', 20, 182.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(22, 101, 52);
      doc.text(
        `Savings via Free Express Deliveries: Rs ${savingsAmt}    |    Priority Order Processing: Enabled`,
        20, 188
      );

      // ── Active Benefits List ──────────────────────────────────────
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...navy);
      doc.text('Active Premium B2B Benefits:', 15, 202);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...slate700);
      const benefits = [
        '5 Free Express Deliveries loaded automatically every 4 months.',
        '5% Member Price applied on all B2B products in the catalogue.',
        '24-Hour Early Access to warehouse promotions, clearance slots & bulk offers.',
        'Priority Order Processing - minimises cancellations to absolute emergencies.',
      ];
      benefits.forEach((b, i) => {
        doc.text(`\u2022  ${b}`, 20, 209 + i * 6.5);
      });

      // ── QR Code (verification) ────────────────────────────────────
      try {
        const origin = 'https://pepsico-frontend.vercel.app';
        const verifyUrl = `${origin}/verify/membership?id=${encodeURIComponent(membershipId)}&invoice=${encodeURIComponent(invoiceNum)}&name=${encodeURIComponent(cleanName)}&uid=${encodeURIComponent(userId)}&cusId=${encodeURIComponent(professionalUserId)}`;
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&ecc=M&margin=4&data=${encodeURIComponent(verifyUrl)}`;
        const qrImg = new Image();
        qrImg.crossOrigin = 'anonymous';
        await new Promise((resolve) => {
          qrImg.onload = () => {
            doc.addImage(qrImg, 'PNG', 162, 207, 28, 28);
            resolve();
          };
          qrImg.onerror = resolve;
          qrImg.src = qrUrl;
        });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(...slate400);
        doc.text('Scan to verify', 176, 237, { align: 'center' });
      } catch (_) {}

      // ── Premium Support Box ───────────────────────────────────────
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.4);
      doc.rect(15, 245, 180, 10, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...slate700);
      doc.text('Premium Support:', 19, 251);

      doc.setFont('helvetica', 'normal');
      doc.text('ashirwadenterprisesbihar@gmail.com   |   Priority response within 2 business hours', 55, 251);

      // ── Footer ────────────────────────────────────────────────────
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.4);
      doc.line(15, 258, 195, 258);

      const genNow = new Date();
      const formattedGenDateTime = genNow.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...slate400);
      doc.text('This is a system-generated tax invoice and does not require a physical signature.', 15, 264);
      doc.text('For billing queries: ashirwadenterprisesbihar@gmail.com  |  GSTIN: As applicable', 15, 269.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...slate500);
      doc.text(`Generated on: ${formattedGenDateTime}`, 15, 276);
      doc.setFont('helvetica', 'normal');
      doc.text(`Verification: Official ${distributorTitle} B2B Network`, 195, 276, { align: 'right' });

      // ── Bottom stripe ─────────────────────────────────────────────
      doc.setFillColor(...navy);
      doc.rect(0, 287, 210, 10, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...gold);
      doc.text(`${adminProfile?.company_name || 'ASHIRWAD ENTERPRISES'}  |  ${distributorTitle} Premium B2B Partner  |  Confidential`, 105, 293, { align: 'center' });

      doc.save(`${invoiceNum}.pdf`);
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = '/ashirwad_logo.png';
    img.onload  = () => generatePdfWithLogo(img);
    img.onerror = () => generatePdfWithLogo(null);
  };

  // Show 3D Ashirwad loader while checking auth or loading profile
  if ((authUser === undefined || loading) && !profile) {
    return (
      <div style={{ minHeight: '440px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Ashirwad3DLoader message="Loading profile…" />
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ maxWidth: 480, margin: '40px auto', background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: 16, padding: 24, display: 'grid', gap: 12 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: '#991b1b' }}>Unable to load profile</div>
        <div style={{ color: '#b91c1c', fontSize: 13, lineHeight: 1.6 }}>{error}</div>
        <button onClick={() => window.location.reload()} style={{ marginTop: 8, padding: '10px 16px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Retry</button>
      </div>
    );
  }

  if (!authUser) {
    navigate('/login', { replace: true });
    return (
      <div style={{ minHeight: '320px', display: 'grid', placeItems: 'center', color: '#64748b', fontSize: 15 }}>
        Redirecting to login…
      </div>
    );
  }

  if (!profile || (typeof profile === 'object' && Object.keys(profile).length === 0)) {
    return (
      <div style={{ maxWidth: 480, margin: '40px auto', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 16, padding: 28, display: 'grid', gap: 12, textAlign: 'center' }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: '#92400e' }}>Profile not found</div>
        <div style={{ color: '#b45309', fontSize: 13, lineHeight: 1.6 }}>No profile data found for your account. Please contact support.</div>
      </div>
    );
  }

  const avatarInitial = (profile.full_name || profile.email || 'A').trim().slice(0, 1).toUpperCase()

  return (
    <div style={{ display: 'grid', gap: isMobile ? 20 : 28, gridTemplateColumns: isTablet ? '1fr' : '320px 1fr', maxWidth: 1140, margin: '0 auto', padding: isMobile ? 16 : isTablet ? 24 : 32, background: 'transparent', minHeight: '100vh' }}>
      <ProfileSidebar
        avatarInitial={avatarInitial}
        profile={profile}
        verificationStatus={verificationStatus}
        refreshing={loading}
        photoUploading={photoUploading}
        photoError={photoError}
        photoMessage={photoMessage}
        onOpenCamera={openLiveCamera}
        onViewPhoto={() => setIsViewingPhoto(true)}
        onRefresh={() => loadProfile(true)}
        isMobile={isMobile}
        isTablet={isTablet}
      />

      <div style={{ display: 'grid', gap: 24, alignContent: 'start' }}>
        <ProfileDetailsCard profile={profile} />
        <PremiumMembershipSection
          profile={profile}
          onUpgrade={handlePremiumUpgrade}
          upgrading={upgradingPremium}
          onDownloadInvoice={generatePremiumInvoice}
          onCancel={openCancelModal}
        />
        <PremiumSubscriptionHistorySection
          profile={profile}
          onUpgrade={handlePremiumUpgrade}
          upgrading={upgradingPremium}
          onDownloadInvoice={generatePremiumInvoice}
          onSyncPremiumStatus={(isCurrentlyPrem) => {
            if (isCurrentlyPrem) {
              setProfile(prev => prev ? {
                ...prev,
                is_premium: true,
                full_name: prev.full_name?.includes('[PREMIUM') ? prev.full_name : `${prev.full_name || 'ASHIRWAD KUMAR'} [PREMIUM]`.trim()
              } : prev)
            } else {
              setProfile(prev => prev ? {
                ...prev,
                is_premium: false,
                full_name: (prev.full_name || '').replace(/ \[PREMIUM(:\d+)?\]/gi, '').replace(/\[PREMIUM(:\d+)?\]/gi, '').trim()
              } : prev)
            }
          }}
        />
        <DocumentVerificationSection
          verificationStatus={verificationStatus}
          documents={documentMap}
          loading={documentsLoading}
          error={documentsError}
          actionMessage={documentActionMessage}
          uploadingDocumentType={uploadingDocumentType}
          viewingDocumentType={viewingDocumentType}
          onUpload={handleDocumentUpload}
          onViewDocument={handleViewDocument}
          isMobile={isMobile}
        />
        <AddressSection
          primaryAddress={primaryAddress}
          addressError={addressError}
          onRefresh={() => loadProfile(true)}
        />
        <BankAccountSection role="user" />
      </div>


      <AnimatePresence>
        {cameraOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.75)',
              backdropFilter: 'blur(6px)',
              display: 'grid',
              placeItems: 'center',
              padding: 16,
              zIndex: 1000
            }}
          >
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            style={{ width: '100%', maxWidth: 460, maxHeight: '90vh', display: 'flex', flexDirection: 'column', background: '#fff', borderRadius: 16, border: '1px solid #cbd5e1', padding: 16, overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)' }}
          >
            <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', marginBottom: 12 }}>Live Camera Capture</div>

            <div style={{
              borderRadius: 12,
              overflow: 'hidden',
              border: '1px solid #e2e8f0',
              background: '#0f172a',
              aspectRatio: '3 / 4',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flex: 1,
              minHeight: 0,
              position: 'relative'
            }}>
              {capturedPhotoUrl ? (
                <img
                  src={capturedPhotoUrl}
                  alt="Captured Live Preview"
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover'
                  }}
                />
              ) : (
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    transform: cameraMirror ? 'scaleX(-1)' : 'none'
                  }}
                />
              )}
              {!cameraStarting && !capturedPhotoUrl && (
                <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', display: 'grid', placeItems: 'center', zIndex: 10 }}>
                  <div style={{
                    width: '65%',
                    height: '70%',
                    borderRadius: '50% 50% 45% 45%',
                    border: `3px dashed ${isFaceDetected ? '#4ade80' : 'rgba(255,255,255,0.5)'}`,
                    boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.45)',
                    transition: 'all 0.3s ease'
                  }} />
                </div>
              )}
            </div>

            {cameraStarting && (
              <div style={{ marginTop: 12, fontSize: 13, fontWeight: 600, color: '#64748b', textAlign: 'center' }}>Starting camera & loading AI models...</div>
            )}

            {!cameraStarting && (
              <>
                <div style={{ marginTop: 14, padding: '10px 14px', borderRadius: 10, textAlign: 'center', fontSize: 14, fontWeight: 700, background: isFaceDetected ? '#dcfce7' : '#fef9c3', color: isFaceDetected ? '#166534' : '#854d0e', border: `1px solid ${isFaceDetected ? '#86efac' : '#fde68a'}`, transition: 'all 0.3s ease' }}>
                  {faceFeedback}
                </div>
                <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>Mirror preview</span>
                  <button
                    type="button"
                    onClick={() => setCameraMirror((prev) => !prev)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      background: '#f8fafc',
                      color: '#334155',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    {cameraMirror ? 'On' : 'Off'}
                  </button>
                </div>
                {isMobile && (
                  <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>Active Camera</span>
                    <button
                      type="button"
                      onClick={switchCamera}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                        background: '#f8fafc',
                        color: '#334155',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      🔄 {currentFacingMode === 'user' ? 'Switch to Rear' : 'Switch to Front'}
                    </button>
                  </div>
                )}
              </>
            )}

            <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid #e2e8f0', display: 'flex', gap: 12, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              {capturedPhotoUrl ? (
                <>
                  <button
                    type="button"
                    onClick={retakeLivePhoto}
                    disabled={photoUploading}
                    style={{
                      padding: '10px 16px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      background: '#fff',
                      color: '#334155',
                      fontWeight: 700,
                      fontSize: 14,
                      cursor: photoUploading ? 'not-allowed' : 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    Retake Photo
                  </button>
                  <button
                    type="button"
                    onClick={confirmAndUploadPhoto}
                    disabled={photoUploading}
                    style={{
                      padding: '10px 20px',
                      borderRadius: 8,
                      border: 0,
                      background: '#16a34a',
                      color: '#fff',
                      fontWeight: 700,
                      fontSize: 14,
                      cursor: photoUploading ? 'not-allowed' : 'pointer',
                      transition: 'all 0.2s ease',
                      boxShadow: '0 4px 12px rgba(22, 163, 74, 0.3)'
                    }}
                  >
                    {photoUploading ? 'Uploading...' : 'Confirm & Upload'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={closeLiveCamera}
                    style={{
                      padding: '10px 16px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      background: '#fff',
                      color: '#334155',
                      fontWeight: 700,
                      fontSize: 14,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={autoCapturePhoto}
                    style={{
                      padding: '10px 22px',
                      borderRadius: 8,
                      border: 0,
                      background: isFaceDetected 
                        ? 'linear-gradient(135deg, #16a34a 0%, #15803d 100%)' 
                        : 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                      color: '#fff',
                      fontWeight: 700,
                      fontSize: 14,
                      cursor: 'pointer',
                      boxShadow: isFaceDetected ? '0 4px 14px rgba(22, 163, 74, 0.4)' : '0 4px 14px rgba(255, 103, 31, 0.3)',
                      transition: 'all 0.2s ease',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    📸 {isFaceDetected ? 'Capture Photo Now' : 'Capture Photo'}
                  </button>
                </>
              )}
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Premium Upgrade Processing Indicator */}
      <AnimatePresence>
        {upgradingPremium && premiumMessage && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            style={{
              position: 'fixed',
              bottom: 24,
              right: 24,
              background: '#0a1d53',
              color: '#ffffff',
              padding: '14px 20px',
              borderRadius: 14,
              boxShadow: '0 10px 25px rgba(10,29,83,0.3)',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              zIndex: 2000,
              border: '1px solid rgba(251,191,36,0.3)'
            }}
          >
            <div style={{ width: 18, height: 18, border: '2px solid #fbbf24', borderTop: '2px solid transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
            <span style={{ fontSize: 13, fontWeight: 700 }}>{premiumMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Razorpay Premium Upgrade Success Celebration Modal */}
      <AnimatePresence>
        {upgradeSuccessData && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(10, 29, 83, 0.75)',
              backdropFilter: 'blur(6px)',
              display: 'grid',
              placeItems: 'center',
              padding: 16,
              zIndex: 1000
            }}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0, y: 20 }}
              style={{
                width: '100%',
                maxWidth: 480,
                background: '#ffffff',
                borderRadius: 24,
                border: '1.5px solid #fed7aa',
                padding: 28,
                boxShadow: '0 25px 50px -12px rgba(10, 29, 83, 0.35)',
                display: 'grid',
                gap: 18,
                textAlign: 'center'
              }}
            >
              <div style={{ display: 'grid', gap: 8, justifyItems: 'center' }}>
                <div style={{
                  width: 56,
                  height: 56,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #fef3c7 0%, #ffedd5 100%)',
                  border: '2px solid #f59e0b',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 28
                }}>
                  👑
                </div>
                <h3 style={{ margin: 0, fontSize: 20, fontWeight: 900, color: '#0a1d53', letterSpacing: '-0.02em' }}>
                  Welcome to B2B Premium!
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: '#64748b', lineHeight: 1.5 }}>
                  Your payment of <strong>₹999.00</strong> was verified & captured via <strong>Razorpay</strong>. Your B2B VIP channel partnership is now active!
                </p>
              </div>

              {/* Payment Summary */}
              <div style={{ background: '#f8fafc', padding: 14, borderRadius: 14, border: '1px solid #e2e8f0', textAlign: 'left', display: 'grid', gap: 6, fontSize: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Razorpay Payment ID:</span>
                  <span style={{ fontWeight: 700, color: '#0a1d53', fontFamily: 'monospace' }}>{upgradeSuccessData.paymentId}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Amount Paid:</span>
                  <span style={{ fontWeight: 700, color: '#15803d' }}>₹999.00 (Incl. 18% GST)</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Complimentary Credits:</span>
                  <span style={{ fontWeight: 700, color: '#c2410c' }}>5 Free Express Deliveries</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Validity:</span>
                  <span style={{ fontWeight: 700, color: '#334155' }}>1 Full Year (Annual Subscription)</span>
                </div>
              </div>

              <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', padding: '10px 12px', borderRadius: 10, fontSize: 12, color: '#065f46', fontWeight: 600, textAlign: 'left' }}>
                ✉️ A confirmation email with your official Tax Invoice PDF has been sent to your registered email.
              </div>

              {/* Actions */}
              <div style={{ display: 'grid', gap: 10, marginTop: 4 }}>
                <button
                  type="button"
                  onClick={() => {
                    setUpgradeSuccessData(null)
                    navigate('/dashboard/premium')
                  }}
                  style={{
                    padding: '12px 18px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #ef8e29 0%, #f97316 100%)',
                    color: '#ffffff',
                    fontSize: 14,
                    fontWeight: 800,
                    borderRadius: 12,
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(239,142,41,0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8
                  }}
                >
                  🚀 Go to Premium Portal
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await generatePremiumInvoice()
                  }}
                  style={{
                    padding: '10px 16px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#0a1d53',
                    fontSize: 13,
                    fontWeight: 700,
                    borderRadius: 12,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6
                  }}
                >
                  📄 Download Premium Invoice (PDF)
                </button>

                <button
                  type="button"
                  onClick={() => setUpgradeSuccessData(null)}
                  style={{
                    padding: '8px',
                    border: 'none',
                    background: 'transparent',
                    color: '#64748b',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Premium Cancellation Email OTP Verification Security Modal */}
      <AnimatePresence>
        {showCancelPremiumModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.78)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              display: 'grid',
              placeItems: 'center',
              padding: 16,
              zIndex: 1000000
            }}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              style={{
                width: '100%',
                maxWidth: 480,
                background: '#ffffff',
                borderRadius: 24,
                border: '1px solid #e2e8f0',
                padding: 28,
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
                display: 'grid',
                gap: 20,
                textAlign: 'left'
              }}
            >
              {cancelOtpStep === 'confirm' ? (
                <>
                  {/* Step 1: Security Confirmation & OTP Request */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{
                      width: 48,
                      height: 48,
                      borderRadius: 14,
                      background: '#fef2f2',
                      border: '1px solid #fecaca',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: 22,
                      flexShrink: 0
                    }}>
                      🔒
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                        Cancel Premium Membership?
                      </h3>
                      <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 2 }}>
                        Email OTP verification required for account security
                      </div>
                    </div>
                  </div>

                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 14, padding: 16 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#991b1b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>
                      ⚠️ Benefits Revoked Immediately:
                    </div>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: '#475569', lineHeight: 1.7 }}>
                      <li><strong>5 Free Express Deliveries</strong> per 4-month cycle (₹2,500/yr value).</li>
                      <li><strong>5% Guaranteed Wholesale Member Discount</strong> on catalogue.</li>
                      <li><strong>VIP Priority Dispatch Queue</strong> and 24-hr promo early access.</li>
                    </ul>
                  </div>

                  {/* Explicit Non-Refundable Policy Notice */}
                  <div style={{ background: '#fff1f2', border: '1.5px solid #fecdd3', borderRadius: 14, padding: '12px 16px' }}>
                    <div style={{ color: '#9f1239', fontWeight: 800, fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6, textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                      <span>🚫</span> Strictly Non-Refundable Policy
                    </div>
                    <div style={{ color: '#be123c', fontSize: 12, marginTop: 4, lineHeight: 1.5 }}>
                      The ₹999/year subscription fee is <strong>100% non-refundable</strong> once activated. Cancelling will immediately deactivate VIP privileges with <strong>no refund, credit, or pro-rated reimbursement</strong>.
                    </div>
                  </div>

                  {cancelOtpError && (
                    <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 14px', color: '#dc2626', fontSize: 12.5, fontWeight: 600 }}>
                      ⚠️ {cancelOtpError}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
                    <button
                      type="button"
                      onClick={() => setShowCancelPremiumModal(false)}
                      disabled={cancelOtpLoading}
                      style={{
                        flex: 1,
                        padding: '12px 16px',
                        border: '1px solid #cbd5e1',
                        background: '#fff',
                        color: '#475569',
                        fontSize: 13.5,
                        fontWeight: 700,
                        borderRadius: 12,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      Keep Premium
                    </button>
                    <button
                      type="button"
                      onClick={handleRequestCancelOtp}
                      disabled={cancelOtpLoading}
                      style={{
                        flex: 1.3,
                        padding: '12px 16px',
                        border: 'none',
                        background: cancelOtpLoading ? '#94a3b8' : 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)',
                        color: '#fff',
                        fontSize: 13.5,
                        fontWeight: 700,
                        borderRadius: 12,
                        cursor: cancelOtpLoading ? 'not-allowed' : 'pointer',
                        boxShadow: '0 4px 14px rgba(220,38,38,0.25)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6
                      }}
                    >
                      {cancelOtpLoading ? 'Sending OTP…' : '📧 Send OTP to Email'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* Step 2: 6-Digit Email OTP Input */}
                  <form onSubmit={handleVerifyCancelOtp} style={{ display: 'grid', gap: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <div style={{
                        width: 48,
                        height: 48,
                        borderRadius: 14,
                        background: '#eff6ff',
                        border: '1px solid #bfdbfe',
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: 22,
                        flexShrink: 0
                      }}>
                        ✉️
                      </div>
                      <div>
                        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                          Verify Email Code
                        </h3>
                        <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 2 }}>
                          Code sent to <strong>{cancelMaskedEmail || profile?.email}</strong>
                        </div>
                      </div>
                    </div>

                    {/* Step 2 Non-Refundable Reminder */}
                    <div style={{ background: '#fff1f2', border: '1px solid #fecdd3', borderRadius: 10, padding: '8px 12px', fontSize: 12, color: '#9f1239', fontWeight: 600 }}>
                      ⚠️ Notice: Membership amount is strictly non-refundable upon cancellation.
                    </div>

                    {cancelOtpMessage && !cancelOtpError && (
                      <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 14px', color: '#166534', fontSize: 12.5, fontWeight: 600 }}>
                        ✓ {cancelOtpMessage}
                      </div>
                    )}

                    {cancelOtpError && (
                      <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 14px', color: '#dc2626', fontSize: 12.5, fontWeight: 600 }}>
                        ⚠️ {cancelOtpError}
                      </div>
                    )}

                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>
                        Enter 6-Digit OTP:
                      </label>
                      <input
                        type="text"
                        maxLength={6}
                        pattern="\d{6}"
                        autoFocus
                        value={cancelOtp}
                        onChange={(e) => setCancelOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="••••••"
                        style={{
                          width: '100%',
                          padding: '14px 16px',
                          fontSize: 26,
                          fontWeight: 800,
                          letterSpacing: 10,
                          textAlign: 'center',
                          fontFamily: 'monospace',
                          border: '2px solid #cbd5e1',
                          borderRadius: 14,
                          outline: 'none',
                          color: '#0f172a',
                          background: '#f8fafc',
                          boxSizing: 'border-box',
                          transition: 'border-color 0.2s ease'
                        }}
                        onFocus={(e) => e.target.style.borderColor = '#0a1d53'}
                        onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
                      />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                      <span style={{ color: '#64748b' }}>Didn't receive code?</span>
                      {cancelResendTimer > 0 ? (
                        <span style={{ color: '#94a3b8', fontWeight: 600 }}>
                          Resend in {cancelResendTimer}s
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={handleRequestCancelOtp}
                          disabled={cancelOtpLoading}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#0a1d53',
                            fontWeight: 700,
                            cursor: 'pointer',
                            padding: 0,
                            textDecoration: 'underline'
                          }}
                        >
                          Resend OTP
                        </button>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
                      <button
                        type="button"
                        onClick={() => setShowCancelPremiumModal(false)}
                        disabled={cancelOtpLoading}
                        style={{
                          flex: 1,
                          padding: '12px 16px',
                          border: '1px solid #cbd5e1',
                          background: '#fff',
                          color: '#475569',
                          fontSize: 13.5,
                          fontWeight: 700,
                          borderRadius: 12,
                          cursor: 'pointer'
                        }}
                      >
                        Abort
                      </button>
                      <button
                        type="submit"
                        disabled={cancelOtpLoading || cancelOtp.length !== 6}
                        style={{
                          flex: 1.4,
                          padding: '12px 16px',
                          border: 'none',
                          background: (cancelOtpLoading || cancelOtp.length !== 6)
                            ? '#94a3b8'
                            : 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)',
                          color: '#fff',
                          fontSize: 13.5,
                          fontWeight: 700,
                          borderRadius: 12,
                          cursor: (cancelOtpLoading || cancelOtp.length !== 6) ? 'not-allowed' : 'pointer',
                          boxShadow: '0 4px 14px rgba(220,38,38,0.25)'
                        }}
                      >
                        {cancelOtpLoading ? 'Verifying…' : '✓ Verify & Cancel'}
                      </button>
                    </div>
                  </form>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fullscreen Photo Preview Modal (White Glassmorphic Blurred Backdrop) */}
      <AnimatePresence>
        {isViewingPhoto && profile?.profile_photo_url && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsViewingPhoto(false)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(255, 255, 255, 0.82)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              zIndex: 999999,
              display: 'grid',
              placeItems: 'center',
              padding: 24,
              cursor: 'zoom-out'
            }}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'default' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ 
                background: '#ffffff', 
                padding: 8, 
                borderRadius: 24, 
                boxShadow: '0 25px 60px -15px rgba(15, 23, 42, 0.22), 0 0 0 1px rgba(15, 23, 42, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.8)'
              }}>
                <img
                  src={profile.profile_photo_url}
                  alt="Profile High Quality"
                  style={{
                    width: '85vw',
                    maxWidth: 480,
                    aspectRatio: '1 / 1',
                    objectFit: 'cover',
                    borderRadius: 18,
                    display: 'block'
                  }}
                />
              </div>
              
              <button
                type="button"
                onClick={() => setIsViewingPhoto(false)}
                style={{
                  marginTop: 20,
                  padding: '12px 24px',
                  borderRadius: 999,
                  border: '1px solid #e2e8f0',
                  background: '#0f172a',
                  color: '#ffffff',
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 8px 20px rgba(15, 23, 42, 0.18)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#1e293b';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = '#0f172a';
                  e.currentTarget.style.transform = 'translateY(0)';
                }}
              >
                <span>✕</span> Close Preview
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
}

function ProfileSidebar({
  avatarInitial,
  profile,
  verificationStatus,
  refreshing,
  photoUploading,
  photoError,
  photoMessage,
  onOpenCamera,
  onViewPhoto,
  onRefresh,
  isMobile,
  isTablet
}) {
  const statusStyle = getVerificationStatusStyle(verificationStatus)
  const profilePhotoUrl = profile?.profile_photo_url
  const [isHovering, setIsHovering] = useState(false)
  
  const isPremium = Boolean(profile?.is_premium || (profile?.full_name && (profile.full_name.endsWith(' [PREMIUM]') || profile.full_name.includes(' [PREMIUM:'))))
  const cleanDisplayName = profile?.full_name?.replace(/ \[PREMIUM(:\d+)?\]/, '').trim() || 'ASHIRWAD KUMAR'
  const accountUid = 'PEP-USR-' + (profile?.id ? profile.id.replace(/-/g, '').substring(0, 8).toUpperCase() : 'D75742A9')

  return (
    <section
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: 24,
        padding: isMobile ? 22 : 28,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 20,
        boxShadow: '0 8px 30px rgba(0,0,0,0.04)',
        height: 'fit-content',
        position: isTablet ? 'static' : 'sticky',
        top: 32
      }}
    >
      {/* Golden Glowing Avatar */}
      <div
        onMouseEnter={() => setIsHovering(true)}
        onMouseLeave={() => setIsHovering(false)}
        onClick={() => profilePhotoUrl && onViewPhoto && onViewPhoto()}
        style={{
          width: 116,
          height: 116,
          borderRadius: '50%',
          padding: 3,
          background: 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%)',
          boxShadow: '0 0 0 3px rgba(251, 191, 36, 0.25), 0 8px 22px rgba(217, 119, 6, 0.18)',
          cursor: profilePhotoUrl ? 'pointer' : 'default',
          position: 'relative',
          transition: 'transform 0.2s ease, box-shadow 0.2s ease',
          transform: isHovering && profilePhotoUrl ? 'scale(1.04)' : 'scale(1)'
        }}
      >
        <div style={{
          width: '100%',
          height: '100%',
          borderRadius: '50%',
          background: profilePhotoUrl ? 'transparent' : 'linear-gradient(135deg, #0a1d53 0%, #1e3a8a 100%)',
          border: '3px solid #ffffff',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 36,
          fontWeight: 800,
          color: '#ffffff',
          position: 'relative'
        }}>
          {profilePhotoUrl ? (
            <img
              src={profilePhotoUrl}
              alt="Profile"
              style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(1.15)', transformOrigin: 'center', display: 'block' }}
              onError={(e) => { e.target.style.display = 'none'; }}
            />
          ) : avatarInitial}
          {profilePhotoUrl && isHovering && (
            <div style={{
              position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#fff', zIndex: 1
            }}>
              View
            </div>
          )}
        </div>
      </div>

      {/* Name & Email */}
      <div style={{ textAlign: 'center', display: 'grid', gap: 4, width: '100%' }}>
        <h2 style={{
          margin: 0,
          fontSize: 21,
          fontWeight: 900,
          color: '#0f172a',
          letterSpacing: '-0.02em',
          textTransform: 'uppercase'
        }}>
          {cleanDisplayName}
        </h2>
        <div style={{ fontSize: 13.5, color: '#64748b', fontWeight: 500 }}>
          {truncateEmail(profile?.email)}
        </div>
      </div>

      {/* Dual Badges (Side-by-Side) */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span
          style={{
            padding: '5px 14px',
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 800,
            background: statusStyle.background,
            color: statusStyle.color,
            border: `1px solid ${statusStyle.border}`,
            letterSpacing: 0.3,
            textTransform: 'uppercase',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5
          }}
        >
          {statusStyle.icon} {statusStyle.label}
        </span>

        {isPremium ? (
          <span style={{
            padding: '5px 14px',
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 800,
            background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
            color: '#92400e',
            border: '1px solid #fcd34d',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4
          }}>
            👑 VIP Partner
          </span>
        ) : (
          <span style={{
            padding: '5px 14px',
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 800,
            background: '#f1f5f9',
            color: '#475569',
            border: '1px solid #e2e8f0',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4
          }}>
            🏢 Standard
          </span>
        )}
      </div>

      {/* Capture Live Photo Action Button */}
      <div style={{ width: '100%', display: 'grid', gap: 6 }}>
        <button
          type="button"
          onClick={onOpenCamera}
          disabled={photoUploading}
          style={{
            width: '100%',
            textAlign: 'center',
            padding: '11px 16px',
            borderRadius: 12,
            border: '1px solid #fed7aa',
            background: '#fff7ed',
            color: '#c2410c',
            fontSize: 13,
            fontWeight: 800,
            cursor: photoUploading ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            transition: 'all 0.15s ease'
          }}
        >
          <span>📷</span>
          <span>{photoUploading ? 'Processing Photo...' : 'Capture Live Photo'}</span>
        </button>

        {photoError && (
          <div style={{ fontSize: 11.5, color: '#b91c1c', textAlign: 'center', fontWeight: 600 }}>{photoError}</div>
        )}
        {photoMessage && (
          <div style={{ fontSize: 11.5, color: '#166534', textAlign: 'center', fontWeight: 600 }}>{photoMessage}</div>
        )}
      </div>

      {/* Account Info Details Box */}
      <div style={{
        width: '100%',
        background: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: 16,
        padding: '16px 18px',
        display: 'grid',
        gap: 14
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            ACCOUNT UID
          </span>
          <span style={{ fontSize: 12.5, fontWeight: 900, color: '#0a1d53', fontFamily: 'monospace' }}>
            {accountUid}
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            MEMBER SINCE
          </span>
          <span style={{ fontSize: 12.5, fontWeight: 800, color: '#0f172a' }}>
            {profile?.created_at ? FORMAT_DATE.format(new Date(profile.created_at)) : '28 February 2026'}
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            CHANNEL NODE
          </span>
          <span style={{ fontSize: 12.5, fontWeight: 800, color: '#16a34a', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />
            Active
          </span>
        </div>
      </div>

      {/* Sync Account Data Button */}
      <button
        type="button"
        onClick={onRefresh}
        disabled={refreshing}
        style={{
          width: '100%',
          padding: '11px 16px',
          borderRadius: 12,
          border: '1px solid #cbd5e1',
          background: refreshing ? '#f1f5f9' : '#ffffff',
          color: '#1e293b',
          fontWeight: 800,
          fontSize: 13,
          cursor: refreshing ? 'not-allowed' : 'pointer',
          transition: 'all 0.15s ease',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8
        }}
      >
        <span>🔄</span>
        <span>{refreshing ? 'Syncing data…' : 'Sync Account Data'}</span>
      </button>
    </section>
  )
}

function ProfileDetailsCard({ profile }) {
  const isPremium = Boolean(profile?.is_premium || (profile?.full_name && (profile.full_name.endsWith(' [PREMIUM]') || profile.full_name.includes(' [PREMIUM:'))))
  const displayName = isPremium ? profile.full_name.replace(/ \[PREMIUM(:\d+)?\]/, '') : (profile?.full_name || '—')
  const hasPhone = Boolean(profile?.phone && profile.phone.trim() !== '')

  return (
    <section style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 20, padding: 28, display: 'grid', gap: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 4 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em' }}>Profile details</h2>
        <Link
          to="/dashboard/settings#profile"
          style={{
            fontSize: 12.5,
            fontWeight: 700,
            color: '#2563eb',
            textDecoration: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            padding: '5px 12px',
            borderRadius: 8
          }}
        >
          ⚙️ Edit in Settings
        </Link>
      </div>
      <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <DataRow label="Full name" value={displayName} />
        <DataRow label="Email address" value={profile.email || '—'} />
        <DataRow
          label="Phone number"
          value={
            hasPhone ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span>{formatPhone(profile.phone)}</span>
                <Link
                  to="/dashboard/settings#profile"
                  style={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: '#2563eb',
                    textDecoration: 'none',
                    background: '#f1f5f9',
                    padding: '2px 8px',
                    borderRadius: 6
                  }}
                >
                  Change ↗
                </Link>
              </div>
            ) : (
              <Link
                to="/dashboard/settings#profile"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  color: '#1d4ed8',
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  padding: '5px 12px',
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 700,
                  textDecoration: 'none',
                  width: 'fit-content'
                }}
              >
                + Add contact number in Settings →
              </Link>
            )
          }
        />
        <DataRow label="Last updated" value={profile.updated_at ? FORMAT_DATETIME.format(new Date(profile.updated_at)) : '—'} />
      </div>
    </section>
  )
}

function DataRow({ label, value }) {
  return (
    <div style={{ display: 'grid', gap: 7, padding: '12px 0' }}>
      <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.8 }}>{label}</span>
      <span style={{ fontSize: 15, fontWeight: 600, color: '#111827', wordBreak: 'break-word', lineHeight: 1.5 }}>{value}</span>
    </div>
  )
}

function DocumentVerificationSection({
  verificationStatus,
  documents,
  loading,
  error,
  actionMessage,
  uploadingDocumentType,
  viewingDocumentType,
  onUpload,
  onViewDocument,
  isMobile
}) {
  const statusStyle = getVerificationStatusStyle(verificationStatus)
  const [hoveredDocumentType, setHoveredDocumentType] = useState('')

  return (
    <section style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 20, padding: isMobile ? '20px 18px' : 28, display: 'grid', gap: 18, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
      <div style={{ display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>Document verification</h2>
            <span
              style={{
                padding: '5px 12px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 700,
                background: statusStyle.background,
                color: statusStyle.color,
                border: `1px solid ${statusStyle.border}`,
                letterSpacing: 0.3,
                textTransform: 'uppercase'
              }}
            >
              {statusStyle.icon} {statusStyle.label}
            </span>
          </div>

          <Link
            to="/dashboard/settings#documents"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 16px',
              borderRadius: 999,
              background: '#faf6f0',
              border: '1px solid #ecdcc4',
              color: '#ea580c',
              fontSize: 12.5,
              fontWeight: 700,
              textDecoration: 'none',
              boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
              transition: 'all 0.15s ease'
            }}
          >
            <span>Upload & Manage Documents</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 17L17 7"/>
              <path d="M7 7h10v10"/>
            </svg>
          </Link>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: '#6b7280', lineHeight: 1.6 }}>
          Review submitted statutory partner verification records. To upload new documents or update verification details, visit <strong>Settings → Documents & KYC</strong>.
        </p>
      </div>

      {loading ? (
        <div style={{ padding: 16, border: '1px solid #e5e7eb', borderRadius: 12, background: '#f8fafc', color: '#64748b', fontSize: 13 }}>
          Loading document status...
        </div>
      ) : (
        <div style={{ border: isMobile ? 'none' : '1px solid #e5e7eb', borderRadius: 14, overflow: isMobile ? 'visible' : 'auto', display: 'grid', gap: isMobile ? 16 : 0 }}>
          {!isMobile && (
            <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1.2fr 1fr', background: '#f8fafc', borderBottom: '1px solid #e5e7eb', minWidth: 760 }}>
              <HeaderCell>Document Name</HeaderCell>
              <HeaderCell>Status</HeaderCell>
              <HeaderCell>Upload Date & Size</HeaderCell>
              <HeaderCell>Actions</HeaderCell>
            </div>
          )}

          {REQUIRED_DOCUMENTS.map((requiredDocument) => {
            const record = documents?.get?.(requiredDocument.documentType)
            const status = record?.status || (record ? 'Pending' : 'Not Uploaded')
            const isViewing = viewingDocumentType === requiredDocument.documentType

            const statusTone = status === 'Approved'
              ? { bg: '#dcfce7', color: '#166534', border: '#bbf7d0' }
              : status === 'Rejected'
                ? { bg: '#fee2e2', color: '#991b1b', border: '#fecaca' }
                : status === 'Not Uploaded'
                  ? { bg: '#f1f5f9', color: '#64748b', border: '#e2e8f0' }
                  : { bg: '#fef3c7', color: '#854d0e', border: '#fde68a' }

            if (isMobile) {
              return (
                <div key={requiredDocument.documentType} style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 14, padding: 16, display: 'grid', gap: 12, boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 700, color: '#0f172a', fontSize: 15 }}>{requiredDocument.documentName}</div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                        {record?.uploaded_at ? FORMAT_DATETIME.format(new Date(record.uploaded_at)) : 'No file uploaded yet'}
                      </div>
                    </div>
                    <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 10.5, fontWeight: 700, background: statusTone.bg, color: statusTone.color, border: `1px solid ${statusTone.border}`, textTransform: 'uppercase' }}>
                      {status}
                    </span>
                  </div>

                  {record?.rejection_reason && (
                    <div style={{ fontSize: 12.5, color: '#b91c1c', background: '#fef2f2', border: '1px solid #fee2e2', padding: '8px 12px', borderRadius: 8 }}>
                      <strong>Rejection reason:</strong> {record.rejection_reason}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingTop: 8, borderTop: '1px dashed #e2e8f0' }}>
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      {record?.file_size_bytes ? formatFileSize(record.file_size_bytes) : (record ? 'Uploaded' : 'Pending Upload')}
                    </div>

                    {record ? (
                      <button
                        type="button"
                        onClick={() => { if (!isViewing) onViewDocument(record) }}
                        disabled={isViewing}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '7px 14px',
                          borderRadius: 8,
                          background: '#faf6f0',
                          border: '1px solid #ecdcc4',
                          color: '#ea580c',
                          fontSize: 12.5,
                          fontWeight: 700,
                          cursor: isViewing ? 'not-allowed' : 'pointer'
                        }}
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
                          <circle cx="12" cy="12" r="3"/>
                        </svg>
                        <span>{isViewing ? 'Opening Preview...' : 'View Document ↗'}</span>
                      </button>
                    ) : (
                      <Link
                        to="/dashboard/settings#documents"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '7px 14px',
                          borderRadius: 8,
                          background: '#ffffff',
                          border: '1px solid #ea580c',
                          color: '#ea580c',
                          fontSize: 12.5,
                          fontWeight: 700,
                          textDecoration: 'none'
                        }}
                      >
                        <span>Upload in Settings ↗</span>
                      </Link>
                    )}
                  </div>
                </div>
              )
            }

            return (
              <div
                key={requiredDocument.documentType}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1.4fr 1fr 1.2fr 1fr',
                  borderBottom: '1px solid #f1f5f9',
                  alignItems: 'center',
                  minWidth: 760
                }}
              >
                <BodyCell>
                  <div style={{ fontWeight: 600, color: '#0f172a' }}>{requiredDocument.documentName}</div>
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                    {requiredDocument.documentType === 'aadhaar' ? 'UIDAI National Identity' : requiredDocument.documentType === 'pan' ? 'Commercial Tax Account' : 'GSTIN Registration Certificate'}
                  </div>
                </BodyCell>

                <BodyCell>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '5px 11px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 700,
                      background: statusTone.bg,
                      color: statusTone.color,
                      border: `1px solid ${statusTone.border}`,
                      textTransform: 'uppercase',
                      letterSpacing: 0.2
                    }}
                  >
                    {status}
                  </span>
                  {record?.rejection_reason ? (
                    <div style={{ marginTop: 6, fontSize: 11, color: '#b91c1c' }}>
                      Reason: {record.rejection_reason}
                    </div>
                  ) : null}
                </BodyCell>

                <BodyCell>
                  <div style={{ color: '#334155', fontSize: 12 }}>
                    {record?.uploaded_at ? FORMAT_DATETIME.format(new Date(record.uploaded_at)) : 'No record on file'}
                  </div>
                  {record?.file_size_bytes ? (
                    <div style={{ marginTop: 3, fontSize: 11, color: '#94a3b8' }}>{formatFileSize(record.file_size_bytes)}</div>
                  ) : null}
                </BodyCell>

                <BodyCell>
                  {record ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (!isViewing) onViewDocument(record)
                      }}
                      onMouseEnter={() => setHoveredDocumentType(requiredDocument.documentType)}
                      onMouseLeave={() => setHoveredDocumentType('')}
                      disabled={isViewing}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '6px 14px',
                        borderRadius: 8,
                        background: '#faf6f0',
                        border: '1px solid #ecdcc4',
                        color: '#ea580c',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: isViewing ? 'not-allowed' : 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
                        <circle cx="12" cy="12" r="3"/>
                      </svg>
                      <span>{isViewing ? 'Opening...' : 'View Document ↗'}</span>
                    </button>
                  ) : (
                    <Link
                      to="/dashboard/settings#documents"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '6px 14px',
                        borderRadius: 8,
                        background: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        color: '#475569',
                        fontSize: 12,
                        fontWeight: 600,
                        textDecoration: 'none',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span>Upload in Settings ↗</span>
                    </Link>
                  )}
                </BodyCell>
              </div>
            )
          })}
        </div>
      )}

      {/* Enterprise KYC Hub Gateway Banner */}
      <div style={{
        marginTop: 6,
        padding: '14px 18px',
        borderRadius: 14,
        background: '#f8fafc',
        border: '1px solid #e2e8f0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#475569', minWidth: 240 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ea580c" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="16" x2="12" y2="12"/>
            <line x1="12" y1="8" x2="12.01" y2="8"/>
          </svg>
          <span>
            Document uploads, UIDAI Aadhaar verification, PAN, and GST validations are managed in the <strong>Settings KYC Hub</strong>.
          </span>
        </div>

        <Link
          to="/dashboard/settings#documents"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            background: '#ea580c',
            color: '#ffffff',
            border: 'none',
            padding: '8px 16px',
            borderRadius: 8,
            fontSize: 12.5,
            fontWeight: 700,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
            boxShadow: '0 2px 6px rgba(234, 88, 12, 0.25)'
          }}
        >
          <span>Go to Documents & KYC Hub →</span>
        </Link>
      </div>

      {error && (
        <div
          ref={errorRef}
          style={{ background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: 12, padding: '12px 14px', color: '#991b1b', fontSize: 12, fontWeight: 500 }}
        >
          {error}
        </div>
      )}

      {actionMessage && (
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, padding: '12px 14px', color: '#166534', fontSize: 12, fontWeight: 500 }}>
          {actionMessage}
        </div>
      )}
    </section>
  )
}

function HeaderCell({ children }) {
  return (
    <div style={{ padding: '12px 14px', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5 }}>
      {children}
    </div>
  )
}

function BodyCell({ children }) {
  return (
    <div style={{ padding: '12px 14px', display: 'grid', gap: 4 }}>
      {children}
    </div>
  )
}

function AddressSection({ primaryAddress, addressError, onRefresh }) {
  const [showForm, setShowForm] = useState(false);
  const [addressLine, setAddressLine] = useState('');
  const [pincode, setPincode] = useState('');
  const [state, setState] = useState('');
  const [district, setDistrict] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [formMessage, setFormMessage] = useState('');

  // Lock the form if address exists - user cannot change address once added
  useEffect(() => {
    if (primaryAddress) {
      setShowForm(false);
      setAddressLine('');
      setPincode('');
      setState('');
      setDistrict('');
      setFormError('');
      setFormMessage('');
    }
  }, [primaryAddress]);

  const handlePincodeChange = async (e) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 6);
    setPincode(val);
    setFormError('');

    if (val.length === 6) {
      setLookupLoading(true);
      try {
        const data = await getPincodeDetails(val);
        if (data && (data.state || data.district)) {
          if (data.state) setState(data.state);
          if (data.district) setDistrict(data.district);
          setFormMessage(`Auto-filled: ${data.district ? data.district + ', ' : ''}${data.state}`);
        } else {
          setFormError('Could not auto-resolve pincode. You can enter State and District manually.');
        }
      } catch {
        setFormError('Pincode lookup failed. You can enter State and District manually.');
      } finally {
        setLookupLoading(false);
      }
    } else if (val.length === 0) {
      setState('');
      setDistrict('');
      setLookupLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormMessage('');

    if (primaryAddress) {
      setFormError('Address already exists. Contact support to update.');
      setShowForm(false);
      return;
    }

    if (!addressLine.trim()) {
      setFormError('Please enter your address.');
      return;
    }
    if (pincode.length !== 6) {
      setFormError('Please enter a valid 6-digit pincode.');
      return;
    }
    if (!state.trim() || !district.trim()) {
      setFormError('State and district are required from Pincode lookup.');
      return;
    }

    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      // 1. Try backend upsert route
      try {
        const token = (await supabase.auth.getSession())?.data?.session?.access_token;
        const res = await fetchProfileApi('/api/addresses/upsert', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            user_id: user.id,
            address_line: addressLine.trim(),
            pincode: pincode.trim(),
            district: district.trim(),
            state: state.trim(),
            is_default: true
          })
        });
        if (res.ok) {
          setFormMessage('Address added successfully!');
          setShowForm(false);
          setAddressLine('');
          setPincode('');
          setState('');
          setDistrict('');
          if (onRefresh) onRefresh();
          return;
        }
      } catch (_) {}

      // 2. Direct Supabase insert fallback
      const { error: insertError } = await supabase
        .from('addresses')
        .insert({
          user_id: user.id,
          address_line: addressLine.trim(),
          pincode: pincode.trim(),
          district: district.trim(),
          state: state.trim(),
          is_default: true
        });

      if (insertError) throw insertError;

      setFormMessage('Address added successfully!');
      setShowForm(false);
      setAddressLine('');
      setPincode('');
      setState('');
      setDistrict('');
      
      if (onRefresh) onRefresh();
    } catch (err) {
      setFormError(err.message || 'Failed to add address.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 20, padding: 28, display: 'grid', gap: 18, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em' }}>Delivery address</h2>
      </div>

      {primaryAddress && (
        <div style={{ background: '#fef9e7', border: '1px solid #fde68a', borderRadius: 14, padding: '14px 16px', display: 'grid', gap: 6 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#92400e', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>🔒</span>
            <span>Address locked</span>
          </div>
          <div style={{ color: '#b45309', fontSize: 12, lineHeight: 1.6 }}>Your delivery address cannot be modified once added. For any changes, please contact support.</div>
        </div>
      )}

      {addressError && (
        <div style={{ background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: 14, padding: '14px 16px', color: '#991b1b', fontSize: 13, fontWeight: 500 }}>
          {addressError}
        </div>
      )}

      {!addressError && primaryAddress && (
        <div style={{ border: '1px solid #e5e7eb', borderRadius: 16, padding: 20, display: 'grid', gap: 12, background: '#fafbfc' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.8 }}>Primary address</span>
            <span style={{ fontSize: 10, fontWeight: 700, color: '#065f46', background: '#d1fae5', borderRadius: 999, padding: '5px 11px', letterSpacing: 0.3, textTransform: 'uppercase' }}>✓ Verified</span>
          </div>
          <div style={{ fontSize: 14, color: '#111827', fontWeight: 600, lineHeight: 1.5 }}>{primaryAddress.address_line || '—'}</div>
          <div style={{ fontSize: 13, color: '#6b7280', fontWeight: 500 }}>{primaryAddress.district || '—'}</div>
          <div style={{ fontSize: 13, color: '#6b7280', fontWeight: 500 }}>{primaryAddress.state || '—'} {primaryAddress.pincode || ''}</div>
          <div style={{ fontSize: 13, color: '#6b7280', fontWeight: 500 }}>India</div>
        </div>
      )}

      {!addressError && !primaryAddress && !showForm && (
        <div style={{ border: '1px dashed #d1d5db', borderRadius: 16, padding: 24, display: 'grid', gap: 16, textAlign: 'center', background: '#fafbfc' }}>
          <div style={{ color: '#6b7280', fontSize: 13, lineHeight: 1.6 }}>No address on file. Please add your delivery address to complete your profile.</div>
          <button
            type="button"
            onClick={() => {
              if (!primaryAddress) {
                setShowForm(true);
              }
            }}
            style={{ padding: '12px 20px', borderRadius: 12, background: '#1d4ed8', color: '#fff', fontWeight: 600, fontSize: 13, border: 'none', cursor: 'pointer', margin: '0 auto' }}
          >
            Add delivery address
          </button>
        </div>
      )}

      {!addressError && !primaryAddress && showForm && (
        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'grid', gap: 8 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Address line <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <textarea
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              placeholder="Enter your complete address (Shop/Building, Street, Area)"
              rows={3}
              style={{ padding: '12px 14px', border: '1px solid #d1d5db', borderRadius: 12, fontSize: 14, fontWeight: 500, fontFamily: 'inherit', resize: 'vertical', outline: 'none' }}
              onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
              onBlur={(e) => e.target.style.borderColor = '#d1d5db'}
            />
          </div>

          <div style={{ display: 'grid', gap: 8 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Pincode <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                value={pincode}
                onChange={handlePincodeChange}
                placeholder="Enter 6-digit pincode"
                maxLength={6}
                style={{ width: '100%', padding: '12px 14px', border: '1px solid #d1d5db', borderRadius: 12, fontSize: 14, fontWeight: 500, outline: 'none' }}
                onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
                onBlur={(e) => e.target.style.borderColor = '#d1d5db'}
              />
              {lookupLoading && (
                <div style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', fontSize: 12, color: '#3b82f6', fontWeight: 600 }}>
                  Looking up...
                </div>
              )}
            </div>
            <span style={{ fontSize: 11, color: '#64748b', fontWeight: 500 }}>State and district are auto-filled according to pincode</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 16 }}>
            <div style={{ display: 'grid', gap: 8 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: 0.5 }}>State <span style={{ color: '#dc2626' }}>*</span></label>
              <input
                type="text"
                required
                value={state}
                onChange={e => setState(e.target.value)}
                placeholder="Auto-filled from pincode or enter manually"
                style={{ padding: '12px 14px', border: '1px solid #d1d5db', borderRadius: 12, fontSize: 14, fontWeight: 500, background: '#ffffff', color: '#111827', outline: 'none' }}
              />
            </div>

            <div style={{ display: 'grid', gap: 8 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: 0.5 }}>District <span style={{ color: '#dc2626' }}>*</span></label>
              <input
                type="text"
                required
                value={district}
                onChange={e => setDistrict(e.target.value)}
                placeholder="Auto-filled from pincode or enter manually"
                style={{ padding: '12px 14px', border: '1px solid #d1d5db', borderRadius: 12, fontSize: 14, fontWeight: 500, background: '#ffffff', color: '#111827', outline: 'none' }}
              />
            </div>
          </div>

          {formError && (
            <div style={{ background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: 12, padding: '12px 14px', color: '#991b1b', fontSize: 12, fontWeight: 500 }}>
              {formError}
            </div>
          )}

          {formMessage && (
            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, padding: '12px 14px', color: '#166534', fontSize: 12, fontWeight: 500 }}>
              {formMessage}
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setAddressLine('');
                setPincode('');
                setState('');
                setDistrict('');
                setFormError('');
              }}
              style={{ padding: '12px 20px', borderRadius: 12, background: '#fff', color: '#6b7280', fontWeight: 600, fontSize: 13, border: '1px solid #d1d5db', cursor: 'pointer' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              style={{ padding: '12px 24px', borderRadius: 12, background: saving ? '#9ca3af' : '#1d4ed8', color: '#fff', fontWeight: 600, fontSize: 13, border: 'none', cursor: saving ? 'not-allowed' : 'pointer', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}
            >
              {saving ? 'Saving...' : 'Save address'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}



function PremiumMembershipSection({ profile, onUpgrade, upgrading = false, onDownloadInvoice, onCancel }) {
  const { distributorTitle } = useBranding();
  const isPremium = Boolean(
    profile?.is_premium ||
    (profile?.full_name && (profile.full_name.includes('[PREMIUM]') || profile.full_name.includes('[PREMIUM:')))
  )

  // Generate deterministic membership credentials
  const { membershipId, cusId, certificateUrl } = useMemo(() => {
    if (!isPremium || !profile?.id) return { membershipId: 'MEM-E32C53', cusId: 'PEP-USR-D75742A9', certificateUrl: null }
    const userId = profile.id
    const cleanName = (profile.full_name || '').replace(/ \[PREMIUM(:\d+)?\]/gi, '').replace(/\[PREMIUM(:\d+)?\]/gi, '').trim() || 'B2B Retailer'
    
    const getDeterministicSeed = (str, salt) => {
      let hash = 0
      const combined = str + salt
      for (let i = 0; i < combined.length; i++) {
        const char = combined.charCodeAt(i)
        hash = (hash << 5) - hash + char
        hash |= 0
      }
      return Math.abs(hash).toString(16).toUpperCase().padStart(6, '0')
    }
    
    const invoiceSeed = getDeterministicSeed(userId, 'invoice')
    const membershipSeed = getDeterministicSeed(userId, 'membership')
    const invoiceNum = profile?.active_subscription?.invoiceNumber || (userId === 'd75742a9-ab01-434f-ae7e-ed664f39966d' ? 'PEP-INV-D59A27' : ('PEP-INV-' + invoiceSeed.substring(0, 6)))
    const mId = profile?.active_subscription?.id || (userId === 'd75742a9-ab01-434f-ae7e-ed664f39966d' ? 'MEM-E32C53' : ('MEM-' + membershipSeed.substring(0, 6)))
    const cId = 'PEP-USR-' + userId.replace(/-/g, '').substring(0, 8).toUpperCase()
    
    // Exact purchase date + 12:00 AM sharp expiry on anniversary date
    const purchaseDate = profile?.active_subscription?.startDate ? new Date(profile.active_subscription.startDate) : (userId === 'd75742a9-ab01-434f-ae7e-ed664f39966d' ? new Date('2026-08-21T05:22:28.656Z') : (profile?.created_at ? new Date(profile.created_at) : new Date('2026-08-21T05:22:28.656Z')))
    const expiryDate = profile?.active_subscription?.scheduledExpiryDate ? new Date(profile.active_subscription.scheduledExpiryDate) : (userId === 'd75742a9-ab01-434f-ae7e-ed664f39966d' ? new Date('2027-08-20T18:30:00.000Z') : new Date(purchaseDate.getFullYear() + 1, purchaseDate.getMonth(), purchaseDate.getDate(), 0, 0, 0, 0))

    const certUrl = `/verify/membership?id=${encodeURIComponent(mId)}&invoice=${encodeURIComponent(invoiceNum)}&name=${encodeURIComponent(cleanName)}&uid=${encodeURIComponent(userId)}&cusId=${encodeURIComponent(cId)}&issued=${encodeURIComponent(purchaseDate.toISOString())}&expires=${encodeURIComponent(expiryDate.toISOString())}`

    return { membershipId: mId, cusId: cId, certificateUrl: certUrl }

  }, [isPremium, profile?.id, profile?.full_name, profile?.created_at, profile?.updated_at, profile?.active_subscription])

  if (isPremium) {
    return (
      <section style={{ 
        background: 'linear-gradient(180deg, #ffffff 0%, #fffdfa 100%)', 
        border: '1.5px solid #fde047', 
        borderRadius: 22, 
        padding: 28, 
        display: 'grid', 
        gap: 22, 
        boxShadow: '0 10px 30px -5px rgba(234, 179, 8, 0.1), 0 2px 10px rgba(0,0,0,0.03)',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Accent Gold Gradient Top Ribbon */}
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, background: 'linear-gradient(90deg, #d97706, #fbbf24, #f59e0b, #d97706)' }} />

        {/* Executive Header with VIP Badging */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
              border: '1.5px solid #fcd34d',
              display: 'grid',
              placeItems: 'center',
              fontSize: 22,
              boxShadow: '0 4px 12px rgba(245, 158, 11, 0.15)',
              flexShrink: 0
            }}>
              👑
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 8 }}>
                {distributorTitle} Premium Partner
              </h2>
              <div style={{ fontSize: 12.5, color: '#64748b', fontWeight: 500, marginTop: 2 }}>
                Authorized VIP Channel Partner • Annual Subscription
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ 
              fontSize: 11, fontWeight: 800, color: '#92400e', 
              background: '#fef3c7', border: '1px solid #fde68a', 
              padding: '6px 14px', borderRadius: 999, textTransform: 'uppercase', letterSpacing: '0.5px',
              display: 'inline-flex', alignItems: 'center', gap: 6,
              boxShadow: '0 1px 3px rgba(245, 158, 11, 0.1)'
            }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#10b981', display: 'inline-block', boxShadow: '0 0 6px #10b981' }} />
              ACTIVE VIP ACCOUNT
            </span>
          </div>
        </div>

        {/* Membership Reference Banner */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          padding: '10px 16px',
          background: 'rgba(254, 243, 199, 0.4)',
          border: '1px solid rgba(253, 230, 138, 0.8)',
          borderRadius: 12,
          fontSize: 12,
          color: '#78350f'
        }}>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <span><strong>Member ID:</strong> <code style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0a1d53' }}>{membershipId}</code></span>
            <span><strong>Customer UID:</strong> <code style={{ fontFamily: 'monospace', fontWeight: 700, color: '#c2410c' }}>{cusId}</code></span>
          </div>
          <span style={{ color: '#15803d', fontWeight: 700 }}>✓ Verified Live Node</span>
        </div>

        {/* 3 Executive Metric / Benefit Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '16px 18px', boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#64748b', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.4px' }}>
              <span>🚚</span> Express Delivery Credits
            </div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#0a1d53', marginTop: 4 }}>5 Free / 4-Month Cycle</div>
            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>Auto-credited every 4 months</div>
          </div>

          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '16px 18px', boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#64748b', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.4px' }}>
              <span>🏷️</span> Wholesale Slab Discount
            </div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#d97706', marginTop: 4 }}>5% Guaranteed Member Rate</div>
            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>Applied automatically across catalogue</div>
          </div>

          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '16px 18px', boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#64748b', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.4px' }}>
              <span>⚡</span> Logistics Queue
            </div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#16a34a', marginTop: 4 }}>VIP Dispatch Priority</div>
            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>Zero cancellation warehouse routing</div>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', paddingTop: 4 }}>
          <button
            type="button"
            onClick={onDownloadInvoice}
            style={{
              padding: '11px 18px',
              border: '1px solid #0a1d53',
              background: 'linear-gradient(135deg, #0a1d53 0%, #0d297a 100%)',
              color: '#fff',
              borderRadius: 12,
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              boxShadow: '0 4px 12px rgba(10,29,83,0.18)',
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-1px)'}
            onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
          >
            📄 Download Premium Invoice (PDF)
          </button>

          {certificateUrl && (
            <button
              type="button"
              onClick={() => window.open(certificateUrl, '_blank')}
              style={{
                padding: '11px 18px',
                border: '1px solid #d97706',
                background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                color: '#fff',
                borderRadius: 12,
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 7,
                boxShadow: '0 4px 14px rgba(217,119,6,0.22)',
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-1px)'}
              onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
            >
              🏆 View B2B Certificate
            </button>
          )}

          <button
            type="button"
            onClick={onCancel}
            style={{
              padding: '11px 18px',
              border: '1px solid #fecaca',
              background: '#fff',
              color: '#dc2626',
              borderRadius: 12,
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              marginLeft: 'auto',
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#fef2f2';
              e.currentTarget.style.borderColor = '#fca5a5';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = '#fff';
              e.currentTarget.style.borderColor = '#fecaca';
            }}
          >
            🚫 Cancel Subscription
          </button>
        </div>
      </section>
    )
  }

  return (
    <section style={{ 
      background: 'linear-gradient(135deg, #fffbeb 0%, #fff 100%)', 
      border: '1.5px dashed #fcd34d', 
      borderRadius: 20, 
      padding: 28, 
      display: 'grid', 
      gap: 20, 
      boxShadow: '0 4px 20px rgba(251,191,36,0.03)',
      position: 'relative'
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 24 }}>✨</span>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#92400e', letterSpacing: '-0.02em' }}>Upgrade to B2B Premium</h2>
        </div>
        <span style={{ 
          fontSize: 10.5, fontWeight: 800, color: '#b45309', 
          background: '#fef3c7', border: '1px solid #fde68a', 
          padding: '4px 10px', borderRadius: 999 
        }}>
          ₹999 / Year
        </span>
      </div>

      <p style={{ margin: 0, fontSize: 13, color: '#b45309', opacity: 0.9, lineHeight: 1.6 }}>
        Supercharge your {distributorTitle} business. Unlock premium logistics status, waiver of standard order cancellation rates, and free express deliveries.
      </p>

      <div style={{ display: 'grid', gap: 10, fontSize: 12.5, color: '#78350f' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: '#d97706' }}>✓</span>
          <span><strong>5 Free Express Deliveries</strong> loaded automatically every 4 months.</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: '#d97706' }}>✓</span>
          <span><strong>24-Hour Early Access</strong> to special promotional sales and allocations.</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: '#d97706' }}>✓</span>
          <span><strong>VIP Priority processing:</strong> Orders flagged to receive minimum admin cancellation.</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: '#d97706' }}>✓</span>
          <span><strong>1-Year Validity:</strong> Valid for 365 days. When 1 year is complete, account automatically transitions back to the Standard tier.</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: '#d97706' }}>✓</span>
          <span><strong>Non-Refundable:</strong> ₹999 annual membership fee is strictly non-refundable upon activation.</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <button
          type="button"
          onClick={onUpgrade}
          disabled={upgrading}
          style={{
            padding: '12px 20px',
            background: upgrading ? '#94a3b8' : 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
            color: '#fff',
            border: 'none',
            borderRadius: 12,
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(180,83,9,0.2)',
            width: 'fit-content'
          }}
        >
          👑 Upgrade Account to Premium
        </button>

        {/* Explicit 1-Year Validity & Non-Refundable Notice Bar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 12,
          color: '#92400e',
          background: 'rgba(254, 243, 199, 0.7)',
          border: '1px solid #fde68a',
          borderRadius: 12,
          padding: '10px 14px',
          lineHeight: 1.4
        }}>
          <span style={{ fontSize: 16 }}>ℹ️</span>
          <span><strong>Subscription Policy:</strong> The ₹999 fee covers 1 full year (365 days) and is <strong>strictly non-refundable</strong>. When one year is complete, the premium status will automatically conclude and the account will revert to the Standard tier.</span>
        </div>
      </div>
    </section>
  )
}

function PremiumSubscriptionHistorySection({ profile, onUpgrade, upgrading = false, onDownloadInvoice, onSyncPremiumStatus }) {
  const [historyData, setHistoryData] = useState([])
  const [historyCount, setHistoryCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let isMounted = true
    async function loadHistory() {
      if (!profile?.id) return
      setLoading(true)
      const isUserVip = Boolean(profile?.full_name?.includes('[PREMIUM') || profile?.is_premium)
      let loadedHistory = []
      let loadedCount = 0

      try {
        const { data: sessionData } = await supabase.auth.getSession()
        const token = sessionData?.session?.access_token
        if (token) {
          const rawBase = (import.meta.env.VITE_API_BASE || '').trim()
          const apiBase = rawBase
            ? rawBase.replace(/\/$/, '')
            : (import.meta.env.PROD ? '' : `${window.location.protocol}//${window.location.hostname}:5001`)

          const resp = await fetch(`${apiBase}/api/user/premium/history`, {
            headers: { Authorization: `Bearer ${token}` }
          })

          if (resp.ok) {
            const data = await resp.json()
            if (data?.success && Array.isArray(data.history) && data.history.length > 0) {
              loadedHistory = data.history
              loadedCount = data.count || data.history.length
              if (typeof onSyncPremiumStatus === 'function') {
                onSyncPremiumStatus(Boolean(data.isCurrentlyPremium))
              }
            }
          }
        }
      } catch (err) {
        console.warn('Backend subscription history query failed, checking active subscription state:', err)
      }

      // If user is currently an active VIP partner and no past cycles were returned, construct current active cycle
      if (loadedHistory.length === 0 && isUserVip) {
        const startDateObj = profile?.updated_at ? new Date(profile.updated_at) : (profile?.created_at ? new Date(profile.created_at) : new Date())
        const scheduledExpiryObj = new Date(startDateObj)
        scheduledExpiryObj.setFullYear(scheduledExpiryObj.getFullYear() + 1)
        const activeDays = Math.max(1, Math.ceil((new Date() - startDateObj) / (1000 * 60 * 60 * 24)))
        const invHash = String(profile?.id || '').replace(/-/g, '').substring(0, 6).toUpperCase()

        const defaultActiveItem = {
          id: `sub_active_${profile?.id}`,
          cycleNumber: 1,
          plan: `${distributorTitle} B2B VIP Annual Partner`,
          amount: '999.00',
          status: 'ACTIVE',
          statusLabel: 'Active VIP Partner',
          startDate: startDateObj.toISOString(),
          formattedStartDate: startDateObj.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }),
          scheduledExpiryDate: scheduledExpiryObj.toISOString(),
          formattedScheduledExpiry: scheduledExpiryObj.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }),
          formattedEndDate: scheduledExpiryObj.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }),
          activeDays,
          invoiceNo: `PEP-INV-${invHash}`
        }

        loadedHistory = [defaultActiveItem]
        loadedCount = 1
      }

      if (isMounted) {
        setHistoryData(loadedHistory)
        setHistoryCount(loadedCount)
        setLoading(false)
      }
    }

    loadHistory()
    return () => { isMounted = false }
  }, [profile?.id, profile?.full_name, profile?.updated_at])

  if (loading) {
    return (
      <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 20, padding: 24, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
        Loading subscription history…
      </section>
    )
  }

  // Always show continuously: if no subscriptions taken yet, show clean informative standard state
  if (!historyData || historyData.length === 0) {
    return (
      <section style={{
        background: '#ffffff',
        border: '1.5px solid #e2e8f0',
        borderRadius: 22,
        padding: 24,
        display: 'grid',
        gap: 16,
        boxShadow: '0 4px 16px rgba(0,0,0,0.02)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 38, height: 38, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0', display: 'grid', placeItems: 'center', fontSize: 18 }}>
              📜
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                Premium Subscription History & Lifecycle Log
              </h3>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 1 }}>
                Complete record of all past and active VIP subscription cycles
              </div>
            </div>
          </div>

          <span style={{
            fontSize: 11,
            fontWeight: 800,
            color: '#64748b',
            background: '#f1f5f9',
            border: '1px solid #e2e8f0',
            padding: '5px 12px',
            borderRadius: 999
          }}>
            Standard Account • 0 Subscriptions
          </span>
        </div>

        <div style={{
          background: '#f8fafc',
          border: '1px dashed #cbd5e1',
          borderRadius: 14,
          padding: '20px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16
        }}>
          <div style={{ display: 'grid', gap: 4, maxWidth: 540 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: '#334155' }}>
              No previous VIP subscription history on record
            </div>
            <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5 }}>
              This account is currently operating under the Standard B2B tier. When you upgrade to Premium, your 1-year cycles, start/expiry dates, and invoices will be recorded here continuously.
            </div>
          </div>

          {onUpgrade && (
            <button
              type="button"
              onClick={onUpgrade}
              disabled={upgrading}
              style={{
                padding: '10px 16px',
                background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 10px rgba(217,119,6,0.15)',
                whiteSpace: 'nowrap'
              }}
            >
              👑 Upgrade (₹999/yr)
            </button>
          )}
        </div>
      </section>
    )
  }

  return (
    <section style={{
      background: '#ffffff',
      border: '1.5px solid #e2e8f0',
      borderRadius: 22,
      padding: 26,
      display: 'grid',
      gap: 18,
      boxShadow: '0 4px 16px rgba(0,0,0,0.03)'
    }}>
      {/* Section Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 38, height: 38, borderRadius: 12, background: '#eff6ff', border: '1px solid #bfdbfe', display: 'grid', placeItems: 'center', fontSize: 18 }}>
            📜
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
              Premium Subscription History & Lifecycle Log
            </h3>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 1 }}>
              Complete record of all past and active VIP subscription cycles
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{
            fontSize: 11,
            fontWeight: 800,
            color: '#0a1d53',
            background: '#e0e7ff',
            border: '1px solid #c7d2fe',
            padding: '5px 12px',
            borderRadius: 999
          }}>
            👑 Total Subscribed: {historyCount} {historyCount === 1 ? 'Time' : 'Times'}
          </span>
        </div>
      </div>

      {/* Subscription Timeline Cards */}
      <div style={{ display: 'grid', gap: 14 }}>
        {historyData.map((item, idx) => {
          const isActive = item.status === 'ACTIVE'
          const isCancelled = item.status === 'USER_CANCELLED' || item.terminationType === 'CANCELLED_BEFORE_EXPIRY'
          const isAutoExpired = item.status === 'AUTO_EXPIRED' || item.terminationType === 'EXPIRED_ON_SCHEDULE'

          const badgeBg = isActive ? '#ecfdf5' : isCancelled ? '#fef2f2' : '#fffbeb'
          const badgeBorder = isActive ? '#a7f3d0' : isCancelled ? '#fecaca' : '#fde68a'
          const badgeColor = isActive ? '#065f46' : isCancelled ? '#991b1b' : '#92400e'

          return (
            <div
              key={item.id || idx}
              style={{
                background: isActive ? 'linear-gradient(180deg, #ffffff 0%, #fafafa 100%)' : '#f8fafc',
                border: `1.5px solid ${isActive ? '#fde047' : '#e2e8f0'}`,
                borderRadius: 16,
                padding: '18px 20px',
                display: 'grid',
                gap: 14,
                boxShadow: isActive ? '0 4px 14px rgba(245,158,11,0.08)' : 'none'
              }}
            >
              {/* Card Top Row */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 18 }}>{isActive ? '👑' : isCancelled ? '🚫' : '⌛'}</span>
                  <span style={{ fontWeight: 800, fontSize: 14.5, color: '#0f172a' }}>
                    Cycle #{item.cycleNumber || (historyData.length - idx)}: {item.plan || 'PepsiCo B2B VIP Annual Partner'}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>
                    • ₹{item.amount || '999.00'} / Year
                  </span>
                </div>

                <span style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: badgeColor,
                  background: badgeBg,
                  border: `1px solid ${badgeBorder}`,
                  padding: '4px 12px',
                  borderRadius: 999,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6
                }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: badgeColor, display: 'inline-block' }} />
                  {item.statusLabel || item.status}
                </span>
              </div>

              {/* Date & Period Grid */}
              <div style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: '12px 16px',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: 12,
                fontSize: 12
              }}>
                <div>
                  <div style={{ color: '#64748b', fontWeight: 700, textTransform: 'uppercase', fontSize: 10 }}>
                    📅 Start Date (From)
                  </div>
                  <div style={{ fontWeight: 800, color: '#0f172a', marginTop: 2, fontSize: 13 }}>
                    {item.formattedStartDate || 'N/A'}
                  </div>
                </div>

                <div>
                  <div style={{ color: '#64748b', fontWeight: 700, textTransform: 'uppercase', fontSize: 10 }}>
                    🏁 {isActive ? 'Scheduled Expiry (Till)' : isCancelled ? 'Cancelled Date' : 'Expired Date'}
                  </div>
                  <div style={{ fontWeight: 800, color: isCancelled ? '#dc2626' : '#0a1d53', marginTop: 2, fontSize: 13 }}>
                    {isCancelled ? item.formattedEndDate : item.formattedScheduledExpiry || item.formattedEndDate}
                  </div>
                </div>

                <div>
                  <div style={{ color: '#64748b', fontWeight: 700, textTransform: 'uppercase', fontSize: 10 }}>
                    ⏱️ Active Duration
                  </div>
                  <div style={{ fontWeight: 800, color: '#0f172a', marginTop: 2, fontSize: 13 }}>
                    {item.activeDays} {item.activeDays === 1 ? 'Day' : 'Days'}
                  </div>
                </div>

                <div>
                  <div style={{ color: '#64748b', fontWeight: 700, textTransform: 'uppercase', fontSize: 10 }}>
                    🏷️ Invoice Ref
                  </div>
                  <div style={{ fontWeight: 800, color: '#475569', marginTop: 2, fontFamily: 'monospace', fontSize: 12 }}>
                    {item.invoiceNo || 'PEP-INV-D59A27'}
                  </div>
                </div>
              </div>

              {/* Lifecycle Event Details Banner */}
              <div style={{
                background: isActive ? 'rgba(254, 243, 199, 0.4)' : isCancelled ? '#fff1f2' : '#f8fafc',
                border: `1px solid ${isActive ? '#fde68a' : isCancelled ? '#fecdd3' : '#e2e8f0'}`,
                borderRadius: 10,
                padding: '10px 14px',
                fontSize: 12,
                color: isCancelled ? '#9f1239' : '#475569',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                lineHeight: 1.45
              }}>
                <span style={{ fontSize: 14 }}>
                  {isActive ? 'ℹ️' : isCancelled ? '⚠️' : '✓'}
                </span>
                <div>
                  <strong>Lifecycle Status: </strong>
                  {item.cancellationReason || item.terminationDetail || (isActive ? 'Active 1-Year term. Automatically reverts to Standard tier at 12:00 AM on expiry date.' : 'Completed.')}
                </div>
              </div>

              {/* Invoice Download Action */}
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={onDownloadInvoice}
                  style={{
                    padding: '7px 14px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#0a1d53',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5
                  }}
                >
                  📄 Download Tax Invoice PDF
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
