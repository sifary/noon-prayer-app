import { findOfflineZoneByCode } from "./offline-zones";
import type { AppLanguageId } from "./prayer-types";

export interface LocationFormatInput {
  zone?: string | null;
  zoneName?: string | null;
  locality?: string | null;
  state?: string | null;
  countryCode?: string | null;
  countryName?: string | null;
  authority?: string | null;
  timezone?: string | null;
}

const COUNTRY_NAME_MAP: Readonly<Record<string, string>> = {
  MY: "Malaysia",
  ID: "Indonesia",
  SG: "Singapore",
  BN: "Brunei",
  TH: "Thailand",
  PH: "Philippines",
  SA: "Saudi Arabia",
  AE: "United Arab Emirates",
  QA: "Qatar",
  KW: "Kuwait",
  BH: "Bahrain",
  OM: "Oman",
  JO: "Jordan",
  EG: "Egypt",
  TR: "Turkey",
  GB: "United Kingdom",
  US: "United States",
  CA: "Canada",
  AU: "Australia",
  NZ: "New Zealand",
  JP: "Japan",
  KR: "South Korea",
  CN: "China",
  IN: "India",
  PK: "Pakistan",
  BD: "Bangladesh",
  DE: "Germany",
  FR: "France",
  NL: "Netherlands",
  ZA: "South Africa",
};

const COORDINATE_LIKE_REGEX = /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/;

function cleanSegment(value?: string | null): string | undefined {
  if (!value) return undefined;
  let s = value.trim().replace(/\s+/g, " ");
  if (!s || COORDINATE_LIKE_REGEX.test(s)) return undefined;
  // Clean Malaysian JAKIM boilerplate prefixes for calmer UI display
  s = s.replace(/^Seluruh Negeri\s+/i, "").trim();
  // Clean redundant "Wilayah Persekutuan" duplication when standalone
  if (/^W\.?P\.?\s+/i.test(s)) {
    s = s.replace(/^W\.?P\.?\s+/i, "").trim();
  }
  return s || undefined;
}

function normalizeForCompare(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b(wilayah persekutuan|federal territory of|state of|negeri|kota|kabupaten|provinsi|daerah)\b/g, "")
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
    .trim();
}

function isRedundantPart(candidate: string, existing: readonly string[]): boolean {
  const normCandidate = normalizeForCompare(candidate);
  if (!normCandidate) return true;
  for (const item of existing) {
    const normExisting = normalizeForCompare(item);
    if (!normExisting) continue;
    if (
      normCandidate === normExisting ||
      normExisting.includes(normCandidate) ||
      normCandidate.includes(normExisting)
    ) {
      return true;
    }
  }
  return false;
}

function pushUniqueSegment(parts: string[], raw?: string | null): void {
  const cleaned = cleanSegment(raw);
  if (!cleaned) return;
  if (!isRedundantPart(cleaned, parts)) {
    parts.push(cleaned);
  }
}

export function resolveCountryName(
  countryCode?: string | null,
  explicitCountryName?: string | null
): string | undefined {
  const explicit = cleanSegment(explicitCountryName);
  if (explicit) return explicit;
  const code = countryCode?.trim().toUpperCase();
  if (!code) return undefined;
  if (COUNTRY_NAME_MAP[code]) return COUNTRY_NAME_MAP[code];
  try {
    if (typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function") {
      const display = new Intl.DisplayNames(["en"], { type: "region" }).of(code);
      if (display && display.toUpperCase() !== code) return display;
    }
  } catch {
    // Fallback below
  }
  return code;
}

export function formatAuthorityShortLabel(authority?: string | null): string {
  switch ((authority ?? "").toLowerCase()) {
    case "jakim":
      return "JAKIM";
    case "kemenag":
      return "Kemenag";
    case "muis":
      return "MUIS";
    case "aladhan":
      return "AlAdhan";
    default:
      return authority ? authority.toUpperCase() : "Official";
  }
}

/**
 * Enriches location metadata using offline zone lookup when `state` or `countryName`
 * is missing (for legacy cached locations or quick zone presets).
 */
export function enrichLocationFields<T extends LocationFormatInput>(
  meta: T
): T & { state?: string; countryName?: string } {
  const offline = findOfflineZoneByCode(meta.zone);
  const resolvedCountryCode = meta.countryCode ?? offline?.countryCode;
  const resolvedState = cleanSegment(meta.state) ?? cleanSegment(offline?.region);
  const resolvedCountryName = resolveCountryName(
    resolvedCountryCode,
    meta.countryName
  );
  return {
    ...meta,
    state: resolvedState,
    countryName: resolvedCountryName,
  };
}

/**
 * Derives a clean, human-readable primary area string from `zoneName` when
 * GPS `locality` is unavailable, avoiding dumping 6-district JAKIM lists.
 */
function extractFallbackAreaFromZoneName(
  zoneName?: string | null,
  state?: string | null
): string | undefined {
  const cleaned = cleanSegment(zoneName);
  if (!cleaned) return undefined;

  const segments = cleaned
    .split(",")
    .map((s) => cleanSegment(s))
    .filter((s): s is string => Boolean(s));

  if (segments.length === 0) return undefined;
  if (segments.length === 1) return segments[0];

  // For 2-part zones (e.g. "Kuala Lumpur, Putrajaya"), keep first anchor city
  // so it pairs cleanly with state/country.
  if (segments.length === 2) {
    return segments[0];
  }

  // For 3+ multi-district zones (e.g. SGR01 "Gombak, Petaling, Sepang, ..."),
  // prefer the state name when available so we never mislabel the user's town.
  const cleanedState = cleanSegment(state);
  if (cleanedState) return cleanedState;
  return segments[0];
}

/**
 * Full human-readable location for Android Live Countdown Notification,
 * Settings location card, and Qibla header:
 * e.g. "Bayan Lepas, Pulau Pinang, Malaysia" or "Pulau Pinang, Malaysia".
 */
export function formatFullLocationName(meta: LocationFormatInput): string {
  const enriched = enrichLocationFields(meta);
  const parts: string[] = [];

  const locality = cleanSegment(enriched.locality);
  const state = cleanSegment(enriched.state);
  const country = resolveCountryName(enriched.countryCode, enriched.countryName);

  if (locality) {
    pushUniqueSegment(parts, locality);
    pushUniqueSegment(parts, state);
  } else {
    const area = extractFallbackAreaFromZoneName(enriched.zoneName, state);
    pushUniqueSegment(parts, area);
    pushUniqueSegment(parts, state);
  }

  pushUniqueSegment(parts, country);

  if (parts.length > 0) {
    return parts.join(", ");
  }
  return cleanSegment(meta.zoneName) ?? meta.zone?.trim() ?? "Unknown location";
}

/**
 * Concise readable area for Schedule header pill and Watch App headers:
 * - When locality + state exist: "Bayan Lepas, Pulau Pinang"
 * - Otherwise: "Pulau Pinang, Malaysia" or "Singapore"
 */
export function formatCompactLocationName(meta: LocationFormatInput): string {
  const enriched = enrichLocationFields(meta);
  const parts: string[] = [];

  const locality = cleanSegment(enriched.locality);
  const state = cleanSegment(enriched.state);
  const country = resolveCountryName(enriched.countryCode, enriched.countryName);

  if (locality) {
    pushUniqueSegment(parts, locality);
    pushUniqueSegment(parts, state ?? country);
  } else {
    const area = extractFallbackAreaFromZoneName(enriched.zoneName, state);
    pushUniqueSegment(parts, area);
    if (parts.length < 2) {
      pushUniqueSegment(parts, state);
    }
    if (parts.length < 2) {
      pushUniqueSegment(parts, country);
    }
  }

  if (parts.length > 0) {
    return parts.join(", ");
  }
  return cleanSegment(meta.zoneName) ?? meta.zone?.trim() ?? "Unknown";
}

/**
 * Short Wear OS Tile & Watch header area string (keeps circular OLED safe clearance):
 * e.g. "Bayan Lepas", "Pulau Pinang", "Kuala Lumpur", "Jakarta", "Singapore".
 */
export function formatShortWatchArea(
  meta: LocationFormatInput,
  maxLength = 18
): string {
  const enriched = enrichLocationFields(meta);
  const primary =
    cleanSegment(enriched.locality) ??
    extractFallbackAreaFromZoneName(enriched.zoneName, enriched.state) ??
    cleanSegment(enriched.state) ??
    resolveCountryName(enriched.countryCode, enriched.countryName) ??
    meta.zone?.trim() ??
    "Noon";

  if (primary.length <= maxLength) return primary;
  return `${primary.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

/**
 * Calm secondary metadata caption (keeps official authority & zone code visible
 * without forcing users to memorize codes):
 * e.g. "PNG01 · JAKIM · Asia/Kuala_Lumpur".
 */
export function formatTechnicalZoneCaption(meta: LocationFormatInput): string {
  const pieces: string[] = [];
  if (meta.zone && meta.zone.trim() && meta.zone.toUpperCase() !== "ALADHAN") {
    pieces.push(meta.zone.trim());
  }
  if (meta.authority) {
    pieces.push(formatAuthorityShortLabel(meta.authority));
  }
  if (meta.timezone && meta.timezone.trim()) {
    pieces.push(meta.timezone.trim());
  }
  return pieces.join(" · ");
}

/**
 * Readable label for Quick Zone Switch chips in Settings:
 * e.g. "Pulau Pinang · MY", "Kuala Lumpur · MY", "DKI Jakarta · ID", "Singapore · MUIS".
 */
export function formatQuickZoneChipLabel(preset: {
  zone: string;
  zoneName?: string;
  state?: string;
  countryCode?: string;
  authority?: string;
}): string {
  const enriched = enrichLocationFields(preset);
  const primary =
    extractFallbackAreaFromZoneName(enriched.zoneName, enriched.state) ??
    cleanSegment(enriched.state) ??
    preset.zone;

  if (preset.countryCode?.toUpperCase() === "SG") {
    return `${primary} · ${formatAuthorityShortLabel(preset.authority ?? "muis")}`;
  }
  if (preset.countryCode) {
    return `${primary} · ${preset.countryCode.toUpperCase()}`;
  }
  return primary;
}

/**
 * Relative freshness age string for Qibla and Location status lines:
 * localized across English, Malay, Indonesian, and Arabic.
 */
export function formatRelativeRefreshAge(
  refreshedAtIso: string | undefined,
  nowMs: number,
  lang: AppLanguageId
): string | null {
  if (!refreshedAtIso) return null;
  const parsed = Date.parse(refreshedAtIso);
  if (!Number.isFinite(parsed)) return null;
  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMin < 1) {
    switch (lang) {
      case "ms":
        return "Baru dikemas kini";
      case "id":
        return "Baru diperbarui";
      case "ar":
        return "تم التحديث الآن";
      default:
        return "Just now";
    }
  }
  if (diffMin < 60) {
    switch (lang) {
      case "ms":
        return `${diffMin}m lalu`;
      case "id":
        return `${diffMin}m lalu`;
      case "ar":
        return `منذ ${diffMin} د`;
      default:
        return `${diffMin}m ago`;
    }
  }
  if (diffHours < 24) {
    switch (lang) {
      case "ms":
        return `${diffHours}j lalu`;
      case "id":
        return `${diffHours}j lalu`;
      case "ar":
        return `منذ ${diffHours} س`;
      default:
        return `${diffHours}h ago`;
    }
  }
  switch (lang) {
    case "ms":
      return `${diffDays}h lalu`;
    case "id":
      return `${diffDays}h lalu`;
    case "ar":
      return `منذ ${diffDays} ي`;
    default:
      return `${diffDays}d ago`;
  }
}
