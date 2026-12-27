package com.ashirwadenterprises.user

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

object AshirwadNotificationSyncEngine {
  private const val ANDROID_CHANNEL_ID = "ashirwad_alerts"
  private const val MAX_AGE_MS = 72L * 60L * 60L * 1000L

  private data class ParsedNotif(
    val id: String,
    val title: String,
    val body: String,
    val category: String,
    val orderId: String?,
    val actionLink: String?,
    val createdAtMs: Long
  )

  fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    val existing = nm.getNotificationChannel(ANDROID_CHANNEL_ID)
    if (existing != null) return

    val channel = NotificationChannel(
      ANDROID_CHANNEL_ID,
      "Ashirwad Order & Alert Notifications",
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      description = "Order updates, dispatch OTP alerts, wallet credits, stock alerts, and distributor notices"
      enableLights(true)
      lightColor = Color.parseColor("#FF671F")
      enableVibration(true)
      vibrationPattern = longArrayOf(0L, 220L, 140L, 220L)
      setShowBadge(true)
    }
    nm.createNotificationChannel(channel)
  }

  private fun hasOsNotificationPermission(context: Context): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
        return false
      }
    }
    return NotificationManagerCompat.from(context).areNotificationsEnabled()
  }

  private fun httpGetJson(urlString: String, headers: Map<String, String>): String? {
    var conn: HttpURLConnection? = null
    return try {
      val url = URL(urlString)
      conn = (url.openConnection() as HttpURLConnection).apply {
        requestMethod = "GET"
        connectTimeout = 7000
        readTimeout = 8000
        setRequestProperty("Accept", "application/json")
        headers.forEach { (k, v) ->
          if (v.isNotBlank()) setRequestProperty(k, v)
        }
      }
      val code = conn.responseCode
      if (code in 200..299) {
        BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use { it.readText() }
      } else {
        null
      }
    } catch (_: Exception) {
      null
    } finally {
      try { conn?.disconnect() } catch (_: Exception) {}
    }
  }

  private fun parseIsoTimestampMs(raw: String?): Long {
    if (raw.isNullOrBlank()) return System.currentTimeMillis()
    val patterns = arrayOf(
      "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
      "yyyy-MM-dd'T'HH:mm:ss'Z'",
      "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
      "yyyy-MM-dd'T'HH:mm:ssXXX"
    )
    for (pattern in patterns) {
      try {
        val sdf = SimpleDateFormat(pattern, Locale.US).apply {
          timeZone = TimeZone.getTimeZone("UTC")
        }
        val d = sdf.parse(raw.trim())
        if (d != null) return d.time
      } catch (_: Exception) {}
    }
    return System.currentTimeMillis()
  }

  private fun parseRow(row: JSONObject): ParsedNotif? {
    val id = row.optString("id", "").trim()
    if (id.isEmpty()) return null
    if (row.optBoolean("is_read", false)) return null

    var rawMsg = row.optString("message", "").trim()
      .replace(Regex("pepsico\\s+india", RegexOption.IGNORE_CASE), "Ashirwad Enterprises")
      .replace(Regex("\\bpepsico\\b", RegexOption.IGNORE_CASE), "Ashirwad Enterprises")
      .replace(Regex("\\bpepsi\\s*wholesale\\b", RegexOption.IGNORE_CASE), "Ashirwad Enterprises")

    var actionLink = row.optString("action_link", "").trim().ifEmpty { null }
    val linkMatch = Regex("\\[ACTION_LINK:(.+?)]").find(rawMsg)
    if (linkMatch != null && actionLink == null) {
      actionLink = linkMatch.groupValues[1].trim()
    }
    val cleanRaw = rawMsg
      .replace(Regex("\\n?\\[ACTION_LINK:.+?]"), "")
      .replace(Regex("\\n{3,}"), "\n\n")
      .trim()

    val explicitTitle = row.optString("title", "").trim()
    var title = explicitTitle.ifEmpty { "Ashirwad Enterprises" }
    var category = "system"
    var body = cleanRaw

    val lines = cleanRaw.split("\n").map { it.trim() }.filter { it.isNotEmpty() }
    val firstLine = lines.firstOrNull().orEmpty()
    val lowerFirst = firstLine.lowercase(Locale.US)
    val lowerAll = cleanRaw.lowercase(Locale.US)

    when {
      cleanRaw.startsWith("[Festive Announcement]") -> {
        category = "announcement"
        title = "Festive Announcement"
        body = cleanRaw.removePrefix("[Festive Announcement]").trim()
      }
      cleanRaw.startsWith("[Account Alert]") || cleanRaw.startsWith("[Account Update]") -> {
        category = "account"
        title = "Account Approved / Alert"
        body = cleanRaw.replace(Regex("^\\[Account (?:Alert|Update)]"), "").trim()
      }
      cleanRaw.startsWith("[Order Update]") -> {
        category = "order"
        title = "Order Update"
        body = cleanRaw.removePrefix("[Order Update]").trim()
      }
      cleanRaw.startsWith("[Delivery Update]") -> {
        category = "delivery"
        title = "Delivery Update"
        body = cleanRaw.removePrefix("[Delivery Update]").trim()
      }
      cleanRaw.startsWith("[System Alert]") -> {
        category = "system"
        title = "System Notice"
        body = cleanRaw.removePrefix("[System Alert]").trim()
      }
      cleanRaw.startsWith("[Payment Notification]") -> {
        category = "payment"
        title = "Payment Update"
        body = cleanRaw.removePrefix("[Payment Notification]").trim()
      }
      cleanRaw.startsWith("[Inventory Update]") -> {
        category = "inventory"
        title = "Stock Update"
        body = cleanRaw.removePrefix("[Inventory Update]").trim()
      }
      lowerAll.contains("pre-order") && lowerAll.contains("available") -> {
        category = "order"
        title = "Pre-Order Ready for Dispatch"
      }
      lowerFirst.contains("out for delivery") || lowerFirst.contains("dispatched") -> {
        category = "delivery"
        title = if (lowerFirst.contains("dispatched")) "Order Dispatched" else "Out for Delivery"
        if (lines.size > 1) body = lines.drop(1).joinToString("\n")
      }
      lowerFirst.contains("order delivered") || lowerFirst.contains("delivered successfully") -> {
        category = "order"
        title = "Order Delivered"
        if (lines.size > 1) body = lines.drop(1).joinToString("\n")
      }
      lowerFirst.contains("order approved") || lowerFirst.contains("order confirmed") || lowerFirst.contains("order placed") -> {
        category = "order"
        title = if (lowerFirst.contains("approved")) "Order Approved" else "Order Confirmed"
        if (lines.size > 1) body = lines.drop(1).joinToString("\n")
      }
      lowerFirst.contains("order cancelled") || lowerFirst.contains("order rejected") -> {
        category = "order"
        title = if (lowerFirst.contains("rejected")) "Order Rejected" else "Order Cancelled"
        if (lines.size > 1) body = lines.drop(1).joinToString("\n")
      }
      lowerFirst.startsWith("stock update") || lowerAll.contains("inventory") -> {
        category = "inventory"
        title = "Stock Update"
      }
      lowerAll.contains("wallet") || lowerAll.contains("refund") -> {
        category = "wallet"
        title = if (lowerAll.contains("refund")) "Refund Update" else "Wallet Update"
      }
    }

    val orderIdMatch = Regex("#?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})", RegexOption.IGNORE_CASE).find(cleanRaw)
    val orderId = row.optString("order_id", "").trim().ifEmpty { orderIdMatch?.groupValues?.getOrNull(1) }
    val createdAtMs = parseIsoTimestampMs(row.optString("created_at", ""))

    return ParsedNotif(
      id = id,
      title = title,
      body = body.ifEmpty { cleanRaw }.ifEmpty { "You have a new update on Ashirwad Connect." },
      category = category,
      orderId = orderId,
      actionLink = actionLink,
      createdAtMs = createdAtMs
    )
  }

  private fun fetchUnreadRows(context: Context, userId: String): List<JSONObject> {
    val token = AshirwadNotificationPrefs.getAccessToken(context)
    val apiBase = AshirwadNotificationPrefs.getApiBaseUrl(context)
    val encodedUid = URLEncoder.encode(userId, "UTF-8")

    // 1. Primary: Backend API endpoint
    val backendHeaders = mutableMapOf("x-user-id" to userId)
    if (token.isNotBlank()) backendHeaders["Authorization"] = "Bearer $token"

    val backendJson = httpGetJson("$apiBase/api/notifications/$encodedUid", backendHeaders)
    if (!backendJson.isNullOrBlank()) {
      try {
        val arr = if (backendJson.trimStart().startsWith("[")) {
          JSONArray(backendJson)
        } else {
          JSONObject(backendJson).optJSONArray("notifications")
        }
        if (arr != null && arr.length() > 0) {
          val list = ArrayList<JSONObject>(arr.length())
          for (i in 0 until arr.length()) {
            arr.optJSONObject(i)?.let { list.add(it) }
          }
          return list
        }
      } catch (_: Exception) {}
    }

    // 2. Direct Supabase REST fallback (works even if Vercel cold start lags)
    val supaUrl = AshirwadNotificationPrefs.getSupabaseUrl(context)
    val supaAnon = AshirwadNotificationPrefs.getSupabaseAnonKey(context)
    if (supaUrl.isNotBlank() && supaAnon.isNotBlank()) {
      val bearer = token.ifBlank { supaAnon }
      val restUrl =
        "$supaUrl/rest/v1/notifications?user_id=eq.$encodedUid&is_read=eq.false&order=created_at.desc&limit=15&select=id,user_id,message,is_read,created_at"
      val supaJson = httpGetJson(
        restUrl,
        mapOf(
          "apikey" to supaAnon,
          "Authorization" to "Bearer $bearer"
        )
      )
      if (!supaJson.isNullOrBlank()) {
        try {
          val arr = JSONArray(supaJson)
          val list = ArrayList<JSONObject>(arr.length())
          for (i in 0 until arr.length()) {
            arr.optJSONObject(i)?.let { list.add(it) }
          }
          return list
        } catch (_: Exception) {}
      }
    }

    return emptyList()
  }

  private fun showSystemNotification(context: Context, notif: ParsedNotif, soundEnabled: Boolean) {
    ensureChannel(context)

    val launchIntent = (context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?: Intent(context, MainActivity::class.java)).apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_NEW_TASK
      putExtra("notificationId", notif.id)
      putExtra("screen", if (notif.category == "order") "Orders" else "Notifications")
      if (!notif.orderId.isNullOrBlank()) putExtra("orderId", notif.orderId)
      if (!notif.actionLink.isNullOrBlank()) putExtra("actionLink", notif.actionLink)
    }

    val pendingIntent = PendingIntent.getActivity(
      context,
      notif.id.hashCode(),
      launchIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val largeIcon = try {
      BitmapFactory.decodeResource(context.resources, R.mipmap.ic_launcher)
    } catch (_: Exception) {
      null
    }

    val builder = NotificationCompat.Builder(context, ANDROID_CHANNEL_ID)
      .setSmallIcon(R.mipmap.ic_launcher)
      .apply {
        if (largeIcon != null) setLargeIcon(largeIcon)
      }
      .setContentTitle(notif.title)
      .setContentText(notif.body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(notif.body))
      .setColor(Color.parseColor("#FF671F"))
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .setAutoCancel(true)
      .setContentIntent(pendingIntent)

    if (soundEnabled) {
      builder.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION))
      builder.setDefaults(NotificationCompat.DEFAULT_VIBRATE or NotificationCompat.DEFAULT_LIGHTS)
    } else {
      builder.setSilent(true)
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) {
      return
    }
    NotificationManagerCompat.from(context).notify(notif.id.hashCode(), builder.build())
  }

  @Synchronized
  fun syncNow(context: Context): Int {
    val appCtx = context.applicationContext
    if (!AshirwadNotificationPrefs.isPushEnabled(appCtx)) return 0
    val userId = AshirwadNotificationPrefs.getUserId(appCtx)
    if (userId.isBlank()) return 0
    if (!hasOsNotificationPermission(appCtx)) return 0

    val rows = fetchUnreadRows(appCtx, userId)
    if (rows.isEmpty()) return 0

    val deliveredIds = AshirwadNotificationPrefs.getDeliveredIds(appCtx)
    val soundEnabled = AshirwadNotificationPrefs.isSoundEnabled(appCtx)
    val now = System.currentTimeMillis()
    val newlyDelivered = ArrayList<String>()
    var shownCount = 0

    for (row in rows) {
      val parsed = parseRow(row) ?: continue
      if (deliveredIds.contains(parsed.id)) continue
      if (now - parsed.createdAtMs >= MAX_AGE_MS) continue

      showSystemNotification(appCtx, parsed, soundEnabled)
      newlyDelivered.add(parsed.id)
      shownCount += 1
      if (shownCount >= 3) break
    }

    if (newlyDelivered.isNotEmpty()) {
      AshirwadNotificationPrefs.markDelivered(appCtx, newlyDelivered)
    }
    return shownCount
  }
}
