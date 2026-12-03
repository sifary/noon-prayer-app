package com.noon.mobile.wearsync

import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Native Android Expo Module bridging the Noon smartphone companion app to the
 * Wear OS `WearSyncListenerService` via Play Services Wearable `DataClient` & `MessageClient`.
 *
 * Paths (locked):
 * - `/noon/schedule`       (DataMap key `"json"`)
 * - `/noon/preferences`    (DataMap key `"json"`)
 * - `/noon/haptic/preview` (UTF-8 message `"pre" | "waktu" | "post"`)
 */
class NoonWearSyncModule : Module() {
    override fun definition() = ModuleDefinition {
        Name("NoonWearSync")

        AsyncFunction("putDataItem") { path: String, jsonPayload: String ->
            val context = appContext.reactContext
                ?: throw IllegalStateException("React context unavailable")
            val putRequest = PutDataMapRequest.create(path).apply {
                dataMap.putString("json", jsonPayload)
                dataMap.putLong("updatedAt", System.currentTimeMillis())
            }.asPutDataRequest().setUrgent()

            Tasks.await(Wearable.getDataClient(context).putDataItem(putRequest))
            val nodes = Tasks.await(Wearable.getNodeClient(context).connectedNodes)
            nodes.size
        }

        AsyncFunction("sendMessage") { path: String, payload: String ->
            val context = appContext.reactContext
                ?: throw IllegalStateException("React context unavailable")
            val nodes = Tasks.await(Wearable.getNodeClient(context).connectedNodes)
            val msgClient = Wearable.getMessageClient(context)
            val bytes = payload.toByteArray(Charsets.UTF_8)
            for (node in nodes) {
                Tasks.await(msgClient.sendMessage(node.id, path, bytes))
            }
            nodes.size
        }

        AsyncFunction("getConnectedNodeCount") {
            val context = appContext.reactContext ?: return@AsyncFunction 0
            val nodes = Tasks.await(Wearable.getNodeClient(context).connectedNodes)
            nodes.size
        }
    }
}
