import React from "react";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Polyline,
  Rect,
  Stop,
} from "react-native-svg";
import {
  NOON_LOGO_COLORS,
  NOON_LOGO_PATHS,
  NOON_LOGO_VIEWBOX,
} from "@shared/tokens/noonLogo";

export type NoonIconName =
  | "schedule"
  | "alerts"
  | "settings"
  | "imsak"
  | "fajr"
  | "sunrise"
  | "dhuhr"
  | "asr"
  | "maghrib"
  | "isha"
  | "verified"
  | "warning"
  | "offline"
  | "estimate"
  | "location"
  | "locate"
  | "watch"
  | "phone"
  | "timer"
  | "sync"
  | "pre"
  | "waktu"
  | "post"
  | "haptics"
  | "bell-off"
  | "chevron-right"
  | "chevron-left"
  | "chevron-down"
  | "close"
  | "play"
  | "moon"
  | "sun"
  | "info"
  | "language"
  | "calendar"
  | "contrast"
  | "check"
  | "qibla"
  | "kaaba"
  | "satellite"
  | "magnet"
  | "chevron-up";

interface NoonMarkProps {
  size?: number;
  color?: string;
  useMetallicGradient?: boolean;
}

/**
 * Classic Qalam Noon (نٓ) vector mark rendered in clean flat Brand System 2.0 Gold:
 * Sweeping Maddah crest + tilted calligraphic diamond Nuqta + deep crescent bowl.
 * Minimum size 24dp; never stretched, drop-shadowed, or mirrored in RTL.
 */
export function NoonMark({
  size = 28,
  color = "#E8C680",
  useMetallicGradient = false,
}: NoonMarkProps) {
  const safeSize = Math.max(24, size);
  const fill = useMetallicGradient ? "url(#noonMarkGold)" : color;
  return (
    <Svg width={safeSize} height={safeSize} viewBox={NOON_LOGO_VIEWBOX}>
      {useMetallicGradient && (
        <Defs>
          <LinearGradient id="noonMarkGold" x1="18%" y1="12%" x2="84%" y2="88%">
            <Stop offset="0%" stopColor={NOON_LOGO_COLORS.goldLight} />
            <Stop offset="52%" stopColor={NOON_LOGO_COLORS.goldMid} />
            <Stop offset="100%" stopColor={NOON_LOGO_COLORS.goldDeep} />
          </LinearGradient>
        </Defs>
      )}
      <Path fill={fill} d={NOON_LOGO_PATHS.maddah} />
      <Path fill={fill} d={NOON_LOGO_PATHS.nuqta} />
      <Path fill={fill} d={NOON_LOGO_PATHS.bowl} />
    </Svg>
  );
}

interface NoonIconProps {
  name: NoonIconName;
  size?: number;
  color?: string;
}

export function NoonIcon({
  name,
  size = 20,
  color = "#F4F1E9",
}: NoonIconProps) {
  const common = {
    stroke: color,
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none" as const,
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === "schedule" && (
        <>
          <Circle cx={12} cy={12} r={9} {...common} />
          <Polyline points="12 7 12 12 15.5 14" {...common} />
        </>
      )}
      {name === "alerts" && (
        <>
          <Path
            d="M18 8a6 6 0 0 0-12 0c0 7-3 8.5-3 8.5h18s-3-1.5-3-8.5"
            {...common}
          />
          <Path d="M13.73 20a2 2 0 0 1-3.46 0" {...common} />
        </>
      )}
      {name === "settings" && (
        <>
          <Circle cx={12} cy={12} r={3} {...common} />
          <Path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 .99-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51.99H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
            {...common}
          />
        </>
      )}
      {name === "imsak" && (
        <>
          <Path d="M18 14a6 6 0 1 1-7-7 5 5 0 0 0 7 7z" {...common} />
          <Line x1={4} y1={19} x2={20} y2={19} {...common} />
        </>
      )}
      {name === "fajr" && (
        <>
          <Path d="M4 17h16" {...common} />
          <Path d="M7 17a5 5 0 0 1 10 0" {...common} />
          <Line x1={12} y1={7} x2={12} y2={9} {...common} />
          <Line x1={6.5} y1={10.5} x2={8} y2={12} {...common} />
          <Line x1={17.5} y1={10.5} x2={16} y2={12} {...common} />
        </>
      )}
      {name === "sunrise" && (
        <>
          <Path d="M3 18h18" {...common} />
          <Path d="M7 18a5 5 0 0 1 10 0" {...common} />
          <Polyline points="9 8 12 5 15 8" {...common} />
          <Line x1={12} y1={5} x2={12} y2={11} {...common} />
        </>
      )}
      {(name === "dhuhr" || name === "sun") && (
        <>
          <Circle cx={12} cy={12} r={4} {...common} />
          <Line x1={12} y1={3} x2={12} y2={5} {...common} />
          <Line x1={12} y1={19} x2={12} y2={21} {...common} />
          <Line x1={3} y1={12} x2={5} y2={12} {...common} />
          <Line x1={19} y1={12} x2={21} y2={12} {...common} />
          <Line x1={5.6} y1={5.6} x2={7} y2={7} {...common} />
          <Line x1={17} y1={17} x2={18.4} y2={18.4} {...common} />
          <Line x1={17} y1={7} x2={18.4} y2={5.6} {...common} />
          <Line x1={5.6} y1={18.4} x2={7} y2={17} {...common} />
        </>
      )}
      {name === "asr" && (
        <>
          <Circle cx={10} cy={11} r={3.5} {...common} />
          <Path d="M4 18h16" {...common} />
          <Line x1={16} y1={13} x2={20} y2={13} {...common} />
        </>
      )}
      {name === "maghrib" && (
        <>
          <Path d="M3 17h18" {...common} />
          <Path d="M7 17a5 5 0 0 1 10 0" {...common} />
          <Polyline points="9 9 12 12 15 9" {...common} />
          <Line x1={12} y1={5} x2={12} y2={12} {...common} />
        </>
      )}
      {(name === "isha" || name === "moon") && (
        <>
          <Path d="M20 14.5A8 8 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5z" {...common} />
          <Circle cx={17.5} cy={6.5} r={1} fill={color} />
        </>
      )}
      {name === "verified" && (
        <>
          <Path
            d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"
            {...common}
          />
          <Polyline points="9 12 11 14 15.5 9.5" {...common} />
        </>
      )}
      {name === "warning" && (
        <>
          <Path
            d="M10.3 3.9L2.8 17a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"
            {...common}
          />
          <Line x1={12} y1={9} x2={12} y2={13.5} {...common} />
          <Circle cx={12} cy={16.5} r={0.8} fill={color} />
        </>
      )}
      {name === "offline" && (
        <>
          <Line x1={3} y1={3} x2={21} y2={21} {...common} />
          <Path d="M8.5 16.5a5 5 0 0 1 7 0" {...common} />
          <Path d="M5 13a9.9 9.9 0 0 1 5-2.6" {...common} />
          <Circle cx={12} cy={19.5} r={1} fill={color} />
        </>
      )}
      {name === "estimate" && (
        <>
          <Circle cx={12} cy={12} r={8.5} strokeDasharray="3 3" {...common} />
          <Path d="M9 12h6" {...common} />
          <Circle cx={12} cy={8.5} r={1} fill={color} />
        </>
      )}
      {name === "location" && (
        <>
          <Path
            d="M12 21s-6-5.7-6-10.5a6 6 0 1 1 12 0C18 15.3 12 21 12 21z"
            {...common}
          />
          <Circle cx={12} cy={10.5} r={2} {...common} />
        </>
      )}
      {name === "locate" && (
        <>
          <Circle cx={12} cy={12} r={5} {...common} />
          <Line x1={12} y1={2} x2={12} y2={5} {...common} />
          <Line x1={12} y1={19} x2={12} y2={22} {...common} />
          <Line x1={2} y1={12} x2={5} y2={12} {...common} />
          <Line x1={19} y1={12} x2={22} y2={12} {...common} />
        </>
      )}
      {name === "watch" && (
        <>
          <Rect x={7} y={6} width={10} height={12} rx={4} {...common} />
          <Path d="M9 6V3h6v3" {...common} />
          <Path d="M9 18v3h6v-3" {...common} />
        </>
      )}
      {name === "sync" && (
        <>
          <Path d="M20 12a8 8 0 0 1-13.7 5.6" {...common} />
          <Path d="M4 12a8 8 0 0 1 13.7-5.6" {...common} />
          <Polyline points="18 3 18 7 14 7" {...common} />
          <Polyline points="6 21 6 17 10 17" {...common} />
        </>
      )}
      {name === "pre" && (
        <>
          <Rect x={3} y={7} width={8} height={10} rx={2} fill={color} />
          <Rect x={14} y={9} width={3} height={6} rx={1.2} fill={color} />
          <Rect x={19} y={9} width={3} height={6} rx={1.2} fill={color} />
        </>
      )}
      {name === "waktu" && (
        <>
          <Rect x={3} y={9} width={3} height={6} rx={1.2} fill={color} />
          <Rect x={8} y={6} width={8} height={12} rx={2} fill={color} />
          <Rect x={18} y={9} width={3} height={6} rx={1.2} fill={color} />
        </>
      )}
      {name === "post" && (
        <>
          <Rect x={2} y={9} width={3} height={6} rx={1.2} fill={color} />
          <Rect x={7} y={9} width={3} height={6} rx={1.2} fill={color} />
          <Rect x={13} y={7} width={8} height={10} rx={2} fill={color} />
        </>
      )}
      {name === "haptics" && (
        <>
          <Rect x={8} y={5} width={8} height={14} rx={2} {...common} />
          <Path d="M4.5 9v6" {...common} />
          <Path d="M19.5 9v6" {...common} />
        </>
      )}
      {name === "bell-off" && (
        <>
          <Line x1={3} y1={3} x2={21} y2={21} {...common} />
          <Path d="M18 13.5V8a6 6 0 0 0-9.3-5" {...common} />
          <Path d="M6.2 9.2C6 14 3.5 16.5 3.5 16.5H16" {...common} />
        </>
      )}
      {name === "chevron-right" && <Polyline points="9 6 15 12 9 18" {...common} />}
      {name === "chevron-left" && <Polyline points="15 6 9 12 15 18" {...common} />}
      {name === "chevron-down" && <Polyline points="6 9 12 15 18 9" {...common} />}
      {name === "calendar" && (
        <>
          <Rect x={3} y={5} width={18} height={16} rx={2.5} {...common} />
          <Line x1={8} y1={3} x2={8} y2={7} {...common} />
          <Line x1={16} y1={3} x2={16} y2={7} {...common} />
          <Line x1={3} y1={10} x2={21} y2={10} {...common} />
        </>
      )}
      {name === "contrast" && (
        <>
          <Circle cx={12} cy={12} r={8.5} {...common} />
          <Path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill={color} />
        </>
      )}
      {name === "check" && <Polyline points="5 12.5 10 17 19 7.5" {...common} />}
      {name === "close" && (
        <>
          <Line x1={6} y1={6} x2={18} y2={18} {...common} />
          <Line x1={18} y1={6} x2={6} y2={18} {...common} />
        </>
      )}
      {name === "play" && <Path d="M7 5l12 7-12 7V5z" fill={color} />}
      {name === "phone" && (
        <>
          <Rect x={6} y={2} width={12} height={20} rx={2.5} {...common} />
          <Line x1={10.5} y1={18.5} x2={13.5} y2={18.5} {...common} />
        </>
      )}
      {name === "timer" && (
        <>
          <Circle cx={12} cy={13} r={8} {...common} />
          <Line x1={12} y1={9} x2={12} y2={13} {...common} />
          <Line x1={12} y1={13} x2={15} y2={14.5} {...common} />
          <Line x1={9} y1={2} x2={15} y2={2} {...common} />
        </>
      )}
      {name === "info" && (
        <>
          <Circle cx={12} cy={12} r={9} {...common} />
          <Line x1={12} y1={11} x2={12} y2={16} {...common} />
          <Circle cx={12} cy={8} r={0.8} fill={color} />
        </>
      )}
      {name === "language" && (
        <>
          <Circle cx={12} cy={12} r={9} {...common} />
          <Path d="M3 12h18" {...common} />
          <Path d="M12 3a13 13 0 0 1 0 18 13 13 0 0 1 0-18z" {...common} />
        </>
      )}
      {name === "qibla" && (
        <>
          <Circle cx={12} cy={12} r={9} {...common} />
          <Path d="M15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3 5.3-2.3z" {...common} />
          <Circle cx={12} cy={12} r={1} fill={color} />
        </>
      )}
      {name === "kaaba" && (
        <>
          <Path d="M12 3l8 4.2v9.6L12 21l-8-4.2V7.2L12 3z" {...common} />
          <Path d="M4 9.2l8 4.1 8-4.1" {...common} />
          <Line x1={12} y1={13.3} x2={12} y2={21} {...common} />
        </>
      )}
      {name === "satellite" && (
        <>
          <Path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6z" {...common} />
          <Line x1={9} y1={4} x2={9} y2={18} {...common} />
          <Line x1={15} y1={6} x2={15} y2={20} {...common} />
        </>
      )}
      {name === "magnet" && (
        <>
          <Path d="M6 4v7a6 6 0 0 0 12 0V4" {...common} />
          <Line x1={4} y1={8} x2={8} y2={8} {...common} />
          <Line x1={16} y1={8} x2={20} y2={8} {...common} />
        </>
      )}
      {name === "chevron-up" && <Polyline points="6 15 12 9 18 15" {...common} />}
    </Svg>
  );
}
