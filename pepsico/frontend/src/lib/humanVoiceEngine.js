/**
 * humanVoiceEngine.js
 * 
 * High-fidelity, real human-sounding Text-to-Speech (TTS) engine.
 * - Converts raw bot answers and user questions into natural conversational spoken human phrasing.
 * - Translates currencies (₹), abbreviations, bullet points, headings, phone numbers, and technical codes into fluid human speech.
 * - Splits long paragraphs into natural breathing phrases / sentences to eliminate robotic monotone and avoid browser TTS freeze bugs.
 * - Prioritizes top-tier Natural Neural Human voices (Microsoft Neerja/Prabhat Online, Google UK English Female, Siri, Samantha Enhanced, Rishi).
 * - Supports Female & Male human personas with natural cadence and expressive human inflection.
 */

// 1. Text-to-Human Transformation
export function prepareTextForHumanSpeech(text, { role = 'solution' } = {}) {
  if (!text || typeof text !== 'string') return ''

  let s = text

  // 1. Remove code blocks
  s = s.replace(/```[\s\S]*?```/g, '')

  // 2. Headings (### Title) -> "Here is your / Here are the Title."
  s = s.replace(/^#{1,6}\s*(?:[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]\s*)?([^\n]+)/gmu, (m, title) => {
    let cleanTitle = title.replace(/[*_~`]/g, '').trim()
    if (/^your\b/i.test(cleanTitle)) {
      return `Here is ${cleanTitle}. `
    }
    if (/account standing|wallet|details|summary|offers|status|catalog|dispatch|pricing/i.test(cleanTitle)) {
      return `Here is your ${cleanTitle}. `
    }
    return `${cleanTitle}. `
  })

  // 3. Bullet points with Key-Value (• **Key:** Value) -> "Key is Value."
  s = s.replace(/^\s*[-•*]\s*\*\*([^*:]+):\*\*\s*([^\n]+)/gm, (m, k, v) => {
    const cleanK = k.replace(/[*_~`]/g, '').trim()
    let cleanV = v.replace(/[*_~`]/g, '').trim()
    // Simplify technical parentheticals
    cleanV = cleanV.replace(/\s*\([^)]*\)/g, '')
    return `${cleanK} is ${cleanV}. `
  })

  // 4. Standard bullet points -> conversational pause
  s = s.replace(/^\s*[-•*]\s+/gm, '. ')

  // 5. Parenthetical terms: simplify or convert
  s = s.replace(/\*\(Strictly reserved[^)]*\)\*/gi, 'Please note, this is reserved for crate purchases.')

  // 6. Currency: ₹500, ₹0.00, ₹1,250.50 -> 500 rupees, 0 rupees, 1,250 rupees
  s = s.replace(/₹\s*([0-9,]+)(?:\.00)?/g, (m, num) => {
    return `${num} rupees`
  })
  s = s.replace(/₹\s*([0-9,]+)\.([0-9]{2})/g, (m, whole, dec) => {
    return `${whole} rupees and ${dec} paise`
  })

  // 7. Phone numbers: +91 94310 82519 -> +91, 9 4 3 1 0, 8 2 5 1 9
  s = s.replace(/(\+?91)[\s-]?([0-9]{5})[\s-]?([0-9]{5})/g, (m, code, a, b) => {
    return `${code}, ${a.split('').join(' ')}, ${b.split('').join(' ')}`
  })

  // 8. Order / Ticket IDs: ORD-12345 -> Order O R D 1 2 3 4 5
  s = s.replace(/\bORD-([A-Za-z0-9]+)\b/g, (m, id) => {
    return `Order ${id.split('').join(' ')}`
  })

  // 9. Abbreviations to natural human words
  const abbrevs = [
    [/\bGSTIN\b/gi, 'G-S-T number'],
    [/\bGST\b/gi, 'G-S-T'],
    [/\bapprox\.?\b/gi, 'approximately'],
    [/\bmin\.?\b/gi, 'minimum'],
    [/\bmax\.?\b/gi, 'maximum'],
    [/\bqty\.?\b/gi, 'quantity'],
    [/\bpcs\.?\b/gi, 'pieces'],
    [/\bhrs\.?\b/gi, 'hours'],
    [/\bmins\.?\b/gi, 'minutes'],
    [/\bIST\b/g, 'Indian Standard Time'],
    [/\bkg\b/gi, 'kilograms'],
    [/\bgm\b/gi, 'grams'],
    [/\bCOD\b/gi, 'Cash on delivery'],
    [/\bB2B\b/gi, 'B to B'],
    [/\bOTP\b/gi, 'O-T-P'],
    [/\bPDF\b/gi, 'P-D-F'],
    [/\bFAQ\b/gi, 'F-A-Q'],
    [/\bvs\.?\b/gi, 'versus']
  ]
  for (const [regex, rep] of abbrevs) {
    s = s.replace(regex, rep)
  }

  // 10. Markdown links [Text](url) -> Text
  s = s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  s = s.replace(/https?:\/\/\S+/gi, '')

  // 11. Remove emojis and pictographs
  s = s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
  // Strip formatting markers
  s = s.replace(/[*_#`~>]/g, '')

  // 12. Normalize spaces and punctuation
  s = s.replace(/\s+/g, ' ')
  s = s.replace(/\s*([,.;?!])\s*/g, '$1 ')
  s = s.replace(/\.{2,}/g, '.')
  s = s.trim()

  return s
}

// 2. Phrase Splitter for Natural Human Breathing & Pacing
export function splitIntoHumanPhrases(text) {
  if (!text) return []

  // Split on sentence boundaries: periods, question marks, exclamation marks, or colons
  const rawPhrases = text.split(/(?<=[.?!;:])\s+/)
  const result = []

  for (const raw of rawPhrases) {
    const trimmed = raw.trim()
    if (!trimmed) continue

    // If a sentence is very long (> 140 chars), break naturally at comma
    if (trimmed.length > 140 && trimmed.includes(',')) {
      const subClauses = trimmed.split(/(?<=,)\s+/)
      for (const clause of subClauses) {
        if (clause.trim()) result.push(clause.trim())
      }
    } else {
      result.push(trimmed)
    }
  }

  return result
}

// 3. Score and Pick Real Human Voice
export function pickRealHumanVoice(availableVoices, { gender = 'female', preferredLang = 'en-IN' } = {}) {
  if (!availableVoices || availableVoices.length === 0) return null

  const isFemaleTarget = gender === 'female'

  const scoreVoice = (v) => {
    const name = (v.name || '').toLowerCase()
    const lang = (v.lang || '').toLowerCase()
    let score = 0

    // Strict penalty against 1990s robotic synths
    if (
      name.includes('espeak') ||
      name.includes('compact') ||
      name.includes('generic') ||
      name.includes('fred') ||
      name.includes('zarvox') ||
      name.includes('albert') ||
      name.includes('bad news') ||
      name.includes('bahh') ||
      name.includes('bells') ||
      name.includes('boing') ||
      name.includes('bubbles') ||
      name.includes('cellos') ||
      name.includes('deranged') ||
      name.includes('good news') ||
      name.includes('hysterical') ||
      name.includes('pipe organ') ||
      name.includes('trinoids') ||
      name.includes('whisper') ||
      name.includes('junior')
    ) {
      return -1000
    }

    // Gender detection
    const isVoiceFemale =
      name.includes('female') ||
      name.includes('neerja') ||
      name.includes('jenny') ||
      name.includes('aria') ||
      name.includes('samantha') ||
      name.includes('karen') ||
      name.includes('moira') ||
      name.includes('serena') ||
      name.includes('victoria') ||
      name.includes('heera') ||
      name.includes('veena') ||
      name.includes('zira') ||
      name.includes('susan') ||
      (name.includes('siri') && (name.includes('female') || name.includes('voice 1') || name.includes('voice 2')))

    const isVoiceMale =
      name.includes('male') ||
      name.includes('prabhat') ||
      name.includes('rishi') ||
      name.includes('guy') ||
      name.includes('daniel') ||
      name.includes('oliver') ||
      name.includes('david') ||
      name.includes('george') ||
      name.includes('ravi') ||
      (name.includes('siri') && (name.includes('male') || name.includes('voice 3') || name.includes('voice 4')))

    // Boost matching requested gender
    if (isFemaleTarget && isVoiceFemale) score += 300
    if (!isFemaleTarget && isVoiceMale) score += 300
    if (isFemaleTarget && isVoiceMale) score -= 150
    if (!isFemaleTarget && isVoiceFemale) score -= 150

    // Top-tier Natural Online Neural voices
    if (name.includes('natural') || name.includes('online (natural)')) score += 400
    if (name.includes('neural')) score += 350
    if (name.includes('enhanced')) score += 300
    if (name.includes('siri')) score += 280
    if (name.includes('premium')) score += 250

    // High quality studio providers
    if (name.includes('google uk english female')) score += (isFemaleTarget ? 380 : 50)
    if (name.includes('google uk english male')) score += (!isFemaleTarget ? 380 : 50)
    if (name.includes('google us english')) score += 200
    if (name.includes('google')) score += 150

    // Regional Indian English & Hindi natural voices
    if (lang === 'en-in' || lang === 'en_in') score += 250
    if (name.includes('neerja')) score += (isFemaleTarget ? 300 : 50)
    if (name.includes('prabhat')) score += (!isFemaleTarget ? 300 : 50)
    if (name.includes('rishi')) score += (!isFemaleTarget ? 300 : 50)
    if (name.includes('heera') || name.includes('veena')) score += 200
    else if (lang.startsWith('en')) score += 100

    return score
  }

  const sorted = [...availableVoices].sort((a, b) => scoreVoice(b) - scoreVoice(a))
  return sorted[0] || null
}

// 4. Sequential Human Speech Orchestrator
let activeSpeechController = null

export function stopHumanSpeech() {
  if (activeSpeechController) {
    try {
      activeSpeechController.cancel()
    } catch (_) {}
    activeSpeechController = null
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel()
    } catch (_) {}
  }
}

export function speakHumanSpeech(rawText, {
  role = 'solution',
  gender = 'female',
  rate = 1.0,
  onStart,
  onEnd,
  onError,
  onPhraseChange
} = {}) {
  // Cancel any existing speech first
  stopHumanSpeech()

  if (typeof window === 'undefined' || !window.speechSynthesis) {
    if (onEnd) onEnd()
    return { stop: () => {} }
  }

  const humanText = prepareTextForHumanSpeech(rawText, { role })
  if (!humanText) {
    if (onEnd) onEnd()
    return { stop: () => {} }
  }

  const phrases = splitIntoHumanPhrases(humanText)
  if (phrases.length === 0) {
    if (onEnd) onEnd()
    return { stop: () => {} }
  }

  const allVoices = window.speechSynthesis.getVoices() || []
  const bestVoice = pickRealHumanVoice(allVoices, { gender })

  let currentIndex = 0
  let isCancelled = false
  let timerId = null

  const controller = {
    cancel: () => {
      isCancelled = true
      if (timerId) clearTimeout(timerId)
      try {
        window.speechSynthesis.cancel()
      } catch (_) {}
    }
  }
  activeSpeechController = controller

  if (onStart) onStart()

  const speakNextPhrase = () => {
    if (isCancelled) return

    if (currentIndex >= phrases.length) {
      if (onEnd) onEnd()
      activeSpeechController = null
      return
    }

    const currentPhrase = phrases[currentIndex]
    if (onPhraseChange) onPhraseChange(currentPhrase, currentIndex, phrases.length)

    try {
      const utterance = new SpeechSynthesisUtterance(currentPhrase)
      if (bestVoice) {
        utterance.voice = bestVoice
        utterance.lang = bestVoice.lang || 'en-IN'
      } else {
        utterance.lang = 'en-IN'
      }

      // Natural Human Cadence & Inflection
      utterance.rate = rate * (currentIndex === 0 ? 0.98 : 1.0) // slightly relaxed opener
      // Modulate pitch gently for natural prosody
      const basePitch = gender === 'female' ? 1.03 : 0.97
      utterance.pitch = basePitch + (currentIndex % 2 === 0 ? 0.02 : -0.01)
      utterance.volume = 1.0

      utterance.onend = () => {
        if (isCancelled) return
        currentIndex++
        // Conversational breathing pause (75ms between clauses)
        timerId = setTimeout(speakNextPhrase, 75)
      }

      utterance.onerror = (e) => {
        if (isCancelled) return
        if (e?.error === 'interrupted' || e?.error === 'canceled') {
          return
        }
        console.warn('Utterance speech warning:', e?.error)
        currentIndex++
        timerId = setTimeout(speakNextPhrase, 50)
      }

      window.speechSynthesis.speak(utterance)
    } catch (err) {
      console.warn('Human speech synthesis error:', err)
      if (onError) onError(err)
      if (onEnd) onEnd()
      activeSpeechController = null
    }
  }

  speakNextPhrase()

  return controller
}
