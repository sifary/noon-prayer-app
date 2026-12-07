import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import type {
  NoonCompassNativeModule,
  RawCompassEvent,
} from "../../modules/noon-compass";

export type { RawCompassEvent };

export interface CompassHardwareCapabilities {
  hasMagnetometer: boolean;
  hasRotationVector: boolean;
  hasAccelerometer: boolean;
}

function getNativeCompassModule(): NoonCompassNativeModule | null {
  if (Platform.OS !== "android") return null;
  const mod = requireOptionalNativeModule<NoonCompassNativeModule>("NoonCompass");
  return mod && typeof mod.startCompass === "function" ? mod : null;
}

export async function getCompassHardwareCapabilities(): Promise<CompassHardwareCapabilities> {
  const mod = getNativeCompassModule();
  if (!mod) {
    return {
      hasMagnetometer: false,
      hasRotationVector: false,
      hasAccelerometer: false,
    };
  }
  try {
    return await mod.getHardwareCapabilities();
  } catch {
    return {
      hasMagnetometer: false,
      hasRotationVector: false,
      hasAccelerometer: false,
    };
  }
}

export async function startNativeCompass(
  lat: number,
  lng: number,
  altMeters = 20
): Promise<boolean> {
  const mod = getNativeCompassModule();
  if (!mod) return false;
  try {
    return await mod.startCompass(lat, lng, altMeters);
  } catch {
    return false;
  }
}

export async function stopNativeCompass(): Promise<void> {
  const mod = getNativeCompassModule();
  if (!mod) return;
  try {
    await mod.stopCompass();
  } catch {
    // Ignore when already stopped
  }
}

export function subscribeNativeCompass(
  listener: (event: RawCompassEvent) => void
): { remove: () => void } {
  const mod = getNativeCompassModule();
  if (!mod || typeof mod.addListener !== "function") {
    return { remove: () => {} };
  }
  try {
    return mod.addListener("onCompassUpdate", listener);
  } catch {
    return { remove: () => {} };
  }
}
