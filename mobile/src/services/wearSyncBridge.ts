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
      return phase === "pre"
        ? "Sebelum masuk waktu"
        : phase === "post"
          ? "Selepas solat"
          : "Masuk waktu";
    case "id":
      return phase === "pre"
        ? "Sebelum masuk waktu"
        : phase === "post"
          ? "Setelah salat"
          : "Masuk waktu";
    case "ar":
      return phase === "pre"
        ? "قبل الصلاة"
        : phase === "post"
          ? "بعد الصلاة"
          : "دخول الوقت";
    default:
      return phase === "pre"
        ? "Before prayer"
        : phase === "post"
          ? "After prayer"
          : "Prayer time";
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
            ? `Jadual ${schedule.days.length} hari untuk ${watchArea} sudah ada di jam`
            : lang === "id"
              ? `Jadwal ${schedule.days.length} hari untuk ${watchArea} sudah ada di jam`
              : lang === "ar"
                ? `أصبح جدول ${watchArea} لمدة ${schedule.days.length} يوماً على الساعة`
                : `${schedule.days.length}-day schedule for ${watchArea} is on your watch`
          : lang === "ms"
            ? "Akan dihantar apabila jam bersambung"
            : lang === "id"
              ? "Akan dikirim saat jam terhubung"
              : lang === "ar"
                ? "سيُرسَل عند اتصال الساعة"
                : "Will send when your watch connects";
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
            ? "Telefon ini tidak dapat bersambung dengan jam"
            : lang === "id"
              ? "Ponsel ini tidak dapat terhubung ke jam"
              : lang === "ar"
                ? "لا يمكن لهذا الهاتف الاتصال بساعة"
                : "This phone can't connect to a watch",
      };
    }
  }

  return {
    mode: "preview_fallback",
    syncedAtIso: nowIso,
    connectedNodes: 0,
    detail:
      lang === "ms"
        ? `Jadual untuk ${watchArea} sudah sedia. Sambungkan jam anda.`
        : lang === "id"
          ? `Jadwal untuk ${watchArea} sudah siap. Hubungkan jam Anda.`
          : lang === "ar"
            ? `جدول ${watchArea} جاهز. وصّل ساعتك.`
            : `Schedule for ${watchArea} is ready. Connect your watch.`,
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
            ? "Tetapan isyarat dan gaya getaran sudah dihantar ke jam"
            : lang === "id"
              ? "Pengaturan pengingat dan gaya getaran sudah dikirim ke jam"
              : lang === "ar"
                ? "تم إرسال إعدادات التنبيه ونمط الاهتزاز إلى الساعة"
                : "Alert settings and vibration style sent to your watch"
          : lang === "ms"
            ? "Tetapan akan dihantar apabila jam bersambung"
            : lang === "id"
              ? "Pengaturan akan dikirim saat jam terhubung"
              : lang === "ar"
                ? "ستُرسَل الإعدادات عند اتصال الساعة"
                : "Settings will send when your watch connects";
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
            ? "Telefon ini tidak dapat bersambung dengan jam"
            : lang === "id"
              ? "Ponsel ini tidak dapat terhubung ke jam"
              : lang === "ar"
                ? "لا يمكن لهذا الهاتف الاتصال بساعة"
                : "This phone can't connect to a watch",
      };
    }
  }

  return {
    mode: "preview_fallback",
    syncedAtIso: nowIso,
    connectedNodes: 0,
    detail:
      lang === "ms"
        ? "Tetapan disimpan untuk jam anda"
        : lang === "id"
          ? "Pengaturan tersimpan untuk jam Anda"
          : lang === "ar"
            ? "تم الحفظ لساعتك"
            : "Saved for your watch",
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
              ? "Tiada jam yang bersambung sekarang"
              : lang === "id"
                ? "Tidak ada jam yang terhubung saat ini"
                : lang === "ar"
                  ? "لا توجد ساعة متصلة حالياً"
                  : "No watch connected right now",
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
              ? `Getaran ujian dihantar ke jam (${stageLabel})`
              : lang === "id"
                ? `Getaran uji dikirim ke jam (${stageLabel})`
                : lang === "ar"
                  ? `أُرسل اهتزاز تجريبي إلى الساعة (${stageLabel})`
                  : `Test vibration sent to your watch (${stageLabel})`
            : lang === "ms"
              ? "Tiada jam yang bersambung sekarang"
              : lang === "id"
                ? "Tidak ada jam yang terhubung saat ini"
                : lang === "ar"
                  ? "لا توجد ساعة متصلة حالياً"
                  : "No watch connected right now",
      };
    } catch {
      return {
        mode: "preview_fallback",
        syncedAtIso: nowIso,
        connectedNodes: 0,
        watchAppInstalled: false,
        detail:
          lang === "ms"
            ? "Tidak dapat menghubungi jam melalui Bluetooth"
            : lang === "id"
              ? "Tidak dapat menjangkau jam lewat Bluetooth"
              : lang === "ar"
                ? "تعذّر الوصول إلى الساعة عبر البلوتوث"
                : "Couldn't reach your watch over Bluetooth",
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
        ? `Ujian getaran jam (${stageLabel}) memerlukan jam yang bersambung`
        : lang === "id"
          ? `Uji getaran jam (${stageLabel}) memerlukan jam yang terhubung`
          : lang === "ar"
            ? `تجربة الساعة (${stageLabel}) تتطلب ساعة متصلة`
            : `Watch test (${stageLabel}) needs a connected watch`,
  };
}
