import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Stop,
} from "react-native-svg";
import {
  DEFAULT_HAPTIC_PROFILE_ID,
  DEFAULT_HAPTIC_STRENGTH,
  NOON_HAPTIC_PROFILES,
  scaleHapticIntensity,
  type HapticPhase,
  type HapticProfileId,
  type HapticStrengthPreset,
} from "@shared/src/prayer-types";
import type { NoonPalette } from "../theme/noonTheme";

interface WaveformVisualizerProps {
  phase: HapticPhase;
  profileId?: HapticProfileId;
  strength?: HapticStrengthPreset;
  palette: NoonPalette;
  active?: boolean;
  compact?: boolean;
}

/**
 * Renders tactile waveform visualizations across all 6 Noon profiles:
 * - `noon_classic` (Locked Default): preserves canonical proportional 970 ms bars.
 * - All 5 redesigned/new profiles (`zenith_chime`, `coin_spin`, `silk_breath`,
 *   `dewdrop_tap`, `heartbeat_nudge`): renders crisp filled SVG tactile envelope curves
 *   aligned with the Start / Mid-Sustain / Finish diagrams (plus spin tick markers for Coin Spin).
 */
export function WaveformVisualizer({
  phase,
  profileId = DEFAULT_HAPTIC_PROFILE_ID,
  strength = DEFAULT_HAPTIC_STRENGTH,
  palette,
  active = true,
  compact = false,
}: WaveformVisualizerProps) {
  const profile =
    NOON_HAPTIC_PROFILES[profileId] ??
    NOON_HAPTIC_PROFILES[DEFAULT_HAPTIC_PROFILE_ID];
  const spec = profile.stages[phase];
  const maxHeight = compact ? 18 : 28;

  // 1. Non-Classic curved envelope SVG rendering
  const tokens = spec.tokens;
  if (!profile.lockedClassic && tokens && tokens.envelopePoints.length >= 2) {
    const svgW = compact ? 128 : 210;
    const svgH = maxHeight;
    const padX = 2;
    const padTop = 3;
    const padBottom = 2;
    const drawW = svgW - padX * 2;
    const drawH = svgH - padTop - padBottom;
    const totalMs = Math.max(
      1,
      tokens.envelopePoints[tokens.envelopePoints.length - 1]?.timeMs ??
        tokens.durationMs
    );

    const coords = tokens.envelopePoints.map((pt) => {
      const scaled = scaleHapticIntensity(pt.intensity, strength);
      const x = padX + (pt.timeMs / totalMs) * drawW;
      const y = padTop + drawH * (1 - scaled);
      return { x, y, intensity: scaled };
    });

    // Build smooth quadratic path following steep attacks and rounded convex decays
    let strokeD = `M ${coords[0]!.x.toFixed(1)} ${coords[0]!.y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i += 1) {
      const prev = coords[i - 1]!;
      const curr = coords[i]!;
      const next = coords[i + 1];
      if (next && curr.intensity > 0.05 && next.intensity < curr.intensity) {
        // Convex rounded decay shoulder
        const midX = (curr.x + next.x) * 0.5;
        const midY = (curr.y + next.y) * 0.5;
        strokeD += ` L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
      } else {
        strokeD += ` L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
      }
    }
    const last = coords[coords.length - 1]!;
    const baseY = padTop + drawH;
    const fillD = `${strokeD} L ${last.x.toFixed(1)} ${baseY.toFixed(1)} L ${coords[0]!.x.toFixed(1)} ${baseY.toFixed(1)} Z`;

    const strokeColor = active ? palette.gold : palette.border;
    const gradId = `env_${profile.id}_${phase}_${compact ? "c" : "f"}`;
    const isCoinSpin = profile.id === "coin_spin";

    return (
      <View
        style={[styles.svgWrap, { height: svgH }]}
        accessibilityLabel={`${profile.name} ${spec.label} envelope ${spec.notation}, ${spec.durationMs} milliseconds`}
      >
        <Svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`}>
          <Defs>
            <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <Stop
                offset="0%"
                stopColor={strokeColor}
                stopOpacity={active ? "0.42" : "0.14"}
              />
              <Stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
            </LinearGradient>
          </Defs>
          <Path d={fillD} fill={`url(#${gradId})`} />
          <Path
            d={strokeD}
            fill="none"
            stroke={strokeColor}
            strokeWidth={compact ? 1.6 : 2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {isCoinSpin &&
            coords
              .filter((c) => c.intensity >= 0.22)
              .map((c, idx) => (
                <Circle
                  key={idx}
                  cx={c.x}
                  cy={c.y}
                  r={compact ? 1.5 : 2}
                  fill={active ? palette.emerald : palette.muted}
                />
              ))}
        </Svg>
      </View>
    );
  }

  // 2. Canonical Noon Classic 970 ms bar visualizer (preserved verbatim)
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
        const width = Math.max(
          4,
          Math.min(82, Math.round(seg.durationMs * scaleWidth))
        );
        if (!seg.isPulse) {
          return (
            <View
              key={seg.key}
              style={{
                width: Math.max(4, Math.min(18, Math.round(width * 0.45))),
              }}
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
  svgWrap: {
    justifyContent: "center",
  },
  bar: {
    marginHorizontal: 1,
  },
});
