import React, { useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { formatNoonPlace } from "@shared/src/location-format";
import type {
  MonthlyPrayerSchedule,
  NoonUserPreferences,
} from "@shared/src/prayer-types";
import { evaluateSemakNoon } from "../engine/semakNoon";
import { getNoonCopy } from "../i18n/noonLocale";
import { getPhase7Copy } from "../i18n/phase7Locale";
import { playUiMicroTick } from "../services/haptics";
import {
  requestPinHomeWidget,
  type PhoneAlertsPermissionStatus,
} from "../services/phoneAlertsBridge";
import type { StoredLocationMeta } from "../services/scheduleRepository";
import type { WearWatchStatus } from "../services/wearSyncBridge";
import {
  NOON_FONTS,
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { NoonIcon } from "./NoonIcons";

interface SemakNoonViewProps {
  preferences: NoonUserPreferences;
  location: StoredLocationMeta | null;
  schedule: MonthlyPrayerSchedule | null;
  phonePermissions: PhoneAlertsPermissionStatus;
  watchStatus: WearWatchStatus;
  palette: NoonPalette;
  onBack: () => void;
  onRequestNotifications: () => void;
  onOpenNotificationSettings: () => void;
  onOpenExactAlarmSettings: () => void;
  onOpenPrayerChannelSettings: () => void;
  onOpenBatterySettings: () => void;
  onOpenLocationPicker: () => void;
  onRefreshSchedule: () => void;
  onSyncWatchNow: () => void;
  onSendTestVibration: () => void;
  onSwitchStrengthStrong: () => void;
  onOpenVibrationStyle: () => void;
}

/**
 * `M-Semak.png` — Semak Noon:
 * One check per row with plain status + 1-tap action, plus `"Terasa getaran Noon?"`
 * honest vibration check & 3-cause troubleshooter (zero Total Silence promises, B14).
 */
export function SemakNoonView({
  preferences,
  location,
  schedule,
  phonePermissions,
  watchStatus,
  palette,
  onBack,
  onRequestNotifications,
  onOpenNotificationSettings,
  onOpenExactAlarmSettings,
  onOpenPrayerChannelSettings,
  onOpenBatterySettings,
  onOpenLocationPicker,
  onRefreshSchedule,
  onSyncWatchNow,
  onSendTestVibration,
  onSwitchStrengthStrong,
  onOpenVibrationStyle,
}: SemakNoonViewProps) {
  const copy = getNoonCopy(preferences.appLanguage);
  const p7Copy = getPhase7Copy(preferences.appLanguage);
  const [batteryStepsOpen, setBatteryStepsOpen] = useState(false);
  const [testSent, setTestSent] = useState(false);
  const [feelAnswer, setFeelAnswer] = useState<"yes" | "no" | null>(null);
  const [widgetFeedback, setWidgetFeedback] = useState<string | null>(null);

  const summary = evaluateSemakNoon({
    isAndroid: Platform.OS === "android",
    permissions: phonePermissions,
    location,
    schedule,
    watch: watchStatus,
    lang: preferences.appLanguage,
  });

  const placeLabel = location
    ? formatNoonPlace(location, {
        surface: "app",
        lang: preferences.appLanguage,
        source: schedule?.source ?? null,
      }).shortPlace
    : "";

  const brandName = phonePermissions.deviceManufacturer?.trim() || "Android";
  const batterySteps = copy.semak.rowBatterySteps(brandName);

  const handleFixNotifications = () => {
    void playUiMicroTick();
    if (preferences.lastPromptedAppVersion) {
      onOpenNotificationSettings();
    } else {
      onRequestNotifications();
    }
  };

  const renderStatusBadge = (ok: boolean, neutral = false) => (
    <View
      style={[
        styles.statusCircle,
        {
          backgroundColor: neutral
            ? palette.raised
            : ok
              ? "rgba(16, 185, 129, 0.16)"
              : "rgba(232, 198, 128, 0.18)",
        },
      ]}
    >
      {neutral ? (
        <NoonIcon name="watch" size={16} color={palette.muted} />
      ) : ok ? (
        <NoonIcon name="check" size={16} color={palette.emerald} />
      ) : (
        <Text style={[styles.warnBang, { color: palette.gold }]}>!</Text>
      )}
    </View>
  );

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Back Header */}
      <View style={styles.topHeader}>
        <Pressable
          onPress={() => {
            void playUiMicroTick();
            onBack();
          }}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel={copy.common.back}
        >
          <NoonIcon name="chevron-left" size={22} color={palette.text} />
        </Pressable>
        <Text style={[styles.pageTitle, { color: palette.text }]}>
          {copy.semak.title}
        </Text>
      </View>

      {/* Summary Hero Banner */}
      <View
        style={[
          styles.heroBanner,
          {
            backgroundColor:
              summary.issueCount === 0
                ? palette.surface
                : palette.mode === "dark"
                  ? "#111A2C"
                  : palette.surface,
            borderColor:
              summary.issueCount === 0
                ? palette.emerald
                : palette.mode === "dark"
                  ? "#26395E"
                  : palette.gold,
          },
        ]}
      >
        <Text style={[styles.heroTitle, { color: palette.text }]}>
          {summary.issueCount === 0
            ? copy.semak.heroAllGoodTitle
            : copy.semak.heroNeedsFixTitle(summary.issueCount)}
        </Text>
        <Text style={[styles.heroSub, { color: palette.muted }]}>
          {summary.issueCount === 0
            ? copy.semak.heroAllGoodSub
            : copy.semak.heroNeedsFixSub}
        </Text>
      </View>

      {/* 6-Row Health Checklist */}
      <View
        style={[
          styles.listCard,
          { backgroundColor: palette.surface, borderColor: palette.lineSoft },
        ]}
      >
        {/* 1. On-time alerts */}
        <View
          style={[
            styles.checkRow,
            { borderBottomColor: palette.lineSoft },
          ]}
        >
          {renderStatusBadge(summary.onTimeOk)}
          <View style={styles.checkCenter}>
            <Text style={[styles.rowTitle, { color: palette.text }]}>
              {copy.semak.rowOnTimeTitle}
            </Text>
            <Text style={[styles.rowSub, { color: palette.muted }]}>
              {summary.onTimeOk
                ? copy.semak.rowOnTimeOk
                : copy.semak.rowOnTimeFix}
            </Text>
          </View>
          {!summary.onTimeOk && (
            <Pressable
              onPress={() => {
                void playUiMicroTick();
                onOpenExactAlarmSettings();
              }}
              style={[styles.goldPillBtn, { backgroundColor: palette.gold }]}
              accessibilityRole="button"
            >
              <Text style={[styles.goldPillText, { color: palette.onGold }]}>
                {copy.semak.btnAllow}
              </Text>
            </Pressable>
          )}
        </View>

        {/* 2. Notifications */}
        <View
          style={[
            styles.checkRow,
            { borderBottomColor: palette.lineSoft },
          ]}
        >
          {renderStatusBadge(summary.notifOk)}
          <View style={styles.checkCenter}>
            <Text style={[styles.rowTitle, { color: palette.text }]}>
              {copy.semak.rowNotifTitle}
            </Text>
            <Text style={[styles.rowSub, { color: palette.muted }]}>
              {summary.notifOk
                ? copy.semak.rowNotifOk
                : copy.semak.rowNotifFix}
            </Text>
          </View>
          {!summary.notifOk && (
            <Pressable
              onPress={handleFixNotifications}
              style={[styles.goldPillBtn, { backgroundColor: palette.gold }]}
              accessibilityRole="button"
            >
              <Text style={[styles.goldPillText, { color: palette.onGold }]}>
                {copy.semak.btnFix}
              </Text>
            </Pressable>
          )}
        </View>

        {/* 3. Location */}
        <View
          style={[
            styles.checkRow,
            { borderBottomColor: palette.lineSoft },
          ]}
        >
          {renderStatusBadge(summary.locationOk)}
          <View style={styles.checkCenter}>
            <Text style={[styles.rowTitle, { color: palette.text }]}>
              {copy.semak.rowLocationTitle}
            </Text>
            <Text style={[styles.rowSub, { color: palette.muted }]}>
              {summary.locationOk
                ? copy.semak.rowLocationOk(placeLabel)
                : copy.semak.rowLocationMissing}
            </Text>
          </View>
          {!summary.locationOk && (
            <Pressable
              onPress={() => {
                void playUiMicroTick();
                onOpenLocationPicker();
              }}
              style={[styles.goldPillBtn, { backgroundColor: palette.gold }]}
              accessibilityRole="button"
            >
              <Text style={[styles.goldPillText, { color: palette.onGold }]}>
                {copy.semak.btnSetLocation}
              </Text>
            </Pressable>
          )}
        </View>

        {/* 4. Timetable coverage */}
        <View
          style={[
            styles.checkRow,
            { borderBottomColor: palette.lineSoft },
          ]}
        >
          {renderStatusBadge(summary.timetableStatus === "ok")}
          <View style={styles.checkCenter}>
            <Text style={[styles.rowTitle, { color: palette.text }]}>
              {copy.semak.rowTimetableTitle}
            </Text>
            <Text style={[styles.rowSub, { color: palette.muted }]}>
              {summary.timetableStatus === "ok" && summary.timetableUntilDisplay
                ? copy.semak.rowTimetableOk(summary.timetableUntilDisplay)
                : summary.timetableStatus === "needs_refresh"
                  ? copy.semak.rowTimetableNeedsRefresh
                  : copy.semak.rowTimetableMissing}
            </Text>
          </View>
          {summary.timetableStatus !== "ok" && summary.locationOk && (
            <Pressable
              onPress={() => {
                void playUiMicroTick();
                onRefreshSchedule();
              }}
              style={[styles.goldPillBtn, { backgroundColor: palette.gold }]}
              accessibilityRole="button"
            >
              <Text style={[styles.goldPillText, { color: palette.onGold }]}>
                {copy.semak.btnRefresh}
              </Text>
            </Pressable>
          )}
        </View>

        {/* 5. Phone not stopping Noon (battery) */}
        <View
          style={[
            styles.checkRowWrap,
            { borderBottomColor: palette.lineSoft },
          ]}
        >
          <View style={styles.checkRowInner}>
            {renderStatusBadge(summary.batteryOk)}
            <View style={styles.checkCenter}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>
                {copy.semak.rowBatteryTitle}
              </Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>
                {summary.batteryOk
                  ? copy.semak.rowBatteryOk
                  : copy.semak.rowBatteryWarn}
              </Text>
            </View>
            {!summary.batteryOk && (
              <Pressable
                onPress={() => {
                  void playUiMicroTick();
                  setBatteryStepsOpen((v) => !v);
                }}
                style={[styles.goldPillBtn, { backgroundColor: palette.gold }]}
                accessibilityRole="button"
              >
                <Text style={[styles.goldPillText, { color: palette.onGold }]}>
                  {copy.semak.btnSteps}
                </Text>
              </Pressable>
            )}
          </View>
          {batteryStepsOpen && (
            <View
              style={[
                styles.stepsBox,
                { backgroundColor: palette.raised, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.stepsTitle, { color: palette.gold }]}>
                {copy.semak.rowBatteryStepsTitle(brandName)}
              </Text>
              {batterySteps.map((step, i) => (
                <Text
                  key={`bat-${i}`}
                  style={[styles.stepLine, { color: palette.text }]}
                >
                  {i + 1}. {step}
                </Text>
              ))}
              <Pressable
                onPress={() => {
                  void playUiMicroTick();
                  onOpenBatterySettings();
                }}
                style={[
                  styles.outlineActionBtn,
                  { borderColor: palette.gold },
                ]}
              >
                <Text style={[styles.outlineActionText, { color: palette.gold }]}>
                  {copy.semak.rowBatteryOpenBtn}
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* 6. Watch */}
        <View style={[styles.checkRow, { borderBottomWidth: 0 }]}>
          {renderStatusBadge(
            summary.watchStatus === "connected_ready",
            summary.watchStatus === "disconnected"
          )}
          <View style={styles.checkCenter}>
            <Text style={[styles.rowTitle, { color: palette.text }]}>
              {copy.semak.rowWatchTitle}
            </Text>
            <Text style={[styles.rowSub, { color: palette.muted }]}>
              {summary.watchStatus === "connected_ready"
                ? copy.semak.rowWatchOk(watchStatus.watchName)
                : summary.watchStatus === "connected_no_app"
                  ? copy.semak.rowWatchNoApp(watchStatus.watchName)
                  : copy.semak.rowWatchDisconnected}
            </Text>
          </View>
          {summary.watchStatus === "connected_ready" && (
            <Pressable
              onPress={() => {
                void playUiMicroTick();
                onSyncWatchNow();
              }}
              style={[
                styles.subtlePillBtn,
                { backgroundColor: palette.raised, borderColor: palette.border },
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.subtlePillText, { color: palette.text }]}>
                {copy.semak.btnSync}
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Bottom Card: "Terasa getaran Noon?" + 3-cause troubleshooter */}
      <View
        style={[
          styles.feelCard,
          { backgroundColor: palette.surface, borderColor: palette.lineSoft },
        ]}
      >
        <Text style={[styles.feelTitle, { color: palette.text }]}>
          {copy.semak.feelCardTitle}
        </Text>
        <Text style={[styles.feelBody, { color: palette.muted }]}>
          {copy.semak.feelCardBody}
        </Text>

        <Pressable
          onPress={() => {
            setTestSent(true);
            setFeelAnswer(null);
            onSendTestVibration();
          }}
          style={({ pressed }) => [
            styles.bigGoldOutlineBtn,
            {
              borderColor: palette.gold,
              backgroundColor: pressed ? palette.raised : "transparent",
            },
          ]}
          accessibilityRole="button"
        >
          <Text style={[styles.bigGoldOutlineText, { color: palette.gold }]}>
            {copy.semak.feelSendTestBtn}
          </Text>
        </Pressable>

        {testSent && (
          <View style={styles.answerBlock}>
            <Text style={[styles.answerPrompt, { color: palette.text }]}>
              {copy.semak.feelDidYouFeelQuestion}
            </Text>
            <View style={styles.yesNoRow}>
              <Pressable
                onPress={() => {
                  void playUiMicroTick();
                  setFeelAnswer("yes");
                }}
                style={[
                  styles.yesNoBtn,
                  {
                    backgroundColor:
                      feelAnswer === "yes" ? palette.emerald : palette.raised,
                    borderColor:
                      feelAnswer === "yes" ? palette.emerald : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.yesNoText,
                    {
                      color:
                        feelAnswer === "yes" ? palette.onEmerald : palette.text,
                    },
                  ]}
                >
                  {copy.common.yes}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void playUiMicroTick();
                  setFeelAnswer("no");
                }}
                style={[
                  styles.yesNoBtn,
                  {
                    backgroundColor:
                      feelAnswer === "no" ? palette.gold : palette.raised,
                    borderColor:
                      feelAnswer === "no" ? palette.gold : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.yesNoText,
                    {
                      color:
                        feelAnswer === "no" ? palette.onGold : palette.text,
                    },
                  ]}
                >
                  {copy.common.no}
                </Text>
              </Pressable>
            </View>

            {feelAnswer === "yes" && (
              <Text style={[styles.yesReply, { color: palette.emerald }]}>
                {copy.semak.feelYesReply}
              </Text>
            )}

            {feelAnswer === "no" && (
              <View style={styles.troubleStack}>
                <Text style={[styles.troubleHeading, { color: palette.gold }]}>
                  {copy.semak.feelTroubleshootHeading}
                </Text>

                {/* Cause 1: Silent / Do Not Disturb */}
                <View
                  style={[
                    styles.causeCard,
                    { backgroundColor: palette.raised, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.causeTitle, { color: palette.text }]}>
                    {copy.semak.feelCause1Title}
                  </Text>
                  <Text style={[styles.causeBody, { color: palette.muted }]}>
                    {copy.semak.feelCause1Body}
                  </Text>
                  <View style={styles.causeBtnRow}>
                    <Pressable
                      onPress={onOpenVibrationStyle}
                      style={[
                        styles.outlineActionBtn,
                        { borderColor: palette.gold },
                      ]}
                    >
                      <Text
                        style={[styles.outlineActionText, { color: palette.gold }]}
                      >
                        {copy.semak.feelCause1Btn}
                      </Text>
                    </Pressable>
                    {Platform.OS === "android" && (
                      <Pressable
                        onPress={onOpenPrayerChannelSettings}
                        style={[
                          styles.outlineActionBtn,
                          { borderColor: palette.border },
                        ]}
                      >
                        <Text
                          style={[
                            styles.outlineActionText,
                            { color: palette.text },
                          ]}
                        >
                          {copy.semak.dndSettingsLinkBtn}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>

                {/* Cause 2: Battery saver */}
                <View
                  style={[
                    styles.causeCard,
                    { backgroundColor: palette.raised, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.causeTitle, { color: palette.text }]}>
                    {copy.semak.feelCause2Title}
                  </Text>
                  <Text style={[styles.causeBody, { color: palette.muted }]}>
                    {copy.semak.feelCause2Body}
                  </Text>
                  <Pressable
                    onPress={onOpenBatterySettings}
                    style={[
                      styles.outlineActionBtn,
                      { borderColor: palette.gold },
                    ]}
                  >
                    <Text
                      style={[styles.outlineActionText, { color: palette.gold }]}
                    >
                      {copy.semak.feelCause2Btn}
                    </Text>
                  </Pressable>
                </View>

                {/* Cause 3: Strength too soft */}
                <View
                  style={[
                    styles.causeCard,
                    { backgroundColor: palette.raised, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.causeTitle, { color: palette.text }]}>
                    {copy.semak.feelCause3Title}
                  </Text>
                  <Text style={[styles.causeBody, { color: palette.muted }]}>
                    {copy.semak.feelCause3Body}
                  </Text>
                  <Pressable
                    onPress={() => {
                      onSwitchStrengthStrong();
                      onSendTestVibration();
                    }}
                    style={[
                      styles.goldPillBtn,
                      { backgroundColor: palette.gold, alignSelf: "flex-start" },
                    ]}
                  >
                    <Text style={[styles.goldPillText, { color: palette.onGold }]}>
                      {copy.semak.feelCause3Btn}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        )}
      </View>

      {/* Phase 7: Add Home Screen Widget directly from Semak Noon via requestPinAppWidget */}
      {Platform.OS === "android" && (
        <View
          style={[
            styles.feelCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <Text style={[styles.rowTitle, { color: palette.text }]}>
            {p7Copy.semakWidgetTitle}
          </Text>
          <Text style={[styles.rowSub, { color: palette.muted }]}>
            {p7Copy.semakWidgetSub}
          </Text>
          <View style={styles.causeBtnRow}>
            <Pressable
              onPress={() => {
                void playUiMicroTick();
                void requestPinHomeWidget("wide").then((ok) =>
                  setWidgetFeedback(
                    ok ? p7Copy.widgetPinnedHint : p7Copy.widgetManualHint
                  )
                );
              }}
              style={[styles.goldPillBtn, { backgroundColor: palette.gold }]}
              accessibilityRole="button"
            >
              <Text style={[styles.goldPillText, { color: palette.onGold }]}>
                {p7Copy.semakWidgetAddWideBtn}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                void playUiMicroTick();
                void requestPinHomeWidget("small").then((ok) =>
                  setWidgetFeedback(
                    ok ? p7Copy.widgetPinnedHint : p7Copy.widgetManualHint
                  )
                );
              }}
              style={[styles.outlineActionBtn, { borderColor: palette.border }]}
              accessibilityRole="button"
            >
              <Text style={[styles.outlineActionText, { color: palette.text }]}>
                {p7Copy.semakWidgetAddSmallBtn}
              </Text>
            </Pressable>
          </View>
          {widgetFeedback && (
            <Text style={[styles.rowSub, { color: palette.subtle }]}>
              {widgetFeedback}
            </Text>
          )}
        </View>
      )}

      {/* Honest Android Do Not Disturb settings shortcut (zero Total Silence claims, B14) */}
      {Platform.OS === "android" && (
        <View
          style={[
            styles.feelCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <Text style={[styles.rowTitle, { color: palette.text }]}>
            {copy.semak.dndSettingsLinkTitle}
          </Text>
          <Text style={[styles.rowSub, { color: palette.muted }]}>
            {copy.semak.dndSettingsLinkBody}
          </Text>
          <Pressable
            onPress={() => {
              void playUiMicroTick();
              onOpenPrayerChannelSettings();
            }}
            style={[
              styles.outlineActionBtn,
              { borderColor: palette.border, alignSelf: "flex-start" },
            ]}
          >
            <Text style={[styles.outlineActionText, { color: palette.gold }]}>
              {copy.semak.dndSettingsLinkBtn}
            </Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 14,
  },
  topHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: NOON_TOUCH_TARGET,
  },
  backBtn: {
    width: NOON_TOUCH_TARGET,
    height: NOON_TOUCH_TARGET,
    alignItems: "center",
    justifyContent: "center",
    marginStart: -10,
  },
  pageTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 25,
    fontWeight: "600",
    flex: 1,
  },
  heroBanner: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 18,
    gap: 4,
  },
  heroTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 21,
    fontWeight: "600",
  },
  heroSub: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  listCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    overflow: "hidden",
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 68,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  checkRowWrap: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  checkRowInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
  },
  statusCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  warnBang: {
    fontSize: 16,
    fontWeight: "800",
  },
  checkCenter: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  rowSub: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  goldPillBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  goldPillText: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  subtlePillBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  subtlePillText: {
    fontSize: 13,
    fontWeight: "600",
  },
  stepsBox: {
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  stepsTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  stepLine: {
    fontSize: 13,
    lineHeight: 19,
  },
  feelCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  feelTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 17,
    fontWeight: "600",
  },
  feelBody: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  bigGoldOutlineBtn: {
    minHeight: 52,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1.4,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    marginTop: 4,
  },
  bigGoldOutlineText: {
    fontSize: 15,
    fontWeight: "700",
  },
  answerBlock: {
    gap: 10,
    paddingTop: 6,
  },
  answerPrompt: {
    fontSize: 14,
    fontWeight: "600",
  },
  yesNoRow: {
    flexDirection: "row",
    gap: 10,
  },
  yesNoBtn: {
    flex: 1,
    minHeight: NOON_TOUCH_TARGET,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  yesNoText: {
    fontSize: 14.5,
    fontWeight: "700",
  },
  yesReply: {
    fontSize: 13.5,
    fontWeight: "600",
    lineHeight: 19,
  },
  troubleStack: {
    gap: 10,
    paddingTop: 4,
  },
  troubleHeading: {
    fontSize: 13,
    fontWeight: "700",
  },
  causeCard: {
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  causeTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  causeBody: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  causeBtnRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 2,
  },
  outlineActionBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  outlineActionText: {
    fontSize: 13,
    fontWeight: "600",
  },
});
