import type {
  AppLanguageId,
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
  tafsiranLabel: string;
  tafsiran: string;
  tapToReturnHint: string;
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

const AYAH_TAFSIRAN: Record<
  AppLanguageId,
  { label: string; text: string; tapToReturn: string }
> = {
  ms: {
    label: "Tafsiran Ringkas",
    text: "Surah Al-Qalam dimulakan dengan huruf muqatta‘ah Nūn — yang hikmah penuhnya hanya di sisi Allah — diikuti sumpah demi Pena dan segala yang dicatat. Para ulama tafsir menghuraikan sumpah ini sebagai pemuliaan terhadap ilmu, amanah catatan, dan ingatan yang tenang pada setiap peredaran waktu.",
    tapToReturn: "Sentuh di mana-mana untuk kembali",
  },
  id: {
    label: "Tafsiran Singkat",
    text: "Surah Al-Qalam diawali huruf muqatta‘ah Nūn — yang makna utuhnya hanya diketahui Allah — lalu sumpah demi Pena dan apa yang dituliskan. Para mufasir memaknainya sebagai pemuliaan terhadap ilmu, ketelitian catatan, dan zikir yang tenang di sepanjang pergantian waktu.",
    tapToReturn: "Ketuk di mana saja untuk kembali",
  },
  en: {
    label: "Tafsiran & Reflection",
    text: "Surah Al-Qalam opens with Nūn — one of the detached letters whose full wisdom rests with Allah — followed by an oath by the Pen and all that is faithfully inscribed. Classical scholars reflect on this oath as honoring sacred knowledge, recorded truth, and calm remembrance across every passing hour.",
    tapToReturn: "Tap anywhere to return",
  },
  ar: {
    label: "تفسير موجز",
    text: "تُفتَتَح سورة القلم بحرف «نٓ» من الحروف المقطّعة التي يُردّ علمها إلى الله، تليه قسمٌ بالقلم وبما يسطره الكاتبون؛ إجلالاً لقيمة العلم والبيان وصدق التدوين، وتذكيراً بطمأنينة الذكر في تعاقب الأوقات.",
    tapToReturn: "اضغط في أي مكان للعودة",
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

  const taf = AYAH_TAFSIRAN[lang];
  return {
    surahRef,
    arabic,
    waqf,
    verseRemainder,
    transliteration,
    translations,
    tafsiranLabel: taf.label,
    tafsiran: taf.text,
    tapToReturnHint: taf.tapToReturn,
    isArabicUi: lang === "ar",
  };
}

export interface NoonUiCopy {
  tabs: {
    schedule: string;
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
    offlineEstimatePrefix: string;
    cachedBannerPrefix: string;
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
    tactileStylesHeading: string;
    strengthHeading: string;
    strengthLabels: Record<HapticStrengthPreset, string>;
    classicFixedStrengthHint: string;
    reducedSensoryTitle: string;
    reducedSensorySub: string;
    lowFidelityNotice: string;
    allPrayersTab: string;
    perPrayerTab: string;
    prePrayerTitle: string;
    waktuTitle: string;
    postPrayerTitle: string;
    feelOnPhone: string;
    feelOnWatch: string;
    optionalEventsTitle: string;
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
    hijriHeading: string;
    appearanceHeading: string;
    expressLaunchTitle: string;
    expressLaunchSub: string;
    wearCompanionHeading: string;
    syncWatchNowBtn: string;
    aboutHeading: string;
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
}

const COPY_BY_LANG: Record<AppLanguageId, NoonUiCopy> = {
  en: {
    tabs: { schedule: "Schedule", alerts: "Alerts", settings: "Settings" },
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
      offlineEstimatePrefix: "Offline estimate (Fajr 20° / Isha 18°).",
      cachedBannerPrefix: "Showing cached schedule",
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
      tactileStylesHeading: "TACTILE SIGNATURE STYLE (TAP TO FEEL)",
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
      allPrayersTab: "All prayers",
      perPrayerTab: "Per prayer",
      prePrayerTitle: "Pre-prayer reminder",
      waktuTitle: "Prayer time (Waktu)",
      postPrayerTitle: "Post-prayer reminder",
      feelOnPhone: "Feel on Phone",
      feelOnWatch: "Feel on Watch",
      optionalEventsTitle: "Optional events: Imsak & Syuruk",
    },
    settings: {
      screenTitle: "Settings",
      languageHeading: "APP LANGUAGE",
      languageSub:
        "Updates interface text, Ayah 68:1 tafsiran, and default prayer naming.",
      locationHeading: "LOCATION & AUTHORITY",
      detectGpsBtn: "Detect my zone via GPS",
      detectingGpsBtn: "Detecting zone...",
      quickZoneSwitch: "Quick zone switch",
      namingHeading: "PRAYER NAMING PRESET",
      hijriHeading: "HIJRI CALENDAR",
      appearanceHeading: "APPEARANCE & LAUNCH",
      expressLaunchTitle: "Express instant launch",
      expressLaunchSub: "Skip launch breath and open Schedule in under 300 ms",
      wearCompanionHeading: "WEAR OS COMPANION",
      syncWatchNowBtn: "Push 30-day schedule & alerts to Watch",
      aboutHeading: "ABOUT NOON",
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
        "You can feel and customize all tactile styles, strengths, and per-prayer offsets anytime in the Alerts tab.",
      skipBtn: "Skip for now",
      doneBtn: "Save & continue",
    },
  },
  ms: {
    tabs: { schedule: "Jadual", alerts: "Isyarat", settings: "Tetapan" },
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
      offlineEstimatePrefix: "Anggaran luar talian (Subuh 20° / Isyak 18°).",
      cachedBannerPrefix: "Memaparkan jadual tersimpan",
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
      tactileStylesHeading: "GAYA GETARAN KHAS (SENTUH UNTUK RASA)",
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
      allPrayersTab: "Semua solat",
      perPrayerTab: "Setiap solat",
      prePrayerTitle: "Peringatan pra-solat",
      waktuTitle: "Masuk waktu (Waktu)",
      postPrayerTitle: "Peringatan pasca-solat",
      feelOnPhone: "Rasa di Telefon",
      feelOnWatch: "Rasa di Jam",
      optionalEventsTitle: "Peristiwa pilihan: Imsak & Syuruk",
    },
    settings: {
      screenTitle: "Tetapan",
      languageHeading: "BAHASA APLIKASI",
      languageSub:
        "Mengemas kini teks antaramuka, tafsiran Ayat 68:1 dan nama waktu solat.",
      locationHeading: "LOKASI & ZON SOLAT",
      detectGpsBtn: "Kesan zon saya melalui GPS",
      detectingGpsBtn: "Mengesan zon...",
      quickZoneSwitch: "Tukar zon pantas",
      namingHeading: "NAMA WAKTU SOLAT",
      hijriHeading: "KALENDAR HIJRAH",
      appearanceHeading: "PAPARAN & PELANCARAN",
      expressLaunchTitle: "Pelancaran pantas",
      expressLaunchSub: "Langkau animasi pelancaran dan buka Jadual (< 300 ms)",
      wearCompanionHeading: "JAM WEAR OS",
      syncWatchNowBtn: "Hantar jadual 30 hari & isyarat ke Jam",
      aboutHeading: "TENTANG NOON",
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
        "Anda boleh mencuba dan mengubah semua gaya getaran pada bila-bila masa di tab Isyarat.",
      skipBtn: "Langkau buat masa ini",
      doneBtn: "Simpan & teruskan",
    },
  },
  id: {
    tabs: { schedule: "Jadwal", alerts: "Pengingat", settings: "Pengaturan" },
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
      offlineEstimatePrefix: "Estimasi luring (Subuh 20° / Isya 18°).",
      cachedBannerPrefix: "Menampilkan jadwal tersimpan",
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
      tactileStylesHeading: "GAYA GETARAN KHAS (KETUK UNTUK RASAKAN)",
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
      allPrayersTab: "Semua salat",
      perPrayerTab: "Per salat",
      prePrayerTitle: "Pengingat pra-salat",
      waktuTitle: "Masuk waktu (Waktu)",
      postPrayerTitle: "Pengingat pasca-salat",
      feelOnPhone: "Rasakan di Ponsel",
      feelOnWatch: "Rasakan di Jam",
      optionalEventsTitle: "Peristiwa opsional: Imsak & Terbit",
    },
    settings: {
      screenTitle: "Pengaturan",
      languageHeading: "BAHASA APLIKASI",
      languageSub:
        "Memperbarui bahasa antarmuka, tafsiran Ayat 68:1, dan nama waktu salat.",
      locationHeading: "LOKASI & OTORITAS",
      detectGpsBtn: "Deteksi zona lewat GPS",
      detectingGpsBtn: "Mendeteksi zona...",
      quickZoneSwitch: "Pilih zona cepat",
      namingHeading: "NAMA WAKTU SALAT",
      hijriHeading: "KALENDER HIJRIAH",
      appearanceHeading: "TAMPILAN & PELUNCURAN",
      expressLaunchTitle: "Peluncuran instan",
      expressLaunchSub: "Lewati animasi pembuka dan buka Jadwal (< 300 ms)",
      wearCompanionHeading: "JAM WEAR OS",
      syncWatchNowBtn: "Kirim jadwal 30 hari & pengingat ke Jam",
      aboutHeading: "TENTANG NOON",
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
        "Anda dapat merasakan dan mengubah semua gaya getaran kapan saja di tab Pengingat.",
      skipBtn: "Lewati dulu",
      doneBtn: "Simpan & lanjutkan",
    },
  },
  ar: {
    tabs: { schedule: "المواقيت", alerts: "التنبيهات", settings: "الإعدادات" },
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
      offlineEstimatePrefix: "تقدير دون اتصال (الفجر 20° / العشاء 18°).",
      cachedBannerPrefix: "عرض الجدول المحفوظ",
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
      tactileStylesHeading: "أنماط الاهتزاز المميزة (اضغط للتجربة)",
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
      allPrayersTab: "جميع الصلوات",
      perPrayerTab: "لكل صلاة",
      prePrayerTitle: "تنبيه قبل الصلاة",
      waktuTitle: "دخول الوقت",
      postPrayerTitle: "تذكير بعد الصلاة",
      feelOnPhone: "جرّب على الهاتف",
      feelOnWatch: "جرّب على الساعة",
      optionalEventsTitle: "مواقيت اختيارية: الإمساك والشروق",
    },
    settings: {
      screenTitle: "الإعدادات",
      languageHeading: "لغة التطبيق",
      languageSub:
        "تحديث لغة الواجهة وتفسير الآية 68:1 وتسمية الصلوات الافتراضية.",
      locationHeading: "الموقع والمنطقة",
      detectGpsBtn: "تحديد منطقتي عبر GPS",
      detectingGpsBtn: "جارٍ تحديد المنطقة...",
      quickZoneSwitch: "تبديل سريع للمنطقة",
      namingHeading: "تسمية الصلوات",
      hijriHeading: "التقويم الهجري",
      appearanceHeading: "المظهر والتشغيل",
      expressLaunchTitle: "تشغيل فوري سريع",
      expressLaunchSub: "تخطي حركة الافتتاح وفتح المواقيت في أقل من 300 مللي ثانية",
      wearCompanionHeading: "ساعة Wear OS",
      syncWatchNowBtn: "مزامنة جدول 30 يوماً والتنبيهات مع الساعة",
      aboutHeading: "عن نون",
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
        "يمكنك تجربة وتخصيص جميع أنماط الاهتزاز وقوتها في أي وقت من تبويب التنبيهات.",
      skipBtn: "تخطي الآن",
      doneBtn: "حفظ ومتابعة",
    },
  },
};

export function getNoonCopy(lang: AppLanguageId): NoonUiCopy {
  return COPY_BY_LANG[lang] ?? COPY_BY_LANG.en;
}
