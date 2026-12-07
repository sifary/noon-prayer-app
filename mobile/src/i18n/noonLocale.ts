import type {
  AppLanguageId,
  HapticPhase,
  HapticProfileId,
  HapticStrengthPreset,
  NamingPresetId,
} from "@shared/src/prayer-types";
import {
  AL_QALAM_TAFSIR_BY_LANG,
  type TafsirSection,
} from "./alQalamTafsir";

export type { TafsirSection };

export const APP_LANGUAGE_OPTIONS: readonly {
  id: AppLanguageId;
  label: string;
  shortLabel: string;
}[] = [
  { id: "ms", label: "Bahasa Melayu", shortLabel: "BM" },
  { id: "id", label: "Bahasa Indonesia", shortLabel: "ID" },
  { id: "en", label: "English", shortLabel: "EN" },
  { id: "ar", label: "العربية", shortLabel: "عر" },
];

export function resolveDefaultAppLanguage(
  localeTag?: string | null
): AppLanguageId {
  const base = (localeTag ?? "en").trim().toLowerCase().split(/[-_]/)[0];
  if (base === "ms") return "ms";
  if (base === "id") return "id";
  if (base === "ar") return "ar";
  return "en";
}

export function mapLanguageToNamingPreset(
  lang: AppLanguageId
): Exclude<NamingPresetId, "custom"> {
  switch (lang) {
    case "ms":
      return "malaysia";
    case "id":
      return "indonesia";
    case "ar":
      return "arabic";
    default:
      return "english";
  }
}

export interface AyahTranslationLine {
  lang: "ms" | "id" | "en";
  langLabel: string;
  text: string;
  isPrimary: boolean;
}

export interface SacredVersePack {
  surahRef: string;
  arabic: string;
  waqf: string;
  verseRemainder: string;
  transliteration: string;
  translations: AyahTranslationLine[];
  tafsirSourceLabel: string;
  tafsiranLabel: string;
  tafsiran: string;
  tafsirFullTitle: string;
  tafsirFullSections: readonly TafsirSection[];
  tafsirFullSectionsOriginalEn: readonly TafsirSection[];
  showFullTafsirLabel: string;
  showLessTafsirLabel: string;
  originalEnglishLabel: string;
  translatedLabel: string;
  tapToReturnHint: string;
  returnButtonLabel: string;
  isArabicUi: boolean;
}

const AYAH_TRANSLATIONS: Record<
  "ms" | "id" | "en",
  { langLabel: string; text: string }
> = {
  ms: {
    langLabel: "Bahasa Melayu",
    text: "“Nun. Demi pena dan apa yang mereka tulis.”",
  },
  id: {
    langLabel: "Bahasa Indonesia",
    text: "“Nun. Demi pena dan apa yang mereka tuliskan.”",
  },
  en: {
    langLabel: "English",
    text: "“Nūn. By the pen and what they inscribe.”",
  },
};

export function getSacredVersePack(langOrLocale: string): SacredVersePack {
  const lang = resolveDefaultAppLanguage(langOrLocale);
  const waqf = "ۚ";
  const verseRemainder = "وَالْقَلَمِ وَمَا يَسْطُرُونَ";
  const arabic = `نٓ ${waqf} ${verseRemainder}`;
  const surahRef = "SURAH AL-QALAM  ·  68:1";
  const transliteration = "Nūn. Wal-qalami wa mā yasṭurūn.";

  const orderedLangs: ("ms" | "id" | "en")[] =
    lang === "ms"
      ? ["ms", "id", "en"]
      : lang === "id"
        ? ["id", "ms", "en"]
        : lang === "en"
          ? ["en", "ms", "id"]
          : ["ms", "id", "en"];

  const translations: AyahTranslationLine[] = orderedLangs.map((code) => ({
    lang: code,
    langLabel: AYAH_TRANSLATIONS[code].langLabel,
    text: AYAH_TRANSLATIONS[code].text,
    isPrimary: lang === code,
  }));

  const taf = AL_QALAM_TAFSIR_BY_LANG[lang] ?? AL_QALAM_TAFSIR_BY_LANG.en;
  return {
    surahRef,
    arabic,
    waqf,
    verseRemainder,
    transliteration,
    translations,
    tafsirSourceLabel: taf.sourceLabel,
    tafsiranLabel: taf.summaryLabel,
    tafsiran: taf.summary,
    tafsirFullTitle: taf.fullTitle,
    tafsirFullSections: taf.sections,
    tafsirFullSectionsOriginalEn: AL_QALAM_TAFSIR_BY_LANG.en.sections,
    showFullTafsirLabel: taf.showMoreLabel,
    showLessTafsirLabel: taf.showLessLabel,
    originalEnglishLabel: taf.originalEnglishLabel,
    translatedLabel: taf.translatedLabel,
    tapToReturnHint: taf.tapToReturn,
    returnButtonLabel: taf.returnButtonLabel,
    isArabicUi: lang === "ar",
  };
}

export interface LocalizedHapticProfileCopy {
  category: string;
  tagline: string;
  bestFor: string;
}

export interface NoonUiCopy {
  tabs: {
    schedule: string;
    qibla: string;
    alerts: string;
    settings: string;
  };
  schedule: {
    nextPrayer: string;
    daylight: string;
    nightSky: string;
    waktu: string;
    elapsedSuffix: string;
    todaysTimetable: string;
    tapAnyRow: string;
    nextBadge: string;
    unavailableTitle: string;
    pullDownFetchHint: string;
    estimateTag: string;
    adjustedTag: string;
    offlineEstimateBody: string;
    cachedBannerBody: string;
    dismissNoticeA11y: string;
  };
  qibla: {
    screenTitle: string;
    screenSubtitle: string;
    modeCompass: string;
    modeMap: string;
    modeSun: string;
    qiblaBearingLabel: string;
    distanceLabel: string;
    fieldLabel: string;
    accuracyLabel: string;
    trueNorthLabel: string;
    alignedEmerald: string;
    turnRightHint: string;
    turnLeftHint: string;
    trustHigh: string;
    trustTilt: string;
    trustCaution: string;
    trustCompromised: string;
    trustNoHardware: string;
    tiltInstruction: string;
    magneticInterferenceHint: string;
    openMapVerifyBtn: string;
    calibrateTitle: string;
    calibrateBody: string;
    showDetails: string;
    hideDetails: string;
    haramNearTitle: string;
    haramNearBody: string;
    mapSatelliteLabel: string;
    mapStreetLabel: string;
    mapDragHint: string;
    mapRecenterBtn: string;
    mapLockedNorthBadge: string;
    mapOfflineFallbackTitle: string;
    mapOfflineFallbackBody: string;
    sunModeLabel: string;
    shadowModeLabel: string;
    sunInstructions: string;
    shadowInstructions: string;
    sunAzimuthLabel: string;
    sunElevationLabel: string;
    sunZenithWarn: string;
    sunNightWarn: string;
    istiwaAzamNotice: string;
    refreshGpsBtn: string;
    locatingBtn: string;
  };
  alerts: {
    screenTitle: string;
    screenSubtitle: string;
    phoneVibrationsTitle: string;
    phoneVibrationsSub: string;
    liveCountdownTitle: string;
    liveCountdownSub: string;
    pinCountdownLabel: string;
    vibrationChannelLabel: string;
    channelPocketStrong: string;
    channelQuietMute: string;
    silentDndDisclosure: string;
    silentDndDetail: string;
    openChannelOverrideBtn: string;
    mutedWarningBanner: string;
    switchActionBtn: string;
    allowNotifBanner: string;
    allowActionBtn: string;
    exactAlarmOffBanner: string;
    enableActionBtn: string;
    tactileStylesHeading: string;
    signatureGroupHeading: string;
    studioGroupHeading: string;
    activeBadge: string;
    playFullArcBtn: string;
    stopPreviewBtn: string;
    stageShortPre: string;
    stageShortWaktu: string;
    stageShortPost: string;
    strengthHeading: string;
    strengthLabels: Record<HapticStrengthPreset, string>;
    classicFixedStrengthHint: string;
    reducedSensoryTitle: string;
    reducedSensorySub: string;
    lowFidelityNotice: string;
    watchStylePrefix: string;
    matchPhoneLabel: string;
    allPrayersTab: string;
    perPrayerTab: string;
    prePrayerTitle: string;
    waktuTitle: string;
    postPrayerTitle: string;
    minBeforeSuffix: string;
    minAfterSuffix: string;
    collisionHint: string;
    feelOnPhone: string;
    feelOnWatch: string;
    obligatoryHeading: string;
    optionalEventsPrefix: string;
    optionalEventsSub: string;
    wearSyncPrefix: string;
    profiles: Record<HapticProfileId, LocalizedHapticProfileCopy>;
  };
  quickSheet: {
    closeA11y: string;
    globalSwitchNote: string;
    tactileAlertsFor: string;
    activeOnPhoneWatch: string;
    displayOnlySilent: string;
    offLabel: string;
    atLabel: string;
    minBeforePrayer: string;
    minAfterPrayer: string;
    phoneBtn: string;
    watchBtn: string;
  };
  settings: {
    screenTitle: string;
    languageHeading: string;
    languageSub: string;
    locationHeading: string;
    detectGpsBtn: string;
    detectingGpsBtn: string;
    quickZoneSwitch: string;
    namingHeading: string;
    namingOptions: Record<NamingPresetId, string>;
    hijriHeading: string;
    dayTransitionTitle: string;
    transitionMaghrib: string;
    transitionMidnight: string;
    moonsightingOffsetTitle: string;
    moonsightingDisclaimer: string;
    appearanceHeading: string;
    themeDark: string;
    themeLight: string;
    themeSystem: string;
    expressLaunchTitle: string;
    expressLaunchSub: string;
    wearCompanionHeading: string;
    watchDataLayerTitle: string;
    syncWatchNowBtn: string;
    aboutHeading: string;
    aboutTitle: string;
    aboutDescription: string;
    viewMorphBtn: string;
    reopenSetupBtn: string;
  };
  onboarding: {
    eyebrow: string;
    title: string;
    subtitle: string;
    stepLanguageTitle: string;
    stepAlertsTitle: string;
    stepAlertsSub: string;
    exactAlarmGranted: string;
    exactAlarmNeeded: string;
    exactAlarmAllowBtn: string;
    stepNotifTitle: string;
    stepNotifSub: string;
    notifGranted: string;
    notifAllowBtn: string;
    stepHapticTitle: string;
    stepHapticSub: string;
    skipNote: string;
    skipBtn: string;
    doneBtn: string;
  };
  feedback: {
    wearReadyDefault: string;
    phoneMutedNotice: string;
    phoneMotorUnavailable: string;
    gpsDeclined: string;
    gpsFailed: string;
    stageName: Record<HapticPhase, string>;
    playingOnPhone: (profileName: string, stageLabel: string) => string;
    playingFullArc: (profileName: string) => string;
    zoneUpdated: (zone: string, authority: string) => string;
    zoneConfirmed: (zone: string, authority: string) => string;
    travelAutoUpdated: (zone: string, authority: string) => string;
    updatingStatus: (zone: string, authority: string) => string;
  };
}

const COPY_BY_LANG: Record<AppLanguageId, NoonUiCopy> = {
  en: {
    tabs: {
      schedule: "Schedule",
      qibla: "Qibla",
      alerts: "Alerts",
      settings: "Settings",
    },
    schedule: {
      nextPrayer: "NEXT PRAYER",
      daylight: "Daylight",
      nightSky: "Night sky",
      waktu: "Waktu",
      elapsedSuffix: "elapsed",
      todaysTimetable: "TODAY'S TIMETABLE",
      tapAnyRow: "Tap any row for alerts",
      nextBadge: "Next prayer",
      unavailableTitle: "Schedule unavailable",
      pullDownFetchHint: "Pull down to fetch prayer times.",
      estimateTag: "Estimate",
      adjustedTag: "Adjusted",
      offlineEstimateBody:
        "Offline estimate (Fajr 20° / Isha 18°). Official schedule restores when online.",
      cachedBannerBody: "Showing cached schedule. Pull down to refresh.",
      dismissNoticeA11y: "Dismiss zone update notice",
    },
    qibla: {
      screenTitle: "Qibla",
      screenSubtitle:
        "Honest sensor compass, North-Up satellite rooftop map, and offline solar verification.",
      modeCompass: "Compass",
      modeMap: "Satellite Map",
      modeSun: "Sun Verify",
      qiblaBearingLabel: "Qibla",
      distanceLabel: "Distance",
      fieldLabel: "Magnetic field",
      accuracyLabel: "Uncertainty",
      trueNorthLabel: "True North",
      alignedEmerald: "Aligned with Qibla",
      turnRightHint: "Turn right",
      turnLeftHint: "Turn left",
      trustHigh: "Sensor verified · True North",
      trustTilt: "Hold phone flat for accurate heading",
      trustCaution: "Moderate magnetic distortion nearby",
      trustCompromised: "Magnetic interference detected",
      trustNoHardware: "No compass sensor on this device",
      tiltInstruction: "Center the gold bubble inside the ring.",
      magneticInterferenceHint:
        "Step away from metal frames, magnets, or magnetic phone cases — or verify with the Satellite Map below.",
      openMapVerifyBtn: "Verify on Satellite Map",
      calibrateTitle: "Calibrate compass",
      calibrateBody:
        "Move your phone gently in a figure-8 motion three times away from metal objects.",
      showDetails: "Sensor telemetry",
      hideDetails: "Hide telemetry",
      haramNearTitle: "Inside Masjid al-Haram vicinity",
      haramNearBody:
        "You are within 500 m of the Holy Kaaba. Face the Kaaba directly by sight.",
      mapSatelliteLabel: "Satellite",
      mapStreetLabel: "Street",
      mapDragHint: "Drag map to place the crosshair on your exact room corner",
      mapRecenterBtn: "Recenter GPS",
      mapLockedNorthBadge: "North-Up",
      mapOfflineFallbackTitle: "Offline Geodesic Grid",
      mapOfflineFallbackBody:
        "Aerial tiles unavailable offline — align the golden ray against your wall using True North.",
      sunModeLabel: "Face Sun",
      shadowModeLabel: "Shadow Mode",
      sunInstructions:
        "Rotate your phone horizontally until the Sun marker points toward the real sun. The golden Kaaba ray then points to Qibla.",
      shadowInstructions:
        "Hold a pen vertically in sunlight and align the dashed Shadow line with its shadow. The golden ray then points to Qibla.",
      sunAzimuthLabel: "Sun azimuth",
      sunElevationLabel: "Elevation",
      sunZenithWarn:
        "Sun is nearly overhead (> 82°) — shadows are too short right now. Use Satellite Map or wait 20 minutes.",
      sunNightWarn:
        "Sun is below the horizon — use the Compass or Satellite Rooftop Map.",
      istiwaAzamNotice:
        "Istiwa A'zam window (May 28 / Jul 16) — shadows near solar noon align directly with the Kaaba.",
      refreshGpsBtn: "Lock GPS",
      locatingBtn: "Locating...",
    },
    alerts: {
      screenTitle: "Tactile Nudges & Timer",
      screenSubtitle:
        "Quiet, unmistakable vibrations on your phone and Wear OS watch — no disruptive adhan audio.",
      phoneVibrationsTitle: "Phone custom vibrations",
      phoneVibrationsSub:
        "Plays Noon's direct hardware pattern instead of default system buzz",
      liveCountdownTitle: "Live countdown notification",
      liveCountdownSub:
        "Quiet ticking timer to the next prayer in your shade & lock screen",
      pinCountdownLabel: "Pin timer in notification shade (non-dismissible)",
      vibrationChannelLabel: "Vibration channel",
      channelPocketStrong: "Pocket strong",
      channelQuietMute: "Quiet (follows mute)",
      silentDndDisclosure:
        "When enabled, your phone will vibrate for prayer alerts even when Silent Mode or Do Not Disturb is turned on.",
      silentDndDetail:
        "Uses Android's Alarm vibration channel so prayer alerts vibrate through Silent Mode and standard Do Not Disturb (Alarms allowed). On strict \"Total Silence\" DND, tap below to enable Override Do Not Disturb for Noon's prayer channel.",
      openChannelOverrideBtn: "Open DND channel override",
      mutedWarningBanner:
        "Phone notifications are muted (Silent, DND, or watch phone-mute). Switch to Pocket strong so prayer nudges still vibrate.",
      switchActionBtn: "Switch",
      allowNotifBanner:
        "Allow notifications to show the live countdown timer & quiet prayer banners.",
      allowActionBtn: "Allow",
      exactAlarmOffBanner:
        "Exact alarm permission off — reminders use battery-saving approximate timing.",
      enableActionBtn: "Enable",
      tactileStylesHeading: "TACTILE SIGNATURE STYLE (TAP TO FEEL)",
      signatureGroupHeading: "CLASSIC & SIGNATURE (6)",
      studioGroupHeading: "MUSICAL STUDIO MOTIFS (5 NEW)",
      activeBadge: "Active",
      playFullArcBtn: "Play 3-Part Arc",
      stopPreviewBtn: "Stop",
      stageShortPre: "Pre",
      stageShortWaktu: "Waktu",
      stageShortPost: "Post",
      strengthHeading: "Vibration strength",
      strengthLabels: {
        soft: "Soft",
        balanced: "Balanced",
        amplified: "Amplified",
      },
      classicFixedStrengthHint:
        "Noon Classic uses its locked 970 ms waveform timing.",
      reducedSensoryTitle: "Reduced-sensory haptics",
      reducedSensorySub:
        "Replaces expressive curves & spin with a brief, gentle tap",
      lowFidelityNotice:
        "This phone's vibration motor uses basic playback — Noon automatically adapts patterns for crispness without harsh buzzing.",
      watchStylePrefix: "Wear OS watch style",
      matchPhoneLabel: "Match phone",
      allPrayersTab: "All prayers",
      perPrayerTab: "Per prayer",
      prePrayerTitle: "Pre-prayer reminder",
      waktuTitle: "Prayer time (Waktu)",
      postPrayerTitle: "Post-prayer reminder",
      minBeforeSuffix: "min before",
      minAfterSuffix: "min after",
      collisionHint: "Within 1 min of Waktu — only the Waktu rhythm will play",
      feelOnPhone: "Feel on Phone",
      feelOnWatch: "Feel on Watch",
      obligatoryHeading: "OBLIGATORY PRAYERS",
      optionalEventsPrefix: "Optional events",
      optionalEventsSub: "Display-only by default · tap to opt in",
      wearSyncPrefix: "Wear OS sync",
      profiles: {
        noon_classic: {
          category: "Classic · Default",
          tagline: "Canonical 970 ms signature — unmistakable long & short cadence",
          bestFor: "Default · Pocket & wrist clarity",
        },
        zenith_chime: {
          category: "Balanced",
          tagline: "Crisp double chime, radiant summit tap, and poised closing echo",
          bestFor: "Everyday refined balance",
        },
        coin_spin: {
          category: "Expressive",
          tagline: "Crisp flick, spinning metallic cadence, deceleration & soft settle",
          bestFor: "Playful precision without noise",
        },
        silk_breath: {
          category: "Gentle",
          tagline: "Soft low-sharpness cushioned swells with feathered quiet release",
          bestFor: "Frequent daily comfort & masjid",
        },
        dewdrop_tap: {
          category: "Crisp · Airy",
          tagline: "Glassy staccato droplet plinks — silent on desks, crisp in hand",
          bestFor: "Offices, study & libraries",
        },
        heartbeat_nudge: {
          category: "Firm · Clear",
          tagline: "Warm lub-dub pocket rhythm with crisp thud clarity, zero harsh buzz",
          bestFor: "Active pocket carry",
        },
        noor: {
          category: "Studio · Gentle",
          tagline: "Gentle rising light — soft three-note major arpeggio & mirror return",
          bestFor: "Calm frequent daily reminders",
        },
        sakinah: {
          category: "Studio · Meditative",
          tagline: "Breathing wave — unhurried legato inhalation, crest & exhalation",
          bestFor: "Meditative organic stillness",
        },
        mizan: {
          category: "Studio · Balanced",
          tagline: "Balanced bell phrase — three rising chimes, centre bell, three descending",
          bestFor: "Architectural rhythmic poise",
        },
        safar: {
          category: "Studio · Expressive",
          tagline: "Travelling ripple — rolling short-short-long grace-note triplets",
          bestFor: "Animated tactile hill crests",
        },
        falak: {
          category: "Studio · Orbital",
          tagline: "Orbit and return — accelerating pulse ostinato to zenith & soft landing",
          bestFor: "Distinctive orbital motion feel",
        },
      },
    },
    quickSheet: {
      closeA11y: "Close alert settings",
      globalSwitchNote:
        "Editing this prayer switches offsets from All prayers to Per prayer.",
      tactileAlertsFor: "Tactile alerts for",
      activeOnPhoneWatch: "Active on phone and Wear OS",
      displayOnlySilent: "Display-only on schedule (silent)",
      offLabel: "Off",
      atLabel: "At",
      minBeforePrayer: "min before",
      minAfterPrayer: "min after",
      phoneBtn: "Phone",
      watchBtn: "Watch",
    },
    settings: {
      screenTitle: "Settings",
      languageHeading: "APP LANGUAGE",
      languageSub:
        "Updates interface text, Ayah 68:1 tafsir, notifications, and default prayer naming.",
      locationHeading: "LOCATION & AUTHORITY",
      detectGpsBtn: "Detect my zone via GPS",
      detectingGpsBtn: "Detecting zone...",
      quickZoneSwitch: "Quick zone switch",
      namingHeading: "PRAYER NAMING PRESET",
      namingOptions: {
        malaysia: "Malaysia",
        indonesia: "Indonesia",
        arabic: "العربية",
        english: "English",
        custom: "Custom",
      },
      hijriHeading: "HIJRI CALENDAR",
      dayTransitionTitle: "Day transition",
      transitionMaghrib: "At Maghrib (Sunset)",
      transitionMidnight: "At Midnight",
      moonsightingOffsetTitle: "Local moonsighting offset (days)",
      moonsightingDisclaimer:
        "Manual offsets adjust the Hijri display locally without claiming official authority endorsement.",
      appearanceHeading: "APPEARANCE & LAUNCH",
      themeDark: "Dark Obsidian",
      themeLight: "Light Paper",
      themeSystem: "System",
      expressLaunchTitle: "Express instant launch",
      expressLaunchSub: "Skip launch breath and open Schedule in under 300 ms",
      wearCompanionHeading: "WEAR OS COMPANION",
      watchDataLayerTitle: "Watch Data Layer Sync",
      syncWatchNowBtn: "Push 30-day schedule & alerts to Watch",
      aboutHeading: "ABOUT NOON",
      aboutTitle: "Noon (نٓ) · Time, felt. Faith, remembered.",
      aboutDescription:
        "Inspired by Surah Al-Qalam (68:1). Quiet tactile prayer nudges and honest Qibla for Android & Wear OS with a 30-day offline cache and zero watch GPS polling.",
      viewMorphBtn: "View Surah Al-Qalam (68:1) Emblem Morph",
      reopenSetupBtn: "Open setup & permissions readiness guide",
    },
    onboarding: {
      eyebrow: "NOON SETUP & READINESS",
      title: "Prayer, quietly present",
      subtitle:
        "Check your language, permissions, and vibration feel so prayer alerts work reliably even when your screen is locked.",
      stepLanguageTitle: "1. App language",
      stepAlertsTitle: "2. Prayer alerts & exact timing",
      stepAlertsSub:
        "Allow exact alarms so custom vibrations fire on the exact minute.",
      exactAlarmGranted: "Exact alarm timing is active",
      exactAlarmNeeded: "Exact alarms off — allow for on-time vibrations",
      exactAlarmAllowBtn: "Allow exact alarms",
      stepNotifTitle: "3. Notifications & live timer",
      stepNotifSub:
        "Shows quiet prayer banners and the ticking countdown timer in your notification shade.",
      notifGranted: "Notifications permission granted",
      notifAllowBtn: "Allow notifications",
      stepHapticTitle: "4. Preferred vibration style",
      stepHapticSub:
        "Defaults to Noon Classic (970 ms). Tap any style to feel it right away.",
      skipNote:
        "You can feel and customize all 11 tactile styles, strengths, and per-prayer offsets anytime in the Alerts tab.",
      skipBtn: "Skip for now",
      doneBtn: "Save & continue",
    },
    feedback: {
      wearReadyDefault: "Ready to sync with Wear OS",
      phoneMutedNotice:
        "Phone notifications are muted — switch to Pocket strong so prayer nudges vibrate",
      phoneMotorUnavailable: "Phone vibration hardware unavailable",
      gpsDeclined: "Location permission declined — select a zone manually",
      gpsFailed: "Could not lock GPS — keeping current zone",
      stageName: {
        pre: "Pre-prayer",
        waktu: "Waktu",
        post: "Post-prayer",
      },
      playingOnPhone: (name, stage) => `Playing ${name} · ${stage} on phone`,
      playingFullArc: (name) => `Playing ${name} · Full 3-Part Arc`,
      zoneUpdated: (zone, auth) => `Zone updated to ${zone} · ${auth}`,
      zoneConfirmed: (zone, auth) => `Confirmed current zone: ${zone} · ${auth}`,
      travelAutoUpdated: (zone, auth) =>
        `Location moved — updated schedule to ${zone} · ${auth}`,
      updatingStatus: (zone, auth) => `Updating ${zone} · ${auth}...`,
    },
  },

  ms: {
    tabs: {
      schedule: "Jadual",
      qibla: "Kiblat",
      alerts: "Isyarat",
      settings: "Tetapan",
    },
    schedule: {
      nextPrayer: "SOLAT SETERUSNYA",
      daylight: "Siang",
      nightSky: "Malam",
      waktu: "Waktu",
      elapsedSuffix: "berlalu",
      todaysTimetable: "JADUAL HARI INI",
      tapAnyRow: "Sentuh baris untuk isyarat",
      nextBadge: "Seterusnya",
      unavailableTitle: "Jadual tidak tersedia",
      pullDownFetchHint: "Tarik ke bawah untuk memuatkan waktu solat.",
      estimateTag: "Anggaran",
      adjustedTag: "Dilaras",
      offlineEstimateBody:
        "Anggaran luar talian (Subuh 20° / Isyak 18°). Jadual rasmi pulih apabila dalam talian.",
      cachedBannerBody: "Memaparkan jadual tersimpan. Tarik ke bawah untuk segar semula.",
      dismissNoticeA11y: "Tutup notis perubahan zon",
    },
    qibla: {
      screenTitle: "Arah Kiblat",
      screenSubtitle:
        "Kompas jujur bersensor, peta bumbung satelit Utara-Atas, dan pengesahan matahari luar talian.",
      modeCompass: "Kompas",
      modeMap: "Peta Satelit",
      modeSun: "Matahari",
      qiblaBearingLabel: "Kiblat",
      distanceLabel: "Jarak",
      fieldLabel: "Medan magnet",
      accuracyLabel: "Ketidakpastian",
      trueNorthLabel: "Utara Sebenar",
      alignedEmerald: "Tepat ke Arah Kiblat",
      turnRightHint: "Pusing ke kanan",
      turnLeftHint: "Pusing ke kiri",
      trustHigh: "Sensor disahkan · Utara Sebenar",
      trustTilt: "Pegang telefon rata untuk bacaan tepat",
      trustCaution: "Gangguan magnet sederhana berdekatan",
      trustCompromised: "Gangguan magnet dikesan",
      trustNoHardware: "Tiada sensor kompas pada peranti ini",
      tiltInstruction: "Letakkan buih emas di tengah gelang.",
      magneticInterferenceHint:
        "Jauhkan daripada bingkai besi, magnet atau sarung bermagnet — atau sahkan dengan Peta Satelit di bawah.",
      openMapVerifyBtn: "Sahkan di Peta Satelit",
      calibrateTitle: "Kalibrasi kompas",
      calibrateBody:
        "Gerakkan telefon membentuk angka 8 secara perlahan tiga kali jauh daripada logam.",
      showDetails: "Telemetri sensor",
      hideDetails: "Sembunyi telemetri",
      haramNearTitle: "Di kawasan Masjidil Haram",
      haramNearBody:
        "Anda berada dalam lingkungan 500 m dari Kaabah. Hadapkan wajah terus ke Kaabah.",
      mapSatelliteLabel: "Satelit",
      mapStreetLabel: "Jalan",
      mapDragHint: "Seret peta untuk meletakkan penanda tepat pada bilik anda",
      mapRecenterBtn: "Pusat GPS",
      mapLockedNorthBadge: "Utara-Atas",
      mapOfflineFallbackTitle: "Grid Geodesik Luar Talian",
      mapOfflineFallbackBody:
        "Peta udara tiada tanpa internet — jajar garis emas dengan dinding mengikut Utara Sebenar.",
      sunModeLabel: "Arah Matahari",
      shadowModeLabel: "Mod Bayang",
      sunInstructions:
        "Pusing telefon secara mendatar sehingga penanda Matahari menghala ke matahari sebenar. Garis emas Kaabah menunjukkan Kiblat.",
      shadowInstructions:
        "Dirikan pen di bawah cahaya matahari dan jajarkan garisan Bayang putus-putus dengan bayangnya. Garis emas menunjukkan Kiblat.",
      sunAzimuthLabel: "Azimut matahari",
      sunElevationLabel: "Altitud",
      sunZenithWarn:
        "Matahari hampir tegak di atas kepala (> 82°) — bayang terlalu pendek. Guna Peta Satelit atau tunggu 20 minit.",
      sunNightWarn:
        "Matahari di bawah ufuk — gunakan Kompas atau Peta Bumbung Satelit.",
      istiwaAzamNotice:
        "Tempoh Istiwa A'zam (28 Mei / 16 Jul) — bayang tengah hari menghala terus ke Kaabah.",
      refreshGpsBtn: "Kunci GPS",
      locatingBtn: "Mengesan...",
    },
    alerts: {
      screenTitle: "Getaran Solat & Pemasa",
      screenSubtitle:
        "Getaran senyap yang jelas pada telefon dan jam Wear OS — tanpa bunyi azan yang mengganggu.",
      phoneVibrationsTitle: "Getaran khas telefon",
      phoneVibrationsSub:
        "Memainkan corak getaran perkakasan Noon menggantikan getaran biasa sistem",
      liveCountdownTitle: "Notifikasi kiraan detik langsung",
      liveCountdownSub:
        "Pemasa senyap menuju waktu solat seterusnya pada skrin kunci",
      pinCountdownLabel: "Semat pemasa di ruang notifikasi (kekal)",
      vibrationChannelLabel: "Saluran getaran",
      channelPocketStrong: "Kuat di poket",
      channelQuietMute: "Senyap (ikut bisu)",
      silentDndDisclosure:
        "Apabila diaktifkan, telefon anda akan bergetar untuk isyarat solat walaupun Mod Senyap atau Jangan Ganggu (DND) dihidupkan.",
      silentDndDetail:
        "Menggunakan saluran getaran Penggera Android supaya isyarat solat tetap bergetar dalam Mod Senyap dan DND biasa (Penggera dibenarkan). Untuk DND \"Senyap Sepenuhnya\", sentuh di bawah untuk hidupkan Abaikan Jangan Ganggu bagi saluran Noon.",
      openChannelOverrideBtn: "Buka tetapan saluran DND",
      mutedWarningBanner:
        "Notifikasi telefon dibisukan (Senyap, DND, atau mod senyap jam). Tukar ke Kuat di poket supaya isyarat solat tetap bergetar.",
      switchActionBtn: "Tukar",
      allowNotifBanner:
        "Benarkan notifikasi untuk memaparkan pemasa langsung & sepanduk solat senyap.",
      allowActionBtn: "Benarkan",
      exactAlarmOffBanner:
        "Kebenaran penggera tepat dimatikan — peringatan menggunakan masa anggaran jimat bateri.",
      enableActionBtn: "Aktifkan",
      tactileStylesHeading: "GAYA GETARAN KHAS (SENTUH UNTUK RASA)",
      signatureGroupHeading: "KLASIK & TANDATANGAN (6)",
      studioGroupHeading: "MOTIF STUDIO MUZIKAL (5 BAHARU)",
      activeBadge: "Aktif",
      playFullArcBtn: "Mainkan 3 Peringkat",
      stopPreviewBtn: "Henti",
      stageShortPre: "Pra",
      stageShortWaktu: "Waktu",
      stageShortPost: "Pasca",
      strengthHeading: "Kekuatan getaran",
      strengthLabels: {
        soft: "Lembut",
        balanced: "Seimbang",
        amplified: "Kuat",
      },
      classicFixedStrengthHint:
        "Noon Classic mengekalkan corak kanonik 970 ms yang tetap.",
      reducedSensoryTitle: "Mod getaran lembut (kurang sensori)",
      reducedSensorySub:
        "Menukar lengkung & putaran kepada ketukan ringkas yang tenang",
      lowFidelityNotice:
        "Motor getaran telefon ini asas — Noon melaras corak secara automatik agar kekal jelas tanpa bunyi kasar.",
      watchStylePrefix: "Gaya jam Wear OS",
      matchPhoneLabel: "Ikut telefon",
      allPrayersTab: "Semua solat",
      perPrayerTab: "Setiap solat",
      prePrayerTitle: "Peringatan pra-solat",
      waktuTitle: "Masuk waktu (Waktu)",
      postPrayerTitle: "Peringatan pasca-solat",
      minBeforeSuffix: "min sebelum",
      minAfterSuffix: "min selepas",
      collisionHint:
        "Dalam 1 minit dari Waktu — hanya corak Waktu akan dimainkan",
      feelOnPhone: "Rasa di Telefon",
      feelOnWatch: "Rasa di Jam",
      obligatoryHeading: "SOLAT FARDHU",
      optionalEventsPrefix: "Peristiwa pilihan",
      optionalEventsSub: "Paparan sahaja secara lalai · sentuh untuk aktifkan",
      wearSyncPrefix: "Segerak Wear OS",
      profiles: {
        noon_classic: {
          category: "Klasik · Lalai",
          tagline: "Corak kanonik 970 ms — rentak panjang & pendek yang amat jelas",
          bestFor: "Lalai · Kejelasan poket & pergelangan tangan",
        },
        zenith_chime: {
          category: "Seimbang",
          tagline: "Loceng berganda tajam, puncak terang dan gema penutup tenang",
          bestFor: "Keseimbangan halus harian",
        },
        coin_spin: {
          category: "Ekspresif",
          tagline: "Jentikan kemas, irama putaran syiling, perlahan & henti lembut",
          bestFor: "Ketepatan berirama tanpa bising",
        },
        silk_breath: {
          category: "Lembut",
          tagline: "Alunan beralas lembut dengan pelepasan halus yang tenang",
          bestFor: "Keselesaan harian & di masjid",
        },
        dewdrop_tap: {
          category: "Halus · Ringan",
          tagline: "Ketukan titisan embun berkilau — senyap di meja, jelas di tangan",
          bestFor: "Pejabat, belajar & perpustakaan",
        },
        heartbeat_nudge: {
          category: "Tegas · Jelas",
          tagline: "Rentak degupan hangat yang mantap di poket tanpa dengung kasar",
          bestFor: "Aktiviti harian & dalam poket",
        },
        noor: {
          category: "Studio · Lembut",
          tagline: "Cahaya terbit — arpeggio tiga nota menaik dan pantulan pulang",
          bestFor: "Peringatan harian yang damai",
        },
        sakinah: {
          category: "Studio · Tenang",
          tagline: "Ombak nafas — alunan legato perlahan, puncak dan hembusan tenang",
          bestFor: "Ketenangan organik mendalam",
        },
        mizan: {
          category: "Studio · Seimbang",
          tagline: "Frasa loceng seimbang — tiga naik, puncak tengah, tiga turun",
          bestFor: "Irama teratur dan harmoni",
        },
        safar: {
          category: "Studio · Ekspresif",
          tagline: "Riak perjalanan — triplet pendek-pendek-panjang yang beralun",
          bestFor: "Rasa puncak berirama dinamik",
        },
        falak: {
          category: "Studio · Orbit",
          tagline: "Orbit dan pulang — denyutan semakin laju ke puncak & mendarat lembut",
          bestFor: "Rasa pergerakan orbit yang unik",
        },
      },
    },
    quickSheet: {
      closeA11y: "Tutup tetapan isyarat",
      globalSwitchNote:
        "Mengubah solat ini akan menukar tetapan daripada Semua solat kepada Setiap solat.",
      tactileAlertsFor: "Isyarat getaran untuk",
      activeOnPhoneWatch: "Aktif pada telefon dan Wear OS",
      displayOnlySilent: "Paparan jadual sahaja (senyap)",
      offLabel: "Mati",
      atLabel: "Pada",
      minBeforePrayer: "min sebelum",
      minAfterPrayer: "min selepas",
      phoneBtn: "Telefon",
      watchBtn: "Jam",
    },
    settings: {
      screenTitle: "Tetapan",
      languageHeading: "BAHASA APLIKASI",
      languageSub:
        "Mengemas kini teks antaramuka, tafsir Ayat 68:1, notifikasi dan nama waktu solat.",
      locationHeading: "LOKASI & ZON SOLAT",
      detectGpsBtn: "Kesan zon saya melalui GPS",
      detectingGpsBtn: "Mengesan zon...",
      quickZoneSwitch: "Tukar zon pantas",
      namingHeading: "NAMA WAKTU SOLAT",
      namingOptions: {
        malaysia: "Malaysia",
        indonesia: "Indonesia",
        arabic: "العربية",
        english: "Inggeris",
        custom: "Tersuai",
      },
      hijriHeading: "KALENDAR HIJRAH",
      dayTransitionTitle: "Pertukaran hari",
      transitionMaghrib: "Ketika Maghrib (Terbenam)",
      transitionMidnight: "Tengah Malam",
      moonsightingOffsetTitle: "Pelarasan anak bulan tempatan (hari)",
      moonsightingDisclaimer:
        "Pelarasan manual mengubah paparan Hijrah pada peranti tanpa mendakwa pengesahan rasmi pihak berkuasa.",
      appearanceHeading: "PAPARAN & PELANCARAN",
      themeDark: "Obsidian Gelap",
      themeLight: "Kertas Cerah",
      themeSystem: "Sistem",
      expressLaunchTitle: "Pelancaran pantas",
      expressLaunchSub: "Langkau animasi pelancaran dan buka Jadual (< 300 ms)",
      wearCompanionHeading: "JAM WEAR OS",
      watchDataLayerTitle: "Segerak Lapisan Data Jam",
      syncWatchNowBtn: "Hantar jadual 30 hari & isyarat ke Jam",
      aboutHeading: "TENTANG NOON",
      aboutTitle: "Noon (نٓ) · Waktu dirasai, solat diingati.",
      aboutDescription:
        "Diinspirasikan daripada Surah Al-Qalam (68:1). Getaran solat tenang dan Kiblat jujur untuk Android & Wear OS dengan simpanan luar talian 30 hari tanpa GPS jam.",
      viewMorphBtn: "Lihat Morfologi Surah Al-Qalam (68:1)",
      reopenSetupBtn: "Buka panduan persediaan & kebenaran",
    },
    onboarding: {
      eyebrow: "PERSEDIAAN NOON",
      title: "Waktu dirasai, solat diingati",
      subtitle:
        "Sahkan bahasa, kebenaran dan gaya getaran supaya isyarat solat berfungsi tepat walaupun skrin dikunci.",
      stepLanguageTitle: "1. Bahasa aplikasi",
      stepAlertsTitle: "2. Isyarat solat & penggera tepat",
      stepAlertsSub:
        "Benarkan penggera tepat supaya getaran khas berbunyi tepat pada waktunya.",
      exactAlarmGranted: "Penggera tepat telah aktif",
      exactAlarmNeeded: "Penggera tepat dimatikan — benarkan untuk ketepatan masa",
      exactAlarmAllowBtn: "Benarkan penggera tepat",
      stepNotifTitle: "3. Notifikasi & pemasa langsung",
      stepNotifSub:
        "Memaparkan sepanduk solat senyap dan pemasa kiraan detik langsung.",
      notifGranted: "Kebenaran notifikasi diberikan",
      notifAllowBtn: "Benarkan notifikasi",
      stepHapticTitle: "4. Gaya getaran pilihan",
      stepHapticSub:
        "Lalai ialah Noon Classic (970 ms). Sentuh mana-mana gaya untuk merasainya.",
      skipNote:
        "Anda boleh mencuba dan mengubah semua 11 gaya getaran pada bila-bila masa di tab Isyarat.",
      skipBtn: "Langkau buat masa ini",
      doneBtn: "Simpan & teruskan",
    },
    feedback: {
      wearReadyDefault: "Sedia disegerak dengan Wear OS",
      phoneMutedNotice:
        "Notifikasi telefon dibisukan — tukar ke Kuat di poket supaya isyarat solat bergetar",
      phoneMotorUnavailable: "Perkakasan getaran telefon tidak tersedia",
      gpsDeclined: "Kebenaran lokasi ditolak — pilih zon secara manual",
      gpsFailed: "Tidak dapat mengunci GPS — mengekalkan zon semasa",
      stageName: {
        pre: "Pra-solat",
        waktu: "Waktu",
        post: "Pasca-solat",
      },
      playingOnPhone: (name, stage) => `Memainkan ${name} · ${stage} di telefon`,
      playingFullArc: (name) => `Memainkan ${name} · 3 Peringkat Penuh`,
      zoneUpdated: (zone, auth) => `Zon dikemas kini ke ${zone} · ${auth}`,
      zoneConfirmed: (zone, auth) => `Zon semasa disahkan: ${zone} · ${auth}`,
      travelAutoUpdated: (zone, auth) =>
        `Lokasi berubah — jadual dikemas kini ke ${zone} · ${auth}`,
      updatingStatus: (zone, auth) => `Mengemas kini ${zone} · ${auth}...`,
    },
  },

  id: {
    tabs: {
      schedule: "Jadwal",
      qibla: "Kiblat",
      alerts: "Pengingat",
      settings: "Pengaturan",
    },
    schedule: {
      nextPrayer: "SALAT BERIKUTNYA",
      daylight: "Siang",
      nightSky: "Malam",
      waktu: "Waktu",
      elapsedSuffix: "berlalu",
      todaysTimetable: "JADWAL HARI INI",
      tapAnyRow: "Ketuk baris untuk pengingat",
      nextBadge: "Berikutnya",
      unavailableTitle: "Jadwal tidak tersedia",
      pullDownFetchHint: "Tarik ke bawah untuk memuat waktu salat.",
      estimateTag: "Estimasi",
      adjustedTag: "Disesuaikan",
      offlineEstimateBody:
        "Estimasi luring (Subuh 20° / Isya 18°). Jadwal resmi kembali saat terhubung.",
      cachedBannerBody: "Menampilkan jadwal tersimpan. Tarik ke bawah untuk perbarui.",
      dismissNoticeA11y: "Tutup pemberitahuan perubahan zona",
    },
    qibla: {
      screenTitle: "Arah Kiblat",
      screenSubtitle:
        "Kompas sensor jujur, peta atap satelit Utara-Atas, dan verifikasi matahari luring.",
      modeCompass: "Kompas",
      modeMap: "Peta Satelit",
      modeSun: "Matahari",
      qiblaBearingLabel: "Kiblat",
      distanceLabel: "Jarak",
      fieldLabel: "Medan magnet",
      accuracyLabel: "Ketidakpastian",
      trueNorthLabel: "Utara Sejati",
      alignedEmerald: "Sejajar Arah Kiblat",
      turnRightHint: "Putar ke kanan",
      turnLeftHint: "Putar ke kiri",
      trustHigh: "Sensor terverifikasi · Utara Sejati",
      trustTilt: "Pegang ponsel datar agar arah akurat",
      trustCaution: "Distorsi magnet sedang di sekitar",
      trustCompromised: "Gangguan magnet terdeteksi",
      trustNoHardware: "Tidak ada sensor kompas di perangkat ini",
      tiltInstruction: "Posisikan gelembung emas di tengah lingkaran.",
      magneticInterferenceHint:
        "Menjauhlah dari rangka besi, magnet, atau casing bermagnet — atau verifikasi di Peta Satelit di bawah.",
      openMapVerifyBtn: "Verifikasi di Peta Satelit",
      calibrateTitle: "Kalibrasi kompas",
      calibrateBody:
        "Gerakkan ponsel membentuk angka 8 secara perlahan tiga kali menjauhi benda logam.",
      showDetails: "Telemetri sensor",
      hideDetails: "Sembunyikan telemetri",
      haramNearTitle: "Di sekitar Masjidil Haram",
      haramNearBody:
        "Anda berada dalam radius 500 m dari Ka'bah. Hadap langsung ke arah Ka'bah.",
      mapSatelliteLabel: "Satelit",
      mapStreetLabel: "Jalan",
      mapDragHint: "Geser peta agar tanda silang tepat di sudut ruangan Anda",
      mapRecenterBtn: "Pusatkan GPS",
      mapLockedNorthBadge: "Utara-Atas",
      mapOfflineFallbackTitle: "Grid Geodesik Luring",
      mapOfflineFallbackBody:
        "Peta udara tidak tersedia luring — sejajarkan garis emas dengan dinding memakai Utara Sejati.",
      sunModeLabel: "Arah Matahari",
      shadowModeLabel: "Mode Bayangan",
      sunInstructions:
        "Putar ponsel mendatar hingga penanda Matahari mengarah ke matahari asli. Garis emas Ka'bah menunjuk Kiblat.",
      shadowInstructions:
        "Tegakkan pena di bawah sinar matahari lalu sejajarkan garis Bayangan putus-putus dengan bayangannya. Garis emas menunjuk Kiblat.",
      sunAzimuthLabel: "Azimut matahari",
      sunElevationLabel: "Ketinggian",
      sunZenithWarn:
        "Matahari hampir tepat di atas kepala (> 82°) — bayangan terlalu pendek. Gunakan Peta Satelit atau tunggu 20 menit.",
      sunNightWarn:
        "Matahari di bawah ufuk — gunakan Kompas atau Peta Atap Satelit.",
      istiwaAzamNotice:
        "Momen Istiwa A'zam (28 Mei / 16 Jul) — bayangan siang hari sejajar langsung menuju Ka'bah.",
      refreshGpsBtn: "Kunci GPS",
      locatingBtn: "Mencari...",
    },
    alerts: {
      screenTitle: "Getaran Salat & Timer",
      screenSubtitle:
        "Getaran hening yang terasa jelas di ponsel dan jam Wear OS — tanpa suara azan yang mengganggu.",
      phoneVibrationsTitle: "Getaran khusus ponsel",
      phoneVibrationsSub:
        "Memutar pola getaran perangkat keras Noon menggantikan getaran bawaan sistem",
      liveCountdownTitle: "Notifikasi hitung mundur langsung",
      liveCountdownSub:
        "Timer hening menuju waktu salat berikutnya di layar kunci",
      pinCountdownLabel: "Sematkan timer di bilah notifikasi",
      vibrationChannelLabel: "Saluran getaran",
      channelPocketStrong: "Kuat di saku",
      channelQuietMute: "Hening (ikuti bisu)",
      silentDndDisclosure:
        "Saat diaktifkan, ponsel Anda akan bergetar untuk pengingat salat meskipun Mode Hening atau Jangan Ganggu (DND) aktif.",
      silentDndDetail:
        "Menggunakan saluran getaran Alarm Android agar pengingat salat tetap bergetar saat Mode Hening dan DND standar (Alarm diizinkan). Untuk DND \"Hening Total\", ketuk di bawah untuk mengaktifkan Abaikan Jangan Ganggu pada saluran Noon.",
      openChannelOverrideBtn: "Buka pengaturan saluran DND",
      mutedWarningBanner:
        "Notifikasi ponsel dibisukan (Hening, DND, atau mode bisu jam). Ubah ke Kuat di saku agar pengingat salat tetap bergetar.",
      switchActionBtn: "Ubah",
      allowNotifBanner:
        "Izinkan notifikasi untuk menampilkan timer hitung mundur & banner salat hening.",
      allowActionBtn: "Izinkan",
      exactAlarmOffBanner:
        "Izin alarm tepat nonaktif — pengingat memakai waktu perkiraan hemat baterai.",
      enableActionBtn: "Aktifkan",
      tactileStylesHeading: "GAYA GETARAN KHAS (KETUK UNTUK RASAKAN)",
      signatureGroupHeading: "KLASIK & TANDA KHAS (6)",
      studioGroupHeading: "MOTIF STUDIO MUSIKAL (5 BARU)",
      activeBadge: "Aktif",
      playFullArcBtn: "Putar 3 Tahap",
      stopPreviewBtn: "Henti",
      stageShortPre: "Pra",
      stageShortWaktu: "Waktu",
      stageShortPost: "Pasca",
      strengthHeading: "Kekuatan getaran",
      strengthLabels: {
        soft: "Lembut",
        balanced: "Seimbang",
        amplified: "Kuat",
      },
      classicFixedStrengthHint:
        "Noon Classic mempertahankan pola kanonik 970 ms yang tetap.",
      reducedSensoryTitle: "Mode getaran lembut (minim sensori)",
      reducedSensorySub:
        "Mengganti kurva & putaran dengan ketukan singkat yang tenang",
      lowFidelityNotice:
        "Motor getaran ponsel ini standar — Noon menyesuaikan pola otomatis agar tetap rapi tanpa dengungan kasar.",
      watchStylePrefix: "Gaya jam Wear OS",
      matchPhoneLabel: "Ikuti ponsel",
      allPrayersTab: "Semua salat",
      perPrayerTab: "Per salat",
      prePrayerTitle: "Pengingat pra-salat",
      waktuTitle: "Masuk waktu (Waktu)",
      postPrayerTitle: "Pengingat pasca-salat",
      minBeforeSuffix: "mnt sebelum",
      minAfterSuffix: "mnt sesudah",
      collisionHint:
        "Dalam 1 menit dari Waktu — hanya irama Waktu yang akan diputar",
      feelOnPhone: "Rasakan di Ponsel",
      feelOnWatch: "Rasakan di Jam",
      obligatoryHeading: "SALAT WAJIB",
      optionalEventsPrefix: "Peristiwa opsional",
      optionalEventsSub: "Tampilan saja secara bawaan · ketuk untuk aktifkan",
      wearSyncPrefix: "Sinkron Wear OS",
      profiles: {
        noon_classic: {
          category: "Klasik · Bawaan",
          tagline: "Pola kanonik 970 ms — irama panjang & pendek yang sangat jelas",
          bestFor: "Bawaan · Kejelasan saku & pergelangan",
        },
        zenith_chime: {
          category: "Seimbang",
          tagline: "Dentingan ganda jernih, puncak terang, dan gema penutup tenang",
          bestFor: "Keseimbangan harian yang halus",
        },
        coin_spin: {
          category: "Ekspresif",
          tagline: "Jentikan tajam, ritme koin berputar, melambat & berhenti lembut",
          bestFor: "Presisi ceria tanpa berisik",
        },
        silk_breath: {
          category: "Lembut",
          tagline: "Alunan empuk lembut dengan pelepasan halus yang menenangkan",
          bestFor: "Kenyamanan harian & di masjid",
        },
        dewdrop_tap: {
          category: "Jernih · Ringan",
          tagline: "Ketukan tetes embun bening — hening di meja, tegas di tangan",
          bestFor: "Kantor, belajar & perpustakaan",
        },
        heartbeat_nudge: {
          category: "Mantap · Jelas",
          tagline: "Irama detak hangat yang terasa jelas di saku tanpa dengung kasar",
          bestFor: "Mobilitas harian di saku",
        },
        noor: {
          category: "Studio · Lembut",
          tagline: "Cahaya terbit — arpeggio tiga nada naik lalu kembali cermin",
          bestFor: "Pengingat harian yang damai",
        },
        sakinah: {
          category: "Studio · Meditatif",
          tagline: "Gelombang napas — tarikan legato tenang, puncak & hembusan",
          bestFor: "Ketenangan organik mendalam",
        },
        mizan: {
          category: "Studio · Seimbang",
          tagline: "Frasa lonceng seimbang — tiga naik, lonceng pusat, tiga turun",
          bestFor: "Ketenangan ritme yang presisi",
        },
        safar: {
          category: "Studio · Ekspresif",
          tagline: "Riak perjalanan — triplet pendek-pendek-panjang yang mengalir",
          bestFor: "Sensasi bukit taktil yang hidup",
        },
        falak: {
          category: "Studio · Orbital",
          tagline: "Orbit dan kembali — denyut makin cepat ke puncak & mendarat lembut",
          bestFor: "Sensasi gerak orbit yang khas",
        },
      },
    },
    quickSheet: {
      closeA11y: "Tutup pengaturan pengingat",
      globalSwitchNote:
        "Mengubah salat ini mengalihkan pengaturan dari Semua salat ke Per salat.",
      tactileAlertsFor: "Getaran pengingat untuk",
      activeOnPhoneWatch: "Aktif di ponsel dan Wear OS",
      displayOnlySilent: "Tampilan jadwal saja (hening)",
      offLabel: "Mati",
      atLabel: "Pukul",
      minBeforePrayer: "mnt sebelum",
      minAfterPrayer: "mnt sesudah",
      phoneBtn: "Ponsel",
      watchBtn: "Jam",
    },
    settings: {
      screenTitle: "Pengaturan",
      languageHeading: "BAHASA APLIKASI",
      languageSub:
        "Memperbarui bahasa antarmuka, tafsir Ayat 68:1, notifikasi, dan nama waktu salat.",
      locationHeading: "LOKASI & OTORITAS",
      detectGpsBtn: "Deteksi zona lewat GPS",
      detectingGpsBtn: "Mendeteksi zona...",
      quickZoneSwitch: "Pilih zona cepat",
      namingHeading: "NAMA WAKTU SALAT",
      namingOptions: {
        malaysia: "Malaysia",
        indonesia: "Indonesia",
        arabic: "العربية",
        english: "Inggris",
        custom: "Kustom",
      },
      hijriHeading: "KALENDER HIJRIAH",
      dayTransitionTitle: "Pergantian hari",
      transitionMaghrib: "Saat Maghrib (Terbenam)",
      transitionMidnight: "Tengah Malam",
      moonsightingOffsetTitle: "Penyesuaian rukyat lokal (hari)",
      moonsightingDisclaimer:
        "Penyesuaian manual mengubah tampilan Hijriah secara lokal tanpa mengklaim penetapan resmi otoritas.",
      appearanceHeading: "TAMPILAN & PELUNCURAN",
      themeDark: "Obsidian Gelap",
      themeLight: "Kertas Terang",
      themeSystem: "Sistem",
      expressLaunchTitle: "Peluncuran instan",
      expressLaunchSub: "Lewati animasi pembuka dan buka Jadwal (< 300 ms)",
      wearCompanionHeading: "JAM WEAR OS",
      watchDataLayerTitle: "Sinkronisasi Data Jam",
      syncWatchNowBtn: "Kirim jadwal 30 hari & pengingat ke Jam",
      aboutHeading: "TENTANG NOON",
      aboutTitle: "Noon (نٓ) · Waktu terasa, salat terjaga.",
      aboutDescription:
        "Terinspirasi dari Surah Al-Qalam (68:1). Pengingat getaran tenang dan Kiblat jujur untuk Android & Wear OS dengan cache luring 30 hari tanpa GPS jam.",
      viewMorphBtn: "Lihat Morfologi Surah Al-Qalam (68:1)",
      reopenSetupBtn: "Buka panduan persiapan & izin",
    },
    onboarding: {
      eyebrow: "PERSIAPAN NOON",
      title: "Waktu terasa, salat terjaga",
      subtitle:
        "Atur bahasa, izin, dan gaya getaran agar pengingat salat selalu bekerja meski layar terkunci.",
      stepLanguageTitle: "1. Bahasa aplikasi",
      stepAlertsTitle: "2. Pengingat salat & alarm tepat",
      stepAlertsSub:
        "Izinkan alarm tepat waktu agar getaran khusus berjalan di menit yang akurat.",
      exactAlarmGranted: "Alarm tepat waktu aktif",
      exactAlarmNeeded: "Alarm tepat nonaktif — izinkan untuk ketepatan waktu",
      exactAlarmAllowBtn: "Izinkan alarm tepat",
      stepNotifTitle: "3. Notifikasi & timer langsung",
      stepNotifSub:
        "Menampilkan banner salat hening dan timer hitung mundur langsung.",
      notifGranted: "Izin notifikasi diberikan",
      notifAllowBtn: "Izinkan notifikasi",
      stepHapticTitle: "4. Gaya getaran pilihan",
      stepHapticSub:
        "Bawaan adalah Noon Classic (970 ms). Ketuk gaya apa saja untuk merasakannya.",
      skipNote:
        "Anda dapat merasakan dan mengubah semua 11 gaya getaran kapan saja di tab Pengingat.",
      skipBtn: "Lewati dulu",
      doneBtn: "Simpan & lanjutkan",
    },
    feedback: {
      wearReadyDefault: "Siap disinkronkan ke Wear OS",
      phoneMutedNotice:
        "Notifikasi ponsel dibisukan — ubah ke Kuat di saku agar pengingat salat bergetar",
      phoneMotorUnavailable: "Perangkat keras getaran ponsel tidak tersedia",
      gpsDeclined: "Izin lokasi ditolak — pilih zona secara manual",
      gpsFailed: "Tidak dapat mengunci GPS — mempertahankan zona saat ini",
      stageName: {
        pre: "Pra-salat",
        waktu: "Waktu",
        post: "Pasca-salat",
      },
      playingOnPhone: (name, stage) => `Memutar ${name} · ${stage} di ponsel`,
      playingFullArc: (name) => `Memutar ${name} · 3 Tahap Penuh`,
      zoneUpdated: (zone, auth) => `Zona diperbarui ke ${zone} · ${auth}`,
      zoneConfirmed: (zone, auth) => `Zona saat ini terkonfirmasi: ${zone} · ${auth}`,
      travelAutoUpdated: (zone, auth) =>
        `Lokasi berpindah — jadwal diperbarui ke ${zone} · ${auth}`,
      updatingStatus: (zone, auth) => `Memperbarui ${zone} · ${auth}...`,
    },
  },

  ar: {
    tabs: {
      schedule: "المواقيت",
      qibla: "القبلة",
      alerts: "التنبيهات",
      settings: "الإعدادات",
    },
    schedule: {
      nextPrayer: "الصلاة القادمة",
      daylight: "النهار",
      nightSky: "الليل",
      waktu: "الوقت",
      elapsedSuffix: "منقضٍ",
      todaysTimetable: "مواقيت اليوم",
      tapAnyRow: "اضغط على أي صلاة للتنبيه",
      nextBadge: "القادمة",
      unavailableTitle: "المواقيت غير متاحة",
      pullDownFetchHint: "اسحب للأسفل لتحديث مواقيت الصلاة.",
      estimateTag: "تقديري",
      adjustedTag: "معدّل",
      offlineEstimateBody:
        "تقدير دون اتصال (الفجر 20° / العشاء 18°). سيعود الجدول الرسمي عند الاتصال.",
      cachedBannerBody: "عرض الجدول المحفوظ. اسحب للأسفل للتحديث.",
      dismissNoticeA11y: "إغلاق إشعار تغيير المنطقة",
    },
    qibla: {
      screenTitle: "اتجاه القبلة",
      screenSubtitle:
        "بوصلة صادقة بالمستشعرات، خريطة أقمار صناعية متجهة للشمال، وتحقق شمسي دون اتصال.",
      modeCompass: "البوصلة",
      modeMap: "خريطة القمر",
      modeSun: "الشمس",
      qiblaBearingLabel: "القبلة",
      distanceLabel: "المسافة",
      fieldLabel: "المجال المغناطيسي",
      accuracyLabel: "هامش الدقة",
      trueNorthLabel: "الشمال الحقيقي",
      alignedEmerald: "مُتَّجه نحو القبلة",
      turnRightHint: "استدر يميناً",
      turnLeftHint: "استدر يساراً",
      trustHigh: "المستشعر موثوق · الشمال الحقيقي",
      trustTilt: "أمسك الهاتف أفقياً لدقة الاتجاه",
      trustCaution: "تشويش مغناطيسي متوسط بالجوار",
      trustCompromised: "تم رصد تداخل مغناطيسي",
      trustNoHardware: "لا يوجد مستشعر بوصلة في هذا الجهاز",
      tiltInstruction: "اجعل الفقاعة الذهبية وسط الحلقة.",
      magneticInterferenceHint:
        "ابتعد عن المعادن أو المغناطيس أو الأغطية المغناطيسية — أو تحقق عبر خريطة القمر الصناعي أدناه.",
      openMapVerifyBtn: "تحقق عبر خريطة القمر",
      calibrateTitle: "معايرة البوصلة",
      calibrateBody:
        "حرّك هاتفك بلطف على شكل الرقم 8 ثلاث مرات بعيداً عن الأجسام المعدنية.",
      showDetails: "بيانات المستشعر",
      hideDetails: "إخفاء البيانات",
      haramNearTitle: "في رحاب المسجد الحرام",
      haramNearBody:
        "أنت على بُعد أقل من 500 متر من الكعبة المشرفة. استقبل الكعبة مباشرة بالعين.",
      mapSatelliteLabel: "قمر صناعي",
      mapStreetLabel: "شوارع",
      mapDragHint: "اسحب الخريطة لوضع المؤشر على موضعك الدقيق داخل الغرفة",
      mapRecenterBtn: "توسيط GPS",
      mapLockedNorthBadge: "الشمال للأعلى",
      mapOfflineFallbackTitle: "شبكة الاتجاه دون اتصال",
      mapOfflineFallbackBody:
        "صور الأقمار غير متوفرة دون إنترنت — قارن الشعاع الذهبي بالجدران وفق الشمال الحقيقي.",
      sunModeLabel: "نحو الشمس",
      shadowModeLabel: "وضع الظل",
      sunInstructions:
        "أدر الهاتف أفقياً حتى يشير رمز الشمس إلى الشمس الحقيقية، فيشير الشعاع الذهبي نحو القبلة.",
      shadowInstructions:
        "أوقف قلماً عمودياً في الشمس وطابق خط الظل المتقطع مع ظله، فيشير الشعاع الذهبي نحو القبلة.",
      sunAzimuthLabel: "سمت الشمس",
      sunElevationLabel: "الارتفاع",
      sunZenithWarn:
        "الشمس شبه عمودية (> 82°) — الظل قصير جداً حالياً. استخدم الخريطة أو انتظر 20 دقيقة.",
      sunNightWarn:
        "الشمس تحت الأفق — استخدم البوصلة أو خريطة الأقمار الصناعية.",
      istiwaAzamNotice:
        "موسم تعامد الشمس على الكعبة (28 مايو / 16 يوليو) — الظل وقت الزوال يتجه مباشرة للقبلة.",
      refreshGpsBtn: "تحديد GPS",
      locatingBtn: "جارٍ التحديد...",
    },
    alerts: {
      screenTitle: "الاهتزازات والمؤقت",
      screenSubtitle:
        "اهتزازات هادئة ومميزة على هاتفك وساعة Wear OS — دون صوت أذان مزعج.",
      phoneVibrationsTitle: "اهتزازات الهاتف المخصصة",
      phoneVibrationsSub:
        "تشغيل نمط نون المباشر عبر المحرك بدلاً من اهتزاز النظام المعتاد",
      liveCountdownTitle: "إشعار العد التنازلي المباشر",
      liveCountdownSub:
        "مؤقت هادئ للصلاة القادمة في شريط الإشعارات وشاشة القفل",
      pinCountdownLabel: "تثبيت المؤقت في شريط الإشعارات",
      vibrationChannelLabel: "قناة الاهتزاز",
      channelPocketStrong: "واضح في الجيب",
      channelQuietMute: "هادئ (يتبع الصامت)",
      silentDndDisclosure:
        "عند التفعيل، سيهتز هاتفك لتنبيهات الصلاة حتى عند تفعيل الوضع الصامت أو عدم الإزعاج.",
      silentDndDetail:
        "يستخدم قناة اهتزاز المنبه في أندرويد ليعمل في الوضع الصامت وعدم الإزعاج القياسي (عند السماح بالمنبهات). لوضع «الصمت التام»، اضغط أدناه لتفعيل تجاوز عدم الإزعاج لقناة نون.",
      openChannelOverrideBtn: "فتح إعدادات تجاوز عدم الإزعاج",
      mutedWarningBanner:
        "إشعارات الهاتف مكتومة (صامت أو عدم إزعاج). بدّل إلى «واضح في الجيب» لتصل اهتزازات الصلاة.",
      switchActionBtn: "تبديل",
      allowNotifBanner:
        "اسمح بالإشعارات لعرض مؤقت العد التنازلي المباشر وتنبيهات الصلاة الهادئة.",
      allowActionBtn: "سماح",
      exactAlarmOffBanner:
        "إذن المنبهات الدقيقة متوقف — تستخدم التنبيهات توقيتاً تقريبياً لتوفير البطارية.",
      enableActionBtn: "تفعيل",
      tactileStylesHeading: "أنماط الاهتزاز المميزة (اضغط للتجربة)",
      signatureGroupHeading: "الأنماط الكلاسيكية والمميزة (6)",
      studioGroupHeading: "أنماط الاستوديو الإيقاعية (5 جديدة)",
      activeBadge: "نشط",
      playFullArcBtn: "تجربة المراحل الثلاث",
      stopPreviewBtn: "إيقاف",
      stageShortPre: "قبل",
      stageShortWaktu: "الوقت",
      stageShortPost: "بعد",
      strengthHeading: "قوة الاهتزاز",
      strengthLabels: {
        soft: "لطيف",
        balanced: "متوازن",
        amplified: "قوي",
      },
      classicFixedStrengthHint:
        "يستخدم «Noon Classic» توقيته الأصلي الثابت (970 مللي ثانية).",
      reducedSensoryTitle: "وضع الاهتزاز اللطيف (تقليل الحساسية)",
      reducedSensorySub:
        "يستبدل المنحنيات والدوران بنقرة قصيرة وهادئة",
      lowFidelityNotice:
        "محرك الاهتزاز في هذا الهاتف أساسي — يكيّف نون الأنماط تلقائياً لتبقى واضحة دون ضجيج.",
      watchStylePrefix: "نمط ساعة Wear OS",
      matchPhoneLabel: "مطابقة الهاتف",
      allPrayersTab: "جميع الصلوات",
      perPrayerTab: "لكل صلاة",
      prePrayerTitle: "تنبيه قبل الصلاة",
      waktuTitle: "دخول الوقت",
      postPrayerTitle: "تذكير بعد الصلاة",
      minBeforeSuffix: "د قبل",
      minAfterSuffix: "د بعد",
      collisionHint:
        "خلال دقيقة من دخول الوقت — سيعمل نمط دخول الوقت فقط",
      feelOnPhone: "جرّب على الهاتف",
      feelOnWatch: "جرّب على الساعة",
      obligatoryHeading: "الصلوات المفروضة",
      optionalEventsPrefix: "مواقيت اختيارية",
      optionalEventsSub: "عرض فقط افتراضياً · اضغط للتفعيل",
      wearSyncPrefix: "مزامنة Wear OS",
      profiles: {
        noon_classic: {
          category: "كلاسيكي · افتراضي",
          tagline: "التوقيع الأصلي (970 مللي ثانية) — إيقاع طويل وقصير لا يُخطأ",
          bestFor: "افتراضي · وضوح في الجيب والمعصم",
        },
        zenith_chime: {
          category: "متوازن",
          tagline: "رنين مزدوج صافي وقمة متألقة وصدى ختامي متزن",
          bestFor: "توازن يومي راقٍ",
        },
        coin_spin: {
          category: "تعبيري",
          tagline: "نقرة إطلاق، دوران معدني متباطئ واستقرار لطيف",
          bestFor: "دقة حيوية بلا ضجيج",
        },
        silk_breath: {
          category: "لطيف",
          tagline: "موجات ناعمة مبطّنة بانسياب هادئ وخفيف",
          bestFor: "الراحة اليومية والمسجد",
        },
        dewdrop_tap: {
          category: "صافي · خفيف",
          tagline: "نقرات ندى متقطعة — صامتة على المكتب وواضحة في اليد",
          bestFor: "المكاتب والدراسة والمكتبات",
        },
        heartbeat_nudge: {
          category: "ثابت · واضح",
          tagline: "إيقاع نبض دافئ واضح في الجيب دون طنين مزعج",
          bestFor: "الحركة اليومية وفي الجيب",
        },
        noor: {
          category: "استوديو · لطيف",
          tagline: "نور صاعد — ثلاث نغمات متدرجة وارتداد هادئ متماثل",
          bestFor: "تنبيهات يومية مطمئنة",
        },
        sakinah: {
          category: "استوديو · تأملي",
          tagline: "موجة تنفّس — شهيق متصل وذروة وزفير مريح",
          bestFor: "سكينة طبيعية هادئة",
        },
        mizan: {
          category: "استوديو · متوازن",
          tagline: "جملة إيقاعية موزونة — ثلاث صاعدة، مركز، ثلاث هابطة",
          bestFor: "توازن هندسي متقن",
        },
        safar: {
          category: "استوديو · تعبيري",
          tagline: "تموّج مرتحل — ثلاثيات متتابعة متدرجة نحو الذروة",
          bestFor: "إحساس حركي مميز",
        },
        falak: {
          category: "استوديو · مداري",
          tagline: "مدار وعودة — نبض متسارع نحو الذروة وهبوط ناعم",
          bestFor: "إحساس مداري فريد",
        },
      },
    },
    quickSheet: {
      closeA11y: "إغلاق إعدادات التنبيه",
      globalSwitchNote:
        "تعديل هذه الصلاة يحوّل التوقيت من «جميع الصلوات» إلى «لكل صلاة».",
      tactileAlertsFor: "تنبيهات الاهتزاز لصلاة",
      activeOnPhoneWatch: "مفعّل على الهاتف وساعة Wear OS",
      displayOnlySilent: "عرض فقط في الجدول (صامت)",
      offLabel: "متوقف",
      atLabel: "الساعة",
      minBeforePrayer: "د قبل",
      minAfterPrayer: "د بعد",
      phoneBtn: "الهاتف",
      watchBtn: "الساعة",
    },
    settings: {
      screenTitle: "الإعدادات",
      languageHeading: "لغة التطبيق",
      languageSub:
        "تحديث لغة الواجهة وتفسير الآية 68:1 والإشعارات وتسمية الصلوات الافتراضية.",
      locationHeading: "الموقع والمنطقة",
      detectGpsBtn: "تحديد منطقتي عبر GPS",
      detectingGpsBtn: "جارٍ تحديد المنطقة...",
      quickZoneSwitch: "تبديل سريع للمنطقة",
      namingHeading: "تسمية الصلوات",
      namingOptions: {
        malaysia: "ماليزيا",
        indonesia: "إندونيسيا",
        arabic: "العربية",
        english: "الإنجليزية",
        custom: "مخصّص",
      },
      hijriHeading: "التقويم الهجري",
      dayTransitionTitle: "تغيّر اليوم الهجري",
      transitionMaghrib: "عند المغرب",
      transitionMidnight: "منتصف الليل",
      moonsightingOffsetTitle: "تعديل رؤية الهلال محلياً (أيام)",
      moonsightingDisclaimer:
        "يعدّل الإزاحة اليدوية عرض التاريخ الهجري محلياً دون ادعاء اعتماد رسمي.",
      appearanceHeading: "المظهر والتشغيل",
      themeDark: "أسود أوبسيديان",
      themeLight: "ورقي فاتح",
      themeSystem: "النظام",
      expressLaunchTitle: "تشغيل فوري سريع",
      expressLaunchSub: "تخطي حركة الافتتاح وفتح المواقيت في أقل من 300 مللي ثانية",
      wearCompanionHeading: "ساعة Wear OS",
      watchDataLayerTitle: "مزامنة بيانات الساعة",
      syncWatchNowBtn: "مزامنة جدول 30 يوماً والتنبيهات مع الساعة",
      aboutHeading: "عن نون",
      aboutTitle: "نون (نٓ) · وقتٌ يُحَسّ، وإيمانٌ يُذكَر.",
      aboutDescription:
        "مستلهم من سورة القلم (68:1). تنبيهات اهتزاز هادئة وقبلة صادقة لأندرويد وساعة Wear OS بذاكرة 30 يوماً دون اتصال ودون استنزاف GPS الساعة.",
      viewMorphBtn: "عرض تحوّل الشعار إلى سورة القلم (68:1)",
      reopenSetupBtn: "فتح دليل الإعداد والأذونات",
    },
    onboarding: {
      eyebrow: "إعداد نون وجاهزيته",
      title: "الصلاة، حاضرة بهدوء",
      subtitle:
        "تأكد من اللغة والأذونات ونمط الاهتزاز لتصل تنبيهات الصلاة بدقة حتى عند قفل الشاشة.",
      stepLanguageTitle: "1. لغة التطبيق",
      stepAlertsTitle: "2. تنبيهات الصلاة والتوقيت الدقيق",
      stepAlertsSub:
        "اسمح بالمنبهات الدقيقة ليعمل الاهتزاز المخصص في الدقيقة المحددة تماماً.",
      exactAlarmGranted: "المنبهات الدقيقة مفعّلة",
      exactAlarmNeeded: "المنبهات الدقيقة متوقفة — اسمح بها لدقة التوقيت",
      exactAlarmAllowBtn: "السماح بالمنبهات الدقيقة",
      stepNotifTitle: "3. الإشعارات والمؤقت المباشر",
      stepNotifSub:
        "يعرض إشعارات الصلاة الهادئة ومؤقت العد التنازلي المباشر.",
      notifGranted: "تم منح إذن الإشعارات",
      notifAllowBtn: "السماح بالإشعارات",
      stepHapticTitle: "4. نمط الاهتزاز المفضّل",
      stepHapticSub:
        "الافتراضي هو Noon Classic (970 مللي ثانية). اضغط لتجربة أي نمط فوراً.",
      skipNote:
        "يمكنك تجربة وتخصيص جميع أنماط الاهتزاز الـ 11 وقوتها في أي وقت من تبويب التنبيهات.",
      skipBtn: "تخطي الآن",
      doneBtn: "حفظ ومتابعة",
    },
    feedback: {
      wearReadyDefault: "جاهز للمزامنة مع Wear OS",
      phoneMutedNotice:
        "إشعارات الهاتف مكتومة — بدّل إلى «واضح في الجيب» لتعمل الاهتزازات",
      phoneMotorUnavailable: "محرك اهتزاز الهاتف غير متوفر",
      gpsDeclined: "تم رفض إذن الموقع — اختر المنطقة يدوياً",
      gpsFailed: "تعذّر تحديد موقع GPS — الإبقاء على المنطقة الحالية",
      stageName: {
        pre: "قبل الصلاة",
        waktu: "دخول الوقت",
        post: "بعد الصلاة",
      },
      playingOnPhone: (name, stage) => `تشغيل ${name} · ${stage} على الهاتف`,
      playingFullArc: (name) => `تشغيل ${name} · المراحل الثلاث`,
      zoneUpdated: (zone, auth) => `تم تحديث المنطقة إلى ${zone} · ${auth}`,
      zoneConfirmed: (zone, auth) => `تم تأكيد المنطقة الحالية: ${zone} · ${auth}`,
      travelAutoUpdated: (zone, auth) =>
        `تغيّر الموقع — تم تحديث الجدول إلى ${zone} · ${auth}`,
      updatingStatus: (zone, auth) => `جارٍ تحديث ${zone} · ${auth}...`,
    },
  },
};

export function getNoonCopy(lang: AppLanguageId): NoonUiCopy {
  return COPY_BY_LANG[lang] ?? COPY_BY_LANG.en;
}
