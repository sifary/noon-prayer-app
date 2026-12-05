import { NativeModules, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import type {
  HapticPhase,
  HapticProfileId,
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
  detail: string;
}

interface NativeNoonWearSyncBridge {
  putDataItem(path: string, jsonPayload: string): Promise<number>;
  sendMessage(path: string, payload: string): Promise<number>;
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
  profileId?: HapticProfileId
): Promise<WearSyncResult> {
  const native = getNativeModule();
  const nowIso = new Date().toISOString();
  const wirePayload = profileId
    ? JSON.stringify({ phase, profile: profileId })
    : phase;

  if (native) {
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
          ? `Played ${profileId ?? "active"} (${phase}) on connected watch`
          : "No paired watch reachable right now",
    };
  }

  return {
    mode: "preview_fallback",
    syncedAtIso: nowIso,
    connectedNodes: 0,
    detail: `Watch preview (${profileId ?? "default"} · ${phase}) requires paired Wear OS`,
  };
}
