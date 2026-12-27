package com.ashirwadenterprises.user

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.core.content.ContextCompat
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.uimanager.ViewManager
import java.util.Locale

class AshirwadVoiceModule(private val reactCtx: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactCtx), TextToSpeech.OnInitListener {

  private var tts: TextToSpeech? = null
  private var ttsReady = false
  private var pendingSpeakText: String? = null
  private var recognizer: SpeechRecognizer? = null
  private val mainHandler = Handler(Looper.getMainLooper())

  override fun getName(): String = "AshirwadVoiceModule"

  init {
    mainHandler.post {
      try {
        tts = TextToSpeech(reactCtx, this)
      } catch (_: Exception) {}
    }
  }

  override fun onInit(status: Int) {
    if (status == TextToSpeech.SUCCESS) {
      tts?.language = Locale("en", "IN")
      ttsReady = true
      tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
        override fun onStart(utteranceId: String?) {
          emitEvent("onTtsStart", Arguments.createMap())
        }
        override fun onDone(utteranceId: String?) {
          emitEvent("onTtsDone", Arguments.createMap())
        }
        @Deprecated("Deprecated in Java")
        override fun onError(utteranceId: String?) {
          emitEvent("onTtsDone", Arguments.createMap())
        }
      })
      pendingSpeakText?.let {
        pendingSpeakText = null
        speak(it, "en-IN")
      }
    }
  }

  private fun emitEvent(eventName: String, params: WritableMap) {
    if (reactCtx.hasActiveReactInstance()) {
      reactCtx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit(eventName, params)
    }
  }

  @ReactMethod
  fun addListener(eventName: String?) {}

  @ReactMethod
  fun removeListeners(count: Int) {}

  @ReactMethod
  fun speak(text: String, language: String?) {
    mainHandler.post {
      val clean = text.trim()
      if (clean.isEmpty()) {
        emitEvent("onTtsDone", Arguments.createMap())
        return@post
      }
      if (!ttsReady) {
        pendingSpeakText = clean
        return@post
      }
      val locale = if (!language.isNullOrBlank() && language.lowercase().contains("in")) Locale("en", "IN") else Locale.US
      tts?.language = locale
      val params = Bundle()
      tts?.speak(clean, TextToSpeech.QUEUE_FLUSH, params, "ashirwad_utt_${System.currentTimeMillis()}")
    }
  }

  @ReactMethod
  fun stopSpeaking() {
    mainHandler.post {
      tts?.stop()
      emitEvent("onTtsDone", Arguments.createMap())
    }
  }

  @ReactMethod
  fun startListening(language: String?) {
    mainHandler.post {
      val hasPerm = ContextCompat.checkSelfPermission(reactCtx, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
      if (!hasPerm) {
        val map = Arguments.createMap()
        map.putString("error", "Microphone permission required. Allow Microphone access in App Settings.")
        emitEvent("onSpeechError", map)
        return@post
      }
      if (!SpeechRecognizer.isRecognitionAvailable(reactCtx)) {
        val map = Arguments.createMap()
        map.putString("error", "Speech recognition is not available on this device.")
        emitEvent("onSpeechError", map)
        return@post
      }
      try {
        recognizer?.destroy()
        recognizer = SpeechRecognizer.createSpeechRecognizer(reactCtx)
        recognizer?.setRecognitionListener(object : RecognitionListener {
          override fun onReadyForSpeech(params: Bundle?) {}
          override fun onBeginningOfSpeech() {}
          override fun onRmsChanged(rmsdB: Float) {
            val normalized = ((rmsdB + 2f) / 10f).coerceIn(0f, 1f).toDouble()
            val map = Arguments.createMap()
            map.putDouble("level", normalized)
            emitEvent("onAudioLevel", map)
          }
          override fun onBufferReceived(buffer: ByteArray?) {}
          override fun onEndOfSpeech() {}
          override fun onError(error: Int) {
            val map = Arguments.createMap()
            map.putString("error", "Could not recognize speech (code $error).")
            emitEvent("onSpeechError", map)
          }
          override fun onResults(results: Bundle?) {
            val list = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            val txt = list?.firstOrNull() ?: ""
            val map = Arguments.createMap()
            map.putString("transcript", txt)
            map.putBoolean("isFinal", true)
            emitEvent("onSpeechResult", map)
            val endMap = Arguments.createMap()
            endMap.putString("transcript", txt)
            emitEvent("onSpeechEnd", endMap)
          }
          override fun onPartialResults(partialResults: Bundle?) {
            val list = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            val txt = list?.firstOrNull() ?: ""
            val map = Arguments.createMap()
            map.putString("transcript", txt)
            map.putBoolean("isFinal", false)
            emitEvent("onSpeechResult", map)
          }
          override fun onEvent(eventType: Int, params: Bundle?) {}
        })
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
          putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
          putExtra(RecognizerIntent.EXTRA_LANGUAGE, language ?: "en-IN")
          putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        }
        recognizer?.startListening(intent)
      } catch (ex: Exception) {
        val map = Arguments.createMap()
        map.putString("error", ex.message ?: "Failed to start microphone listening.")
        emitEvent("onSpeechError", map)
      }
    }
  }

  @ReactMethod
  fun stopListening() {
    mainHandler.post {
      try {
        recognizer?.stopListening()
      } catch (_: Exception) {}
    }
  }
}

class AshirwadVoicePackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(AshirwadVoiceModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
