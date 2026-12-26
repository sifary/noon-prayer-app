package com.noon.mobile.wearsync

import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Native Android Expo Module bridging the Noon smartphone companion app to the
 * Wear OS `WearSyncListenerService` via Play Services Wearable `DataClient`,
 * `MessageClient`, and `CapabilityClient` (`noon_wear_app`).
 *
 * Paths (locked):
 * - `/noon/schedule`       (DataMap key `"json"`)
 * - `/noon/preferences`    (DataMap key `"json"`)
 * - `/noon/haptic/preview` (JSON `{"phase":"...","profile":"..."}` or plain phase)
 */
class NoonWearSyncModule : Module() {
    companion object {
        private const val WEAR_CAPABILITY_NAME = "noon_wear_app"
    }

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

        AsyncFunction("sendPreviewMessage") { path: String, payload: String ->
            val context = appContext.reactContext
                ?: throw IllegalStateException("React context unavailable")

            val connectedNodes = runCatching {
                Tasks.await(Wearable.getNodeClient(context).connectedNodes)
            }.getOrElse { emptyList() }

            val capableNodes = runCatching {
                Tasks.await(
                    Wearable.getCapabilityClient(context)
                        .getCapability(WEAR_CAPABILITY_NAME, CapabilityClient.FILTER_REACHABLE)
                ).nodes.toList()
            }.getOrElse { emptyList() }

            val watchAppInstalled = capableNodes.isNotEmpty()
            val targetNodes = if (watchAppInstalled) capableNodes else connectedNodes
            val msgClient = Wearable.getMessageClient(context)
            val bytes = payload.toByteArray(Charsets.UTF_8)
            var delivered = 0
            for (node in targetNodes) {
                if (runCatching { Tasks.await(msgClient.sendMessage(node.id, path, bytes)) }.isSuccess) {
                    delivered += 1
                }
            }

            val watchName = (capableNodes.firstOrNull() ?: connectedNodes.firstOrNull())?.displayName ?: ""
            mapOf(
                "deliveredNodes" to delivered,
                "connectedNodes" to connectedNodes.size,
                "watchAppInstalled" to watchAppInstalled,
                "watchName" to watchName
            )
        }

        AsyncFunction("getConnectedNodeCount") {
            val context = appContext.reactContext ?: return@AsyncFunction 0
            val nodes = Tasks.await(Wearable.getNodeClient(context).connectedNodes)
            nodes.size
        }

        AsyncFunction("getWatchStatus") {
            val context = appContext.reactContext ?: return@AsyncFunction mapOf(
                "connectedNodes" to 0,
                "watchAppInstalled" to false,
                "watchName" to ""
            )
            val connectedNodes = runCatching {
                Tasks.await(Wearable.getNodeClient(context).connectedNodes)
            }.getOrElse { emptyList() }
            val capableNodes = runCatching {
                Tasks.await(
                    Wearable.getCapabilityClient(context)
                        .getCapability(WEAR_CAPABILITY_NAME, CapabilityClient.FILTER_REACHABLE)
                ).nodes.toList()
            }.getOrElse { emptyList() }
            val watchName = (capableNodes.firstOrNull() ?: connectedNodes.firstOrNull())?.displayName ?: ""
            mapOf(
                "connectedNodes" to connectedNodes.size,
                "watchAppInstalled" to capableNodes.isNotEmpty(),
                "watchName" to watchName
            )
        }
    }
}
