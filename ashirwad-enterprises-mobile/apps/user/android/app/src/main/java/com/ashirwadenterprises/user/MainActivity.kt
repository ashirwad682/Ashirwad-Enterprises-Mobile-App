package com.ashirwadenterprises.user

import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.bridge.Arguments
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.facebook.react.modules.core.DeviceEventManagerModule

import expo.modules.ReactActivityDelegateWrapper

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // Set the theme to AppTheme BEFORE onCreate to support
    // coloring the background, status bar, and navigation bar.
    // This is required for expo-splash-screen.
    setTheme(R.style.AppTheme);
    super.onCreate(null)
    try {
      ViewCompat.setOnApplyWindowInsetsListener(window.decorView) { view, insets ->
        val sysBars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
        val navBars = insets.getInsets(WindowInsetsCompat.Type.navigationBars())
        val density = resources.displayMetrics.density.coerceAtLeast(1f)
        val topDp = (sysBars.top / density).toDouble()
        val bottomDp = (navBars.bottom / density).toDouble()
        AshirwadBgPushModule.updateCachedInsets(topDp, bottomDp)
        try {
          val ctx = reactInstanceManager?.currentReactContext
          if (ctx != null && ctx.hasActiveReactInstance()) {
            val payload = Arguments.createMap().apply {
              putDouble("top", topDp)
              putDouble("bottom", bottomDp)
            }
            ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
              .emit("AshirwadSystemInsets", payload)
          }
        } catch (_: Exception) {}
        ViewCompat.onApplyWindowInsets(view, insets)
      }
    } catch (_: Exception) {}
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    val notifId = intent.getStringExtra("notificationId")
    val screen = intent.getStringExtra("screen")
    if (!notifId.isNullOrBlank() || !screen.isNullOrBlank()) {
      try {
        val ctx = reactInstanceManager?.currentReactContext
        if (ctx != null && ctx.hasActiveReactInstance()) {
          val map = Arguments.createMap().apply {
            if (!notifId.isNullOrBlank()) putString("notificationId", notifId)
            if (!screen.isNullOrBlank()) putString("screen", screen)
            intent.getStringExtra("orderId")?.takeIf { it.isNotBlank() }?.let { putString("orderId", it) }
            intent.getStringExtra("actionLink")?.takeIf { it.isNotBlank() }?.let { putString("actionLink", it) }
          }
          ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("AshirwadBgNotificationTap", map)
        }
      } catch (_: Exception) {}
    }
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "main"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate {
    return ReactActivityDelegateWrapper(
          this,
          BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
          object : DefaultReactActivityDelegate(
              this,
              mainComponentName,
              fabricEnabled
          ){})
  }

  /**
    * Align the back button behavior with Android S
    * where moving root activities to background instead of finishing activities.
    * @see <a href="https://developer.android.com/reference/android/app/Activity#onBackPressed()">onBackPressed</a>
    */
  override fun invokeDefaultOnBackPressed() {
      if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R) {
          if (!moveTaskToBack(false)) {
              // For non-root activities, use the default implementation to finish them.
              super.invokeDefaultOnBackPressed()
          }
          return
      }

      // Use the default back button implementation on Android S
      // because it's doing more than [Activity.moveTaskToBack] in fact.
      super.invokeDefaultOnBackPressed()
  }
}
