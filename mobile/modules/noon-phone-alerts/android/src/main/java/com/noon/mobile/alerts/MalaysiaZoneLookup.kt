package com.noon.mobile.alerts

import android.content.Context
import android.util.Log
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/**
 * Offline Malaysia DOSM district -> JAKIM zone polygon resolver bundled in app assets
 * (`assets/malaysia-zones-by-district.json`).
 *
 * Mirrors `backend/src/zones/malaysia-zone-lookup.ts` and `backend/src/zones/detector.ts`:
 * - Checks Singapore sea border first (Woodlands & Pulau Ubin sit < 2.7 km from Johor).
 * - Checks exact Malaysian DOSM polygons (outline + holes) and coastal tolerance (`maxGapKm = 3.0`).
 * - Applies Brunei exclusion only for coastal gap fallbacks (`gapKm > 0`), never exact hits.
 * - Zero network traffic; Malaysian coordinates never leave the phone.
 */
object MalaysiaZoneLookup {

    private const val TAG = "NoonMyZoneLookup"
    private const val ASSET_NAME = "malaysia-zones-by-district.json"

    data class ZoneMatch(
        val zone: String,
        val district: String,
        val state: String,
        val alsoIn: List<String>,
        val gapKm: Double
    ) {
        fun toJsonString(): String {
            val obj = JSONObject()
            obj.put("zone", zone)
            obj.put("district", district)
            obj.put("state", state)
            val arr = org.json.JSONArray()
            for (alt in alsoIn) arr.put(alt)
            obj.put("alsoIn", arr)
            obj.put("gapKm", gapKm)
            return obj.toString()
        }
    }

    sealed class OfflineRegionMatch {
        data class Malaysia(val match: ZoneMatch) : OfflineRegionMatch()
        data object Singapore : OfflineRegionMatch()
        data object None : OfflineRegionMatch()
    }

    private class Ring(
        val lngs: DoubleArray,
        val lats: DoubleArray,
        val minLng: Double,
        val maxLng: Double,
        val minLat: Double,
        val maxLat: Double
    )

    private class Polygon(
        val outline: Ring,
        val holes: List<Ring>
    )

    private class DistrictEntry(
        val district: String,
        val state: String,
        val zone: String,
        val alsoIn: List<String>,
        val polygons: List<Polygon>,
        val minLng: Double,
        val maxLng: Double,
        val minLat: Double,
        val maxLat: Double
    )

    // Exact 22-point Singapore sea border clockwise from south-west (from backend detector.ts)
    private val SINGAPORE_BORDER_LATS = doubleArrayOf(
        1.13, 1.26, 1.313, 1.349, 1.383, 1.424, 1.445, 1.4545, 1.4525, 1.472, 1.4795,
        1.466, 1.443, 1.425, 1.426, 1.4295, 1.4275, 1.434, 1.42, 1.36, 1.27, 1.17
    )
    private val SINGAPORE_BORDER_LNGS = doubleArrayOf(
        103.57, 103.605, 103.612, 103.634, 103.654, 103.672, 103.698, 103.73, 103.769, 103.8, 103.828,
        103.858, 103.88, 103.895, 103.915, 103.96, 104.0, 104.045, 104.082, 104.085, 104.13, 103.9
    )

    @Volatile
    private var cachedDistricts: List<DistrictEntry>? = null

    fun isSingapore(lat: Double, lng: Double): Boolean {
        if (lat < 1.12 || lat > 1.49 || lng < 103.56 || lng > 104.14) return false
        return insideRing(lng, lat, SINGAPORE_BORDER_LNGS, SINGAPORE_BORDER_LATS)
    }

    fun isBrunei(lat: Double, lng: Double): Boolean {
        val westBrunei = lat in 4.0..5.08 && lng in 114.07..115.09
        val temburong = lat in 4.3..4.95 && lng in 115.05..115.26
        return westBrunei || temburong
    }

    /**
     * Resolves a coordinate to Malaysia (JAKIM district) or Singapore (MUIS) completely offline.
     */
    fun resolveOfflineMyOrSg(
        context: Context,
        lat: Double,
        lng: Double,
        maxGapKm: Double = 3.0
    ): OfflineRegionMatch {
        if (!lat.isFinite() || !lng.isFinite()) return OfflineRegionMatch.None
        // 1. Check Singapore BEFORE Malaysia: Woodlands & Pulau Ubin sit < 2.7 km from Johor.
        if (isSingapore(lat, lng)) {
            return OfflineRegionMatch.Singapore
        }
        val my = findMalaysiaZoneInternal(context, lat, lng, maxGapKm)
        return if (my != null) OfflineRegionMatch.Malaysia(my) else OfflineRegionMatch.None
    }

    /**
     * Resolves a Malaysian coordinate to its official JAKIM zone & district offline.
     * Returns `null` for Singapore or points outside Malaysia.
     */
    fun findMalaysiaOnly(
        context: Context,
        lat: Double,
        lng: Double,
        maxGapKm: Double = 3.0
    ): ZoneMatch? {
        return when (val res = resolveOfflineMyOrSg(context, lat, lng, maxGapKm)) {
            is OfflineRegionMatch.Malaysia -> res.match
            else -> null
        }
    }

    private fun findMalaysiaZoneInternal(
        context: Context,
        lat: Double,
        lng: Double,
        maxGapKm: Double
    ): ZoneMatch? {
        // Quick Malaysia bounding box reject (Peninsular + Sabah/Sarawak/Labuan + 0.2 deg buffer)
        if (lat < 0.7 || lat > 7.6 || lng < 99.4 || lng > 119.6) return null

        val districts = loadDistricts(context)
        if (districts.isEmpty()) return null

        // ~3.5 km degree padding for fast bounding-box pre-filter
        val padDeg = (maxGapKm / 110.0) + 0.015
        var nearest: ZoneMatch? = null

        for (d in districts) {
            if (lng < d.minLng - padDeg || lng > d.maxLng + padDeg ||
                lat < d.minLat - padDeg || lat > d.maxLat + padDeg
            ) {
                continue
            }
            for (poly in d.polygons) {
                val outline = poly.outline
                if (lng in outline.minLng..outline.maxLng && lat in outline.minLat..outline.maxLat) {
                    if (insideRing(lng, lat, outline.lngs, outline.lats)) {
                        var inHole = false
                        for (hole in poly.holes) {
                            if (lng in hole.minLng..hole.maxLng &&
                                lat in hole.minLat..hole.maxLat &&
                                insideRing(lng, lat, hole.lngs, hole.lats)
                            ) {
                                inHole = true
                                break
                            }
                        }
                        if (!inHole) {
                            return ZoneMatch(d.zone, d.district, d.state, d.alsoIn, 0.0)
                        }
                    }
                }
                if (lng >= outline.minLng - padDeg && lng <= outline.maxLng + padDeg &&
                    lat >= outline.minLat - padDeg && lat <= outline.maxLat + padDeg
                ) {
                    val km = gapKm(lng, lat, outline.lngs, outline.lats)
                    if (km <= maxGapKm && (nearest == null || km < nearest.gapKm)) {
                        nearest = ZoneMatch(d.zone, d.district, d.state, d.alsoIn, km)
                    }
                }
            }
        }

        if (nearest != null && (nearest.gapKm == 0.0 || !isBrunei(lat, lng))) {
            return nearest
        }
        return null
    }

    private fun loadDistricts(context: Context): List<DistrictEntry> {
        cachedDistricts?.let { return it }
        synchronized(this) {
            cachedDistricts?.let { return it }
            val loaded = runCatching {
                val raw = context.assets.open(ASSET_NAME).bufferedReader(Charsets.UTF_8).use { it.readText() }
                val root = JSONObject(raw)
                val arr = root.optJSONArray("districts") ?: return@runCatching emptyList<DistrictEntry>()
                val list = ArrayList<DistrictEntry>(arr.length())
                for (i in 0 until arr.length()) {
                    val dObj = arr.optJSONObject(i) ?: continue
                    val district = dObj.optString("district", "").trim()
                    val state = dObj.optString("state", "").trim()
                    val zone = dObj.optString("zone", "").trim()
                    if (district.isEmpty() || zone.isEmpty()) continue

                    val alsoIn = mutableListOf<String>()
                    val alsoArr = dObj.optJSONArray("alsoIn")
                    if (alsoArr != null) {
                        for (a in 0 until alsoArr.length()) {
                            val v = alsoArr.optString(a, "").trim()
                            if (v.isNotEmpty()) alsoIn += v
                        }
                    }

                    val polysJson = dObj.optJSONArray("polygons") ?: continue
                    val polygons = ArrayList<Polygon>(polysJson.length())
                    var dMinLng = Double.POSITIVE_INFINITY
                    var dMaxLng = Double.NEGATIVE_INFINITY
                    var dMinLat = Double.POSITIVE_INFINITY
                    var dMaxLat = Double.NEGATIVE_INFINITY

                    for (p in 0 until polysJson.length()) {
                        val ringsJson = polysJson.optJSONArray(p) ?: continue
                        if (ringsJson.length() == 0) continue
                        val outline = parseRing(ringsJson.optJSONArray(0)) ?: continue
                        dMinLng = min(dMinLng, outline.minLng)
                        dMaxLng = max(dMaxLng, outline.maxLng)
                        dMinLat = min(dMinLat, outline.minLat)
                        dMaxLat = max(dMaxLat, outline.maxLat)

                        val holes = if (ringsJson.length() > 1) {
                            val hList = ArrayList<Ring>(ringsJson.length() - 1)
                            for (h in 1 until ringsJson.length()) {
                                parseRing(ringsJson.optJSONArray(h))?.let { hList += it }
                            }
                            hList
                        } else {
                            emptyList()
                        }
                        polygons += Polygon(outline, holes)
                    }

                    if (polygons.isNotEmpty()) {
                        list += DistrictEntry(
                            district = district,
                            state = state,
                            zone = zone,
                            alsoIn = alsoIn,
                            polygons = polygons,
                            minLng = dMinLng,
                            maxLng = dMaxLng,
                            minLat = dMinLat,
                            maxLat = dMaxLat
                        )
                    }
                }
                Log.i(TAG, "Loaded ${list.size} offline Malaysian district polygons")
                list
            }.getOrElse { err ->
                Log.w(TAG, "Failed to load offline Malaysia zone asset: ${err.message}")
                emptyList()
            }
            if (loaded.isNotEmpty()) {
                cachedDistricts = loaded
            }
            return loaded
        }
    }

    private fun parseRing(arr: org.json.JSONArray?): Ring? {
        if (arr == null || arr.length() < 3) return null
        val n = arr.length()
        val lngs = DoubleArray(n)
        val lats = DoubleArray(n)
        var minLng = Double.POSITIVE_INFINITY
        var maxLng = Double.NEGATIVE_INFINITY
        var minLat = Double.POSITIVE_INFINITY
        var maxLat = Double.NEGATIVE_INFINITY
        for (i in 0 until n) {
            val pt = arr.optJSONArray(i) ?: return null
            val lng = pt.optDouble(0, Double.NaN)
            val lat = pt.optDouble(1, Double.NaN)
            if (!lng.isFinite() || !lat.isFinite()) return null
            lngs[i] = lng
            lats[i] = lat
            if (lng < minLng) minLng = lng
            if (lng > maxLng) maxLng = lng
            if (lat < minLat) minLat = lat
            if (lat > maxLat) maxLat = lat
        }
        return Ring(lngs, lats, minLng, maxLng, minLat, maxLat)
    }

    private fun insideRing(lng: Double, lat: Double, lngs: DoubleArray, lats: DoubleArray): Boolean {
        var inside = false
        val n = lngs.size
        var j = n - 1
        for (i in 0 until n) {
            val xi = lngs[i]
            val yi = lats[i]
            val xj = lngs[j]
            val yj = lats[j]
            if ((yi > lat) != (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
                inside = !inside
            }
            j = i
        }
        return inside
    }

    private fun gapKm(lng: Double, lat: Double, lngs: DoubleArray, lats: DoubleArray): Double {
        val kx = 111.32 * cos(lat * PI / 180.0)
        val ky = 110.57
        var best = Double.POSITIVE_INFINITY
        for (i in 1 until lngs.size) {
            val ax = (lngs[i - 1] - lng) * kx
            val ay = (lats[i - 1] - lat) * ky
            val dx = (lngs[i] - lng) * kx - ax
            val dy = (lats[i] - lat) * ky - ay
            val len = dx * dx + dy * dy
            val t = if (len == 0.0) 0.0 else max(0.0, min(1.0, -(ax * dx + ay * dy) / len))
            val dist = hypot(ax + t * dx, ay + t * dy)
            if (dist < best) best = dist
        }
        return best
    }
}
