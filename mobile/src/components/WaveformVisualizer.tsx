import React from "react";
import { StyleSheet, View } from "react-native";
import {
  NOON_HAPTIC_WAVEFORMS,
  type HapticPhase,
} from "@shared/src/prayer-types";
import type { NoonPalette } from "../theme/noonTheme";

interface WaveformVisualizerProps {
  phase: HapticPhase;
  palette: NoonPalette;
  active?: boolean;
  compact?: boolean;
}

/**
 * Renders timing-proportional visual bars for the canonical 970 ms Noon waveforms:
 * - pre   (`~~~ ~ ~`): [0, 450, 140, 120, 140, 120] ms
 * - waktu (`~ ~~~ ~`): [0, 120, 140, 450, 140, 120] ms
 * - post  (`~ ~ ~~~`): [0, 120, 140, 120, 140, 450] ms
 */
export function WaveformVisualizer({
  phase,
  palette,
  active = true,
  compact = false,
}: WaveformVisualizerProps) {
  const spec = NOON_HAPTIC_WAVEFORMS[phase];
  const maxHeight = compact ? 16 : 24;
  const scaleWidth = compact ? 0.12 : 0.18;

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
      key: `${phase}-${i}`,
      isPulse: i % 2 === 1,
      durationMs,
      amplitude,
    });
  }

  return (
    <View
      style={[styles.container, { height: maxHeight }]}
      accessibilityLabel={`${spec.label} rhythm ${spec.notation}, 970 milliseconds`}
    >
      {segments.map((seg) => {
        const width = Math.max(4, Math.round(seg.durationMs * scaleWidth));
        if (!seg.isPulse) {
          return <View key={seg.key} style={{ width: Math.max(4, Math.round(width * 0.45)) }} />;
        }
        const heightRatio = Math.max(0.45, seg.amplitude / 255);
        const barHeight = Math.round(maxHeight * heightRatio);
        const isPrimaryPulse = seg.durationMs >= 400;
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
