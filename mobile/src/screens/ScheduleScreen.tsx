import React from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Circle } from "react-native-svg";
import {
  formatNoonPlace,
} from "@shared/src/location-format";
import type {
  AppLanguageId,
  MonthlyPrayerSchedule,
  PrayerKey,
} from "@shared/src/prayer-types";
import type {
  MobileScheduleSnapshot,
  ResolvedPrayerRow,
} from "../engine/prayerEngine";
import { getNoonCopy } from "../i18n/noonLocale";
import type { StoredLocationMeta } from "../services/scheduleRepository";
import {
  NOON_FONTS,
  NOON_NIGHT_SKY,
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { NoonIcon, NoonMark } from "../components/NoonIcons";

interface ScheduleScreenProps {
  schedule: MonthlyPrayerSchedule | null;
  snapshot: MobileScheduleSnapshot | null;
  location: StoredLocationMeta | null;
  palette: NoonPalette;
  appLanguage: AppLanguageId;
  isArabicPreset: boolean;
  refreshing: boolean;
  detectingLocation?: boolean;
  travelBanner: string | null;
  onDismissTravelBanner: () => void;
  deferredSetupCount?: number;
  onResumeDeferredSetup?: () => void;
  onDismissDeferredSetup?: () => void;
  timerMissingCause?: "notifications_off" | "timer_off" | "stopped_by_phone" | null;
  onFixMissingTimer?: () => void;
  onRefresh: () => void;
  onDetectLocation?: () => void;
  onPressPrayerRow: (row: ResolvedPrayerRow) => void;
  onPressLocationPill: () => void;
  onPressBrandLogo: () => void;
}

export function ScheduleScreen({
  schedule,
  snapshot,
  location,
  palette,
  appLanguage,
  isArabicPreset,
  refreshing,
  detectingLocation = false,
  travelBanner,
  onDismissTravelBanner,
  deferredSetupCount,
  onResumeDeferredSetup,
  onDismissDeferredSetup,
  timerMissingCause,
  onFixMissingTimer,
  onRefresh,
  onDetectLocation,
  onPressPrayerRow,
  onPressLocationPill,
  onPressBrandLogo,
}: ScheduleScreenProps) {
  const copy = getNoonCopy(appLanguage);
  const isOfficial =
    schedule?.source === "official_authority" &&
    schedule.freshness !== "expired";
  const isCalculated = schedule?.source === "calculated";
  const isExpired = schedule?.freshness === "expired";

  const badgeColor = !location
    ? palette.gold
    : isOfficial
      ? palette.emerald
      : isCalculated || isExpired
        ? palette.warning
        : palette.gold;

  const badgeIcon = !location
    ? "location"
    : isOfficial
      ? "verified"
      : isCalculated
        ? "estimate"
        : isExpired
          ? "offline"
          : "location";

  const formattedPlace = location
    ? formatNoonPlace(location, {
        surface: "app",
        lang: appLanguage,
        source: schedule?.source ?? null,
      })
    : null;
  const compactArea = formattedPlace?.place ?? copy.schedule.notSetTitle;
  const fullLocationName = formattedPlace
    ? formattedPlace.inAppDetail
      ? `${formattedPlace.inAppDetail}, ${formattedPlace.place}`
      : formattedPlace.place
    : copy.schedule.notSetTitle;
  const authorityLabel = formattedPlace?.sourceLine ?? "";

  const badgeLabel = formattedPlace
    ? `${compactArea} · ${authorityLabel}`
    : copy.schedule.notSetTitle;

  const useNightHeroAtmosphere =
    palette.mode === "dark" && snapshot?.polarity === "night";

  const heroBg = useNightHeroAtmosphere
    ? NOON_NIGHT_SKY.surfaceTint
    : palette.surface;
  const heroBorder = useNightHeroAtmosphere
    ? NOON_NIGHT_SKY.borderTint
    : palette.lineSoft;
  const heroRingColor = useNightHeroAtmosphere
    ? palette.nightHaloRing
    : palette.goldHaloRing;

  const progressPct = Math.round((snapshot?.progress ?? 0) * 100);

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.background }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={palette.gold}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Top Docked Lockup (Tap for Noon Emblem Reveal) & Zone Provenance Pill */}
      <View style={styles.topBar}>
        <Pressable
          onPress={onPressBrandLogo}
          style={({ pressed }) => [
            styles.brandLockup,
            { opacity: pressed ? 0.72 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Noon emblem"
          accessibilityHint={copy.emblemReveal.scheduleA11yHint}
        >
          <NoonMark size={30} color={palette.gold} />
          <Text style={[styles.brandWordmark, { color: palette.text }]}>
            Noon
          </Text>
        </Pressable>

        <Pressable
          onPress={onPressLocationPill}
          style={[
            styles.zonePill,
            {
              backgroundColor: palette.surface,
              borderColor: palette.lineSoft,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Prayer location ${fullLocationName}, ${authorityLabel}. Tap to change location.`}
        >
          <NoonIcon name={badgeIcon} size={15} color={badgeColor} />
          <Text
            style={[styles.zonePillText, { color: palette.text }]}
            numberOfLines={1}
          >
            {badgeLabel}
          </Text>
        </Pressable>
      </View>

      {/* Quiet Travel Inline Banner (dismissible, never blocking modal) */}
      {travelBanner && (
        <View
          style={[
            styles.inlineBanner,
            {
              backgroundColor: palette.surface,
              borderColor: palette.emerald,
            },
          ]}
        >
          <NoonIcon name="location" size={16} color={palette.emerald} />
          <Text style={[styles.bannerText, { color: palette.text }]}>
            {travelBanner}
          </Text>
          <Pressable
            onPress={onDismissTravelBanner}
            style={styles.bannerDismiss}
            accessibilityRole="button"
            accessibilityLabel={copy.schedule.dismissNoticeA11y}
          >
            <NoonIcon name="close" size={16} color={palette.muted} />
          </Pressable>
        </View>
      )}

      {/* B4: Calm single card when timer was missing on open — names exact cause + 1-tap fix */}
      {location && timerMissingCause && onFixMissingTimer && (
        <View
          style={[
            styles.deferredCard,
            {
              backgroundColor: palette.surface,
              borderColor: palette.gold,
            },
          ]}
        >
          <View style={styles.deferredCardTop}>
            <NoonIcon name="timer" size={18} color={palette.gold} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.deferredTitle, { color: palette.text }]}>
                {copy.schedule.timerMissingTitle}
              </Text>
              <Text style={[styles.deferredBody, { color: palette.muted }]}>
                {timerMissingCause === "notifications_off"
                  ? copy.schedule.timerMissingNotificationsOff
                  : timerMissingCause === "timer_off"
                    ? copy.schedule.timerMissingTimerOff
                    : copy.schedule.timerMissingStoppedByPhone}
              </Text>
            </View>
          </View>
          <Pressable
            onPress={onFixMissingTimer}
            style={({ pressed }) => [
              styles.deferredCtaBtn,
              {
                backgroundColor: palette.gold,
                minHeight: NOON_TOUCH_TARGET,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={copy.schedule.timerMissingFixBtn}
          >
            <Text style={[styles.deferredCtaText, { color: palette.onGold }]}>
              {copy.schedule.timerMissingFixBtn}
            </Text>
            <NoonIcon name="chevron-right" size={15} color={palette.onGold} />
          </Pressable>
        </View>
      )}

      {/* Calm Dismissible Deferred Setup Resume Card (Brand System 2.0) */}
      {(deferredSetupCount ?? 0) > 0 && onResumeDeferredSetup && (
        <View
          style={[
            styles.deferredCard,
            {
              backgroundColor: palette.surface,
              borderColor: palette.gold,
            },
          ]}
        >
          <View style={styles.deferredCardTop}>
            <NoonIcon name="alerts" size={16} color={palette.gold} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.deferredTitle, { color: palette.text }]}>
                {copy.schedule.deferredSetupTitle}
              </Text>
              <Text style={[styles.deferredBody, { color: palette.muted }]}>
                {copy.schedule.deferredSetupBody(deferredSetupCount ?? 1)}
              </Text>
            </View>
            {onDismissDeferredSetup && (
              <Pressable
                onPress={onDismissDeferredSetup}
                style={styles.bannerDismiss}
                accessibilityRole="button"
                accessibilityLabel={copy.schedule.dismissNoticeA11y}
              >
                <NoonIcon name="close" size={16} color={palette.muted} />
              </Pressable>
            )}
          </View>
          <Pressable
            onPress={onResumeDeferredSetup}
            style={({ pressed }) => [
              styles.deferredCtaBtn,
              {
                backgroundColor: palette.gold,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={copy.schedule.deferredSetupBtn}
          >
            <Text style={[styles.deferredCtaText, { color: palette.onGold }]}>
              {copy.schedule.deferredSetupBtn}
            </Text>
            <NoonIcon name="chevron-right" size={15} color={palette.onGold} />
          </Pressable>
        </View>
      )}

      {/* A5: "Not set" is a real state — one clear card, zero Penang default */}
      {!location ? (
        <View
          style={[
            styles.heroCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <View style={styles.notSetHeaderRow}>
            <NoonIcon name="location" size={22} color={palette.gold} />
            <Text style={[styles.heroPrayerName, { color: palette.text, flex: 1 }]}>
              {copy.schedule.notSetTitle}
            </Text>
          </View>
          <Text style={[styles.emptyHint, { color: palette.muted }]}>
            {copy.schedule.notSetBody}
          </Text>
          <View style={styles.notSetActions}>
            {onDetectLocation && (
              <Pressable
                onPress={onDetectLocation}
                disabled={detectingLocation}
                style={({ pressed }) => [
                  styles.notSetPrimaryBtn,
                  {
                    backgroundColor: palette.gold,
                    opacity: detectingLocation ? 0.6 : pressed ? 0.85 : 1,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={copy.schedule.notSetDetectBtn}
              >
                <NoonIcon name="locate" size={16} color={palette.onGold} />
                <Text style={[styles.notSetPrimaryText, { color: palette.onGold }]}>
                  {detectingLocation
                    ? copy.settings.detectingGpsBtn
                    : copy.schedule.notSetDetectBtn}
                </Text>
              </Pressable>
            )}
            <Pressable
              onPress={onPressLocationPill}
              style={({ pressed }) => [
                styles.notSetSecondaryBtn,
                {
                  backgroundColor: palette.raised,
                  borderColor: palette.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={copy.schedule.notSetManualBtn}
            >
              <Text style={[styles.notSetSecondaryText, { color: palette.text }]}>
                {copy.schedule.notSetManualBtn}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <>
          {/* Truthful Provenance / Offline Freshness Banner */}
          {isCalculated ? (
            <View
              style={[
                styles.inlineBanner,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.warning,
                },
              ]}
            >
              <NoonIcon name="estimate" size={16} color={palette.warning} />
              <Text style={[styles.bannerText, { color: palette.warning }]}>
                {copy.schedule.offlineEstimateBody} ({location.authority.toUpperCase()})
              </Text>
            </View>
          ) : isExpired && schedule ? (
            <View
              style={[
                styles.inlineBanner,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.warning,
                },
              ]}
            >
              <NoonIcon name="offline" size={16} color={palette.warning} />
              <Text style={[styles.bannerText, { color: palette.warning }]}>
                {copy.schedule.cachedBannerBody} ({fullLocationName})
              </Text>
            </View>
          ) : null}

          {/* Dual Gregorian & Hijri Date Line + Full Area/State/Country Provenance */}
          {snapshot && (
            <View style={styles.dateMetaBlock}>
              <View style={styles.dualDateRow}>
                <Text style={[styles.gregorianDate, { color: palette.text }]}>
                  {snapshot.gregorianDisplay}
                </Text>
                <Text style={[styles.hijriDate, { color: palette.muted }]}>
                  {snapshot.hijri.display}
                  {snapshot.hijri.isManualOffsetApplied
                    ? ` · ${copy.schedule.adjustedTag}`
                    : ""}
                </Text>
              </View>
              {fullLocationName !== compactArea && (
                <Pressable
                  onPress={onPressLocationPill}
                  style={styles.fullLocationRow}
                  accessibilityRole="button"
                >
                  <Text
                    style={[styles.fullLocationText, { color: palette.subtle }]}
                    numberOfLines={1}
                  >
                    {fullLocationName}
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {/* Hero Countdown Card with Brand System 2.0 Zenith Halo Rings */}
          {snapshot ? (
            <View
              style={[
                styles.heroCard,
                {
                  backgroundColor: heroBg,
                  borderColor: heroBorder,
                },
              ]}
            >
              <View style={styles.heroHaloWrap} pointerEvents="none">
                <Svg width={210} height={210} viewBox="0 0 210 210">
                  <Circle
                    cx={162}
                    cy={44}
                    r={120}
                    fill="none"
                    stroke={heroRingColor}
                    strokeWidth={1.1}
                  />
                  <Circle
                    cx={162}
                    cy={44}
                    r={82}
                    fill="none"
                    stroke={heroRingColor}
                    strokeWidth={1.1}
                  />
                  <Circle
                    cx={162}
                    cy={44}
                    r={44}
                    fill="none"
                    stroke={heroRingColor}
                    strokeWidth={1.1}
                  />
                </Svg>
              </View>

              <View style={styles.heroHeaderRow}>
                <Text style={[styles.heroOverline, { color: palette.gold }]}>
                  {copy.schedule.nextPrayer}
                </Text>
                <View style={styles.polarityTag}>
                  <NoonIcon
                    name={snapshot.polarity === "night" ? "moon" : "sun"}
                    size={14}
                    color={
                      useNightHeroAtmosphere
                        ? NOON_NIGHT_SKY.celestial
                        : palette.gold
                    }
                  />
                  <Text
                    style={[
                      styles.polarityText,
                      {
                        color: useNightHeroAtmosphere
                          ? NOON_NIGHT_SKY.celestial
                          : palette.muted,
                      },
                    ]}
                  >
                    {snapshot.polarity === "night"
                      ? copy.schedule.nightSky
                      : copy.schedule.daylight}
                  </Text>
                </View>
              </View>

              <View style={styles.heroMainRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.heroPrayerName, { color: palette.text }]}>
                    {snapshot.next.label}
                  </Text>
                  <Text style={[styles.heroCountdown, { color: palette.gold }]}>
                    {snapshot.countdownText}
                  </Text>
                </View>

                <View style={styles.heroTimeCol}>
                  <Text style={[styles.heroExactLabel, { color: palette.muted }]}>
                    {copy.schedule.waktu}
                  </Text>
                  <Text style={[styles.heroExactTime, { color: palette.text }]}>
                    {snapshot.next.displayTime}
                  </Text>
                  {isCalculated && (
                    <Text style={[styles.estimateTimeTag, { color: palette.warning }]}>
                      {copy.schedule.estimateTag}
                    </Text>
                  )}
                </View>
              </View>

              {/* Canonical Emerald Interval Progress Bar */}
              <View style={styles.progressSection}>
                <View
                  style={[styles.progressTrack, { backgroundColor: palette.track }]}
                >
                  <View
                    style={[
                      styles.progressFill,
                      {
                        backgroundColor: palette.emerald,
                        width: `${Math.max(3, Math.min(100, progressPct))}%`,
                      },
                    ]}
                  />
                </View>
                <View style={styles.progressMetaRow}>
                  <Text style={[styles.progressMeta, { color: palette.muted }]}>
                    {snapshot.previous.label} {snapshot.previous.displayTime}
                  </Text>
                  <Text style={[styles.progressMeta, { color: palette.muted }]}>
                    {progressPct}% {copy.schedule.elapsedSuffix}
                  </Text>
                  <Text style={[styles.progressMeta, { color: palette.muted }]}>
                    {snapshot.next.label} {snapshot.next.displayTime}
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <View
              style={[
                styles.heroCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.heroPrayerName, { color: palette.text }]}>
                {copy.schedule.unavailableTitle}
              </Text>
              <Text style={[styles.emptyHint, { color: palette.muted }]}>
                {copy.schedule.pullDownFetchHint} ({fullLocationName} ·{" "}
                {authorityLabel})
              </Text>
            </View>
          )}

          {/* 7-Row Daily Prayer Timeline */}
          {snapshot && (
            <View style={styles.timelineSection}>
              <View style={styles.timelineHeader}>
                <Text style={[styles.sectionHeading, { color: palette.muted }]}>
                  {copy.schedule.todaysTimetable}
                </Text>
                <Text style={[styles.tapHint, { color: palette.subtle }]}>
                  {copy.schedule.tapAnyRow}
                </Text>
              </View>

              <View
                style={[
                  styles.timelineCard,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.lineSoft,
                  },
                ]}
              >
                {snapshot.todayRows.map((row, index) => (
                  <PrayerTimelineRow
                    key={row.key}
                    row={row}
                    palette={palette}
                    nextBadgeLabel={copy.schedule.nextBadge}
                    estimateTag={isCalculated ? copy.schedule.estimateTag : undefined}
                    isArabicPreset={isArabicPreset}
                    isLast={index === snapshot.todayRows.length - 1}
                    onPress={() => onPressPrayerRow(row)}
                  />
                ))}
              </View>
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

interface PrayerTimelineRowProps {
  row: ResolvedPrayerRow;
  palette: NoonPalette;
  nextBadgeLabel: string;
  estimateTag?: string;
  isArabicPreset: boolean;
  isLast: boolean;
  onPress: () => void;
}

function PrayerTimelineRow({
  row,
  palette,
  nextBadgeLabel,
  estimateTag,
  isArabicPreset,
  isLast,
  onPress,
}: PrayerTimelineRowProps) {
  const iconColor = row.isNext
    ? palette.gold
    : row.isPassed
      ? palette.subtle
      : palette.muted;

  const textColor = row.isNext
    ? palette.gold
    : row.isPassed
      ? palette.subtle
      : palette.text;

  const semanticLabel = `${row.label}, ${row.displayTime}${
    row.isNext ? ", next prayer" : ""
  }, alerts ${row.alertSummary}. Double tap to edit reminders.`;

  return (
    <Pressable
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityLabel={semanticLabel}
      style={({ pressed }) => [
        styles.prayerRow,
        {
          backgroundColor: row.isNext
            ? palette.activeRow
            : pressed
              ? palette.raised
              : "transparent",
          borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
          borderBottomColor: palette.lineSoft,
        },
      ]}
    >
      {/* 3dp Leading Gold Accent Bar for Active Next Prayer (never color-only) */}
      <View
        style={[
          styles.leadingAccent,
          { backgroundColor: row.isNext ? palette.gold : "transparent" },
        ]}
      />

      <View style={styles.rowIconWrap}>
        <NoonIcon name={row.key as PrayerKey} size={18} color={iconColor} />
      </View>

      <View style={styles.rowCenter}>
        <View style={styles.rowLabelLine}>
          <Text
            style={[
              styles.rowLabel,
              {
                color: textColor,
                fontWeight: row.isNext ? "700" : "500",
                writingDirection: isArabicPreset ? "rtl" : "ltr",
              },
            ]}
            numberOfLines={1}
          >
            {row.label}
          </Text>
          {row.isNext && (
            <View
              style={[
                styles.nextPill,
                { backgroundColor: palette.gold },
              ]}
            >
              <Text style={[styles.nextPillText, { color: palette.onGold }]}>
                {nextBadgeLabel}
              </Text>
            </View>
          )}
        </View>
        <Text
          style={[styles.rowAlertMeta, { color: palette.subtle }]}
          numberOfLines={1}
        >
          {row.alertSummary}
        </Text>
      </View>

      {/* Isolated LTR tabular numeral container so Arabic RTL never reorders digits */}
      <View style={styles.rowRight}>
        {estimateTag && (
          <Text style={[styles.estimateTimeTag, { color: palette.warning }]}>
            {estimateTag}
          </Text>
        )}
        <Text
          style={[
            styles.rowTime,
            {
              color: textColor,
              fontWeight: row.isNext ? "700" : "500",
            },
          ]}
        >
          {row.displayTime}
        </Text>
        <NoonIcon
          name={row.effectiveRule.enabled ? "chevron-right" : "bell-off"}
          size={15}
          color={palette.subtle}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 14,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: NOON_TOUCH_TARGET,
  },
  brandLockup: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: NOON_TOUCH_TARGET,
    paddingRight: 8,
    gap: 8,
  },
  brandWordmark: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 21,
    fontWeight: "600",
    letterSpacing: 0.4,
  },
  zonePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 38,
    maxWidth: "66%",
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
  },
  zonePillText: {
    fontSize: 12,
    fontWeight: "600",
    flexShrink: 1,
  },
  inlineBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  bannerDismiss: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  deferredCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  deferredCardTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  deferredTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 15,
    fontWeight: "600",
  },
  deferredBody: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  deferredCtaBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: NOON_RADIUS.pill,
  },
  deferredCtaText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  dateMetaBlock: {
    gap: 3,
    paddingHorizontal: 2,
  },
  dualDateRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 6,
  },
  fullLocationRow: {
    alignSelf: "flex-start",
  },
  fullLocationText: {
    fontSize: 12,
    fontWeight: "500",
  },
  gregorianDate: {
    fontSize: 14,
    fontWeight: "600",
  },
  hijriDate: {
    fontSize: 13,
    fontWeight: "500",
  },
  heroCard: {
    borderRadius: NOON_RADIUS.hero,
    borderWidth: 1,
    padding: 20,
    gap: 14,
    overflow: "hidden",
  },
  heroHaloWrap: {
    position: "absolute",
    top: -12,
    right: -14,
  },
  heroHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroOverline: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  polarityTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  polarityText: {
    fontSize: 11,
    fontWeight: "500",
  },
  heroMainRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  heroPrayerName: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 28,
    lineHeight: 33,
    fontWeight: "500",
  },
  heroCountdown: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 42,
    lineHeight: 46,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
    marginTop: 2,
  },
  heroTimeCol: {
    alignItems: "flex-end",
  },
  heroExactLabel: {
    fontSize: 11,
    fontWeight: "500",
  },
  heroExactTime: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 22,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    writingDirection: "ltr",
  },
  progressSection: {
    gap: 8,
  },
  progressTrack: {
    height: 6,
    borderRadius: NOON_RADIUS.pill,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: NOON_RADIUS.pill,
  },
  progressMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  progressMeta: {
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
  emptyHint: {
    fontSize: 14,
    lineHeight: 20,
  },
  timelineSection: {
    gap: 8,
  },
  timelineHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1.1,
  },
  tapHint: {
    fontSize: 11,
  },
  timelineCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    overflow: "hidden",
  },
  prayerRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 58,
    paddingRight: 14,
  },
  leadingAccent: {
    width: 3,
    alignSelf: "stretch",
  },
  rowIconWrap: {
    width: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  rowCenter: {
    flex: 1,
    paddingVertical: 10,
    paddingRight: 8,
  },
  rowLabelLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  rowLabel: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 17,
  },
  nextPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: NOON_RADIUS.pill,
  },
  nextPillText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  rowAlertMeta: {
    fontSize: 12,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  rowRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  rowTime: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 17,
    fontVariant: ["tabular-nums"],
    writingDirection: "ltr",
  },
  estimateTimeTag: {
    fontSize: 10.5,
    fontWeight: "600",
    letterSpacing: 0.2,
  },
  notSetHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  notSetActions: {
    gap: 10,
    marginTop: 4,
  },
  notSetPrimaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: NOON_TOUCH_TARGET,
    borderRadius: NOON_RADIUS.control,
    paddingHorizontal: 16,
  },
  notSetPrimaryText: {
    fontSize: 14,
    fontWeight: "700",
  },
  notSetSecondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: NOON_TOUCH_TARGET,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    paddingHorizontal: 16,
  },
  notSetSecondaryText: {
    fontSize: 14,
    fontWeight: "600",
  },
});
