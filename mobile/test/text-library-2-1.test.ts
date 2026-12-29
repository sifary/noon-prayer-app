import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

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

    // Unticked R23 & R33 descriptions MUST remain unchanged
    assert.ok(
      notifMgr.includes("Quiet live ticking countdown to the next prayer time"),
      "Unticked R23 timer channel description must remain unchanged"
    );
    assert.ok(
      notifMgr.includes(
        "Quiet reminders when your 30-day offline prayer schedule is expiring or your travel timezone/country changes"
      ),
      "Unticked R33 schedule channel description must remain unchanged"
    );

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
