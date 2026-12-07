import React from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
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
  NOON_NIGHT_SKY,
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { NoonIcon, NoonMark } from "../components/NoonIcons";

interface ScheduleScreenProps {
  schedule: MonthlyPrayerSchedule | null;
  snapshot: MobileScheduleSnapshot | null;
  location: StoredLocationMeta;
  palette: NoonPalette;
  appLanguage: AppLanguageId;
  isArabicPreset: boolean;
  refreshing: boolean;
  travelBanner: string | null;
  onDismissTravelBanner: () => void;
  onRefresh: () => void;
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
  travelBanner,
  onDismissTravelBanner,
  onRefresh,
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

  const badgeColor = isOfficial
    ? palette.emerald
    : isCalculated || isExpired
      ? palette.warning
      : palette.gold;

  const badgeIcon = isOfficial
    ? "verified"
    : isCalculated
      ? "estimate"
      : isExpired
        ? "offline"
        : "location";

  const badgeLabel = isCalculated
    ? `${location.zone} · ${copy.schedule.estimateTag}`
    : `${location.zone} · ${location.authority.toUpperCase()}`;

  const useNightHeroAtmosphere =
    palette.mode === "dark" && snapshot?.polarity === "night";

  const heroBg = useNightHeroAtmosphere
    ? NOON_NIGHT_SKY.surfaceTint
    : palette.surface;
  const heroBorder = useNightHeroAtmosphere
    ? NOON_NIGHT_SKY.borderTint
    : palette.border;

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
      {/* Top Docked Lockup (Tap for Surah Al-Qalam 68:1 Morph) & Zone Provenance Pill */}
      <View style={styles.topBar}>
        <Pressable
          onPress={onPressBrandLogo}
          style={({ pressed }) => [
            styles.brandLockup,
            { opacity: pressed ? 0.72 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Noon emblem"
          accessibilityHint="Double tap to morph the Noon emblem into Surah Al-Qalam 68:1"
        >
          <NoonMark size={30} color={palette.gold} />
          <Text style={[styles.brandWordmark, { color: palette.text }]}>
            NOON
          </Text>
        </Pressable>

        <Pressable
          onPress={onPressLocationPill}
          style={[
            styles.zonePill,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Prayer zone ${badgeLabel}. Tap to change zone.`}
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
            {copy.schedule.cachedBannerBody} ({location.zone})
          </Text>
        </View>
      ) : null}

      {/* Dual Gregorian & Hijri Date Line */}
      {snapshot && (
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
      )}

      {/* Hero Countdown Card */}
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
          <View style={styles.heroHeaderRow}>
            <Text style={[styles.heroOverline, { color: palette.muted }]}>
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
            {copy.schedule.pullDownFetchHint} ({location.zone} ·{" "}
            {location.authority.toUpperCase()})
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
                borderColor: palette.border,
              },
            ]}
          >
            {snapshot.todayRows.map((row, index) => (
              <PrayerTimelineRow
                key={row.key}
                row={row}
                palette={palette}
                nextBadgeLabel={copy.schedule.nextBadge}
                isArabicPreset={isArabicPreset}
                isLast={index === snapshot.todayRows.length - 1}
                onPress={() => onPressPrayerRow(row)}
              />
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

interface PrayerTimelineRowProps {
  row: ResolvedPrayerRow;
  palette: NoonPalette;
  nextBadgeLabel: string;
  isArabicPreset: boolean;
  isLast: boolean;
  onPress: () => void;
}

function PrayerTimelineRow({
  row,
  palette,
  nextBadgeLabel,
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
          borderBottomColor: palette.border,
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
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 3.5,
  },
  zonePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 38,
    maxWidth: "60%",
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
  },
  zonePillText: {
    fontSize: 12,
    fontWeight: "600",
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
  dualDateRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 6,
    paddingHorizontal: 2,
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
  },
  heroHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroOverline: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1.2,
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
    fontSize: 22,
    fontWeight: "600",
  },
  heroCountdown: {
    fontSize: 40,
    lineHeight: 44,
    fontWeight: "600",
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
    fontSize: 20,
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
    fontSize: 16,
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
    fontSize: 16,
    fontVariant: ["tabular-nums"],
    writingDirection: "ltr",
  },
});
