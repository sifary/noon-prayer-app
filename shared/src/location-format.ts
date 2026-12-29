import { findOfflineZoneByCode } from "./offline-zones";
import type { AppLanguageId, ScheduleSource } from "./prayer-types";

export interface LocationFormatInput {
  zone?: string | null;
  zoneName?: string | null;
  /** Official district / regency / city (smallest place that determines prayer times). */
  district?: string | null;
  /** Reverse-geocoded neighborhood / suburb (shown only inside the app, never in timer/watch). */
  locality?: string | null;
  state?: string | null;
  countryCode?: string | null;
  countryName?: string | null;
  authority?: string | null;
  timezone?: string | null;
  methodName?: string | null;
}

export type PlaceSurface =
  | "app"
  | "timer_expanded"
  | "timer_collapsed"
  | "watch"
  | "widget"
  | "reminder";

export interface FormatNoonPlaceOptions {
  surface?: PlaceSurface;
  lang?: AppLanguageId;
  source?: ScheduleSource | null;
}

export interface FormattedNoonPlace {
  /** Primary display place string following Noon 2.0 place rules. */
  place: string;
  /** Authority / zone provenance line (e.g. "JHR02 JAKIM", "Kemenag", "MUIS", "kaedah MUIS"). */
  sourceLine: string;
  /** Short area token for compact buttons (e.g. "George Town", "Kulai", "Singapura"). */
  shortPlace: string;
  /** Optional neighborhood / housing estate detail (only populated for `surface === "app"`). */
  inAppDetail?: string;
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

const COLLAPSED_MY_STATE_SHORT: Readonly<Record<string, string>> = {
  "pulau pinang": "P. Pinang",
  penang: "P. Pinang",
  "negeri sembilan": "N. Sembilan",
  terengganu: "Trg",
};

const COORDINATE_LIKE_REGEX = /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/;

function cleanSegment(value?: string | null): string | undefined {
  if (!value) return undefined;
  let s = value.trim().replace(/\s+/g, " ");
  if (!s || COORDINATE_LIKE_REGEX.test(s)) return undefined;
  s = s.replace(/^Seluruh Negeri\s+/i, "").trim();
  if (/^W\.?P\.?\s+/i.test(s)) {
    s = s.replace(/^W\.?P\.?\s+/i, "").trim();
  }
  return s || undefined;
}

function normalizeForCompare(value: string): string {
  return value
    .toLowerCase()
    .replace(
      /\b(wilayah persekutuan|federal territory of|state of|negeri|provinsi|daerah)\b/g,
      ""
    )
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
    .trim();
}

function isRedundantPart(candidate: string, existing: readonly string[]): boolean {
  const normCandidate = normalizeForCompare(candidate);
  if (!normCandidate) return true;
  for (const item of existing) {
    const normExisting = normalizeForCompare(item);
    if (!normExisting) continue;
    if (normCandidate === normExisting) {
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

export function localizeSingaporeName(lang: AppLanguageId = "ms"): string {
  switch (lang) {
    case "en":
      return "Singapore";
    case "ar":
      return "سنغافورة";
    default:
      return "Singapura";
  }
}

export function localizeEstimateWord(lang: AppLanguageId = "ms"): string {
  switch (lang) {
    case "ms":
      return "Anggaran";
    case "id":
      return "Perkiraan";
    case "ar":
      return "تقديري";
    default:
      return "Estimate";
  }
}

export function localizeMuisMethodLabel(lang: AppLanguageId = "ms"): string {
  switch (lang) {
    case "ms":
      return "kaedah MUIS";
    case "id":
      return "metode MUIS";
    case "ar":
      return "منهج MUIS";
    default:
      return "MUIS method";
  }
}

export function shortenMalaysiaStateForCollapsedTimer(state: string): string {
  const key = state.trim().toLowerCase();
  return COLLAPSED_MY_STATE_SHORT[key] ?? state.trim();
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
 * Derives a clean primary area from `zoneName` when explicit `district` is absent,
 * avoiding dumping 6-district JAKIM zone lists.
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
  if (segments.length === 2) return segments[0];

  const cleanedState = cleanSegment(state);
  if (cleanedState) return cleanedState;
  return segments[0];
}

/**
 * Canonical Noon 2.0 unified place formatter shared across Phone UI, Timer
 * (expanded & collapsed), Reminders, Watch, and Widget:
 *
 * - Malaysia: `District, State` ("Kulai, Johor") · `"JHR02 JAKIM"` (drops "Malaysia";
 *   collapsed timer uses short state names `P. Pinang`, `N. Sembilan`, `Trg`).
 * - Indonesia: `City/Regency, Province` ("Kota Bandung, Jawa Barat") · `"Kemenag"` (drops "Indonesia").
 * - Singapore: `"Singapura"` / localized · `"MUIS"` (or `"kaedah MUIS"` if calculated).
 * - Elsewhere: `City, Country` ("London, United Kingdom") · authority name.
 * - Housing estate (`locality`) appears ONLY in `inAppDetail` when `surface === "app"`.
 */
export function formatNoonPlace(
  meta: LocationFormatInput,
  options?: FormatNoonPlaceOptions
): FormattedNoonPlace {
  const surface = options?.surface ?? "app";
  const lang = options?.lang ?? "ms";
  const source = options?.source ?? null;
  const enriched = enrichLocationFields(meta);

  const cc = (enriched.countryCode ?? "").trim().toUpperCase();
  const auth = (enriched.authority ?? "").trim().toLowerCase();
  const zoneCode = enriched.zone?.trim() ?? "";
  const isCalculated = source === "calculated";
  const estimateWord = localizeEstimateWord(lang);

  // 1. Singapore
  if (cc === "SG" || auth === "muis" || zoneCode.toUpperCase() === "SG") {
    const sgName = localizeSingaporeName(lang);
    const sourceLine =
      source === "official_authority" || (!source && auth === "muis")
        ? "MUIS"
        : source === "global_api" || source === "calculated" || auth === "aladhan"
          ? localizeMuisMethodLabel(lang)
          : "MUIS";
    const housing =
      surface === "app" && cleanSegment(enriched.locality)
        ? cleanSegment(enriched.locality)
        : undefined;
    return {
      place: sgName,
      sourceLine,
      shortPlace: sgName,
      inAppDetail:
        housing && !isRedundantPart(housing, [sgName]) ? housing : undefined,
    };
  }

  // 2. Malaysia
  if (cc === "MY" || auth === "jakim") {
    const rawState = cleanSegment(enriched.state);
    const state =
      rawState && surface === "timer_collapsed"
        ? shortenMalaysiaStateForCollapsedTimer(rawState)
        : rawState;
    const district =
      cleanSegment(enriched.district) ??
      extractFallbackAreaFromZoneName(enriched.zoneName, rawState);

    const parts: string[] = [];
    if (district) pushUniqueSegment(parts, district);
    if (state) {
      // Never compare shortened state against full district using substring match; compare against rawState
      const dupOfDistrict =
        district !== undefined &&
        rawState !== undefined &&
        normalizeForCompare(district) === normalizeForCompare(rawState);
      if (!dupOfDistrict) {
        parts.push(state);
      }
    }
    const place =
      parts.length > 0
        ? parts.join(", ")
        : state ?? cleanSegment(enriched.zoneName) ?? zoneCode ?? "Malaysia";
    const shortPlace = district ?? state ?? place;
    const baseSource = zoneCode ? `${zoneCode} JAKIM` : "JAKIM";
    const sourceLine = isCalculated
      ? zoneCode
        ? `${zoneCode} · ${estimateWord}`
        : estimateWord
      : baseSource;

    const housing =
      surface === "app" ? cleanSegment(enriched.locality) : undefined;
    const inAppDetail =
      housing &&
      !isRedundantPart(housing, [district ?? "", rawState ?? ""].filter(Boolean))
        ? housing
        : undefined;

    return { place, sourceLine, shortPlace, inAppDetail };
  }

  // 3. Indonesia
  if (cc === "ID" || auth === "kemenag") {
    const province = cleanSegment(enriched.state);
    const cityOrRegency =
      cleanSegment(enriched.district) ??
      extractFallbackAreaFromZoneName(enriched.zoneName, province);
    const parts: string[] = [];
    pushUniqueSegment(parts, cityOrRegency);
    pushUniqueSegment(parts, province);
    const place =
      parts.length > 0
        ? parts.join(", ")
        : province ?? cleanSegment(enriched.zoneName) ?? zoneCode ?? "Indonesia";
    const shortPlace = cityOrRegency ?? province ?? place;
    const sourceLine = isCalculated ? estimateWord : "Kemenag";
    const housing =
      surface === "app" ? cleanSegment(enriched.locality) : undefined;
    const inAppDetail =
      housing &&
      !isRedundantPart(housing, [cityOrRegency ?? "", province ?? ""].filter(Boolean))
        ? housing
        : undefined;
    return { place, sourceLine, shortPlace, inAppDetail };
  }

  // 4. Elsewhere (Global): City, Country · authority name
  const city =
    cleanSegment(enriched.district) ??
    cleanSegment(enriched.locality) ??
    extractFallbackAreaFromZoneName(enriched.zoneName, enriched.state) ??
    cleanSegment(enriched.state);
  const country = resolveCountryName(enriched.countryCode, enriched.countryName);
  const parts: string[] = [];
  pushUniqueSegment(parts, city);
  pushUniqueSegment(parts, country);
  const place =
    parts.length > 0
      ? parts.join(", ")
      : cleanSegment(enriched.zoneName) ?? zoneCode ?? "Unknown location";
  const shortPlace = city ?? country ?? place;
  const authorityName =
    cleanSegment(enriched.methodName) ?? formatAuthorityShortLabel(enriched.authority);
  const sourceLine = isCalculated ? estimateWord : authorityName;

  return { place, sourceLine, shortPlace };
}

/**
 * Primary human-readable location for Settings, Qibla, and expanded Timer.
 * Delegates to the single canonical `formatNoonPlace` formatter.
 */
export function formatFullLocationName(
  meta: LocationFormatInput,
  lang: AppLanguageId = "en"
): string {
  return formatNoonPlace(meta, { surface: "timer_expanded", lang }).place;
}

/**
 * Concise readable area for Schedule header pill and Watch App headers.
 */
export function formatCompactLocationName(
  meta: LocationFormatInput,
  lang: AppLanguageId = "en"
): string {
  return formatNoonPlace(meta, { surface: "timer_collapsed", lang }).place;
}

/**
 * Short Wear OS Tile & Watch header area string (keeps circular OLED safe clearance).
 */
export function formatShortWatchArea(
  meta: LocationFormatInput,
  maxLength = 18,
  lang: AppLanguageId = "en"
): string {
  const primary = formatNoonPlace(meta, { surface: "watch", lang }).shortPlace;
  if (primary.length <= maxLength) return primary;
  return `${primary.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

/**
 * Calm secondary metadata caption (keeps official authority & zone code visible).
 */
export function formatTechnicalZoneCaption(
  meta: LocationFormatInput,
  source?: ScheduleSource | null,
  lang: AppLanguageId = "en"
): string {
  const formatted = formatNoonPlace(meta, { surface: "app", lang, source });
  const pieces: string[] = [formatted.sourceLine];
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
  district?: string;
  state?: string;
  countryCode?: string;
  authority?: string;
}): string {
  const enriched = enrichLocationFields(preset);
  const primary =
    cleanSegment(enriched.district) ??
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
        return "حُدّث الآن";
      default:
        return "Just now";
    }
  }
  if (diffMin < 60) {
    switch (lang) {
      case "ms":
        return `${diffMin} minit lalu`;
      case "id":
        return `${diffMin} menit lalu`;
      case "ar":
        return `منذ ${diffMin} د`;
      default:
        return `${diffMin} min ago`;
    }
  }
  if (diffHours < 24) {
    switch (lang) {
      case "ms":
        return `${diffHours} jam lalu`;
      case "id":
        return `${diffHours} jam lalu`;
      case "ar":
        return `منذ ${diffHours} س`;
      default:
        return `${diffHours}h ago`;
    }
  }
  switch (lang) {
    case "ms":
      return `${diffDays} hari lalu`;
    case "id":
      return `${diffDays} hari lalu`;
    case "ar":
      return `منذ ${diffDays} ي`;
    default:
      return `${diffDays}d ago`;
  }
}
