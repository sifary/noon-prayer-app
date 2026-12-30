import type { AppLanguageId } from "@shared/src/prayer-types";

export interface Phase3UiCopy {
  common: {
    close: string;
    back: string;
    done: string;
    on: string;
    off: string;
    yes: string;
    no: string;
    skip: string;
    next: string;
  };
  locationPicker: {
    searchPlaceholder: string;
    malaysiaStatesHeading: string;
    otherRegionsHeading: string;
    allStatesBtn: string;
    districtCount: (n: number) => string;
    splitZoneHint: string;
    mainZoneTag: string;
    noMatch: string;
    dosmCredit: string;
  };
  isyarat: {
    title: string;
    subtitle: string;
    groupWhen: string;
    beforePrayer: string;
    atPrayerTime: string;
    afterPrayer: string;
    minutesChip: (n: number) => string;
    setPerPrayer: string;
    allSameValue: string;
    perPrayerValue: string;
    groupFeel: string;
    vibrationStyleRow: string;
    strengthSoft: string;
    strengthMedium: string;
    strengthStrong: string;
    feelNowBtn: string;
    groupWhere: string;
    phoneRow: string;
    watchRow: string;
    watchSubConnected: (watchName: string, styleLabel: string) => string;
    watchSubNotConnected: string;
    followPhoneTag: string;
    minutePickerTitleBefore: string;
    minutePickerTitleAfter: string;
    minutePickerNote: string;
    perPrayerPageTitle: string;
    perPrayerResetAllBtn: string;
    obligatoryGroup: string;
    optionalGroup: string;
    optionalGroupHint: string;
    stylePageTitle: string;
    stylePageHint: string;
    vibrateWhileSilentTitle: string;
    vibrateWhileSilentSub: string;
    repeatTwiceTitle: string;
    repeatTwiceSub: string;
    reducedSensoryTitle: string;
    reducedSensorySub: string;
    reducedSensoryLockedNote: string;
    reducedSensoryUnlockBtn: string;
    tryPre: string;
    tryWaktu: string;
    tryPost: string;
    tryAllThree: string;
    stopTry: string;
    watchStyleNote: string;
  };
  tetapan: {
    title: string;
    semakTitle: string;
    semakAllGood: string;
    semakIssuesCount: (n: number) => string;
    groupOnScreen: string;
    timerRow: string;
    timerOffValue: string;
    groupPrayerTimes: string;
    locationRow: string;
    locationNotSet: string;
    hijriRayaRow: string;
    hijriOfficialValue: string;
    hijriAdjustedValue: (offset: number) => string;
    prayerNamesRow: string;
    groupApp: string;
    languageRow: string;
    themeMotionRow: string;
    themeDarkShort: string;
    themeLightShort: string;
    themeSystemShort: string;
    themeAppOnlyNote: string;
    reduceOpeningAnimTitle: string;
    reduceOpeningAnimSub: string;
    watchRow: string;
    watchNotConnected: string;
    watchConnectedNoApp: (name: string) => string;
    watchSyncedJustNow: string;
    watchSyncedMinsAgo: (mins: number) => string;
    watchSyncedReady: string;
    watchStyleTitle: string;
    watchSyncNowBtn: string;
    aboutRow: string;
    aboutVersionTag: string;
    aboutHeadingLine: string;
    aboutBody: string;
    replayEmblemBtn: string;
    reopenSetupBtn: string;
    timerPageTitle: string;
    timerEnableTitle: string;
    timerEnableSub: string;
    alwaysShowTitle: string;
    alwaysShowSub: string;
    ramadanRayaHaloTitle: string;
    ramadanRayaHaloSub: string;
    cincinSub: string;
    sehariSub: string;
    locationPageTitle: string;
    detectLocationBtn: string;
    detectingLocationBtn: string;
    chooseStateDistrictHeading: string;
    tarikhRayaTitle: string;
    tarikhRayaOfficial: string;
    tarikhRayaEarly: string;
    tarikhRayaLate: string;
    tarikhRayaNote: string;
    renunganRamadanTitle: string;
    renunganRamadanSub: string;
    sahurAlertTitle: string;
    sahurAlertSub: string;
  };
  semak: {
    title: string;
    heroAllGoodTitle: string;
    heroAllGoodSub: string;
    heroNeedsFixTitle: (n: number) => string;
    heroNeedsFixSub: string;
    rowOnTimeTitle: string;
    rowOnTimeOk: string;
    rowOnTimeFix: string;
    rowNotifTitle: string;
    rowNotifOk: string;
    rowNotifFix: string;
    rowLocationTitle: string;
    rowLocationOk: (place: string) => string;
    rowLocationMissing: string;
    rowTimetableTitle: string;
    rowTimetableOk: (untilDate: string) => string;
    rowTimetableNeedsRefresh: string;
    rowTimetableMissing: string;
    rowBatteryTitle: string;
    rowBatteryOk: string;
    rowBatteryWarn: string;
    rowBatteryStepsTitle: (brand: string) => string;
    rowBatterySteps: (brand: string) => readonly string[];
    rowBatteryOpenBtn: string;
    rowWatchTitle: string;
    rowWatchOk: (name: string) => string;
    rowWatchNoApp: (name: string) => string;
    rowWatchDisconnected: string;
    btnAllow: string;
    btnFix: string;
    btnSetLocation: string;
    btnRefresh: string;
    btnSteps: string;
    btnSync: string;
    feelCardTitle: string;
    feelCardBody: string;
    feelSendTestBtn: string;
    feelDidYouFeelQuestion: string;
    feelYesReply: string;
    feelTroubleshootHeading: string;
    feelCause1Title: string;
    feelCause1Body: string;
    feelCause1Btn: string;
    feelCause2Title: string;
    feelCause2Body: string;
    feelCause2Btn: string;
    feelCause3Title: string;
    feelCause3Body: string;
    feelCause3Btn: string;
    dndSettingsLinkTitle: string;
    dndSettingsLinkBody: string;
    dndSettingsLinkBtn: string;
  };
  setup: {
    stepOf: (step: number, total: number) => string;
    step1Title: string;
    step1Why: string;
    step2Title: string;
    step2Why: string;
    step2DetectBtn: string;
    step2DetectingBtn: string;
    step2ManualBtn: string;
    step2HideManualBtn: string;
    step2DetectedPrefix: string;
    step3Title: string;
    step3Why: string;
    step3NotifTitle: string;
    step3NotifOk: string;
    step3NotifBtn: string;
    step3ExactTitle: string;
    step3ExactOk: string;
    step3ExactBtn: string;
    step3DndTitle: string;
    step3DndOk: string;
    step3DndOkSub: string;
    step3DndFixSub: string;
    step3DndBtn: string;
    step3CustomVibTitle: string;
    step3CustomVibOnSub: string;
    step3CustomVibOffSub: string;
    step4Title: string;
    step4Why: string;
    step4TestBtn: string;
    step4YesBtn: string;
    step4NoBtn: string;
    step4YesConfirm: string;
    step4NoHelp: string;
    step4OpenStrongBtn: string;
    step5Title: string;
    step5Why: string;
    step5WatchNote: (watchName: string) => string;
    step5FinishBtn: string;
    skipNote: string;
  };
}

function getBatteryStepsForBrand(
  brandRaw: string,
  lang: AppLanguageId
): { brandLabel: string; steps: readonly string[] } {
  const b = (brandRaw || "").toLowerCase();
  if (b.includes("samsung")) {
    return {
      brandLabel: "Samsung",
      steps:
        lang === "ms"
          ? [
              "Buka Tetapan > Aplikasi > Noon > Bateri.",
              "Pilih 'Tidak terhad' supaya telefon tidak menghentikan Noon.",
            ]
          : lang === "id"
            ? [
                "Buka Pengaturan > Aplikasi > Noon > Baterai.",
                "Pilih 'Tidak dibatasi' agar ponsel tidak menghentikan Noon.",
              ]
            : lang === "ar"
              ? [
                  "افتح الإعدادات > التطبيقات > نون > البطارية.",
                  "اختر «غير مقيد» حتى لا يوقف الهاتف تطبيق نون.",
                ]
              : [
                  "Open Settings > Apps > Noon > Battery.",
                  "Choose 'Unrestricted' so Samsung does not pause Noon.",
                ],
    };
  }
  if (b.includes("xiaomi") || b.includes("redmi") || b.includes("poco")) {
    return {
      brandLabel: "Xiaomi / Redmi",
      steps:
        lang === "ms"
          ? [
              "Buka Tetapan > Aplikasi > Urus aplikasi > Noon.",
              "Hidupkan 'Mula automatik' dan pilih Penjimat bateri > 'Tiada sekatan'.",
            ]
          : lang === "id"
            ? [
                "Buka Pengaturan > Aplikasi > Kelola aplikasi > Noon.",
                "Aktifkan 'Mulai otomatis' dan pilih Penghemat baterai > 'Tidak ada pembatasan'.",
              ]
            : lang === "ar"
              ? [
                  "افتح الإعدادات > التطبيقات > إدارة التطبيقات > نون.",
                  "فعّل «التشغيل التلقائي» واختر «بلا قيود» في موفر البطارية.",
                ]
              : [
                  "Open Settings > Apps > Manage apps > Noon.",
                  "Turn on Autostart and set Battery saver to 'No restrictions'.",
                ],
    };
  }
  if (b.includes("oppo") || b.includes("realme") || b.includes("oneplus")) {
    return {
      brandLabel: "OPPO / Realme / OnePlus",
      steps:
        lang === "ms"
          ? [
              "Buka Tetapan > Aplikasi > Noon > Penggunaan bateri.",
              "Benarkan aktiviti latar belakang dan mula automatik.",
            ]
          : lang === "id"
            ? [
                "Buka Pengaturan > Aplikasi > Noon > Penggunaan baterai.",
                "Izinkan aktivitas latar belakang dan mulai otomatis.",
              ]
            : lang === "ar"
              ? [
                  "افتح الإعدادات > التطبيقات > نون > استخدام البطارية.",
                  "اسمح بالنشاط في الخلفية والتشغيل التلقائي.",
                ]
              : [
                  "Open Settings > Apps > Noon > Battery usage.",
                  "Allow background activity and auto-launch.",
                ],
    };
  }
  if (b.includes("vivo") || b.includes("iqoo")) {
    return {
      brandLabel: "Vivo",
      steps:
        lang === "ms"
          ? [
              "Buka Tetapan > Bateri > Penggunaan kuasa latar belakang tinggi.",
              "Hidupkan suis untuk Noon.",
            ]
          : lang === "id"
            ? [
                "Buka Pengaturan > Baterai > Konsumsi daya latar belakang tinggi.",
                "Aktifkan tombol untuk Noon.",
              ]
            : lang === "ar"
              ? [
                  "افتح الإعدادات > البطارية > استهلاك الطاقة في الخلفية.",
                  "فعّل السماح لتطبيق نون.",
                ]
              : [
                  "Open Settings > Battery > High background power consumption.",
                  "Turn the switch on for Noon.",
                ],
    };
  }
  return {
    brandLabel: brandRaw?.trim() || "Android",
    steps:
      lang === "ms"
        ? [
            "Sentuh butang di bawah untuk buka senarai bateri Android.",
            "Cari Noon dan pilih 'Tidak dioptimumkan' atau 'Tidak terhad'.",
          ]
        : lang === "id"
          ? [
              "Ketuk tombol di bawah untuk membuka daftar baterai Android.",
              "Cari Noon lalu pilih 'Jangan optimalkan' atau 'Tidak dibatasi'.",
            ]
          : lang === "ar"
            ? [
                "اضغط الزر أدناه لفتح قائمة بطارية أندرويد.",
                "اختر نون ثم اختر «غير مقيد» أو «عدم التحسين».",
              ]
            : [
                "Tap below to open Android's battery list.",
                "Find Noon and choose 'Unrestricted' or 'Don't optimise'.",
              ],
  };
}

export const PHASE3_COPY_BY_LANG: Record<AppLanguageId, Phase3UiCopy> = {
  ms: {
    common: {
      close: "Tutup",
      back: "Kembali",
      done: "Selesai",
      on: "Hidup",
      off: "Mati",
      yes: "Ya",
      no: "Tidak",
      skip: "Langkau",
      next: "Seterusnya",
    },
    locationPicker: {
      searchPlaceholder: "Cari daerah, negeri atau zon...",
      malaysiaStatesHeading: "Malaysia (ikut negeri)",
      otherRegionsHeading: "Negara jiran",
      allStatesBtn: "Semua negeri",
      districtCount: (n) => `${n} daerah`,
      splitZoneHint:
        "Daerah ini mempunyai lebih daripada satu zon waktu solat. Pilih zon kawasan anda.",
      mainZoneTag: "Utama",
      noMatch: "Tiada daerah yang sepadan ditemui.",
      dosmCredit:
        "Sempadan daerah diadaptasi daripada data terbuka Jabatan Perangkaan Malaysia (DOSM).",
    },
    isyarat: {
      title: "Isyarat",
      subtitle: "Bila dan bagaimana Noon bergetar",
      groupWhen: "Bila",
      beforePrayer: "Sebelum masuk waktu",
      atPrayerTime: "Masuk waktu",
      afterPrayer: "Selepas solat",
      minutesChip: (n) => `${n} minit`,
      setPerPrayer: "Tetapkan ikut solat",
      allSameValue: "Semua sama",
      perPrayerValue: "Ikut solat",
      groupFeel: "Rasa",
      vibrationStyleRow: "Gaya getaran",
      strengthSoft: "Lembut",
      strengthMedium: "Sederhana",
      strengthStrong: "Kuat",
      feelNowBtn: "Cuba rasa",
      groupWhere: "Di mana",
      phoneRow: "Telefon",
      watchRow: "Jam",
      watchSubConnected: (watchName, styleLabel) =>
        `${watchName || "Jam Wear OS"} · ${styleLabel}`,
      watchSubNotConnected: "Tiada jam bersambung",
      followPhoneTag: "ikut telefon",
      minutePickerTitleBefore: "Berapa minit sebelum masuk waktu?",
      minutePickerTitleAfter: "Berapa minit selepas masuk waktu?",
      minutePickerNote:
        "Jika terlalu hampir dengan waktu solat, hanya getaran masuk waktu akan terasa.",
      perPrayerPageTitle: "Tetapkan ikut solat",
      perPrayerResetAllBtn: "Guna masa sama untuk semua solat",
      obligatoryGroup: "Solat fardu",
      optionalGroup: "Waktu pilihan",
      optionalGroupHint: "Biasanya untuk dilihat sahaja. Sentuh untuk hidupkan getaran.",
      stylePageTitle: "Gaya getaran",
      stylePageHint: "Sentuh satu gaya untuk merasai getarannya segera.",
      vibrateWhileSilentTitle: "Bergetar walau telefon senyap",
      vibrateWhileSilentSub:
        "Membolehkan getaran solat dirasai walaupun mod senyap aktif",
      repeatTwiceTitle: "Ulang getaran dua kali",
      repeatTwiceSub:
        "Getaran berulang dua kali, jadi lebih mudah dirasai di poket",
      reducedSensoryTitle: "Mod getaran lembut",
      reducedSensorySub:
        "Gantikan rentak panjang dengan satu ketukan ringkas yang tenang",
      reducedSensoryLockedNote:
        "Mod getaran lembut sedang aktif. Matikannya dahulu untuk mengubah kekuatan.",
      reducedSensoryUnlockBtn: "Matikan & guna",
      tryPre: "Sebelum",
      tryWaktu: "Waktu",
      tryPost: "Selepas",
      tryAllThree: "Rasa ketiga-tiga",
      stopTry: "Berhenti",
      watchStyleNote:
        "Untuk memilih gaya getaran jam secara berasingan, buka Tetapan > Jam.",
    },
    tetapan: {
      title: "Tetapan",
      semakTitle: "Semak Noon",
      semakAllGood: "Semua baik",
      semakIssuesCount: (n) => `${n} perkara perlu dibetulkan`,
      groupOnScreen: "Pada skrin anda",
      timerRow: "Timer",
      timerOffValue: "Mati",
      groupPrayerTimes: "Waktu solat",
      locationRow: "Lokasi",
      locationNotSet: "Belum dipilih",
      hijriRayaRow: "Tarikh Hijrah dan Raya",
      hijriOfficialValue: "Rasmi",
      hijriAdjustedValue: (off) => `${off > 0 ? `+${off}` : off} hari`,
      prayerNamesRow: "Nama solat",
      groupApp: "Aplikasi",
      languageRow: "Bahasa",
      themeMotionRow: "Tema dan animasi",
      themeDarkShort: "Gelap",
      themeLightShort: "Cerah",
      themeSystemShort: "Ikut telefon",
      themeAppOnlyNote: "Untuk aplikasi sahaja. Timer ikut tema telefon.",
      reduceOpeningAnimTitle: "Buka Jadual terus",
      reduceOpeningAnimSub: "Kurangkan animasi semasa membuka Noon",
      watchRow: "Jam",
      watchNotConnected: "Tiada jam bersambung",
      watchConnectedNoApp: (name) => `Pasang Noon di ${name || "jam"}`,
      watchSyncedJustNow: "Disegerakkan sebentar tadi",
      watchSyncedMinsAgo: (mins) => `Disegerakkan ${mins} minit lalu`,
      watchSyncedReady: "Sedia untuk disegerakkan",
      watchStyleTitle: "Gaya getaran jam",
      watchSyncNowBtn: "Hantar jadual ke jam sekarang",
      aboutRow: "Tentang Noon",
      aboutVersionTag: "2.1.0",
      aboutHeadingLine: "Noon (نٓ) · Masa dirasai. Iman diingati.",
      aboutBody:
        "Getaran solat yang tenang, dan kompas Kiblat yang memberitahu anda apabila bacaannya mungkin tersasar. Untuk telefon Android dan jam Wear OS, dengan jadual 30 hari yang disimpan tanpa internet.",
      replayEmblemBtn: "Lihat semula animasi lambang Noon",
      reopenSetupBtn: "Buka panduan persediaan semula",
      timerPageTitle: "Timer",
      timerEnableTitle: "Papar timer di ruang notifikasi",
      timerEnableSub: "Kiraan detik senyap menuju solat seterusnya",
      alwaysShowTitle: "Sentiasa papar",
      alwaysShowSub: "Muncul semula jika terpadam",
      ramadanRayaHaloTitle: "Halo Ramadan dan Raya",
      ramadanRayaHaloSub: "Papar kiraan hari Ramadan dan Raya pada timer",
      cincinSub: "Fokus pada solat seterusnya",
      sehariSub: "Kelima-lima waktu sekali pandang",
      locationPageTitle: "Lokasi",
      detectLocationBtn: "Kemas kini lokasi",
      detectingLocationBtn: "Mencari lokasi...",
      chooseStateDistrictHeading: "Atau pilih negeri dan daerah",
      tarikhRayaTitle: "Tarikh Raya",
      tarikhRayaOfficial: "Rasmi",
      tarikhRayaEarly: "Sehari awal",
      tarikhRayaLate: "Sehari lewat",
      tarikhRayaNote:
        "Hanya mengalihkan tarikh 1 Syawal tanpa mengubah hari 1 Ramadan (contohnya jika mengikut tarikh Muhammadiyah).",
      renunganRamadanTitle: "Renungan Ramadan",
      renunganRamadanSub:
        "Satu baris renungan tenang dalam peringatan selepas Subuh dan sebelum Maghrib",
      sahurAlertTitle: "Peringatan Sahur",
      sahurAlertSub:
        "Bergetar 30 minit sebelum Imsak sepanjang Ramadan. Berhenti sendiri pada Malam Raya.",
    },
    semak: {
      title: "Semak Noon",
      heroAllGoodTitle: "Semua baik",
      heroAllGoodSub: "Timer, waktu solat dan getaran anda sudah sedia.",
      heroNeedsFixTitle: (n) => `${n} perkara perlu dibetulkan`,
      heroNeedsFixSub: "Yang lain sudah sedia.",
      rowOnTimeTitle: "Tepat pada minitnya",
      rowOnTimeOk: "Getaran boleh tiba tepat pada waktunya",
      rowOnTimeFix: "Tanpa kebenaran ini, getaran boleh lewat",
      rowNotifTitle: "Notifikasi",
      rowNotifOk: "Timer dan peringatan boleh muncul",
      rowNotifFix: "Notifikasi Noon sedang dimatikan",
      rowLocationTitle: "Lokasi",
      rowLocationOk: (place) => `${place}, disemak`,
      rowLocationMissing: "Lokasi belum dipilih",
      rowTimetableTitle: "Jadual solat",
      rowTimetableOk: (untilDate) => `Lengkap hingga ${untilDate}`,
      rowTimetableNeedsRefresh: "Jadual hampir tamat — kemas kini",
      rowTimetableMissing: "Belum dimuatkan",
      rowBatteryTitle: "Telefon tidak menghentikan Noon",
      rowBatteryOk: "Penjimat bateri tidak menyekat Noon",
      rowBatteryWarn: "Penjimat bateri mungkin melambatkan Noon",
      rowBatteryStepsTitle: (brand) => `Langkah untuk ${brand}`,
      rowBatterySteps: (brand) => getBatteryStepsForBrand(brand, "ms").steps,
      rowBatteryOpenBtn: "Buka tetapan bateri",
      rowWatchTitle: "Jam",
      rowWatchOk: (name) => `${name || "Jam Wear OS"} bersambung`,
      rowWatchNoApp: (name) => `${name || "Jam"} bersambung — pasang Noon di jam`,
      rowWatchDisconnected: "Tiada jam bersambung sekarang",
      btnAllow: "Benarkan",
      btnFix: "Betulkan",
      btnSetLocation: "Pilih",
      btnRefresh: "Kemas kini",
      btnSteps: "Langkah",
      btnSync: "Hantar",
      feelCardTitle: "Terasa getaran Noon?",
      feelCardBody:
        "Noon guna getarannya sendiri. Anda tidak perlu ubah getaran notifikasi Android.",
      feelSendTestBtn: "Hantar getaran ujian",
      feelDidYouFeelQuestion: "Adakah anda merasainya?",
      feelYesReply: "Bagus — getaran telefon anda berfungsi dengan baik.",
      feelTroubleshootHeading: "3 punca paling biasa:",
      feelCause1Title: "1. Tetapan senyap atau Jangan Ganggu",
      feelCause1Body:
        "Pastikan 'Bergetar walau telefon senyap' dihidupkan, atau semak tetapan Jangan Ganggu Android.",
      feelCause1Btn: "Buka tetapan getaran",
      feelCause2Title: "2. Penjimat bateri telefon",
      feelCause2Body:
        "Sesetengah telefon menyekat getaran ketika penjimat bateri aktif.",
      feelCause2Btn: "Buka tetapan bateri",
      feelCause3Title: "3. Kekuatan getaran terlalu lembut",
      feelCause3Body:
        "Cuba tukar kekuatan ke Kuat atau hidupkan Ulang getaran dua kali.",
      feelCause3Btn: "Tukar ke Kuat",
      dndSettingsLinkTitle: "Tetapan Jangan Ganggu Android",
      dndSettingsLinkBody:
        "Jika anda menggunakan mod Jangan Ganggu, anda boleh menyemak pengecualian notifikasi Noon di tetapan Android.",
      dndSettingsLinkBtn: "Buka tetapan notifikasi",
    },
    setup: {
      stepOf: (step, total) => `Langkah ${step} daripada ${total}`,
      step1Title: "Pilih bahasa",
      step1Why: "Semua menu, nama waktu solat dan timer akan mengikut bahasa ini.",
      step2Title: "Anda di mana?",
      step2Why: "Noon perlukan lokasi untuk waktu solat rasmi kawasan anda.",
      step2DetectBtn: "Guna lokasi saya",
      step2DetectingBtn: "Mencari lokasi...",
      step2ManualBtn: "Pilih negeri dan daerah",
      step2HideManualBtn: "Tutup senarai daerah",
      step2DetectedPrefix: "Lokasi ditetapkan",
      step3Title: "Boleh Noon beri isyarat?",
      step3Why: "Supaya timer sentiasa kelihatan dan getaran tiba tepat pada minitnya.",
      step3NotifTitle: "Notifikasi",
      step3NotifOk: "Dibenarkan",
      step3NotifBtn: "Benarkan",
      step3ExactTitle: "Tepat pada minitnya",
      step3ExactOk: "Aktif",
      step3ExactBtn: "Benarkan",
      step3DndTitle: "Bergetar semasa Jangan Ganggu",
      step3DndOk: "Aktif",
      step3DndOkSub:
        "Pengecualian Jangan Ganggu untuk Noon telah dihidupkan dalam tetapan Android.",
      step3DndFixSub:
        "Hidupkan Abai Jangan Ganggu untuk Noon supaya isyarat tetap tiba. Tidak perlu hidupkan getaran notifikasi Android.",
      step3DndBtn: "Buka",
      step3CustomVibTitle: "Gunakan getaran khas Noon",
      step3CustomVibOnSub:
        "Noon guna getarannya sendiri supaya tetap terasa walau telefon senyap.",
      step3CustomVibOffSub:
        "Dimatikan — getaran mengikut nada dering dan tidak terasa apabila telefon senyap.",
      step4Title: "Terasa?",
      step4Why: "Sentuh butang di bawah untuk rasa bagaimana Noon bergetar.",
      step4TestBtn: "Hantar getaran ujian",
      step4YesBtn: "Ya, terasa",
      step4NoBtn: "Tidak terasa",
      step4YesConfirm: "Bagus! Anda boleh tukar gaya getaran bila-bila masa di Isyarat.",
      step4NoHelp:
        "Cuba naikkan kekuatan ke Kuat, atau semak penjimat bateri dalam Semak Noon.",
      step4OpenStrongBtn: "Cuba lebih kuat",
      step5Title: "Pilih timer anda",
      step5Why: "Kedua-duanya menunjukkan tempat dan waktu solat anda. Anda boleh tukar bila-bila masa.",
      step5WatchNote: (watchName) =>
        `${watchName || "Jam Wear OS"} dikesan — anda boleh laras tetapan jam di Tetapan > Jam.`,
      step5FinishBtn: "Mula guna Noon",
      skipNote: "Apa yang dilangkau boleh dibetulkan bila-bila masa dalam Semak Noon.",
    },
  },

  en: {
    common: {
      close: "Close",
      back: "Back",
      done: "Done",
      on: "On",
      off: "Off",
      yes: "Yes",
      no: "No",
      skip: "Skip",
      next: "Next",
    },
    locationPicker: {
      searchPlaceholder: "Search district, state or zone...",
      malaysiaStatesHeading: "Malaysia (by state)",
      otherRegionsHeading: "Nearby regions",
      allStatesBtn: "All states",
      districtCount: (n) => `${n} districts`,
      splitZoneHint:
        "This district covers more than one prayer zone. Pick the zone for your area.",
      mainZoneTag: "Main",
      noMatch: "No matching district found.",
      dosmCredit:
        "District boundaries adapted from open data by the Department of Statistics Malaysia (DOSM).",
    },
    isyarat: {
      title: "Alerts",
      subtitle: "When and how Noon vibrates",
      groupWhen: "When",
      beforePrayer: "Before prayer",
      atPrayerTime: "At prayer time",
      afterPrayer: "After prayer",
      minutesChip: (n) => `${n} min`,
      setPerPrayer: "Set per prayer",
      allSameValue: "All the same",
      perPrayerValue: "Per prayer",
      groupFeel: "Feel",
      vibrationStyleRow: "Vibration style",
      strengthSoft: "Soft",
      strengthMedium: "Medium",
      strengthStrong: "Strong",
      feelNowBtn: "Feel it now",
      groupWhere: "Where",
      phoneRow: "Phone",
      watchRow: "Watch",
      watchSubConnected: (watchName, styleLabel) =>
        `${watchName || "Wear OS watch"} · ${styleLabel}`,
      watchSubNotConnected: "No watch connected",
      followPhoneTag: "matches phone",
      minutePickerTitleBefore: "How many minutes before prayer?",
      minutePickerTitleAfter: "How many minutes after prayer?",
      minutePickerNote:
        "If this is too close to prayer time, only the prayer-time vibration will play.",
      perPrayerPageTitle: "Set per prayer",
      perPrayerResetAllBtn: "Use the same timing for all prayers",
      obligatoryGroup: "Daily prayers",
      optionalGroup: "Optional times",
      optionalGroupHint: "Usually just shown. Tap a row to turn on its vibration.",
      stylePageTitle: "Vibration style",
      stylePageHint: "Tap any style to feel it right away.",
      vibrateWhileSilentTitle: "Vibrate while phone is silent",
      vibrateWhileSilentSub:
        "Allows prayer vibrations even when your phone is in Silent mode",
      repeatTwiceTitle: "Repeat vibration twice",
      repeatTwiceSub:
        "Vibrates twice with a pause, so it's easier to feel in a pocket or bag",
      reducedSensoryTitle: "Gentle tap mode",
      reducedSensorySub:
        "Replaces full rhythms with a single brief, quiet tap",
      reducedSensoryLockedNote:
        "Gentle tap mode is on. Turn it off first to change vibration strength.",
      reducedSensoryUnlockBtn: "Turn off & apply",
      tryPre: "Before",
      tryWaktu: "Prayer time",
      tryPost: "After",
      tryAllThree: "Feel all 3",
      stopTry: "Stop",
      watchStyleNote:
        "To choose a separate vibration style for your watch, open Settings > Watch.",
    },
    tetapan: {
      title: "Settings",
      semakTitle: "Check Noon",
      semakAllGood: "All good",
      semakIssuesCount: (n) =>
        `${n} ${n === 1 ? "thing" : "things"} to fix`,
      groupOnScreen: "On your screen",
      timerRow: "Timer",
      timerOffValue: "Off",
      groupPrayerTimes: "Prayer times",
      locationRow: "Location",
      locationNotSet: "Not set",
      hijriRayaRow: "Hijri & Eid dates",
      hijriOfficialValue: "Official",
      hijriAdjustedValue: (off) =>
        `${off > 0 ? `+${off}` : off} ${Math.abs(off) === 1 ? "day" : "days"}`,
      prayerNamesRow: "Prayer names",
      groupApp: "App",
      languageRow: "Language",
      themeMotionRow: "Theme & motion",
      themeDarkShort: "Dark",
      themeLightShort: "Light",
      themeSystemShort: "Follow phone",
      themeAppOnlyNote: "For the app only. The timer follows your phone's theme.",
      reduceOpeningAnimTitle: "Open Schedule straight away",
      reduceOpeningAnimSub: "Skip the opening animation when opening Noon",
      watchRow: "Watch",
      watchNotConnected: "No watch connected",
      watchConnectedNoApp: (name) => `Install Noon on ${name || "watch"}`,
      watchSyncedJustNow: "Synced just now",
      watchSyncedMinsAgo: (mins) => `Synced ${mins} min ago`,
      watchSyncedReady: "Ready to sync",
      watchStyleTitle: "Watch vibration style",
      watchSyncNowBtn: "Send schedule to watch now",
      aboutRow: "About Noon",
      aboutVersionTag: "2.1.0",
      aboutHeadingLine: "Noon (نٓ) · Time, felt. Faith, remembered.",
      aboutBody:
        "Quiet prayer vibrations, and a Qibla compass that tells you when it may be off. For Android phones and Wear OS watches, with 30 days saved offline.",
      replayEmblemBtn: "Replay Noon emblem animation",
      reopenSetupBtn: "Open setup again",
      timerPageTitle: "Timer",
      timerEnableTitle: "Show timer in notification shade",
      timerEnableSub: "Quiet ticking countdown to the next prayer",
      alwaysShowTitle: "Always show",
      alwaysShowSub: "Reappears if swiped away",
      ramadanRayaHaloTitle: "Ramadan & Eid halo",
      ramadanRayaHaloSub: "Shows the Ramadan and Eid day countdown on the timer",
      cincinSub: "Focus on the next prayer",
      sehariSub: "All five prayers at a glance",
      locationPageTitle: "Location",
      detectLocationBtn: "Update location",
      detectingLocationBtn: "Finding location...",
      chooseStateDistrictHeading: "Or choose state and district",
      tarikhRayaTitle: "Eid date",
      tarikhRayaOfficial: "Official",
      tarikhRayaEarly: "One day earlier",
      tarikhRayaLate: "One day later",
      tarikhRayaNote:
        "Shifts 1 Shawwal only without changing day 1 of Ramadan (for communities observing Eid a day earlier or later).",
      renunganRamadanTitle: "Ramadan reflection",
      renunganRamadanSub:
        "One quiet line in your reminders after Fajr and before Maghrib",
      sahurAlertTitle: "Suhoor alert",
      sahurAlertSub:
        "Vibrates 30 minutes before Imsak during Ramadan. Turns itself off on Eid eve.",
    },
    semak: {
      title: "Check Noon",
      heroAllGoodTitle: "All good",
      heroAllGoodSub: "Your timer, prayer times and vibrations are ready.",
      heroNeedsFixTitle: (n) =>
        `${n} ${n === 1 ? "thing" : "things"} to fix`,
      heroNeedsFixSub: "Everything else is ready.",
      rowOnTimeTitle: "On-time alerts",
      rowOnTimeOk: "Vibrations can arrive on the exact minute",
      rowOnTimeFix: "Without this permission, alerts can arrive late",
      rowNotifTitle: "Notifications",
      rowNotifOk: "Timer and reminders can appear",
      rowNotifFix: "Notifications are turned off for Noon",
      rowLocationTitle: "Location",
      rowLocationOk: (place) => `${place}, checked`,
      rowLocationMissing: "No location chosen yet",
      rowTimetableTitle: "Prayer schedule",
      rowTimetableOk: (untilDate) => `Complete until ${untilDate}`,
      rowTimetableNeedsRefresh: "Your schedule needs updating",
      rowTimetableMissing: "Not loaded yet",
      rowBatteryTitle: "Phone isn't stopping Noon",
      rowBatteryOk: "Battery saver is not restricting Noon",
      rowBatteryWarn: "Battery saver may delay Noon",
      rowBatteryStepsTitle: (brand) => `Steps for ${brand}`,
      rowBatterySteps: (brand) => getBatteryStepsForBrand(brand, "en").steps,
      rowBatteryOpenBtn: "Open battery settings",
      rowWatchTitle: "Watch",
      rowWatchOk: (name) => `${name || "Wear OS watch"} connected`,
      rowWatchNoApp: (name) => `${name || "Watch"} connected — install Noon on watch`,
      rowWatchDisconnected: "No watch connected right now",
      btnAllow: "Allow",
      btnFix: "Fix",
      btnSetLocation: "Choose",
      btnRefresh: "Update",
      btnSteps: "Steps",
      btnSync: "Send",
      feelCardTitle: "Did you feel Noon vibrate?",
      feelCardBody:
        "Noon uses its own vibration. You don't need to change Android's notification vibration.",
      feelSendTestBtn: "Send test vibration",
      feelDidYouFeelQuestion: "Did you feel it?",
      feelYesReply: "Great — your phone's vibration is working properly.",
      feelTroubleshootHeading: "3 most likely causes:",
      feelCause1Title: "1. Silent or Do Not Disturb settings",
      feelCause1Body:
        "Make sure 'Vibrate while phone is silent' is on, or check Android's Do Not Disturb settings.",
      feelCause1Btn: "Open vibration settings",
      feelCause2Title: "2. Phone battery saver",
      feelCause2Body:
        "Some phones block background vibrations while battery saver is on.",
      feelCause2Btn: "Open battery settings",
      feelCause3Title: "3. Vibration strength is too soft",
      feelCause3Body:
        "Try switching strength to Strong or turning on Repeat vibration twice.",
      feelCause3Btn: "Switch to Strong",
      dndSettingsLinkTitle: "Android Do Not Disturb settings",
      dndSettingsLinkBody:
        "If you use Do Not Disturb, you can check Android's notification exception for Noon here.",
      dndSettingsLinkBtn: "Open notification settings",
    },
    setup: {
      stepOf: (step, total) => `Step ${step} of ${total}`,
      step1Title: "Choose your language",
      step1Why: "Menus, prayer names and your timer follow this language.",
      step2Title: "Where are you?",
      step2Why: "Noon needs your area to load accurate official prayer times.",
      step2DetectBtn: "Use my location",
      step2DetectingBtn: "Finding location...",
      step2ManualBtn: "Choose state and district",
      step2HideManualBtn: "Hide district list",
      step2DetectedPrefix: "Location set",
      step3Title: "Can Noon alert you?",
      step3Why: "So your timer stays visible and vibrations arrive on the exact minute.",
      step3NotifTitle: "Notifications",
      step3NotifOk: "Allowed",
      step3NotifBtn: "Allow",
      step3ExactTitle: "On-time alerts",
      step3ExactOk: "Ready",
      step3ExactBtn: "Allow",
      step3DndTitle: "Vibrate during Do Not Disturb",
      step3DndOk: "On",
      step3DndOkSub:
        "Noon's Do Not Disturb exception is enabled in Android settings.",
      step3DndFixSub:
        "Turn on Ignore Do Not Disturb for Noon so alerts still come through. You don't need Android's own notification vibration on.",
      step3DndBtn: "Open",
      step3CustomVibTitle: "Use Noon's custom vibration",
      step3CustomVibOnSub:
        "Noon uses its own vibration so you still feel prayer alerts while your phone is silent.",
      step3CustomVibOffSub:
        "Off — alerts follow your phone's ringer and stay quiet in silent mode.",
      step4Title: "Did you feel that?",
      step4Why: "Tap below to feel how Noon quietly lets you know it's prayer time.",
      step4TestBtn: "Send test vibration",
      step4YesBtn: "Yes, I felt it",
      step4NoBtn: "No, I didn't",
      step4YesConfirm: "Great! You can change the style anytime in Alerts.",
      step4NoHelp:
        "Try switching to Strong, or check battery settings in Check Noon.",
      step4OpenStrongBtn: "Try stronger",
      step5Title: "Choose your timer",
      step5Why: "Both show your place and next prayer. You can switch anytime.",
      step5WatchNote: (watchName) =>
        `${watchName || "Wear OS watch"} detected — adjust watch settings anytime in Settings > Watch.`,
      step5FinishBtn: "Start using Noon",
      skipNote: "Anything you skip can be fixed anytime in Check Noon.",
    },
  },

  id: {
    common: {
      close: "Tutup",
      back: "Kembali",
      done: "Selesai",
      on: "Aktif",
      off: "Mati",
      yes: "Ya",
      no: "Tidak",
      skip: "Lewati",
      next: "Lanjut",
    },
    locationPicker: {
      searchPlaceholder: "Cari daerah, negara bagian, atau zona...",
      malaysiaStatesHeading: "Malaysia (per negara bagian)",
      otherRegionsHeading: "Wilayah sekitar",
      allStatesBtn: "Semua negara bagian",
      districtCount: (n) => `${n} daerah`,
      splitZoneHint:
        "Daerah ini memiliki lebih dari satu zona salat. Pilih zona wilayah Anda.",
      mainZoneTag: "Utama",
      noMatch: "Tidak ada daerah yang cocok.",
      dosmCredit:
        "Batas daerah diadaptasi dari data terbuka Departemen Statistik Malaysia (DOSM).",
    },
    isyarat: {
      title: "Pengingat",
      subtitle: "Kapan dan bagaimana Noon bergetar",
      groupWhen: "Kapan",
      beforePrayer: "Sebelum masuk waktu",
      atPrayerTime: "Masuk waktu",
      afterPrayer: "Setelah salat",
      minutesChip: (n) => `${n} menit`,
      setPerPrayer: "Atur per salat",
      allSameValue: "Semua sama",
      perPrayerValue: "Per salat",
      groupFeel: "Rasa",
      vibrationStyleRow: "Gaya getaran",
      strengthSoft: "Lembut",
      strengthMedium: "Sedang",
      strengthStrong: "Kuat",
      feelNowBtn: "Coba rasakan",
      groupWhere: "Di mana",
      phoneRow: "Ponsel",
      watchRow: "Jam",
      watchSubConnected: (watchName, styleLabel) =>
        `${watchName || "Jam Wear OS"} · ${styleLabel}`,
      watchSubNotConnected: "Tidak ada jam terhubung",
      followPhoneTag: "ikuti ponsel",
      minutePickerTitleBefore: "Berapa menit sebelum masuk waktu?",
      minutePickerTitleAfter: "Berapa menit setelah masuk waktu?",
      minutePickerNote:
        "Jika terlalu dekat dengan waktu salat, hanya getaran masuk waktu yang akan terasa.",
      perPrayerPageTitle: "Atur per salat",
      perPrayerResetAllBtn: "Gunakan waktu sama untuk semua salat",
      obligatoryGroup: "Salat wajib",
      optionalGroup: "Waktu pilihan",
      optionalGroupHint: "Biasanya hanya untuk dilihat. Ketuk untuk menyalakan getaran.",
      stylePageTitle: "Gaya getaran",
      stylePageHint: "Ketuk satu gaya untuk langsung merasakannya.",
      vibrateWhileSilentTitle: "Bergetar walau ponsel hening",
      vibrateWhileSilentSub:
        "Membuat getaran salat tetap terasa saat mode hening aktif",
      repeatTwiceTitle: "Ulangi getaran dua kali",
      repeatTwiceSub:
        "Getaran berulang dua kali, jadi lebih mudah terasa di saku",
      reducedSensoryTitle: "Mode getaran lembut",
      reducedSensorySub:
        "Ganti irama panjang dengan satu ketukan singkat yang tenang",
      reducedSensoryLockedNote:
        "Mode getaran lembut sedang aktif. Matikan dulu untuk mengubah kekuatan.",
      reducedSensoryUnlockBtn: "Matikan & pakai",
      tryPre: "Sebelum",
      tryWaktu: "Waktu",
      tryPost: "Setelah",
      tryAllThree: "Rasakan ketiga tahap",
      stopTry: "Berhenti",
      watchStyleNote:
        "Untuk memilih gaya getaran jam secara terpisah, buka Pengaturan > Jam.",
    },
    tetapan: {
      title: "Pengaturan",
      semakTitle: "Periksa Noon",
      semakAllGood: "Semua baik",
      semakIssuesCount: (n) => `${n} hal perlu diperbaiki`,
      groupOnScreen: "Di layar Anda",
      timerRow: "Timer",
      timerOffValue: "Mati",
      groupPrayerTimes: "Waktu salat",
      locationRow: "Lokasi",
      locationNotSet: "Belum dipilih",
      hijriRayaRow: "Tanggal Hijriah & Lebaran",
      hijriOfficialValue: "Resmi",
      hijriAdjustedValue: (off) => `${off > 0 ? `+${off}` : off} hari`,
      prayerNamesRow: "Nama salat",
      groupApp: "Aplikasi",
      languageRow: "Bahasa",
      themeMotionRow: "Tema & animasi",
      themeDarkShort: "Gelap",
      themeLightShort: "Terang",
      themeSystemShort: "Ikuti ponsel",
      themeAppOnlyNote: "Hanya untuk aplikasi. Timer mengikuti tema ponsel.",
      reduceOpeningAnimTitle: "Langsung buka Jadwal",
      reduceOpeningAnimSub: "Kurangi animasi saat membuka Noon",
      watchRow: "Jam",
      watchNotConnected: "Tidak ada jam terhubung",
      watchConnectedNoApp: (name) => `Pasang Noon di ${name || "jam"}`,
      watchSyncedJustNow: "Disinkronkan baru saja",
      watchSyncedMinsAgo: (mins) => `Disinkronkan ${mins} menit lalu`,
      watchSyncedReady: "Siap disinkronkan",
      watchStyleTitle: "Gaya getaran jam",
      watchSyncNowBtn: "Kirim jadwal ke jam sekarang",
      aboutRow: "Tentang Noon",
      aboutVersionTag: "2.1.0",
      aboutHeadingLine: "Noon (نٓ) · Waktu terasa. Iman terjaga.",
      aboutBody:
        "Getaran salat yang tenang, dan kompas Kiblat yang memberi tahu saat bacaannya mungkin meleset. Untuk ponsel Android dan jam Wear OS, dengan jadwal 30 hari tersimpan tanpa internet.",
      replayEmblemBtn: "Putar ulang animasi lambang Noon",
      reopenSetupBtn: "Buka panduan penyiapan lagi",
      timerPageTitle: "Timer",
      timerEnableTitle: "Tampilkan timer di bilah notifikasi",
      timerEnableSub: "Hitung mundur hening menuju salat berikutnya",
      alwaysShowTitle: "Selalu tampilkan",
      alwaysShowSub: "Muncul lagi jika terhapus",
      ramadanRayaHaloTitle: "Halo Ramadan dan Lebaran",
      ramadanRayaHaloSub: "Tampilkan hitungan hari Ramadan dan Lebaran di timer",
      cincinSub: "Fokus pada salat berikutnya",
      sehariSub: "Kelima waktu sekali pandang",
      locationPageTitle: "Lokasi",
      detectLocationBtn: "Perbarui lokasi",
      detectingLocationBtn: "Mencari lokasi...",
      chooseStateDistrictHeading: "Atau pilih negara bagian dan daerah",
      tarikhRayaTitle: "Tanggal Lebaran",
      tarikhRayaOfficial: "Resmi",
      tarikhRayaEarly: "Sehari lebih awal",
      tarikhRayaLate: "Sehari lebih lambat",
      tarikhRayaNote:
        "Hanya menggeser 1 Syawal tanpa mengubah hari 1 Ramadan (misalnya mengikuti ketetapan Muhammadiyah).",
      renunganRamadanTitle: "Renungan Ramadan",
      renunganRamadanSub:
        "Satu baris renungan tenang dalam pengingat setelah Subuh dan sebelum Maghrib",
      sahurAlertTitle: "Pengingat Sahur",
      sahurAlertSub:
        "Bergetar 30 menit sebelum Imsak selama Ramadan. Berhenti sendiri di Malam Lebaran.",
    },
    semak: {
      title: "Periksa Noon",
      heroAllGoodTitle: "Semua baik",
      heroAllGoodSub: "Timer, jadwal salat, dan getaran Anda sudah siap.",
      heroNeedsFixTitle: (n) => `${n} hal perlu diperbaiki`,
      heroNeedsFixSub: "Bagian lainnya sudah siap.",
      rowOnTimeTitle: "Tepat pada menitnya",
      rowOnTimeOk: "Getaran dapat berjalan tepat waktu",
      rowOnTimeFix: "Tanpa izin ini, getaran bisa terlambat",
      rowNotifTitle: "Notifikasi",
      rowNotifOk: "Timer dan pengingat dapat tampil",
      rowNotifFix: "Notifikasi Noon sedang dimatikan",
      rowLocationTitle: "Lokasi",
      rowLocationOk: (place) => `${place}, diperiksa`,
      rowLocationMissing: "Lokasi belum dipilih",
      rowTimetableTitle: "Jadwal salat",
      rowTimetableOk: (untilDate) => `Lengkap hingga ${untilDate}`,
      rowTimetableNeedsRefresh: "Jadwal perlu diperbarui",
      rowTimetableMissing: "Belum dimuat",
      rowBatteryTitle: "Ponsel tidak menghentikan Noon",
      rowBatteryOk: "Penghemat baterai tidak membatasi Noon",
      rowBatteryWarn: "Penghemat baterai mungkin menunda Noon",
      rowBatteryStepsTitle: (brand) => `Langkah untuk ${brand}`,
      rowBatterySteps: (brand) => getBatteryStepsForBrand(brand, "id").steps,
      rowBatteryOpenBtn: "Buka pengaturan baterai",
      rowWatchTitle: "Jam",
      rowWatchOk: (name) => `${name || "Jam Wear OS"} terhubung`,
      rowWatchNoApp: (name) => `${name || "Jam"} terhubung — pasang Noon di jam`,
      rowWatchDisconnected: "Tidak ada jam terhubung sekarang",
      btnAllow: "Izinkan",
      btnFix: "Perbaiki",
      btnSetLocation: "Pilih",
      btnRefresh: "Perbarui",
      btnSteps: "Langkah",
      btnSync: "Kirim",
      feelCardTitle: "Terasa getaran Noon?",
      feelCardBody:
        "Noon memakai getarannya sendiri. Anda tidak perlu mengubah getaran notifikasi Android.",
      feelSendTestBtn: "Kirim getaran uji",
      feelDidYouFeelQuestion: "Apakah Anda merasakannya?",
      feelYesReply: "Bagus — getaran ponsel Anda bekerja dengan baik.",
      feelTroubleshootHeading: "3 penyebab paling umum:",
      feelCause1Title: "1. Pengaturan hening atau Jangan Ganggu",
      feelCause1Body:
        "Pastikan 'Bergetar walau ponsel hening' aktif, atau periksa pengaturan Jangan Ganggu Android.",
      feelCause1Btn: "Buka pengaturan getaran",
      feelCause2Title: "2. Penghemat baterai ponsel",
      feelCause2Body:
        "Beberapa ponsel menahan getaran latar belakang saat penghemat baterai aktif.",
      feelCause2Btn: "Buka pengaturan baterai",
      feelCause3Title: "3. Kekuatan getaran terlalu lembut",
      feelCause3Body:
        "Coba ubah kekuatan ke Kuat atau aktifkan Ulangi getaran dua kali.",
      feelCause3Btn: "Ubah ke Kuat",
      dndSettingsLinkTitle: "Pengaturan Jangan Ganggu Android",
      dndSettingsLinkBody:
        "Jika memakai mode Jangan Ganggu, Anda dapat memeriksa pengecualian notifikasi Noon di pengaturan Android.",
      dndSettingsLinkBtn: "Buka pengaturan notifikasi",
    },
    setup: {
      stepOf: (step, total) => `Langkah ${step} dari ${total}`,
      step1Title: "Pilih bahasa",
      step1Why: "Semua menu, nama salat, dan timer akan mengikuti bahasa ini.",
      step2Title: "Di mana Anda?",
      step2Why: "Noon memerlukan lokasi untuk memuat jadwal salat resmi daerah Anda.",
      step2DetectBtn: "Gunakan lokasi saya",
      step2DetectingBtn: "Mencari lokasi...",
      step2ManualBtn: "Pilih negeri dan daerah",
      step2HideManualBtn: "Tutup daftar daerah",
      step2DetectedPrefix: "Lokasi ditetapkan",
      step3Title: "Bolehkah Noon mengirim pengingat?",
      step3Why: "Agar timer selalu terlihat dan getaran datang tepat pada menitnya.",
      step3NotifTitle: "Notifikasi",
      step3NotifOk: "Diizinkan",
      step3NotifBtn: "Izinkan",
      step3ExactTitle: "Tepat pada menitnya",
      step3ExactOk: "Aktif",
      step3ExactBtn: "Izinkan",
      step3DndTitle: "Bergetar saat Jangan Ganggu",
      step3DndOk: "Aktif",
      step3DndOkSub:
        "Pengecualian Jangan Ganggu untuk Noon sudah aktif di pengaturan Android.",
      step3DndFixSub:
        "Aktifkan Abaikan Jangan Ganggu untuk Noon agar pengingat tetap masuk. Tidak perlu menyalakan getaran notifikasi Android.",
      step3DndBtn: "Buka",
      step3CustomVibTitle: "Gunakan getaran khusus Noon",
      step3CustomVibOnSub:
        "Noon memakai getarannya sendiri agar tetap terasa walau ponsel hening.",
      step3CustomVibOffSub:
        "Nonaktif — getaran mengikuti dering ponsel dan tidak terasa saat hening.",
      step4Title: "Terasa?",
      step4Why: "Ketuk tombol di bawah untuk merasakan cara Noon bergetar.",
      step4TestBtn: "Kirim getaran uji",
      step4YesBtn: "Ya, terasa",
      step4NoBtn: "Tidak terasa",
      step4YesConfirm: "Bagus! Anda dapat mengubah gaya getaran kapan saja di Pengingat.",
      step4NoHelp:
        "Coba tingkatkan ke Kuat, atau periksa penghemat baterai di Periksa Noon.",
      step4OpenStrongBtn: "Coba lebih kuat",
      step5Title: "Pilih timer Anda",
      step5Why: "Keduanya menampilkan tempat dan salat berikutnya. Bisa diganti kapan saja.",
      step5WatchNote: (watchName) =>
        `${watchName || "Jam Wear OS"} terdeteksi — atur jam kapan saja di Pengaturan > Jam.`,
      step5FinishBtn: "Mulai pakai Noon",
      skipNote: "Yang dilewati bisa diatur kapan saja di Periksa Noon.",
    },
  },

  ar: {
    common: {
      close: "إغلاق",
      back: "رجوع",
      done: "تم",
      on: "مفعّل",
      off: "متوقف",
      yes: "نعم",
      no: "لا",
      skip: "تخطي",
      next: "التالي",
    },
    locationPicker: {
      searchPlaceholder: "ابحث عن منطقة أو ولاية...",
      malaysiaStatesHeading: "ماليزيا (حسب الولاية)",
      otherRegionsHeading: "مناطق مجاورة",
      allStatesBtn: "جميع الولايات",
      districtCount: (n) => `${n} منطقة`,
      splitZoneHint:
        "تضم هذه المنطقة أكثر من نطاق توقيت للصلاة. اختر النطاق الأقرب لك.",
      mainZoneTag: "الرئيسي",
      noMatch: "لم يتم العثور على منطقة مطابقة.",
      dosmCredit:
        "حدود المناطق مقتبسة من البيانات المفتوحة لدائرة الإحصاء الماليزية (DOSM).",
    },
    isyarat: {
      title: "التنبيهات",
      subtitle: "متى وكيف يهتز نون",
      groupWhen: "متى",
      beforePrayer: "قبل دخول الوقت",
      atPrayerTime: "عند دخول الوقت",
      afterPrayer: "بعد الصلاة",
      minutesChip: (n) => `${n} دقيقة`,
      setPerPrayer: "ضبط لكل صلاة",
      allSameValue: "الكل متشابه",
      perPrayerValue: "حسب الصلاة",
      groupFeel: "الإحساس",
      vibrationStyleRow: "نمط الاهتزاز",
      strengthSoft: "لطيف",
      strengthMedium: "متوسط",
      strengthStrong: "قوي",
      feelNowBtn: "جرّب الآن",
      groupWhere: "أين",
      phoneRow: "الهاتف",
      watchRow: "الساعة",
      watchSubConnected: (watchName, styleLabel) =>
        `${watchName || "ساعة Wear OS"} · ${styleLabel}`,
      watchSubNotConnected: "لا توجد ساعة متصلة",
      followPhoneTag: "مثل الهاتف",
      minutePickerTitleBefore: "كم دقيقة قبل دخول الوقت؟",
      minutePickerTitleAfter: "كم دقيقة بعد دخول الوقت؟",
      minutePickerNote:
        "إذا كان التنبيه خلال دقيقة من دخول الوقت، يعمل اهتزاز دخول الوقت فقط.",
      perPrayerPageTitle: "ضبط لكل صلاة",
      perPrayerResetAllBtn: "استخدام نفس التوقيت لجميع الصلوات",
      obligatoryGroup: "الصلوات المفروضة",
      optionalGroup: "مواقيت اختيارية",
      optionalGroupHint: "تظهر بهدوء افتراضياً. اضغط لتفعيل الاهتزاز.",
      stylePageTitle: "نمط الاهتزاز",
      stylePageHint: "اضغط على أي نمط لتجربة اهتزازه فوراً.",
      vibrateWhileSilentTitle: "الاهتزاز أثناء الوضع الصامت",
      vibrateWhileSilentSub:
        "يسمح بوصول اهتزاز الصلاة حتى عندما يكون الهاتف صامتاً",
      repeatTwiceTitle: "تكرار الاهتزاز مرتين",
      repeatTwiceSub:
        "يشغّل النمط مرتين مع وقفة قصيرة ليسهل الشعور به في الجيب",
      reducedSensoryTitle: "وضع الاهتزاز اللطيف",
      reducedSensorySub:
        "يستبدل النبضات الطويلة بنقرة قصيرة هادئة",
      reducedSensoryLockedNote:
        "وضع الاهتزاز اللطيف مفعّل. أوقفه أولاً لتغيير القوة.",
      reducedSensoryUnlockBtn: "إيقاف وتطبيق",
      tryPre: "قبل",
      tryWaktu: "الوقت",
      tryPost: "بعد",
      tryAllThree: "تجربة المراحل الثلاث",
      stopTry: "إيقاف",
      watchStyleNote:
        "لاختيار نمط اهتزاز مختلف للساعة، افتح الإعدادات > الساعة.",
    },
    tetapan: {
      title: "الإعدادات",
      semakTitle: "فحص نون",
      semakAllGood: "كل شيء بخير",
      semakIssuesCount: (n) =>
        n === 1 ? "أمر واحد يحتاج إصلاحاً" : `${n} أمور تحتاج إصلاحاً`,
      groupOnScreen: "على شاشتك",
      timerRow: "المؤقت",
      timerOffValue: "متوقف",
      groupPrayerTimes: "مواقيت الصلاة",
      locationRow: "الموقع",
      locationNotSet: "غير محدد",
      hijriRayaRow: "التاريخ الهجري والعيد",
      hijriOfficialValue: "رسمي",
      hijriAdjustedValue: (off) => `${off > 0 ? `+${off}` : off} يوم`,
      prayerNamesRow: "أسماء الصلوات",
      groupApp: "التطبيق",
      languageRow: "اللغة",
      themeMotionRow: "المظهر والحركة",
      themeDarkShort: "داكن",
      themeLightShort: "فاتح",
      themeSystemShort: "مثل الهاتف",
      themeAppOnlyNote: "للتطبيق فقط. يتبع المؤقت مظهر الهاتف.",
      reduceOpeningAnimTitle: "فتح المواقيت مباشرة",
      reduceOpeningAnimSub: "تقليل الحركة عند فتح نون",
      watchRow: "الساعة",
      watchNotConnected: "لا توجد ساعة متصلة",
      watchConnectedNoApp: (name) => `ثبّت نون على ${name || "الساعة"}`,
      watchSyncedJustNow: "تمت المزامنة للتو",
      watchSyncedMinsAgo: (mins) => `تمت المزامنة قبل ${mins} دقيقة`,
      watchSyncedReady: "جاهز للمزامنة",
      watchStyleTitle: "نمط اهتزاز الساعة",
      watchSyncNowBtn: "إرسال الجدول إلى الساعة الآن",
      aboutRow: "عن نون",
      aboutVersionTag: "2.1.0",
      aboutHeadingLine: "نون (نٓ) · وقتٌ يُستشعَر، وإيمانٌ يُستحضَر.",
      aboutBody:
        "اهتزازات هادئة للصلاة، وبوصلة قبلة تخبرك عندما قد تكون غير دقيقة. لهواتف أندرويد وساعات Wear OS، مع حفظ جدول 30 يوماً دون إنترنت.",
      replayEmblemBtn: "إعادة عرض حركة شعار نون",
      reopenSetupBtn: "فتح الإعداد من جديد",
      timerPageTitle: "المؤقت",
      timerEnableTitle: "عرض المؤقت في شريط الإشعارات",
      timerEnableSub: "عدّ تنازلي هادئ للصلاة القادمة",
      alwaysShowTitle: "إظهار دائم",
      alwaysShowSub: "يعود تلقائياً إذا أُزيل",
      ramadanRayaHaloTitle: "هالة رمضان والعيد",
      ramadanRayaHaloSub: "تعرض عدّ أيام رمضان والعيد على المؤقت",
      cincinSub: "التركيز على الصلاة القادمة",
      sehariSub: "الصلوات الخمس بنظرة واحدة",
      locationPageTitle: "الموقع",
      detectLocationBtn: "تحديث الموقع",
      detectingLocationBtn: "جارٍ تحديد الموقع...",
      chooseStateDistrictHeading: "أو اختر الولاية والمنطقة",
      tarikhRayaTitle: "تاريخ العيد",
      tarikhRayaOfficial: "رسمي",
      tarikhRayaEarly: "قبل يوم",
      tarikhRayaLate: "بعد يوم",
      tarikhRayaNote:
        "يحرّك تاريخ 1 شوال فقط دون تغيير بداية رمضان.",
      renunganRamadanTitle: "تأملات رمضان",
      renunganRamadanSub:
        "سطر هادئ واحد في تنبيه ما بعد الفجر وما قبل المغرب",
      sahurAlertTitle: "تنبيه السحور",
      sahurAlertSub:
        "يهتز قبل الإمساك بـ 30 دقيقة خلال رمضان. يتوقف تلقائياً ليلة العيد.",
    },
    semak: {
      title: "فحص نون",
      heroAllGoodTitle: "كل شيء بخير",
      heroAllGoodSub: "المؤقت ومواقيت الصلاة والاهتزازات جاهزة.",
      heroNeedsFixTitle: (n) =>
        n === 1 ? "أمر واحد يحتاج إصلاحاً" : `${n} أمور تحتاج إصلاحاً`,
      heroNeedsFixSub: "بقية الإعدادات جاهزة.",
      rowOnTimeTitle: "دقة التوقيت",
      rowOnTimeOk: "تعمل الاهتزازات في الدقيقة المحددة",
      rowOnTimeFix: "بدون هذا الإذن قد تتأخر التنبيهات",
      rowNotifTitle: "الإشعارات",
      rowNotifOk: "يمكن عرض المؤقت والتنبيهات",
      rowNotifFix: "إشعارات نون متوقفة حالياً",
      rowLocationTitle: "الموقع",
      rowLocationOk: (place) => `${place}، تم التحقق`,
      rowLocationMissing: "لم يتم اختيار موقع بعد",
      rowTimetableTitle: "جدول المواقيت",
      rowTimetableOk: (untilDate) => `مكتمل حتى ${untilDate}`,
      rowTimetableNeedsRefresh: "الجدول يحتاج إلى تحديث",
      rowTimetableMissing: "لم يتم التحميل بعد",
      rowBatteryTitle: "الهاتف لا يوقف نون",
      rowBatteryOk: "موفر البطارية لا يقيّد نون",
      rowBatteryWarn: "قد يؤخر موفر البطارية عمل نون",
      rowBatteryStepsTitle: (brand) => `خطوات لأجهزة ${brand}`,
      rowBatterySteps: (brand) => getBatteryStepsForBrand(brand, "ar").steps,
      rowBatteryOpenBtn: "فتح إعدادات البطارية",
      rowWatchTitle: "الساعة",
      rowWatchOk: (name) => `${name || "ساعة Wear OS"} متصلة`,
      rowWatchNoApp: (name) => `${name || "الساعة"} متصلة — ثبّت نون عليها`,
      rowWatchDisconnected: "لا توجد ساعة متصلة حالياً",
      btnAllow: "سماح",
      btnFix: "إصلاح",
      btnSetLocation: "اختيار",
      btnRefresh: "تحديث",
      btnSteps: "الخطوات",
      btnSync: "إرسال",
      feelCardTitle: "هل شعرت باهتزاز نون؟",
      feelCardBody:
        "يستخدم نون اهتزازه الخاص. لا تحتاج إلى تغيير اهتزاز إشعارات أندرويد.",
      feelSendTestBtn: "إرسال اهتزاز تجريبي",
      feelDidYouFeelQuestion: "هل شعرت به؟",
      feelYesReply: "ممتاز — اهتزاز هاتفك يعمل بشكل سليم.",
      feelTroubleshootHeading: "الأسباب الثلاثة الأكثر شيوعاً:",
      feelCause1Title: "1. الوضع الصامت أو عدم الإزعاج",
      feelCause1Body:
        "تأكد من تفعيل «الاهتزاز أثناء الوضع الصامت»، أو راجع إعدادات عدم الإزعاج في أندرويد.",
      feelCause1Btn: "فتح إعدادات الاهتزاز",
      feelCause2Title: "2. موفر بطارية الهاتف",
      feelCause2Body:
        "بعض الهواتف تمنع الاهتزاز في الخلفية عند تفعيل موفر البطارية.",
      feelCause2Btn: "فتح إعدادات البطارية",
      feelCause3Title: "3. قوة الاهتزاز منخفضة جداً",
      feelCause3Body:
        "جرّب رفع القوة إلى «قوي» أو تفعيل «تكرار الاهتزاز مرتين».",
      feelCause3Btn: "تبديل إلى قوي",
      dndSettingsLinkTitle: "إعدادات عدم الإزعاج في أندرويد",
      dndSettingsLinkBody:
        "إذا كنت تستخدم وضع عدم الإزعاج، يمكنك مراجعة استثناء إشعارات نون هنا.",
      dndSettingsLinkBtn: "فتح إعدادات الإشعارات",
    },
    setup: {
      stepOf: (step, total) => `الخطوة ${step} من ${total}`,
      step1Title: "اختر اللغة",
      step1Why: "ستتبع القوائم وأسماء الصلوات والمؤقت هذه اللغة.",
      step2Title: "أين أنت؟",
      step2Why: "يحتاج نون إلى موقعك لعرض مواقيت الصلاة الرسمية لمنطقتك.",
      step2DetectBtn: "استخدام موقعي",
      step2DetectingBtn: "جارٍ تحديد الموقع...",
      step2ManualBtn: "اختيار الولاية والمنطقة",
      step2HideManualBtn: "إخفاء قائمة المناطق",
      step2DetectedPrefix: "تم تحديد الموقع",
      step3Title: "هل يسمح لنون بالتنبيه؟",
      step3Why: "لكي يبقى المؤقت ظاهراً وتصل الاهتزازات في الدقيقة المحددة.",
      step3NotifTitle: "الإشعارات",
      step3NotifOk: "مسموح",
      step3NotifBtn: "سماح",
      step3ExactTitle: "دقة التوقيت",
      step3ExactOk: "مفعّل",
      step3ExactBtn: "سماح",
      step3DndTitle: "الاهتزاز أثناء عدم الإزعاج",
      step3DndOk: "مفعّل",
      step3DndOkSub:
        "استثناء عدم الإزعاج لتطبيق نون مفعّل في إعدادات أندرويد.",
      step3DndFixSub:
        "فعّل تجاهل عدم الإزعاج لنون حتى تصل التنبيهات. لا تحتاج إلى تشغيل اهتزاز إشعارات أندرويد.",
      step3DndBtn: "فتح",
      step3CustomVibTitle: "استخدام اهتزاز نون الخاص",
      step3CustomVibOnSub:
        "يستخدم نون اهتزازه الخاص ليصل تنبيه الصلاة حتى عند صمت الهاتف.",
      step3CustomVibOffSub:
        "متوقف — يتبع الاهتزاز وضع الرنين ولا يعمل عند صمت الهاتف.",
      step4Title: "هل شعرت به؟",
      step4Why: "اضغط أدناه لتجربة اهتزاز نون الهادئ عند دخول الوقت.",
      step4TestBtn: "إرسال اهتزاز تجريبي",
      step4YesBtn: "نعم، شعرت به",
      step4NoBtn: "لم أشعر به",
      step4YesConfirm: "ممتاز! يمكنك تغيير النمط في أي وقت من تبويب التنبيهات.",
      step4NoHelp:
        "جرّب اختيار «قوي»، أو راجع إعدادات البطارية في «فحص نون».",
      step4OpenStrongBtn: "جرّب بقوة أعلى",
      step5Title: "اختر المؤقت",
      step5Why: "كلاهما يعرض موقعك والصلاة القادمة، ويمكنك التبديل في أي وقت.",
      step5WatchNote: (watchName) =>
        `تم رصد ${watchName || "ساعة Wear OS"} — يمكنك ضبطها لاحقاً من الإعدادات > الساعة.`,
      step5FinishBtn: "ابدأ استخدام نون",
      skipNote: "أي خطوة تتخطاها يمكنك إكمالها لاحقاً في «فحص نون».",
    },
  },
};
