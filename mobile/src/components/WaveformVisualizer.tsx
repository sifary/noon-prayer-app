import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, {
  Defs,
  Line,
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
 * Renders tactile waveform visualizations across all 11 Noon profiles:
 * - `noon_classic` (Locked Default): preserves canonical proportional 970 ms bars.
 * - All 10 musical/signature profiles (`zenith_chime`, `coin_spin`, `silk_breath`,
 *   `dewdrop_tap`, `heartbeat_nudge`, `noor`, `sakinah`, `mizan`, `safar`, `falak`):
 *   renders a dual-layer SVG combining the warm filled amplitude envelope with
 *   diamond-headed nuqta discrete tap pins (`◇`) matching Noon Haptics Studio.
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
  const maxHeight = compact ? 20 : 32;

  // 1. Non-Classic dual-layer envelope + nuqta tap pin SVG rendering
  const tokens = spec.tokens;
  if (!profile.lockedClassic && tokens && tokens.envelopePoints.length >= 2) {
    const svgW = compact ? 132 : 224;
    const svgH = maxHeight;
    const padX = 5;
    const padTop = 4;
    const padBottom = 3;
    const drawW = svgW - padX * 2;
    const drawH = svgH - padTop - padBottom;
    const totalMs = Math.max(
      1,
      tokens.envelopePoints[tokens.envelopePoints.length - 1]?.timeMs ??
        tokens.durationMs
    );
    const baseY = padTop + drawH;

    const coords = tokens.envelopePoints.map((pt) => {
      const scaled = scaleHapticIntensity(pt.intensity, strength);
      const x = padX + (pt.timeMs / totalMs) * drawW;
      const y = padTop + drawH * (1 - scaled);
      return { x, y, intensity: scaled };
    });

    let strokeD = `M ${coords[0]!.x.toFixed(1)} ${coords[0]!.y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i += 1) {
      const curr = coords[i]!;
      const next = coords[i + 1];
      if (next && curr.intensity > 0.05 && next.intensity < curr.intensity) {
        const midX = (curr.x + next.x) * 0.5;
        const midY = (curr.y + next.y) * 0.5;
        strokeD += ` L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
      } else {
        strokeD += ` L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
      }
    }
    const last = coords[coords.length - 1]!;
    const fillD = `${strokeD} L ${last.x.toFixed(1)} ${baseY.toFixed(1)} L ${coords[0]!.x.toFixed(1)} ${baseY.toFixed(1)} Z`;

    const strokeColor = active ? palette.gold : palette.border;
    const pinColor = active ? palette.emerald : palette.muted;
    const gradId = `env_${profile.id}_${phase}_${compact ? "c" : "f"}`;
    const taps = tokens.discreteTaps ?? [];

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
                stopOpacity={active ? "0.34" : "0.12"}
              />
              <Stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
            </LinearGradient>
          </Defs>
          <Path d={fillD} fill={`url(#${gradId})`} />
          <Path
            d={strokeD}
            fill="none"
            stroke={strokeColor}
            strokeWidth={compact ? 1.4 : 1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={tokens.isLegatoWave ? 0.95 : 0.72}
          />
          {/* Diamond-headed nuqta tap pins representing crisp LRA transient notes */}
          {taps.map((tap, idx) => {
            const scaledAmp = scaleHapticIntensity(tap.amplitude, strength);
            const x = padX + (tap.timeMs / totalMs) * drawW;
            const y = padTop + drawH * (1 - scaledAmp);
            const r = compact ? 2.1 : 2.8;
            const headColor =
              tap.sharpness >= 0.62 ? pinColor : strokeColor;
            return (
              <React.Fragment key={idx}>
                <Line
                  x1={x}
                  y1={baseY}
                  x2={x}
                  y2={y}
                  stroke={headColor}
                  strokeWidth={compact ? 1.1 : 1.3}
                  opacity={active ? 0.8 : 0.35}
                />
                <Path
                  d={`M ${x} ${y - r} L ${x + r} ${y} L ${x} ${y + r} L ${x - r} ${y} Z`}
                  fill={headColor}
                />
              </React.Fragment>
            );
          })}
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
