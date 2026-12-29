import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  computeLunarPosition,
  evaluateMoonUsability,
  isMoonQiblaUsable,
  MOON_MAX_ALTITUDE_DEG,
  MOON_MIN_ALTITUDE_DEG,
  MOON_MIN_LIT_FRACTION,
} from '../../shared/src/lunar-position';
import { computeQiblaGeodesy, computeSolarPosition } from '../../shared/src/qibla-math';
import { getSkyTutorialCopy } from '../../shared/src/qibla-tutorial-copy';
import type { AppLanguageId } from '../../shared/src/prayer-types';

const REPO_ROOT = path.resolve(__dirname, '..', '..');

function angularDiff(a: number, b: number): number {
  let d = Math.abs(a - b) % 360;
  if (d > 180) d = 360 - d;
  return d;
}

test('Phase 6: computeLunarPosition matches all 40 PyEphem rows in moon-test-values.json within tolerance', () => {
  const raw = fs.readFileSync(
    path.join(REPO_ROOT, 'design/noon-2/data/moon-test-values.json'),
    'utf8',
  );
  const fixture = JSON.parse(raw) as {
    tolerance: {
      azimuthDeg: number;
      altitudeDeg: number;
      litFraction: number;
      brightSideDeg: number;
    };
    rows: Array<{
      place: string;
      lat: number;
      lng: number;
      qiblaDeg: number;
      utc: string;
      azimuthDeg: number;
      altitudeDeg: number;
      litFraction: number;
      brightSideDeg: number;
      moonToQiblaOffsetDeg: number;
    }>;
  };

  assert.equal(fixture.rows.length, 40);
  const tol = fixture.tolerance;

  for (const row of fixture.rows) {
    const res = computeLunarPosition(row.lat, row.lng, new Date(row.utc), row.qiblaDeg);
    assert.ok(
      Math.abs(res.altitudeDeg - row.altitudeDeg) <= tol.altitudeDeg,
      `${row.place} ${row.utc}: alt got ${res.altitudeDeg}, expected ${row.altitudeDeg}`,
    );
    if (row.altitudeDeg >= -80 && row.altitudeDeg <= 80) {
      assert.ok(
        angularDiff(res.azimuthDeg, row.azimuthDeg) <= tol.azimuthDeg,
        `${row.place} ${row.utc}: az got ${res.azimuthDeg}, expected ${row.azimuthDeg}`,
      );
      assert.ok(
        angularDiff(res.moonToQiblaOffsetDeg, row.moonToQiblaOffsetDeg) <= tol.azimuthDeg + 0.1,
        `${row.place} ${row.utc}: offset got ${res.moonToQiblaOffsetDeg}, expected ${row.moonToQiblaOffsetDeg}`,
      );
    }
    assert.ok(
      Math.abs(res.litFraction - row.litFraction) <= tol.litFraction,
      `${row.place} ${row.utc}: lit got ${res.litFraction}, expected ${row.litFraction}`,
    );
    if (row.litFraction >= 0.02 && row.litFraction <= 0.98) {
      assert.ok(
        angularDiff(res.brightSideDeg, row.brightSideDeg) <= tol.brightSideDeg,
        `${row.place} ${row.utc}: brightSide got ${res.brightSideDeg}, expected ${row.brightSideDeg}`,
      );
    }
  }
});

test('Phase 6: Moon usability enforces 10°..75° altitude, >= 3% lit, and finds next useful time', () => {
  assert.equal(MOON_MIN_ALTITUDE_DEG, 10);
  assert.equal(MOON_MAX_ALTITUDE_DEG, 75);
  assert.equal(MOON_MIN_LIT_FRACTION, 0.03);

  // George Town 2027-02-14T12:30Z -> alt ~63.8°, lit ~52.4% -> usable!
  const usable = computeLunarPosition(5.4141, 100.3288, new Date('2027-02-14T12:30:00Z'), 291.5);
  assert.equal(usable.availability, 'usable');
  assert.equal(isMoonQiblaUsable(usable), true);

  // Too low + thin: George Town 2027-03-09T11:45Z -> alt 5.8°, lit 1.4% -> unusable (too_thin)
  const thinEval = evaluateMoonUsability(
    5.4141,
    100.3288,
    new Date('2027-03-09T11:45:00Z'),
    291.5,
    'Asia/Kuala_Lumpur',
  );
  assert.equal(thinEval.usable, false);
  assert.equal(thinEval.reason, 'too_thin');

  // Below horizon: George Town 2028-07-26T19:14Z -> alt -58.4° -> unusable with next useful time
  const belowEval = evaluateMoonUsability(
    5.4141,
    100.3288,
    new Date('2028-07-26T19:14:00Z'),
    291.5,
    'Asia/Kuala_Lumpur',
  );
  assert.equal(belowEval.usable, false);
  assert.ok(belowEval.reason === 'below_horizon' || belowEval.reason === 'set');
  assert.ok(belowEval.nextUsefulTimeLabel && /^\d{2}:\d{2}$/.test(belowEval.nextUsefulTimeLabel));

  // Boundary checks on synthetic LunarPositionResult
  assert.equal(
    isMoonQiblaUsable({
      azimuthDeg: 200,
      altitudeDeg: 9.9,
      litFraction: 0.5,
      brightSideDeg: 180,
      moonToQiblaOffsetDeg: 90,
      availability: 'too_low',
    }),
    false,
  );
  assert.equal(
    isMoonQiblaUsable({
      azimuthDeg: 200,
      altitudeDeg: 75.1,
      litFraction: 0.5,
      brightSideDeg: 180,
      moonToQiblaOffsetDeg: 90,
      availability: 'overhead',
    }),
    false,
  );
  assert.equal(
    isMoonQiblaUsable({
      azimuthDeg: 200,
      altitudeDeg: 40,
      litFraction: 0.029,
      brightSideDeg: 180,
      moonToQiblaOffsetDeg: 90,
      availability: 'usable',
    }),
    false,
  );
  assert.equal(
    isMoonQiblaUsable({
      azimuthDeg: 200,
      altitudeDeg: 10.0,
      litFraction: 0.03,
      brightSideDeg: 180,
      moonToQiblaOffsetDeg: 90,
      availability: 'usable',
    }),
    true,
  );
});

test('Phase 6: Sun and shadow math unchanged, 4-language tutorial copy & eye-safety preserved, and Watch B8/C11 verified', () => {
  // Sun & shadow geodesy sanity check for George Town
  const geo = computeQiblaGeodesy(5.4141, 100.3288);
  assert.ok(Math.abs(geo.bearingDeg - 291.5) < 0.3);
  const afternoonSun = computeSolarPosition(
    5.4141,
    100.3288,
    new Date('2027-02-14T09:00:00Z'), // 17:00 MYT
    geo.bearingDeg,
    'Asia/Kuala_Lumpur',
  );
  assert.equal(afternoonSun.isUsable, true);
  assert.ok(afternoonSun.elevationDeg > 20 && afternoonSun.elevationDeg < 50);

  // 4-language tutorial copy + safety line against staring at sun
  const langs: AppLanguageId[] = ['ms', 'en', 'id', 'ar'];
  for (const lang of langs) {
    const c = getSkyTutorialCopy(lang);
    assert.ok(c.skyTabLabel.length > 0);
    assert.equal(c.sun.steps.length, 3);
    assert.equal(c.shadow.steps.length, 3);
    assert.equal(c.moon.steps.length, 3);
    assert.ok(c.moon.tip.length > 10);
  }
  assert.match(getSkyTutorialCopy('ms').sun.steps[1], /Jangan tenung matahari/i);
  assert.match(getSkyTutorialCopy('en').sun.steps[1], /Don't stare at the sun/i);
  assert.match(getSkyTutorialCopy('id').sun.steps[1], /Jangan menatap matahari/i);
  assert.match(getSkyTutorialCopy('ar').sun.steps[1], /لا تحدّق في الشمس/);

  // Tutorial modal uses react-native-svg + Animated, supports reduced motion (step 3 still), RTL & TalkBack
  const tutSrc = fs.readFileSync(
    path.join(REPO_ROOT, 'mobile/src/components/QiblatTutorialModal.tsx'),
    'utf8',
  );
  assert.match(tutSrc, /react-native-svg/);
  assert.match(tutSrc, /isReduceMotionEnabled/);
  assert.match(tutSrc, /setStep\(3\)/);
  assert.match(tutSrc, /flexDirection:\s*"row-reverse"/);
  assert.match(tutSrc, /accessibilityLabel/);

  // Watch B8 fix: FOP passes alreadyTrueNorth = true, raw sensors pass false
  const wearCompSrc = fs.readFileSync(
    path.join(REPO_ROOT, 'wear-os/app/src/main/java/com/noon/wear/qibla/WearCompassRepository.kt'),
    'utf8',
  );
  assert.match(wearCompSrc, /alreadyTrueNorth\s*=\s*true/);
  assert.match(wearCompSrc, /alreadyTrueNorth\s*=\s*false/);

  // Watch C11 fix: Moon mode + 5-tier ladder + magnetic strap rescue overlay
  const wearQiblaSrc = fs.readFileSync(
    path.join(REPO_ROOT, 'wear-os/app/src/main/java/com/noon/wear/qibla/WearQiblaScreen.kt'),
    'utf8',
  );
  assert.match(wearQiblaSrc, /WearLunarPosition\.computeLunarPosition/);
  assert.match(wearQiblaSrc, /MagneticStrapRescueOverlay/);
  assert.match(wearQiblaSrc, /OLD_LOCATION_THRESHOLD_MS/);
});
