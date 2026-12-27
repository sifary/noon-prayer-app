import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import type { AppLanguageId } from '../../shared/src/prayer-types';
import { createDefaultUserPreferences } from '../src/engine/prayerEngine';
import { getPhase7Copy, PHASE7_COPY } from '../src/i18n/phase7Locale';

const REPO_ROOT = path.resolve(__dirname, '..', '..');

function readRepo(rel: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
}

test('Phase 7: Wide (Sehari) & Small (Cincin) Home Screen Widgets meet always-fresh & timer-off invariants', () => {
  const manifest = readRepo(
    'mobile/modules/noon-phone-alerts/android/src/main/AndroidManifest.xml',
  );
  assert.match(manifest, /NoonWideWidgetProvider/);
  assert.match(manifest, /NoonSmallWidgetProvider/);
  assert.match(manifest, /NoonUpdateCheckJobService/);

  const wideInfo = readRepo(
    'mobile/modules/noon-phone-alerts/android/src/main/res/xml/noon_widget_wide_info.xml',
  );
  const smallInfo = readRepo(
    'mobile/modules/noon-phone-alerts/android/src/main/res/xml/noon_widget_small_info.xml',
  );
  assert.match(wideInfo, /updatePeriodMillis="0"/);
  assert.match(smallInfo, /updatePeriodMillis="0"/);
  assert.match(wideInfo, /widgetCategory="home_screen\|keyguard"/);
  assert.match(smallInfo, /widgetCategory="home_screen\|keyguard"/);

  const wideLayout = readRepo(
    'mobile/modules/noon-phone-alerts/android/src/main/res/layout/noon_widget_wide.xml',
  );
  const smallLayout = readRepo(
    'mobile/modules/noon-phone-alerts/android/src/main/res/layout/noon_widget_small.xml',
  );
  assert.match(wideLayout, /<Chronometer/);
  assert.match(smallLayout, /<Chronometer/);
  assert.match(wideLayout, /Kemas kini jadual/);
  assert.match(smallLayout, /Kemas kini jadual/);

  const providersSrc = readRepo(
    'mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/NoonWidgetProviders.kt',
  );
  assert.match(providersSrc, /requestPinAppWidget/);
  assert.match(providersSrc, /updateWidgetsAsExpired/);
  // B19 regression: Small widget reads live launcher cell dimensions so Cincin halos stay circular
  assert.match(providersSrc, /OPTION_APPWIDGET_MIN_WIDTH/);
  assert.match(providersSrc, /OPTION_APPWIDGET_MAX_HEIGHT/);

  const schedulerSrc = readRepo(
    'mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/PhonePrayerAlarmScheduler.kt',
  );
  assert.match(schedulerSrc, /hasActiveWidgets/);
  assert.match(schedulerSrc, /!prefs\.liveCountdownEnabled && !hasWidgets/);
  assert.match(schedulerSrc, /NoonWidgetUpdater\.updateWidgetsWithData/);
  assert.match(schedulerSrc, /NoonWidgetUpdater\.updateWidgetsAsExpired/);

  // Both Tetapan and Semak Noon offer requestPinHomeWidget
  const settingsSrc = readRepo('mobile/src/screens/SettingsScreen.tsx');
  const semakSrc = readRepo('mobile/src/components/SemakNoonView.tsx');
  assert.match(settingsSrc, /requestPinHomeWidget/);
  assert.match(semakSrc, /requestPinHomeWidget/);
});

test('Phase 7: Gentle Glow (Cahaya lembut) uses oneshot 3-breath animation and is blocked before Subuh & under Reduce Motion', () => {
  const defaults = createDefaultUserPreferences('ms');
  assert.equal(defaults.gentleGlowEnabled, true);

  const sunAnim = readRepo(
    'mobile/modules/noon-phone-alerts/android/src/main/res/drawable/noon_gentle_glow_sun_anim.xml',
  );
  const moonAnim = readRepo(
    'mobile/modules/noon-phone-alerts/android/src/main/res/drawable/noon_gentle_glow_moon_anim.xml',
  );
  assert.match(sunAnim, /android:oneshot="true"/);
  assert.match(moonAnim, /android:oneshot="true"/);

  const schedulerSrc = readRepo(
    'mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/PhonePrayerAlarmScheduler.kt',
  );
  assert.match(schedulerSrc, /!isBeforeFajr/);
  assert.match(schedulerSrc, /isReducedMotionEnabled/);
  assert.match(schedulerSrc, /nextInstant\.prayerKey != "fajr"/);
  assert.match(schedulerSrc, /nextInstant\.prayerKey != "imsak"/);
});

test('Phase 7: Google Play In-App Updates, quiet-window guards, twinkling notice & 4-language What\'s New card', () => {
  const gradle = readRepo('mobile/modules/noon-phone-alerts/android/build.gradle');
  assert.match(gradle, /com\.google\.android\.play:app-update-ktx:2\.1\.0/);

  const updateMgr = readRepo(
    'mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/NoonUpdateManager.kt',
  );
  assert.match(updateMgr, /AppUpdateManagerFactory/);
  assert.match(updateMgr, /UpdateAvailability\.UPDATE_AVAILABLE/);
  assert.match(updateMgr, /CHANNEL_APP_UPDATES/);
  assert.match(updateMgr, /enableVibration\(false\)/);
  assert.match(updateMgr, /PRAYER_QUIET_BUFFER_MS = 30L \* 60_000L/);
  assert.match(updateMgr, /if \(nowMs < sunriseMs \|\| nowMs >= ishaMs\) return false/);
  assert.match(updateMgr, /KEY_LAST_NOTIFIED_VER_CODE/);

  const twinkleAnim = readRepo(
    'mobile/modules/noon-phone-alerts/android/src/main/res/drawable/noon_twinkle_anim.xml',
  );
  assert.match(twinkleAnim, /android:oneshot="true"/);

  // Release plugin carries Phase 4 reflection review check too
  const releasePlugin = readRepo('mobile/plugins/withNoonAndroidRelease.js');
  assert.match(releasePlugin, /verifyReflectionsReviewedForRelease/);

  // 4-language Phase 7 copy parity & zero banned jargon
  const langs: AppLanguageId[] = ['ms', 'en', 'id', 'ar'];
  for (const lang of langs) {
    const c = getPhase7Copy(lang);
    assert.ok(PHASE7_COPY[lang]);
    assert.equal(c.whatsNewSlides.length, 3);
    assert.ok(c.gentleGlowTitle.length > 0);
    assert.ok(c.widgetRowTitle.length > 0);
    const flat = JSON.stringify(c);
    assert.ok(!/\bhaptics?\b/i.test(flat), `No haptic jargon in ${lang} Phase 7 copy`);
    assert.ok(!/\bDND\b/.test(flat), `No DND abbreviation in ${lang} Phase 7 copy`);
  }
});
