import { noon } from "@shared/tokens/noon";

export type ResolvedThemeMode = "dark" | "light";

export interface NoonPalette {
  mode: ResolvedThemeMode;
  background: string;
  surface: string;
  raised: string;
  border: string;
  outline: string;
  text: string;
  muted: string;
  subtle: string;
  gold: string;
  onGold: string;
  emerald: string;
  onEmerald: string;
  warning: string;
  error: string;
  focus: string;
  track: string;
  activeRow: string;
  activeBorder: string;
}

/**
 * Nighttime Twilight Indigo + Pearl Silver palette.
 * Locked scope: strictly for LaunchOverlay & subtle Hero Countdown Card sky atmosphere.
 * Functional controls on dark phone surfaces ALWAYS stay Gold (#E8C680).
 */
export const NOON_NIGHT_SKY = {
  background: "#0A0F1F",
  surfaceTint: "#111930",
  borderTint: "#253459",
  celestial: "#DCE6F5",
  celestialSoft: "rgba(220, 230, 245, 0.22)",
  star: "#F8FBFF",
} as const;

export const NOON_DAY_SKY = {
  background: noon.color.background,
  surfaceTint: "#151E1D",
  celestial: noon.color.gold,
  celestialSoft: "rgba(232, 198, 128, 0.22)",
} as const;

export function getNoonPalette(mode: ResolvedThemeMode): NoonPalette {
  if (mode === "light") {
    return {
      mode: "light",
      background: noon.color.lightBackground,
      surface: noon.color.lightSurface,
      raised: noon.color.lightRaised,
      border: noon.color.lightBorder,
      outline: noon.color.lightOutline,
      text: noon.color.lightText,
      muted: noon.color.lightMuted,
      subtle: noon.color.lightSubtle,
      gold: noon.color.lightGold,
      onGold: "#FFFFFF",
      emerald: noon.color.lightEmerald,
      onEmerald: "#FFFFFF",
      warning: "#8F610C",
      error: noon.color.lightError,
      focus: "#99701F",
      track: "#D8DFD7",
      activeRow: "#F2F5EE",
      activeBorder: noon.color.lightGold,
    };
  }

  return {
    mode: "dark",
    background: noon.color.background,
    surface: noon.color.surface,
    raised: noon.color.raised,
    border: noon.color.border,
    outline: noon.color.outline,
    text: noon.color.text,
    muted: noon.color.muted,
    subtle: noon.color.subtle,
    gold: noon.color.gold,
    onGold: noon.color.onGold,
    emerald: noon.color.emerald,
    onEmerald: noon.color.onEmerald,
    warning: noon.color.warning,
    error: noon.color.error,
    focus: noon.color.focus,
    track: noon.color.track,
    activeRow: "#19231E",
    activeBorder: noon.color.gold,
  };
}

export const NOON_TYPOGRAPHY = noon.typography;
export const NOON_SPACE = noon.space;
export const NOON_RADIUS = noon.radius;
export const NOON_TOUCH_TARGET = noon.size.phoneTouch; // 48dp minimum
export const NOON_MOTION = noon.motion;
