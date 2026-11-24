import React, { useState, useEffect, useRef, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useMediaQuery } from '../lib/useMediaQuery'
import { speakHumanSpeech, stopHumanSpeech } from '../lib/humanVoiceEngine'
import { getPremiumProfile, parsePremiumStatus } from '../lib/premiumUtils'
import Ashirwad3DLoader from './Ashirwad3DLoader'

/**
 * Play subtle, elegant Web Audio synthesized chimes for voice assistant state transitions
 */
function playAssistantChime(type = 'start') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)

    const now = ctx.currentTime
    if (type === 'start') {
      osc.type = 'sine'
      osc.frequency.setValueAtTime(440, now)
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.12)
      gain.gain.setValueAtTime(0.04, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18)
      osc.start(now)
      osc.stop(now + 0.2)
    } else if (type === 'reply') {
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(587.33, now) // D5
      osc.frequency.setValueAtTime(880, now + 0.08) // A5
      gain.gain.setValueAtTime(0.035, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22)
      osc.start(now)
      osc.stop(now + 0.24)
    } else if (type === 'stop') {
      osc.type = 'sine'
      osc.frequency.setValueAtTime(659.25, now)
      osc.frequency.exponentialRampToValueAtTime(329.63, now + 0.12)
      gain.gain.setValueAtTime(0.03, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
      osc.start(now)
      osc.stop(now + 0.18)
    }
  } catch (_) {}
}

/**
 * Parse raw markdown text into styled, elegant rich components
 * Eliminates raw markdown symbols (###, **, *, •) and formats cards, key-value rows, and badges
 */
function FormattedVoiceTranscript({ text, isUserQuery = false }) {
  if (!text || !text.trim()) return null

  // If it's a short user spoken query, display as modern typography
  if (isUserQuery) {
    return (
      <div style={{ padding: '2px 0' }}>
        <p
          style={{
            fontSize: 14.5,
            fontWeight: 700,
            color: '#0f172a',
            lineHeight: 1.35,
            margin: 0,
            letterSpacing: '-0.01em',
            wordBreak: 'break-word',
            whiteSpace: 'pre-wrap'
          }}
        >
          {text}
        </p>
      </div>
    )
  }

  // Parse multi-line AI responses
  const lines = text.split('\n')
  const elements = []
  let currentList = []

  const flushList = () => {
    if (currentList.length > 0) {
      elements.push(
        <div
          key={`list-${elements.length}`}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 5,
            background: 'rgba(248, 250, 252, 0.85)',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: '8px 11px',
            margin: '6px 0'
          }}
        >
          {currentList.map((item, idx) => (
            <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: 11.5, color: '#334155', lineHeight: 1.4 }}>
              <span style={{ color: '#ea580c', fontWeight: 900, fontSize: 13, lineHeight: 1 }}>•</span>
              <div style={{ flex: 1 }}>{renderInlineSpans(item)}</div>
            </div>
          ))}
        </div>
      )
      currentList = []
    }
  }

  // Helper to parse bold (**...**) and currency in text
  const renderInlineSpans = (raw) => {
    const clean = raw.replace(/^[-•*]\s*/, '').trim()
    const parts = clean.split(/(\*\*[^*]+\*\*)/g)

    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        const inner = part.slice(2, -2)
        const isCurrency = /₹\s*[0-9,.]+/.test(inner)
        return (
          <strong
            key={i}
            style={{
              color: isCurrency ? '#059669' : '#0a1d53',
              fontWeight: 750
            }}
          >
            {inner}
          </strong>
        )
      }

      if (/₹\s*[0-9,.]+/.test(part)) {
        const subparts = part.split(/(₹\s*[0-9,.]+)/g)
        return subparts.map((sp, j) => {
          if (/₹\s*[0-9,.]+/.test(sp)) {
            return (
              <span key={`${i}-${j}`} style={{ color: '#059669', fontWeight: 750 }}>
                {sp}
              </span>
            )
          }
          return sp
        })
      }

      return part
    })
  }

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim()
    if (!line) {
      flushList()
      return
    }

    // Headings (### or ##)
    if (/^#{1,4}\s+/.test(line)) {
      flushList()
      const headingText = line.replace(/^#{1,4}\s+/, '')
      elements.push(
        <div
          key={`h-${index}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            background: 'linear-gradient(135deg, rgba(234, 88, 12, 0.08) 0%, rgba(10, 29, 83, 0.05) 100%)',
            border: '1px solid rgba(251, 146, 60, 0.25)',
            borderRadius: 8,
            padding: '4px 9px',
            margin: '7px 0 4px',
            fontSize: 11.5,
            fontWeight: 800,
            color: '#0a1d53'
          }}
        >
          <span>{renderInlineSpans(headingText)}</span>
        </div>
      )
      return
    }

    // Bullet list items
    if (/^[-*•]\s+/.test(line)) {
      currentList.push(line.replace(/^[-*•]\s+/, ''))
      return
    }

    // Standard paragraph
    flushList()
    elements.push(
      <p
        key={`p-${index}`}
        style={{
          margin: '4px 0',
          fontSize: 12,
          lineHeight: 1.45,
          color: '#1e293b'
        }}
      >
        {renderInlineSpans(line)}
      </p>
    )
  })

  flushList()

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {elements}
    </div>
  )
}

/**
 * 4 Canonical Wholesale Quick Suggestion Action Chips (Matching User Specification)
 */
const VOICE_QUICK_CHIPS = [
  { icon: '📦', label: 'Track Order', query: 'Where is my order?' },
  { icon: '📊', label: 'Check Stock', query: 'Show available products in product catalog' },
  { icon: '💰', label: 'Wholesale Offers', query: 'What offers and discounts are available?' },
  { icon: '📄', label: 'GST Invoices', query: 'Download GST invoice for my orders' }
]

/**
 * High-End Real-Time AI Voice Chat Assistant Interface
 * Matches exact dimensions and positioning of AshirwadChatbot (no screen-covering overlay)
 * ChatGPT-style Spirograph iris visualizer with real human voice engine & speak+type ask box
 */
export default function VoiceChatAssistantModal({
  isOpen,
  onClose,
  onDismissAll,
  onSendQuery,
  userName = 'Ashirwad Partner',
  isPremium: propIsPremium = null,
  onUpgradePremium
}) {
  const isMobile = useMediaQuery('(max-width: 768px)')

  // Premium Access Resolver: Voice AI is strictly reserved for verified Premium B2B Account Holders
  const isPremium = useMemo(() => {
    if (typeof propIsPremium === 'boolean') return propIsPremium
    if (typeof window === 'undefined') return false
    try {
      const p = getPremiumProfile()
      if (p) return Boolean(parsePremiumStatus(p).isPremium)
      const u = localStorage.getItem('user')
      if (u) return Boolean(parsePremiumStatus(JSON.parse(u)).isPremium)
    } catch (_) {}
    return false
  }, [propIsPremium])

  // Voice Interaction States
  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isThinking, setIsThinking] = useState(false)
  const [statusSubtitle, setStatusSubtitle] = useState("Tap mic or 3D seal to speak")

  // Dialogue & Input States (Speak AND Type in Ask Box)
  const [inputText, setInputText] = useState('')
  const [activeTranscript, setActiveTranscript] = useState('')
  const [isUserSpokenTurn, setIsUserSpokenTurn] = useState(false)

  // Refs
  const recognitionRef = useRef(null)
  const isClosingRef = useRef(false)
  const transcriptScrollRef = useRef(null)
  const silenceTimerRef = useRef(null)
  const inputRef = useRef(null)

  // 1. Natural Human Speech Synthesis (Automatically speaks responses cleanly)
  const speakNaturalResponse = (text) => {
    if (!text || typeof window === 'undefined') return

    stopHumanSpeech()
    setIsSpeaking(true)
    setStatusSubtitle('Ashirwad AI Speaking...')

    speakHumanSpeech(text, {
      voiceGender: 'female',
      rate: 1.0,
      onStart: () => {
        setIsSpeaking(true)
        setStatusSubtitle('Ashirwad AI Speaking...')
      },
      onEnd: () => {
        setIsSpeaking(false)
        setStatusSubtitle("Tap mic or 3D seal to speak")
      },
      onError: () => {
        setIsSpeaking(false)
        setStatusSubtitle("Tap mic or 3D seal to speak")
      }
    })
  }

  // 2. Real-Time Speech Recognition Engine
  const startListening = () => {
    if (!isPremium || typeof window === 'undefined') return
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRec) {
      setStatusSubtitle('Microphone not supported on this browser')
      return
    }

    if (isSpeaking) {
      stopHumanSpeech()
      setIsSpeaking(false)
    }

    try {
      if (recognitionRef.current) {
        try { recognitionRef.current.abort() } catch (_) {}
      }

      const recognition = new SpeechRec()
      recognitionRef.current = recognition
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = 'en-IN'

      recognition.onstart = () => {
        setIsListening(true)
        setIsThinking(false)
        setStatusSubtitle("Listening in real-time... your voice types here")
        playAssistantChime('start')
      }

      recognition.onresult = (event) => {
        let liveTranscript = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          liveTranscript += event.results[i][0].transcript
        }

        if (liveTranscript.trim()) {
          // Stream speech directly into input box and transcript!
          setInputText(liveTranscript)
          setActiveTranscript(liveTranscript)
          setIsUserSpokenTurn(true)

          if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current)
          silenceTimerRef.current = setTimeout(() => {
            if (liveTranscript.trim()) {
              try { recognition.stop() } catch (_) {}
              submitVoiceQuery(liveTranscript)
            }
          }, 1800)
        }
      }

      recognition.onerror = (e) => {
        if (e.error !== 'no-speech' && e.error !== 'aborted') {
          console.warn('Speech recognition warning:', e.error)
        }
        setIsListening(false)
        setStatusSubtitle("Tap mic or 3D seal to speak")
      }

      recognition.onend = () => {
        setIsListening(false)
        setStatusSubtitle("Tap mic or 3D seal to speak")
      }

      recognition.start()
    } catch (err) {
      console.warn('Failed to start speech recognition:', err)
      setIsListening(false)
    }
  }

  // 3. Submit Query to AI Pipeline
  const submitVoiceQuery = async (queryText) => {
    if (!queryText || !queryText.trim()) {
      setStatusSubtitle("Tap mic or 3D seal to speak")
      return
    }

    const cleanQ = queryText.trim()
    setInputText('')
    setIsThinking(true)
    setIsListening(false)
    setStatusSubtitle('Thinking...')

    try {
      if (onSendQuery) {
        const replyText = await onSendQuery(cleanQ)
        setIsThinking(false)
        if (replyText) {
          setIsUserSpokenTurn(false)
          setActiveTranscript(replyText)
          playAssistantChime('reply')
          speakNaturalResponse(replyText)
        } else {
          setStatusSubtitle("Tap mic or 3D seal to speak")
        }
      } else {
        setIsThinking(false)
        setStatusSubtitle("Tap mic or 3D seal to speak")
      }
    } catch (err) {
      console.error('Error processing voice query:', err)
      setIsThinking(false)
      setStatusSubtitle("Tap mic or 3D seal to speak")
    }
  }

  // 4. Handle Manual Tap (ChatGPT-Style Instant Interrupt & Turn-Taking)
  const handleToggleListening = () => {
    if (isSpeaking) {
      // Instant Barge-In: interrupt speaking immediately and listen
      stopHumanSpeech()
      setIsSpeaking(false)
      startListening()
      return
    }

    if (isListening) {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop() } catch (_) {}
      }
      setIsListening(false)
      if (inputText.trim()) {
        submitVoiceQuery(inputText)
      } else if (activeTranscript && activeTranscript.trim() && isUserSpokenTurn) {
        submitVoiceQuery(activeTranscript)
      }
      return
    }

    startListening()
  }

  // 5. Back to Text Chat
  const handleClose = () => {
    isClosingRef.current = true
    playAssistantChime('stop')
    if (recognitionRef.current) {
      try { recognitionRef.current.abort() } catch (_) {}
    }
    stopHumanSpeech()
    setIsListening(false)
    setIsSpeaking(false)
    setIsThinking(false)
    if (onClose) onClose()
  }

  // 6. Dismiss Chatbot Entirely
  const handleDismissAll = () => {
    isClosingRef.current = true
    playAssistantChime('stop')
    if (recognitionRef.current) {
      try { recognitionRef.current.abort() } catch (_) {}
    }
    stopHumanSpeech()
    setIsListening(false)
    setIsSpeaking(false)
    setIsThinking(false)
    if (onDismissAll) {
      onDismissAll()
    } else if (onClose) {
      onClose()
    }
  }

  // 7. Lifecycle on Open / Close (Only activates voice states when isPremium is true)
  useEffect(() => {
    if (isOpen && isPremium) {
      isClosingRef.current = false
      setActiveTranscript('')
      setInputText('')
      setIsUserSpokenTurn(false)
      setIsListening(false)
      setIsSpeaking(false)
      setIsThinking(false)
      setStatusSubtitle("Tap mic or 3D seal to speak")
    } else {
      isClosingRef.current = true
      if (recognitionRef.current) {
        try { recognitionRef.current.abort() } catch (_) {}
      }
      stopHumanSpeech()
      setIsListening(false)
      setIsSpeaking(false)
      setIsThinking(false)
    }
  }, [isOpen, isPremium])

  // Auto-scroll transcript container to top on new content
  useEffect(() => {
    if (transcriptScrollRef.current) {
      transcriptScrollRef.current.scrollTop = 0
    }
  }, [activeTranscript])

  if (!isOpen) return null

  // Dynamic Iris Sizing: Compact when transcript is populated, generous when waiting
  const isCompactIris = Boolean(activeTranscript && activeTranscript.length > 50 && !isUserSpokenTurn)

  return (
    <AnimatePresence>
      <motion.div
        key="voice-assistant-docked-card"
        initial={{ opacity: 0, y: 16, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.96 }}
        transition={{ type: 'spring', damping: 28, stiffness: 320 }}
        className="chat-glass-frame voice-chat-glass-frame"
        style={{
          position: 'fixed',
          bottom: isMobile ? 8 : 72,
          left: isMobile ? 8 : 'auto',
          right: isMobile ? 8 : 20,
          width: isMobile ? 'calc(100vw - 16px)' : '375px',
          maxWidth: isMobile ? 'calc(100% - 16px)' : '385px',
          height: isMobile ? '70vh' : '520px',
          maxHeight: isMobile ? '70vh' : '540px',
          zIndex: 99999,
          borderRadius: isMobile ? 14 : 18,
          background: '#ffffff',
          boxShadow: '0 20px 50px -10px rgba(10, 29, 83, 0.28), 0 0 0 1px rgba(0, 0, 0, 0.06)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          overflow: 'hidden',
          fontFamily: "'Plus Jakarta Sans', -apple-system, sans-serif"
        }}
      >
        <style>{`
          @keyframes audioLiveWave {
            0%, 100% { height: 3.5px; }
            50% { height: 11px; }
          }
          .custom-voice-scroll::-webkit-scrollbar {
            width: 3.5px;
          }
          .custom-voice-scroll::-webkit-scrollbar-thumb {
            background: rgba(203, 213, 225, 0.7);
            border-radius: 4px;
          }
          .chat-unified-input-capsule {
            background: #ffffff !important;
            border: 1.5px solid #fed7aa !important;
            box-shadow: none !important;
            outline: none !important;
            -webkit-tap-highlight-color: transparent !important;
            transition: border-color 0.18s ease !important;
          }
          .chat-unified-input-capsule:hover {
            border-color: #fdba74 !important;
            box-shadow: none !important;
          }
          .chat-unified-input-capsule:focus,
          .chat-unified-input-capsule:focus-within,
          .chat-unified-input-capsule:focus-visible {
            border-color: #fdba74 !important;
            box-shadow: none !important;
            outline: none !important;
          }
          .chat-unified-input-capsule input,
          .chat-unified-input-capsule input:focus,
          .chat-unified-input-capsule input:focus-visible {
            outline: none !important;
            box-shadow: none !important;
            border: none !important;
            -webkit-focus-ring-color: transparent !important;
          }
          .chat-unified-input-capsule input::placeholder {
            color: #94a3b8 !important;
            font-weight: 450 !important;
            opacity: 1 !important;
          }
          .chat-squircle-btn {
            width: 32px !important;
            height: 32px !important;
            border-radius: 10px !important;
            background: #f8fafc !important;
            border: 1px solid #e2e8f0 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            cursor: pointer !important;
            flex-shrink: 0 !important;
            box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04) !important;
            transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1) !important;
            outline: none !important;
            -webkit-tap-highlight-color: transparent !important;
          }
          .chat-squircle-btn:hover {
            background: #f1f5f9 !important;
            border-color: #cbd5e1 !important;
            transform: translateY(-1px) !important;
          }
          .chat-squircle-btn:active {
            transform: scale(0.96) !important;
          }
          .chat-squircle-btn:focus,
          .chat-squircle-btn:focus-visible {
            outline: none !important;
            box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04) !important;
          }
          @media (max-width: 768px) {
            .chat-squircle-btn {
              width: 29px !important;
              height: 29px !important;
              border-radius: 9px !important;
            }
          }
        `}</style>

        {/* Brand Accent Top Stripe */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 3.5,
            background: 'linear-gradient(90deg, #0a1d53 0%, #004b93 50%, #ff671f 100%)',
            zIndex: 20
          }}
        />

        {/* Optical Glass Depth Refraction Orbs */}
        <div
          style={{
            position: 'absolute',
            top: -30,
            right: -30,
            width: 150,
            height: 150,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(249, 115, 22, 0.16) 0%, rgba(249, 115, 22, 0) 70%)',
            filter: 'blur(24px)',
            pointerEvents: 'none',
            zIndex: 0
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: 40,
            left: -30,
            width: 150,
            height: 150,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(0, 75, 147, 0.14) 0%, rgba(0, 75, 147, 0) 70%)',
            filter: 'blur(24px)',
            pointerEvents: 'none',
            zIndex: 0
          }}
        />

        {/* Top Header Bar: Clean & Professional (Back Arrow, Brand Identity, Close Button) */}
        <div
          style={{
            padding: isMobile ? '8px 10px' : '9px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 7,
            position: 'relative',
            zIndex: 10,
            flexShrink: 0,
            borderBottom: '1px solid rgba(241, 245, 249, 0.95)',
            background: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)'
          }}
        >
          {/* Left Action: Return to Text Chat */}
          <button
            type="button"
            onClick={handleClose}
            aria-label="Back to text chat"
            title="Switch back to text chat"
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#0f172a',
              cursor: 'pointer',
              boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
              transition: 'all 0.15s ease',
              flexShrink: 0
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#f1f5f9'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#ffffff'; }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12"></line>
              <polyline points="12 19 5 12 12 5"></polyline>
            </svg>
          </button>

          {/* Ashirwad Enterprises Logo Badge with Live Pulse */}
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: '50%',
              background: '#ffffff',
              border: isSpeaking ? '1.5px solid #ea580c' : '1.5px solid #e2e8f0',
              boxShadow: isSpeaking ? '0 0 0 2.5px rgba(234, 88, 12, 0.2)' : '0 1px 3px rgba(0,0,0,0.06)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 1.5,
              flexShrink: 0,
              position: 'relative'
            }}
          >
            <img
              src="/image.webp"
              alt="Ashirwad Enterprises"
              width="24"
              height="24"
              onError={(e) => { e.currentTarget.src = '/ashirwad_logo_icon.webp' }}
              style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: '50%' }}
            />
            <span
              style={{
                position: 'absolute',
                bottom: -1,
                right: -1,
                width: 6.5,
                height: 6.5,
                borderRadius: '50%',
                background: '#10b981',
                border: '1px solid #ffffff'
              }}
            />
          </div>

          {/* Centered Identity & Live Voice Status */}
          <div style={{ textAlign: 'left', flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, lineHeight: 1.2 }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: '#0a1d53', whiteSpace: 'nowrap' }}>
                Ashirwad Assistant
              </span>
              <span style={{
                fontSize: 8,
                background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                color: '#ffffff',
                padding: '0.5px 4px',
                borderRadius: 4,
                fontWeight: 900
              }}>
                AI
              </span>
            </div>
            <div
              style={{
                fontSize: 9.5,
                fontWeight: 650,
                color: !isPremium ? '#b45309' : (isThinking ? '#ea580c' : isSpeaking ? '#0284c7' : isListening ? '#059669' : '#64748b'),
                marginTop: 1,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                lineHeight: 1.2
              }}
            >
              {!isPremium ? (
                <>
                  <span style={{ fontSize: 10 }}>👑</span>
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 800 }}>
                    Exclusive to Premium Account Holders
                  </span>
                </>
              ) : isSpeaking ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, height: 9 }}>
                  <span style={{ width: 2, height: 9, background: '#0284c7', borderRadius: 1, animation: 'audioLiveWave 0.7s ease-in-out infinite' }} />
                  <span style={{ width: 2, height: 5, background: '#38bdf8', borderRadius: 1, animation: 'audioLiveWave 0.7s ease-in-out infinite 0.15s' }} />
                  <span style={{ width: 2, height: 8, background: '#0284c7', borderRadius: 1, animation: 'audioLiveWave 0.7s ease-in-out infinite 0.3s' }} />
                </span>
              ) : isListening ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, height: 9 }}>
                  <span style={{ width: 2, height: 8, background: '#10b981', borderRadius: 1, animation: 'audioLiveWave 0.7s ease-in-out infinite' }} />
                  <span style={{ width: 2, height: 4, background: '#34d399', borderRadius: 1, animation: 'audioLiveWave 0.7s ease-in-out infinite 0.15s' }} />
                  <span style={{ width: 2, height: 9, background: '#10b981', borderRadius: 1, animation: 'audioLiveWave 0.7s ease-in-out infinite 0.3s' }} />
                </span>
              ) : (
                <span style={{ width: 4.5, height: 4.5, borderRadius: '50%', background: '#64748b' }} />
              )}
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                • Authorized Distributor
              </span>
            </div>
          </div>

          {/* Right Action: Clean Direct Close Button */}
          <button
            type="button"
            onClick={handleDismissAll}
            aria-label="Close assistant"
            title="Close assistant"
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#64748b',
              cursor: 'pointer',
              boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#ef4444'; e.currentTarget.style.background = '#fef2f2'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = '#64748b'; e.currentTarget.style.background = '#ffffff'; }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        {!isPremium ? (
          /* Non-Premium Account Holder Clear Notice & Upgrade Interface */
          <div
            style={{
              flex: 1,
              padding: isMobile ? '16px 14px' : '22px 20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              textAlign: 'center',
              overflowY: 'auto',
              position: 'relative',
              zIndex: 10
            }}
          >
            <div>
              {/* Gold Crown & Ashirwad 3D Seal with Locked Badge */}
              <div style={{ position: 'relative', display: 'inline-block', margin: '4px auto 10px' }}>
                <Ashirwad3DLoader size={isMobile ? 70 : 82} />
                <div
                  style={{
                    position: 'absolute',
                    top: -6,
                    right: -6,
                    background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                    color: '#ffffff',
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 14,
                    boxShadow: '0 4px 10px rgba(217, 119, 6, 0.4)',
                    border: '2px solid #ffffff'
                  }}
                >
                  🔒
                </div>
              </div>

              {/* VIP Tier Pill */}
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
                <span style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: '#b45309',
                  background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
                  border: '1.5px solid #fde68a',
                  padding: '3px 10px',
                  borderRadius: 999,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5
                }}>
                  <span>👑</span>
                  <span>Premium Account Privilege</span>
                </span>
              </div>

              {/* Clear Informative Headline */}
              <h3 style={{
                margin: '0 0 6px',
                fontSize: isMobile ? 16 : 17.5,
                fontWeight: 900,
                color: '#0a1d53',
                letterSpacing: '-0.02em',
                lineHeight: 1.25
              }}>
                Exclusive to Premium Account Holders
              </h3>

              {/* Clear Informative Message for Non-Premium Holders */}
              <p style={{
                margin: '0 0 12px',
                fontSize: isMobile ? 12 : 12.5,
                color: '#475569',
                lineHeight: 1.5,
                fontWeight: 500
              }}>
                The <strong>24/7 AI Voice Chat Assistant</strong> is an exclusive privilege reserved for verified <strong>Premium B2B Account Holders</strong>. Upgrade your account today to unlock hands-free real-time voice ordering and live telemetry.
              </p>

              {/* Feature Highlights Bento Box */}
              <div style={{
                background: '#fffdf8',
                border: '1.5px solid #fed7aa',
                borderRadius: 14,
                padding: '10px 12px',
                textAlign: 'left',
                display: 'grid',
                gap: 7,
                boxShadow: '0 4px 12px rgba(234, 88, 12, 0.04)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: '#1e293b' }}>
                  <span style={{ fontSize: 14 }}>🎙️</span>
                  <span><strong>Hands-Free Voice Orders:</strong> Speak naturally to query stock & dispatches</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: '#1e293b' }}>
                  <span style={{ fontSize: 14 }}>⚡</span>
                  <span><strong>Real-Time Neural Speech:</strong> Spoken audio answers without typing</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: '#1e293b' }}>
                  <span style={{ fontSize: 14 }}>🚚</span>
                  <span><strong>5 Free Express Shipments:</strong> Loaded automatically every 4 months</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: '#1e293b' }}>
                  <span style={{ fontSize: 14 }}>🏷️</span>
                  <span><strong>Automatic Wholesale Offers:</strong> VIP checkout slab discounts</span>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
              <button
                type="button"
                onClick={() => {
                  if (onUpgradePremium) {
                    onUpgradePremium()
                  } else if (typeof window !== 'undefined') {
                    window.location.href = '/dashboard/premium'
                  }
                }}
                style={{
                  width: '100%',
                  padding: '11px 16px',
                  borderRadius: 12,
                  background: 'linear-gradient(135deg, #ff671f 0%, #ea580c 100%)',
                  color: '#ffffff',
                  border: 'none',
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(234, 88, 12, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7
                }}
              >
                <span>👑</span>
                <span>Upgrade to Premium Account</span>
              </button>

              <button
                type="button"
                onClick={handleClose}
                style={{
                  width: '100%',
                  padding: '9px 14px',
                  borderRadius: 12,
                  background: '#f8fafc',
                  color: '#475569',
                  border: '1px solid #e2e8f0',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
              >
                <span>💬</span>
                <span>Continue with Standard Text Chat</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Middle Body Area: Dynamic ChatGPT-Style Iris Visualizer + Auto-scrolling Rich Transcript */}
            <div
              style={{
                flex: 1,
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                position: 'relative',
                zIndex: 5
              }}
            >
          {/* Ashirwad 3D Loading Module (Gyroscopic Dual Orbital Rings & Scalloped Brand Seal) */}
          <div
            onClick={handleToggleListening}
            title={isSpeaking ? "Speaking... Click to interrupt and talk" : isListening ? "Listening... Click to send" : "Tap to speak"}
            style={{
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: isCompactIris ? '2px 0 0px' : (isMobile ? '4px 0 2px' : '8px 0 4px'),
              transition: 'all 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
              cursor: 'pointer',
              transform: isCompactIris ? 'scale(0.8)' : (isMobile ? 'scale(0.92)' : 'scale(1)'),
              transformOrigin: 'center center'
            }}
          >
            <Ashirwad3DLoader
              compact={true}
              minHeight="auto"
              delayMs={0}
              showText={false}
              showProgressBar={false}
              padding="0px"
              isSpeaking={isSpeaking}
              isListening={isListening}
              isThinking={isThinking}
            />
          </div>

          {/* Scrollable Rich Transcript Container */}
          <div
            ref={transcriptScrollRef}
            className="custom-voice-scroll"
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              padding: isMobile ? '2px 12px 6px' : '4px 14px 8px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: activeTranscript ? 'flex-start' : 'center'
            }}
          >
            {activeTranscript ? (
              <FormattedVoiceTranscript text={activeTranscript} isUserQuery={isUserSpokenTurn} />
            ) : (
              <div style={{ textAlign: 'left', padding: '2px 0' }}>
                <p
                  style={{
                    fontSize: isMobile ? 13.5 : 14.5,
                    fontWeight: 750,
                    color: isListening ? '#0f172a' : '#475569',
                    lineHeight: 1.35,
                    margin: 0,
                    letterSpacing: '-0.01em'
                  }}
                >
                  {isListening ? "Listening... Speak your question" : "Tap mic or 3D seal to speak, or ask below..."}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Integrated Bottom Dock: The 4 Quick Action Chips + Speak & Type Ask Box (Matching Image 2, 3, 5 & User Specification) */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (inputText.trim()) {
              const q = inputText.trim()
              submitVoiceQuery(q)
            }
          }}
          className="chat-glass-input-dock"
          style={{
            position: 'relative',
            zIndex: 30,
            isolation: 'isolate',
            padding: isMobile ? '4px 7px 5px' : '5px 10px 6px',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            background: '#ffffff',
            borderTop: '1px solid rgba(226, 232, 240, 0.85)',
            boxShadow: '0 -4px 16px rgba(10, 29, 83, 0.04)'
          }}
        >
          {/* Quick Suggestion Action Chips in Voice Chat */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              overflowX: 'auto',
              paddingBottom: 2,
              scrollbarWidth: 'none',
              msOverflowStyle: 'none'
            }}
          >
            {VOICE_QUICK_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => {
                  submitVoiceQuery(chip.query)
                }}
                style={{
                  background: '#ffffff',
                  border: '1.2px solid #e2e8f0',
                  borderRadius: 999,
                  padding: isMobile ? '2.5px 7.5px' : '3px 9px',
                  fontSize: isMobile ? 9.5 : 10.5,
                  fontWeight: 700,
                  color: '#1e293b',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3.5,
                  boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                  transition: 'all 0.15s ease',
                  flexShrink: 0
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#e2e8f0'; }}
              >
                <span>{chip.icon}</span>
                <span>{chip.label}</span>
              </button>
            ))}
          </div>

          {/* Unified Voice Command Dock: Sleek Input Field & Separate Mic Button (Matching Image 1 & Image 2) */}
          <div style={{ display: 'flex', alignItems: 'center', width: '100%', gap: isMobile ? 4.5 : 6 }}>
            {/* Input Capsule where user can type the question */}
            <div
              className="chat-unified-input-capsule"
              style={{
                flex: 1,
                minWidth: 0,
                height: isMobile ? 32 : 36,
                display: 'flex',
                alignItems: 'center',
                background: '#ffffff',
                border: isListening ? '1.5px solid #ef4444' : '1.5px solid #fed7aa',
                borderRadius: 999,
                padding: isMobile ? '0 10px 0 13px' : '0 12px 0 15px',
                boxShadow: isListening
                  ? '0 2px 8px rgba(239, 68, 68, 0.18)'
                  : 'none',
                outline: 'none',
                transition: 'border-color 0.18s ease'
              }}
            >
              {/* Listening waveform if active */}
              {isListening && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, height: 11, marginRight: 6, flexShrink: 0 }}>
                  <span style={{ width: 2, height: 9, background: '#ef4444', borderRadius: 1.5, animation: 'audioLiveWave 0.7s ease-in-out infinite' }} />
                  <span style={{ width: 2, height: 6, background: '#f97316', borderRadius: 1.5, animation: 'audioLiveWave 0.7s ease-in-out infinite 0.15s' }} />
                  <span style={{ width: 2, height: 10, background: '#ef4444', borderRadius: 1.5, animation: 'audioLiveWave 0.7s ease-in-out infinite 0.3s' }} />
                </span>
              )}

              {/* Real-time Streaming Voice / Text Input */}
              <input
                ref={inputRef}
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  isListening
                    ? "Listening in real-time... your voice types here"
                    : "Ask about chips, drinks, order ID, tickets..."
                }
                style={{
                  flex: 1,
                  minWidth: 0,
                  border: 'none',
                  outline: 'none',
                  boxShadow: 'none',
                  background: 'transparent',
                  fontSize: isMobile ? 10.5 : 11.5,
                  color: '#0f172a',
                  fontWeight: 500,
                  padding: 0,
                  WebkitAppearance: 'none',
                  fontFamily: "'Plus Jakarta Sans', -apple-system, sans-serif"
                }}
              />

              {/* Clear button if text is entered */}
              {!isListening && inputText && (
                <button
                  type="button"
                  onClick={() => setInputText('')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    padding: 0,
                    marginLeft: 4,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 10
                  }}
                  title="Clear input"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Separate Vector Mic Voice Button (Squircle matching Image 1 & Image 2) */}
            <button
              type="button"
              onClick={handleToggleListening}
              title={isSpeaking ? "Speaking... Click to interrupt" : isListening ? "Listening... Click to send" : "Tap to speak with AI voice"}
              aria-label={isListening ? "Stop listening" : "Tap to speak"}
              className="chat-squircle-btn"
              style={{
                background: isListening ? '#fee2e2' : isSpeaking ? '#ffedd5' : '#f8fafc',
                color: isListening ? '#ef4444' : isSpeaking ? '#ea580c' : '#0a1d53',
                border: isListening ? '1.5px solid #ef4444' : isSpeaking ? '1.5px solid #ea580c' : '1px solid #e2e8f0',
                boxShadow: isListening ? '0 2px 8px rgba(239, 68, 68, 0.2)' : '0 1px 2px rgba(15, 23, 42, 0.04)'
              }}
            >
              {isListening ? (
                <span style={{ width: 7, height: 7, borderRadius: 1.5, background: '#ef4444' }} />
              ) : isSpeaking ? (
                <span style={{ width: 7, height: 7, borderRadius: 1.5, background: '#ea580c' }} />
              ) : (
                <svg width={isMobile ? "13" : "15"} height={isMobile ? "13" : "15"} viewBox="0 0 24 24" fill="none" stroke="#0a1d53" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="22" />
                </svg>
              )}
            </button>
          </div>
        </form>
        </>
        )}
      </motion.div>
    </AnimatePresence>
  )
}
