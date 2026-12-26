package com.noon.mobile.alerts

import java.util.Locale

/**
 * 1:1 Kotlin mirror of `shared/src/location-format.ts` (`formatNoonPlace`).
 *
 * Ensures Phone UI, Collapsed/Expanded Timer, Reminders, Watch, and Quick Location
 * all display places identically:
 * - Malaysia: `District, State` ("Kulai, Johor") · `"JHR02 JAKIM"` (drops "Malaysia";
 *   collapsed timer uses short state names `P. Pinang`, `N. Sembilan`, `Trg`).
 * - Indonesia: `City/Regency, Province` ("Kota Bandung, Jawa Barat") · `"Kemenag"` (drops "Indonesia").
 * - Singapore: `"Singapura"` (or localized) · `"MUIS"` (or `"kaedah MUIS"` if calculated/global).
 * - Elsewhere: `City, Country` ("London, United Kingdom") · authority name.
 * - Housing estates (`locality`) never appear on timer or reminders.
 */
object NoonPlaceFormatter {

    enum class Surface {
        APP,
        TIMER_EXPANDED,
        TIMER_COLLAPSED,
        WATCH,
        WIDGET,
        REMINDER
    }

    data class FormattedPlace(
        val place: String,
        val sourceLine: String,
        val shortPlace: String,
        val stateOrRegion: String
    ) {
        val combinedLine: String
            get() = if (sourceLine.isNotBlank()) "$place · $sourceLine" else place
    }

    private val COLLAPSED_MY_STATE_SHORT = mapOf(
        "pulau pinang" to "P. Pinang",
        "penang" to "P. Pinang",
        "negeri sembilan" to "N. Sembilan",
        "terengganu" to "Trg"
    )

    private val COUNTRY_NAMES_MS = mapOf(
        "MY" to "Malaysia",
        "SG" to "Singapura",
        "ID" to "Indonesia",
        "BN" to "Brunei",
        "TH" to "Thailand",
        "SA" to "Arab Saudi",
        "AE" to "UAE",
        "GB" to "United Kingdom",
        "US" to "Amerika Syarikat",
        "AU" to "Australia",
        "JP" to "Jepun",
        "KR" to "Korea Selatan",
        "TR" to "Turki",
        "EG" to "Mesir",
        "JO" to "Jordan"
    )

    private val COUNTRY_NAMES_EN = mapOf(
        "MY" to "Malaysia",
        "SG" to "Singapore",
        "ID" to "Indonesia",
        "BN" to "Brunei",
        "TH" to "Thailand",
        "SA" to "Saudi Arabia",
        "AE" to "United Arab Emirates",
        "GB" to "United Kingdom",
        "US" to "United States",
        "AU" to "Australia",
        "JP" to "Japan",
        "KR" to "South Korea",
        "TR" to "Turkey",
        "EG" to "Egypt",
        "JO" to "Jordan"
    )

    private val COORD_REGEX = Regex("^-?\\d+(\\.\\d+)?\\s*,\\s*-?\\d+(\\.\\d+)?$")
    private val SELURUH_REGEX = Regex("^Seluruh Negeri\\s+", RegexOption.IGNORE_CASE)
    private val WP_REGEX = Regex("^W\\.?P\\.?\\s+", RegexOption.IGNORE_CASE)
    private val COMPARE_STOP_REGEX = Regex(
        "\\b(wilayah persekutuan|federal territory of|state of|negeri|provinsi|daerah)\\b",
        RegexOption.IGNORE_CASE
    )
    private val COMPARE_NON_WORD = Regex("[^a-z0-9\\u0600-\\u06ff]+")

    fun localizeEstimateWord(lang: String): String = when (lang.lowercase(Locale.ROOT)) {
        "ms" -> "Anggaran"
        "id" -> "Perkiraan"
        "ar" -> "تقديري"
        else -> "Estimate"
    }

    fun localizeSingaporeName(lang: String): String = when (lang.lowercase(Locale.ROOT)) {
        "en" -> "Singapore"
        "ar" -> "سنغافورة"
        else -> "Singapura"
    }

    fun localizeMuisMethodLabel(lang: String): String = when (lang.lowercase(Locale.ROOT)) {
        "ms" -> "kaedah MUIS"
        "id" -> "metode MUIS"
        "ar" -> "منهج MUIS"
        else -> "MUIS method"
    }

    fun localizeCountryCode(countryCode: String, lang: String): String {
        val cc = countryCode.trim().uppercase(Locale.ROOT)
        if (cc.length != 2) return cc
        val lc = lang.lowercase(Locale.ROOT)
        if (lc == "ms" || lc == "id") {
            COUNTRY_NAMES_MS[cc]?.let { return it }
        }
        if (lc == "en") {
            COUNTRY_NAMES_EN[cc]?.let { return it }
        }
        val displayLocale = when (lc) {
            "ms" -> Locale("ms", "MY")
            "id" -> Locale("id", "ID")
            "ar" -> Locale("ar")
            else -> Locale.ENGLISH
        }
        val display = runCatching { Locale("", cc).getDisplayCountry(displayLocale) }.getOrNull().orEmpty()
        return display.ifBlank { COUNTRY_NAMES_EN[cc] ?: cc }
    }

    fun shortenMalaysiaStateForCollapsedTimer(state: String): String {
        val key = state.trim().lowercase(Locale.ROOT)
        return COLLAPSED_MY_STATE_SHORT[key] ?: state.trim()
    }

    fun formatAuthorityShortLabel(authority: String?): String = when (authority?.trim()?.lowercase(Locale.ROOT)) {
        "jakim" -> "JAKIM"
        "kemenag" -> "Kemenag"
        "muis" -> "MUIS"
        "aladhan" -> "AlAdhan"
        else -> authority?.trim()?.uppercase(Locale.ROOT)?.ifBlank { "Official" } ?: "Official"
    }

    fun format(
        location: PhonePrayerAlarmScheduler.StoredLocation,
        surface: Surface = Surface.TIMER_EXPANDED,
        lang: String = "ms",
        source: String? = null
    ): FormattedPlace {
        val cc = location.countryCode.trim().uppercase(Locale.ROOT)
        val auth = location.authority.trim().lowercase(Locale.ROOT)
        val zoneCode = location.zone.trim()
        val isCalculated = source == "calculated"
        val estimateWord = localizeEstimateWord(lang)

        // 1. Singapore
        if (cc == "SG" || auth == "muis" || zoneCode.equals("SG", ignoreCase = true)) {
            val sgName = localizeSingaporeName(lang)
            val sourceLine = when {
                source == "official_authority" || (source.isNullOrBlank() && auth == "muis") -> "MUIS"
                source == "global_api" || source == "calculated" || auth == "aladhan" -> localizeMuisMethodLabel(lang)
                else -> "MUIS"
            }
            return FormattedPlace(
                place = sgName,
                sourceLine = sourceLine,
                shortPlace = sgName,
                stateOrRegion = sgName
            )
        }

        // 2. Malaysia
        if (cc == "MY" || auth == "jakim") {
            val rawState = cleanSegment(location.state)
            val displayState = if (rawState != null && surface == Surface.TIMER_COLLAPSED) {
                shortenMalaysiaStateForCollapsedTimer(rawState)
            } else {
                rawState
            }
            val district = cleanSegment(location.district)
                ?: extractFallbackAreaFromZoneName(location.zoneName, rawState)

            val parts = mutableListOf<String>()
            if (district != null) parts += district
            if (displayState != null) {
                val dupOfDistrict = district != null &&
                    rawState != null &&
                    normalizeForCompare(district) == normalizeForCompare(rawState)
                if (!dupOfDistrict) parts += displayState
            }
            val place = if (parts.isNotEmpty()) {
                parts.joinToString(", ")
            } else {
                displayState ?: cleanSegment(location.zoneName) ?: zoneCode.ifBlank { "Malaysia" }
            }
            val shortPlace = district ?: rawState ?: place
            val baseSource = if (zoneCode.isNotBlank()) "$zoneCode JAKIM" else "JAKIM"
            val sourceLine = if (isCalculated) {
                if (zoneCode.isNotBlank()) "$zoneCode · $estimateWord" else estimateWord
            } else {
                baseSource
            }
            return FormattedPlace(
                place = place,
                sourceLine = sourceLine,
                shortPlace = shortPlace,
                stateOrRegion = rawState ?: shortPlace
            )
        }

        // 3. Indonesia
        if (cc == "ID" || auth == "kemenag") {
            val province = cleanSegment(location.state)
            val city = cleanSegment(location.district)
                ?: extractFallbackAreaFromZoneName(location.zoneName, province)
            val parts = mutableListOf<String>()
            pushUnique(parts, city)
            pushUnique(parts, province)
            val place = if (parts.isNotEmpty()) {
                parts.joinToString(", ")
            } else {
                province ?: cleanSegment(location.zoneName) ?: zoneCode.ifBlank { "Indonesia" }
            }
            val shortPlace = city ?: province ?: place
            val sourceLine = if (isCalculated) estimateWord else "Kemenag"
            return FormattedPlace(
                place = place,
                sourceLine = sourceLine,
                shortPlace = shortPlace,
                stateOrRegion = province ?: shortPlace
            )
        }

        // 4. Elsewhere (Global): City, Country · authority
        val city = cleanSegment(location.district)
            ?: cleanSegment(location.locality)
            ?: extractFallbackAreaFromZoneName(location.zoneName, location.state)
            ?: cleanSegment(location.state)
        val country = cleanSegment(location.countryName)
            ?: if (cc.length == 2) localizeCountryCode(cc, "en") else null
        val parts = mutableListOf<String>()
        pushUnique(parts, city)
        pushUnique(parts, country)
        val place = if (parts.isNotEmpty()) {
            parts.joinToString(", ")
        } else {
            cleanSegment(location.zoneName) ?: zoneCode.ifBlank { "Noon" }
        }
        val shortPlace = city ?: country ?: place
        val authorityLabel = cleanSegment(location.methodName) ?: formatAuthorityShortLabel(location.authority)
        val sourceLine = if (isCalculated) estimateWord else authorityLabel
        return FormattedPlace(
            place = place,
            sourceLine = sourceLine,
            shortPlace = shortPlace,
            stateOrRegion = country ?: shortPlace
        )
    }

    private fun cleanSegment(raw: String?): String? {
        if (raw.isNullOrBlank()) return null
        var s = raw.trim().replace(Regex("\\s+"), " ")
        if (s.isEmpty() || COORD_REGEX.matches(s)) return null
        s = SELURUH_REGEX.replace(s, "").trim()
        s = WP_REGEX.replace(s, "").trim()
        return s.ifBlank { null }
    }

    private fun normalizeForCompare(value: String): String {
        return COMPARE_NON_WORD.replace(
            COMPARE_STOP_REGEX.replace(value.lowercase(Locale.ROOT), ""),
            " "
        ).trim()
    }

    private fun pushUnique(parts: MutableList<String>, raw: String?) {
        val cleaned = cleanSegment(raw) ?: return
        val norm = normalizeForCompare(cleaned)
        if (norm.isEmpty()) return
        if (parts.none { normalizeForCompare(it) == norm }) {
            parts += cleaned
        }
    }

    private fun extractFallbackAreaFromZoneName(zoneName: String?, state: String?): String? {
        val cleaned = cleanSegment(zoneName) ?: return null
        val segments = cleaned.split(",").mapNotNull { cleanSegment(it) }
        if (segments.isEmpty()) return null
        if (segments.size <= 2) return segments[0]
        return cleanSegment(state) ?: segments[0]
    }
}
