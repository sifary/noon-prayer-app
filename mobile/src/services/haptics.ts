import { Platform, Vibration } from "react-native";
import * as Haptics from "expo-haptics";
import { requireOptionalNativeModule } from "expo-modules-core";
import {
  DEFAULT_HAPTIC_PROFILE_ID,
  DEFAULT_HAPTIC_STRENGTH,
  NOON_HAPTIC_PROFILES,
  normalizeHapticProfileId,
  renderScaledPhoneWaveform,
  type HapticPhase,
  type HapticProfileId,
  type HapticStrengthPreset,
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

export type ChoreographyHapticCue =
  | "stroke_glide"
  | "zenith_rise"
  | "maddah_lock"
  | "morph_anchor"
  | "pen_write_soft"
  | "pen_write_accent"
  | "qibla_lock";

let activeArcCancelToken = 0;

/**
 * Plays the selected Noon tactile signature directly on the phone's hardware motor:
 * - Android native build: uses `NoonPhoneAlertsModule` (locked Classic 970 ms plus
 *   6 empirically validated silence-first sculpted waveforms with true 0-amplitude drops,
 *   amplitude-controlled Tier B + timings-only fallback, soft-knee strength scaling,
 *   & reduced-sensory mode).
 * - Expo Go / fallback Android: uses React Native `Vibration.vibrate(timings, false)`.
 * - iOS / Web: uses `expo-haptics` / `navigator.vibrate` fallback (zero double-triggering).
 */
export async function playNoonPhoneHaptic(
  phase: HapticPhase,
  profileId: HapticProfileId = DEFAULT_HAPTIC_PROFILE_ID,
  usage: PhoneHapticUsageMode = "preview",
  strength: HapticStrengthPreset = DEFAULT_HAPTIC_STRENGTH,
  reducedSensory = false,
  repeatTwice = false
): Promise<boolean> {
  const safeId = normalizeHapticProfileId(profileId, DEFAULT_HAPTIC_PROFILE_ID);
  const profile =
    NOON_HAPTIC_PROFILES[safeId] ??
    NOON_HAPTIC_PROFILES[DEFAULT_HAPTIC_PROFILE_ID];
  const spec = profile.stages[phase];
  const rendered = renderScaledPhoneWaveform(
    spec.timingsMs,
    spec.amplitudes,
    strength,
    {
      isClassic: Boolean(profile.lockedClassic),
      repeatTwice: !reducedSensory && repeatTwice,
    }
  );

  if (Platform.OS === "android") {
    const native = getNativeAlertsModule();
    if (native) {
      try {
        const played = await native.playHaptic(
          profile.id,
          phase,
          usage,
          strength,
          reducedSensory,
          repeatTwice
        );
        if (played) return true;
      } catch {
        // Fall through to standard Vibration API
      }
    }
    Vibration.cancel();
    Vibration.vibrate([...rendered.timingsMs], false);
    return true;
  }

  if (Platform.OS === "ios") {
    const style = reducedSensory
      ? Haptics.ImpactFeedbackStyle.Light
      : phase === "waktu"
        ? Haptics.ImpactFeedbackStyle.Heavy
        : Haptics.ImpactFeedbackStyle.Medium;
    await Haptics.impactAsync(style);
    return true;
  }

  if (
    typeof navigator !== "undefined" &&
    typeof navigator.vibrate === "function"
  ) {
    navigator.vibrate([...rendered.timingsMs.slice(1)]);
    return true;
  }
  return false;
}

/**
 * Auditions all 3 stages of a profile (`pre` -> `waktu` -> `post`) sequentially
 * with calm studio spacing so users can feel the full musical arc in one tap.
 * Cancels automatically if `stopNoonPhoneHaptic()` or a new preview is triggered.
 */
export function playFullHapticArc(
  profileId: HapticProfileId,
  strength: HapticStrengthPreset = DEFAULT_HAPTIC_STRENGTH,
  reducedSensory = false,
  onStage?: (stage: HapticPhase | null) => void,
  repeatTwice = false
): () => void {
  const token = ++activeArcCancelToken;
  const safeId = normalizeHapticProfileId(profileId, DEFAULT_HAPTIC_PROFILE_ID);
  const profile =
    NOON_HAPTIC_PROFILES[safeId] ??
    NOON_HAPTIC_PROFILES[DEFAULT_HAPTIC_PROFILE_ID];
  const stages: readonly HapticPhase[] = ["pre", "waktu", "post"];
  const timers: ReturnType<typeof setTimeout>[] = [];

  const cancel = () => {
    if (activeArcCancelToken === token) {
      activeArcCancelToken++;
    }
    for (const t of timers) clearTimeout(t);
    timers.length = 0;
    onStage?.(null);
    void stopNoonPhoneHaptic();
  };

  let offsetMs = 0;
  for (const stage of stages) {
    const stageStart = offsetMs;
    const spec = profile.stages[stage];
    const scaled = renderScaledPhoneWaveform(
      spec.timingsMs,
      spec.amplitudes,
      strength,
      {
        isClassic: Boolean(profile.lockedClassic),
        repeatTwice: !reducedSensory && repeatTwice,
      }
    );
    const dur = Math.max(500, scaled.durationMs);
    timers.push(
      setTimeout(() => {
        if (activeArcCancelToken !== token) return;
        onStage?.(stage);
        void playNoonPhoneHaptic(
          stage,
          profile.id,
          "preview",
          strength,
          reducedSensory,
          repeatTwice
        );
      }, stageStart)
    );
    offsetMs += dur + 550;
  }

  timers.push(
    setTimeout(() => {
      if (activeArcCancelToken !== token) return;
      onStage?.(null);
    }, offsetMs)
  );

  return cancel;
}

/**
 * Immediately cancels any in-flight hardware vibration (used when switching tabs,
 * closing bottom sheets, or starting a new preview so sensations never overlap).
 */
export async function stopNoonPhoneHaptic(): Promise<void> {
  activeArcCancelToken++;
  if (Platform.OS === "android") {
    const native = getNativeAlertsModule();
    if (native && typeof native.stopHaptic === "function") {
      try {
        await native.stopHaptic();
        return;
      } catch {
        // Fall back to RN Vibration.cancel()
      }
    }
    Vibration.cancel();
    return;
  }
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.vibrate === "function"
  ) {
    navigator.vibrate(0);
  }
}

/**
 * Synchronized visual-haptic choreography micro-cues for:
 * - Elongated first-open splash strokes (`stroke_glide`, `zenith_rise`, `maddah_lock`)
 * - Surah Al-Qalam (68:1) emblem morph & R->L calligraphy writing (`morph_anchor`, `pen_write_soft`, `pen_write_accent`)
 * - Qibla compass ±3° Emerald alignment lock-on (`qibla_lock`)
 */
export async function playChoreographyCue(
  cue: ChoreographyHapticCue,
  options?: { reducedMotion?: boolean; reducedSensory?: boolean }
): Promise<void> {
  if (options?.reducedMotion || options?.reducedSensory) return;

  if (Platform.OS === "android") {
    const native = getNativeAlertsModule();
    if (native && typeof native.playChoreographyCue === "function") {
      try {
        await native.playChoreographyCue(cue, Boolean(options?.reducedSensory));
        return;
      } catch {
        // Fall through gently
      }
    }
    try {
      if (cue === "maddah_lock" || cue === "qibla_lock") {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } else {
        await Haptics.selectionAsync();
      }
    } catch {
      // Ignore on unsupported runtimes
    }
    return;
  }

  if (Platform.OS === "ios") {
    try {
      if (cue === "maddah_lock" || cue === "zenith_rise" || cue === "qibla_lock") {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } else {
        await Haptics.selectionAsync();
      }
    } catch {
      // Ignore
    }
  }
}

/**
 * Subtle UI micro-tick feedback for switches, minute chips, profile taps,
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
