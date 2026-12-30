/**
 * Noon 2.0 Phase 2 — Canonical Timer Sky, Halo/Arc Dash Math, Native Season Resolver,
 * B4 Swipe-Back State Machine, and TalkBack Formatter.
 *
 * Pure TypeScript mirror of `NoonSeasonEngine.kt` + `PhonePrayerAlarmScheduler.kt`
 * so every sky boundary, dash count, season date, and swipe transition is exhaustively
 * unit-tested without requiring an Android runtime.
 */
import type { AppLanguageId } from "./prayer-types";

export type TimerSkyId =
  | "syuruk"
  | "zohor"
  | "asar"
  | "maghrib_60"
  | "maghrib_30"
  | "maghrib_10"
  | "afterglow"
  | "dusk"
  | "isyak"
  | "night"
  | "night_late";

export type TimerSeasonPhase =
  | "everyday"
  | "pre_ramadan"
  | "pre_ramadan_eve"
  | "ramadan"
  | "ramadan_last_eve"
  | "malam_raya"
  | "raya";

export interface DayPrayerEpochs {
  /** Local YYYY-MM-DD */
  gregorianDate: string;
  /** Optional YYYY-MM-DD Hijri date (may be empty) */
  hijriDate?: string;
  imsakMs: number;
  fajrMs: number;
  sunriseMs: number;
  dhuhrMs: number;
  asrMs: number;
  maghribMs: number;
  ishaMs: number;
  /** Next day's Imsak (for after-Isyak night sky & Ramadan sahur) */
  nextImsakMs: number;
  /** Next day's Subuh (for 1/3 akhir & night_late outside Ramadan) */
  nextFajrMs: number;
}

export interface SkyDecision {
  sky: TimerSkyId;
  /** Center Y in dp for the 116dp expanded Cincin panel (from README.md). */
  centerYDp: number;
  /** True when the sun disc should be shown (daytime Syuruk -> Maghrib). */
  showSun: boolean;
  /** True when the real moon (or star if moon below horizon) should be shown. */
  showMoonOrStar: boolean;
  /** True during the first 10 minutes after Maghrib (`afterglow`). */
  isAfterglowWhole: boolean;
}

export interface InnerHaloState {
  dashes: 12;
  /** Dashes remaining including the running dash (1..12), or 0 when `whole` is true. */
  left: number;
  whole: boolean;
  /** Next non-wakeup dash transition timestamp in epoch ms (null if none before nextMs). */
  nextDashEpochMs: number | null;
}

export interface BundledCountryIslamicDates {
  ramadanStart: string | null;
  syawalStart: string | null;
}

export const BUNDLED_ISLAMIC_DATES_1448: Readonly<
  Record<string, BundledCountryIslamicDates>
> = {
  MY: { ramadanStart: "2027-02-08", syawalStart: "2027-03-10" },
  SG: { ramadanStart: "2027-02-08", syawalStart: "2027-03-10" },
  ID: { ramadanStart: "2027-02-08", syawalStart: "2027-03-10" },
  BN: { ramadanStart: null, syawalStart: "2027-03-10" },
};

export interface SeasonState {
  phase: TimerSeasonPhase;
  /** Whether the outer 30-dash halo / season arc should appear. */
  showOuterHalo: boolean;
  /** Number of dashes remaining including the running dash (1..30), or 0 if whole. */
  outerLeft: number;
  /** True on Raya (outer halo turns whole in gold). */
  outerWhole: boolean;
  /** True on Raya (`GOLD`), false during pre-Ramadan & Ramadan (`MINT`). */
  outerIsGold: boolean;
  /** True during Ramadan until a 30-day month is confirmed (splits dash 30 in two). */
  lastUnconfirmed: boolean;
  /** True during Ramadan (shows Berbuka instead of Maghrib, includes Imsak). */
  isRamadan: boolean;
  /** True during the last 90 min before Imsak in Ramadan (`X Ramadan · Sahur`). */
  isSahurWindow: boolean;
  /** 1..30 when in Ramadan, else null. */
  ramadanDay: number | null;
  /** 1..3 when in Raya, else null. */
  syawalDay: number | null;
  /** 1..30 when pre-Ramadan, else null. */
  daysToRamadan: number | null;
  /** Remaining days including today to Raya during Ramadan (`31 - ramadanDay`), else null. */
  daysToRaya: number | null;
  /** Localized expanded Cincin overline (or everyday "Solat seterusnya"). */
  expandedCincinLine: string;
  /** Localized expanded Sehari right-side season label (empty outside season). */
  expandedSehariLine: string;
  /** Localized short collapsed tag (empty outside season). */
  collapsedTag: string;
  /** Phase 4: True on Malam Raya (evening before 1 Syawal once confirmed). Zero Sahur/Berbuka/Imsak. */
  isMalamRaya: boolean;
  /** Phase 4: True during first 10 min after Maghrib in Ramadan ("Selamat berbuka"). */
  isBerbukaAfterglow: boolean;
  /** Phase 4: True on 17 Ramadan ("Nuzul Al-Quran" small caption). */
  isNuzulDay: boolean;
  /** Phase 4: 0..10 stars for last ten nights (starts after Maghrib on 20 Ramadan = 1 -> night 30 = 10). */
  lastTenStarCount: number;
  /** Phase 4: True on 1 Syawal before Syuruk ("Solat Aidilfitri pagi ini", no time). */
  isEidMorningBeforeSyuruk: boolean;
  /** Phase 4: True from 27 Ramadan through 1 Syawal (shows quiet Tarikh Raya button in timer). */
  showTarikhRayaButton: boolean;
  /** Phase 4: True from 7 days before Ramadan through Ramadan (offers 1-tap Sahur alert in Isyarat). */
  showSahurToggle: boolean;
  /** Phase 4: True only on Malam Raya & 1-3 Syawal nights in ms/id (plain sky in en/ar). */
  showPelita: boolean;
  /** Phase 4: True only on 1-3 Syawal daytime in ms/id (plain sky in en/ar). */
  showKetupat: boolean;
  /** Phase 4: Greeting shown for 1 minute after all 7 pelita are lit. */
  rayaClosingGreeting: string;
}

const TEN_MIN_MS = 10 * 60_000;
const TWENTY_MIN_MS = 20 * 60_000;
const FORTY_MIN_MS = 40 * 60_000;
const SIXTY_MIN_MS = 60 * 60_000;
const NINETY_MIN_MS = 90 * 60_000;
const DAY_MS = 24 * 3_600_000;

/**
 * Selects the exact timer sky from wall-clock `nowMs`.
 * Invariant: NEVER runs ahead of the time (no dawn before Subuh, no sunset before Maghrib).
 */
export function resolveTimerSky(
  nowMs: number,
  day: DayPrayerEpochs,
  isRamadan: boolean
): SkyDecision {
  // Before today's Subuh (late night carrying over from yesterday's Isyak)
  if (nowMs < day.fajrMs) {
    const dawnTarget = isRamadan ? day.imsakMs : day.fajrMs;
    const isLate = nowMs >= dawnTarget - NINETY_MIN_MS;
    return {
      sky: isLate ? "night_late" : "night",
      centerYDp: 44,
      showSun: false,
      showMoonOrStar: true,
      isAfterglowWhole: false,
    };
  }
  // Subuh -> Syuruk (no sun yet; halos only)
  if (nowMs < day.sunriseMs) {
    return {
      sky: "syuruk",
      centerYDp: 62,
      showSun: false,
      showMoonOrStar: false,
      isAfterglowWhole: false,
    };
  }
  // Syuruk -> Zohor
  if (nowMs < day.dhuhrMs) {
    return {
      sky: "zohor",
      centerYDp: 43,
      showSun: true,
      showMoonOrStar: false,
      isAfterglowWhole: false,
    };
  }
  // Zohor -> Asar
  if (nowMs < day.asrMs) {
    return {
      sky: "asar",
      centerYDp: 43,
      showSun: true,
      showMoonOrStar: false,
      isAfterglowWhole: false,
    };
  }
  // Asar -> Maghrib (3 progressive warm stages; sun stays up until exact Maghrib)
  if (nowMs < day.maghribMs) {
    const toMaghrib = day.maghribMs - nowMs;
    if (toMaghrib > SIXTY_MIN_MS) {
      return {
        sky: "maghrib_60",
        centerYDp: 47,
        showSun: true,
        showMoonOrStar: false,
        isAfterglowWhole: false,
      };
    }
    if (toMaghrib > TWENTY_MIN_MS) {
      return {
        sky: "maghrib_30",
        centerYDp: 56,
        showSun: true,
        showMoonOrStar: false,
        isAfterglowWhole: false,
      };
    }
    return {
      sky: "maghrib_10",
      centerYDp: 67,
      showSun: true,
      showMoonOrStar: false,
      isAfterglowWhole: false,
    };
  }
  // First 10 minutes after Maghrib: afterglow, no sun, inner halo stays whole
  if (nowMs < day.maghribMs + TEN_MIN_MS) {
    return {
      sky: "afterglow",
      centerYDp: 67,
      showSun: false,
      showMoonOrStar: false,
      isAfterglowWhole: true,
    };
  }
  // 10 to 40 minutes after Maghrib (clamped at Isyak if Isyak is closer)
  if (nowMs < Math.min(day.maghribMs + FORTY_MIN_MS, day.ishaMs)) {
    return {
      sky: "dusk",
      centerYDp: 44,
      showSun: false,
      showMoonOrStar: true,
      isAfterglowWhole: false,
    };
  }
  // Until Isyak
  if (nowMs < day.ishaMs) {
    return {
      sky: "isyak",
      centerYDp: 44,
      showSun: false,
      showMoonOrStar: true,
      isAfterglowWhole: false,
    };
  }
  // After Isyak until next day's Subuh/Imsak
  const nextDawnTarget = isRamadan ? day.nextImsakMs : day.nextFajrMs;
  const isLate = nowMs >= nextDawnTarget - NINETY_MIN_MS;
  return {
    sky: isLate ? "night_late" : "night",
    centerYDp: 44,
    showSun: false,
    showMoonOrStar: true,
    isAfterglowWhole: false,
  };
}

/**
 * Computes inner 12-dash prayer halo state and the next non-wakeup dash boundary.
 * When `isMaghribAfterglow` is true (first 10 min after Maghrib), the inner halo
 * stays whole (`left = 0, whole = true`), then starts cleanly from dash 1 at `Maghrib + 10 min`.
 */
export function resolveInnerHaloState(params: {
  nowMs: number;
  prevEventMs: number;
  nextEventMs: number;
  maghribMs?: number;
}): InnerHaloState {
  const { nowMs, prevEventMs, nextEventMs, maghribMs } = params;

  if (
    typeof maghribMs === "number" &&
    prevEventMs === maghribMs &&
    nowMs >= maghribMs &&
    nowMs < maghribMs + TEN_MIN_MS
  ) {
    return {
      dashes: 12,
      left: 0,
      whole: true,
      nextDashEpochMs: Math.min(maghribMs + TEN_MIN_MS, nextEventMs),
    };
  }

  const effectiveStart =
    typeof maghribMs === "number" &&
    prevEventMs === maghribMs &&
    nowMs >= maghribMs + TEN_MIN_MS &&
    maghribMs + TEN_MIN_MS < nextEventMs
      ? maghribMs + TEN_MIN_MS
      : prevEventMs;

  const span = Math.max(1, nextEventMs - effectiveStart);
  const progress = Math.max(0, Math.min(0.999999, (nowMs - effectiveStart) / span));
  const passed = Math.min(11, Math.max(0, Math.floor(progress * 12)));
  const left = 12 - passed; // 12 at start -> 1 on last running dash
  const nextBoundary = effectiveStart + Math.ceil(((passed + 1) * span) / 12);

  return {
    dashes: 12,
    left,
    whole: false,
    nextDashEpochMs: nextBoundary < nextEventMs ? nextBoundary : null,
  };
}

/**
 * Computes traditional Islamic last third of the night (`1/3 akhir`):
 * Maghrib + 2/3 × (next Subuh − Maghrib).
 * Verified against `S-Sahur.png`: Maghrib 19:34, Subuh 06:22 -> 02:46.
 */
export function computeLastThirdOfNightMs(
  maghribMs: number,
  nextFajrMs: number
): number {
  const nightSpan = Math.max(60_000, nextFajrMs - maghribMs);
  return Math.round(maghribMs + (nightSpan * 2) / 3);
}

function parseIsoDayUtcMs(iso: string): number | null {
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function parseHijriIso(raw?: string): { year: number; month: number; day: number } | null {
  if (!raw) return null;
  const m = raw.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 30) return null;
  return { year, month, day };
}

function hijriMonthDays(year: number, month: number): number {
  if (month % 2 === 1) return 30;
  if (month === 12) {
    const leap = [2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29];
    return leap.includes(((year % 30) + 30) % 30) ? 30 : 29;
  }
  return 29;
}

function shiftHijri(
  h: { year: number; month: number; day: number },
  delta: number
): { year: number; month: number; day: number } {
  let { year, month, day } = h;
  let rem = Math.trunc(delta);
  while (rem > 0) {
    const maxD = hijriMonthDays(year, month);
    if (day < maxD) day += 1;
    else {
      day = 1;
      if (month === 12) {
        month = 1;
        year += 1;
      } else month += 1;
    }
    rem -= 1;
  }
  while (rem < 0) {
    if (day > 1) day -= 1;
    else {
      if (month === 1) {
        month = 12;
        year -= 1;
      } else month -= 1;
      day = hijriMonthDays(year, month);
    }
    rem += 1;
  }
  return { year, month, day };
}

export function resolveSeasonState(params: {
  gregorianDate: string;
  hijriDate?: string;
  countryCode?: string;
  isAtOrAfterMaghrib: boolean;
  isSahurWindow: boolean;
  isBerbukaAfterglow?: boolean;
  isBeforeSyuruk?: boolean;
  isBeforeFajr?: boolean;
  hijriOffsetDays: number;
  rayaDateOffset?: -1 | 0 | 1;
  remoteDateOverride?: BundledCountryIslamicDates | null;
  isRayaConfirmedTomorrow?: boolean;
  hijriTransition: "maghrib" | "midnight";
  seasonalHaloEnabled: boolean;
  lang: AppLanguageId;
}): SeasonState {
  const {
    gregorianDate,
    hijriDate,
    countryCode,
    isAtOrAfterMaghrib,
    isSahurWindow,
    isBerbukaAfterglow = false,
    isBeforeSyuruk = false,
    isBeforeFajr = false,
    hijriOffsetDays,
    rayaDateOffset = 0,
    remoteDateOverride = null,
    isRayaConfirmedTomorrow = false,
    seasonalHaloEnabled,
    lang,
  } = params;

  const isMalayOrIndo = lang === "ms" || lang === "id";
  const closingGreeting = copyRayaAfterLamps(lang);

  const everyday = (): SeasonState => ({
    phase: "everyday",
    showOuterHalo: false,
    outerLeft: 0,
    outerWhole: false,
    outerIsGold: false,
    lastUnconfirmed: false,
    isRamadan: false,
    isSahurWindow: false,
    ramadanDay: null,
    syawalDay: null,
    daysToRamadan: null,
    daysToRaya: null,
    expandedCincinLine: copyEverydayOverline(lang),
    expandedSehariLine: "",
    collapsedTag: "",
    isMalamRaya: false,
    isBerbukaAfterglow: false,
    isNuzulDay: false,
    lastTenStarCount: 0,
    isEidMorningBeforeSyuruk: false,
    showTarikhRayaButton: false,
    showSahurToggle: false,
    showPelita: false,
    showKetupat: false,
    rayaClosingGreeting: closingGreeting,
  });

  const cc = (countryCode ?? "").trim().toUpperCase();
  const baseBundled = BUNDLED_ISLAMIC_DATES_1448[cc];
  const bundled: BundledCountryIslamicDates | undefined = remoteDateOverride
    ? {
        ramadanStart:
          remoteDateOverride.ramadanStart ?? baseBundled?.ramadanStart ?? null,
        syawalStart:
          remoteDateOverride.syawalStart ?? baseBundled?.syawalStart ?? null,
      }
    : baseBundled;
  const todayUtcMs = parseIsoDayUtcMs(gregorianDate);

  // Determine raw seasonal position (prioritize bundled/remote 1448 dates when in window, else schedule Hijri)
  let phase: TimerSeasonPhase = "everyday";
  let daysToRamadan: number | null = null;
  let ramadanDay: number | null = null;
  let syawalDay: number | null = null;
  let totalRamadanDays = 30;

  const offset = Math.max(-2, Math.min(2, Math.trunc(hijriOffsetDays)));
  const rayaShift = Math.max(-1, Math.min(1, Math.trunc(rayaDateOffset)));
  const rayaConfirmed =
    Boolean(isRayaConfirmedTomorrow) ||
    rayaShift !== 0 ||
    Boolean(remoteDateOverride?.syawalStart);

  let resolvedFromBundled = false;
  if (bundled && bundled.ramadanStart && bundled.syawalStart && todayUtcMs !== null) {
    const ramStartMs = parseIsoDayUtcMs(bundled.ramadanStart);
    const syawalStartMs = parseIsoDayUtcMs(bundled.syawalStart);
    if (ramStartMs !== null && syawalStartMs !== null) {
      const effRamStart = ramStartMs - offset * DAY_MS;
      // Tarikh Raya shifts Syawal start independently of Ramadan Day 1 (e.g. Muhammadiyah -1 day)
      const effSyawalStart = syawalStartMs - offset * DAY_MS + rayaShift * DAY_MS;
      const diffToRam = Math.round((effRamStart - todayUtcMs) / DAY_MS);
      const diffToSyawal = Math.round((effSyawalStart - todayUtcMs) / DAY_MS);
      totalRamadanDays = Math.max(
        29,
        Math.min(30, Math.round((effSyawalStart - effRamStart) / DAY_MS))
      );

      // Bundled dates cover 1448 season window (-40d before Ramadan through +10d after Syawal)
      if (diffToRam <= 40 && diffToSyawal >= -10) {
        resolvedFromBundled = true;
        if (diffToRam >= 1 && diffToRam <= 30) {
          if (diffToRam === 1 && isAtOrAfterMaghrib) {
            phase = "pre_ramadan_eve";
            daysToRamadan = 1;
          } else {
            phase = "pre_ramadan";
            daysToRamadan = diffToRam;
          }
        } else if (diffToRam <= 0 && diffToSyawal >= 1) {
          const rDay = Math.min(
            30,
            Math.max(1, Math.round((todayUtcMs - effRamStart) / DAY_MS) + 1)
          );
          if (diffToSyawal === 1 && isAtOrAfterMaghrib) {
            // B17: A lunar month never has 31 days — Day 30 after Maghrib is ALWAYS Malam Raya.
            // Only Day 29 after Maghrib waits for official announcement unless confirmed.
            phase = rayaConfirmed || rDay >= 30 ? "malam_raya" : "ramadan_last_eve";
            ramadanDay = rDay;
          } else if (rDay === 29 && isAtOrAfterMaghrib && !rayaConfirmed) {
            // 29 Ramadan after Maghrib: always wait for official announcement unless confirmed
            phase = "ramadan_last_eve";
            ramadanDay = 29;
          } else {
            phase = "ramadan";
            ramadanDay = rDay;
          }
        } else if (diffToSyawal <= 0 && diffToSyawal >= -2) {
          // 1..3 Syawal
          phase = "raya";
          syawalDay = 1 - diffToSyawal;
        }
      }
    }
  }

  if (!resolvedFromBundled) {
    const parsedHijri = parseHijriIso(hijriDate);
    if (parsedHijri) {
      // Phase 4 rule: Ramadan day comes from each day's Hijri date + user offset,
      // NOT from the Maghrib-shifted displayed Hijri date.
      const daytime = shiftHijri(parsedHijri, offset);
      if (daytime.month === 8 && daytime.day >= 29 && isAtOrAfterMaghrib) {
        phase = "pre_ramadan_eve";
        daysToRamadan = 1;
      } else if (daytime.month === 8) {
        const len = hijriMonthDays(daytime.year, 8);
        const dLeft = Math.max(1, Math.min(30, len - daytime.day + 1));
        phase = "pre_ramadan";
        daysToRamadan = dLeft;
      } else if (daytime.month === 7 && daytime.day === 30) {
        phase = "pre_ramadan";
        daysToRamadan = 30;
      } else if (daytime.month === 9) {
        const rDay = Math.min(30, Math.max(1, daytime.day));
        if (rDay === 29 && isAtOrAfterMaghrib) {
          phase = rayaConfirmed && rayaShift < 0 ? "malam_raya" : "ramadan_last_eve";
          ramadanDay = 29;
        } else if (rDay === 30 && isAtOrAfterMaghrib) {
          phase = "malam_raya";
          ramadanDay = 30;
        } else {
          phase = "ramadan";
          ramadanDay = rDay;
        }
      } else if (daytime.month === 10 && daytime.day >= 1 && daytime.day <= 3) {
        phase = "raya";
        syawalDay = daytime.day;
      }
    }
  }

  if (phase === "everyday") {
    return everyday();
  }

  const isMalamRaya = phase === "malam_raya";
  const isRamadan = phase === "ramadan" || phase === "ramadan_last_eve";
  const sahurActive = isRamadan && isSahurWindow;
  const showOuter = seasonalHaloEnabled;

  // Last 10 nights stars: 1 star on evening of 20 Ramadan (night 21) -> 10 stars on evening of 29 Ramadan (night 30)
  const computeLastTenStars = (rDay: number | null): number => {
    if (!showOuter || rDay === null) return 0;
    if (isAtOrAfterMaghrib && rDay >= 20 && rDay <= 29) {
      return rDay - 19; // day 20 eve -> 1, ..., day 29 eve -> 10
    }
    if (isBeforeFajr && rDay >= 21 && rDay <= 30) {
      return rDay - 20; // pre-dawn of day 21 -> 1, ..., pre-dawn of day 30 -> 10
    }
    return 0;
  };

  if (phase === "pre_ramadan" && daysToRamadan !== null) {
    return {
      phase,
      showOuterHalo: showOuter,
      outerLeft: Math.max(1, Math.min(30, daysToRamadan)),
      outerWhole: false,
      outerIsGold: false,
      lastUnconfirmed: false,
      isRamadan: false,
      isSahurWindow: false,
      ramadanDay: null,
      syawalDay: null,
      daysToRamadan,
      daysToRaya: null,
      expandedCincinLine: showOuter
        ? copyPreRamadanExpanded(lang, daysToRamadan)
        : copyEverydayOverline(lang),
      expandedSehariLine: showOuter ? copyPreRamadanSehari(lang, daysToRamadan) : "",
      collapsedTag: showOuter ? copyPreRamadanCollapsed(lang, daysToRamadan) : "",
      isMalamRaya: false,
      isBerbukaAfterglow: false,
      isNuzulDay: false,
      lastTenStarCount: 0,
      isEidMorningBeforeSyuruk: false,
      showTarikhRayaButton: false,
      showSahurToggle: daysToRamadan <= 7,
      showPelita: false,
      showKetupat: false,
      rayaClosingGreeting: closingGreeting,
    };
  }

  if (phase === "pre_ramadan_eve") {
    return {
      phase,
      showOuterHalo: showOuter,
      outerLeft: 1,
      outerWhole: false,
      outerIsGold: false,
      lastUnconfirmed: false,
      isRamadan: false,
      isSahurWindow: false,
      ramadanDay: null,
      syawalDay: null,
      daysToRamadan: 1,
      daysToRaya: null,
      expandedCincinLine: showOuter
        ? copyWaitingAnnouncement(lang)
        : copyEverydayOverline(lang),
      expandedSehariLine: showOuter ? copyWaitingAnnouncement(lang) : "",
      collapsedTag: showOuter ? copyWaitingCollapsed(lang) : "",
      isMalamRaya: false,
      isBerbukaAfterglow: false,
      isNuzulDay: false,
      lastTenStarCount: 0,
      isEidMorningBeforeSyuruk: false,
      showTarikhRayaButton: false,
      showSahurToggle: true,
      showPelita: false,
      showKetupat: false,
      rayaClosingGreeting: closingGreeting,
    };
  }

  if (phase === "malam_raya") {
    // From Malam Raya: zero Sahur, zero Berbuka, zero Imsak; outer halo whole gold; 7 pelita in ms/id
    return {
      phase: "malam_raya",
      showOuterHalo: showOuter,
      outerLeft: 0,
      outerWhole: true,
      outerIsGold: true,
      lastUnconfirmed: false,
      isRamadan: false,
      isSahurWindow: false,
      ramadanDay: null,
      syawalDay: 1,
      daysToRamadan: null,
      daysToRaya: null,
      expandedCincinLine: showOuter
        ? copyRayaCincin(lang)
        : copyEverydayOverline(lang),
      expandedSehariLine: showOuter ? copyRayaSehari(lang) : "",
      collapsedTag: showOuter ? copyRayaCincin(lang) : "",
      isMalamRaya: true,
      isBerbukaAfterglow: false,
      isNuzulDay: false,
      lastTenStarCount: 0,
      isEidMorningBeforeSyuruk: false,
      showTarikhRayaButton: true,
      showSahurToggle: false,
      showPelita: showOuter && isMalayOrIndo,
      showKetupat: false,
      rayaClosingGreeting: closingGreeting,
    };
  }

  if (phase === "ramadan_last_eve" && ramadanDay !== null) {
    const berbukaNow = isBerbukaAfterglow;
    return {
      phase,
      showOuterHalo: showOuter,
      outerLeft: 1,
      outerWhole: false,
      outerIsGold: false,
      lastUnconfirmed: true,
      isRamadan: true,
      isSahurWindow: false,
      ramadanDay,
      syawalDay: null,
      daysToRamadan: null,
      daysToRaya: 1,
      expandedCincinLine: showOuter
        ? berbukaNow
          ? copySelamatBerbuka(lang)
          : copyWaitingAnnouncement(lang)
        : copyEverydayOverline(lang),
      expandedSehariLine: showOuter
        ? berbukaNow
          ? copySelamatBerbuka(lang)
          : copyWaitingAnnouncement(lang)
        : "",
      collapsedTag: showOuter ? copyWaitingCollapsed(lang) : "",
      isMalamRaya: false,
      isBerbukaAfterglow: berbukaNow,
      isNuzulDay: false,
      lastTenStarCount: computeLastTenStars(ramadanDay),
      isEidMorningBeforeSyuruk: false,
      showTarikhRayaButton: true,
      showSahurToggle: true,
      showPelita: false,
      showKetupat: false,
      rayaClosingGreeting: closingGreeting,
    };
  }

  if (phase === "ramadan" && ramadanDay !== null) {
    const left = Math.max(1, Math.min(30, totalRamadanDays + 1 - ramadanDay));
    const isNuzul = ramadanDay === 17;
    const berbukaNow = isBerbukaAfterglow;
    const cincinLine = !showOuter
      ? copyEverydayOverline(lang)
      : berbukaNow
        ? copySelamatBerbuka(lang)
        : sahurActive
          ? copyRamadanSahur(lang, ramadanDay)
          : isNuzul
            ? copyNuzulExpanded(lang, ramadanDay)
            : copyRamadanExpanded(lang, ramadanDay, left);
    const sehariLine = !showOuter
      ? ""
      : berbukaNow
        ? copySelamatBerbuka(lang)
        : sahurActive
          ? copyRamadanSahur(lang, ramadanDay)
          : isNuzul
            ? copyNuzulSehari(lang, ramadanDay)
            : copyRamadanDayOnly(lang, ramadanDay);
    return {
      phase,
      showOuterHalo: showOuter,
      outerLeft: left,
      outerWhole: false,
      outerIsGold: false,
      lastUnconfirmed: !rayaConfirmed || totalRamadanDays === 30,
      isRamadan: true,
      isSahurWindow: sahurActive,
      ramadanDay,
      syawalDay: null,
      daysToRamadan: null,
      daysToRaya: left,
      expandedCincinLine: cincinLine,
      expandedSehariLine: sehariLine,
      collapsedTag: !showOuter
        ? ""
        : berbukaNow
          ? copySelamatBerbukaCollapsed(lang)
          : isNuzul
            ? copyNuzulCollapsed(lang)
            : copyRamadanCollapsed(lang, ramadanDay, left),
      isMalamRaya: false,
      isBerbukaAfterglow: berbukaNow,
      isNuzulDay: isNuzul,
      lastTenStarCount: computeLastTenStars(ramadanDay),
      isEidMorningBeforeSyuruk: false,
      showTarikhRayaButton: ramadanDay >= 27,
      showSahurToggle: true,
      showPelita: false,
      showKetupat: false,
      rayaClosingGreeting: closingGreeting,
    };
  }

  // Raya (1..3 Syawal)
  const sDay = syawalDay ?? 1;
  const isEidMorning = sDay === 1 && isBeforeSyuruk;
  const cincinRayaLine = !showOuter
    ? copyEverydayOverline(lang)
    : isEidMorning
      ? copyEidPrayerMorning(lang)
      : sDay === 1
        ? copyRayaCincin(lang)
        : copyRayaSehari(lang);
  const sehariRayaLine = !showOuter
    ? ""
    : isEidMorning
      ? copyEidPrayerMorning(lang)
      : copyRayaSehari(lang);
  return {
    phase: "raya",
    showOuterHalo: showOuter,
    outerLeft: 0,
    outerWhole: true,
    outerIsGold: true,
    lastUnconfirmed: false,
    isRamadan: false,
    isSahurWindow: false,
    ramadanDay: null,
    syawalDay: sDay,
    daysToRamadan: null,
    daysToRaya: null,
    expandedCincinLine: cincinRayaLine,
    expandedSehariLine: sehariRayaLine,
    collapsedTag: !showOuter
      ? ""
      : isEidMorning
        ? copyEidPrayerMorning(lang)
        : sDay === 1
          ? copyRayaCincin(lang)
          : copyRayaSehari(lang),
    isMalamRaya: false,
    isBerbukaAfterglow: false,
    isNuzulDay: false,
    lastTenStarCount: 0,
    isEidMorningBeforeSyuruk: isEidMorning,
    showTarikhRayaButton: sDay === 1,
    showSahurToggle: false,
    showPelita: showOuter && isMalayOrIndo,
    showKetupat: showOuter && isMalayOrIndo,
    rayaClosingGreeting: closingGreeting,
  };
}

/**
 * B4 swipe-back decision engine:
 * - Pinned OFF: stays dismissed until next prayer (`shouldRepost = false`).
 * - Pinned ON, 1st swipe in 10 min: silent repost in 2s (`showLetStayHidden = false`).
 * - Pinned ON, 2nd+ swipe within 10 min: repost in 2s with "Biar hilang" (`showLetStayHidden = true`).
 */
export function evaluatePinnedSwipeAction(params: {
  nowMs: number;
  pinned: boolean;
  recentSwipeTimestampsMs: readonly number[];
  windowMs?: number;
}): {
  shouldRepost: boolean;
  showLetStayHidden: boolean;
  updatedTimestampsMs: number[];
} {
  const windowMs = params.windowMs ?? 10 * 60_000;
  if (!params.pinned) {
    return {
      shouldRepost: false,
      showLetStayHidden: false,
      updatedTimestampsMs: [],
    };
  }
  const recent = params.recentSwipeTimestampsMs.filter(
    (t) => params.nowMs - t >= 0 && params.nowMs - t <= windowMs
  );
  const updated = [...recent, params.nowMs];
  return {
    shouldRepost: true,
    showLetStayHidden: updated.length >= 2,
    updatedTimestampsMs: updated,
  };
}

/**
 * Builds natural TalkBack spoken summary — never describes dashes or decorative rings.
 */
export function buildTimerTalkBackSummary(params: {
  prayerLabel: string;
  prayerDisplayTime: string;
  remainingMs: number;
  season: SeasonState;
  place: string;
  lang: AppLanguageId;
}): string {
  const { prayerLabel, prayerDisplayTime, remainingMs, season, place, lang } = params;
  const totalMin = Math.max(1, Math.round(remainingMs / 60_000));
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;

  let durationPhrase: string;
  if (lang === "ms") {
    durationPhrase =
      hrs > 0 && mins > 0
        ? `${hrs} jam ${mins} minit lagi`
        : hrs > 0
          ? `${hrs} jam lagi`
          : `${mins} minit lagi`;
  } else if (lang === "id") {
    durationPhrase =
      hrs > 0 && mins > 0
        ? `${hrs} jam ${mins} menit lagi`
        : hrs > 0
          ? `${hrs} jam lagi`
          : `${mins} menit lagi`;
  } else if (lang === "ar") {
    durationPhrase =
      hrs > 0 && mins > 0
        ? `بعد ${hrs} ساعة و${mins} دقيقة`
        : hrs > 0
          ? `بعد ${hrs} ساعة`
          : `بعد ${mins} دقيقة`;
  } else {
    const hWord = hrs === 1 ? "hour" : "hours";
    const mWord = mins === 1 ? "minute" : "minutes";
    durationPhrase =
      hrs > 0 && mins > 0
        ? `${hrs} ${hWord} ${mins} ${mWord} left`
        : hrs > 0
          ? `${hrs} ${hWord} left`
          : `${mins} ${mWord} left`;
  }

  const parts = [`${prayerLabel} ${prayerDisplayTime}, ${durationPhrase}.`];
  if (season.showOuterHalo && season.expandedCincinLine) {
    parts.push(`${season.expandedCincinLine}.`);
  }
  if (place.trim()) {
    parts.push(place.trim());
  }
  return parts.join(" ");
}

function copyEverydayOverline(lang: AppLanguageId): string {
  switch (lang) {
    case "ms":
      return "Solat seterusnya";
    case "id":
      return "Salat berikutnya";
    case "ar":
      return "الصلاة القادمة";
    default:
      return "Next prayer";
  }
}

function copyPreRamadanExpanded(lang: AppLanguageId, days: number): string {
  switch (lang) {
    case "ms":
      return `Ramadan dijangka ${days} hari lagi`;
    case "id":
      return `Ramadan diperkirakan ${days} hari lagi`;
    case "ar":
      return `يُتوقع رمضان بعد ${days} يوماً`;
    default:
      return `Ramadan expected in ${days} ${days === 1 ? "day" : "days"}`;
  }
}

function copyPreRamadanSehari(lang: AppLanguageId, days: number): string {
  switch (lang) {
    case "ms":
      return `Ramadan ± ${days} hari lagi`;
    case "id":
      return `Ramadan ± ${days} hari lagi`;
    case "ar":
      return `رمضان بعد ± ${days} يوماً`;
    default:
      return `Ramadan in about ${days}d`;
  }
}

function copyPreRamadanCollapsed(lang: AppLanguageId, days: number): string {
  switch (lang) {
    case "ms":
      return `${days} hari ke Ramadan`;
    case "id":
      return `${days} hari ke Ramadan`;
    case "ar":
      return `رمضان بعد ${days} ي`;
    default:
      return `${days}d to Ramadan`;
  }
}

function copyWaitingAnnouncement(lang: AppLanguageId): string {
  switch (lang) {
    case "ms":
      return "Menunggu pengumuman";
    case "id":
      return "Menunggu pengumuman";
    case "ar":
      return "بانتظار الإعلان";
    default:
      return "Waiting for the announcement";
  }
}

function copyWaitingCollapsed(lang: AppLanguageId): string {
  switch (lang) {
    case "ms":
      return "Menunggu";
    case "id":
      return "Menunggu";
    case "ar":
      return "في الانتظار";
    default:
      return "Waiting";
  }
}

function copyRamadanExpanded(
  lang: AppLanguageId,
  day: number,
  daysToRaya: number
): string {
  switch (lang) {
    case "ms":
      return `${day} Ramadan · ${daysToRaya} hari ke Raya`;
    case "id":
      return `${day} Ramadan · ${daysToRaya} hari ke Lebaran`;
    case "ar":
      return `${day} رمضان · ${daysToRaya} يوماً إلى العيد`;
    default:
      return `${day} Ramadan · ${daysToRaya} ${daysToRaya === 1 ? "day" : "days"} to Eid`;
  }
}

function copyRamadanSahur(lang: AppLanguageId, day: number): string {
  switch (lang) {
    case "ms":
      return `${day} Ramadan · Sahur`;
    case "id":
      return `${day} Ramadan · Sahur`;
    case "ar":
      return `${day} رمضان · السحور`;
    default:
      return `${day} Ramadan · Suhoor`;
  }
}

function copyRamadanDayOnly(lang: AppLanguageId, day: number): string {
  return lang === "ar" ? `${day} رمضان` : `${day} Ramadan`;
}

function copyRamadanCollapsed(
  lang: AppLanguageId,
  day: number,
  daysToRaya: number
): string {
  switch (lang) {
    case "ms":
      return `${day} Ram · ${daysToRaya} hari lagi`;
    case "id":
      return `${day} Ram · ${daysToRaya} hari lagi`;
    case "ar":
      return `${day} رمضان · باقي ${daysToRaya} ي`;
    default:
      return `${day} Ram · ${daysToRaya}d left`;
  }
}

function copySelamatBerbuka(lang: AppLanguageId): string {
  switch (lang) {
    case "ms":
      return "Selamat berbuka";
    case "id":
      return "Selamat berbuka";
    case "ar":
      return "إفطاراً هنيئاً";
    default:
      return "Have a peaceful iftar";
  }
}

function copySelamatBerbukaCollapsed(lang: AppLanguageId): string {
  switch (lang) {
    case "ms":
    case "id":
      return "Selamat berbuka";
    case "ar":
      return "إفطاراً هنيئاً";
    default:
      return "Peaceful iftar";
  }
}

function copyNuzulCollapsed(lang: AppLanguageId): string {
  switch (lang) {
    case "id":
      return "Nuzulul Qur'an";
    case "ar":
      return "نزول القرآن";
    default:
      return "Nuzul Al-Quran";
  }
}

function copyNuzulExpanded(lang: AppLanguageId, day: number): string {
  switch (lang) {
    case "id":
      return `${day} Ramadan · Nuzulul Qur'an`;
    case "ar":
      return `${day} رمضان · نزول القرآن`;
    default:
      return `${day} Ramadan · Nuzul Al-Quran`;
  }
}

function copyNuzulSehari(lang: AppLanguageId, day: number): string {
  switch (lang) {
    case "id":
      return `${day} Ram · Nuzulul Qur'an`;
    case "ar":
      return "نزول القرآن";
    default:
      return `${day} Ram · Nuzul Al-Quran`;
  }
}

function copyEidPrayerMorning(lang: AppLanguageId): string {
  switch (lang) {
    case "ms":
      return "Solat Aidilfitri pagi ini";
    case "id":
      return "Salat Idulfitri pagi ini";
    case "ar":
      return "صلاة العيد هذا الصباح";
    default:
      return "Eid prayer this morning";
  }
}

function copyRayaCincin(lang: AppLanguageId): string {
  switch (lang) {
    case "ms":
      return "Selamat Hari Raya Aidilfitri";
    case "id":
      return "Selamat Idulfitri";
    case "ar":
      return "عيد مبارك";
    default:
      return "Eid Mubarak";
  }
}

function copyRayaSehari(lang: AppLanguageId): string {
  switch (lang) {
    case "ms":
      return "Selamat Hari Raya";
    case "id":
      return "Selamat Idulfitri";
    case "ar":
      return "عيد مبارك";
    default:
      return "Eid Mubarak";
  }
}

function copyRayaAfterLamps(lang: AppLanguageId): string {
  switch (lang) {
    case "ms":
      return "Maaf zahir dan batin";
    case "id":
      return "Mohon maaf lahir dan batin";
    case "ar":
      return "كل عام وأنتم بخير";
    default:
      return "Wishing you peace this Eid";
  }
}
