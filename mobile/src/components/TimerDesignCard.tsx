import React from "react";
import { Pressable, StyleSheet, Text, useColorScheme, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";
import {
  NOON_FONTS,
  NOON_RADIUS,
  type NoonPalette,
} from "../theme/noonTheme";

export interface SehariPreviewSlot {
  label: string;
  time: string;
  isNext: boolean;
  isPassed: boolean;
}

interface TimerDesignCardProps {
  mode: "cincin" | "sehari";
  selected: boolean;
  title: string;
  subtitle: string;
  palette: NoonPalette;
  showRamadanHalo: boolean;
  placeLabel?: string | null;
  nextPrayerLabel: string;
  nextPrayerTime: string;
  countdownLabel: string;
  sehariPrayers: readonly SehariPreviewSlot[];
  onPress: () => void;
}

/**
 * Shared visual selector card for `Cincin` and `Sehari` timer designs,
 * matching `M-Timer.png` and reused in both `Tetapan → Timer` and Setup Step 5.
 */
export function TimerDesignCard({
  mode,
  selected,
  title,
  subtitle,
  palette,
  showRamadanHalo,
  placeLabel,
  nextPrayerLabel,
  nextPrayerTime,
  countdownLabel,
  sehariPrayers,
  onPress,
}: TimerDesignCardProps) {
  // Phase 8: Timer previews ALWAYS reflect the phone's light/dark theme, never Noon's app theme.
  const phoneScheme = useColorScheme();
  const isPhoneLight = phoneScheme === "light";
  const notifCardBg = isPhoneLight ? "#F8F9F7" : "#1D2024";
  const notifCardBorder = isPhoneLight ? "#DFE3DE" : "#2D3238";
  const notifTitleColor = isPhoneLight ? "#181C1B" : "#F4F1E9";
  const notifPlaceColor = isPhoneLight ? "#444C49" : "#C6CEC9";
  const notifGold = isPhoneLight ? "#795714" : "#E8C680";
  const notifMint = isPhoneLight ? "#006B4F" : "#83DDB9";

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: palette.surface,
          borderColor: selected ? palette.gold : palette.lineSoft,
          borderWidth: selected ? 1.6 : 1,
          opacity: pressed ? 0.94 : 1,
        },
      ]}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${title}. ${subtitle}`}
    >
      {/* Phone-themed Notification Preview Shell (collapsed card on Android's own surface + expanded sky) */}
      <View
        style={[
          styles.phonePreviewWrap,
          { backgroundColor: notifCardBg, borderColor: notifCardBorder },
        ]}
      >
        {/* Phase 8 Collapsed Timer Preview (drawn straight on phone's light/dark card) */}
        <View
          style={[
            styles.collapsedStrip,
            { borderBottomColor: notifCardBorder },
          ]}
        >
          {mode === "cincin" ? (
            <View style={styles.collapsedCincinRow}>
              <View style={{ flex: 1 }}>
                <View style={styles.collapsedTopLine}>
                  <Text
                    style={[styles.collapsedTitle, { color: notifTitleColor }]}
                    numberOfLines={1}
                  >
                    {nextPrayerLabel} · {nextPrayerTime}
                  </Text>
                  <Text
                    style={[styles.collapsedCountdown, { color: notifGold }]}
                    numberOfLines={1}
                  >
                    {countdownLabel}
                  </Text>
                </View>
                <Text
                  style={[styles.collapsedPlace, { color: notifPlaceColor }]}
                  numberOfLines={1}
                >
                  {placeLabel || "George Town, P. Pinang"}
                </Text>
              </View>
              <Svg width={34} height={34} viewBox="0 0 44 44">
                <Circle
                  cx={22}
                  cy={22}
                  r={showRamadanHalo ? 6.5 : 8.5}
                  fill={isPhoneLight ? "#FFC23D" : "#FBE3AE"}
                  stroke={isPhoneLight ? "#A97410" : "none"}
                  strokeWidth={isPhoneLight ? 1 : 0}
                />
                <Circle
                  cx={22}
                  cy={22}
                  r={showRamadanHalo ? 12 : 16}
                  fill="none"
                  stroke={isPhoneLight ? "#6B6455" : "#F3E3BE"}
                  strokeOpacity={0.5}
                  strokeWidth={1.6}
                  strokeDasharray="3.2 2.8"
                />
                <Path
                  d={
                    showRamadanHalo
                      ? "M 22 10 A 12 12 0 1 1 14 31"
                      : "M 22 6 A 16 16 0 1 1 11 33.5"
                  }
                  fill="none"
                  stroke={notifGold}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
                {showRamadanHalo && (
                  <>
                    <Circle
                      cx={22}
                      cy={22}
                      r={17.8}
                      fill="none"
                      stroke={isPhoneLight ? "#4F6B61" : "#BFEBD9"}
                      strokeOpacity={0.5}
                      strokeWidth={1.3}
                      strokeDasharray="2.5 2.4"
                    />
                    <Path
                      d="M 22 4.2 A 17.8 17.8 0 0 1 35 34"
                      fill="none"
                      stroke={notifMint}
                      strokeWidth={1.6}
                      strokeLinecap="round"
                    />
                  </>
                )}
              </Svg>
            </View>
          ) : (
            <View style={{ gap: 2 }}>
              <View style={styles.collapsedTopLine}>
                <Text
                  style={[styles.collapsedTitle, { color: notifTitleColor }]}
                  numberOfLines={1}
                >
                  {nextPrayerLabel} · {nextPrayerTime}
                </Text>
                <Text
                  style={[styles.collapsedCountdown, { color: notifGold }]}
                  numberOfLines={1}
                >
                  {countdownLabel}
                </Text>
              </View>
              <Svg width="100%" height={12} viewBox="0 0 268 14">
                <Path
                  d="M 7 5.2 L 261 5.2"
                  stroke={isPhoneLight ? "#6B6455" : "#F3E3BE"}
                  strokeOpacity={0.48}
                  strokeWidth={1.3}
                  strokeDasharray="4 4"
                />
                <Path
                  d="M 7 5.2 L 166 5.2"
                  stroke={notifGold}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
                <Polygon
                  points="196,1.6 199.2,5.2 196,8.8 192.8,5.2"
                  fill={notifGold}
                />
                {showRamadanHalo && (
                  <>
                    <Path
                      d="M 7 10.8 L 261 10.8"
                      stroke={isPhoneLight ? "#4F6B61" : "#BFEBD9"}
                      strokeOpacity={0.48}
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                    <Path
                      d="M 7 10.8 L 128 10.8"
                      stroke={notifMint}
                      strokeWidth={1.4}
                      strokeLinecap="round"
                    />
                  </>
                )}
              </Svg>
              <Text
                style={[styles.collapsedPlace, { color: notifPlaceColor }]}
                numberOfLines={1}
              >
                {placeLabel || "George Town, P. Pinang"}
              </Text>
            </View>
          )}
        </View>

        {/* Expanded Sky Panel Preview (always LTR geometry so sun/halos never flip in Arabic) */}
        <View style={styles.previewShell}>
          {mode === "cincin" ? (
            <CincinMiniPreview
              showRamadanHalo={showRamadanHalo}
              placeLabel={placeLabel}
              nextPrayerLabel={nextPrayerLabel}
              nextPrayerTime={nextPrayerTime}
              countdownLabel={countdownLabel}
            />
          ) : (
            <SehariMiniPreview
              showRamadanHalo={showRamadanHalo}
              placeLabel={placeLabel}
              nextPrayerLabel={nextPrayerLabel}
              nextPrayerTime={nextPrayerTime}
              countdownLabel={countdownLabel}
              prayers={sehariPrayers}
            />
          )}
        </View>
      </View>

      {/* Bottom Title + Radio Row */}
      <View style={styles.footerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: palette.text }]}>{title}</Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>
            {subtitle}
          </Text>
        </View>
        <View
          style={[
            styles.radioOuter,
            {
              borderColor: selected ? palette.gold : palette.outline,
            },
          ]}
        >
          {selected && (
            <View
              style={[styles.radioInner, { backgroundColor: palette.gold }]}
            />
          )}
        </View>
      </View>
    </Pressable>
  );
}

function CincinMiniPreview({
  showRamadanHalo,
  placeLabel,
  nextPrayerLabel,
  nextPrayerTime,
  countdownLabel,
}: {
  showRamadanHalo: boolean;
  placeLabel?: string | null;
  nextPrayerLabel: string;
  nextPrayerTime: string;
  countdownLabel: string;
}) {
  // Concentric One Light geometry centred near right side (cx=244, cy=52 in 312x116 viewBox)
  const cx = 244;
  const cy = 50;
  return (
    <View style={styles.miniBanner}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 312 116"
        preserveAspectRatio="xMidYMid slice"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <LinearGradient id="cincinSky" x1="0%" y1="0%" x2="100%" y2="25%">
            <Stop offset="0%" stopColor="#12212E" />
            <Stop offset="55%" stopColor="#26343B" />
            <Stop offset="100%" stopColor="#524A38" />
          </LinearGradient>
          <RadialGradient id="cincinSunGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#FFF6D6" stopOpacity={0.95} />
            <Stop offset="55%" stopColor="#E8C680" stopOpacity={0.32} />
            <Stop offset="100%" stopColor="#E8C680" stopOpacity={0} />
          </RadialGradient>
        </Defs>

        {/* Twilight sky backdrop */}
        <Rect x="0" y="0" width="312" height="116" fill="url(#cincinSky)" />

        {/* Distant dark hills */}
        <Path
          d="M0 78 Q72 48 148 76 T272 64 Q296 54 312 66 L312 116 L0 116 Z"
          fill="#1B2A35"
          fillOpacity={0.85}
        />
        <Path
          d="M0 90 Q90 66 172 90 T312 78 L312 116 L0 116 Z"
          fill="#0E171F"
        />

        {/* Sun ambient glow & disc */}
        <Circle cx={cx} cy={cy} r={24} fill="url(#cincinSunGlow)" />
        <Circle cx={cx} cy={cy} r={13} fill="#F5DFAB" />

        {/* Inner Gold Halo (12 dashes: track + quiet dashes + joined passed + radiating now) */}
        <Circle
          cx={cx}
          cy={cy}
          r={24}
          fill="none"
          stroke="#0B1117"
          strokeOpacity={0.35}
          strokeWidth={6}
        />
        <Circle
          cx={cx}
          cy={cy}
          r={24}
          fill="none"
          stroke="#B8B09E"
          strokeOpacity={0.42}
          strokeWidth={2.4}
          strokeDasharray="6 4.8"
        />
        {/* Passed joined arc (~55% clockwise from 12 o'clock) */}
        <Path
          d={`M ${cx} ${cy - 24} A 24 24 0 1 1 ${cx - 8} ${cy + 22.6}`}
          fill="none"
          stroke="#E8C680"
          strokeOpacity={0.28}
          strokeWidth={6.5}
          strokeLinecap="round"
        />
        <Path
          d={`M ${cx} ${cy - 24} A 24 24 0 1 1 ${cx - 8} ${cy + 22.6}`}
          fill="none"
          stroke="#E8C680"
          strokeWidth={2.6}
          strokeLinecap="round"
        />
        {/* Radiating Now head on inner halo */}
        <Circle cx={cx - 8} cy={cy + 22.6} r={7} fill="#E8C680" fillOpacity={0.25} />
        <Circle cx={cx - 8} cy={cy + 22.6} r={3.2} fill="#FFF8E6" />

        {/* Outer Mint Halo (Ramadan / Raya season halo when enabled) */}
        {showRamadanHalo && (
          <>
            <Circle
              cx={cx}
              cy={cy}
              r={35}
              fill="none"
              stroke="#0B1117"
              strokeOpacity={0.26}
              strokeWidth={4.5}
            />
            <Circle
              cx={cx}
              cy={cy}
              r={35}
              fill="none"
              stroke="#9FC7B8"
              strokeOpacity={0.36}
              strokeWidth={2}
              strokeDasharray="4.5 3.6"
            />
            <Path
              d={`M ${cx} ${cy - 35} A 35 35 0 0 1 ${cx + 15.5} ${cy + 31.4}`}
              fill="none"
              stroke="#78E2C2"
              strokeOpacity={0.28}
              strokeWidth={5.5}
              strokeLinecap="round"
            />
            <Path
              d={`M ${cx} ${cy - 35} A 35 35 0 0 1 ${cx + 15.5} ${cy + 31.4}`}
              fill="none"
              stroke="#78E2C2"
              strokeWidth={2.1}
              strokeLinecap="round"
            />
            <Circle
              cx={cx + 15.5}
              cy={cy + 31.4}
              r={6.2}
              fill="#78E2C2"
              fillOpacity={0.28}
            />
            <Circle cx={cx + 15.5} cy={cy + 31.4} r={2.8} fill="#F2FFF9" />
          </>
        )}
      </Svg>

      {/* Left-aligned crisp text stack over dark sky */}
      <View style={styles.cincinTextBlock}>
        {placeLabel ? (
          <Text
            style={[
              styles.miniTopMeta,
              { color: showRamadanHalo ? "#8BE3C8" : "#C6D0CA" },
            ]}
            numberOfLines={1}
          >
            {placeLabel}
          </Text>
        ) : null}
        <Text style={styles.miniPrayerSerif} numberOfLines={1}>
          {nextPrayerLabel} · {nextPrayerTime}
        </Text>
        <Text style={styles.miniCountdownGold} numberOfLines={1}>
          {countdownLabel}
        </Text>
      </View>
    </View>
  );
}

function SehariMiniPreview({
  showRamadanHalo,
  placeLabel,
  nextPrayerLabel,
  nextPrayerTime,
  countdownLabel,
  prayers,
}: {
  showRamadanHalo: boolean;
  placeLabel?: string | null;
  nextPrayerLabel: string;
  nextPrayerTime: string;
  countdownLabel: string;
  prayers: readonly SehariPreviewSlot[];
}) {
  const slots =
    prayers.length >= 5
      ? prayers.slice(0, 5)
      : [
          { label: "Subuh", time: "06:02", isNext: false, isPassed: true },
          { label: "Zohor", time: "13:18", isNext: false, isPassed: true },
          { label: "Asar", time: "16:38", isNext: false, isPassed: true },
          { label: "Maghrib", time: "19:18", isNext: true, isPassed: false },
          { label: "Isyak", time: "20:30", isNext: false, isPassed: false },
        ];

  return (
    <View style={styles.miniBanner}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 312 116"
        preserveAspectRatio="xMidYMid slice"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <LinearGradient id="sehariSky" x1="0%" y1="0%" x2="100%" y2="40%">
            <Stop offset="0%" stopColor="#16283B" />
            <Stop offset="52%" stopColor="#1D3A4C" />
            <Stop offset="100%" stopColor="#191D3D" />
          </LinearGradient>
        </Defs>

        <Rect x="0" y="0" width="312" height="116" fill="url(#sehariSky)" />
        {/* Dark base strip behind the 5 prayer columns */}
        <Rect x="0" y="84" width="312" height="32" fill="#0E1420" fillOpacity={0.78} />

        {/* Season Mint Arc (above day arc when enabled) */}
        {showRamadanHalo && (
          <>
            <Path
              d="M 42 66 Q 156 18 270 66"
              fill="none"
              stroke="#9FC7B8"
              strokeOpacity={0.34}
              strokeWidth={1.7}
              strokeDasharray="4 4"
            />
            <Path
              d="M 42 66 Q 94 42 152 42"
              fill="none"
              stroke="#78E2C2"
              strokeOpacity={0.28}
              strokeWidth={5.2}
              strokeLinecap="round"
            />
            <Path
              d="M 42 66 Q 94 42 152 42"
              fill="none"
              stroke="#78E2C2"
              strokeWidth={1.9}
              strokeLinecap="round"
            />
            <Circle cx={152} cy={42} r={5.5} fill="#78E2C2" fillOpacity={0.28} />
            <Circle cx={152} cy={42} r={2.3} fill="#F2FFF9" />
          </>
        )}

        {/* Day Gold Arc (quiet dashed full + joined lit passed + radiating sun) */}
        <Path
          d="M 28 83 Q 156 36 284 83"
          fill="none"
          stroke="#B8B09E"
          strokeOpacity={0.4}
          strokeWidth={2.2}
          strokeDasharray="6 5"
        />
        <Path
          d="M 28 83 Q 108 55 186 60"
          fill="none"
          stroke="#E8C680"
          strokeOpacity={0.28}
          strokeWidth={6.4}
          strokeLinecap="round"
        />
        <Path
          d="M 28 83 Q 108 55 186 60"
          fill="none"
          stroke="#E8C680"
          strokeWidth={2.5}
          strokeLinecap="round"
        />

        {/* Radiating Sun Orb */}
        <Circle cx={186} cy={60} r={12.5} fill="none" stroke="#E8C680" strokeOpacity={0.26} strokeWidth={1} />
        <Circle cx={186} cy={60} r={8.5} fill="#E8C680" fillOpacity={0.32} />
        <Circle cx={186} cy={60} r={5.2} fill="#FFF6D6" />

        {/* Prayer Diamonds along the arc */}
        <Polygon points="28,79.5 31.5,83 28,86.5 24.5,83" fill="#F4F1E9" />
        <Polygon points="95,60 98.5,63.5 95,67 91.5,63.5" fill="#F4F1E9" />
        <Polygon points="158,54 161.5,57.5 158,61 154.5,57.5" fill="#F4F1E9" />
        {/* Next Prayer Diamond (larger gold with soft glow) */}
        <Circle cx={224} cy={66} r={8.5} fill="#E8C680" fillOpacity={0.24} />
        <Polygon points="224,60.5 229.5,66 224,71.5 218.5,66" fill="#E8C680" />
        {/* Future Prayer Diamond (outlined) */}
        <Polygon
          points="284,79.5 287.5,83 284,86.5 280.5,83"
          fill="#162131"
          stroke="#C8D0CC"
          strokeWidth={1.3}
        />
      </Svg>

      {/* Top row: Next Prayer + Place (left) & Countdown (right) */}
      <View style={styles.sehariTopRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sehariTitle} numberOfLines={1}>
            {nextPrayerLabel} · {nextPrayerTime}
          </Text>
          {placeLabel ? (
            <Text style={styles.sehariPlace} numberOfLines={1}>
              {placeLabel}
            </Text>
          ) : null}
        </View>
        <Text style={styles.sehariCountdown} numberOfLines={1}>
          {countdownLabel}
        </Text>
      </View>

      {/* Bottom 5 prayer columns */}
      <View style={styles.sehariBottomRow}>
        {slots.map((slot, idx) => (
          <View key={`${slot.label}-${idx}`} style={styles.sehariCol}>
            <Text
              style={[
                styles.sehariColLabel,
                {
                  color: slot.isNext ? "#E8C680" : "#B3BDB7",
                  fontWeight: slot.isNext ? "700" : "500",
                },
              ]}
              numberOfLines={1}
            >
              {slot.label}
            </Text>
            <Text
              style={[
                styles.sehariColTime,
                {
                  color: slot.isNext ? "#E8C680" : "#E5E7E4",
                  fontWeight: slot.isNext ? "700" : "600",
                },
              ]}
              numberOfLines={1}
            >
              {slot.time}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: NOON_RADIUS.card,
    padding: 12,
    gap: 12,
  },
  phonePreviewWrap: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 8,
    gap: 8,
  },
  collapsedStrip: {
    paddingHorizontal: 4,
    paddingBottom: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  collapsedCincinRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  collapsedTopLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  collapsedTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 13,
    fontWeight: "700",
    flex: 1,
  },
  collapsedCountdown: {
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  collapsedPlace: {
    fontSize: 11,
    marginTop: 2,
  },
  previewShell: {
    borderRadius: 12,
    overflow: "hidden",
  },
  miniBanner: {
    height: 116,
    width: "100%",
    justifyContent: "space-between",
    position: "relative",
  },
  cincinTextBlock: {
    flex: 1,
    justifyContent: "center",
    paddingLeft: 14,
    paddingRight: 120,
    gap: 3,
  },
  miniTopMeta: {
    fontSize: 11,
    fontWeight: "600",
  },
  miniPrayerSerif: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 17,
    fontWeight: "700",
    color: "#F4F1E9",
  },
  miniCountdownGold: {
    fontSize: 23,
    fontWeight: "700",
    color: "#E8C680",
    fontVariant: ["tabular-nums"],
    marginTop: 2,
  },
  sehariTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingTop: 9,
    gap: 8,
  },
  sehariTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 14,
    fontWeight: "700",
    color: "#F4F1E9",
  },
  sehariPlace: {
    fontSize: 10,
    color: "#B3BDB7",
    marginTop: 1,
  },
  sehariCountdown: {
    fontSize: 15,
    fontWeight: "700",
    color: "#E8C680",
    fontVariant: ["tabular-nums"],
  },
  sehariBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 6,
    paddingBottom: 6,
  },
  sehariCol: {
    flex: 1,
    alignItems: "center",
  },
  sehariColLabel: {
    fontSize: 10,
  },
  sehariColTime: {
    fontSize: 10.5,
    fontVariant: ["tabular-nums"],
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 4,
    paddingBottom: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  radioOuter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
});
