/**
 * Noon 2.0 Phase 1 Location Reliability Helpers (`A8`, `A9`, `A10`, `A11`).
 * Pure TypeScript, zero external dependencies, deterministic & unit-testable.
 */

export const LOCATION_REQUEST_TIMEOUT_MS = 8_000;
export const STALE_LOCATION_INITIAL_DAYS = 7;
export const STALE_LOCATION_STEADY_DAYS = 30;
export const STALE_LOCATION_UNCHANGED_THRESHOLD = 2;

export interface RequestToken {
  readonly seq: number;
  readonly zoneKey: string;
}

export interface LatestRequestGuard {
  begin(zoneKey: string): RequestToken;
  isCurrent(token: RequestToken, zoneKey?: string): boolean;
  currentSeq(): number;
}

/**
 * A8: Monotonic guard so a slow network reply for an older zone can never
 * overwrite a newer zone selection or refresh.
 */
export function createLatestRequestGuard(): LatestRequestGuard {
  let seq = 0;
  let activeZoneKey = "";

  return {
    begin(zoneKey: string): RequestToken {
      seq += 1;
      activeZoneKey = zoneKey;
      return { seq, zoneKey };
    },
    isCurrent(token: RequestToken, zoneKey?: string): boolean {
      if (token.seq !== seq) return false;
      const targetKey = zoneKey ?? token.zoneKey;
      return targetKey === activeZoneKey;
    },
    currentSeq(): number {
      return seq;
    },
  };
}

/**
 * A9: Enforces a hard timeout on any location promise so GPS / network lookup
 * can never hang indefinitely. Resolves `null` if the timeout expires first.
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number = LOCATION_REQUEST_TIMEOUT_MS
): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race<T | null>([
      promise,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), Math.max(1, timeoutMs));
      }),
    ]);
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
  }
}

export interface ComparableZoneIdentity {
  zone: string;
  authority: string;
  district?: string | null;
}

/**
 * A10: Compares resolved prayer zone / district identities rather than raw kilometres.
 * Detects border crossings even < 10 km apart (e.g. Ampang KL WLY01 <-> Selangor SGR01,
 * Johor Bahru JHR02 <-> Singapore SG).
 */
export function didLocationZoneChange(
  previous: ComparableZoneIdentity | null | undefined,
  next: ComparableZoneIdentity
): boolean {
  if (!previous) return true;
  if (
    previous.authority.trim().toLowerCase() !==
    next.authority.trim().toLowerCase()
  ) {
    return true;
  }
  if (previous.zone.trim().toUpperCase() !== next.zone.trim().toUpperCase()) {
    return true;
  }
  const prevDist = (previous.district ?? "").trim().toLowerCase();
  const nextDist = (next.district ?? "").trim().toLowerCase();
  if (prevDist && nextDist && prevDist !== nextDist) {
    return true;
  }
  return false;
}

/**
 * Computes UTC offset in whole seconds for an IANA timezone at `now`,
 * returning `null` if the timezone identifier is invalid.
 */
export function getTimeZoneOffsetSeconds(
  timeZone: string,
  now: Date = new Date()
): number | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);

    const get = (type: string) =>
      Number(parts.find((p) => p.type === type)?.value ?? 0);
    const asUtcMs = Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour") % 24,
      get("minute"),
      get("second")
    );
    const nowSecMs = Math.floor(now.getTime() / 1000) * 1000;
    return Math.round((asUtcMs - nowSecMs) / 1000);
  } catch {
    return null;
  }
}

export function formatUtcOffsetLabel(offsetSeconds: number): string {
  const sign = offsetSeconds >= 0 ? "+" : "-";
  const absSec = Math.abs(offsetSeconds);
  const hours = Math.floor(absSec / 3600);
  const mins = Math.floor((absSec % 3600) / 60);
  return `UTC${sign}${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export interface TravelSignalInput {
  savedTimezone: string;
  systemTimezone: string;
  savedCountryCode: string;
  networkCountryCode: string;
  mutedSignal: string | null;
  now?: Date;
}

export interface TravelSignalResult {
  reason: "timezone" | "country";
  signalKey: string;
  detail: string;
}

/**
 * A11: Evaluates zero-permission travel signals:
 * 1. Cellular network ISO country change (`TelephonyManager.networkCountryIso`).
 * 2. Phone clock UTC offset change (NEVER raw timezone string name, so
 *    `Asia/Singapore` and `Asia/Kuala_Lumpur` at `+08:00` never false-trigger).
 * Silences cleanly when `mutedSignal` matches `signalKey`, resuming automatically
 * if the signal changes to a different value.
 */
export function evaluateTravelSignal(
  input: TravelSignalInput
): TravelSignalResult | null {
  const now = input.now ?? new Date();
  const savedCc = input.savedCountryCode.trim().toUpperCase();
  const netCc = input.networkCountryCode.trim().toUpperCase();

  // Prefer country signal when available because it is concrete even within same UTC offset (MY <-> SG)
  if (savedCc.length === 2 && netCc.length === 2 && netCc !== savedCc) {
    const signalKey = `cc:${netCc}`;
    if (input.mutedSignal === signalKey) return null;
    return {
      reason: "country",
      signalKey,
      detail: netCc,
    };
  }

  // Clock-offset check (ignores IANA alias differences that share the same UTC offset)
  const savedOffset = getTimeZoneOffsetSeconds(input.savedTimezone, now);
  const sysOffset = getTimeZoneOffsetSeconds(input.systemTimezone, now);
  if (savedOffset !== null && sysOffset !== null && savedOffset !== sysOffset) {
    const offsetLabel = formatUtcOffsetLabel(sysOffset);
    const signalKey = `off:${sysOffset}`;
    if (input.mutedSignal === signalKey) return null;
    return {
      reason: "timezone",
      signalKey,
      detail: offsetLabel,
    };
  }

  return null;
}

/**
 * 7-day -> 30-day timer staleness check:
 * After 7 days without a location check, the timer button asks "Masih di <Place>?".
 * After 2 consecutive checks with no zone change, the interval widens to 30 days.
 */
export function isLocationCheckStale(
  lastLocationCheckEpochMs: number | null | undefined,
  nowMs: number,
  unchangedLocationChecks: number = 0
): boolean {
  if (!lastLocationCheckEpochMs || !Number.isFinite(lastLocationCheckEpochMs)) {
    return false;
  }
  const days =
    unchangedLocationChecks >= STALE_LOCATION_UNCHANGED_THRESHOLD
      ? STALE_LOCATION_STEADY_DAYS
      : STALE_LOCATION_INITIAL_DAYS;
  return nowMs - lastLocationCheckEpochMs >= days * 24 * 60 * 60 * 1000;
}
