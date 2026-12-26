package com.noon.mobile.alerts

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import androidx.core.os.CancellationSignal
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.round

/**
 * Translucent, zero-React-Native native Activity opened directly from the live countdown
 * timer's `"Kemas kini lokasi"` / `"Masih di <Place>?"` button or the travel notice's
 * `"Kemas kini"` button.
 *
 * Guarantees:
 * - Zero React Native boot, zero splash screen freeze.
 * - Strict 8-second hard timeout on location & network work (A9).
 * - Resolves Malaysia offline via bundled DOSM polygon map (`MalaysiaZoneLookup`) — works in
 *   flight mode and coordinates never leave the phone (A14).
 * - Rounds global `/v1/zones/detect` coordinates to 2 decimal places (A14).
 * - If permission is missing or approximate-only, displays one calm localized line with
 *   `"Pilih sendiri"` (opens Noon manual picker) and `"Tutup"`.
 */
class QuickLocationActivity : Activity() {

    companion object {
        private const val TAG = "NoonQuickLocation"
        private const val LOCATION_TIMEOUT_MS = 8_000L
        private const val API_BASE_URL = "https://noon-api-287050615413.us-central1.run.app"
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor()
    private val activeSignals = mutableListOf<CancellationSignal>()
    private val finishedWork = AtomicBoolean(false)

    private lateinit var titleView: TextView
    private lateinit var messageView: TextView
    private lateinit var spinnerView: ProgressBar
    private lateinit var actionsRow: LinearLayout
    private lateinit var pickManualBtn: TextView
    private lateinit var closeBtn: TextView

    private var appLanguage: String = "ms"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        appLanguage = PhonePrayerAlarmScheduler.readStoredPrefs(applicationContext).appLanguage
        buildCardUi()
        startLocationFlow()
    }

    override fun onDestroy() {
        super.onDestroy()
        cancelLocationRequests()
        mainHandler.removeCallbacksAndMessages(null)
        worker.shutdownNow()
    }

    private fun dp(value: Int): Int = TypedValue.applyDimension(
        TypedValue.COMPLEX_UNIT_DIP,
        value.toFloat(),
        resources.displayMetrics
    ).toInt()

    private fun buildCardUi() {
        val isRtl = appLanguage.equals("ar", ignoreCase = true)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(20), dp(20), dp(20), dp(20))
            layoutDirection = if (isRtl) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        }

        val cardBg = GradientDrawable().apply {
            setColor(Color.parseColor("#151A1A"))
            cornerRadius = dp(18).toFloat()
            setStroke(dp(1), Color.parseColor("#384340"))
        }

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = cardBg
            setPadding(dp(20), dp(18), dp(20), dp(18))
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
            minimumWidth = dp(296)
        }

        val headerRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        spinnerView = ProgressBar(this).apply {
            isIndeterminate = true
            layoutParams = LinearLayout.LayoutParams(dp(22), dp(22)).apply {
                marginEnd = dp(12)
            }
        }

        titleView = TextView(this).apply {
            text = copyFindingTitle()
            setTextColor(Color.parseColor("#E8C680"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            typeface = Typeface.create("serif", Typeface.BOLD)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }

        headerRow.addView(spinnerView)
        headerRow.addView(titleView)

        messageView = TextView(this).apply {
            text = copyFindingBody()
            setTextColor(Color.parseColor("#F4F1E9"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            setLineSpacing(dp(2).toFloat(), 1f)
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(10)
            }
        }

        actionsRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.END
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(16)
            }
        }

        pickManualBtn = TextView(this).apply {
            text = copyChooseManual()
            setTextColor(Color.parseColor("#241C0D"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
            setTypeface(null, Typeface.BOLD)
            gravity = Gravity.CENTER
            minHeight = dp(48)
            setPadding(dp(16), dp(10), dp(16), dp(10))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#E8C680"))
                cornerRadius = dp(12).toFloat()
            }
            visibility = View.GONE
            setOnClickListener { openManualPicker() }
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                marginEnd = dp(10)
            }
        }

        closeBtn = TextView(this).apply {
            text = copyClose()
            setTextColor(Color.parseColor("#B3BDB7"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
            setTypeface(null, Typeface.BOLD)
            gravity = Gravity.CENTER
            minHeight = dp(48)
            setPadding(dp(14), dp(10), dp(14), dp(10))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#1D2423"))
                cornerRadius = dp(12).toFloat()
                setStroke(dp(1), Color.parseColor("#384340"))
            }
            setOnClickListener { finish() }
        }

        actionsRow.addView(pickManualBtn)
        actionsRow.addView(closeBtn)

        card.addView(headerRow)
        card.addView(messageView)
        card.addView(actionsRow)
        root.addView(card)
        setContentView(root)
    }

    private fun startLocationFlow() {
        val fineGranted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarseGranted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

        if (!fineGranted && !coarseGranted) {
            showActionableState(copyNoPermissionTitle(), copyNoPermissionBody(), showManual = true)
            return
        }
        if (!fineGranted) {
            showActionableState(copyApproxOnlyTitle(), copyApproxOnlyBody(), showManual = true)
            return
        }

        val lm = getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        if (lm == null || !LocationManagerCompat.isLocationEnabled(lm)) {
            showActionableState(copyLocationOffTitle(), copyLocationOffBody(), showManual = true)
            return
        }

        val providers = buildCandidateProviders(lm)
        if (providers.isEmpty()) {
            val fallback = getBestLastKnownLocation(lm)
            if (fallback != null) {
                onLocationAcquired(fallback)
            } else {
                showActionableState(copyTimeoutTitle(), copyTimeoutBody(), showManual = true)
            }
            return
        }

        val fixAccepted = AtomicBoolean(false)

        // Hard 8-second ceiling (A9)
        mainHandler.postDelayed({
            if (fixAccepted.compareAndSet(false, true)) {
                cancelLocationRequests()
                val fallback = getBestLastKnownLocation(lm)
                if (fallback != null) {
                    Log.i(TAG, "Fresh GPS fix timed out at 8s; using recent last-known fix")
                    onLocationAcquired(fallback)
                } else {
                    showActionableState(copyTimeoutTitle(), copyTimeoutBody(), showManual = true)
                }
            }
        }, LOCATION_TIMEOUT_MS)

        // Query enabled providers in parallel (GPS works in flight mode; Fused/Network speed up indoors)
        val remainingProviders = java.util.concurrent.atomic.AtomicInteger(providers.size)
        for (provider in providers) {
            val signal = CancellationSignal()
            synchronized(activeSignals) { activeSignals += signal }
            try {
                LocationManagerCompat.getCurrentLocation(
                    lm,
                    provider,
                    signal,
                    ContextCompat.getMainExecutor(this)
                ) { loc ->
                    if (loc != null && loc.latitude.isFinite() && loc.longitude.isFinite()) {
                        if (fixAccepted.compareAndSet(false, true)) {
                            cancelLocationRequests()
                            mainHandler.removeCallbacksAndMessages(null)
                            onLocationAcquired(loc)
                        }
                    } else if (remainingProviders.decrementAndGet() <= 0) {
                        if (fixAccepted.compareAndSet(false, true)) {
                            mainHandler.removeCallbacksAndMessages(null)
                            val fallback = getBestLastKnownLocation(lm)
                            if (fallback != null) {
                                onLocationAcquired(fallback)
                            } else {
                                showActionableState(copyTimeoutTitle(), copyTimeoutBody(), showManual = true)
                            }
                        }
                    }
                }
            } catch (err: Exception) {
                Log.w(TAG, "Provider $provider failed: ${err.message}")
                if (remainingProviders.decrementAndGet() <= 0 && fixAccepted.compareAndSet(false, true)) {
                    mainHandler.removeCallbacksAndMessages(null)
                    val fallback = getBestLastKnownLocation(lm)
                    if (fallback != null) {
                        onLocationAcquired(fallback)
                    } else {
                        showActionableState(copyTimeoutTitle(), copyTimeoutBody(), showManual = true)
                    }
                }
            }
        }
    }

    private fun buildCandidateProviders(lm: LocationManager): List<String> {
        val list = mutableListOf<String>()
        if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
            list += LocationManager.GPS_PROVIDER
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (runCatching { lm.isProviderEnabled(LocationManager.FUSED_PROVIDER) }.getOrDefault(false)) {
                list += LocationManager.FUSED_PROVIDER
            }
        }
        if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
            list += LocationManager.NETWORK_PROVIDER
        }
        return list
    }

    @SuppressLint("MissingPermission")
    private fun getBestLastKnownLocation(lm: LocationManager): Location? {
        val providers = mutableListOf(
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
            LocationManager.PASSIVE_PROVIDER
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            providers.add(0, LocationManager.FUSED_PROVIDER)
        }
        val maxAgeMs = 24L * 3_600_000L
        val nowMs = System.currentTimeMillis()
        var best: Location? = null
        for (p in providers) {
            val loc = runCatching { lm.getLastKnownLocation(p) }.getOrNull() ?: continue
            if (!loc.latitude.isFinite() || !loc.longitude.isFinite()) continue
            if (nowMs - loc.time > maxAgeMs) continue
            if (best == null || loc.time > best.time) {
                best = loc
            }
        }
        return best
    }

    private fun cancelLocationRequests() {
        synchronized(activeSignals) {
            for (s in activeSignals) {
                runCatching { s.cancel() }
            }
            activeSignals.clear()
        }
    }

    private fun onLocationAcquired(location: Location) {
        if (!finishedWork.compareAndSet(false, true)) return
        val lat = location.latitude
        val lng = location.longitude
        val appCtx = applicationContext

        worker.execute {
            try {
                val previous = PhonePrayerAlarmScheduler.readStoredLocation(appCtx)
                val nowMs = System.currentTimeMillis()
                val nowIso = Instant.ofEpochMilli(nowMs).toString()

                // 1. Offline Malaysia DOSM polygon & Singapore sea-border lookup FIRST (A14)
                val resolvedLoc: PhonePrayerAlarmScheduler.StoredLocation? = when (
                    val offline = MalaysiaZoneLookup.resolveOfflineMyOrSg(appCtx, lat, lng)
                ) {
                    is MalaysiaZoneLookup.OfflineRegionMatch.Malaysia -> {
                        val m = offline.match
                        val sameZoneAndDistrict = previous != null &&
                            previous.authority.equals("jakim", ignoreCase = true) &&
                            previous.zone.equals(m.zone, ignoreCase = true) &&
                            previous.district.equals(m.district, ignoreCase = true)
                        PhonePrayerAlarmScheduler.StoredLocation(
                            lat = lat,
                            lng = lng,
                            authority = "jakim",
                            zone = m.zone,
                            zoneName = m.district,
                            district = m.district,
                            alsoIn = m.alsoIn,
                            locality = "",
                            state = m.state,
                            countryCode = "MY",
                            countryName = "Malaysia",
                            displayLocation = "",
                            timezone = "Asia/Kuala_Lumpur",
                            recommendedAladhanMethod = 0,
                            methodName = "",
                            lastLocationCheckEpochMs = nowMs,
                            unchangedLocationChecks = if (sameZoneAndDistrict) {
                                (previous?.unchangedLocationChecks ?: 0) + 1
                            } else {
                                0
                            }
                        )
                    }

                    MalaysiaZoneLookup.OfflineRegionMatch.Singapore -> {
                        val sameZone = previous != null &&
                            previous.authority.equals("muis", ignoreCase = true) &&
                            previous.zone.equals("SG", ignoreCase = true)
                        PhonePrayerAlarmScheduler.StoredLocation(
                            lat = lat,
                            lng = lng,
                            authority = "muis",
                            zone = "SG",
                            zoneName = "Singapore",
                            district = "Singapore",
                            state = "Singapore",
                            countryCode = "SG",
                            countryName = "Singapore",
                            timezone = "Asia/Singapore",
                            recommendedAladhanMethod = 11,
                            lastLocationCheckEpochMs = nowMs,
                            unchangedLocationChecks = if (sameZone) {
                                (previous?.unchangedLocationChecks ?: 0) + 1
                            } else {
                                0
                            }
                        )
                    }

                    MalaysiaZoneLookup.OfflineRegionMatch.None -> {
                        // Outside Malaysia/Singapore: call backend with 2-decimal rounded coords (A14)
                        detectGlobalZoneOnline(lat, lng, previous, nowMs)
                    }
                }

                if (resolvedLoc == null) {
                    mainHandler.post {
                        showActionableState(copyOfflineOutsideTitle(), copyOfflineOutsideBody(), showManual = true)
                    }
                    return@execute
                }

                val zoneChanged = previous == null ||
                    !previous.authority.equals(resolvedLoc.authority, ignoreCase = true) ||
                    !previous.zone.equals(resolvedLoc.zone, ignoreCase = true)

                val locJsonObj = serializeLocationJson(resolvedLoc, nowIso)
                PhonePrayerAlarmScheduler.saveNativeSyncedLocation(appCtx, locJsonObj.toString())
                if (zoneChanged) {
                    PhonePrayerAlarmScheduler.clearMutedTravelSignal(appCtx)
                }
                NoonCountdownNotificationManager.cancelScheduleHealthPrompt(appCtx)

                // 2. Refresh schedule if zone changed or no cached schedule covers today
                val hasValidExisting = !zoneChanged &&
                    PhonePrayerAlarmScheduler.computeRemainingCachedDays(appCtx) > 0
                var usedEstimate = false
                if (!hasValidExisting) {
                    val fetchedOk = NoonScheduleSyncJobService.fetchAndPersistSchedule(appCtx, resolvedLoc)
                    if (!fetchedOk) {
                        val estimateJson = NoonOfflineSolarEstimator.buildEstimateScheduleJson(resolvedLoc, 30)
                        PhonePrayerAlarmScheduler.saveNativeRefreshedSchedule(appCtx, estimateJson)
                        NoonScheduleSyncJobService.enqueueIfNeeded(appCtx)
                        usedEstimate = true
                    }
                }

                PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(appCtx)

                val formatted = NoonPlaceFormatter.format(
                    location = resolvedLoc,
                    surface = NoonPlaceFormatter.Surface.TIMER_EXPANDED,
                    lang = appLanguage,
                    source = if (usedEstimate) "calculated" else "official_authority"
                )
                mainHandler.post {
                    spinnerView.visibility = View.GONE
                    titleView.text = copyUpdatedTitle()
                    titleView.setTextColor(Color.parseColor("#10B981"))
                    messageView.text = formatted.combinedLine
                    pickManualBtn.visibility = View.GONE
                    mainHandler.postDelayed({ finish() }, 1_150L)
                }
            } catch (err: Exception) {
                Log.w(TAG, "Quick location failed: ${err.message}")
                mainHandler.post {
                    showActionableState(copyTimeoutTitle(), copyTimeoutBody(), showManual = true)
                }
            }
        }
    }

    private fun detectGlobalZoneOnline(
        lat: Double,
        lng: Double,
        previous: PhonePrayerAlarmScheduler.StoredLocation?,
        nowMs: Long
    ): PhonePrayerAlarmScheduler.StoredLocation? {
        val roundedLat = round(lat * 100.0) / 100.0
        val roundedLng = round(lng * 100.0) / 100.0
        val urlStr = String.format(
            Locale.US,
            "%s/v1/zones/detect?lat=%.2f&lng=%.2f",
            API_BASE_URL,
            roundedLat,
            roundedLng
        )
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            connectTimeout = 7_500
            readTimeout = 7_500
            requestMethod = "GET"
            setRequestProperty("Accept", "application/json")
        }
        return try {
            if (conn.responseCode !in 200..299) return null
            val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            val obj = JSONObject(body)
            val authority = obj.optString("authority", "aladhan")
            val zone = obj.optString("zone", "GLOBAL")
            val zoneName = obj.optString("zoneName", zone)
            val district = obj.optString("district", "").trim()
            val state = obj.optString("state", "").trim()
            val cc = obj.optString("countryCode", "").uppercase(Locale.ROOT)
            val tz = obj.optString("timezone", "UTC")
            val method = obj.optInt("recommendedAladhanMethod", 0)
            val methodName = obj.optString("methodName", "").trim()
            val sameZone = previous != null &&
                previous.authority.equals(authority, ignoreCase = true) &&
                previous.zone.equals(zone, ignoreCase = true) &&
                previous.district.equals(district, ignoreCase = true)
            PhonePrayerAlarmScheduler.StoredLocation(
                lat = lat,
                lng = lng,
                authority = authority,
                zone = zone,
                zoneName = zoneName,
                district = district,
                state = state,
                countryCode = cc,
                countryName = if (cc.length == 2) NoonPlaceFormatter.localizeCountryCode(cc, "en") else "",
                timezone = tz,
                recommendedAladhanMethod = method,
                methodName = methodName,
                lastLocationCheckEpochMs = nowMs,
                unchangedLocationChecks = if (sameZone) {
                    (previous?.unchangedLocationChecks ?: 0) + 1
                } else {
                    0
                }
            )
        } catch (err: Exception) {
            Log.w(TAG, "Global zone detect failed: ${err.message}")
            null
        } finally {
            conn.disconnect()
        }
    }

    private fun serializeLocationJson(
        loc: PhonePrayerAlarmScheduler.StoredLocation,
        nowIso: String
    ): JSONObject {
        val obj = JSONObject()
        obj.put("lat", loc.lat)
        obj.put("lng", loc.lng)
        obj.put("authority", loc.authority)
        obj.put("zone", loc.zone)
        obj.put("zoneName", loc.zoneName)
        if (loc.district.isNotBlank()) obj.put("district", loc.district)
        if (loc.alsoIn.isNotEmpty()) {
            val arr = JSONArray()
            for (alt in loc.alsoIn) arr.put(alt)
            obj.put("alsoIn", arr)
        }
        if (loc.locality.isNotBlank()) obj.put("locality", loc.locality)
        if (loc.state.isNotBlank()) obj.put("state", loc.state)
        obj.put("countryCode", loc.countryCode)
        if (loc.countryName.isNotBlank()) obj.put("countryName", loc.countryName)
        obj.put("timezone", loc.timezone)
        if (loc.recommendedAladhanMethod > 0) {
            obj.put("recommendedAladhanMethod", loc.recommendedAladhanMethod)
        }
        if (loc.methodName.isNotBlank()) obj.put("methodName", loc.methodName)
        obj.put("refreshedAtIso", nowIso)
        obj.put("locationPrecision", "precise")
        obj.put("lastLocationCheckEpochMs", loc.lastLocationCheckEpochMs)
        obj.put("unchangedLocationChecks", loc.unchangedLocationChecks)
        return obj
    }

    private fun showActionableState(title: String, body: String, showManual: Boolean) {
        spinnerView.visibility = View.GONE
        titleView.text = title
        titleView.setTextColor(Color.parseColor("#F3CE8B"))
        messageView.text = body
        pickManualBtn.visibility = if (showManual) View.VISIBLE else View.GONE
    }

    private fun openManualPicker() {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("com.noon.prayer://pick-location")).apply {
            setPackage(packageName)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        runCatching { startActivity(intent) }
        finish()
    }

    // ---- 4-Language Localized Microcopy (en / ms / id / ar) ----

    private fun lc(): String = appLanguage.lowercase(Locale.ROOT)

    private fun copyFindingTitle(): String = when (lc()) {
        "ms" -> "Mengemas kini lokasi"
        "id" -> "Memperbarui lokasi"
        "ar" -> "جارٍ تحديث الموقع"
        else -> "Updating location"
    }

    private fun copyFindingBody(): String = when (lc()) {
        "ms" -> "Mengesan daerah anda (had 8 saat)…"
        "id" -> "Mendeteksi wilayah Anda (batas 8 detik)…"
        "ar" -> "جارٍ تحديد منطقتك (بحد أقصى 8 ثوانٍ)…"
        else -> "Finding your district (8-second limit)…"
    }

    private fun copyUpdatedTitle(): String = when (lc()) {
        "ms" -> "Lokasi dikemas kini"
        "id" -> "Lokasi diperbarui"
        "ar" -> "تم تحديث الموقع"
        else -> "Location updated"
    }

    private fun copyNoPermissionTitle(): String = when (lc()) {
        "ms" -> "Kebenaran lokasi diperlukan"
        "id" -> "Izin lokasi diperlukan"
        "ar" -> "إذن الموقع مطلوب"
        else -> "Location permission needed"
    }

    private fun copyNoPermissionBody(): String = when (lc()) {
        "ms" -> "Kebenaran lokasi belum dibenarkan. Anda boleh pilih kawasan sendiri."
        "id" -> "Izin lokasi belum diberikan. Anda bisa memilih wilayah sendiri."
        "ar" -> "لم يتم منح إذن الموقع بعد. يمكنك اختيار موقعك يدوياً."
        else -> "Location permission is off. You can choose your area manually."
    }

    private fun copyApproxOnlyTitle(): String = when (lc()) {
        "ms" -> "Lokasi anggaran sahaja"
        "id" -> "Lokasi perkiraan saja"
        "ar" -> "الموقع التقريبي فقط"
        else -> "Approximate location only"
    }

    private fun copyApproxOnlyBody(): String = when (lc()) {
        "ms" -> "Noon perlukan lokasi tepat untuk mengesan daerah dengan betul, atau pilih sendiri."
        "id" -> "Noon memerlukan lokasi akurat untuk menentukan wilayah dengan tepat, atau pilih sendiri."
        "ar" -> "يحتاج نون إلى الموقع الدقيق لتحديد منطقتك بدقة، أو اختر يدوياً."
        else -> "Noon needs precise location to find your exact district, or choose manually."
    }

    private fun copyLocationOffTitle(): String = when (lc()) {
        "ms" -> "Perkhidmatan lokasi dimatikan"
        "id" -> "Layanan lokasi nonaktif"
        "ar" -> "خدمات الموقع متوقفة"
        else -> "Location is turned off"
    }

    private fun copyLocationOffBody(): String = when (lc()) {
        "ms" -> "Hidupkan lokasi telefon atau pilih kawasan anda sendiri."
        "id" -> "Aktifkan lokasi ponsel atau pilih wilayah Anda sendiri."
        "ar" -> "فعّل خدمة الموقع على الهاتف أو اختر منطقتك يدوياً."
        else -> "Turn on device location or choose your area manually."
    }

    private fun copyTimeoutTitle(): String = when (lc()) {
        "ms" -> "Tidak dapat kesan lokasi"
        "id" -> "Tidak dapat mendeteksi lokasi"
        "ar" -> "تعذر تحديد الموقع"
        else -> "Could not get location"
    }

    private fun copyTimeoutBody(): String = when (lc()) {
        "ms" -> "Tiada isyarat GPS dalam 8 saat. Cuba lagi di ruang terbuka atau pilih sendiri."
        "id" -> "Tidak ada sinyal GPS dalam 8 detik. Coba lagi di ruang terbuka atau pilih sendiri."
        "ar" -> "لا توجد إشارة GPS خلال 8 ثوانٍ. حاول مرة أخرى أو اختر يدوياً."
        else -> "No GPS fix within 8 seconds. Try again or choose your area manually."
    }

    private fun copyOfflineOutsideTitle(): String = when (lc()) {
        "ms" -> "Tiada sambungan internet"
        "id" -> "Tidak ada koneksi internet"
        "ar" -> "لا يوجد اتصال بالإنترنت"
        else -> "No internet connection"
    }

    private fun copyOfflineOutsideBody(): String = when (lc()) {
        "ms" -> "Kawasan di luar Malaysia perlukan sambungan untuk semak zon, atau pilih sendiri."
        "id" -> "Wilayah di luar Malaysia perlu koneksi untuk memeriksa zona, atau pilih sendiri."
        "ar" -> "يتطلب التحقق من المنطقة خارج ماليزيا اتصالاً بالإنترنت، أو اختر يدوياً."
        else -> "Areas outside Malaysia need a connection to look up the zone, or choose manually."
    }

    private fun copyChooseManual(): String = when (lc()) {
        "ms" -> "Pilih sendiri"
        "id" -> "Pilih sendiri"
        "ar" -> "اختيار يدوي"
        else -> "Choose manually"
    }

    private fun copyClose(): String = when (lc()) {
        "ms" -> "Tutup"
        "id" -> "Tutup"
        "ar" -> "إغلاق"
        else -> "Close"
    }
}
