import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Rect,
  Stop,
} from "react-native-svg";
import type { NoonPalette } from "../theme/noonTheme";

interface OneLightStepBarProps {
  /** 1-indexed active step (1..total) */
  currentStep: number;
  /** Total steps (e.g. 5 for Setup, 3 for Qibla guide) */
  totalSteps: number;
  palette: NoonPalette;
  accessibilityLabel?: string;
}

/**
 * Noon 2.0 "One light" progress bar for React Native (matching `NoonLight.kt` & `QiblatTutorial.tsx`):
 * - Passed steps join into one glowing gold line with hairline joints so steps stay countable.
 * - The current step ends in a bright warm-white radiating head (`#FFF8E6`) with soft gold halo.
 * - Remaining steps are short, quiet dashes.
 * - Never relies on colour alone (joined solid line vs separated dashes); zero unrequested animation.
 */
export function OneLightStepBar({
  currentStep,
  totalSteps,
  palette,
  accessibilityLabel,
}: OneLightStepBarProps) {
  const total = Math.max(1, totalSteps);
  const active = Math.max(1, Math.min(total, currentStep));
  const width = 320;
  const height = 22;
  const padX = 12;
  const trackW = width - padX * 2;
  const cy = height / 2;
  const segW = trackW / total;

  // Passed steps fill [0 .. active-1]; active step fills up to active (with glowing head at end)
  const litEnd = padX + active * segW;
  const hairlines: number[] = [];
  for (let i = 1; i < active; i += 1) {
    hairlines.push(padX + i * segW);
  }

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 1, max: total, now: active }}
      accessibilityLabel={accessibilityLabel}
    >
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id="noonOneLightGold" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor={palette.gold} stopOpacity={0.58} />
            <Stop offset="75%" stopColor={palette.gold} stopOpacity={0.95} />
            <Stop offset="100%" stopColor="#FFF8E6" stopOpacity={1} />
          </LinearGradient>
        </Defs>

        {/* Quiet remaining dashes across the full track */}
        <Line
          x1={padX}
          y1={cy}
          x2={width - padX}
          y2={cy}
          stroke={palette.subtle}
          strokeOpacity={0.48}
          strokeWidth={3.2}
          strokeDasharray="7 6"
          strokeLinecap="round"
        />

        {/* Soft glow aura behind joined passed + running line */}
        <Rect
          x={padX}
          y={cy - 4.5}
          width={Math.max(4, litEnd - padX)}
          height={9}
          rx={4.5}
          fill={palette.gold}
          fillOpacity={0.22}
        />

        {/* Joined solid glowing progress line */}
        <Rect
          x={padX}
          y={cy - 2}
          width={Math.max(4, litEnd - padX)}
          height={4}
          rx={2}
          fill="url(#noonOneLightGold)"
        />

        {/* Hairline joints between passed steps so steps remain countable */}
        {hairlines.map((hx) => (
          <Line
            key={`joint-${hx}`}
            x1={hx}
            y1={cy - 3}
            x2={hx}
            y2={cy + 3}
            stroke={palette.background}
            strokeWidth={1.3}
          />
        ))}

        {/* Radiating "Now" head at the end of the current step */}
        <Circle cx={litEnd} cy={cy} r={9.5} fill={palette.gold} fillOpacity={0.2} />
        <Circle cx={litEnd} cy={cy} r={6} fill={palette.gold} fillOpacity={0.42} />
        <Circle cx={litEnd} cy={cy} r={3.6} fill="#FFF8E6" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    height: 22,
    justifyContent: "center",
  },
});
