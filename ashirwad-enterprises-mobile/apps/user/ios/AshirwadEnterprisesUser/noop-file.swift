import Foundation
import AVFoundation
import Speech

@objc(AshirwadVoiceModule)
class AshirwadVoiceModule: RCTEventEmitter, AVSpeechSynthesizerDelegate {
  private let synthesizer = AVSpeechSynthesizer()
  private let audioEngine = AVAudioEngine()
  private var speechRecognizer: SFSpeechRecognizer?
  private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
  private var recognitionTask: SFSpeechRecognitionTask?
  private var hasListeners = false
  private var isListeningNow = false
  private var lastLevelEmitTime: TimeInterval = 0

  override init() {
    super.init()
    synthesizer.delegate = self
  }

  override static func requiresMainQueueSetup() -> Bool {
    return true
  }

  override func supportedEvents() -> [String]! {
    return ["onSpeechResult", "onSpeechError", "onSpeechEnd", "onTtsStart", "onTtsDone", "onAudioLevel"]
  }

  override func startObserving() {
    hasListeners = true
  }

  override func stopObserving() {
    hasListeners = false
  }

  private func emitSafe(_ name: String, body: [String: Any] = [:]) {
    if hasListeners {
      sendEvent(withName: name, body: body)
    }
  }

  @objc(speak:language:)
  func speak(_ text: String, language: String) {
    DispatchQueue.main.async { [weak self] in
      guard let self = self else { return }
      if self.isListeningNow {
        self.cleanupRecognition()
      }
      if self.synthesizer.isSpeaking {
        self.synthesizer.stopSpeaking(at: .immediate)
      }
      let cleanText = text.trimmingCharacters(in: .whitespacesAndNewlines)
      if cleanText.isEmpty {
        self.emitSafe("onTtsDone")
        return
      }

      let session = AVAudioSession.sharedInstance()
      try? session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
      try? session.setActive(true)

      let utterance = AVSpeechUtterance(string: cleanText)
      let lang = language.isEmpty ? "en-IN" : language
      let voice = AVSpeechSynthesisVoice(language: lang)
        ?? AVSpeechSynthesisVoice(language: "en-IN")
        ?? AVSpeechSynthesisVoice(language: "en-GB")
        ?? AVSpeechSynthesisVoice(language: "en-US")
      if let v = voice {
        utterance.voice = v
      }
      utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 0.96
      utterance.pitchMultiplier = 1.02
      utterance.volume = 1.0

      self.synthesizer.speak(utterance)
    }
  }

  @objc
  func stopSpeaking() {
    DispatchQueue.main.async { [weak self] in
      guard let self = self else { return }
      if self.synthesizer.isSpeaking {
        self.synthesizer.stopSpeaking(at: .immediate)
      }
      self.emitSafe("onTtsDone")
    }
  }

  func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {
    emitSafe("onTtsStart")
  }

  func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
    emitSafe("onTtsDone")
  }

  func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
    emitSafe("onTtsDone")
  }

  private func cleanupRecognition() {
    if audioEngine.isRunning {
      audioEngine.stop()
    }
    audioEngine.inputNode.removeTap(onBus: 0)
    recognitionRequest?.endAudio()
    recognitionRequest = nil
    recognitionTask?.cancel()
    recognitionTask = nil
    isListeningNow = false
  }

  @objc(startListening:)
  func startListening(_ language: String) {
    SFSpeechRecognizer.requestAuthorization { [weak self] authStatus in
      guard authStatus == .authorized else {
        DispatchQueue.main.async {
          self?.emitSafe("onSpeechError", body: ["error": "Speech recognition permission denied. Please allow Speech Recognition in iPhone Settings."])
        }
        return
      }

      AVAudioSession.sharedInstance().requestRecordPermission { granted in
        DispatchQueue.main.async {
          guard let self = self else { return }
          guard granted else {
            self.emitSafe("onSpeechError", body: ["error": "Microphone permission denied. Please enable Microphone access in iPhone Settings."])
            return
          }

          if self.synthesizer.isSpeaking {
            self.synthesizer.stopSpeaking(at: .immediate)
          }
          self.cleanupRecognition()

          let locale = Locale(identifier: language.isEmpty ? "en-IN" : language)
          self.speechRecognizer = SFSpeechRecognizer(locale: locale) ?? SFSpeechRecognizer(locale: Locale(identifier: "en-US"))
          guard let recognizer = self.speechRecognizer, recognizer.isAvailable else {
            self.emitSafe("onSpeechError", body: ["error": "Speech recognition service is currently unavailable."])
            return
          }

          let session = AVAudioSession.sharedInstance()
          try? session.setCategory(.playAndRecord, mode: .measurement, options: [.defaultToSpeaker, .allowBluetooth])
          try? session.setActive(true, options: [.notifyOthersOnDeactivation])

          let request = SFSpeechAudioBufferRecognitionRequest()
          request.shouldReportPartialResults = true
          self.recognitionRequest = request

          let inputNode = self.audioEngine.inputNode
          let recordingFormat = inputNode.outputFormat(forBus: 0)
          guard recordingFormat.sampleRate > 0 else {
            self.emitSafe("onSpeechError", body: ["error": "Microphone input hardware unavailable."])
            return
          }

          inputNode.removeTap(onBus: 0)
          inputNode.installTap(onBus: 0, bufferSize: 1024, format: recordingFormat) { [weak self] buffer, _ in
            guard let self = self else { return }
            self.recognitionRequest?.append(buffer)

            // Compute normalized RMS voice energy (~12 Hz) for reactive UI orb
            let now = Date().timeIntervalSince1970
            if now - self.lastLevelEmitTime >= 0.08,
               let channelData = buffer.floatChannelData?[0] {
              self.lastLevelEmitTime = now
              let frameCount = Int(buffer.frameLength)
              if frameCount > 0 {
                var sum: Float = 0
                for i in 0..<frameCount {
                  let sample = channelData[i]
                  sum += sample * sample
                }
                let rms = sqrt(sum / Float(frameCount))
                let normalized = min(1.0, max(0.0, rms * 10.0))
                DispatchQueue.main.async {
                  self.emitSafe("onAudioLevel", body: ["level": normalized])
                }
              }
            }
          }

          self.audioEngine.prepare()
          do {
            try self.audioEngine.start()
          } catch {
            self.cleanupRecognition()
            self.emitSafe("onSpeechError", body: ["error": error.localizedDescription])
            return
          }

          self.isListeningNow = true
          self.recognitionTask = recognizer.recognitionTask(with: request) { [weak self] result, error in
            guard let self = self else { return }
            if let result = result {
              let transcript = result.bestTranscription.formattedString
              self.emitSafe("onSpeechResult", body: [
                "transcript": transcript,
                "isFinal": result.isFinal
              ])
              if result.isFinal {
                self.cleanupRecognition()
                self.emitSafe("onSpeechEnd", body: ["transcript": transcript])
              }
            } else if let err = error, self.isListeningNow {
              let msg = err.localizedDescription
              self.cleanupRecognition()
              if msg.lowercased().contains("no speech") {
                self.emitSafe("onSpeechEnd", body: ["transcript": ""])
              } else {
                self.emitSafe("onSpeechError", body: ["error": msg])
              }
            }
          }
        }
      }
    }
  }

  @objc
  func stopListening() {
    DispatchQueue.main.async { [weak self] in
      guard let self = self else { return }
      if self.audioEngine.isRunning {
        self.audioEngine.stop()
      }
      self.audioEngine.inputNode.removeTap(onBus: 0)
      self.recognitionRequest?.endAudio()
      self.isListeningNow = false
    }
  }
}
