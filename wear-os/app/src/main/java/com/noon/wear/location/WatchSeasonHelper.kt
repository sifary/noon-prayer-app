package com.noon.wear.location

import android.content.Context
import com.noon.design.NoonLight
import com.noon.wear.i18n.WatchStrings
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/**
 * Computes the outer halo season arc & quiet caption on the Wear OS home screen
 * using `assets/islamic-dates-1448.json` (zero network required).
 */
data class WatchSeasonOverlay(
    val dashes: Int,
    val left: Int,
    val style: NoonLight.Style,
    val whole: Boolean,
    val lastUnconfirmed: Boolean,
    val caption: String,
    val captionIsMint: Boolean
)

object WatchSeasonHelper {
    private const val ASSET_NAME = "islamic-dates-1448.json"
    private val jsonParser = Json { ignoreUnknownKeys = true }

    @Volatile
    private var cachedRawJson: String? = null

    fun parseDatesFromJson(rawJson: String, countryCode: String): Pair<LocalDate, LocalDate>? {
        return runCatching {
            val root = jsonParser.parseToJsonElement(rawJson) as? JsonObject ?: return@runCatching null
            val cc = countryCode.trim().uppercase()
            val countryObj = root[cc] as? JsonObject ?: return@runCatching null
            val ramEl = countryObj["ramadanStart"]
            val rayaEl = countryObj["syawalStart"]
            if (ramEl == null || ramEl is JsonNull || rayaEl == null || rayaEl is JsonNull) {
                return@runCatching null
            }
            val ramStr = (ramEl as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
            val rayaStr = (rayaEl as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
            if (ramStr.isEmpty() || rayaStr.isEmpty()) return@runCatching null
            LocalDate.parse(ramStr) to LocalDate.parse(rayaStr)
        }.getOrNull()
    }

    private fun loadDates(context: Context, countryCode: String): Pair<LocalDate, LocalDate>? {
        val raw = cachedRawJson ?: runCatching {
            context.assets.open(ASSET_NAME).bufferedReader(Charsets.UTF_8).use { it.readText() }
        }.getOrNull()?.also { cachedRawJson = it } ?: return null
        return parseDatesFromJson(raw, countryCode)
    }

    fun resolve(
        context: Context,
        today: LocalDate,
        strings: WatchStrings,
        countryCode: String = "MY"
    ): WatchSeasonOverlay? {
        val (ramadanStart, syawalStart) = loadDates(context, countryCode) ?: return null
        return resolveForDates(today, ramadanStart, syawalStart, strings)
    }

    fun resolveForDates(
        today: LocalDate,
        ramadanStart: LocalDate,
        syawalStart: LocalDate,
        strings: WatchStrings
    ): WatchSeasonOverlay? {
        val daysUntilRamadan = ChronoUnit.DAYS.between(today, ramadanStart).toInt()
        if (daysUntilRamadan in 1..30) {
            return WatchSeasonOverlay(
                dashes = 30,
                left = daysUntilRamadan,
                style = NoonLight.MINT,
                whole = false,
                lastUnconfirmed = false,
                caption = strings.ramadanDaysLeft(daysUntilRamadan),
                captionIsMint = true
            )
        }

        val ramadanDays = ChronoUnit.DAYS.between(ramadanStart, syawalStart).toInt().coerceIn(29, 30)
        val dayOfRamadan = ChronoUnit.DAYS.between(ramadanStart, today).toInt() + 1
        if (dayOfRamadan in 1..ramadanDays) {
            val left = (ramadanDays - dayOfRamadan + 1).coerceAtLeast(1)
            return WatchSeasonOverlay(
                dashes = ramadanDays,
                left = left,
                style = NoonLight.MINT,
                whole = false,
                lastUnconfirmed = (ramadanDays == 30),
                caption = strings.ramadanDayOf(dayOfRamadan),
                captionIsMint = true
            )
        }

        val dayOfSyawal = ChronoUnit.DAYS.between(syawalStart, today).toInt() + 1
        if (dayOfSyawal in 1..3) {
            return WatchSeasonOverlay(
                dashes = 30,
                left = 0,
                style = NoonLight.GOLD,
                whole = true,
                lastUnconfirmed = false,
                caption = strings.rayaGreeting,
                captionIsMint = false
            )
        }

        return null
    }
}
