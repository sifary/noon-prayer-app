import { NativeModules, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import { formatShortWatchArea } from "@shared/src/location-format";
import type {
  AppLanguageId,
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

export interface WearWatchStatus {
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
  getWatchStatus?(): Promise<WearWatchStatus>;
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

function localizeStage(phase: HapticPhase, lang: AppLanguageId): string {
  switch (lang) {
    case "ms":
      return phase === "pre" ? "Pra-solat" : phase === "post" ? "Pasca-solat" : "Waktu";
    case "id":
      return phase === "pre" ? "Pra-salat" : phase === "post" ? "Pasca-salat" : "Waktu";
    case "ar":
      return phase === "pre" ? "قبل الصلاة" : phase === "post" ? "بعد الصلاة" : "دخول الوقت";
    default:
      return phase === "pre" ? "Pre-prayer" : phase === "post" ? "Post-prayer" : "Waktu";
  }
}

export async function getWearWatchStatus(): Promise<WearWatchStatus> {
  const native = getNativeModule();
  if (!native) {
    return { connectedNodes: 0, watchAppInstalled: false, watchName: "" };
  }
  try {
    if (typeof native.getWatchStatus === "function") {
      const res = await native.getWatchStatus();
      return {
        connectedNodes: typeof res?.connectedNodes === "number" ? res.connectedNodes : 0,
        watchAppInstalled: Boolean(res?.watchAppInstalled),
        watchName: typeof res?.watchName === "string" ? res.watchName : "",
      };
    }
    const count = await native.getConnectedNodeCount();
    return {
      connectedNodes: typeof count === "number" ? count : 0,
      watchAppInstalled: count > 0,
      watchName: "",
    };
  } catch {
    return { connectedNodes: 0, watchAppInstalled: false, watchName: "" };
  }
}

export async function pushScheduleToWatch(
  schedule: MonthlyPrayerSchedule,
  locationFallback?: {
    lat?: number;
    lng?: number;
    countryCode?: string;
    district?: string;
    locality?: string;
    state?: string;
    countryName?: string;
    zoneName?: string;
  },
  lang: AppLanguageId = "en"
): Promise<WearSyncResult> {
  const watchPayload = toWatchSchedulePayload(schedule, locationFallback);
  const payload = JSON.stringify(watchPayload);
  const watchArea =
    watchPayload.displayArea ||
    formatShortWatchArea({
      zone: schedule.zone,
      zoneName: schedule.zoneName ?? locationFallback?.zoneName,
      locality: locationFallback?.locality,
      state: locationFallback?.state,
      countryCode: schedule.countryCode ?? locationFallback?.countryCode,
      countryName: locationFallback?.countryName,
    });
  const native = getNativeModule();
  const nowIso = new Date().toISOString();

  if (native) {
    try {
      const nodes = await native.putDataItem(WEAR_SYNC_PATHS.SCHEDULE, payload);
      const detail =
        nodes > 0
          ? lang === "ms"
            ? `${watchArea} (${schedule.days.length} hari) disegerak ke Wear OS`
            : lang === "id"
              ? `${watchArea} (${schedule.days.length} hari) tersinkron ke Wear OS`
              : lang === "ar"
                ? `تمت مزامنة ${watchArea} (${schedule.days.length} يوماً) مع Wear OS`
                : `Synced ${watchArea} (${schedule.days.length}d) to Wear OS`
          : lang === "ms"
            ? "Dijadualkan untuk jam melalui Wearable DataClient"
            : lang === "id"
              ? "Antre ke jam melalui Wearable DataClient"
              : lang === "ar"
                ? "بانتظار المزامنة مع الساعة عبر Wearable DataClient"
                : "Queued for watch via Wearable DataClient";
      return {
        mode: "native_wearable",
        syncedAtIso: nowIso,
        connectedNodes: nodes,
        detail,
      };
    } catch {
      return {
        mode: "preview_fallback",
        syncedAtIso: nowIso,
        connectedNodes: 0,
        detail:
          lang === "ms"
            ? "Lapisan Data Wear OS tidak tersedia pada peranti ini"
            : lang === "id"
              ? "Wearable Data Layer tidak tersedia di perangkat ini"
              : lang === "ar"
                ? "خدمة مزامنة Wear OS غير متوفرة على هذا الجهاز"
                : "Wearable Data Layer unavailable on this device",
      };
    }
  }

  return {
    mode: "preview_fallback",
    syncedAtIso: nowIso,
    connectedNodes: 0,
    detail:
      lang === "ms"
        ? `Data sedia (${watchArea}, ${schedule.days.length}h) · Sambung jam Wear OS`
        : lang === "id"
          ? `Data siap (${watchArea}, ${schedule.days.length}h) · Hubungkan jam Wear OS`
          : lang === "ar"
            ? `البيانات جاهزة (${watchArea}) · وصّل ساعة Wear OS`
            : `Payload ready (${watchArea}, ${schedule.days.length}d) · Link native Dev Client for live watch sync`,
  };
}

export async function pushPreferencesToWatch(
  prefs: NoonUserPreferences
): Promise<WearSyncResult> {
  const lang = prefs.appLanguage ?? "en";
  const payload = JSON.stringify(toWatchPreferencesPayload(prefs));
  const native = getNativeModule();
  const nowIso = new Date().toISOString();

  if (native) {
    try {
      const nodes = await native.putDataItem(
        WEAR_SYNC_PATHS.PREFERENCES,
        payload
      );
      const detail =
        nodes > 0
          ? lang === "ms"
            ? "Tetapan isyarat & gaya getaran disegerak ke jam"
            : lang === "id"
              ? "Aturan pengingat & getaran tersinkron ke jam"
              : lang === "ar"
                ? "تمت مزامنة التنبيهات والاهتزازات مع الساعة"
                : "Alert rules & preset synced to watch"
          : lang === "ms"
            ? "Tetapan dijadualkan untuk jam melalui Wearable DataClient"
            : lang === "id"
              ? "Pengaturan diantrekan melalui Wearable DataClient"
              : lang === "ar"
                ? "تمت جدولة التفضيلات للساعة"
                : "Preferences queued via Wearable DataClient";
      return {
        mode: "native_wearable",
        syncedAtIso: nowIso,
        connectedNodes: nodes,
        detail,
      };
    } catch {
      return {
        mode: "preview_fallback",
        syncedAtIso: nowIso,
        connectedNodes: 0,
        detail:
          lang === "ms"
            ? "Lapisan Data Wear OS tidak tersedia pada peranti ini"
            : lang === "id"
              ? "Wearable Data Layer tidak tersedia di perangkat ini"
              : lang === "ar"
                ? "خدمة مزامنة Wear OS غير متوفرة على هذا الجهاز"
                : "Wearable Data Layer unavailable on this device",
      };
    }
  }

  return {
    mode: "preview_fallback",
    syncedAtIso: nowIso,
    connectedNodes: 0,
    detail:
      lang === "ms"
        ? "Tetapan disimpan untuk jam Wear OS"
        : lang === "id"
          ? "Pengaturan siap untuk jam Wear OS"
          : lang === "ar"
            ? "التفضيلات جاهزة لساعة Wear OS"
            : "Preferences queued · Link native Dev Client for live watch sync",
  };
}

export async function sendWatchHapticPreview(
  phase: HapticPhase,
  profileId?: HapticProfileId,
  strength?: HapticStrengthPreset,
  reducedSensory?: boolean,
  lang: AppLanguageId = "en"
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
  const stageLabel = localizeStage(phase, lang);

  if (native) {
    try {
      if (typeof native.sendPreviewMessage === "function") {
        const res = await native.sendPreviewMessage(
          WEAR_SYNC_PATHS.HAPTIC_PREVIEW,
          wirePayload
        );
        const watchLabel = res.watchName || "Wear OS";
        if (res.watchAppInstalled && res.deliveredNodes > 0) {
          return {
            mode: "native_wearable",
            syncedAtIso: nowIso,
            connectedNodes: res.connectedNodes,
            watchAppInstalled: true,
            detail:
              lang === "ms"
                ? `Pratonton ${stageLabel} dihantar ke ${watchLabel}`
                : lang === "id"
                  ? `Pratinjau ${stageLabel} dikirim ke ${watchLabel}`
                  : lang === "ar"
                    ? `تم إرسال تجربة ${stageLabel} إلى ${watchLabel}`
                    : `Sent ${stageLabel} preview to ${watchLabel}`,
          };
        }
        if (res.connectedNodes > 0 && !res.watchAppInstalled) {
          return {
            mode: "native_wearable",
            syncedAtIso: nowIso,
            connectedNodes: res.connectedNodes,
            watchAppInstalled: false,
            detail:
              lang === "ms"
                ? `Pasang Noon pada ${watchLabel} untuk rasa pratonton di jam`
                : lang === "id"
                  ? `Pasang Noon di ${watchLabel} untuk merasakan getaran jam`
                  : lang === "ar"
                    ? `ثبّت تطبيق نون على ${watchLabel} لتجربة الاهتزاز`
                    : `Install Noon on ${watchLabel} to feel wrist previews`,
          };
        }
        return {
          mode: "native_wearable",
          syncedAtIso: nowIso,
          connectedNodes: 0,
          watchAppInstalled: false,
          detail:
            lang === "ms"
              ? "Tiada jam Wear OS yang bersambung buat masa ini"
              : lang === "id"
                ? "Tidak ada jam Wear OS terhubung saat ini"
                : lang === "ar"
                  ? "لا توجد ساعة Wear OS متصلة حالياً"
                  : "No paired Wear OS watch reachable right now",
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
            ? lang === "ms"
              ? `Pratonton ${stageLabel} dihantar ke jam`
              : lang === "id"
                ? `Pratinjau ${stageLabel} dikirim ke jam`
                : lang === "ar"
                  ? `تم إرسال تجربة ${stageLabel} إلى الساعة`
                  : `Sent ${stageLabel} preview to connected watch`
            : lang === "ms"
              ? "Tiada jam Wear OS yang bersambung buat masa ini"
              : lang === "id"
                ? "Tidak ada jam Wear OS terhubung saat ini"
                : lang === "ar"
                  ? "لا توجد ساعة Wear OS متصلة حالياً"
                  : "No paired Wear OS watch reachable right now",
      };
    } catch {
      return {
        mode: "preview_fallback",
        syncedAtIso: nowIso,
        connectedNodes: 0,
        watchAppInstalled: false,
        detail:
          lang === "ms"
            ? "Tidak dapat menghubungi jam Wear OS melalui Bluetooth"
            : lang === "id"
              ? "Tidak dapat menjangkau jam Wear OS lewat Bluetooth"
              : lang === "ar"
                ? "تعذّر الوصول إلى ساعة Wear OS عبر البلوتوث"
                : "Could not reach Wear OS watch via Bluetooth",
      };
    }
  }

  return {
    mode: "preview_fallback",
    syncedAtIso: nowIso,
    connectedNodes: 0,
    watchAppInstalled: false,
    detail:
      lang === "ms"
        ? `Pratonton jam (${stageLabel}) memerlukan Wear OS berpasangan`
        : lang === "id"
          ? `Pratinjau jam (${stageLabel}) memerlukan Wear OS terhubung`
          : lang === "ar"
            ? `تجربة الساعة (${stageLabel}) تتطلب اقتران Wear OS`
            : `Watch preview (${stageLabel}) requires paired Wear OS`,
  };
}
