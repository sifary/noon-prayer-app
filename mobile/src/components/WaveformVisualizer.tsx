import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Line, Rect } from "react-native-svg";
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
import type { NoonPalette } from "../theme/noonTheme";

interface WaveformVisualizerProps {
  phase: HapticPhase;
  profileId?: HapticProfileId;
  strength?: HapticStrengthPreset;
  repeatTwice?: boolean;
  palette: NoonPalette;
  active?: boolean;
  compact?: boolean;
}

/**
 * Honest 1-to-1 physical waveform visualiser across all 7 validated Android phone profiles:
 * Draws exact time-proportional active pulses separated by genuine blank zero-amplitude
 * silence voids (zero decorative hills or fake curves that diverge from motor output).
 * Reflects active dual-axis Strength scaling (amplitude + pulse dwell) across all profiles,
 * keeping Noon Classic on Balanced 100% canonical 970 ms.
 */
export function WaveformVisualizer({
  phase,
  profileId = DEFAULT_HAPTIC_PROFILE_ID,
  strength = DEFAULT_HAPTIC_STRENGTH,
  repeatTwice = false,
  palette,
  active = true,
  compact = false,
}: WaveformVisualizerProps) {
  const safeId = normalizeHapticProfileId(profileId, DEFAULT_HAPTIC_PROFILE_ID);
  const profile =
    NOON_HAPTIC_PROFILES[safeId] ??
    NOON_HAPTIC_PROFILES[DEFAULT_HAPTIC_PROFILE_ID];
  const spec = profile.stages[phase];

  const svgW = compact ? 132 : 220;
  const svgH = compact ? 22 : 34;
  const padX = 4;
  const padY = 3;
  const drawW = svgW - padX * 2;
  const drawH = svgH - padY * 2;
  const baseY = padY + drawH;

  const rendered = renderScaledPhoneWaveform(
    spec.timingsMs,
    spec.amplitudes,
    strength,
    { isClassic: Boolean(profile.lockedClassic), repeatTwice: false }
  );

  const totalMs = Math.max(1, rendered.durationMs);

  const bars: Array<{
    x: number;
    w: number;
    h: number;
    amp: number;
  }> = [];

  let cursorMs = 0;
  let peakAmp = 1;
  for (const a of rendered.amplitudes) {
    if (a > peakAmp) peakAmp = a;
  }

  for (let i = 0; i < rendered.timingsMs.length; i += 1) {
    const dur = rendered.timingsMs[i] ?? 0;
    const amp = rendered.amplitudes[i] ?? 0;
    if (amp > 0 && dur > 0) {
      const x = padX + (cursorMs / totalMs) * drawW;
      const w = Math.max(compact ? 3 : 4, (dur / totalMs) * drawW);
      const ratio = Math.max(0.2, amp / 255);
      const h = Math.max(compact ? 4 : 5, drawH * ratio);
      bars.push({ x, w, h, amp });
    }
    cursorMs += dur;
  }

  return (
    <View
      style={[styles.svgWrap, { height: svgH }]}
      accessibilityLabel={`${profile.name} ${spec.label} rhythm ${spec.notation}, ${totalMs} milliseconds${repeatTwice ? ", repeats twice" : ""}`}
    >
      <Svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`}>
        <Line
          x1={padX}
          y1={baseY}
          x2={svgW - padX}
          y2={baseY}
          stroke={palette.border}
          strokeWidth={1}
          opacity={0.7}
        />
        {bars.map((bar, idx) => {
          const isPeak = bar.amp >= peakAmp * 0.88;
          const fill = !active
            ? palette.border
            : isPeak
              ? palette.gold
              : palette.muted;
          return (
            <Rect
              key={idx}
              x={bar.x}
              y={baseY - bar.h}
              width={bar.w}
              height={bar.h}
              rx={compact ? 1.5 : 2.5}
              fill={fill}
              opacity={active ? 0.95 : 0.4}
            />
          );
        })}
      </Svg>
      {repeatTwice ? (
        <View
          style={[
            styles.repeatBadge,
            { backgroundColor: palette.raised, borderColor: palette.gold },
          ]}
        >
          <Text style={[styles.repeatBadgeText, { color: palette.gold }]}>
            ×2
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  svgWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  repeatBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 999,
    borderWidth: 1,
  },
  repeatBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
});
