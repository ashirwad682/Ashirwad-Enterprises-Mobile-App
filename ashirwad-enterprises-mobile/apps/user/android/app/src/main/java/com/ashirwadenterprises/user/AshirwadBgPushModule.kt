package com.ashirwadenterprises.user

import android.os.Build
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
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
  fun getSystemInsets(promise: Promise) {
    try {
      val (topDp, bottomDp) = resolveCurrentInsetsDp()
      val map = Arguments.createMap().apply {
        putDouble("top", topDp)
        putDouble("bottom", bottomDp)
      }
      promise.resolve(map)
    } catch (_: Exception) {
      val map = Arguments.createMap().apply {
        putDouble("top", cachedTopDp)
        putDouble("bottom", cachedBottomDp)
      }
      promise.resolve(map)
    }
  }

  override fun getConstants(): MutableMap<String, Any> {
    val (topDp, bottomDp) = resolveCurrentInsetsDp()
    return hashMapOf(
      "initialTopInset" to topDp,
      "initialBottomInset" to bottomDp
    )
  }

  private fun resolveCurrentInsetsDp(): Pair<Double, Double> {
    val density = reactCtx.resources.displayMetrics.density.coerceAtLeast(1f)
    try {
      val decor = currentActivity?.window?.decorView
      if (decor != null) {
        val insets = ViewCompat.getRootWindowInsets(decor)
        if (insets != null) {
          val sys = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
          val nav = insets.getInsets(WindowInsetsCompat.Type.navigationBars())
          val topDp = (sys.top / density).toDouble()
          val bottomDp = (nav.bottom / density).toDouble()
          updateCachedInsets(topDp, bottomDp)
          return Pair(topDp, bottomDp)
        }
      }
    } catch (_: Exception) {}

    if (cachedTopDp > 0.0 || cachedBottomDp > 0.0) {
      return Pair(cachedTopDp, cachedBottomDp)
    }

    var fallbackTop = 28.0
    var fallbackBottom = if (Build.VERSION.SDK_INT >= 35) 24.0 else 0.0
    try {
      val statusId = reactCtx.resources.getIdentifier("status_bar_height", "dimen", "android")
      if (statusId > 0) {
        fallbackTop = (reactCtx.resources.getDimensionPixelSize(statusId) / density).toDouble()
      }
      if (Build.VERSION.SDK_INT >= 35) {
        val navId = reactCtx.resources.getIdentifier("navigation_bar_height", "dimen", "android")
        if (navId > 0) {
          fallbackBottom = (reactCtx.resources.getDimensionPixelSize(navId) / density).toDouble()
        }
      }
    } catch (_: Exception) {}
    return Pair(fallbackTop, fallbackBottom)
  }

  @ReactMethod
  fun addListener(eventName: String?) {}

  @ReactMethod
  fun removeListeners(count: Int) {}

  companion object {
    @Volatile
    private var cachedTopDp: Double = 0.0
    @Volatile
    private var cachedBottomDp: Double = 0.0

    fun updateCachedInsets(topDp: Double, bottomDp: Double) {
      cachedTopDp = topDp
      cachedBottomDp = bottomDp
    }
  }
}

class AshirwadBgPushPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(AshirwadBgPushModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
