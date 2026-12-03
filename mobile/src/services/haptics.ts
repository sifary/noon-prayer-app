import { Platform, Vibration } from "react-native";
import * as Haptics from "expo-haptics";
import {
  NOON_HAPTIC_WAVEFORMS,
  type HapticPhase,
} from "@shared/src/prayer-types";

/**
 * Plays the canonical Design System 1.0 970 ms waveform on Android phones via `Vibration.vibrate`
 * (non-repeating `repeat = false`), with a safe tactile fallback on iOS/Web.
 */
export async function playNoonPhoneHaptic(phase: HapticPhase): Promise<void> {
  const spec = NOON_HAPTIC_WAVEFORMS[phase];

  if (Platform.OS === "android") {
    // React Native Vibration.vibrate(pattern, false) accepts [wait, vibrate, wait, vibrate...] ms
    Vibration.vibrate([...spec.timingsMs], false);
    return;
  }

  if (Platform.OS === "ios") {
    const style =
      phase === "waktu"
        ? Haptics.ImpactFeedbackStyle.Heavy
        : Haptics.ImpactFeedbackStyle.Medium;
    await Haptics.impactAsync(style);
    return;
  }

  // Web preview fallback when Navigator.vibrate is available
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    navigator.vibrate([...spec.timingsMs.slice(1)]);
  }
}
