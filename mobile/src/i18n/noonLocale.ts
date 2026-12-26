import type {
  AppLanguageId,
  HapticPhase,
  HapticProfileId,
  HapticStrengthPreset,
  NamingPresetId,
} from "@shared/src/prayer-types";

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

export interface LocalizedHapticProfileCopy {
  category: string;
  tagline: string;
  bestFor: string;
}

export interface NoonUiCopy {
  emblemReveal: {
    tagline: string;
    tapToReturnHint: string;
    a11yLabel: string;
    scheduleA11yHint: string;
  };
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
    notSetTitle: string;
    notSetBody: string;
    notSetDetectBtn: string;
    notSetManualBtn: string;
    estimateTag: string;
    adjustedTag: string;
    offlineEstimateBody: string;
    cachedBannerBody: string;
    dismissNoticeA11y: string;
    deferredSetupTitle: string;
    deferredSetupBody: (count: number) => string;
    deferredSetupBtn: string;
    timerMissingTitle: string;
    timerMissingNotificationsOff: string;
    timerMissingTimerOff: string;
    timerMissingStoppedByPhone: string;
    timerMissingFixBtn: string;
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
    istiwaAzamNotice: (time: string) => string;
    refreshGpsBtn: string;
    locatingBtn: string;
    precisionPreciseLabel: string;
    precisionApproxLabel: string;
    precisionSavedLabel: string;
    approxMapNoticeTitle: string;
    approxMapNoticeBody: string;
    enablePreciseBtn: string;
    howToBtn: string;
    howToTitle: string;
    howToSubtitle: string;
    howToFaceSunTitle: string;
    howToFaceSunSteps: readonly string[];
    howToShadowTitle: string;
    howToShadowSteps: readonly string[];
    howToCloseBtn: string;
  };
  alerts: {
    screenTitle: string;
    screenSubtitle: string;
    subTabTiming: string;
    subTabFeel: string;
    subTabDelivery: string;
    activeFeelPrefix: string;
    changeFeelBtn: string;
    attentionBannerAlertsOff: string;
    attentionBannerPermissions: string;
    phoneVibrationsTitle: string;
    phoneVibrationsSub: string;
    liveCountdownTitle: string;
    liveCountdownSub: string;
    pinCountdownLabel: string;
    alwaysShowSub: string;
    timerStyleHeading: string;
    timerStyleCincin: string;
    timerStyleCincinSub: string;
    timerStyleSehari: string;
    timerStyleSehariSub: string;
    seasonalHaloTitle: string;
    seasonalHaloSub: string;
    vibrationChannelLabel: string;
    channelPocketStrong: string;
    channelQuietMute: string;
    silentDndDisclosure: string;
    silentDndDetail: string;
    openChannelOverrideBtn: string;
    dndOverrideGrantedBadge: string;
    permissionsHeading: string;
    locationPermTitle: string;
    locationPermPrecise: string;
    locationPermApprox: string;
    locationPermDenied: string;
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
    durationOnlyStrengthHint: string;
    reducedSensoryStrengthHint: string;
    reducedSensoryUnlockBtn: string;
    repeatTwiceTitle: string;
    repeatTwiceSub: string;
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
    stepProgressLabel: (step: number, total: number) => string;
    stepTab1: string;
    stepTab2: string;
    stepTab3: string;
    stepLanguageTitle: string;
    stepLanguageBody: string;
    stepLocationTitle: string;
    stepLocationSub: string;
    locationPrivacyNote: string;
    locationPopupTitle: string;
    locationPopupPrecise: string;
    locationPopupApprox: string;
    locationPopupWhileUsing: string;
    locationDetectedPrefix: string;
    locationLoadingLabel: string;
    locationPreciseGranted: string;
    locationApproxGranted: string;
    locationNotGranted: string;
    locationAllowBtn: string;
    locationUpgradeBtn: string;
    locationSkipModalTitle: string;
    locationSkipModalBody: string;
    locationSkipManualHeading: string;
    locationSkipKeepDefaultBtn: string;
    locationSkipBackBtn: string;
    grantMissingPermsBtn: string;
    allPermsReadyLabel: string;
    stepAlertsTitle: string;
    stepAlertsSub: string;
    exactAlarmGranted: string;
    exactAlarmNeeded: string;
    exactAlarmAllowBtn: string;
    stepNotifTitle: string;
    stepNotifSub: string;
    notifGranted: string;
    notifAllowBtn: string;
    notifRowTipLabel: string;
    notifPinToggleTitle: string;
    notifPinToggleSub: string;
    stepDndTitle: string;
    stepReliabilityTitle: string;
    stepReliabilitySub: string;
    dndStandardReady: string;
    dndOverrideActive: string;
    dndOpenSettingsBtn: string;
    dndLeaveVibrateOffBadge: string;
    dndLeaveVibrateOffNote: string;
    dndTurnOnNote: string;
    stepHapticTitle: string;
    stepHapticSub: string;
    hapticsEducationLead: string;
    hapticsPhoneWatchLabel: string;
    remindMeLaterBtn: string;
    remindNoticeTitle: string;
    remindNoticeBodyNotifOn: string;
    remindNoticeBodyNotifOff: string;
    remindNoticeConfirmBtn: string;
    resumeEyebrow: string;
    skipNote: string;
    skipBtn: string;
    skipShortBtn: string;
    backBtn: string;
    nextBtn: string;
    doneBtn: string;
  };
  feedback: {
    wearReadyDefault: string;
    phoneMutedNotice: string;
    phoneMotorUnavailable: string;
    gpsDeclined: string;
    gpsFailed: string;
    updatingLocationNow: string;
    loadingTimeoutOffline: string;
    tapToDismissLoading: string;
    stageName: Record<HapticPhase, string>;
    playingOnPhone: (profileName: string, stageLabel: string) => string;
    playingFullArc: (profileName: string) => string;
    zoneUpdated: (zone: string, authority: string) => string;
    zoneConfirmed: (zone: string, authority: string) => string;
    travelAutoUpdated: (zone: string, authority: string) => string;
    updatingStatus: (zone: string, authority: string) => string;
  };
  testerPreview: {
    openFromLabBtn: string;
    title: string;
    subtitle: string;
    activeBanner: string;
    returnLiveBtn: string;
    presetsHeading: string;
    timeOfDayHeading: string;
    designHeading: string;
    expectedReadoutHeading: string;
    closeBtn: string;
  };
}

const COPY_BY_LANG: Record<AppLanguageId, NoonUiCopy> = {
  en: {
    emblemReveal: {
      tagline: "Time, felt. Faith, remembered.",
      tapToReturnHint: "Tap anywhere to return",
      a11yLabel: "Noon emblem animation. Tap anywhere to return.",
      scheduleA11yHint: "Double tap to replay the Noon emblem animation",
    },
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
      notSetTitle: "Choose your location",
      notSetBody:
        "Noon needs your location for accurate prayer times, timer and Qibla. No location is set yet.",
      notSetDetectBtn: "Detect location",
      notSetManualBtn: "Choose manually",
      estimateTag: "Estimate",
      adjustedTag: "Adjusted",
      offlineEstimateBody:
        "Offline astronomical estimate. Official schedule restores when online.",
      cachedBannerBody: "Showing cached schedule. Pull down to refresh.",
      dismissNoticeA11y: "Dismiss zone update notice",
      deferredSetupTitle: "Finish setting up Noon",
      deferredSetupBody: (count) =>
        `${count} optional setup ${count === 1 ? "step" : "steps"} left — resume anytime.`,
      deferredSetupBtn: "Continue setup",
      timerMissingTitle: "Timer is not showing",
      timerMissingNotificationsOff: "Notifications are turned off for Noon.",
      timerMissingTimerOff: "The live prayer timer is turned off.",
      timerMissingStoppedByPhone: "Your phone closed or dismissed the timer.",
      timerMissingFixBtn: "Turn back on",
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
      istiwaAzamNotice: (time) =>
        `The sun is right above the Kaaba at ${time} your time. At that moment an upright object's shadow lines up with Qibla: face from the shadow's tip toward the object's base.`,
      refreshGpsBtn: "Lock GPS",
      locatingBtn: "Locating...",
      precisionPreciseLabel: "Precise GPS",
      precisionApproxLabel: "Approximate GPS",
      precisionSavedLabel: "Saved zone",
      approxMapNoticeTitle: "Approximate rooftop anchor",
      approxMapNoticeBody:
        "Your phone is currently sharing approximate area coordinates. Lock Precise GPS to pin your exact building, or drag the crosshair onto your roof.",
      enablePreciseBtn: "Use Precise GPS",
      howToBtn: "How to",
      howToTitle: "Verify Qibla with the Sun",
      howToSubtitle:
        "100% offline astronomical check — immune to magnets, steel frames, or compass drift.",
      howToFaceSunTitle: "Option A · Face the Sun",
      howToFaceSunSteps: [
        "Hold your phone flat in open sunlight (or near a sunlit window).",
        "Turn yourself until the golden Sun marker at 12 o'clock points directly toward the real sun.",
        "Without rotating the phone further, the solid gold Kaaba ray points straight toward Qibla.",
      ],
      howToShadowTitle: "Option B · Use a Shadow",
      howToShadowSteps: [
        "Place a pen or straight object upright in sunlight so it casts a crisp shadow.",
        "Switch to Shadow Mode and align the dashed 12 o'clock line parallel with that shadow.",
        "The solid gold Kaaba ray now points straight toward Qibla.",
      ],
      howToCloseBtn: "Got it",
    },
    alerts: {
      screenTitle: "Tactile Nudges & Timer",
      screenSubtitle:
        "Quiet, unmistakable vibrations on your phone and Wear OS watch — no disruptive adhan audio.",
      subTabTiming: "Prayers & Timing",
      subTabFeel: "Vibration Feel",
      subTabDelivery: "Delivery & Timer",
      activeFeelPrefix: "Active feel",
      changeFeelBtn: "Change feel",
      attentionBannerAlertsOff:
        "Phone prayer vibrations are turned off — tap to review in Delivery & Timer.",
      attentionBannerPermissions:
        "Some Android alert permissions need attention — tap to enable.",
      phoneVibrationsTitle: "Phone custom vibrations",
      phoneVibrationsSub:
        "Plays Noon's direct hardware pattern instead of default system buzz",
      liveCountdownTitle: "Live countdown notification",
      liveCountdownSub:
        "Quiet ticking timer to the next prayer in your shade & lock screen",
      pinCountdownLabel: "Always show",
      alwaysShowSub: "Reappears within seconds if swiped away",
      timerStyleHeading: "Timer design",
      timerStyleCincin: "Cincin",
      timerStyleCincinSub: "Focus on the next prayer",
      timerStyleSehari: "Sehari",
      timerStyleSehariSub: "All five prayers at a glance",
      seasonalHaloTitle: "Ramadan & Eid halo",
      seasonalHaloSub:
        "Shows the 30-day outer halo before and during Ramadan and on Eid",
      vibrationChannelLabel: "Vibration channel",
      channelPocketStrong: "Pocket strong",
      channelQuietMute: "Quiet (follows mute)",
      silentDndDisclosure:
        "When enabled, your phone will vibrate for prayer alerts even when Silent Mode or Do Not Disturb is turned on.",
      silentDndDetail:
        "Uses Android's Alarm vibration channel so prayer alerts vibrate through Silent Mode and standard Do Not Disturb (Alarms allowed). On strict \"Total Silence\" DND, tap below to enable Override Do Not Disturb for Noon's prayer channel.",
      openChannelOverrideBtn: "Open DND channel override",
      dndOverrideGrantedBadge: "Total Silence DND override enabled",
      permissionsHeading: "ANDROID PERMISSIONS",
      locationPermTitle: "Location (prayer zone & Qibla map)",
      locationPermPrecise: "Precise GPS active",
      locationPermApprox: "Approximate GPS — tap to upgrade to Precise",
      locationPermDenied: "Location off — tap to detect your local zone",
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
      signatureGroupHeading: "CLASSIC & SIGNATURE (4)",
      studioGroupHeading: "RHYTHMIC MOTIFS (3)",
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
        "Balanced keeps Noon Classic's canonical 970 ms waveform; Soft and Amplified adjust intensity & pocket dwell while preserving its silent drops.",
      durationOnlyStrengthHint:
        "This motor adjusts pulse duration across Soft, Balanced, and Amplified for clear pocket feel.",
      reducedSensoryStrengthHint:
        "Reduced-sensory mode is active and replaces strength scaling with a gentle tap.",
      reducedSensoryUnlockBtn: "Turn off & apply",
      repeatTwiceTitle: "Repeat pattern twice on prayer alerts",
      repeatTwiceSub:
        "Plays the rhythm twice with a crisp pause between cycles — much easier to notice in pockets or bags",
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
          category: "Sparse · Airy",
          tagline: "Sparse resonant bell strikes framed by cathedral-wide silence",
          bestFor: "Unhurried clarity with wide quiet pauses",
        },
        silk_breath: {
          category: "Soft · Calm",
          tagline: "Gentle cushioned breath swells separated by true still pauses",
          bestFor: "Quiet rooms, masjid & soft touch",
        },
        heartbeat_nudge: {
          category: "Paired · Warm",
          tagline: "Measured lub-dub heartbeat pairs with calm resting pauses",
          bestFor: "Active pocket & hand carry",
        },
        noor: {
          category: "Staircase · Bold",
          tagline: "Progressively growing crests climbing into a luminous central arrival",
          bestFor: "Clear Pre, Prayer & Post progression",
        },
        coin_spin: {
          category: "Motion · Kinetic",
          tagline: "Accelerating spin ticks, crisp centre catch, and slowing flat settle",
          bestFor: "Unmistakable motion & tempo feel",
        },
        dewdrop_tap: {
          category: "Crisp · Light",
          tagline: "Staccato glassy droplet taps with crisp splash rebound and fading ripple",
          bestFor: "Desk & light hand carry · Lighter in thick pockets",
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
        "Updates interface text, notifications, and default prayer naming.",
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
        "Quiet tactile prayer nudges and honest Qibla for Android & Wear OS with a 30-day offline cache and zero watch GPS polling.",
      viewMorphBtn: "Replay Noon emblem animation",
      reopenSetupBtn: "Open setup & permissions readiness guide",
    },
    onboarding: {
      eyebrow: "NOON SETUP",
      title: "Prayer, quietly present",
      subtitle:
        "A few quick steps so your prayer times, Qibla map, and quiet vibrations work seamlessly.",
      stepProgressLabel: (step, total) => `Step ${step} of ${total}`,
      stepTab1: "1. Language & GPS",
      stepTab2: "2. Permissions",
      stepTab3: "3. Vibration",
      stepLanguageTitle: "Choose your language",
      stepLanguageBody:
        "Updates the interface, prayer naming preset, and notifications immediately.",
      stepLocationTitle: "Enable precise location",
      stepLocationSub:
        "Choose Precise and While using the app so Noon loads your local official prayer times and pins your exact rooftop on the Qibla Satellite Map.",
      locationPrivacyNote:
        "Used only while Noon is open — never tracked in the background.",
      locationPopupTitle: "Allow Noon to access location?",
      locationPopupPrecise: "Precise",
      locationPopupApprox: "Approximate",
      locationPopupWhileUsing: "While using the app",
      locationDetectedPrefix: "Location detected",
      locationLoadingLabel: "Detecting your prayer zone & times...",
      locationPreciseGranted: "Precise location active",
      locationApproxGranted:
        "Approximate location active — tap below to upgrade to Precise GPS",
      locationNotGranted: "Location not set yet",
      locationAllowBtn: "Allow Precise Location",
      locationUpgradeBtn: "Upgrade to Precise GPS",
      locationSkipModalTitle: "Skip location access?",
      locationSkipModalBody:
        "Without a location, Noon will not show prayer times, alerts, or Qibla until you choose one. Pick a city manually below or set it later.",
      locationSkipManualHeading: "Pick a zone manually",
      locationSkipKeepDefaultBtn: "Continue without location",
      locationSkipBackBtn: "Back to GPS",
      grantMissingPermsBtn: "Allow essential permissions",
      allPermsReadyLabel: "Core alert permissions are ready",
      stepAlertsTitle: "On-time exact alarms",
      stepAlertsSub:
        "Allow exact alarms so your custom vibrations fire on the exact minute even when your screen is locked.",
      exactAlarmGranted: "Exact alarm timing is active",
      exactAlarmNeeded: "Exact alarms off — allow for on-time vibrations",
      exactAlarmAllowBtn: "Open Exact Alarms",
      stepNotifTitle: "Notifications & live timer",
      stepNotifSub:
        "Allow quiet prayer notifications for Pre-prayer, Waktu, Post-prayer, and the live ticking countdown timer in your shade.",
      notifGranted: "Notifications permission granted",
      notifAllowBtn: "Allow notifications",
      notifRowTipLabel:
        "Tip: Tap any prayer row in Today's Timetable to toggle Pre, Waktu, or Post individually.",
      notifPinToggleTitle: "Show & pin live countdown timer",
      notifPinToggleSub:
        "Keeps your ticking countdown anchored on the lock screen & shade (Android 14+ allows swiping when unlocked).",
      stepDndTitle: "Allow vibration during Do Not Disturb",
      stepReliabilityTitle: "On-time alerts & Do Not Disturb",
      stepReliabilitySub:
        "Ensure vibrations fire on the exact minute and remain felt even during strict Total Silence Do Not Disturb.",
      dndStandardReady:
        "Works in Silent Mode & standard Do Not Disturb automatically (Alarm channel).",
      dndOverrideActive: "Total Silence Do Not Disturb override enabled",
      dndOpenSettingsBtn: "Open Do Not Disturb settings",
      dndLeaveVibrateOffBadge: "Leave OFF",
      dndLeaveVibrateOffNote:
        "Leave Vibrate OFF on this page — Noon plays your custom pattern directly on the motor.",
      dndTurnOnNote:
        "Turn this ON only if you want prayer alerts to break through strict Total Silence.",
      stepHapticTitle: "Choose your vibration feel",
      stepHapticSub:
        "Each style plays 3 distinct rhythms for Pre-prayer, Prayer time (Waktu), and Post-prayer. Tap to feel right away.",
      hapticsEducationLead: "3 distinct stages per style",
      hapticsPhoneWatchLabel: "Phone & Wear OS Watch",
      remindMeLaterBtn: "Remind me later",
      remindNoticeTitle: "We'll remind you quietly",
      remindNoticeBodyNotifOn:
        "We'll send one silent reminder 5 minutes after your next Isyak (and one final reminder in 2 weeks if still unfinished). Any other skipped items will bundle into the same reminder.",
      remindNoticeBodyNotifOff:
        "Since notifications aren't enabled yet, we'll show one quiet card at the top of Schedule so you can finish whenever you're ready.",
      remindNoticeConfirmBtn: "Got it",
      resumeEyebrow: "FINISH NOON SETUP",
      skipNote:
        "You can customize all 7 tactile styles, strength, 2× repeat, and per-prayer offsets anytime in Alerts.",
      skipBtn: "Skip for now",
      skipShortBtn: "Skip",
      backBtn: "Back",
      nextBtn: "Next",
      doneBtn: "Finish setup",
    },
    feedback: {
      wearReadyDefault: "Ready to sync with Wear OS",
      phoneMutedNotice:
        "Phone notifications are muted — switch to Pocket strong so prayer nudges vibrate",
      phoneMotorUnavailable: "Phone vibration hardware unavailable",
      gpsDeclined: "Location permission declined — select a zone manually",
      gpsFailed: "Could not lock GPS — keeping current zone",
      updatingLocationNow: "Updating location & prayer times...",
      loadingTimeoutOffline: "No connection. Using saved schedule.",
      tapToDismissLoading: "Tap anywhere to continue",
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
    testerPreview: {
      openFromLabBtn: "Timer Preview (Ramadan–Raya)",
      title: "Timer Tester Preview",
      subtitle:
        "Jump to any date and time from 40 days before Ramadan 1448 to 4 Syawal and check the notification shade immediately.",
      activeBanner: "Preview time active in notification shade",
      returnLiveBtn: "Return to live time",
      presetsHeading: "KEY DATES (1448H)",
      timeOfDayHeading: "TIME OF DAY & STEPPERS",
      designHeading: "TIMER DESIGN & SEASONAL HALO",
      expectedReadoutHeading: "EXPECTED WORDS & HALO",
      closeBtn: "Close",
    },
  },

  ms: {
    emblemReveal: {
      tagline: "Masa dirasai. Iman diingati.",
      tapToReturnHint: "Sentuh di mana-mana untuk kembali",
      a11yLabel: "Animasi lambang Noon. Sentuh di mana-mana untuk kembali.",
      scheduleA11yHint: "Ketik dua kali untuk melihat animasi lambang Noon",
    },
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
      notSetTitle: "Pilih lokasi anda",
      notSetBody:
        "Noon perlukan lokasi untuk waktu solat, pemasa dan Kiblat yang tepat. Tiada lokasi dipilih lagi.",
      notSetDetectBtn: "Kesan lokasi",
      notSetManualBtn: "Pilih sendiri",
      estimateTag: "Anggaran",
      adjustedTag: "Dilaras",
      offlineEstimateBody:
        "Anggaran falak luar talian. Jadual rasmi pulih apabila dalam talian.",
      cachedBannerBody: "Memaparkan jadual tersimpan. Tarik ke bawah untuk segar semula.",
      dismissNoticeA11y: "Tutup notis perubahan zon",
      deferredSetupTitle: "Lengkapkan persediaan Noon",
      deferredSetupBody: (count) =>
        `${count} langkah persediaan pilihan masih tinggal — sambung bila-bila masa.`,
      deferredSetupBtn: "Sambung persediaan",
      timerMissingTitle: "Timer tidak kelihatan",
      timerMissingNotificationsOff: "Notifikasi Noon dimatikan.",
      timerMissingTimerOff: "Pemasa waktu solat dimatikan.",
      timerMissingStoppedByPhone: "Telefon anda menutup atau memadam pemasa.",
      timerMissingFixBtn: "Hidupkan semula",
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
      istiwaAzamNotice: (time) =>
        `Matahari tepat di atas Kaabah pada ${time} waktu anda. Pada saat itu, bayang objek tegak sejajar dengan Kiblat: Kiblat ialah arah dari hujung bayang ke pangkal objek.`,
      refreshGpsBtn: "Kunci GPS",
      locatingBtn: "Mengesan...",
      precisionPreciseLabel: "GPS Tepat",
      precisionApproxLabel: "GPS Anggaran",
      precisionSavedLabel: "Zon tersimpan",
      approxMapNoticeTitle: "Kedudukan bumbung anggaran",
      approxMapNoticeBody:
        "Telefon anda kini berkongsi lokasi kawasan anggaran. Kunci GPS Tepat untuk menanda bangunan sebenar anda, atau seret penanda ke bumbung anda.",
      enablePreciseBtn: "Guna GPS Tepat",
      howToBtn: "Cara guna",
      howToTitle: "Sahkan Kiblat dengan Matahari",
      howToSubtitle:
        "Semakan astronomi 100% luar talian — kebal daripada magnet, besi, atau ralat kompas.",
      howToFaceSunTitle: "Pilihan A · Menghadap Matahari",
      howToFaceSunSteps: [
        "Pegang telefon secara mendatar di bawah cahaya matahari atau dekat tingkap bercahaya.",
        "Pusingkan badan anda sehingga penanda Matahari di pukul 12 menghala tepat ke matahari sebenar.",
        "Tanpa memusing telefon lagi, garis emas Kaabah menunjukkan arah Kiblat sebenar.",
      ],
      howToShadowTitle: "Pilihan B · Guna Bayang-bayang",
      howToShadowSteps: [
        "Dirikan sebatang pen atau objek lurus di bawah matahari sehingga terhasil bayang yang jelas.",
        "Tukar ke Mod Bayang dan jajarkan garisan putus-putus pukul 12 selari dengan bayang tersebut.",
        "Garis emas Kaabah kini menghala tepat ke arah Kiblat.",
      ],
      howToCloseBtn: "Faham",
    },
    alerts: {
      screenTitle: "Getaran Solat & Pemasa",
      screenSubtitle:
        "Getaran senyap yang jelas pada telefon dan jam Wear OS — tanpa bunyi azan yang mengganggu.",
      subTabTiming: "Solat & Masa",
      subTabFeel: "Rasa Getaran",
      subTabDelivery: "Hantaran & Pemasa",
      activeFeelPrefix: "Gaya aktif",
      changeFeelBtn: "Ubah gaya",
      attentionBannerAlertsOff:
        "Getaran solat telefon dimatikan — sentuh untuk semak di Hantaran & Pemasa.",
      attentionBannerPermissions:
        "Beberapa kebenaran isyarat Android perlu perhatian — sentuh untuk aktifkan.",
      phoneVibrationsTitle: "Getaran khas telefon",
      phoneVibrationsSub:
        "Memainkan corak getaran perkakasan Noon menggantikan getaran biasa sistem",
      liveCountdownTitle: "Notifikasi kiraan detik langsung",
      liveCountdownSub:
        "Pemasa senyap menuju waktu solat seterusnya pada skrin kunci",
      pinCountdownLabel: "Sentiasa papar",
      alwaysShowSub: "Muncul semula dalam beberapa saat jika terpadam",
      timerStyleHeading: "Reka bentuk timer",
      timerStyleCincin: "Cincin",
      timerStyleCincinSub: "Fokus pada solat seterusnya",
      timerStyleSehari: "Sehari",
      timerStyleSehariSub: "Kelima-lima waktu sekali pandang",
      seasonalHaloTitle: "Halo Ramadan dan Raya",
      seasonalHaloSub:
        "Memaparkan halo luar 30 hari sebelum dan sepanjang Ramadan serta Raya",
      vibrationChannelLabel: "Saluran getaran",
      channelPocketStrong: "Kuat di poket",
      channelQuietMute: "Senyap (ikut bisu)",
      silentDndDisclosure:
        "Apabila diaktifkan, telefon anda akan bergetar untuk isyarat solat walaupun Mod Senyap atau Jangan Ganggu (DND) dihidupkan.",
      silentDndDetail:
        "Menggunakan saluran getaran Penggera Android supaya isyarat solat tetap bergetar dalam Mod Senyap dan DND biasa (Penggera dibenarkan). Untuk DND \"Senyap Sepenuhnya\", sentuh di bawah untuk hidupkan Abaikan Jangan Ganggu bagi saluran Noon.",
      openChannelOverrideBtn: "Buka tetapan saluran DND",
      dndOverrideGrantedBadge: "Pengecualian DND Senyap Sepenuhnya aktif",
      permissionsHeading: "KEBENARAN ANDROID",
      locationPermTitle: "Lokasi (zon solat & peta Kiblat)",
      locationPermPrecise: "GPS Tepat aktif",
      locationPermApprox: "GPS Anggaran — sentuh untuk naik taraf ke GPS Tepat",
      locationPermDenied: "Lokasi dimatikan — sentuh untuk kesan zon anda",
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
      signatureGroupHeading: "KLASIK & TANDATANGAN (4)",
      studioGroupHeading: "MOTIF BERIRAMA (3)",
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
        "Seimbang mengekalkan corak kanonik 970 ms Noon Classic; Lembut dan Kuat melaras kekuatan serta rasa di poket tanpa menghilangkan jeda senyapnya.",
      durationOnlyStrengthHint:
        "Motor telefon ini melaras tempoh getaran merentasi Lembut, Seimbang dan Kuat supaya jelas dirasai di poket.",
      reducedSensoryStrengthHint:
        "Mod kurang sensori sedang aktif dan menggantikan kekuatan getaran dengan ketukan lembut.",
      reducedSensoryUnlockBtn: "Matikan & guna",
      repeatTwiceTitle: "Ulang corak 2 kali bagi isyarat solat",
      repeatTwiceSub:
        "Memainkan rentak penuh dua kali dengan jeda jelas — jauh lebih mudah dirasai dalam poket atau beg",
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
          category: "Jarang · Lapang",
          tagline: "Dentingan loceng jarang diapit jeda senyap yang luas dan tenang",
          bestFor: "Kejelasan santai dengan jeda senyap panjang",
        },
        silk_breath: {
          category: "Lembut · Tenang",
          tagline: "Alunan nafas lembut yang dipisahkan oleh jeda diam yang nyata",
          bestFor: "Bilik senyap, masjid & sentuhan halus",
        },
        heartbeat_nudge: {
          category: "Berpasangan · Hangat",
          tagline: "Rentak degupan lub-dub teratur dengan jeda rehat yang tenang",
          bestFor: "Aktiviti harian, poket & genggaman tangan",
        },
        noor: {
          category: "Bertingkat · Jelas",
          tagline: "Puncak getaran yang kian meningkat menuju ketibaan tengah yang terang",
          bestFor: "Beza Pra, Waktu & Pasca paling jelas",
        },
        coin_spin: {
          category: "Gerak · Kinetik",
          tagline: "Putaran semakin laju, hentian tengah tegas, lalu perlahan mendarat",
          bestFor: "Rasa tempo dan gerakan yang mudah dikenali",
        },
        dewdrop_tap: {
          category: "Tajam · Ringan",
          tagline: "Ketukan titisan embun ringkas dengan pantulan percikan dan riak pudar",
          bestFor: "Meja & tangan ringan · Lebih halus di poket tebal",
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
        "Mengemas kini teks antaramuka, notifikasi dan nama waktu solat.",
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
        "Getaran solat tenang dan Kiblat jujur untuk Android & Wear OS dengan simpanan luar talian 30 hari tanpa GPS jam.",
      viewMorphBtn: "Main semula animasi lambang Noon",
      reopenSetupBtn: "Buka panduan persediaan & kebenaran",
    },
    onboarding: {
      eyebrow: "PERSEDIAAN NOON",
      title: "Waktu dirasai, solat diingati",
      subtitle:
        "Beberapa langkah ringkas supaya waktu solat, peta Kiblat dan getaran senyap berfungsi lancar.",
      stepProgressLabel: (step, total) => `Langkah ${step} daripada ${total}`,
      stepTab1: "1. Bahasa & GPS",
      stepTab2: "2. Kebenaran",
      stepTab3: "3. Getaran",
      stepLanguageTitle: "Pilih bahasa aplikasi",
      stepLanguageBody:
        "Mengemas kini antaramuka, nama waktu solat dan notifikasi serta-merta.",
      stepLocationTitle: "Aktifkan lokasi tepat",
      stepLocationSub:
        "Pilih Tepat dan Semasa menggunakan aplikasi supaya Noon memuatkan waktu solat rasmi setempat dan menanda bumbung tepat di Peta Satelit Kiblat.",
      locationPrivacyNote:
        "Digunakan hanya semasa Noon dibuka — tidak pernah dijejak di latar belakang.",
      locationPopupTitle: "Benarkan Noon mengakses lokasi?",
      locationPopupPrecise: "Tepat",
      locationPopupApprox: "Anggaran",
      locationPopupWhileUsing: "Semasa menggunakan aplikasi",
      locationDetectedPrefix: "Lokasi dikesan",
      locationLoadingLabel: "Mengesan zon & waktu solat anda...",
      locationPreciseGranted: "Lokasi tepat aktif",
      locationApproxGranted:
        "Lokasi anggaran aktif — sentuh di bawah untuk naik taraf ke GPS Tepat",
      locationNotGranted: "Lokasi belum ditetapkan",
      locationAllowBtn: "Benarkan Lokasi Tepat",
      locationUpgradeBtn: "Naik taraf ke GPS Tepat",
      locationSkipModalTitle: "Langkau akses lokasi?",
      locationSkipModalBody:
        "Tanpa lokasi, Noon tidak akan memaparkan waktu solat, pemasa atau Kiblat sehingga anda memilihnya. Pilih bandar secara manual di bawah atau tetapkan kemudian.",
      locationSkipManualHeading: "Pilih zon secara manual",
      locationSkipKeepDefaultBtn: "Teruskan tanpa lokasi",
      locationSkipBackBtn: "Kembali ke GPS",
      grantMissingPermsBtn: "Benarkan kebenaran utama",
      allPermsReadyLabel: "Kebenaran utama isyarat telah siap",
      stepAlertsTitle: "Penggera tepat pada waktunya",
      stepAlertsSub:
        "Benarkan penggera tepat supaya getaran khas berbunyi tepat pada minitnya walaupun skrin dikunci.",
      exactAlarmGranted: "Penggera tepat telah aktif",
      exactAlarmNeeded: "Penggera tepat dimatikan — benarkan untuk ketepatan masa",
      exactAlarmAllowBtn: "Buka Penggera Tepat",
      stepNotifTitle: "Notifikasi & pemasa langsung",
      stepNotifSub:
        "Benarkan notifikasi senyap untuk Pra-solat, Waktu, Pasca-solat serta pemasa kiraan detik langsung di ruang notifikasi.",
      notifGranted: "Kebenaran notifikasi diberikan",
      notifAllowBtn: "Benarkan notifikasi",
      notifRowTipLabel:
        "Tip: Sentuh mana-mana baris solat di Jadual Hari Ini untuk matikan Pra, Waktu atau Pasca secara berasingan.",
      notifPinToggleTitle: "Papar & semat pemasa kiraan detik",
      notifPinToggleSub:
        "Mengekalkan pemasa pada skrin kunci & ruang notifikasi (Android 14+ membolehkan sapu buang apabila skrin dibuka).",
      stepDndTitle: "Benarkan getaran semasa Jangan Ganggu",
      stepReliabilityTitle: "Ketepatan masa & Jangan Ganggu",
      stepReliabilitySub:
        "Pastikan getaran tepat pada minitnya dan tetap dirasai walaupun dalam mod Jangan Ganggu Senyap Sepenuhnya.",
      dndStandardReady:
        "Berfungsi secara automatik dalam Mod Senyap & Jangan Ganggu biasa (saluran Penggera).",
      dndOverrideActive: "Pengecualian Jangan Ganggu Senyap Sepenuhnya aktif",
      dndOpenSettingsBtn: "Buka tetapan Jangan Ganggu",
      dndLeaveVibrateOffBadge: "Biarkan MATI",
      dndLeaveVibrateOffNote:
        "Biarkan Getar MATI di halaman ini — Noon memainkan corak khas anda terus melalui motor telefon.",
      dndTurnOnNote:
        "Hidupkan ini hanya jika anda mahu isyarat solat menembusi mod Senyap Sepenuhnya.",
      stepHapticTitle: "Pilih rasa getaran anda",
      stepHapticSub:
        "Setiap gaya mempunyai 3 rentak berbeza untuk Pra-solat, Masuk Waktu dan Pasca-solat. Sentuh untuk rasainya segera.",
      hapticsEducationLead: "3 peringkat berbeza bagi setiap gaya",
      hapticsPhoneWatchLabel: "Telefon & Jam Wear OS",
      remindMeLaterBtn: "Ingatkan kemudian",
      remindNoticeTitle: "Kami akan ingatkan dengan tenang",
      remindNoticeBodyNotifOn:
        "Kami akan menghantar satu peringatan senyap 5 minit selepas Isyak seterusnya (dan satu peringatan terakhir 2 minggu kemudian jika belum selesai). Pilihan lain akan digabungkan dalam peringatan yang sama.",
      remindNoticeBodyNotifOff:
        "Memandangkan notifikasi belum dibenarkan, kami akan memaparkan satu kad ringkas di bahagian atas Jadual supaya anda boleh sambung bila-bila masa.",
      remindNoticeConfirmBtn: "Faham",
      resumeEyebrow: "LENGKAPKAN PERSEDIAAN NOON",
      skipNote:
        "Anda boleh mengubah semua 7 gaya getaran, kekuatan, ulangan 2× dan masa setiap solat pada bila-bila masa di tab Isyarat.",
      skipBtn: "Langkau buat masa ini",
      skipShortBtn: "Langkau",
      backBtn: "Kembali",
      nextBtn: "Seterusnya",
      doneBtn: "Selesai persediaan",
    },
    feedback: {
      wearReadyDefault: "Sedia disegerak dengan Wear OS",
      phoneMutedNotice:
        "Notifikasi telefon dibisukan — tukar ke Kuat di poket supaya isyarat solat bergetar",
      phoneMotorUnavailable: "Perkakasan getaran telefon tidak tersedia",
      gpsDeclined: "Kebenaran lokasi ditolak — pilih zon secara manual",
      gpsFailed: "Tidak dapat mengunci GPS — mengekalkan zon semasa",
      updatingLocationNow: "Mengemas kini lokasi & waktu solat...",
      loadingTimeoutOffline: "Tiada sambungan. Guna jadual tersimpan.",
      tapToDismissLoading: "Sentuh di mana-mana untuk teruskan",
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
    testerPreview: {
      openFromLabBtn: "Pratonton Timer (Ramadan–Raya)",
      title: "Pratonton Penguji Timer",
      subtitle:
        "Pilih mana-mana tarikh dan masa daripada 40 hari sebelum Ramadan 1448 hingga 4 Syawal untuk melihat notifikasi timer serta-merta.",
      activeBanner: "Masa pratonton sedang aktif di ruang notifikasi",
      returnLiveBtn: "Kembali ke masa sebenar",
      presetsHeading: "TARIKH UTAMA (1448H)",
      timeOfDayHeading: "MASA HARI & LANGKAH",
      designHeading: "REKA BENTUK & HALO MUSIM",
      expectedReadoutHeading: "PERKATAAN & HALO DIJANGKA",
      closeBtn: "Tutup",
    },
  },

  id: {
    emblemReveal: {
      tagline: "Waktu terasa. Iman terjaga.",
      tapToReturnHint: "Ketuk di mana saja untuk kembali",
      a11yLabel: "Animasi lambang Noon. Ketuk di mana saja untuk kembali.",
      scheduleA11yHint: "Ketuk dua kali untuk melihat animasi lambang Noon",
    },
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
      notSetTitle: "Pilih lokasi Anda",
      notSetBody:
        "Noon memerlukan lokasi untuk jadwal salat, timer, dan Kiblat yang tepat. Lokasi belum dipilih.",
      notSetDetectBtn: "Deteksi lokasi",
      notSetManualBtn: "Pilih sendiri",
      estimateTag: "Perkiraan",
      adjustedTag: "Disesuaikan",
      offlineEstimateBody:
        "Perkiraan astronomi luring. Jadwal resmi kembali saat terhubung.",
      cachedBannerBody: "Menampilkan jadwal tersimpan. Tarik ke bawah untuk perbarui.",
      dismissNoticeA11y: "Tutup pemberitahuan perubahan zona",
      deferredSetupTitle: "Selesaikan persiapan Noon",
      deferredSetupBody: (count) =>
        `${count} langkah persiapan opsional tersisa — lanjutkan kapan saja.`,
      deferredSetupBtn: "Lanjutkan persiapan",
      timerMissingTitle: "Timer tidak terlihat",
      timerMissingNotificationsOff: "Notifikasi Noon sedang dimatikan.",
      timerMissingTimerOff: "Timer waktu salat sedang dimatikan.",
      timerMissingStoppedByPhone: "Ponsel Anda menutup atau menghapus timer.",
      timerMissingFixBtn: "Aktifkan lagi",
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
      istiwaAzamNotice: (time) =>
        `Matahari tepat di atas Ka'bah pada pukul ${time} waktu Anda. Saat itu bayangan benda tegak sejajar dengan Kiblat: Kiblat adalah arah dari ujung bayangan ke pangkal benda.`,
      refreshGpsBtn: "Kunci GPS",
      locatingBtn: "Mencari...",
      precisionPreciseLabel: "GPS Akurat",
      precisionApproxLabel: "GPS Perkiraan",
      precisionSavedLabel: "Zona tersimpan",
      approxMapNoticeTitle: "Posisi atap perkiraan",
      approxMapNoticeBody:
        "Ponsel Anda saat ini membagikan lokasi perkiraan area. Kunci GPS Akurat agar pin jatuh tepat di bangunan Anda, atau geser tanda silang ke atap Anda.",
      enablePreciseBtn: "Gunakan GPS Akurat",
      howToBtn: "Cara pakai",
      howToTitle: "Verifikasi Kiblat dengan Matahari",
      howToSubtitle:
        "Pemeriksaan astronomi 100% luring — bebas dari gangguan magnet, baja, atau kompas.",
      howToFaceSunTitle: "Pilihan A · Arahkan ke Matahari",
      howToFaceSunSteps: [
        "Pegang ponsel mendatar di bawah sinar matahari atau dekat jendela yang terang.",
        "Putar tubuh hingga penanda Matahari di arah jam 12 menunjuk langsung ke matahari asli.",
        "Tanpa memutar ponsel lagi, garis emas Ka'bah menunjuk tepat ke arah Kiblat.",
      ],
      howToShadowTitle: "Pilihan B · Gunakan Bayangan",
      howToShadowSteps: [
        "Tegakkan pena atau benda lurus di bawah sinar matahari agar menghasilkan bayangan jelas.",
        "Beralih ke Mode Bayangan dan sejajarkan garis putus-putus jam 12 dengan arah bayangan.",
        "Garis emas Ka'bah kini menunjuk lurus ke arah Kiblat.",
      ],
      howToCloseBtn: "Mengerti",
    },
    alerts: {
      screenTitle: "Getaran Salat & Timer",
      screenSubtitle:
        "Getaran hening yang terasa jelas di ponsel dan jam Wear OS — tanpa suara azan yang mengganggu.",
      subTabTiming: "Salat & Waktu",
      subTabFeel: "Rasa Getaran",
      subTabDelivery: "Pengiriman & Timer",
      activeFeelPrefix: "Gaya aktif",
      changeFeelBtn: "Ubah gaya",
      attentionBannerAlertsOff:
        "Getaran salat ponsel sedang mati — ketuk untuk cek di Pengiriman & Timer.",
      attentionBannerPermissions:
        "Beberapa izin pengingat Android perlu perhatian — ketuk untuk aktifkan.",
      phoneVibrationsTitle: "Getaran khusus ponsel",
      phoneVibrationsSub:
        "Memutar pola getaran perangkat keras Noon menggantikan getaran bawaan sistem",
      liveCountdownTitle: "Notifikasi hitung mundur langsung",
      liveCountdownSub:
        "Timer hening menuju waktu salat berikutnya di layar kunci",
      pinCountdownLabel: "Selalu tampilkan",
      alwaysShowSub: "Muncul lagi dalam beberapa detik jika terhapus",
      timerStyleHeading: "Desain timer",
      timerStyleCincin: "Cincin",
      timerStyleCincinSub: "Fokus pada salat berikutnya",
      timerStyleSehari: "Sehari",
      timerStyleSehariSub: "Kelima waktu sekali pandang",
      seasonalHaloTitle: "Halo Ramadan dan Lebaran",
      seasonalHaloSub:
        "Menampilkan halo luar 30 hari sebelum dan selama Ramadan serta Lebaran",
      vibrationChannelLabel: "Saluran getaran",
      channelPocketStrong: "Kuat di saku",
      channelQuietMute: "Hening (ikuti bisu)",
      silentDndDisclosure:
        "Saat diaktifkan, ponsel Anda akan bergetar untuk pengingat salat meskipun Mode Hening atau Jangan Ganggu (DND) aktif.",
      silentDndDetail:
        "Menggunakan saluran getaran Alarm Android agar pengingat salat tetap bergetar saat Mode Hening dan DND standar (Alarm diizinkan). Untuk DND \"Hening Total\", ketuk di bawah untuk mengaktifkan Abaikan Jangan Ganggu pada saluran Noon.",
      openChannelOverrideBtn: "Buka pengaturan saluran DND",
      dndOverrideGrantedBadge: "Pengecualian DND Hening Total aktif",
      permissionsHeading: "IZIN ANDROID",
      locationPermTitle: "Lokasi (zona salat & peta Kiblat)",
      locationPermPrecise: "GPS Akurat aktif",
      locationPermApprox: "GPS Perkiraan — ketuk untuk naik ke GPS Akurat",
      locationPermDenied: "Lokasi nonaktif — ketuk untuk deteksi zona Anda",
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
      signatureGroupHeading: "KLASIK & TANDA KHAS (4)",
      studioGroupHeading: "MOTIF BERIRAMA (3)",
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
        "Seimbang mempertahankan pola kanonik 970 ms Noon Classic; Lembut dan Kuat menyesuaikan intensitas & daya getar saku tanpa mengurangi jeda heningnya.",
      durationOnlyStrengthHint:
        "Motor ponsel ini menyesuaikan durasi getar di Lembut, Seimbang, dan Kuat agar terasa jelas di saku.",
      reducedSensoryStrengthHint:
        "Mode minim sensori sedang aktif dan mengganti kekuatan getar dengan ketukan lembut.",
      reducedSensoryUnlockBtn: "Matikan & terapkan",
      repeatTwiceTitle: "Ulangi pola 2 kali pada pengingat salat",
      repeatTwiceSub:
        "Memutar irama penuh dua kali dengan jeda tegas — jauh lebih mudah terasa di saku atau tas",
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
          category: "Jarang · Lega",
          tagline: "Dentang lonceng jarang yang dibingkai jeda hening lebar dan tenang",
          bestFor: "Kejelasan santai dengan jeda diam lebar",
        },
        silk_breath: {
          category: "Lembut · Teduh",
          tagline: "Alunan napas lembut yang dipisahkan jeda hening yang nyata",
          bestFor: "Ruang hening, masjid & sentuhan lembut",
        },
        heartbeat_nudge: {
          category: "Berpasangan · Hangat",
          tagline: "Irama detak lub-dub terukur dengan jeda istirahat yang tenang",
          bestFor: "Mobilitas harian di saku & genggaman",
        },
        noor: {
          category: "Bertingkat · Tegas",
          tagline: "Puncak getaran yang kian tumbuh menuju puncak tengah yang terang",
          bestFor: "Perbedaan Pra, Waktu & Pasca paling jelas",
        },
        coin_spin: {
          category: "Gerak · Kinetik",
          tagline: "Putaran makin cepat, tangkapan tengah tegas, lalu melambat rata",
          bestFor: "Rasa tempo dan gerakan yang sangat khas",
        },
        dewdrop_tap: {
          category: "Jernih · Ringan",
          tagline: "Ketukan tetes embun singkat dengan pantulan percik dan riak mereda",
          bestFor: "Meja & tangan ringan · Lebih lembut di saku tebal",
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
        "Memperbarui bahasa antarmuka, notifikasi, dan nama waktu salat.",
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
        "Pengingat getaran tenang dan Kiblat jujur untuk Android & Wear OS dengan cache luring 30 hari tanpa GPS jam.",
      viewMorphBtn: "Putar ulang animasi lambang Noon",
      reopenSetupBtn: "Buka panduan persiapan & izin",
    },
    onboarding: {
      eyebrow: "PERSIAPAN NOON",
      title: "Waktu terasa, salat terjaga",
      subtitle:
        "Beberapa langkah singkat agar waktu salat, peta Kiblat, dan getaran hening bekerja lancar.",
      stepProgressLabel: (step, total) => `Langkah ${step} dari ${total}`,
      stepTab1: "1. Bahasa & GPS",
      stepTab2: "2. Izin",
      stepTab3: "3. Getaran",
      stepLanguageTitle: "Pilih bahasa aplikasi",
      stepLanguageBody:
        "Langsung memperbarui tampilan, nama waktu salat, dan notifikasi.",
      stepLocationTitle: "Aktifkan lokasi akurat",
      stepLocationSub:
        "Pilih Akurat dan Saat aplikasi digunakan agar Noon memuat jadwal resmi daerah Anda dan menandai atap Anda di Peta Satelit Kiblat.",
      locationPrivacyNote:
        "Hanya dipakai saat Noon dibuka — tidak pernah dilacak di latar belakang.",
      locationPopupTitle: "Izinkan Noon mengakses lokasi?",
      locationPopupPrecise: "Akurat",
      locationPopupApprox: "Perkiraan",
      locationPopupWhileUsing: "Saat aplikasi digunakan",
      locationDetectedPrefix: "Lokasi terdeteksi",
      locationLoadingLabel: "Mendeteksi zona & jadwal salat Anda...",
      locationPreciseGranted: "Lokasi akurat aktif",
      locationApproxGranted:
        "Lokasi perkiraan aktif — ketuk di bawah untuk naik ke GPS Akurat",
      locationNotGranted: "Lokasi belum ditetapkan",
      locationAllowBtn: "Izinkan Lokasi Akurat",
      locationUpgradeBtn: "Naikkan ke GPS Akurat",
      locationSkipModalTitle: "Lewati izin lokasi?",
      locationSkipModalBody:
        "Tanpa lokasi, Noon tidak menampilkan jadwal salat, timer, atau Kiblat hingga Anda memilihnya. Pilih kota secara manual di bawah atau atur nanti.",
      locationSkipManualHeading: "Pilih zona secara manual",
      locationSkipKeepDefaultBtn: "Lanjut tanpa lokasi",
      locationSkipBackBtn: "Kembali ke GPS",
      grantMissingPermsBtn: "Izinkan akses utama",
      allPermsReadyLabel: "Izin utama pengingat sudah siap",
      stepAlertsTitle: "Alarm tepat waktu",
      stepAlertsSub:
        "Izinkan alarm tepat waktu agar getaran khusus berjalan di menit yang akurat walau layar terkunci.",
      exactAlarmGranted: "Alarm tepat waktu aktif",
      exactAlarmNeeded: "Alarm tepat nonaktif — izinkan untuk ketepatan waktu",
      exactAlarmAllowBtn: "Buka Alarm Tepat",
      stepNotifTitle: "Notifikasi & timer langsung",
      stepNotifSub:
        "Izinkan notifikasi hening untuk Pra-salat, Waktu, Pasca-salat, serta timer hitung mundur langsung di bilah notifikasi.",
      notifGranted: "Izin notifikasi diberikan",
      notifAllowBtn: "Izinkan notifikasi",
      notifRowTipLabel:
        "Tips: Ketuk baris salat mana saja di Jadwal Hari Ini untuk mematikan Pra, Waktu, atau Pasca satu per satu.",
      notifPinToggleTitle: "Tampilkan & sematkan timer langsung",
      notifPinToggleSub:
        "Menjaga timer tetap tampil di layar kunci & bilah notifikasi (Android 14+ mengizinkan geser hapus saat layar terbuka).",
      stepDndTitle: "Izinkan getaran saat Jangan Ganggu",
      stepReliabilityTitle: "Ketepatan waktu & Jangan Ganggu",
      stepReliabilitySub:
        "Pastikan getaran berjalan tepat pada menitnya dan tetap terasa meski dalam mode Jangan Ganggu Hening Total.",
      dndStandardReady:
        "Otomatis aktif di Mode Hening & Jangan Ganggu standar (saluran Alarm).",
      dndOverrideActive: "Pengecualian Jangan Ganggu Hening Total aktif",
      dndOpenSettingsBtn: "Buka pengaturan Jangan Ganggu",
      dndLeaveVibrateOffBadge: "Biarkan MATI",
      dndLeaveVibrateOffNote:
        "Biarkan Getar MATI di halaman ini — Noon memutar pola khusus Anda langsung lewat motor ponsel.",
      dndTurnOnNote:
        "Aktifkan ini hanya jika ingin pengingat salat tetap masuk saat mode Hening Total.",
      stepHapticTitle: "Pilih rasa getaran Anda",
      stepHapticSub:
        "Setiap gaya memiliki 3 irama berbeda untuk Pra-salat, Masuk Waktu, dan Pasca-salat. Ketuk untuk langsung merasakan.",
      hapticsEducationLead: "3 tahap berbeda di setiap gaya",
      hapticsPhoneWatchLabel: "Ponsel & Jam Wear OS",
      remindMeLaterBtn: "Ingatkan nanti",
      remindNoticeTitle: "Kami akan mengingatkan dengan tenang",
      remindNoticeBodyNotifOn:
        "Kami akan mengirim satu pengingat hening 5 menit setelah Isya berikutnya (dan satu pengingat terakhir 2 minggu kemudian jika belum selesai). Item lain yang ditunda digabung dalam pengingat yang sama.",
      remindNoticeBodyNotifOff:
        "Karena notifikasi belum aktif, kami akan menampilkan satu kartu tenang di bagian atas Jadwal agar Anda bisa melanjutkan kapan saja.",
      remindNoticeConfirmBtn: "Mengerti",
      resumeEyebrow: "SELESAIKAN PERSIAPAN NOON",
      skipNote:
        "Anda dapat mengubah semua 7 gaya getaran, kekuatan, pengulangan 2×, dan waktu per salat kapan saja di tab Pengingat.",
      skipBtn: "Lewati dulu",
      skipShortBtn: "Lewati",
      backBtn: "Kembali",
      nextBtn: "Lanjut",
      doneBtn: "Selesai persiapan",
    },
    feedback: {
      wearReadyDefault: "Siap disinkronkan ke Wear OS",
      phoneMutedNotice:
        "Notifikasi ponsel dibisukan — ubah ke Kuat di saku agar pengingat salat bergetar",
      phoneMotorUnavailable: "Perangkat keras getaran ponsel tidak tersedia",
      gpsDeclined: "Izin lokasi ditolak — pilih zona secara manual",
      gpsFailed: "Tidak dapat mengunci GPS — mempertahankan zona saat ini",
      updatingLocationNow: "Memperbarui lokasi & waktu salat...",
      loadingTimeoutOffline: "Tidak ada koneksi. Menggunakan jadwal tersimpan.",
      tapToDismissLoading: "Ketuk di mana saja untuk lanjut",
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
    testerPreview: {
      openFromLabBtn: "Pratinjau Timer (Ramadan–Lebaran)",
      title: "Pratinjau Penguji Timer",
      subtitle:
        "Pilih tanggal dan waktu mana pun dari 40 hari sebelum Ramadan 1448 hingga 4 Syawal untuk melihat notifikasi timer seketika.",
      activeBanner: "Waktu pratinjau aktif di bilah notifikasi",
      returnLiveBtn: "Kembali ke waktu nyata",
      presetsHeading: "TANGGAL UTAMA (1448H)",
      timeOfDayHeading: "WAKTU HARI & LANGKAH",
      designHeading: "DESAIN TIMER & HALO MUSIM",
      expectedReadoutHeading: "TEKS & HALO YANG DIHARAPKAN",
      closeBtn: "Tutup",
    },
  },

  ar: {
    emblemReveal: {
      tagline: "وقتٌ يُستشعَر، وإيمانٌ يُستحضَر.",
      tapToReturnHint: "اضغط في أي مكان للعودة",
      a11yLabel: "حركة شعار نون. اضغط في أي مكان للعودة.",
      scheduleA11yHint: "انقر مرتين لإعادة تشغيل حركة شعار نون",
    },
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
      notSetTitle: "اختر موقعك",
      notSetBody:
        "يحتاج نون إلى موقعك لعرض مواقيت الصلاة والمؤقت والقبلة بدقة. لم يتم تحديد موقع بعد.",
      notSetDetectBtn: "تحديد الموقع",
      notSetManualBtn: "اختيار يدوي",
      estimateTag: "تقديري",
      adjustedTag: "معدّل",
      offlineEstimateBody:
        "تقدير فلكي دون اتصال. يعود الجدول الرسمي عند الاتصال.",
      cachedBannerBody: "عرض الجدول المحفوظ. اسحب للأسفل للتحديث.",
      dismissNoticeA11y: "إغلاق إشعار تغيير المنطقة",
      deferredSetupTitle: "أكمل إعداد نون",
      deferredSetupBody: (count) =>
        `تبقّت ${count} من خطوات الإعداد الاختيارية — يمكنك المتابعة في أي وقت.`,
      deferredSetupBtn: "متابعة الإعداد",
      timerMissingTitle: "المؤقت غير ظاهر",
      timerMissingNotificationsOff: "إشعارات نون متوقفة حالياً.",
      timerMissingTimerOff: "مؤقت الصلاة المباشر متوقف.",
      timerMissingStoppedByPhone: "قام هاتفك بإغلاق المؤقت أو إزالته.",
      timerMissingFixBtn: "إعادة التشغيل",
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
      istiwaAzamNotice: (time) =>
        `تكون الشمس فوق الكعبة تماماً الساعة ${time} بتوقيتك. عندها يكون ظل الجسم العمودي على خط القبلة: القبلة من طرف الظل نحو قاعدة الجسم.`,
      refreshGpsBtn: "تحديد GPS",
      locatingBtn: "جارٍ التحديد...",
      precisionPreciseLabel: "GPS دقيق",
      precisionApproxLabel: "GPS تقريبي",
      precisionSavedLabel: "منطقة محفوظة",
      approxMapNoticeTitle: "موقع تقريبي على الخريطة",
      approxMapNoticeBody:
        "يشارك هاتفك حالياً موقعاً تقريبياً للمنطقة. فعّل GPS الدقيق لتحديد مبناك بدقة، أو اسحب المؤشر فوق السطح.",
      enablePreciseBtn: "استخدام GPS الدقيق",
      howToBtn: "طريقة الاستخدام",
      howToTitle: "التحقق من القبلة عبر الشمس",
      howToSubtitle:
        "تحقق فلكي دون اتصال بنسبة 100% — لا يتأثر بالمعادن أو المغناطيس أو أخطاء البوصلة.",
      howToFaceSunTitle: "الخيار أ · التوجيه نحو الشمس",
      howToFaceSunSteps: [
        "أمسك هاتفك أفقياً في ضوء الشمس المباشر أو قرب نافذة مشمسة.",
        "استدر حتى يشير رمز الشمس عند الساعة 12 مباشرة إلى الشمس الحقيقية.",
        "دون تدوير الهاتف، يشير الشعاع الذهبي للكعبة مباشرة نحو القبلة.",
      ],
      howToShadowTitle: "الخيار ب · استخدام الظل",
      howToShadowSteps: [
        "أوقف قلماً عمودياً في الشمس ليرسم ظلاً واضحاً على سطح مستوٍ.",
        "انتقل إلى وضع الظل وطابق الخط المتقطع عند الساعة 12 بموازاة ذلك الظل.",
        "يشير الشعاع الذهبي للكعبة الآن مباشرة نحو القبلة.",
      ],
      howToCloseBtn: "حسناً",
    },
    alerts: {
      screenTitle: "الاهتزازات والمؤقت",
      screenSubtitle:
        "اهتزازات هادئة ومميزة على هاتفك وساعة Wear OS — دون صوت أذان مزعج.",
      subTabTiming: "الصلوات والوقت",
      subTabFeel: "نمط الاهتزاز",
      subTabDelivery: "التنبيه والمؤقت",
      activeFeelPrefix: "النمط النشط",
      changeFeelBtn: "تغيير النمط",
      attentionBannerAlertsOff:
        "اهتزازات الصلاة على الهاتف متوقفة — اضغط للمراجعة في التنبيه والمؤقت.",
      attentionBannerPermissions:
        "بعض أذونات تنبيهات أندرويد تحتاج تفعيل — اضغط للمراجعة.",
      phoneVibrationsTitle: "اهتزازات الهاتف المخصصة",
      phoneVibrationsSub:
        "تشغيل نمط نون المباشر عبر المحرك بدلاً من اهتزاز النظام المعتاد",
      liveCountdownTitle: "إشعار العد التنازلي المباشر",
      liveCountdownSub:
        "مؤقت هادئ للصلاة القادمة في شريط الإشعارات وشاشة القفل",
      pinCountdownLabel: "إظهار دائم",
      alwaysShowSub: "يعود تلقائياً خلال ثوانٍ إذا أُزيل",
      timerStyleHeading: "تصميم المؤقت",
      timerStyleCincin: "Cincin",
      timerStyleCincinSub: "التركيز على الصلاة القادمة",
      timerStyleSehari: "Sehari",
      timerStyleSehariSub: "الصلوات الخمس بنظرة واحدة",
      seasonalHaloTitle: "هالة رمضان والعيد",
      seasonalHaloSub:
        "يعرض الهالة الخارجية لـ 30 يوماً قبل رمضان وخلاله وفي العيد",
      vibrationChannelLabel: "قناة الاهتزاز",
      channelPocketStrong: "واضح في الجيب",
      channelQuietMute: "هادئ (يتبع الصامت)",
      silentDndDisclosure:
        "عند التفعيل، سيهتز هاتفك لتنبيهات الصلاة حتى عند تفعيل الوضع الصامت أو عدم الإزعاج.",
      silentDndDetail:
        "يستخدم قناة اهتزاز المنبه في أندرويد ليعمل في الوضع الصامت وعدم الإزعاج القياسي (عند السماح بالمنبهات). لوضع «الصمت التام»، اضغط أدناه لتفعيل تجاوز عدم الإزعاج لقناة نون.",
      openChannelOverrideBtn: "فتح إعدادات تجاوز عدم الإزعاج",
      dndOverrideGrantedBadge: "تم تفعيل تجاوز عدم الإزعاج الكامل",
      permissionsHeading: "أذونات أندرويد",
      locationPermTitle: "الموقع (المنطقة وخريطة القبلة)",
      locationPermPrecise: "GPS الدقيق مفعّل",
      locationPermApprox: "GPS تقريبي — اضغط للترقية إلى الدقيق",
      locationPermDenied: "الموقع متوقف — اضغط لتحديد منطقتك",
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
      signatureGroupHeading: "الأنماط الكلاسيكية والمميزة (4)",
      studioGroupHeading: "الأنماط الإيقاعية (3)",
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
        "يحافظ «متوازن» على موجة Noon Classic الأصلية (970 مللي ثانية)؛ بينما يضبط «لطيف» و«قوي» الشدة ووضوح الجيب مع حفظ فواصل السكون.",
      durationOnlyStrengthHint:
        "يضبط محرك هذا الهاتف مدة النبضات بين لطيف ومتوازن وقوي لوضوح أفضل في الجيب.",
      reducedSensoryStrengthHint:
        "وضع تقليل الحساسية مفعّل ويستبدل قوة الاهتزاز بنقرة لطيفة.",
      reducedSensoryUnlockBtn: "إيقاف وتطبيق",
      repeatTwiceTitle: "تكرار النمط مرتين لتنبيهات الصلاة",
      repeatTwiceSub:
        "يشغّل الإيقاع الكامل مرتين مع فاصل واضح — أسهل بكثير للشعور به في الجيب أو الحقيبة",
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
          category: "متباعد · رحب",
          tagline: "رنّات متباعدة يحيط بها صمت واسع وهادئ",
          bestFor: "وضوح متمهّل مع فواصل سكون واسعة",
        },
        silk_breath: {
          category: "ناعم · هادئ",
          tagline: "أمواج تنفّس لطيفة تفصلها لحظات سكون حقيقية",
          bestFor: "الأماكن الهادئة والمسجد واللمس اللطيف",
        },
        heartbeat_nudge: {
          category: "مزدوج · دافئ",
          tagline: "نبضات قلب متزنة في أزواج مع وقفات راحة هادئة",
          bestFor: "الحركة اليومية في الجيب واليد",
        },
        noor: {
          category: "متدرّج · واضح",
          tagline: "قمم متصاعدة تدريجياً تبلغ ذروة مركزية مشرقة ثم تهدأ",
          bestFor: "أوضح تدرّج بين قبل الصلاة والوقت وبعدها",
        },
        coin_spin: {
          category: "حركي · متسارع",
          tagline: "دوران متسارع وتوقف مركزي حاسم ثم تباطؤ واستقرار",
          bestFor: "إحساس واضح بالحركة والإيقاع",
        },
        dewdrop_tap: {
          category: "خفيف · نقرات",
          tagline: "نقرات ندى متقطعة مع ارتداد خفيف وتموّج متلاشٍ",
          bestFor: "للمكتب واليد · أخف في الجيوب السميكة",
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
        "تحديث لغة الواجهة والإشعارات وتسمية الصلوات الافتراضية.",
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
        "تنبيهات اهتزاز هادئة وقبلة صادقة لأندرويد وساعة Wear OS بذاكرة 30 يوماً دون اتصال ودون استنزاف GPS الساعة.",
      viewMorphBtn: "إعادة عرض حركة شعار نون",
      reopenSetupBtn: "فتح دليل الإعداد والأذونات",
    },
    onboarding: {
      eyebrow: "إعداد نون",
      title: "الصلاة، حاضرة بهدوء",
      subtitle:
        "بضع خطوات سريعة لتعمل مواقيت الصلاة وخريطة القبلة والاهتزازات الهادئة بدقة.",
      stepProgressLabel: (step, total) => `الخطوة ${step} من ${total}`,
      stepTab1: "1. اللغة والموقع",
      stepTab2: "2. الأذونات",
      stepTab3: "3. الاهتزاز",
      stepLanguageTitle: "اختر لغة التطبيق",
      stepLanguageBody:
        "يحدّث الواجهة وتسمية الصلوات والإشعارات فوراً.",
      stepLocationTitle: "تفعيل الموقع الدقيق",
      stepLocationSub:
        "اختر «دقيق» و«أثناء استخدام التطبيق» ليحمّل نون مواقيت منطقتك الرسمية ويحدد موقع مبناك بدقة على خريطة القبلة.",
      locationPrivacyNote:
        "يُستخدم فقط أثناء فتح نون — ولا يتم تتبعك في الخلفية أبداً.",
      locationPopupTitle: "السماح لنون بالوصول إلى الموقع؟",
      locationPopupPrecise: "دقيق",
      locationPopupApprox: "تقريبي",
      locationPopupWhileUsing: "أثناء استخدام التطبيق",
      locationDetectedPrefix: "تم رصد الموقع",
      locationLoadingLabel: "جارٍ تحديد منطقتك ومواقيت الصلاة...",
      locationPreciseGranted: "الموقع الدقيق مفعّل",
      locationApproxGranted:
        "الموقع التقريبي مفعّل — اضغط أدناه للترقية إلى GPS الدقيق",
      locationNotGranted: "لم يتم تحديد موقع بعد",
      locationAllowBtn: "السماح بالموقع الدقيق",
      locationUpgradeBtn: "الترقية إلى GPS الدقيق",
      locationSkipModalTitle: "تخطي إذن الموقع؟",
      locationSkipModalBody:
        "بدون تحديد الموقع، لن يعرض نون مواقيت الصلاة أو المؤقت أو القبلة حتى تختار موقعك. يمكنك اختيار مدينة يدوياً أدناه أو لاحقاً.",
      locationSkipManualHeading: "اختر منطقة يدوياً",
      locationSkipKeepDefaultBtn: "المتابعة بدون موقع",
      locationSkipBackBtn: "العودة إلى GPS",
      grantMissingPermsBtn: "منح الأذونات الأساسية",
      allPermsReadyLabel: "أذونات التنبيه الأساسية جاهزة",
      stepAlertsTitle: "منبهات دقيقة في الوقت المحدد",
      stepAlertsSub:
        "اسمح بالمنبهات الدقيقة ليعمل الاهتزاز المخصص في الدقيقة المحددة حتى عند قفل الشاشة.",
      exactAlarmGranted: "المنبهات الدقيقة مفعّلة",
      exactAlarmNeeded: "المنبهات الدقيقة متوقفة — اسمح بها لدقة التوقيت",
      exactAlarmAllowBtn: "فتح المنبهات الدقيقة",
      stepNotifTitle: "الإشعارات والمؤقت المباشر",
      stepNotifSub:
        "اسمح بالإشعارات الهادئة لتنبيهات قبل الصلاة والوقت وبعد الصلاة ومؤقت العد التنازلي المباشر.",
      notifGranted: "تم منح إذن الإشعارات",
      notifAllowBtn: "السماح بالإشعارات",
      notifRowTipLabel:
        "تلميح: اضغط على أي صلاة في جدول اليوم لإيقاف أو تعديل تنبيه قبل/الوقت/بعد بشكل مستقل.",
      notifPinToggleTitle: "عرض وتثبيت مؤقت العد التنازلي",
      notifPinToggleSub:
        "يبقي المؤقت ظاهراً على شاشة القفل وشريط الإشعارات (يتيح أندرويد 14+ سحبه عند فتح القفل).",
      stepDndTitle: "السماح بالاهتزاز أثناء عدم الإزعاج",
      stepReliabilityTitle: "دقة التوقيت وعدم الإزعاج",
      stepReliabilitySub:
        "اضمن وصول الاهتزازات في الدقيقة المحددة واستمرارها حتى أثناء وضع الصمت التام في عدم الإزعاج.",
      dndStandardReady:
        "يعمل تلقائياً في الوضع الصامت وعدم الإزعاج القياسي (قناة المنبه).",
      dndOverrideActive: "تم تفعيل تجاوز عدم الإزعاج الكامل",
      dndOpenSettingsBtn: "فتح إعدادات عدم الإزعاج",
      dndLeaveVibrateOffBadge: "اتركه متوقفاً",
      dndLeaveVibrateOffNote:
        "اترك خيار الاهتزاز متوقفاً في هذه الصفحة — نون يشغّل نمطك المخصص مباشرة على المحرك.",
      dndTurnOnNote:
        "فعّل هذا الخيار فقط إذا أردت وصول تنبيهات الصلاة أثناء وضع الصمت التام.",
      stepHapticTitle: "اختر نمط الاهتزاز المناسب",
      stepHapticSub:
        "لكل نمط 3 إيقاعات مميزة لقبل الصلاة ودخول الوقت وبعد الصلاة. اضغط للتجربة فوراً.",
      hapticsEducationLead: "3 مراحل مميزة لكل نمط",
      hapticsPhoneWatchLabel: "الهاتف وساعة Wear OS",
      remindMeLaterBtn: "ذكّرني لاحقاً",
      remindNoticeTitle: "سنذكّرك بهدوء",
      remindNoticeBodyNotifOn:
        "سنرسل تذكيراً صامتاً واحداً بعد 5 دقائق من صلاة العشاء القادمة (وتذكيراً أخيراً بعد أسبوعين إن لم يكتمل). أي عناصر مؤجّلة أخرى ستُجمع في التذكير نفسه.",
      remindNoticeBodyNotifOff:
        "بما أن الإشعارات غير مفعّلة بعد، سنعرض بطاقة هادئة واحدة أعلى جدول المواقيت لتكمل متى شئت.",
      remindNoticeConfirmBtn: "حسناً",
      resumeEyebrow: "إكمال إعداد نون",
      skipNote:
        "يمكنك تخصيص جميع أنماط الاهتزاز الـ 7 وقوتها والتكرار 2× وأوقات كل صلاة في أي وقت من تبويب التنبيهات.",
      skipBtn: "تخطي الآن",
      skipShortBtn: "تخطي",
      backBtn: "رجوع",
      nextBtn: "التالي",
      doneBtn: "إنهاء الإعداد",
    },
    feedback: {
      wearReadyDefault: "جاهز للمزامنة مع Wear OS",
      phoneMutedNotice:
        "إشعارات الهاتف مكتومة — بدّل إلى «واضح في الجيب» لتعمل الاهتزازات",
      phoneMotorUnavailable: "محرك اهتزاز الهاتف غير متوفر",
      gpsDeclined: "تم رفض إذن الموقع — اختر المنطقة يدوياً",
      gpsFailed: "تعذّر تحديد موقع GPS — الإبقاء على المنطقة الحالية",
      updatingLocationNow: "جارٍ تحديث الموقع ومواقيت الصلاة...",
      loadingTimeoutOffline: "لا يوجد اتصال. يتم استخدام الجدول المحفوظ.",
      tapToDismissLoading: "اضغط في أي مكان للمتابعة",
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
    testerPreview: {
      openFromLabBtn: "معاينة المؤقت (رمضان والعيد)",
      title: "معاينة المؤقت للاختبار",
      subtitle:
        "انتقل إلى أي تاريخ ووقت من 40 يوماً قبل رمضان 1448 إلى 4 شوال لمعاينة إشعار المؤقت فوراً.",
      activeBanner: "وقت المعاينة نشط في شريط الإشعارات",
      returnLiveBtn: "العودة إلى الوقت الحقيقي",
      presetsHeading: "التواريخ الرئيسية (1448هـ)",
      timeOfDayHeading: "وقت اليوم والتقديم",
      designHeading: "تصميم المؤقت وهالة الموسم",
      expectedReadoutHeading: "النص والهالة المتوقعة",
      closeBtn: "إغلاق",
    },
  },
};

export function getNoonCopy(lang: AppLanguageId): NoonUiCopy {
  return COPY_BY_LANG[lang] ?? COPY_BY_LANG.en;
}
