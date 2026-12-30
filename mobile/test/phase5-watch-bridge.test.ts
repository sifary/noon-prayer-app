import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { createDefaultUserPreferences } from '../src/engine/prayerEngine';
import { toWatchPreferencesPayload } from '../src/services/wearSyncPayloads';

const REPO_ROOT = path.resolve(__dirname, '..', '..');

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

test('Phase 5 (C1, C4): Phone native sync pushes schedule to watch and suppresses watch bridge only when watch alerts are active', () => {
  const syncJobSrc = readRepoFile(
    'mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/NoonScheduleSyncJobService.kt',
  );
  assert.match(syncJobSrc, /NoonPhoneWearBridge/, 'Background sync must push updated schedule to watch');
  assert.match(syncJobSrc, /pushScheduleToWatchAsync/);

  const wearBridgeSrc = readRepoFile(
    'mobile/modules/noon-wear-sync/android/src/main/java/com/noon/mobile/wearsync/NoonPhoneWearBridge.kt',
  );
  assert.match(wearBridgeSrc, /\/noon\/watch\/status/);
  assert.match(wearBridgeSrc, /\/noon\/location/);
  assert.match(wearBridgeSrc, /isWatchHandlingPrayerAlerts/);
  assert.match(wearBridgeSrc, /adoptWatchConfirmedLocation/);

  const notifSrc = readRepoFile(
    'mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/NoonCountdownNotificationManager.kt',
  );
  assert.match(notifSrc, /setLocalOnly\(suppressWatchBridging\)/);
  assert.match(notifSrc, /setBridgeTag\("noon_prayer_alert"\)/);
});

test('Phase 5 (C2, C5, C9): Watch preferences payload carries phone language and does not force watch mute off', () => {
  const payload = toWatchPreferencesPayload({
    ...createDefaultUserPreferences(),
    appLanguage: 'ms',
    phoneHapticProfile: 'zenith_chime',
  });
  assert.equal(payload.appLanguage, 'ms');
  assert.equal(payload.hapticProfile, 'zenith_chime');
  assert.equal(payload.followPhoneHapticProfile, true);

  const dataStoreSrc = readRepoFile(
    'wear-os/app/src/main/java/com/noon/wear/data/NoonDataStore.kt',
  );
  assert.match(dataStoreSrc, /mergePhonePreferencesPreservingWatchOwnership/);
  assert.match(dataStoreSrc, /existingWatch\.masterHapticsEnabled/);
  assert.match(dataStoreSrc, /quickPreAlertsEnabled\s*=\s*existingWatch\.quickPreAlertsEnabled/);
  assert.match(dataStoreSrc, /quickPostAlertsEnabled\s*=\s*existingWatch\.quickPostAlertsEnabled/);
});

test('Phase 5 (C6, C7, C8, C10): Wear OS manifest, complications, Qibla, and Ambient mode meet all invariants', () => {
  const manifest = readRepoFile('wear-os/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /android\.permission\.INTERNET/);
  assert.match(manifest, /android\.permission\.ACCESS_COARSE_LOCATION/);
  assert.match(manifest, /android\.permission\.POST_NOTIFICATIONS/);
  assert.match(manifest, /android\.permission\.ACCESS_FINE_LOCATION"[\s\S]*tools:node="remove"/);
  assert.match(manifest, /android\.permission\.ACCESS_BACKGROUND_LOCATION"[\s\S]*tools:node="remove"/);
  assert.match(manifest, /android\.permission\.USE_EXACT_ALARM"[\s\S]*tools:node="remove"/);
  assert.match(manifest, /ACTION_MY_PACKAGE_REPLACED|MY_PACKAGE_REPLACED/);
  assert.match(manifest, /ACTION_MIDNIGHT_REFRESH/);

  // Both complications MUST use UPDATE_PERIOD_SECONDS = 0 (C6)
  const updatePeriods = manifest.match(/UPDATE_PERIOD_SECONDS"[\s\S]*?android:value="(\d+)"/g) ?? [];
  assert.equal(updatePeriods.length, 2);
  for (const period of updatePeriods) {
    assert.match(period, /android:value="0"/, `Expected UPDATE_PERIOD_SECONDS=0, got ${period}`);
  }

  // C7: WearQiblaScreen must NOT fall back to PNG01 when no location is synced
  const wearQiblaSrc = readRepoFile(
    'wear-os/app/src/main/java/com/noon/wear/qibla/WearQiblaScreen.kt',
  );
  assert.ok(!wearQiblaSrc.includes('it.code == "PNG01"'), 'WearQiblaScreen must never silently default to PNG01 (C7)');

  // C8 & C12: PrayerAlarmReceiver must not be exported to third-party watch apps,
  // and TEST_HAPTIC / DEBUG_SEED_SCHEDULE must check FLAG_DEBUGGABLE
  assert.match(
    manifest,
    /<receiver[\s\S]*?android:name="\.alarm\.PrayerAlarmReceiver"[\s\S]*?android:exported="false"/,
    'Wear OS PrayerAlarmReceiver must be android:exported="false" (C12)',
  );
  const receiverSrc = readRepoFile(
    'wear-os/app/src/main/java/com/noon/wear/alarm/PrayerAlarmReceiver.kt',
  );
  assert.match(receiverSrc, /ACTION_TEST_HAPTIC[\s\S]{0,200}isDebuggableBuild/);

  // C10: Real Always-On Ambient Mode (zero fake "Ambient Preview" toggle!)
  const mainSrc = readRepoFile('wear-os/app/src/main/java/com/noon/wear/MainActivity.kt');
  assert.ok(!mainSrc.includes('Ambient Preview'), 'Fake Ambient Preview switch must be removed (C10)');
  assert.match(mainSrc, /Display\.STATE_DOZE/);
});

test('Phase 9 Review (C4, C13, C14, #7, #8, #13): C4 wire keys + non-blocking main thread, backend TZ preserved, explicit watch toggle timestamp, complication fallback', () => {
  // C4: Watch and Phone JSON keys must match AND isWatchHandlingPrayerAlerts must NOT call Tasks.await()
  const phoneBridge = readRepoFile(
    'mobile/modules/noon-wear-sync/android/src/main/java/com/noon/mobile/wearsync/NoonPhoneWearBridge.kt',
  );
  assert.match(phoneBridge, /canPostWatchNotifications/);
  assert.match(phoneBridge, /watchAlertsEnabled/);
  assert.match(phoneBridge, /override fun onMessageReceived/);
  const fnStart = phoneBridge.indexOf('fun isWatchHandlingPrayerAlerts');
  const fnSlice = phoneBridge.slice(fnStart, fnStart + 900);
  assert.doesNotMatch(fnSlice, /Tasks\.await/, 'isWatchHandlingPrayerAlerts runs on main thread and must NEVER call Tasks.await()');

  // C13: WatchScheduleDownloader must preserve backend authoritative timezone when non-blank
  const downloader = readRepoFile(
    'wear-os/app/src/main/java/com/noon/wear/location/WatchScheduleDownloader.kt',
  );
  assert.match(
    downloader,
    /if\s*\(currentObj\.optString\("timezone",\s*""\)\.isBlank\(\)\)\s*\{\s*currentObj\.put\("timezone",\s*target\.timezone\)/,
  );

  // C14: Explicit phone watchAlertsEnabled toggle passes monotonic watchAlertsUpdatedAtMs
  const payload = toWatchPreferencesPayload({
    ...createDefaultUserPreferences(),
    watchAlertsEnabled: false,
    watchAlertsUpdatedAtMs: 1798500000000,
  });
  assert.equal((payload as unknown as Record<string, unknown>).watchAlertsUpdatedAtMs, 1798500000000);

  // #8: Both complication services must use fallbackData (not entries.firstOrNull()) as defaultComplicationData
  const circleComp = readRepoFile(
    'wear-os/app/src/main/java/com/noon/wear/complication/NoonComplicationService.kt',
  );
  const edgeComp = readRepoFile(
    'wear-os/app/src/main/java/com/noon/wear/complication/NoonEdgeComplicationService.kt',
  );
  assert.match(circleComp, /ComplicationDataTimeline\(fallbackData,\s*entries\)/);
  assert.match(edgeComp, /ComplicationDataTimeline\(fallbackData,\s*entries\)/);

  // #13: WearSyncListenerService must pass confirmedLocationMs when saving /noon/schedule
  const listener = readRepoFile(
    'wear-os/app/src/main/java/com/noon/wear/sync/WearSyncListenerService.kt',
  );
  assert.match(listener, /saveScheduleJson\([\s\S]{0,120}confirmedLocationMs/);
});
