package com.ashirwadenterprises.user

import android.content.ComponentName
import android.content.pm.PackageManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class FestivalIconModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "FestivalIconModule"

  companion object {
    private const val DEFAULT_ACTIVE_KEY = "AppIconChristmas"

    private val ICON_ALIASES: Map<String, String> = mapOf(
      "AppIconDefault" to "com.ashirwadenterprises.user.MainActivityDefault",
      "AppIconNewYear" to "com.ashirwadenterprises.user.MainActivityNewYear",
      "AppIconMakarSankranti" to "com.ashirwadenterprises.user.MainActivityMakarSankranti",
      "AppIconGuruGobindSingh" to "com.ashirwadenterprises.user.MainActivityGuruGobindSingh",
      "AppIconTricolor" to "com.ashirwadenterprises.user.MainActivityTricolor",
      "AppIconHoli" to "com.ashirwadenterprises.user.MainActivityHoli",
      "AppIconRakshaBandhan" to "com.ashirwadenterprises.user.MainActivityRakshaBandhan",
      "AppIconGaneshChaturthi" to "com.ashirwadenterprises.user.MainActivityGaneshChaturthi",
      "AppIconDussehra" to "com.ashirwadenterprises.user.MainActivityDussehra",
      "AppIconDiwali" to "com.ashirwadenterprises.user.MainActivityDiwali",
      "AppIconChristmas" to "com.ashirwadenterprises.user.MainActivityChristmas"
    )
  }

  private fun normalizeKey(iconName: String?): String {
    if (iconName.isNullOrBlank() || iconName == "primary") {
      return "AppIconDefault"
    }
    return if (ICON_ALIASES.containsKey(iconName)) iconName else "AppIconDefault"
  }

  private fun isAliasCurrentlyEnabled(
    pm: PackageManager,
    key: String,
    className: String
  ): Boolean {
    val state = pm.getComponentEnabledSetting(
      ComponentName(reactApplicationContext, className)
    )
    return when (state) {
      PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
      PackageManager.COMPONENT_ENABLED_STATE_DISABLED -> false
      PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> key == DEFAULT_ACTIVE_KEY
      else -> false
    }
  }

  @ReactMethod
  fun getCurrentIcon(promise: Promise) {
    try {
      val pm = reactApplicationContext.packageManager
      for ((key, className) in ICON_ALIASES) {
        if (isAliasCurrentlyEnabled(pm, key, className)) {
          promise.resolve(key)
          return
        }
      }
      promise.resolve(DEFAULT_ACTIVE_KEY)
    } catch (e: Exception) {
      promise.resolve("primary")
    }
  }

  @ReactMethod
  fun setFestivalIcon(iconName: String?, promise: Promise) {
    try {
      val targetKey = normalizeKey(iconName)
      val targetClass = ICON_ALIASES[targetKey] ?: ICON_ALIASES.getValue("AppIconDefault")
      val pm = reactApplicationContext.packageManager

      val alreadyTargetEnabled = isAliasCurrentlyEnabled(pm, targetKey, targetClass)
      val othersDisabled = ICON_ALIASES.entries.all { (k, cls) ->
        k == targetKey || !isAliasCurrentlyEnabled(pm, k, cls)
      }

      if (alreadyTargetEnabled && othersDisabled) {
        val result = Arguments.createMap().apply {
          putBoolean("changed", false)
          putString("icon", targetKey)
        }
        promise.resolve(result)
        return
      }

      // Enable the target launcher alias BEFORE disabling previous aliases so launcher state stays valid
      pm.setComponentEnabledSetting(
        ComponentName(reactApplicationContext, targetClass),
        PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
        PackageManager.DONT_KILL_APP
      )

      for ((key, className) in ICON_ALIASES) {
        if (key != targetKey) {
          pm.setComponentEnabledSetting(
            ComponentName(reactApplicationContext, className),
            PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP
          )
        }
      }

      val result = Arguments.createMap().apply {
        putBoolean("changed", true)
        putString("icon", targetKey)
      }
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("ICON_CHANGE_FAILED", e.message ?: "Unable to switch app icon", e)
    }
  }
}
