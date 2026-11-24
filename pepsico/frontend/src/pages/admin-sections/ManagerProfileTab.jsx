import React, { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useMediaQuery } from '../../lib/useMediaQuery'
import BankAccountSection from '../../components/BankAccountSection'
import { supabase } from '../../lib/supabaseClient'
import * as faceapi from '@vladmandic/face-api'
import { getPincodeDetails } from '../../lib/pincodeLookup'
import { useBranding } from '../../context/BrandingContext'

function mgr_getAverageBrightness(video) {
  const canvas = document.createElement('canvas');
  canvas.width = 50; canvas.height = 50;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 128;
  ctx.drawImage(video, 0, 0, 50, 50);
  const data = ctx.getImageData(0, 0, 50, 50).data;
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += 0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2];
  return sum / (50 * 50);
}

function mgr_getLaplacianVariance(video) {
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 500;
  ctx.drawImage(video, 0, 0, 64, 64);
  const data = ctx.getImageData(0, 0, 64, 64).data;
  const W = 64, H = 64;
  const gray = new Float32Array(W * H);
  for (let i = 0; i < data.length; i += 4) gray[i/4] = 0.299*data[i] + 0.587*data[i+1] + 0.114*data[i+2];
  let sum = 0, variance = 0;
  const lap = new Float32Array(W * H);
  for (let y = 1; y < H-1; y++) for (let x = 1; x < W-1; x++) {
    const idx = y*W+x;
    const v = gray[idx-W]+gray[idx-1]+gray[idx+1]+gray[idx+W]-4*gray[idx];
    lap[idx] = v; sum += v;
  }
  const mean = sum / ((W-2)*(H-2));
  for (let y = 1; y < H-1; y++) for (let x = 1; x < W-1; x++) { const d = lap[y*W+x]-mean; variance += d*d; }
  return variance / ((W-2)*(H-2));
}

const API_BASE = import.meta.env.VITE_API_BASE ? import.meta.env.VITE_API_BASE.replace(/\/$/, '') : (import.meta.env.PROD ? '' : 'http://localhost:5001')
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
const ALLOWED_PHOTO_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png'])
const ALLOWED_DOCUMENT_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'])

const REQUIRED_DOCUMENT_FALLBACK = [
  { document_type: 'aadhaar', document_name: 'Aadhaar Card' },
  { document_type: 'pan', document_name: 'PAN Card' },
  { document_type: 'bank_account_details', document_name: 'Bank Account Details' },
  { document_type: 'police_verification_certificate', document_name: 'Police Verification Certificate', optional: true },
  { document_type: 'passport', document_name: 'Passport', optional: true }
]

function toAbsoluteUrl(input) {
  const value = String(input || '').trim()
  if (!value) return null
  if (/^https?:\/\//i.test(value)) return value
  if (value.startsWith('/')) return `${API_BASE}${value}`
  return `${API_BASE}/${value}`
}

function safeFormatDate(dateStr, options, useTime = false) {
  if (!dateStr) return 'N/A'
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return 'N/A'
  try {
    if (useTime) {
      return d.toLocaleString(undefined, options)
    }
    return d.toLocaleDateString(undefined, options)
  } catch (err) {
    return 'N/A'
  }
}

function statusBadgeStyle(status) {
  const normalized = String(status || '').toLowerCase()
  if (normalized.includes('verified') || normalized.includes('approved') || normalized.includes('active')) {
    return { bg: '#e8f5e9', color: '#2e7d32', border: '#a5d6a7' }
  }
  if (normalized.includes('review') || normalized.includes('pending')) {
    return { bg: '#fff8e1', color: '#f57f17', border: '#ffe082' }
  }
  if (normalized.includes('rejected') || normalized.includes('inactive') || normalized.includes('failed')) {
    return { bg: '#ffebee', color: '#c62828', border: '#ef9a9a' }
  }
  return { bg: '#eceff1', color: '#37474f', border: '#b0bec5' }
}

function fileSizeLabel(value) {
  const size = Number(value || 0)
  if (!Number.isFinite(size) || size <= 0) return '-'
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(2)} MB`
  if (size >= 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${size} B`
}

function getProfileLockStorageKey(managerId) {
  const id = String(managerId || '').trim()
  if (!id) return null
  return `manager_profile_details_locked_${id}`
}

export default function ManagerProfileTab() {
  const { distributorUpper } = useBranding()
  const managerToken = localStorage.getItem('manager_token')
  const isCompactLayout = useMediaQuery('(max-width: 1024px)')
  const isMobile = useMediaQuery('(max-width: 640px)')

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState(null)

  const [managerMeta, setManagerMeta] = useState(null)
  const [profileMeta, setProfileMeta] = useState(null)
  const [profileDetailsLockedLocal, setProfileDetailsLockedLocal] = useState(false)
  const [requiredDocuments, setRequiredDocuments] = useState(REQUIRED_DOCUMENT_FALLBACK)
  const [documents, setDocuments] = useState([])

  // Custom added states for premium Salary & Notification Cards
  const [salaryHistory, setSalaryHistory] = useState([])
  const [loadingSalary, setLoadingSalary] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [loadingNotifications, setLoadingNotifications] = useState(false)

  const [photoUploading, setPhotoUploading] = useState(false)
  const [docUploadingType, setDocUploadingType] = useState('')
  const [emailVerificationSending, setEmailVerificationSending] = useState(false)
  const [passwordLinkSending, setPasswordLinkSending] = useState(false)
  const [pincodeLookupLoading, setPincodeLookupLoading] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraStarting, setCameraStarting] = useState(false)
  const [cameraMirror, setCameraMirror] = useState(true)
  const [isFaceDetected, setIsFaceDetected] = useState(false)
  const [faceFeedback, setFaceFeedback] = useState('Initializing...')
  const [currentFacingMode, setCurrentFacingMode] = useState(null)
  const [capturedBlob, setCapturedBlob] = useState(null)
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState(null)
  const detectionTimeoutRef = useRef(null)

  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const cameraStreamRef = useRef(null)

  const [form, setForm] = useState({
    full_name: '',
    personal_email: '',
    mobile_number: '',
    registered_email: '',
    address_line: '',
    pincode: '',
    state: '',
    district: ''
  })

  const documentMap = useMemo(() => {
    const map = new Map()
    for (const row of documents || []) {
      if (row?.document_type) {
        map.set(row.document_type, row)
      }
    }
    return map
  }, [documents])

  function stopCameraStream() {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop())
      cameraStreamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }

  useEffect(() => {
    return () => {
      stopCameraStream()
    }
  }, [])

  // Custom data loaders
  const loadSalaryHistory = async (managerId) => {
    if (!managerId) return
    setLoadingSalary(true)
    try {
      const { data, error } = await supabase
        .from('salaries')
        .select(`
          *,
          bank_accounts (bank_name, account_number, account_holder_name, ifsc_code)
        `)
        .eq('manager_id', managerId)
        .order('created_at', { ascending: false })
      if (!error && data) {
        setSalaryHistory(data)
      }
    } catch (err) {
      console.error('Failed to load salary history:', err)
    } finally {
      setLoadingSalary(false)
    }
  }

  const loadNotifications = async () => {
    setLoadingNotifications(true)
    try {
      const res = await fetch(`${API_BASE}/api/manager/notifications/recent`, {
        headers: { 'x-manager-token': managerToken }
      })
      if (res.ok) {
        const data = await res.json()
        setNotifications(Array.isArray(data) ? data : [])
      }
    } catch (err) {
      console.error('Failed to load notifications:', err)
    } finally {
      setLoadingNotifications(false)
    }
  }

  async function fetchProfile() {
    if (!managerToken) {
      setError('Manager session missing. Please log in again.')
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')

    try {
      const res = await fetch(`${API_BASE}/api/manager/profile`, {
        headers: { 'x-manager-token': managerToken }
      })
      const contentType = res.headers.get('content-type') || ''
      if (!contentType.includes('application/json')) {
        throw new Error('Server returned HTML instead of JSON. Please ensure your VITE_API_BASE environment variable in Vercel is set to the correct backend deployment URL.')
      }
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to load manager profile')
      }

      const manager = payload.manager || {}
      const profile = payload.profile || {}

      const lockStorageKey = getProfileLockStorageKey(manager.id)
      const lockedFromStorage = lockStorageKey ? localStorage.getItem(lockStorageKey) === '1' : false
      const lockedFromApi = Boolean(profile?.profile_details_locked)
      const effectiveLocked = lockedFromApi || lockedFromStorage

      if (lockStorageKey && effectiveLocked) {
        localStorage.setItem(lockStorageKey, '1')
      }

      setManagerMeta(manager)
      setProfileMeta(profile)
      setProfileDetailsLockedLocal(effectiveLocked)
      setRequiredDocuments(Array.isArray(payload.required_documents) && payload.required_documents.length > 0
        ? payload.required_documents
        : REQUIRED_DOCUMENT_FALLBACK)
      setDocuments(Array.isArray(payload.documents) ? payload.documents : [])

      setForm({
        full_name: profile.full_name || manager.full_name || '',
        personal_email: profile.personal_email || '',
        mobile_number: profile.mobile_number || manager.mobile_number || '',
        registered_email: profile.registered_email || manager.registered_email || '',
        address_line: profile.address_line || '',
        pincode: profile.pincode || '',
        state: profile.state || '',
        district: profile.district || ''
      })

      // Trigger secondary fetches
      loadSalaryHistory(manager.id)
      loadNotifications()
    } catch (err) {
      setError(err.message || 'Failed to load manager profile')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchProfile()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [managerToken])

  async function handleSaveProfile(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    setMessage(null)

    try {
      if (!personalEmailVerified) {
        throw new Error('Please verify personal email first. Save is available after verification.')
      }
      if (!form.full_name.trim()) {
        throw new Error('Full name is required')
      }
      if (!form.personal_email.trim()) {
        throw new Error('Personal email is required')
      }
      if (!form.mobile_number.trim()) {
        throw new Error('Mobile number is required')
      }
      if (!/^\d{6}$/.test(String(form.pincode || '').trim())) {
        throw new Error('Pincode must be 6 digits')
      }

      const shouldLockProfileDetails = personalEmailVerified && !profileDetailsLocked
      const res = await fetch(`${API_BASE}/api/manager/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-manager-token': managerToken
        },
        body: JSON.stringify({
          full_name: form.full_name.trim(),
          personal_email: form.personal_email.trim().toLowerCase(),
          mobile_number: form.mobile_number.trim(),
          address_line: form.address_line.trim(),
          pincode: form.pincode.trim(),
          state: form.state.trim(),
          district: form.district.trim(),
          lock_profile_details: shouldLockProfileDetails
        })
      })

      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to save profile')
      }

      const nowLocked = Boolean(payload?.profile_details_locked)
      if (nowLocked) {
        const lockStorageKey = getProfileLockStorageKey(managerMeta?.id)
        if (lockStorageKey) {
          localStorage.setItem(lockStorageKey, '1')
        }
        setProfileDetailsLockedLocal(true)
      }

      setMessage({
        type: 'success',
        text: nowLocked
          ? 'Profile saved. Details are now locked. Only mobile number can be changed.'
          : 'Profile saved successfully.'
      })
      await fetchProfile()
    } catch (err) {
      setError(err.message || 'Failed to save profile')
    } finally {
      setSaving(false)
    }
  }

  async function uploadPhotoFile(selectedFile, source) {
    if (!selectedFile) return

    setError('')
    setMessage(null)

    if (!ALLOWED_PHOTO_MIME_TYPES.has(selectedFile.type)) {
      setError('Only JPG and PNG files are allowed for profile photos.')
      return
    }

    if (selectedFile.size > MAX_UPLOAD_BYTES) {
      setError('Profile photo must be 5MB or smaller.')
      return false
    }

    setPhotoUploading(true)

    try {
      const formData = new FormData()
      formData.append('photo', selectedFile)
      formData.append('source', source)

      const res = await fetch(`${API_BASE}/api/manager/profile-photo`, {
        method: 'POST',
        headers: {
          'x-manager-token': managerToken
        },
        body: formData
      })

      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to upload profile photo')
      }

      setMessage({ type: 'success', text: 'Profile photo updated successfully.' })
      await fetchProfile()
      return true
    } catch (err) {
      setError(err.message || 'Failed to upload profile photo')
      return false
    } finally {
      setPhotoUploading(false)
    }
  }

  function stopCameraStream() {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop())
      cameraStreamRef.current = null
    }
    if (videoRef.current) videoRef.current.srcObject = null
    if (detectionTimeoutRef.current) {
      clearTimeout(detectionTimeoutRef.current)
      detectionTimeoutRef.current = null
    }
    setIsFaceDetected(false)
  }

  const detectFaceLoop = async () => {
    if (!videoRef.current || !cameraStreamRef.current || videoRef.current.readyState < 2) {
      if (cameraStreamRef.current) detectionTimeoutRef.current = setTimeout(detectFaceLoop, 250);
      return;
    }
    try {
      const detections = await faceapi.detectAllFaces(
        videoRef.current,
        new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 })
      ).withFaceLandmarks();
      if (detections.length === 0) {
        setFaceFeedback('No face detected. Please look into the camera.'); setIsFaceDetected(false);
      } else if (detections.length > 1) {
        setFaceFeedback('Multiple faces detected. Only one face should be present.'); setIsFaceDetected(false);
      } else {
        const box = detections[0].detection.box;
        const score = detections[0].detection.score;
        const vw = videoRef.current.videoWidth, vh = videoRef.current.videoHeight;
        const cx = box.x + box.width/2, cy = box.y + box.height/2;
        const isCenteredX = Math.abs(cx - vw/2) < vw*0.18;
        const isCenteredY = Math.abs(cy - vh/2) < vh*0.18;
        const isGoodSize = box.width > vw*0.18 && box.width < vw*0.70;
        if (!isGoodSize) {
          setFaceFeedback(box.width < vw*0.18 ? 'Face is too far. Please move closer.' : 'Face is too close. Please move back.');
          setIsFaceDetected(false);
        } else if (!isCenteredX || !isCenteredY) {
          setFaceFeedback('Please center your face inside the guide.'); setIsFaceDetected(false);
        } else if (score < 0.75) {
          setFaceFeedback('⚠️ Please remove masks, sunglasses, or face coverings.'); setIsFaceDetected(false);
        } else {
          const brightness = mgr_getAverageBrightness(videoRef.current);
          if (brightness < 60) { setFaceFeedback('Lighting too low. Move to a brighter area.'); setIsFaceDetected(false); }
          else if (brightness > 230) { setFaceFeedback('Lighting too bright. Avoid direct light sources.'); setIsFaceDetected(false); }
          else {
            const variance = mgr_getLaplacianVariance(videoRef.current);
            if (variance < 2.0) { setFaceFeedback('Image is blurry. Please hold steady.'); setIsFaceDetected(false); }
            else { 
              setFaceFeedback('✅ Face detected! Capturing...'); 
              setIsFaceDetected(true); 
              autoCapturePhoto();
            }
          }
        }
      }
    } catch (e) { console.warn('Face detection error:', e); }
    if (cameraStreamRef.current) detectionTimeoutRef.current = setTimeout(detectFaceLoop, 250);
  };

  async function startCameraWithMode(modeToUse) {
    setError('')
    setMessage(null)
    setFaceFeedback('Loading face detection models...')
    setIsFaceDetected(false)
    setCameraMirror(modeToUse === 'user')
    if (!navigator?.mediaDevices?.getUserMedia) {
      setError('Live camera is not supported on this device/browser.')
      return
    }
    setCameraOpen(true)
    setCameraStarting(true)
    stopCameraStream()
    try {
      const MODEL_PATH = '/models/face-api'
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_PATH),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_PATH)
      ]);
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: modeToUse }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false
        });
      } catch (err) {
        const fallbackMode = modeToUse === 'user' ? 'environment' : 'user';
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: fallbackMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false
          });
          setCurrentFacingMode(fallbackMode);
          setCameraMirror(fallbackMode === 'user');
        } catch (fe) {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
      }
      cameraStreamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.onloadedmetadata = () => {
          videoRef.current.play().then(() => {
            setCameraStarting(false)
            detectFaceLoop()
          }).catch(() => setCameraStarting(false))
        }
      } else {
        setCameraStarting(false)
      }
    } catch (err) {
      const text = String(err?.message || '')
      if (text.toLowerCase().includes('permission') || text.toLowerCase().includes('notallowed')) {
        setError('Camera access denied. Please allow camera permission and try again.')
      } else {
        setError('Unable to start live camera. Please check camera settings and retry.')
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
    if (!currentFacingMode) setCurrentFacingMode(initialMode);
    await startCameraWithMode(initialMode);
  }

  async function switchCamera() {
    setCapturedBlob(null)
    setCapturedPhotoUrl(null)
    const nextMode = currentFacingMode === 'user' ? 'environment' : 'user';
    setCurrentFacingMode(nextMode);
    setCameraMirror(nextMode === 'user');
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
    if (photoUploading || capturedBlob) return

    const video = videoRef.current
    const canvas = canvasRef.current

    if (!video || !canvas) return

    const width = Number(video.videoWidth || 0)
    const height = Number(video.videoHeight || 0)
    if (width <= 0 || height <= 0) return

    canvas.width = width
    canvas.height = height

    const context = canvas.getContext('2d')
    if (!context) return

    if (cameraMirror) {
      context.save()
      context.translate(width, 0)
      context.scale(-1, 1)
      context.drawImage(video, 0, 0, width, height)
      context.restore()
    } else {
      context.drawImage(video, 0, 0, width, height)
    }

    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', 0.92)
    })

    if (!blob) return

    setCapturedBlob(blob)
    const url = URL.createObjectURL(blob)
    setCapturedPhotoUrl(url)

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

    const liveFile = new File([capturedBlob], `manager-live-photo-${Date.now()}.jpg`, {
      type: 'image/jpeg'
    })

    const success = await uploadPhotoFile(liveFile, 'camera')
    if (success) {
      closeLiveCamera()
    }
  }

  async function handleDocumentUpload(event, documentType) {
    const selectedFile = event?.target?.files?.[0]
    event.target.value = ''
    if (!selectedFile) return

    setError('')
    setMessage(null)

    if (!ALLOWED_DOCUMENT_MIME_TYPES.has(selectedFile.type)) {
      setError('Only PDF, JPG, and PNG files are allowed for documents.')
      return
    }

    if (selectedFile.size > MAX_UPLOAD_BYTES) {
      setError('Document size must be 5MB or smaller.')
      return
    }

    setDocUploadingType(documentType)

    try {
      const formData = new FormData()
      formData.append('document', selectedFile)

      const res = await fetch(`${API_BASE}/api/manager/verification-documents/${documentType}`, {
        method: 'POST',
        headers: {
          'x-manager-token': managerToken
        },
        body: formData
      })

      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to upload document')
      }

      setDocuments(Array.isArray(payload.documents) ? payload.documents : [])
      setProfileMeta((prev) => prev ? {
        ...prev,
        profile_verification_status: payload.verification_status || prev.profile_verification_status
      } : prev)

      setMessage({ type: 'success', text: payload.message || 'Document uploaded successfully.' })
    } catch (err) {
      setError(err.message || 'Failed to upload document')
    } finally {
      setDocUploadingType('')
    }
  }

  async function handleSendEmailVerification() {
    const candidateEmail = String(form.personal_email || '').trim().toLowerCase()
    if (!candidateEmail) {
      setError('Please add a personal email address before requesting verification.')
      return
    }

    setEmailVerificationSending(true)
    setError('')
    setMessage(null)

    try {
      const res = await fetch(`${API_BASE}/api/manager/personal-email/send-verification`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-manager-token': managerToken
        },
        body: JSON.stringify({ personal_email: candidateEmail })
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to send verification email')
      }

      setMessage({ type: 'success', text: payload.message || 'Verification email sent.' })
      await fetchProfile()
    } catch (err) {
      setError(err.message || 'Failed to send verification email')
    } finally {
      setEmailVerificationSending(false)
    }
  }

  async function handleSendPasswordLink() {
    setPasswordLinkSending(true)
    setError('')
    setMessage(null)

    try {
      const res = await fetch(`${API_BASE}/api/manager/password-reset/request-auth`, {
        method: 'POST',
        headers: {
          'x-manager-token': managerToken
        }
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to send password reset link')
      }

      setMessage({ type: 'success', text: payload.message || 'Password reset link sent.' })
    } catch (err) {
      setError(err.message || 'Failed to send password reset link')
    } finally {
      setPasswordLinkSending(false)
    }
  }

  async function lookupPincode() {
    const code = String(form.pincode || '').trim()
    if (!/^\d{6}$/.test(code)) return

    setPincodeLookupLoading(true)
    setError('')

    try {
      const details = await getPincodeDetails(code)
      if (!details || (!details.state && !details.district)) {
        throw new Error('Unable to auto-fetch state and district for this pincode.')
      }

      setForm((prev) => ({
        ...prev,
        state: details.state || prev.state,
        district: details.district || prev.district
      }))
    } catch (err) {
      setError(err.message || 'Pincode lookup failed')
    } finally {
      setPincodeLookupLoading(false)
    }
  }

  const latestPaidSalary = useMemo(() => {
    return salaryHistory.find(s => s.payment_status === 'paid')
  }, [salaryHistory])

  const downloadSalarySlip = (payout) => {
    const printWindow = window.open('', '_blank')
    printWindow.document.write(`
      <html>
        <head>
          <title>Salary Slip - ${managerDisplayName}</title>
          <style>
            body { font-family: sans-serif; padding: 40px; color: #333; line-height: 1.6; }
            .header { border-bottom: 2px solid #1e3a8a; padding-bottom: 20px; margin-bottom: 30px; }
            .title { font-size: 24px; font-weight: bold; color: #1e3a8a; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 30px; }
            .table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
            .table th, .table td { padding: 12px; border: 1px solid #ddd; text-align: left; }
            .table th { background-color: #f8fafc; }
            .total { font-size: 18px; font-weight: bold; color: #059669; }
            .footer { border-top: 1px solid #ddd; padding-top: 20px; font-size: 12px; color: #666; text-align: center; margin-top: 50px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="title">${distributorUpper}</div>
            <div style="font-size: 14px; color: #666; margin-top: 4px;">Manager Salary Payout Slip</div>
          </div>
          <div class="grid">
            <div>
              <strong>Employee Name:</strong> ${managerDisplayName}<br>
              <strong>Employee ID:</strong> ${employeeId}<br>
              <strong>Email:</strong> ${managerMeta?.email || 'N/A'}
            </div>
            <div>
              <strong>Pay Period:</strong> ${payout.pay_period_start} to ${payout.pay_period_end}<br>
              <strong>Payout Date:</strong> ${payout.payment_date ? safeFormatDate(payout.payment_date) : 'N/A'}<br>
              <strong>Status:</strong> Paid
            </div>
          </div>
          <table class="table">
            <thead>
              <tr>
                <th>Description</th>
                <th>Amount (INR)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Base Salary</td>
                <td>₹${(payout.base_salary || 0).toLocaleString()}</td>
              </tr>
              <tr>
                <td>Incentives</td>
                <td style="color: #059669;">+ ₹${(payout.incentives || 0).toLocaleString()}</td>
              </tr>
              <tr>
                <td>Deductions</td>
                <td style="color: #c62828;">- ₹${(payout.deductions || 0).toLocaleString()}</td>
              </tr>
              <tr class="total">
                <td>Net Paid Amount</td>
                <td>₹${(payout.net_salary || 0).toLocaleString()}</td>
              </tr>
            </tbody>
          </table>
          <div style="margin-top: 20px; font-size: 13px;">
            <strong>Bank Destination:</strong> ${payout.bank_accounts?.bank_name || 'N/A'} (Acc: ${payout.bank_accounts?.account_number ? 'X'.repeat(Math.max(0, payout.bank_accounts.account_number.length - 4)) + payout.bank_accounts.account_number.slice(-4) : 'N/A'})
          </div>
          <div class="footer">
            This is an electronically generated document and does not require a physical signature.
          </div>
          <script>
            window.onload = function() { window.print(); setTimeout(function() { window.close(); }, 500); }
          </script>
        </body>
      </html>
    `)
    printWindow.document.close()
  }

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
        <div style={{ fontSize: 28, marginBottom: 10 }}>⏳</div>
        <div>Loading manager profile dashboard...</div>
      </div>
    )
  }

  const accountStatus = managerMeta?.account_status || 'inactive'
  const accountIsActive = accountStatus === 'active'
  const verificationStatus = profileMeta?.profile_verification_status || 'Pending Verification'
  const verificationStyle = statusBadgeStyle(verificationStatus)
  const accountStyle = statusBadgeStyle(accountIsActive ? 'Verified' : 'Rejected')
  const profilePhotoUrl = toAbsoluteUrl(profileMeta?.profile_photo_url)
  const verifiedPersonalEmail = String(profileMeta?.personal_email || '').trim().toLowerCase()
  const personalEmailVerified = Boolean(profileMeta?.personal_email_verified) && Boolean(verifiedPersonalEmail)
  const profileDetailsLocked = Boolean(profileMeta?.profile_details_locked) || profileDetailsLockedLocal
  const personalEmailLocked = personalEmailVerified
  const personalEmailNeedsVerification = !personalEmailLocked
  const personalEmailAvatarUrl = personalEmailVerified
    ? `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(verifiedPersonalEmail)}&radius=22`
    : null
  const displayedProfilePhotoUrl = profilePhotoUrl || personalEmailAvatarUrl
  const managerDisplayName = String(managerMeta?.full_name || managerMeta?.name || 'Manager').trim() || 'Manager'

  // Employee ID formatted representation
  const employeeId = managerMeta?.id ? `EMP-${managerMeta.id.slice(0, 8).toUpperCase()}` : 'EMP-PENDING'
  const memberSince = safeFormatDate(managerMeta?.created_at, { year: 'numeric', month: 'long', day: 'numeric' })

  const labelStyle = { fontSize: '0.725rem', color: '#64748b', fontWeight: '700', letterSpacing: '0.5px', textTransform: 'uppercase' }
  const inputBaseStyle = {
    width: '100%',
    marginTop: 6,
    padding: '10px 12px',
    borderRadius: 10,
    border: '1.5px solid #e2e8f0',
    fontSize: 14,
    background: '#ffffff',
    color: '#0f172a',
    transition: 'border-color 0.2s',
    outline: 'none'
  }
  const lockedInputStyle = {
    ...inputBaseStyle,
    background: '#f8fafc',
    color: '#64748b',
    cursor: 'not-allowed',
    border: '1.5px dashed #cbd5e1'
  }
  const lockPillStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    padding: '2px 8px',
    borderRadius: 999,
    border: '1.5px solid #cbd5e1',
    background: '#f8fafc',
    color: '#64748b',
    fontSize: 10,
    fontWeight: '700'
  }
  const documentIconByType = {
    aadhaar: '🆔',
    pan: '💳',
    bank_account_details: '🏦',
    police_verification_certificate: '👮',
    passport: '🌍'
  }

  return (
    <div style={{ display: 'grid', gap: 20, fontFamily: 'sans-serif' }}>
      {/* ── 1. Profile Header & Summary ── */}
      <div style={{
        background: '#ffffff',
        border: '1.5px solid #e2e8f0',
        borderRadius: 20,
        padding: isCompactLayout ? '20px 16px' : '28px 32px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 20,
        flexWrap: 'wrap',
        position: 'relative',
        overflow: 'hidden',
        boxShadow: '0 4px 18px rgba(15, 23, 42, 0.03)'
      }}>
        {/* Subtle decorative shapes */}
        <div style={{ position: 'absolute', top: -50, right: -50, width: 150, height: 150, borderRadius: '50%', background: 'rgba(37, 99, 235, 0.02)' }} />
        <div style={{ position: 'absolute', bottom: -30, left: '20%', width: 80, height: 80, borderRadius: '50%', background: 'rgba(37, 99, 235, 0.015)' }} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap', flex: 1, minWidth: 260 }}>
          {/* Main Display Photo */}
          <div style={{
            width: 100,
            height: 100,
            borderRadius: '50%',
            border: '4px solid #f1f5f9',
            overflow: 'hidden',
            background: '#f8fafc',
            position: 'relative',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.05)'
          }}>
            {displayedProfilePhotoUrl ? (
              <img src={displayedProfilePhotoUrl} alt={managerDisplayName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', color: '#64748b', fontSize: 32, fontWeight: 700 }}>
                {managerDisplayName.slice(0, 1).toUpperCase()}
              </div>
            )}
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: isCompactLayout ? 24 : 30, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.5px' }}>
                {managerDisplayName}
              </h2>
              <span style={{
                background: '#eff6ff',
                color: '#2563eb',
                border: '1px solid #bfdbfe',
                padding: '3px 10px',
                borderRadius: 99,
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase'
              }}>
                👔 Manager
              </span>
            </div>
            <div style={{ fontSize: 13, color: '#64748b', marginTop: 4, fontFamily: 'monospace' }}>{employeeId}</div>
            
            {/* Verification & Account Badges */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
              <span style={{
                padding: '4px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700,
                background: accountIsActive ? '#e8f5e9' : '#ffebee',
                color: accountIsActive ? '#2e7d32' : '#c62828',
                border: `1.5px solid ${accountIsActive ? '#a5d6a7' : '#ef9a9a'}`
              }}>
                🟢 {accountIsActive ? 'Active Account' : 'Inactive'}
              </span>
              <span style={{
                padding: '4px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700,
                background: verificationStatus === 'Verified' ? '#e8f5e9' : '#fff8e1',
                color: verificationStatus === 'Verified' ? '#2e7d32' : '#b45309',
                border: `1.5px solid ${verificationStatus === 'Verified' ? '#a5d6a7' : '#fde68a'}`
              }}>
                🛡️ {verificationStatus === 'Verified' ? 'Identity Verified' : 'Pending Verification'}
              </span>
              {personalEmailVerified && (
                <span style={{
                  padding: '4px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700,
                  background: '#eff6ff',
                  color: '#1d4ed8',
                  border: '1.5px solid #bfdbfe'
                }}>
                  📧 Email Verified
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Member since display panel */}
        <div style={{
          minWidth: isMobile ? '100%' : 200,
          border: '1px solid #e2e8f0',
          borderRadius: 14,
          background: '#f8fafc',
          padding: '12px 16px'
        }}>
          <div style={{ fontSize: 10, color: '#64748b', letterSpacing: '0.8px', fontWeight: 700, textTransform: 'uppercase' }}>Member Since</div>
          <div style={{ marginTop: 4, fontSize: 14, fontWeight: 700, color: '#0f172a' }}>{memberSince}</div>
          <div style={{ marginTop: 8, fontSize: 10, color: '#64748b', letterSpacing: '0.8px', fontWeight: 700, textTransform: 'uppercase' }}>Account Security</div>
          <div style={{ marginTop: 4, fontSize: 12, fontWeight: 700, color: personalEmailVerified ? '#16a34a' : '#d97706' }}>
            {personalEmailVerified ? '🟢 Strong / Verified' : '🟡 Action Needed'}
          </div>
        </div>
      </div>

      {/* Banner info warnings */}
      {!accountIsActive && (
        <div style={{
          background: '#fff7ed', border: '1.5px solid #fed7aa', borderRadius: 14,
          padding: '14px 18px', color: '#c2410c', fontSize: 13, fontWeight: 600,
          display: 'flex', alignItems: 'center', gap: 10
        }}>
          <span>⚠️</span>
          <span>Your manager account is inactive. Some dashboard sections are restricted until reactivated by the Admin.</span>
        </div>
      )}

      {error && (
        <div style={{
          background: '#fef2f2', border: '1.5px solid #fecaca', color: '#b91c1c',
          borderRadius: 14, padding: '14px 18px', fontSize: 13, fontWeight: 600
        }}>
          {error}
        </div>
      )}

      {message && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            background: message.type === 'success' ? '#f0fdf4' : '#fef2f2',
            border: `1.5px solid ${message.type === 'success' ? '#bbf7d0' : '#fecaca'}`,
            color: message.type === 'success' ? '#15803d' : '#b91c1c',
            borderRadius: 14,
            padding: '14px 18px',
            fontSize: 13,
            fontWeight: 600
          }}
        >
          {message.text}
        </motion.div>
      )}

      {/* ── 2. Grid Sections ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isCompactLayout ? '1fr' : '320px minmax(0, 1fr)',
        gap: 20,
        alignItems: 'start'
      }}>
        {/* LEFT COLUMN */}
        <div style={{ display: 'grid', gap: 20 }}>
          {/* Side Profile Card */}
          <div style={{
            background: '#ffffff',
            border: '1.5px solid #f1f5f9',
            borderRadius: 16,
            padding: 24,
            boxShadow: '0 4px 18px rgba(15, 23, 42, 0.03)',
            textAlign: 'center'
          }}>
            <div style={{
              width: 120,
              height: 120,
              borderRadius: '50%',
              margin: '0 auto',
              border: '4px solid #f1f5f9',
              overflow: 'hidden',
              position: 'relative',
              background: '#f8fafc'
            }}>
              {displayedProfilePhotoUrl ? (
                <img src={displayedProfilePhotoUrl} alt="Manager Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', color: '#cbd5e1', fontSize: 36, fontWeight: 800 }}>
                  {managerDisplayName.slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>

            <h3 style={{ margin: '14px 0 2px 0', fontSize: 18, fontWeight: 800, color: '#0f172a' }}>{managerDisplayName}</h3>
            <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Employee Profile</div>

            <div style={{
              borderTop: '1px solid #f1f5f9',
              marginTop: 18,
              paddingTop: 18,
              display: 'grid',
              gap: 12
            }}>
              <button
                type="button"
                onClick={openLiveCamera}
                disabled={cameraStarting || photoUploading}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  width: '100%',
                  padding: '11px 14px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: (cameraStarting || photoUploading) ? 'not-allowed' : 'pointer',
                  opacity: (cameraStarting || photoUploading) ? 0.7 : 1,
                  boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)',
                  transition: 'transform 0.15s'
                }}
              >
                📸 Capture Live Photo
              </button>
              
              <div style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.5 }}>
                Use live camera capture to refresh your confirmation badge profile avatar.
              </div>
            </div>
          </div>

          {/* Security Card */}
          <div style={{
            background: '#ffffff',
            border: '1.5px solid #f1f5f9',
            borderRadius: 16,
            padding: 24,
            boxShadow: '0 4px 18px rgba(15, 23, 42, 0.03)'
          }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: 15, fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
              🛡️ Account Security
            </h3>
            
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                <span style={{ color: '#64748b' }}>Security Level:</span>
                <span style={{ fontWeight: 700, color: personalEmailVerified ? '#10b981' : '#f59e0b' }}>
                  {personalEmailVerified ? 'High' : 'Medium'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                <span style={{ color: '#64748b' }}>Last Checked:</span>
                <span style={{ fontWeight: 600, color: '#475569' }}>Today</span>
              </div>

              <button
                type="button"
                onClick={handleSendPasswordLink}
                disabled={passwordLinkSending}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 10,
                  border: '1.5px solid #e2e8f0',
                  background: '#f8fafc',
                  color: '#1e293b',
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: passwordLinkSending ? 'not-allowed' : 'pointer',
                  opacity: passwordLinkSending ? 0.7 : 1,
                  textAlign: 'center',
                  marginTop: 6,
                  transition: 'all 0.2s'
                }}
                onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                onMouseLeave={e => e.currentTarget.style.background = '#f8fafc'}
              >
                {passwordLinkSending ? 'Sending Link...' : 'Change Password'}
              </button>
            </div>
          </div>

          {/* Salary Panel */}
          <div style={{
            background: '#ffffff',
            border: '1.5px solid #f1f5f9',
            borderRadius: 16,
            padding: 24,
            boxShadow: '0 4px 18px rgba(15, 23, 42, 0.03)'
          }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: 15, fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
              💸 Salary &amp; Payouts
            </h3>

            <div style={{ display: 'grid', gap: 12 }}>
              {/* Current Salary Status */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                <span style={{ color: '#64748b' }}>Salary Status:</span>
                <span style={{
                  padding: '2px 8px', borderRadius: 4, fontSize: 10, fontWeight: 700,
                  background: (profileMeta?.base_salary || managerMeta?.base_salary) ? '#e8f5e9' : '#fff8e1',
                  color: (profileMeta?.base_salary || managerMeta?.base_salary) ? '#2e7d32' : '#f57f17',
                  border: `1px solid ${(profileMeta?.base_salary || managerMeta?.base_salary) ? '#a5d6a7' : '#ffe082'}`
                }}>
                  {(profileMeta?.base_salary || managerMeta?.base_salary) ? 'ACTIVE' : 'PENDING CONFIG'}
                </span>
              </div>

              {/* Base Rate */}
              <div style={{ background: '#f8fafc', padding: 12, borderRadius: 10, border: '1px solid #f1f5f9' }}>
                <div style={{ fontSize: 10, color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>BASE SALARY RATE</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#059669', marginTop: 4 }}>
                  ₹{(profileMeta?.base_salary || managerMeta?.base_salary || 0).toLocaleString()}/month
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                <span style={{ color: '#64748b' }}>Pay Schedule:</span>
                <span style={{ fontWeight: 700, color: '#475569', textTransform: 'capitalize' }}>
                  {profileMeta?.payroll_schedule || managerMeta?.payroll_schedule || 'monthly'}
                </span>
              </div>

              {/* Latest Salary Payment */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontSize: 12, borderTop: '1px solid #f1f5f9', paddingTop: 10 }}>
                <span style={{ color: '#64748b' }}>Latest Payment:</span>
                <span style={{ fontWeight: 700, color: '#1e293b', textAlign: 'right' }}>
                  {latestPaidSalary ? `₹${latestPaidSalary.net_salary?.toLocaleString()}` : 'No payments yet'}
                </span>
              </div>

              {/* Current Pay Period */}
              {latestPaidSalary && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontSize: 11 }}>
                  <span style={{ color: '#64748b' }}>Pay Period:</span>
                  <span style={{ fontWeight: 600, color: '#475569', textAlign: 'right' }}>
                    {latestPaidSalary.pay_period_start} to {latestPaidSalary.pay_period_end}
                  </span>
                </div>
              )}

              {/* Download slip button */}
              {latestPaidSalary && (
                <button
                  type="button"
                  onClick={() => downloadSalarySlip(latestPaidSalary)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 8,
                    border: '1.5px solid #059669',
                    background: '#f0fdf4',
                    color: '#059669',
                    fontWeight: 700,
                    fontSize: 12,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    marginTop: 4,
                    transition: 'all 0.15s'
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = '#dcfce7'}
                  onMouseLeave={e => e.currentTarget.style.background = '#f0fdf4'}
                >
                  📥 Download Latest Slip
                </button>
              )}

              <div style={{ borderTop: '1px solid #f1f5f9', marginTop: 8, paddingTop: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 8 }}>Salary Payout History</div>
                {loadingSalary ? (
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>Loading payouts...</div>
                ) : salaryHistory.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#94a3b8', fontStyle: 'italic' }}>No payout cycles found.</div>
                ) : (
                  <div style={{ display: 'grid', gap: 8, maxHeight: 150, overflowY: 'auto', paddingRight: 4 }}>
                    {salaryHistory.slice(0, 3).map((item) => {
                      const statStyle = statusBadgeStyle(item.payment_status)
                      return (
                        <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px', background: '#f8fafc', borderRadius: 6, fontSize: 11 }}>
                          <div>
                            <div style={{ fontWeight: 700, color: '#334155' }}>₹{item.net_salary?.toLocaleString()}</div>
                            <div style={{ color: '#94a3b8', fontSize: 9 }}>{item.pay_period_end}</div>
                          </div>
                          <span style={{ padding: '2px 6px', borderRadius: 4, background: statStyle.bg, color: statStyle.color, fontSize: 9, fontWeight: 700, textTransform: 'uppercase' }}>
                            {item.payment_status}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div style={{ display: 'grid', gap: 20 }}>
          {/* Personal Info Form */}
          <form onSubmit={handleSaveProfile} style={{
            background: '#ffffff',
            border: '1.5px solid #f1f5f9',
            borderRadius: 16,
            padding: 24,
            boxShadow: '0 4px 18px rgba(15, 23, 42, 0.03)',
            display: 'grid',
            gap: 16
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', borderBottom: '1px solid #f1f5f9', paddingBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>📝 Personal Information</h3>
              {profileDetailsLocked && (
                <span style={{ fontSize: 11, color: '#16a34a', fontWeight: 700, background: '#ecfdf5', padding: '3px 8px', borderRadius: 6 }}>
                  ✓ Locked &amp; Verified
                </span>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <label style={labelStyle}>Full Name</label>
                  {profileDetailsLocked && <span style={lockPillStyle}>🔒 Locked</span>}
                </div>
                <input
                  value={form.full_name}
                  onChange={(e) => setForm((prev) => ({ ...prev, full_name: e.target.value }))}
                  disabled={profileDetailsLocked}
                  required
                  style={profileDetailsLocked ? lockedInputStyle : inputBaseStyle}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <label style={labelStyle}>Registered Email</label>
                  <span style={lockPillStyle}>🔒 Locked</span>
                </div>
                <input
                  value={form.registered_email}
                  readOnly
                  style={lockedInputStyle}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <label style={labelStyle}>Personal Email (Google / 2FA)</label>
                  {personalEmailLocked ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 999, border: '1.5px solid #a5d6a7', background: '#e8f5e9', color: '#2e7d32', fontSize: 10, fontWeight: 700 }}>
                      🔒 Verified & 2FA Protected
                    </span>
                  ) : (
                    <span style={{ fontSize: 10, color: '#f59e0b', fontWeight: 700 }}>Verification Required</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                  <input
                    type="email"
                    value={form.personal_email}
                    onChange={(e) => setForm((prev) => ({ ...prev, personal_email: e.target.value }))}
                    disabled={personalEmailLocked}
                    required
                    placeholder="name@gmail.com"
                    style={personalEmailLocked ? { ...lockedInputStyle, marginTop: 0 } : { ...inputBaseStyle, marginTop: 0 }}
                  />
                  {personalEmailLocked && (
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 4, gridColumn: 'span 2' }}>
                      🛡️ <em>This email is verified for 2FA login OTPs. Modifications require an Admin-authorized audit process.</em>
                    </div>
                  )}
                  {personalEmailNeedsVerification && (
                    <button
                      type="button"
                      onClick={handleSendEmailVerification}
                      disabled={emailVerificationSending || !form.personal_email}
                      style={{
                        padding: '0 16px',
                        borderRadius: 10,
                        border: 0,
                        background: '#0ea5e9',
                        color: '#fff',
                        fontWeight: 700,
                        fontSize: 12,
                        cursor: (emailVerificationSending || !form.personal_email) ? 'not-allowed' : 'pointer',
                        opacity: (emailVerificationSending || !form.personal_email) ? 0.6 : 1,
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {emailVerificationSending ? 'Sending...' : 'Verify'}
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label style={labelStyle}>Mobile Number</label>
                <input
                  value={form.mobile_number}
                  onChange={(e) => setForm((prev) => ({ ...prev, mobile_number: e.target.value }))}
                  required
                  placeholder="10-digit mobile number"
                  style={inputBaseStyle}
                />
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <label style={labelStyle}>Residential Address</label>
                {profileDetailsLocked && <span style={lockPillStyle}>🔒 Locked</span>}
              </div>
              <input
                value={form.address_line}
                onChange={(e) => setForm((prev) => ({ ...prev, address_line: e.target.value }))}
                disabled={profileDetailsLocked}
                required
                placeholder="Flat/Building, Street, Landmark"
                style={profileDetailsLocked ? lockedInputStyle : inputBaseStyle}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))', gap: 16 }}>
              <div>
                <label style={labelStyle}>Pincode</label>
                <input
                  value={form.pincode}
                  onChange={(e) => setForm((prev) => ({ ...prev, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                  onBlur={profileDetailsLocked ? undefined : lookupPincode}
                  disabled={profileDetailsLocked}
                  required
                  placeholder="6-digit pincode"
                  style={profileDetailsLocked ? lockedInputStyle : inputBaseStyle}
                />
                {pincodeLookupLoading && <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>Looking up post details...</div>}
              </div>

              <div>
                <label style={labelStyle}>State</label>
                <input
                  value={form.state}
                  onChange={(e) => setForm((prev) => ({ ...prev, state: e.target.value }))}
                  disabled={profileDetailsLocked}
                  required
                  style={profileDetailsLocked ? lockedInputStyle : inputBaseStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>District</label>
                <input
                  value={form.district}
                  onChange={(e) => setForm((prev) => ({ ...prev, district: e.target.value }))}
                  disabled={profileDetailsLocked}
                  required
                  style={profileDetailsLocked ? lockedInputStyle : inputBaseStyle}
                />
              </div>
            </div>

            <div style={{
              borderTop: '1px solid #f1f5f9',
              paddingTop: 18,
              marginTop: 10,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap'
            }}>
              <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                {profileDetailsLocked
                  ? '🔒 Profile details are locked and verified. Only mobile number can be modified.'
                  : personalEmailVerified
                    ? '⚠️ Save your profile details once to lock and verify them.'
                    : '📧 Please verify your personal email first to enable saving.'
                }
              </div>

              {personalEmailVerified && (
                <button
                  type="submit"
                  disabled={saving}
                  style={{
                    padding: '11px 22px',
                    borderRadius: 10,
                    border: 0,
                    background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: 13,
                    cursor: saving ? 'not-allowed' : 'pointer',
                    opacity: saving ? 0.6 : 1,
                    boxShadow: '0 4px 12px rgba(217, 119, 6, 0.25)'
                  }}
                >
                  {saving ? 'Saving...' : 'Save Profile Changes'}
                </button>
              )}
            </div>
          </form>

          {/* Verification Documents Cards */}
          <div style={{
            background: '#ffffff',
            border: '1.5px solid #f1f5f9',
            borderRadius: 16,
            padding: isMobile ? 16 : 20,
            boxShadow: '0 4px 18px rgba(15, 23, 42, 0.03)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', borderBottom: '1px solid #f1f5f9', paddingBottom: 10, marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>📂 Verification Documents</h3>
              <span style={{ fontSize: 10, color: '#94a3b8', fontStyle: 'italic' }}>Editable only if rejected by admin</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
              {requiredDocuments.map((item) => {
                const doc = documentMap.get(item.document_type)
                const status = doc?.status || 'Pending Upload'
                const statusStyle = statusBadgeStyle(status)
                const isLocked = Boolean(doc) && status !== 'Rejected'
                const isUploading = docUploadingType === item.document_type

                return (
                  <div
                    key={item.document_type}
                    style={{
                      border: '1.5px solid #f1f5f9',
                      borderRadius: 12,
                      padding: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      background: status === 'Pending Upload' ? '#fbfcfe' : '#ffffff',
                      boxShadow: '0 2px 8px rgba(15, 23, 42, 0.015)'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6, marginBottom: 10 }}>
                        <span style={{ fontSize: 20 }}>{documentIconByType[item.document_type] || '📄'}</span>
                        <span style={{
                          padding: '2px 6px', borderRadius: 4, fontSize: 9, fontWeight: 700,
                          background: statusStyle.bg, color: statusStyle.color, border: `1px solid ${statusStyle.border}`
                        }}>
                          {String(status).toUpperCase()}
                        </span>
                      </div>

                      <div style={{ fontWeight: 700, color: '#0f172a', fontSize: 13, lineHeight: '1.3' }}>
                        {item.document_name}
                        {item.optional && <span style={{ fontSize: 9, color: '#94a3b8', marginLeft: 4 }}>(Optional)</span>}
                      </div>

                      <div style={{ fontSize: 10, color: '#64748b', marginTop: 4, display: 'grid', gap: 2 }}>
                        {doc?.uploaded_at && (
                          <div>Upload: {safeFormatDate(doc.uploaded_at, { dateStyle: 'short' })}</div>
                        )}
                        {doc?.file_size_bytes && <div>Size: {fileSizeLabel(doc.file_size_bytes)}</div>}
                      </div>

                      {doc?.rejection_reason && (
                        <div style={{ marginTop: 8, fontSize: 10, color: '#dc2626', fontWeight: 600, background: '#fef2f2', padding: 6, borderRadius: 6 }}>
                          ⚠️ Rejection: "{doc.rejection_reason}"
                        </div>
                      )}
                    </div>

                    <div style={{
                      borderTop: '1px solid #f1f5f9',
                      marginTop: 10,
                      paddingTop: 8,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8
                    }}>
                      {doc?.download_url ? (
                        <a
                          href={toAbsoluteUrl(doc.download_url) || doc.download_url}
                          target="_blank"
                          rel="noreferrer"
                          style={{ fontSize: 11, color: '#f59e0b', fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}
                        >
                          👁️ View File
                        </a>
                      ) : (
                        <span style={{ fontSize: 10, color: '#94a3b8', fontStyle: 'italic' }}>No file yet</span>
                      )}

                      <label style={{
                        padding: '4px 10px',
                        borderRadius: 6,
                        border: `1.5px solid ${isLocked ? '#cbd5e1' : '#f59e0b'}`,
                        background: isLocked ? '#f8fafc' : '#ffffff',
                        color: isLocked ? '#94a3b8' : '#d97706',
                        fontWeight: 700,
                        fontSize: 10,
                        cursor: (isLocked || isUploading) ? 'not-allowed' : 'pointer',
                        opacity: (isLocked || isUploading) ? 0.75 : 1,
                        whiteSpace: 'nowrap'
                      }}>
                        {isUploading ? 'Uploading...' : doc ? (status === 'Rejected' ? '🔄 Re-upload' : 'Uploaded') : '📤 Upload'}
                        <input
                          type="file"
                          accept="application/pdf,image/png,image/jpeg,image/jpg"
                          disabled={isLocked || isUploading}
                          onChange={(event) => handleDocumentUpload(event, item.document_type)}
                          style={{ display: 'none' }}
                        />
                      </label>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Bank Account Section (Shared Component with Premium styles wrapper) */}
          <div style={{ position: 'relative' }}>
            <BankAccountSection role="manager" />
          </div>
        </div>
      </div>

      {/* ── 3. Camera capture Overlay Modal ── */}
      {cameraOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.75)',
            display: 'grid',
            placeItems: 'center',
            padding: 16,
            zIndex: 1000,
            backdropFilter: 'blur(4px)'
          }}
        >
          <div style={{
            width: '100%',
            maxWidth: 420,
            background: '#ffffff',
            borderRadius: 16,
            border: '1px solid #cbd5e1',
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 0,
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)'
          }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span>📸</span> Live Camera Capture
            </div>

            {/* Video preview with face guide overlay */}
            <div style={{
              borderRadius: 12,
              overflow: 'hidden',
              border: '2.5px solid #f1f5f9',
              background: '#0f172a',
              aspectRatio: '3 / 4',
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
              <div style={{ marginTop: 10, fontSize: 12, color: '#f59e0b', fontWeight: 600, textAlign: 'center' }}>
                ⏳ Starting camera & loading AI models...
              </div>
            )}

            {!cameraStarting && (
              <>
                <div style={{ marginTop: 12, padding: '8px 12px', borderRadius: 10, textAlign: 'center', fontSize: 13, fontWeight: 700, background: isFaceDetected ? '#dcfce7' : '#fef9c3', color: isFaceDetected ? '#166534' : '#854d0e', border: `1px solid ${isFaceDetected ? '#86efac' : '#fde68a'}`, transition: 'all 0.3s ease' }}>
                  {faceFeedback}
                </div>
                <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>Mirror preview</span>
                  <button type="button" onClick={() => setCameraMirror(p => !p)} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#334155', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                    {cameraMirror ? 'On' : 'Off'}
                  </button>
                </div>
                {isMobile && (
                  <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>Active Camera</span>
                    <button type="button" onClick={switchCamera} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#334155', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                      🔄 {currentFacingMode === 'user' ? 'Switch to Rear' : 'Switch to Front'}
                    </button>
                  </div>
                )}
              </>
            )}

            <div style={{ marginTop: 16, display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              {capturedPhotoUrl ? (
                <>
                  <button
                    type="button"
                    onClick={retakeLivePhoto}
                    disabled={photoUploading}
                    style={{
                      padding: '9px 16px',
                      borderRadius: 10,
                      border: '1.5px solid #cbd5e1',
                      background: '#ffffff',
                      color: '#334155',
                      fontWeight: 700,
                      fontSize: 12,
                      cursor: photoUploading ? 'not-allowed' : 'pointer'
                    }}
                  >
                    Retake Photo
                  </button>
                  <button
                    type="button"
                    onClick={confirmAndUploadPhoto}
                    disabled={photoUploading}
                    style={{
                      padding: '9px 20px',
                      borderRadius: 10,
                      border: 0,
                      background: '#16a34a',
                      color: '#ffffff',
                      fontWeight: 700,
                      fontSize: 12,
                      cursor: photoUploading ? 'not-allowed' : 'pointer',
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
                      padding: '9px 16px',
                      borderRadius: 10,
                      border: '1.5px solid #cbd5e1',
                      background: '#ffffff',
                      color: '#334155',
                      fontWeight: 700,
                      fontSize: 12,
                      cursor: 'pointer'
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled
                    style={{
                      padding: '9px 20px',
                      borderRadius: 10,
                      border: 0,
                      background: '#d97706',
                      color: '#ffffff',
                      fontWeight: 700,
                      fontSize: 12,
                      cursor: 'not-allowed',
                      opacity: 0.6
                    }}
                  >
                    Waiting for face...
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <canvas ref={canvasRef} style={{ display: 'none' }} />

      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 8, marginTop: 12, marginBottom: 12 }}>
        <div style={{ color: '#da8e2b', letterSpacing: 10, fontSize: 13 }}>🪔 🪔 🪔</div>
        <div style={{ color: '#f27a25', fontSize: 14, fontStyle: 'italic', fontWeight: 600 }}>Wishing you a prosperous festival season!</div>
      </div>
    </div>
  )
}
