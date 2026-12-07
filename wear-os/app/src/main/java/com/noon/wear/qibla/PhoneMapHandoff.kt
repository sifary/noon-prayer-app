package com.noon.wear.qibla

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.wear.remote.interactions.RemoteActivityHelper
import kotlinx.coroutines.guava.await
import java.util.concurrent.Executors

/**
 * Triggers the paired Android phone to open Noon directly onto the
 * North-Up Satellite Rooftop Qibla Map (`com.noon.prayer://qibla?mode=map`).
 */
object PhoneMapHandoff {

    const val PHONE_MAP_DEEP_LINK = "com.noon.prayer://qibla?mode=map"

    suspend fun openSatelliteMapOnPhone(context: Context): Boolean {
        return runCatching {
            val helper = RemoteActivityHelper(context, Executors.newSingleThreadExecutor())
            val intent = Intent(Intent.ACTION_VIEW)
                .addCategory(Intent.CATEGORY_BROWSABLE)
                .setData(Uri.parse(PHONE_MAP_DEEP_LINK))
            helper.startRemoteActivity(intent, null).await()
            true
        }.getOrDefault(false)
    }
}
