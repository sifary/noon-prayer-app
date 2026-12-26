package com.noon.wear.location

import android.content.Context
import com.noon.design.NoonLight
import com.noon.wear.i18n.WatchStrings
import org.json.JSONObject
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

    @Volatile
    private var cachedDates: Pair<LocalDate, LocalDate>? = null

    private fun loadDates(context: Context): Pair<LocalDate, LocalDate> {
        cachedDates?.let { return it }
        val loaded = runCatching {
            val raw = context.assets.open(ASSET_NAME).bufferedReader(Charsets.UTF_8).use { it.readText() }
            val root = JSONObject(raw)
            val ram = LocalDate.parse(root.optString("ramadanStart", "2027-02-08"))
            val raya = LocalDate.parse(root.optString("syawalStart", "2027-03-10"))
            ram to raya
        }.getOrElse {
            LocalDate.of(2027, 2, 8) to LocalDate.of(2027, 3, 10)
        }
        cachedDates = loaded
        return loaded
    }

    fun resolve(
        context: Context,
        today: LocalDate,
        strings: WatchStrings
    ): WatchSeasonOverlay? {
        val (ramadanStart, syawalStart) = loadDates(context)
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
