package com.ashirwadenterprises.user

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray

object AshirwadNotificationPrefs {
  private const val PREFS_NAME = "ashirwad_bg_notif_prefs"
  private const val KEY_USER_ID = "user_id"
  private const val KEY_ACCESS_TOKEN = "access_token"
  private const val KEY_PUSH_ENABLED = "push_enabled"
  private const val KEY_SOUND_ENABLED = "sound_enabled"
  private const val KEY_SUPABASE_URL = "supabase_url"
  private const val KEY_SUPABASE_ANON_KEY = "supabase_anon_key"
  private const val KEY_API_BASE_URL = "api_base_url"
  private const val KEY_DELIVERED_IDS = "delivered_ids"

  const val DEFAULT_SUPABASE_URL = "https://kfhgdhjqzszsllhbfzbe.supabase.co"
  const val DEFAULT_API_BASE_URL = "https://pepsico-backend.vercel.app"

  private fun prefs(context: Context): SharedPreferences =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  @Synchronized
  fun saveConfig(
    context: Context,
    userId: String?,
    accessToken: String?,
    pushEnabled: Boolean,
    soundEnabled: Boolean,
    supabaseUrl: String?,
    supabaseAnonKey: String?,
    apiBaseUrl: String?
  ) {
    prefs(context).edit().apply {
      putString(KEY_USER_ID, userId?.trim().orEmpty())
      if (!accessToken.isNullOrBlank()) {
        putString(KEY_ACCESS_TOKEN, accessToken.trim())
      } else if (userId.isNullOrBlank()) {
        remove(KEY_ACCESS_TOKEN)
      }
      putBoolean(KEY_PUSH_ENABLED, pushEnabled)
      putBoolean(KEY_SOUND_ENABLED, soundEnabled)
      if (!supabaseUrl.isNullOrBlank()) putString(KEY_SUPABASE_URL, supabaseUrl.trim().trimEnd('/'))
      if (!supabaseAnonKey.isNullOrBlank()) putString(KEY_SUPABASE_ANON_KEY, supabaseAnonKey.trim())
      if (!apiBaseUrl.isNullOrBlank()) putString(KEY_API_BASE_URL, apiBaseUrl.trim().trimEnd('/'))
    }.apply()
  }

  fun getUserId(context: Context): String = prefs(context).getString(KEY_USER_ID, "")?.trim().orEmpty()
  fun getAccessToken(context: Context): String = prefs(context).getString(KEY_ACCESS_TOKEN, "")?.trim().orEmpty()
  fun isPushEnabled(context: Context): Boolean = prefs(context).getBoolean(KEY_PUSH_ENABLED, true)
  fun isSoundEnabled(context: Context): Boolean = prefs(context).getBoolean(KEY_SOUND_ENABLED, true)
  fun getSupabaseUrl(context: Context): String =
    prefs(context).getString(KEY_SUPABASE_URL, DEFAULT_SUPABASE_URL)?.trim().takeUnless { it.isNullOrBlank() } ?: DEFAULT_SUPABASE_URL
  fun getSupabaseAnonKey(context: Context): String =
    prefs(context).getString(KEY_SUPABASE_ANON_KEY, "")?.trim().orEmpty()
  fun getApiBaseUrl(context: Context): String =
    prefs(context).getString(KEY_API_BASE_URL, DEFAULT_API_BASE_URL)?.trim().takeUnless { it.isNullOrBlank() } ?: DEFAULT_API_BASE_URL

  @Synchronized
  fun getDeliveredIds(context: Context): MutableSet<String> {
    val raw = prefs(context).getString(KEY_DELIVERED_IDS, null) ?: return mutableSetOf()
    return try {
      val arr = JSONArray(raw)
      val out = LinkedHashSet<String>()
      for (i in 0 until arr.length()) {
        val item = arr.optString(i, "").trim()
        if (item.isNotEmpty()) out.add(item)
      }
      out
    } catch (_: Exception) {
      mutableSetOf()
    }
  }

  @Synchronized
  fun markDelivered(context: Context, ids: Collection<String>) {
    if (ids.isEmpty()) return
    val current = getDeliveredIds(context).toMutableList()
    for (id in ids) {
      val clean = id.trim()
      if (clean.isNotEmpty() && !current.contains(clean)) {
        current.add(clean)
      }
    }
    val trimmed = if (current.size > 160) current.takeLast(160) else current
    val arr = JSONArray()
    trimmed.forEach { arr.put(it) }
    prefs(context).edit().putString(KEY_DELIVERED_IDS, arr.toString()).apply()
  }
}
