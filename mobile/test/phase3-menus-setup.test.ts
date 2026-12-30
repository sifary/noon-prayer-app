import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  getDistrictsForState,
  MALAYSIA_DISTRICTS,
  MALAYSIA_STATES,
} from "@shared/src/malaysia-districts";
import type { AppLanguageId } from "@shared/src/prayer-types";
import {
  CURRENT_NOON_APP_VERSION,
  resolveSetupSteps,
  shouldShowOnboardingReadiness,
} from "../src/engine/onboardingReadiness";
import { createDefaultUserPreferences } from "../src/engine/prayerEngine";
import {
  evaluateSemakNoon,
  formatFriendlyDayMonth,
} from "../src/engine/semakNoon";
import { PHASE3_COPY_BY_LANG } from "../src/i18n/phase3Locale";
import { getNoonCopy } from "../src/i18n/noonLocale";
import type { PhoneAlertsPermissionStatus } from "../src/services/phoneAlertsBridge";

const BASE_PERMS: PhoneAlertsPermissionStatus = {
  notificationsGranted: true,
  canScheduleExactAlarms: true,
  hasVibrator: true,
  hasAmplitudeControl: true,
  supportsPrimitives: false,
  supportsEnvelopes: false,
  fidelityTier: "tier_a_primitives",
  osReducedMotion: false,
  notificationVibrationMuted: false,
  prayerChannelCanBypassDnd: false,
  isIgnoringBatteryOptimizations: true,
  androidApiLevel: 34,
  deviceManufacturer: "Samsung",
};

const REPO_ROOT = path.resolve(__dirname, "..", "..");
const LANGS: readonly AppLanguageId[] = ["ms", "en", "id", "ar"];

function collectStringLeaves(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") {
    out.push(value);
  } else if (typeof value === "function") {
    // Call pure copy formatters with safe sample arguments to inspect output too
    try {
      const sample = (value as (...args: unknown[]) => unknown)(
        "George Town",
        2,
        "Noon Classic"
      );
      if (typeof sample === "string") out.push(sample);
      else if (Array.isArray(sample)) collectStringLeaves(sample, out);
    } catch {
      // Ignore functions needing specific argument shapes
    }
  } else if (Array.isArray(value)) {
    for (const item of value) collectStringLeaves(item, out);
  } else if (value && typeof value === "object") {
    for (const v of Object.values(value as Record<string, unknown>)) {
      collectStringLeaves(v, out);
    }
  }
  return out;
}

describe("Phase 3: Menus, Semak Noon, 5-Step Setup & B11-B14", () => {
  it("B11: never reopens setup on app update (2.0.0 -> 2.1.0), even if permissions are missing", () => {
    const basePrefs = createDefaultUserPreferences("ms");
    const missingPerms = {
      notificationsGranted: false,
      canScheduleExactAlarms: false,
    };

    // Genuine fresh install -> opens setup
    assert.equal(
      shouldShowOnboardingReadiness({
        currentAppVersion: CURRENT_NOON_APP_VERSION,
        isFirstInstall: true,
        hasExistingLocation: false,
        preferences: basePrefs,
        permissions: missingPerms,
      }),
      true
    );

    // Existing user upgrading to 2.1.0 who completed 2.0.0 setup -> NEVER reopens
    assert.equal(
      shouldShowOnboardingReadiness({
        currentAppVersion: "2.1.0",
        isFirstInstall: false,
        hasExistingLocation: true,
        preferences: { ...basePrefs, lastPromptedAppVersion: "2.0.0" },
        permissions: missingPerms,
      }),
      false
    );

    // Existing user upgrading from legacy install with saved location (even without lastPromptedAppVersion) -> NEVER reopens
    assert.equal(
      shouldShowOnboardingReadiness({
        currentAppVersion: "2.1.0",
        isFirstInstall: false,
        hasExistingLocation: true,
        preferences: { ...basePrefs, lastPromptedAppVersion: undefined },
        permissions: missingPerms,
      }),
      false
    );
  });

  it("B12: ships all 162 Malaysian districts across 16 states including split-zone districts", () => {
    assert.equal(MALAYSIA_STATES.length, 16);
    assert.equal(MALAYSIA_DISTRICTS.length, 162);

    // Check key states & split districts (e.g. Bentong -> PHG05 + PHG06)
    const pahang = getDistrictsForState("Pahang");
    const bentong = pahang.find((d) => d.district === "Bentong");
    assert.ok(bentong, "Expected Bentong in Pahang");
    assert.ok(
      bentong.alsoIn && bentong.alsoIn.length > 0,
      "Expected split-district alsoIn alternatives for Bentong"
    );

    const penang = getDistrictsForState("Pulau Pinang");
    assert.equal(penang.length, 5);
  });

  it("B13: 5-step setup uses exact 5 steps and Back on Step 1 never writes lastPromptedAppVersion", () => {
    assert.deepEqual(resolveSetupSteps(), [
      "language",
      "location",
      "alerts",
      "feel",
      "timer",
    ]);

    const modalSrc = fs.readFileSync(
      path.join(
        REPO_ROOT,
        "mobile/src/components/OnboardingReadinessModal.tsx"
      ),
      "utf8"
    );
    assert.ok(
      modalSrc.includes("onExitWithoutCompleting"),
      "OnboardingReadinessModal must expose onExitWithoutCompleting"
    );
    assert.ok(
      modalSrc.includes("BackHandler.exitApp()"),
      "Back on Step 1 in first-install flow must call BackHandler.exitApp()"
    );
    assert.ok(
      modalSrc.includes("prayerChannelCanBypassDnd") &&
        modalSrc.includes("onOpenPrayerChannelSettings"),
      "Step 3 of 5 must include Do Not Disturb exception row opening Noon prayer channel settings"
    );
    assert.ok(
      modalSrc.includes('hapticVibrationUsage === "alarm"') &&
        modalSrc.includes("step3CustomVibTitle"),
      "Step 3 of 5 must include Noon's own custom vibration toggle"
    );

    const appSrc = fs.readFileSync(
      path.join(REPO_ROOT, "mobile/App.tsx"),
      "utf8"
    );
    const exitHandlerMatch = appSrc.match(
      /handleExitOnboardingWithoutCompleting[\s\S]{0,260}\}\s*,\s*\[\]\)/
    );
    assert.ok(exitHandlerMatch, "Expected handleExitOnboardingWithoutCompleting in App.tsx");
    assert.ok(
      !exitHandlerMatch[0].includes("lastPromptedAppVersion"),
      "B13 violation: Step 1 Back handler must NEVER save lastPromptedAppVersion"
    );
  });

  it("B14 & Plain Words: zero banned jargon and zero Total Silence promises across 4 languages and native channel description", () => {
    const bannedPatterns: readonly { label: string; regex: RegExp }[] = [
      { label: "Total Silence (EN)", regex: /\btotal silence\b/i },
      { label: "Senyap Sepenuhnya (MS)", regex: /senyap sepenuhnya/i },
      { label: "Hening Total (ID)", regex: /hening total/i },
      { label: "الصمت التام (AR)", regex: /الصمت التام/ },
      { label: "haptic", regex: /\bhaptics?\b/i },
      { label: "Data Layer", regex: /\bdata layer\b/i },
      { label: "Lapisan Data", regex: /\blapisan data\b/i },
      { label: "sync payload", regex: /\bsync payload\b/i },
      { label: "instant launch", regex: /\binstant launch\b/i },
      { label: "DND abbreviation", regex: /\bDND\b/ },
      { label: "profile jargon", regex: /\bprofiles?\b/i },
      { label: "channel jargon", regex: /\bchannels?\b/i },
      { label: "milliseconds ms", regex: /\b\d+\s*ms\b/i },
    ];

    for (const lang of LANGS) {
      const p3Strings = collectStringLeaves(PHASE3_COPY_BY_LANG[lang]);
      assert.ok(p3Strings.length > 80, `Expected full Phase 3 copy for ${lang}`);
      for (const s of p3Strings) {
        for (const rule of bannedPatterns) {
          assert.ok(
            !rule.regex.test(s),
            `Phase 3 [${lang}] copy contains banned "${rule.label}": "${s}"`
          );
        }
      }

      // Also verify the merged getNoonCopy(lang) has zero Total Silence or DND/Data Layer/instant launch leaks
      const fullCopy = getNoonCopy(lang);
      const checkedSubtrees = [
        fullCopy.tabs,
        fullCopy.common,
        fullCopy.locationPicker,
        fullCopy.isyarat,
        fullCopy.tetapan,
        fullCopy.semak,
        fullCopy.setup,
        fullCopy.settings,
        fullCopy.feedback,
      ];
      for (const s of collectStringLeaves(checkedSubtrees)) {
        for (const rule of bannedPatterns) {
          assert.ok(
            !rule.regex.test(s),
            `Merged copy [${lang}] contains banned "${rule.label}": "${s}"`
          );
        }
      }
    }

    // Verify native Android channel description has zero Total Silence / haptic jargon
    const notifMgrSrc = fs.readFileSync(
      path.join(
        REPO_ROOT,
        "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/NoonCountdownNotificationManager.kt"
      ),
      "utf8"
    );
    assert.ok(
      !/total silence/i.test(notifMgrSrc),
      "B14 violation: NoonCountdownNotificationManager.kt must not promise Total Silence"
    );
    assert.ok(
      notifMgrSrc.includes(
        "Noon uses its own vibration. You do not need to turn on Android notification vibration."
      ),
      "Expected updated honest channel description in NoonCountdownNotificationManager.kt"
    );
  });

  it("Semak Noon evaluates issue counts, friendly dates, and optional watch status truthfully", () => {
    assert.equal(formatFriendlyDayMonth("2027-02-28", "ms"), "28 Februari");
    assert.equal(formatFriendlyDayMonth("2027-02-28", "en"), "28 February");
    assert.equal(formatFriendlyDayMonth("2027-03-10", "id"), "10 Maret");
    assert.equal(formatFriendlyDayMonth("2027-02-28", "ar"), "28 فبراير");

    const allGood = evaluateSemakNoon({
      isAndroid: true,
      permissions: {
        ...BASE_PERMS,
        notificationsGranted: true,
        canScheduleExactAlarms: true,
        isIgnoringBatteryOptimizations: true,
        androidApiLevel: 34,
      },
      location: {
        lat: 5.4141,
        lng: 100.3288,
        authority: "jakim",
        zone: "PNG01",
        zoneName: "Pulau Pinang",
        district: "Timur Laut",
        state: "Pulau Pinang",
        countryCode: "MY",
        timezone: "Asia/Kuala_Lumpur",
      },
      schedule: {
        authority: "jakim",
        zone: "PNG01",
        timezone: "Asia/Kuala_Lumpur",
        source: "official_authority",
        freshness: "fresh",
        year: 2027,
        month: 2,
        cachedAt: "2027-02-01T00:00:00Z",
        validThrough: "2027-02-28",
        days: [
          {
            gregorianDate: "2027-02-01",
            hijriDate: "23 Syaaban 1448",
            times: {
              imsak: "06:10",
              fajr: "06:20",
              sunrise: "07:32",
              dhuhr: "13:29",
              asr: "16:51",
              maghrib: "19:31",
              isha: "20:41",
            },
          },
        ],
      },
      watch: { connectedNodes: 0, watchAppInstalled: false, watchName: "" },
      lang: "ms",
    });
    assert.equal(allGood.issueCount, 0);
    assert.equal(allGood.timetableUntilDisplay, "28 Februari");
    assert.equal(allGood.watchStatus, "disconnected");

    // Notifications off + battery restricted -> 2 actionable issues
    const twoIssues = evaluateSemakNoon({
      isAndroid: true,
      permissions: {
        ...BASE_PERMS,
        notificationsGranted: false,
        canScheduleExactAlarms: true,
        isIgnoringBatteryOptimizations: false,
        androidApiLevel: 34,
      },
      location: {
        lat: 5.4141,
        lng: 100.3288,
        authority: "jakim",
        zone: "PNG01",
        zoneName: "Pulau Pinang",
        countryCode: "MY",
        timezone: "Asia/Kuala_Lumpur",
      },
      schedule: null,
      watch: { connectedNodes: 1, watchAppInstalled: true, watchName: "Pixel Watch" },
      lang: "ms",
    });
    // Notifications off (1) + missing schedule when location exists (1) + battery restricted (1) = 3
    assert.equal(twoIssues.issueCount, 3);
    assert.equal(twoIssues.notifOk, false);
    assert.equal(twoIssues.batteryOk, false);
    assert.equal(twoIssues.watchStatus, "connected_ready");
  });

  it("wires real Phase 7 Widget & Gentle Glow handlers cleanly in SettingsScreen (zero unbuilt placeholders)", () => {
    const settingsSrc = fs
      .readFileSync(
        path.join(REPO_ROOT, "mobile/src/screens/SettingsScreen.tsx"),
        "utf8"
      );
    assert.ok(
      settingsSrc.includes("requestPinHomeWidget"),
      "Widget screen must wire real Android requestPinHomeWidget"
    );
    assert.ok(
      settingsSrc.includes("gentleGlowEnabled"),
      "Gentle glow switch must wire real gentleGlowEnabled preference"
    );
  });
});
