import { NativeModules, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import type {
  HapticPhase,
  HapticProfileId,
  HapticStrengthPreset,
  MonthlyPrayerSchedule,
  NoonUserPreferences,
} from "@shared/src/prayer-types";
import {
  toWatchPreferencesPayload,
  toWatchSchedulePayload,
  WEAR_SYNC_PATHS,
} from "./wearSyncPayloads";

export {
  toWatchPreferencesPayload,
  toWatchSchedulePayload,
  WEAR_SYNC_PATHS,
  type WatchCachedSchedulePayload,
  type WatchPreferencesPayload,
} from "./wearSyncPayloads";

export interface WearSyncResult {
  mode: "native_wearable" | "preview_fallback";
  syncedAtIso: string;
  connectedNodes: number;
  watchAppInstalled?: boolean;
  detail: string;
}

interface NativePreviewMessageResult {
  deliveredNodes: number;
  connectedNodes: number;
  watchAppInstalled: boolean;
  watchName: string;
}

interface NativeNoonWearSyncBridge {
  putDataItem(path: string, jsonPayload: string): Promise<number>;
  sendMessage(path: string, payload: string): Promise<number>;
  sendPreviewMessage?(
    path: string,
    payload: string
  ): Promise<NativePreviewMessageResult>;
  getConnectedNodeCount(): Promise<number>;
}

function getNativeModule(): NativeNoonWearSyncBridge | null {
  if (Platform.OS !== "android") return null;
  const expoMod = requireOptionalNativeModule<NativeNoonWearSyncBridge>(
    "NoonWearSync"
  );
  if (expoMod && typeof expoMod.putDataItem === "function") {
    return expoMod;
  }
  const legacyMod = NativeModules?.NoonWearSync as
    | NativeNoonWearSyncBridge
    | undefined;
  return legacyMod && typeof legacyMod.putDataItem === "function"
    ? legacyMod
    : null;
}

export async function pushScheduleToWatch(
  schedule: MonthlyPrayerSchedule
): Promise<WearSyncResult> {
  const payload = JSON.stringify(toWatchSchedulePayload(schedule));
  const native = getNativeModule();
  const nowIso = new Date().toISOString();

  if (native) {
    try {
      const nodes = await native.putDataItem(WEAR_SYNC_PATHS.SCHEDULE, payload);
      return {
        mode: "native_wearable",
        syncedAtIso: nowIso,
        connectedNodes: nodes,
        detail:
          nodes > 0
            ? `Synced ${schedule.zone} (${schedule.days.length}d) to Wear OS`
            : "Queued for watch via Wearable DataClient",
      };
    } catch {
      return {
        mode: "preview_fallback",
        syncedAtIso: nowIso,
        connectedNodes: 0,
        detail: "Wearable Data Layer unavailable on this device",
      };
    }
  }

  return {
    mode: "preview_fallback",
    syncedAtIso: nowIso,
    connectedNodes: 0,
    detail: `Payload ready (${schedule.zone}, ${schedule.days.length}d) · Link native Dev Client for live watch sync`,
  };
}

export async function pushPreferencesToWatch(
  prefs: NoonUserPreferences
): Promise<WearSyncResult> {
  const payload = JSON.stringify(toWatchPreferencesPayload(prefs));
  const native = getNativeModule();
  const nowIso = new Date().toISOString();

  if (native) {
    try {
      const nodes = await native.putDataItem(
        WEAR_SYNC_PATHS.PREFERENCES,
        payload
      );
      return {
        mode: "native_wearable",
        syncedAtIso: nowIso,
        connectedNodes: nodes,
        detail:
          nodes > 0
            ? "Alert rules & preset synced to watch"
            : "Preferences queued via Wearable DataClient",
      };
    } catch {
      return {
        mode: "preview_fallback",
        syncedAtIso: nowIso,
        connectedNodes: 0,
        detail: "Wearable Data Layer unavailable on this device",
      };
    }
  }

  return {
    mode: "preview_fallback",
    syncedAtIso: nowIso,
    connectedNodes: 0,
    detail: "Preferences queued · Link native Dev Client for live watch sync",
  };
}

export async function sendWatchHapticPreview(
  phase: HapticPhase,
  profileId?: HapticProfileId,
  strength?: HapticStrengthPreset,
  reducedSensory?: boolean
): Promise<WearSyncResult> {
  const native = getNativeModule();
  const nowIso = new Date().toISOString();
  const wirePayload =
    profileId || strength !== undefined || reducedSensory !== undefined
      ? JSON.stringify({
          phase,
          ...(profileId ? { profile: profileId } : {}),
          ...(strength ? { strength } : {}),
          ...(reducedSensory !== undefined ? { reducedSensory } : {}),
        })
      : phase;
  const stageLabel =
    phase === "pre" ? "Pre-prayer" : phase === "post" ? "Post-prayer" : "Waktu";

  if (native) {
    try {
      if (typeof native.sendPreviewMessage === "function") {
        const res = await native.sendPreviewMessage(
          WEAR_SYNC_PATHS.HAPTIC_PREVIEW,
          wirePayload
        );
        const watchLabel = res.watchName || "Wear OS watch";
        if (res.watchAppInstalled && res.deliveredNodes > 0) {
          return {
            mode: "native_wearable",
            syncedAtIso: nowIso,
            connectedNodes: res.connectedNodes,
            watchAppInstalled: true,
            detail: `Sent ${stageLabel} preview to ${watchLabel}`,
          };
        }
        if (res.connectedNodes > 0 && !res.watchAppInstalled) {
          return {
            mode: "native_wearable",
            syncedAtIso: nowIso,
            connectedNodes: res.connectedNodes,
            watchAppInstalled: false,
            detail: `Install Noon on ${watchLabel} to feel wrist previews`,
          };
        }
        return {
          mode: "native_wearable",
          syncedAtIso: nowIso,
          connectedNodes: 0,
          watchAppInstalled: false,
          detail: "No paired Wear OS watch reachable right now",
        };
      }

      const nodes = await native.sendMessage(
        WEAR_SYNC_PATHS.HAPTIC_PREVIEW,
        wirePayload
      );
      return {
        mode: "native_wearable",
        syncedAtIso: nowIso,
        connectedNodes: nodes,
        detail:
          nodes > 0
            ? `Sent ${stageLabel} preview to connected watch`
            : "No paired Wear OS watch reachable right now",
      };
    } catch {
      return {
        mode: "preview_fallback",
        syncedAtIso: nowIso,
        connectedNodes: 0,
        watchAppInstalled: false,
        detail: "Could not reach Wear OS watch via Bluetooth",
      };
    }
  }

  return {
    mode: "preview_fallback",
    syncedAtIso: nowIso,
    connectedNodes: 0,
    watchAppInstalled: false,
    detail: `Watch preview (${stageLabel}) requires paired Wear OS`,
  };
}
