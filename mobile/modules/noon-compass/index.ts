import { requireOptionalNativeModule } from "expo-modules-core";
import type { CompassSensorAccuracy } from "@shared/src/qibla-math";

export interface RawCompassEvent {
  hasMagnetometer: boolean;
  trueHeadingDeg: number;
  magneticHeadingDeg: number;
  declinationDeg: number;
  errorConeDeg: number;
  measuredFluxUt: number;
  expectedFluxUt: number;
  pitchDeg: number;
  rollDeg: number;
  tiltDeg: number;
  sensorAccuracy: CompassSensorAccuracy;
  usingFusedOrientation: boolean;
}

export interface NoonCompassNativeModule {
  getHardwareCapabilities(): Promise<{
    hasMagnetometer: boolean;
    hasRotationVector: boolean;
    hasAccelerometer: boolean;
  }>;
  startCompass(lat: number, lng: number, altMeters: number): Promise<boolean>;
  stopCompass(): Promise<boolean>;
  addListener(
    eventName: "onCompassUpdate",
    listener: (event: RawCompassEvent) => void
  ): { remove: () => void };
}

export default requireOptionalNativeModule<NoonCompassNativeModule>(
  "NoonCompass"
);
