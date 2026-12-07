import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, {
  Circle,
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
  normalizeHapticProfileId,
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
 * Honest tactile waveform visualiser across all 6 Noon profiles:
 * - `noon_classic` (Locked Default): preserves canonical proportional 970 ms sustain bars.
 * - Legato breath wave (`sakinah`): renders a shaded continuous SVG envelope hill with subtle
 *   boundary markers reflecting smooth API 36 BasicEnvelopeBuilder swells.
 * - Discrete percussive LRA profiles (`heartbeat_nudge`, `dewdrop_tap`, `mizan`, `falak`):
 *   renders honest stem-and-pin impulses on a clean baseline (zero misleading filled hills),
 *   using diamond nuqta heads (`◇`) for crisp `CLICK`/`TICK` notes and warm circles (`●`) for
 *   `THUD` settles.
 */
export function WaveformVisualizer({
  phase,
  profileId = DEFAULT_HAPTIC_PROFILE_ID,
  strength = DEFAULT_HAPTIC_STRENGTH,
  palette,
  active = true,
  compact = false,
}: WaveformVisualizerProps) {
  const safeId = normalizeHapticProfileId(profileId, DEFAULT_HAPTIC_PROFILE_ID);
  const profile =
    NOON_HAPTIC_PROFILES[safeId] ??
    NOON_HAPTIC_PROFILES[DEFAULT_HAPTIC_PROFILE_ID];
  const spec = profile.stages[phase];
  const maxHeight = compact ? 20 : 32;

  const tokens = spec.tokens;
  if (!profile.lockedClassic && tokens) {
    const svgW = compact ? 132 : 224;
    const svgH = maxHeight;
    const padX = 6;
    const padTop = 4;
    const padBottom = 3;
    const drawW = svgW - padX * 2;
    const drawH = svgH - padTop - padBottom;
    const baseY = padTop + drawH;

    const strokeColor = active ? palette.gold : palette.border;
    const pinColor = active ? palette.emerald : palette.muted;
    const taps = tokens.discreteTaps ?? [];

    // 1A. Continuous legato breath wave (`sakinah`): honest filled envelope curve + boundary dots
    if (tokens.isLegatoWave && tokens.envelopePoints.length >= 2) {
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
      const gradId = `env_${profile.id}_${phase}_${compact ? "c" : "f"}`;

      return (
        <View
          style={[styles.svgWrap, { height: svgH }]}
          accessibilityLabel={`${profile.name} ${spec.label} breath envelope ${spec.notation}, ${spec.durationMs} milliseconds`}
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
              strokeWidth={compact ? 1.5 : 1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.95}
            />
            {taps.map((tap, idx) => {
              const scaledAmp = scaleHapticIntensity(tap.amplitude, strength);
              const x = padX + (tap.timeMs / totalMs) * drawW;
              const y = padTop + drawH * (1 - scaledAmp);
              return (
                <Circle
                  key={idx}
                  cx={x}
                  cy={y}
                  r={compact ? 1.8 : 2.3}
                  fill={tap.isWarmSettle ? strokeColor : pinColor}
                  opacity={active ? 0.85 : 0.38}
                />
              );
            })}
          </Svg>
        </View>
      );
    }

    // 1B. Discrete percussive LRA profiles: honest stem-and-pin impulses (zero fake continuous hill)
    if (taps.length > 0) {
      const totalMs = Math.max(
        1,
        tokens.durationMs,
        (taps[taps.length - 1]?.timeMs ?? 0) + 40
      );

      return (
        <View
          style={[styles.svgWrap, { height: svgH }]}
          accessibilityLabel={`${profile.name} ${spec.label} discrete taps ${spec.notation}, ${spec.durationMs} milliseconds`}
        >
          <Svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`}>
            {/* Honest quiet hairline baseline showing true 0-amplitude valleys between pulses */}
            <Line
              x1={padX}
              y1={baseY}
              x2={svgW - padX}
              y2={baseY}
              stroke={palette.border}
              strokeWidth={1}
              opacity={0.75}
            />
            {taps.map((tap, idx) => {
              const scaledAmp = scaleHapticIntensity(tap.amplitude, strength);
              const x = padX + (tap.timeMs / totalMs) * drawW;
              const y = padTop + drawH * (1 - scaledAmp);
              const r = compact ? 2.2 : 3.0;
              const headColor = tap.isWarmSettle
                ? strokeColor
                : tap.sharpness >= 0.65
                  ? pinColor
                  : strokeColor;
              return (
                <React.Fragment key={idx}>
                  <Line
                    x1={x}
                    y1={baseY}
                    x2={x}
                    y2={y}
                    stroke={headColor}
                    strokeWidth={
                      tap.isWarmSettle
                        ? compact
                          ? 1.8
                          : 2.3
                        : compact
                          ? 1.2
                          : 1.5
                    }
                    strokeLinecap="round"
                    opacity={active ? 0.88 : 0.38}
                  />
                  {tap.isWarmSettle ? (
                    <Circle
                      cx={x}
                      cy={y}
                      r={compact ? 2.4 : 3.1}
                      fill={headColor}
                    />
                  ) : (
                    <Path
                      d={`M ${x} ${y - r} L ${x + r} ${y} L ${x} ${y + r} L ${x - r} ${y} Z`}
                      fill={headColor}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </Svg>
        </View>
      );
    }
  }

  // 2. Canonical Noon Classic 970 ms bar visualiser (preserved verbatim)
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
