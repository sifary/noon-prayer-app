import { Platform, Vibration } from "react-native";
import * as Haptics from "expo-haptics";
import { requireOptionalNativeModule } from "expo-modules-core";
import {
  DEFAULT_HAPTIC_PROFILE_ID,
  NOON_HAPTIC_PROFILES,
  type HapticPhase,
  type HapticProfileId,
} from "@shared/src/prayer-types";
import type { NoonPhoneAlertsNativeModule } from "../../modules/noon-phone-alerts";

function getNativeAlertsModule(): NoonPhoneAlertsNativeModule | null {
  if (Platform.OS !== "android") return null;
  const mod = requireOptionalNativeModule<NoonPhoneAlertsNativeModule>(
    "NoonPhoneAlerts"
  );
  return mod && typeof mod.playHaptic === "function" ? mod : null;
}

export type PhoneHapticUsageMode = "preview" | "alarm" | "notification";

/**
 * Plays the selected Noon tactile signature directly on the phone's hardware motor:
 * - Android native build: uses `NoonPhoneAlertsModule` (`VibratorManager` + Android 11/12+
 *   LRA composed primitives + amplitude waveforms + explicit `VibrationAttributes`).
 *   Interactive in-app previews default to `"preview"` (`USAGE_ALARM`) so auditioning styles
 *   always vibrates reliably even in Silent Mode or while Pixel Watch mutes phone notifications.
 * - Expo Go / fallback Android: uses React Native `Vibration.vibrate(timings, false)`.
 * - iOS / Web: uses `expo-haptics` / `navigator.vibrate` fallback.
 */
export async function playNoonPhoneHaptic(
  phase: HapticPhase,
  profileId: HapticProfileId = DEFAULT_HAPTIC_PROFILE_ID,
  usage: PhoneHapticUsageMode = "preview"
): Promise<boolean> {
  const profile =
    NOON_HAPTIC_PROFILES[profileId] ??
    NOON_HAPTIC_PROFILES[DEFAULT_HAPTIC_PROFILE_ID];
  const spec = profile.stages[phase];

  if (Platform.OS === "android") {
    const native = getNativeAlertsModule();
    if (native) {
      try {
        const played = await native.playHaptic(profile.id, phase, usage);
        if (played) return true;
      } catch {
        // Fall through to standard Vibration API
      }
    }
    Vibration.cancel();
    Vibration.vibrate([...spec.timingsMs], false);
    return true;
  }

  if (Platform.OS === "ios") {
    const style =
      phase === "waktu"
        ? Haptics.ImpactFeedbackStyle.Heavy
        : Haptics.ImpactFeedbackStyle.Medium;
    await Haptics.impactAsync(style);
    return true;
  }

  if (
    typeof navigator !== "undefined" &&
    typeof navigator.vibrate === "function"
  ) {
    navigator.vibrate([...spec.timingsMs.slice(1)]);
    return true;
  }
  return false;
}

/**
 * Subtle Duolingo-style micro-tick feedback for switches, minute chips, profile taps,
 * and triggering the Schedule logo-to-Quranic-verse morph.
 */
export async function playUiMicroTick(): Promise<void> {
  if (Platform.OS === "android") {
    const native = getNativeAlertsModule();
    if (native) {
      try {
        await native.playMicroTick();
        return;
      } catch {
        // Ignore and fall back
      }
    }
    try {
      await Haptics.selectionAsync();
    } catch {
      // Ignore on unsupported runtimes
    }
    return;
  }
  if (Platform.OS === "ios") {
    try {
      await Haptics.selectionAsync();
    } catch {
      // Ignore
    }
  }
}
