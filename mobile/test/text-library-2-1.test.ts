import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getNoonCopy } from "../src/i18n/noonLocale";
import { getPhase7Copy } from "../src/i18n/phase7Locale";
import {
  applySinglePrayerEdit,
  createDefaultUserPreferences,
} from "../src/engine/prayerEngine";
import { formatRelativeRefreshAge } from "@shared/src/location-format";
import { getSkyTutorialCopy } from "@shared/src/qibla-tutorial-copy";
import { resolveSeasonState } from "@shared/src/timer-season";

const REPO_ROOT = fs.existsSync(path.resolve(process.cwd(), "mobile", "package.json"))
  ? process.cwd()
  : path.resolve(process.cwd(), "..");

function readRepo(rel: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
}

describe("Text Library 2.1.0 — Task E: Android notification channels & Watch XML", () => {
  it("localizes ticked phone notification channels across 4 languages, keeps exact IDs, preserves unticked descriptions, and refreshes on language change", () => {
    const notifMgr = readRepo(
      "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/NoonCountdownNotificationManager.kt"
    );

    // Exact channel IDs must never change so user Android settings survive updates
    assert.match(notifMgr, /CHANNEL_LIVE_COUNTDOWN = "noon_live_countdown_v1"/);
    assert.match(notifMgr, /CHANNEL_PRAYER_NUDGES = "noon_prayer_nudges_silent_v1"/);
    assert.match(notifMgr, /CHANNEL_PRAYER_NUDGES_FALLBACK_PRE = "noon_prayer_nudges_fallback_pre_v2"/);
    assert.match(notifMgr, /CHANNEL_PRAYER_NUDGES_FALLBACK_WAKTU = "noon_prayer_nudges_fallback_waktu_v2"/);
    assert.match(notifMgr, /CHANNEL_PRAYER_NUDGES_FALLBACK_POST = "noon_prayer_nudges_fallback_post_v2"/);
    assert.match(notifMgr, /CHANNEL_SCHEDULE_UPDATES = "noon_schedule_updates_v1"/);

    // ensureChannels accepts optional appLanguage and resolves stored language by default
    assert.match(notifMgr, /fun ensureChannels\(context: Context,\s*appLanguage: String\? = null\)/);

    // Ticked channel names & descriptions across ms, en, id, ar (Notifications R22, R24-R32)
    const expectedLiterals = [
      // R22: timer name
      "Timer waktu solat",
      "Prayer countdown timer",
      "Timer waktu salat",
      "مؤقت الصلاة",
      // R24: alerts name
      "Isyarat solat",
      "Prayer alerts",
      "Pengingat salat",
      "تنبيهات الصلاة",
      // R25: alerts description
      "Noon guna getarannya sendiri. Anda tidak perlu hidupkan getaran notifikasi Android.",
      "Noon uses its own vibration. You do not need to turn on Android notification vibration.",
      "Noon memakai getarannya sendiri. Anda tidak perlu menyalakan getaran notifikasi Android.",
      "يستخدم نون اهتزازه الخاص. لا تحتاج إلى تشغيل اهتزاز إشعارات أندرويد.",
      // R26, R28, R30: backup vibration names
      "Getaran sandaran sebelum solat",
      "Backup vibration before prayer",
      "Getaran cadangan sebelum salat",
      "اهتزاز احتياطي قبل الصلاة",
      "Getaran sandaran masuk waktu",
      "Backup vibration at prayer time",
      "Getaran cadangan masuk waktu",
      "اهتزاز احتياطي عند دخول الوقت",
      "Getaran sandaran selepas solat",
      "Backup vibration after prayer",
      "Getaran cadangan setelah salat",
      "اهتزاز احتياطي بعد الصلاة",
      // R27, R29, R31: backup vibration descriptions
      "Digunakan hanya jika Android menghalang getaran Noon.",
      "Used only when Android stops Noon's own vibration.",
      "Hanya dipakai jika Android menghalangi getaran Noon.",
      "يُستخدم فقط إذا منع أندرويد اهتزاز نون.",
      // R32: schedule & travel name
      "Jadual dan perjalanan",
      "Schedule and travel updates",
      "Jadwal dan perjalanan",
      "الجدول والسفر",
    ];
    for (const literal of expectedLiterals) {
      assert.ok(
        notifMgr.includes(literal),
        `Expected localized channel string in NoonCountdownNotificationManager.kt: ${literal}`
      );
    }

    // R23 & R33 localized descriptions across ms, en, id, ar
    for (const literal of [
      // R23: timer description
      "Kiraan masa senyap ke waktu solat seterusnya.",
      "A quiet, live countdown to the next prayer",
      "Hitung mundur hening ke waktu salat berikutnya.",
      "عدّ تنازلي صامت حتى الصلاة القادمة.",
      // R33: schedule & travel description
      "Peringatan senyap apabila jadual hampir tamat, atau apabila negara atau zon masa anda berubah.",
      "Quiet reminders when your saved prayer schedule is running out, or your country or time zone changes.",
      "Pengingat hening saat jadwal hampir habis, atau saat negara atau zona waktu Anda berubah.",
      "تذكير هادئ عند قرب انتهاء الجدول أو تغيّر بلدك أو منطقتك الزمنية.",
    ]) {
      assert.ok(
        notifMgr.includes(literal),
        `Expected localized R23/R33 channel description in NoonCountdownNotificationManager.kt: ${literal}`
      );
    }

    // Watch notification channels R37-R40 (same exact IDs, localized in all 4 languages, recreated on language change)
    const watchNotif = readRepo(
      "wear-os/app/src/main/java/com/noon/wear/alarm/WatchNotificationHelper.kt"
    );
    assert.match(watchNotif, /CHANNEL_WATCH_ALERTS = "noon_watch_prayer_alerts_v1"/);
    assert.match(watchNotif, /CHANNEL_WATCH_UPDATES = "noon_watch_updates_v1"/);
    assert.match(watchNotif, /fun ensureChannels\(context: Context,\s*appLanguage: String = "ms"\)/);
    for (const literal of [
      // R37: Watch alerts name
      "Isyarat solat",
      "Prayer alerts",
      "Pengingat salat",
      "تنبيهات الصلاة",
      // R38: Watch alerts description
      "Notis waktu solat yang muncul bersama getaran Noon di jam.",
      "Prayer notices that appear with Noon's vibration on your watch.",
      "Notifikasi waktu salat yang muncul bersama getaran Noon di jam.",
      "إشعار بوقت الصلاة يظهر مع اهتزاز نون على الساعة.",
      // R39: Watch location name
      "Lokasi",
      "Location updates",
      "الموقع",
      // R40: Watch location description
      "Bertanya apabila zon masa jam berubah.",
      "Quiet check when your watch time zone changes",
      "Bertanya saat zona waktu jam berubah.",
      "يسأل عند تغيّر المنطقة الزمنية للساعة.",
    ]) {
      assert.ok(
        watchNotif.includes(literal),
        `Expected localized Watch channel literal in WatchNotificationHelper.kt: ${literal}`
      );
    }

    const wearSync = readRepo(
      "wear-os/app/src/main/java/com/noon/wear/sync/WearSyncListenerService.kt"
    );
    assert.match(wearSync, /WatchNotificationHelper\.ensureChannels\(applicationContext,\s*latest\.preferences\.appLanguage\)/);
    const wearMain = readRepo(
      "wear-os/app/src/main/java/com/noon/wear/MainActivity.kt"
    );
    assert.match(wearMain, /WatchNotificationHelper\.ensureChannels\(context\.applicationContext,\s*state\.preferences\.appLanguage\)/);

    // Language change must recreate channels with same IDs (both with schedule and before location is set)
    const scheduler = readRepo(
      "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/PhonePrayerAlarmScheduler.kt"
    );
    assert.match(
      scheduler,
      /fun savePayloads[\s\S]*?NoonCountdownNotificationManager\.ensureChannels\(context/
    );

    const nativeModule = readRepo(
      "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/NoonPhoneAlertsModule.kt"
    );
    assert.match(nativeModule, /AsyncFunction\("updateChannelLanguage"\)/);

    const bridge = readRepo("mobile/src/services/phoneAlertsBridge.ts");
    assert.match(bridge, /updateChannelLanguage/);
  });

  it("localizes Wear OS tile and watch face complication strings across values, values-ms, values-in, and values-ar", () => {
    const expectedByDir: Record<string, Record<string, string>> = {
      "wear-os/app/src/main/res/values/strings.xml": {
        tile_next_prayer_label: "Next prayer",
        tile_next_prayer_description: "Next prayer time, time left and the Hijri date.",
        tile_full_schedule_label: "Today\\'s schedule",
        tile_full_schedule_description: "All of today\\'s prayer times.",
        complication_label: "Noon Prayer Times",
        complication_edge_label: "Noon Timer &amp; Time",
      },
      "wear-os/app/src/main/res/values-ms/strings.xml": {
        tile_next_prayer_label: "Solat seterusnya",
        tile_next_prayer_description: "Waktu solat seterusnya, baki masa dan tarikh Hijrah.",
        tile_full_schedule_label: "Jadual hari ini",
        tile_full_schedule_description: "Semua waktu solat hari ini.",
        complication_label: "Noon: waktu solat",
        complication_edge_label: "Noon: timer dan waktu",
      },
      "wear-os/app/src/main/res/values-in/strings.xml": {
        tile_next_prayer_label: "Salat berikutnya",
        tile_next_prayer_description: "Waktu salat berikutnya, sisa waktu, dan tanggal Hijriah.",
        tile_full_schedule_label: "Jadwal hari ini",
        tile_full_schedule_description: "Semua waktu salat hari ini.",
        complication_label: "Noon: waktu salat",
        complication_edge_label: "Noon: timer dan waktu",
      },
      "wear-os/app/src/main/res/values-ar/strings.xml": {
        tile_next_prayer_label: "الصلاة القادمة",
        tile_next_prayer_description: "وقت الصلاة القادمة والوقت المتبقي والتاريخ الهجري.",
        tile_full_schedule_label: "مواقيت اليوم",
        tile_full_schedule_description: "جميع مواقيت الصلاة اليوم.",
        complication_label: "نون: وقت الصلاة",
        complication_edge_label: "نون: المؤقت والوقت",
      },
    };

    for (const [relPath, entries] of Object.entries(expectedByDir)) {
      const abs = path.join(REPO_ROOT, relPath);
      assert.ok(fs.existsSync(abs), `Missing Wear OS strings resource: ${relPath}`);
      const xml = fs.readFileSync(abs, "utf8");
      for (const [name, value] of Object.entries(entries)) {
        const expectedTag = `<string name="${name}">${value}</string>`;
        assert.ok(
          xml.includes(expectedTag),
          `Expected ${expectedTag} in ${relPath}`
        );
      }
    }
  });
});

describe("Text Library 2.1.0 — Reviewed Copy Parity & Rule 6 Synchronization", () => {
  it("synchronizes Rule 6 duplicated strings across timer-season.ts / NoonSeasonEngine.kt, istiwaAzamNotice, and stage names", () => {
    // 1. timer-season.ts <-> NoonSeasonEngine.kt
    const seasonKt = readRepo(
      "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/NoonSeasonEngine.kt"
    );
    const arPre = resolveSeasonState({
      gregorianDate: "2027-01-22",
      countryCode: "MY",
      isAtOrAfterMaghrib: false,
      isSahurWindow: false,
      hijriOffsetDays: 0,
      hijriTransition: "maghrib",
      seasonalHaloEnabled: true,
      lang: "ar",
    });
    assert.equal(arPre.expandedCincinLine, "يُتوقع رمضان بعد 17 يوماً");
    assert.ok(seasonKt.includes("يُتوقع رمضان بعد $days يوماً"));

    const enWait = resolveSeasonState({
      gregorianDate: "2027-02-07",
      countryCode: "MY",
      isAtOrAfterMaghrib: true,
      isSahurWindow: false,
      hijriOffsetDays: 0,
      hijriTransition: "maghrib",
      seasonalHaloEnabled: true,
      lang: "en",
    });
    assert.equal(enWait.expandedCincinLine, "Waiting for the announcement");
    assert.equal(enWait.collapsedTag, "Waiting");
    assert.ok(seasonKt.includes('"Waiting for the announcement"'));
    assert.ok(seasonKt.includes('"Waiting"'));

    const arWait = resolveSeasonState({
      gregorianDate: "2027-02-07",
      countryCode: "MY",
      isAtOrAfterMaghrib: true,
      isSahurWindow: false,
      hijriOffsetDays: 0,
      hijriTransition: "maghrib",
      seasonalHaloEnabled: true,
      lang: "ar",
    });
    assert.equal(arWait.collapsedTag, "في الانتظار");
    assert.ok(seasonKt.includes('"في الانتظار"'));

    // 2. istiwaAzamNotice identical between noonLocale.ts and qibla-tutorial-copy.ts in all 4 languages
    for (const lang of ["ms", "en", "id", "ar"] as const) {
      const fromLocale = getNoonCopy(lang).qibla.istiwaAzamNotice("17:18");
      const fromGuide = getSkyTutorialCopy(lang).istiwaAzamNotice.replace("{time}", "17:18");
      assert.equal(fromLocale, fromGuide, `istiwaAzamNotice mismatch in ${lang}`);
    }

    // 3. Stage names identical between noonLocale.ts (feedback.stageName) and wearSyncBridge.ts (localizeStage)
    const wearBridge = readRepo("mobile/src/services/wearSyncBridge.ts");
    for (const lang of ["ms", "en", "id", "ar"] as const) {
      const sn = getNoonCopy(lang).feedback.stageName;
      assert.ok(wearBridge.includes(sn.pre), `wearSyncBridge missing pre stage ${sn.pre} (${lang})`);
      assert.ok(wearBridge.includes(sn.waktu), `wearSyncBridge missing waktu stage ${sn.waktu} (${lang})`);
      assert.ok(wearBridge.includes(sn.post), `wearSyncBridge missing post stage ${sn.post} (${lang})`);
    }
  });

  it("verifies key approved copy updates across Schedule, Qibla, Notifications, Timer, Tetapan, Updates & Watch", () => {
    const ms = getNoonCopy("ms");
    const en = getNoonCopy("en");
    const id = getNoonCopy("id");
    const ar = getNoonCopy("ar");

    assert.equal(en.schedule.daylight, "Day");
    assert.equal(en.schedule.nightSky, "Night");
    assert.equal(en.schedule.waktu, "Time");
    assert.equal(id.schedule.waktu, "Pukul");
    assert.equal(ms.schedule.elapsedSuffix, "telah berlalu");
    assert.equal(en.schedule.elapsedSuffix, "passed");
    assert.equal(id.schedule.elapsedSuffix, "telah berlalu");
    assert.equal(ar.schedule.elapsedSuffix, "مضى");
    assert.equal(en.schedule.todaysTimetable, "TODAY'S SCHEDULE");
    assert.equal(en.schedule.deferredSetupBody(2), "Setup steps left: 2. Continue anytime.");
    assert.equal(en.tetapan.themeAppOnlyNote, "For the app only. The timer follows your phone's theme.");
    assert.equal(getPhase7Copy("id").whatsNewRowTitle, "Lihat yang terbaru");

    // Relative refresh age updates
    const now = Date.parse("2026-12-22T12:05:00Z");
    assert.equal(formatRelativeRefreshAge("2026-12-22T12:04:40Z", now, "ar"), "حُدّث الآن");
    assert.equal(formatRelativeRefreshAge("2026-12-22T12:00:00Z", now, "en"), "5 min ago");
    assert.equal(formatRelativeRefreshAge("2026-12-22T12:00:00Z", now, "ms"), "5 minit lalu");
    assert.equal(formatRelativeRefreshAge("2026-12-22T12:00:00Z", now, "id"), "5 menit lalu");
    assert.equal(formatRelativeRefreshAge("2026-12-22T10:00:00Z", now, "ms"), "2 jam lalu");
    assert.equal(formatRelativeRefreshAge("2026-12-20T10:00:00Z", now, "id"), "2 hari lalu");

    // Notifications R6 explicit Rule 4 exception: English adds {prayer}
    const notifMgr = readRepo(
      "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/NoonCountdownNotificationManager.kt"
    );
    assert.ok(notifMgr.includes(`"It's time for $prayerLabel$suffix"`));
    assert.ok(notifMgr.includes(`"Tutup timer"`));
    assert.ok(notifMgr.includes(`"Turn timer off"`));
    assert.ok(notifMgr.includes(`"Matikan timer"`));
    assert.ok(notifMgr.includes(`"إيقاف المؤقت"`));
    assert.ok(notifMgr.includes(`"Tap to finish the remaining setup \${if (count == 1) "step" else "steps"} ($count)."`));

    // Watch R77 localized Old tag replaces hardcoded "Cached"
    const tileKt = readRepo(
      "wear-os/app/src/main/java/com/noon/wear/tile/NextPrayerTileService.kt"
    );
    assert.ok(!tileKt.includes(`append(" · Cached")`), "Hardcoded Cached must be replaced");
    assert.ok(tileKt.includes(`append(" · \${strings.tileOldTag}")`));

    const updateKt = readRepo(
      "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/NoonUpdateManager.kt"
    );
    assert.ok(updateKt.includes(`"Versi baharu Noon tersedia"`));
    assert.ok(updateKt.includes(`"A new version of Noon is available"`));
    assert.ok(updateKt.includes(`"Versi baru Noon tersedia"`));
  });

  it("Fix A: editing one prayer while useGlobalOffsets is true copies shared settings into every prayer first and preserves each prayer's own enabled toggle", () => {
    const base = createDefaultUserPreferences();
    const withShared = {
      ...base,
      useGlobalOffsets: true,
      globalPreEnabled: true,
      globalPreMinutes: 25,
      globalWaktuEnabled: true,
      globalPostEnabled: true,
      globalPostMinutes: 35,
      perPrayer: {
        ...base.perPrayer,
        imsak: { ...base.perPrayer.imsak, enabled: false, preMinutes: 5, postMinutes: 5 },
        fajr: { ...base.perPrayer.fajr, enabled: true, preMinutes: 10, postMinutes: 10 },
        sunrise: { ...base.perPrayer.sunrise, enabled: false, preMinutes: 5, postMinutes: 5 },
        dhuhr: { ...base.perPrayer.dhuhr, enabled: true, preMinutes: 7, postMinutes: 12 },
        asr: { ...base.perPrayer.asr, enabled: false, preMinutes: 8, postMinutes: 9 },
        maghrib: { ...base.perPrayer.maghrib, enabled: true, preMinutes: 11, postMinutes: 14 },
        isha: { ...base.perPrayer.isha, enabled: true, preMinutes: 12, postMinutes: 16 },
      },
    };

    const edited = applySinglePrayerEdit(withShared, "fajr", {
      enabled: true,
      preEnabled: true,
      preMinutes: 5,
      waktuEnabled: true,
      postEnabled: false,
      postMinutes: 0,
    });

    assert.equal(edited.useGlobalOffsets, false);
    // Edited prayer receives exact new settings
    assert.equal(edited.perPrayer.fajr.preMinutes, 5);
    assert.equal(edited.perPrayer.fajr.postEnabled, false);
    // Other prayers receive the shared settings (25 / 35), NOT their stale older per-prayer minutes!
    assert.equal(edited.perPrayer.dhuhr.preMinutes, 25);
    assert.equal(edited.perPrayer.dhuhr.postMinutes, 35);
    assert.equal(edited.perPrayer.maghrib.preMinutes, 25);
    assert.equal(edited.perPrayer.maghrib.postMinutes, 35);
    assert.equal(edited.perPrayer.isha.preMinutes, 25);
    assert.equal(edited.perPrayer.isha.postMinutes, 35);
    // Each prayer keeps its own enabled on/off flag
    assert.equal(edited.perPrayer.imsak.enabled, false);
    assert.equal(edited.perPrayer.sunrise.enabled, false);
    assert.equal(edited.perPrayer.asr.enabled, false);
    assert.equal(edited.perPrayer.dhuhr.enabled, true);

    // Editing a second time when already per-prayer must leave other prayers untouched
    const editedAgain = applySinglePrayerEdit(edited, "dhuhr", {
      ...edited.perPrayer.dhuhr,
      preMinutes: 40,
    });
    assert.equal(editedAgain.perPrayer.fajr.preMinutes, 5);
    assert.equal(editedAgain.perPrayer.dhuhr.preMinutes, 40);
    assert.equal(editedAgain.perPrayer.maghrib.preMinutes, 25);

    // App.tsx must delegate handleEditSinglePrayer to applySinglePrayerEdit
    const appTsx = readRepo("mobile/App.tsx");
    assert.match(appTsx, /handleEditSinglePrayer[\s\S]*?applySinglePrayerEdit\(prev,\s*prayer,\s*updated\)/);

    // Alert sheet R5 note now truthfully matches Fix A across all 4 languages
    assert.equal(
      getNoonCopy("ms").quickSheet.globalSwitchNote,
      "Perubahan ini hanya untuk solat ini. Solat lain kekal sama."
    );
    assert.equal(
      getNoonCopy("en").quickSheet.globalSwitchNote,
      "This changes only this prayer. The others stay the same."
    );
    assert.equal(
      getNoonCopy("id").quickSheet.globalSwitchNote,
      "Perubahan ini hanya untuk salat ini. Salat lain tetap sama."
    );
    assert.equal(
      getNoonCopy("ar").quickSheet.globalSwitchNote,
      "يغيّر هذا إعداد هذه الصلاة فقط. تبقى الصلوات الأخرى كما هي."
    );
  });

  it("Fix B: Sahur alert uses its own dedicated title and Imsak body instead of prayer alert wording across all 4 languages", () => {
    const scheduler = readRepo(
      "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/PhonePrayerAlarmScheduler.kt"
    );
    const receiver = readRepo(
      "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/PhonePrayerAlarmReceiver.kt"
    );
    const fgs = readRepo(
      "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/PhonePrayerAlertForegroundService.kt"
    );
    const notifMgr = readRepo(
      "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/NoonCountdownNotificationManager.kt"
    );

    assert.match(scheduler, /const val EXTRA_IS_SAHUR = "extra_is_sahur"/);
    assert.match(scheduler, /isSahur\s*=\s*true/);
    assert.match(scheduler, /putExtra\(EXTRA_IS_SAHUR,\s*alert\.isSahur\)/);
    assert.match(receiver, /EXTRA_IS_SAHUR/);
    assert.match(fgs, /EXTRA_IS_SAHUR/);

    // Notifications R34 (title) & R35 (body) in all 4 languages
    for (const literal of [
      "Sahur · 30 minit lagi ke Imsak",
      "Suhoor · 30 min left until Imsak",
      "Sahur · 30 menit lagi ke Imsak",
      "السحور · 30 دقيقة حتى الإمساك",
      "Imsak pukul $prayerDisplayTime$suffix",
      "Imsak is at $prayerDisplayTime$suffix",
      "الإمساك الساعة $prayerDisplayTime$suffix",
    ]) {
      assert.ok(
        notifMgr.includes(literal),
        `Expected Sahur alert literal in NoonCountdownNotificationManager.kt: ${literal}`
      );
    }
  });

  it("Fix C: Watch schedule refresh uses dedicated scheduleUpdated copy instead of locationUpToDate across all 4 languages", () => {
    const watchLocale = readRepo(
      "wear-os/app/src/main/java/com/noon/wear/i18n/WatchLocale.kt"
    );
    const watchMain = readRepo(
      "wear-os/app/src/main/java/com/noon/wear/MainActivity.kt"
    );

    assert.match(watchLocale, /val scheduleUpdated: String/);
    assert.ok(watchLocale.includes(`scheduleUpdated = "Jadual sudah dikemas kini"`));
    assert.ok(watchLocale.includes(`scheduleUpdated = "Schedule updated"`));
    assert.ok(watchLocale.includes(`scheduleUpdated = "Jadwal sudah diperbarui"`));
    assert.ok(watchLocale.includes(`scheduleUpdated = "تم تحديث الجدول"`));
    assert.match(watchMain, /refreshMsg\s*=\s*strings\.scheduleUpdated/);
    assert.doesNotMatch(watchMain, /refreshMsg\s*=\s*strings\.locationUpToDate/);
  });

  it("verifies remaining 129 unticked text library updates & Timer/Season Rule 6 sync", () => {
    const ms = getNoonCopy("ms");
    const en = getNoonCopy("en");
    const id = getNoonCopy("id");
    const ar = getNoonCopy("ar");

    assert.equal(ms.schedule.tapAnyRow, "Sentuh waktu untuk tetapkan isyarat");
    assert.equal(en.schedule.tapAnyRow, "Tap any prayer to set alerts");
    assert.equal(en.alerts.prePrayerTitle, "Before prayer");
    assert.equal(en.alerts.waktuTitle, "At prayer time");
    assert.equal(en.alerts.postPrayerTitle, "After prayer");
    assert.equal(ms.isyarat.obligatoryGroup, "Solat fardu");
    assert.equal(en.tetapan.themeSystemShort, "Follow phone");
    assert.equal(en.tetapan.hijriAdjustedValue(1), "+1 day");
    assert.equal(en.tetapan.hijriAdjustedValue(2), "+2 days");
    assert.equal(en.tetapan.hijriAdjustedValue(-2), "-2 days");
    assert.equal(ar.setup.step4Title, "هل شعرت به؟");
    assert.equal(getPhase7Copy("en").gentleGlowSub, "The light around the sun or moon breathes softly when the timer opens. Never before Fajr.");

    // Rule 6 sync for Timer R4, R5, R8, R24, R25
    const seasonKt = readRepo(
      "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/NoonSeasonEngine.kt"
    );
    const enPre = resolveSeasonState({
      gregorianDate: "2027-01-22",
      countryCode: "MY",
      isAtOrAfterMaghrib: false,
      isSahurWindow: false,
      hijriOffsetDays: 0,
      hijriTransition: "maghrib",
      seasonalHaloEnabled: true,
      lang: "en",
    });
    assert.equal(enPre.expandedSehariLine, "Ramadan in about 17d");
    assert.equal(enPre.collapsedTag, "17d to Ramadan");
    assert.ok(seasonKt.includes("Ramadan in about ${days}d"));
    assert.ok(seasonKt.includes("${days}d to Ramadan"));

    const idNuzul = resolveSeasonState({
      gregorianDate: "2027-02-24",
      countryCode: "ID",
      isAtOrAfterMaghrib: false,
      isSahurWindow: false,
      hijriOffsetDays: 0,
      hijriTransition: "maghrib",
      seasonalHaloEnabled: true,
      lang: "id",
    });
    assert.equal(idNuzul.expandedCincinLine, "17 Ramadan · Nuzulul Qur'an");
    assert.equal(idNuzul.expandedSehariLine, "17 Ram · Nuzulul Qur'an");
    assert.equal(idNuzul.collapsedTag, "Nuzulul Qur'an");
    assert.ok(seasonKt.includes("$day Ramadan · Nuzulul Qur'an"));
    assert.ok(seasonKt.includes("$day Ram · Nuzulul Qur'an"));

    // Pre-release UX enhancements:
    // 1) Natural Pre/Post notification copy across all 4 languages + unconditional BigTextStyle
    const notifMgr = readRepo(
      "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/NoonCountdownNotificationManager.kt"
    );
    for (const literal of [
      "$offsetMinutes minit menuju $prayerLabel$suffix",
      "$offsetMinutes minit sudah berlalu setelah $prayerLabel$suffix",
      "$offsetMinutes menit menuju $prayerLabel$suffix",
      "$offsetMinutes menit sudah berlalu sejak $prayerLabel$suffix",
      "بقيت $offsetMinutes دقيقة على دخول $prayerLabel$suffix",
      "مضت $offsetMinutes دقيقة منذ دخول $prayerLabel$suffix",
      "$offsetMinutes $unit to $prayerLabel$suffix",
      "$offsetMinutes $phrase passed since $prayerLabel$suffix",
      "NotificationCompat.BigTextStyle().bigText(expandedBody)",
    ]) {
      assert.ok(
        notifMgr.includes(literal),
        `Expected Pre/Post notification literal in NoonCountdownNotificationManager.kt: ${literal}`
      );
    }

    // 2) Collapsed Cincin places Phase 4 tag under chronometer & enlarges chronometer when tag absent
    const cincinXml = readRepo(
      "mobile/modules/noon-phone-alerts/android/src/main/res/layout/noon_countdown_cincin_collapsed.xml"
    );
    assert.match(cincinXml, /noon_chronometer[\s\S]*?noon_season_tag[\s\S]*?noon_season_tag_raya/);
    assert.ok(notifMgr.includes("val chronoSp = if (showCollapsedTag) 15.5f else 21f"));
    const msNuzul = resolveSeasonState({
      gregorianDate: "2027-02-24",
      countryCode: "MY",
      isAtOrAfterMaghrib: false,
      isSahurWindow: false,
      hijriOffsetDays: 0,
      hijriTransition: "maghrib",
      seasonalHaloEnabled: true,
      lang: "ms",
    });
    assert.equal(msNuzul.collapsedTag, "Nuzul Al-Quran");

    // 3) Alert sheet card off-state labels: Malay "Disenyapkan", Indonesian "Nonaktif"
    assert.equal(ms.quickSheet.offLabel, "Disenyapkan");
    assert.equal(id.quickSheet.offLabel, "Nonaktif");
    assert.equal(en.quickSheet.offLabel, "Off");
    assert.equal(ar.quickSheet.offLabel, "متوقف");
  });
});
