import React from "react";
import { StyleSheet, View } from "react-native";
import {
  DEFAULT_HAPTIC_PROFILE_ID,
  NOON_HAPTIC_PROFILES,
  type HapticPhase,
  type HapticProfileId,
} from "@shared/src/prayer-types";
import type { NoonPalette } from "../theme/noonTheme";

interface WaveformVisualizerProps {
  phase: HapticPhase;
  profileId?: HapticProfileId;
  palette: NoonPalette;
  active?: boolean;
  compact?: boolean;
}

/**
 * Renders timing- and amplitude-proportional visual bars dynamically for all 5
 * Noon tactile profiles (Zenith Chime, Noon Classic 970 ms, Silk Breath, Dewdrop Tap, Calm Pulse).
 */
export function WaveformVisualizer({
  phase,
  profileId = DEFAULT_HAPTIC_PROFILE_ID,
  palette,
  active = true,
  compact = false,
}: WaveformVisualizerProps) {
  const profile =
    NOON_HAPTIC_PROFILES[profileId] ??
    NOON_HAPTIC_PROFILES[DEFAULT_HAPTIC_PROFILE_ID];
  const spec = profile.stages[phase];
  const maxHeight = compact ? 16 : 24;
  const maxTiming = Math.max(...spec.timingsMs.slice(1), 1);
  const scaleWidth =
    maxTiming >= 300 ? (compact ? 0.12 : 0.18) : compact ? 0.16 : 0.24;

  const segments: Array<{
    key: string;
    isPulse: boolean;
    durationMs: number;
    amplitude: number;
  }> = [];

  for (let i = 1; i < spec.timingsMs.length; i += 1) {
    const durationMs = spec.timingsMs[i] ?? 0;
    const amplitude = spec.amplitudes[i] ?? 0;
    segments.push({
      key: `${profile.id}-${phase}-${i}`,
      isPulse: amplitude > 0,
      durationMs,
      amplitude,
    });
  }

  const peakAmp = Math.max(...segments.map((s) => s.amplitude), 1);

  return (
    <View
      style={[styles.container, { height: maxHeight }]}
      accessibilityLabel={`${profile.name} ${spec.label} rhythm ${spec.notation}, ${spec.durationMs} milliseconds`}
    >
      {segments.map((seg) => {
        const width = Math.max(4, Math.min(82, Math.round(seg.durationMs * scaleWidth)));
        if (!seg.isPulse) {
          return (
            <View
              key={seg.key}
              style={{ width: Math.max(4, Math.min(18, Math.round(width * 0.45))) }}
            />
          );
        }
        const heightRatio = Math.max(0.32, seg.amplitude / 255);
        const barHeight = Math.round(maxHeight * heightRatio);
        const isPrimaryPulse = seg.amplitude >= peakAmp * 0.88;
        const backgroundColor = !active
          ? palette.border
          : isPrimaryPulse
            ? palette.gold
            : palette.muted;

        return (
          <View
            key={seg.key}
            style={[
              styles.bar,
              {
                width,
                height: barHeight,
                backgroundColor,
                borderRadius: compact ? 3 : 4,
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
  },
  bar: {
    marginHorizontal: 1,
  },
});
