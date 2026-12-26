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
  hijriOffsetDays: number;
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
    hijriOffsetDays,
    hijriTransition,
    seasonalHaloEnabled,
    lang,
  } = params;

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
  });

  const cc = (countryCode ?? "").trim().toUpperCase();
  const bundled = BUNDLED_ISLAMIC_DATES_1448[cc];
  const todayUtcMs = parseIsoDayUtcMs(gregorianDate);

  // Determine raw seasonal position (prioritize bundled 1448 dates when in window, else schedule Hijri)
  let phase: TimerSeasonPhase = "everyday";
  let daysToRamadan: number | null = null;
  let ramadanDay: number | null = null;
  let syawalDay: number | null = null;

  const offset = Math.max(-2, Math.min(2, Math.trunc(hijriOffsetDays)));

  let resolvedFromBundled = false;
  if (bundled && bundled.ramadanStart && bundled.syawalStart && todayUtcMs !== null) {
    const ramStartMs = parseIsoDayUtcMs(bundled.ramadanStart);
    const syawalStartMs = parseIsoDayUtcMs(bundled.syawalStart);
    if (ramStartMs !== null && syawalStartMs !== null) {
      const effRamStart = ramStartMs - offset * DAY_MS;
      const effSyawalStart = syawalStartMs - offset * DAY_MS;
      const diffToRam = Math.round((effRamStart - todayUtcMs) / DAY_MS);
      const diffToSyawal = Math.round((effSyawalStart - todayUtcMs) / DAY_MS);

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
          const rDay = Math.round((todayUtcMs - effRamStart) / DAY_MS) + 1;
          if (diffToSyawal === 1 && isAtOrAfterMaghrib) {
            // Eve of Raya / 29-30 Ramadan evening awaiting confirmation
            phase = "ramadan_last_eve";
            ramadanDay = Math.min(30, Math.max(1, rDay));
          } else {
            phase = "ramadan";
            ramadanDay = Math.min(30, Math.max(1, rDay));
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
      const maghribShift = hijriTransition === "maghrib" && isAtOrAfterMaghrib ? 1 : 0;
      const eff = shiftHijri(parsedHijri, offset + maghribShift);
      // Note: On 29 Syaaban evening before 1 Ramadan, raw daytime date is month 8 day 29
      const daytime = shiftHijri(parsedHijri, offset);
      if (daytime.month === 8 && daytime.day >= 29 && isAtOrAfterMaghrib) {
        phase = "pre_ramadan_eve";
        daysToRamadan = 1;
      } else if (eff.month === 8) {
        const len = hijriMonthDays(eff.year, 8);
        const dLeft = Math.max(1, Math.min(30, len - eff.day + 1));
        phase = "pre_ramadan";
        daysToRamadan = dLeft;
      } else if (eff.month === 7 && eff.day === 30) {
        phase = "pre_ramadan";
        daysToRamadan = 30;
      } else if (daytime.month === 9 && daytime.day === 29 && isAtOrAfterMaghrib) {
        phase = "ramadan_last_eve";
        ramadanDay = 29;
      } else if (eff.month === 9) {
        phase = "ramadan";
        ramadanDay = Math.min(30, Math.max(1, eff.day));
      } else if (eff.month === 10 && eff.day >= 1 && eff.day <= 3) {
        phase = "raya";
        syawalDay = eff.day;
      }
    }
  }

  if (phase === "everyday") {
    return everyday();
  }

  const isRamadan = phase === "ramadan" || phase === "ramadan_last_eve";
  const sahurActive = isRamadan && isSahurWindow;

  // When the user switches Halo Ramadan dan Raya OFF, keep everyday single halo
  // while still honoring Ramadan Imsak/Berbuka timetable semantics only if wanted —
  // spec: "It has its own switch, Halo Ramadan dan Raya, on by default."
  const showOuter = seasonalHaloEnabled;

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
    };
  }

  if (phase === "ramadan_last_eve" && ramadanDay !== null) {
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
        ? copyWaitingAnnouncement(lang)
        : copyEverydayOverline(lang),
      expandedSehariLine: showOuter ? copyWaitingAnnouncement(lang) : "",
      collapsedTag: showOuter ? copyWaitingCollapsed(lang) : "",
    };
  }

  if (phase === "ramadan" && ramadanDay !== null) {
    const left = Math.max(1, Math.min(30, 31 - ramadanDay));
    return {
      phase,
      showOuterHalo: showOuter,
      outerLeft: left,
      outerWhole: false,
      outerIsGold: false,
      lastUnconfirmed: true,
      isRamadan: true,
      isSahurWindow: sahurActive,
      ramadanDay,
      syawalDay: null,
      daysToRamadan: null,
      daysToRaya: left,
      expandedCincinLine: showOuter
        ? sahurActive
          ? copyRamadanSahur(lang, ramadanDay)
          : copyRamadanExpanded(lang, ramadanDay, left)
        : copyEverydayOverline(lang),
      expandedSehariLine: showOuter
        ? sahurActive
          ? copyRamadanSahur(lang, ramadanDay)
          : copyRamadanDayOnly(lang, ramadanDay)
        : "",
      collapsedTag: showOuter ? copyRamadanDayOnly(lang, ramadanDay) : "",
    };
  }

  // Raya (1..3 Syawal)
  const sDay = syawalDay ?? 1;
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
    expandedCincinLine: showOuter
      ? copyRayaCincin(lang)
      : copyEverydayOverline(lang),
    expandedSehariLine: showOuter ? copyRayaSehari(lang) : "",
    collapsedTag: showOuter ? copyRayaCollapsed(lang, sDay) : "",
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
      return `رمضان متوقع بعد ${days} يوماً`;
    default:
      return `Ramadan expected in ${days} ${days === 1 ? "day" : "days"}`;
  }
}

function copyPreRamadanSehari(lang: AppLanguageId, days: number): string {
  switch (lang) {
    case "ms":
      return `Ramadan dijangka ${days} hari`;
    case "id":
      return `Ramadan perkiraan ${days} hari`;
    case "ar":
      return `رمضان متوقع ${days} ي`;
    default:
      return `Ramadan expected ${days}d`;
  }
}

function copyPreRamadanCollapsed(lang: AppLanguageId, days: number): string {
  switch (lang) {
    case "ms":
      return `${days} hari lagi`;
    case "id":
      return `${days} hari lagi`;
    case "ar":
      return `بعد ${days} ي`;
    default:
      return `${days}d left`;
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
      return "Awaiting announcement";
  }
}

function copyWaitingCollapsed(lang: AppLanguageId): string {
  switch (lang) {
    case "ms":
      return "Menunggu";
    case "id":
      return "Menunggu";
    case "ar":
      return "بانتظار";
    default:
      return "Awaiting";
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
      return `${day} رمضان · ${daysToRaya} يوماً للعيد`;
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

function copyRayaCincin(lang: AppLanguageId): string {
  switch (lang) {
    case "ms":
      return "Selamat Hari Raya Aidilfitri";
    case "id":
      return "Selamat Hari Raya Idulfitri";
    case "ar":
      return "عيد فطر مبارك";
    default:
      return "Eid Mubarak";
  }
}

function copyRayaSehari(lang: AppLanguageId): string {
  switch (lang) {
    case "ms":
      return "Selamat Hari Raya";
    case "id":
      return "Selamat Hari Raya";
    case "ar":
      return "عيد مبارك";
    default:
      return "Happy Eid";
  }
}

function copyRayaCollapsed(lang: AppLanguageId, syawalDay: number): string {
  switch (lang) {
    case "ms":
      return `${syawalDay} Syawal`;
    case "id":
      return `${syawalDay} Syawal`;
    case "ar":
      return `${syawalDay} شوال`;
    default:
      return `${syawalDay} Shawwal`;
  }
}
