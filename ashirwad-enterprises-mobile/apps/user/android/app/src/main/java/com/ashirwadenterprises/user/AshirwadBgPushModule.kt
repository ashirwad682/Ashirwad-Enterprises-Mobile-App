package com.ashirwadenterprises.user

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.uimanager.ViewManager
import java.util.concurrent.Executors

class AshirwadBgPushModule(private val reactCtx: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactCtx) {

  private val executor = Executors.newSingleThreadExecutor()

  override fun getName(): String = "AshirwadBgPush"

  @ReactMethod
  fun configure(config: ReadableMap?) {
    if (config == null) return
    val userId = if (config.hasKey("userId") && !config.isNull("userId")) config.getString("userId") else ""
    val accessToken = if (config.hasKey("accessToken") && !config.isNull("accessToken")) config.getString("accessToken") else ""
    val pushEnabled = if (config.hasKey("pushEnabled") && !config.isNull("pushEnabled")) config.getBoolean("pushEnabled") else true
    val soundEnabled = if (config.hasKey("soundEnabled") && !config.isNull("soundEnabled")) config.getBoolean("soundEnabled") else true
    val supabaseUrl = if (config.hasKey("supabaseUrl") && !config.isNull("supabaseUrl")) config.getString("supabaseUrl") else null
    val supabaseAnonKey = if (config.hasKey("supabaseAnonKey") && !config.isNull("supabaseAnonKey")) config.getString("supabaseAnonKey") else null
    val apiBaseUrl = if (config.hasKey("apiBaseUrl") && !config.isNull("apiBaseUrl")) config.getString("apiBaseUrl") else null

    AshirwadNotificationPrefs.saveConfig(
      reactCtx,
      userId,
      accessToken,
      pushEnabled,
      soundEnabled,
      supabaseUrl,
      supabaseAnonKey,
      apiBaseUrl
    )

    if (config.hasKey("deliveredIds") && !config.isNull("deliveredIds")) {
      config.getArray("deliveredIds")?.let { arr ->
        val ids = ArrayList<String>(arr.size())
        for (i in 0 until arr.size()) {
          val id = arr.getString(i)?.trim()
          if (!id.isNullOrEmpty()) ids.add(id)
        }
        AshirwadNotificationPrefs.markDelivered(reactCtx, ids)
      }
    }

    AshirwadNotificationAlarmReceiver.ensureScheduledFromPrefs(reactCtx)
  }

  @ReactMethod
  fun markDeliveredIds(ids: ReadableArray?) {
    if (ids == null) return
    val list = ArrayList<String>(ids.size())
    for (i in 0 until ids.size()) {
      val id = ids.getString(i)?.trim()
      if (!id.isNullOrEmpty()) list.add(id)
    }
    AshirwadNotificationPrefs.markDelivered(reactCtx, list)
  }

  @ReactMethod
  fun triggerImmediateSync() {
    executor.execute {
      try {
        AshirwadNotificationSyncEngine.syncNow(reactCtx)
      } catch (_: Exception) {}
    }
  }

  @ReactMethod
  fun consumeInitialNotificationTap(promise: Promise) {
    try {
      val activity = currentActivity
      val intent = activity?.intent
      val notifId = intent?.getStringExtra("notificationId")
      val screen = intent?.getStringExtra("screen")
      if (notifId.isNullOrBlank() && screen.isNullOrBlank()) {
        promise.resolve(null)
        return
      }
      val map = Arguments.createMap().apply {
        if (!notifId.isNullOrBlank()) putString("notificationId", notifId)
        if (!screen.isNullOrBlank()) putString("screen", screen)
        intent?.getStringExtra("orderId")?.takeIf { it.isNotBlank() }?.let { putString("orderId", it) }
        intent?.getStringExtra("actionLink")?.takeIf { it.isNotBlank() }?.let { putString("actionLink", it) }
      }
      intent?.removeExtra("notificationId")
      intent?.removeExtra("screen")
      intent?.removeExtra("orderId")
      intent?.removeExtra("actionLink")
      promise.resolve(map)
    } catch (_: Exception) {
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun addListener(eventName: String?) {}

  @ReactMethod
  fun removeListeners(count: Int) {}
}

class AshirwadBgPushPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(AshirwadBgPushModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
