import type { AppLanguageId } from "./prayer-types";

export type SkyTutorialOption = "sun" | "shadow" | "moon";

export interface SkyOptionCopy {
  short: string;
  title: string;
  steps: [string, string, string];
  status: [string, string, string];
  example: string;
  try: string;
  tip?: string;
}

export interface SkyTutorialCopy {
  skyTabLabel: string;
  title: string;
  subtitle: string;
  sun: SkyOptionCopy;
  shadow: SkyOptionCopy;
  moon: SkyOptionCopy & { tip: string };
  available: string;
  close: string;
  play: string;
  pause: string;
  replay: string;
  stepOf: string;
  you: string;
  qibla: string;
  moonMode: string;
  moonAzimuthLabel: string;
  moonAltitudeLabel: string;
  moonInstruction: string;
  moonBelow: string;
  moonSet: string;
  moonLow: string;
  moonHigh: string;
  moonThin: string;
  useOther: string;
  useCompassBtn: string;
  useMapBtn: string;
  istiwaAzamNotice: string;
}

const QIBLAT_TUTORIAL_COPY: Record<AppLanguageId, SkyTutorialCopy> = {
  ms: {
    skyTabLabel: "Langit",
    title: "Semak Kiblat dengan langit",
    subtitle:
      "Tidak guna kompas, jadi besi dan magnet tidak mengganggu. Pastikan lokasi dan jam telefon betul.",
    sun: {
      short: "Matahari",
      title: "Pilihan A · Menghadap Matahari",
      steps: [
        "Pegang telefon mendatar di bawah cahaya matahari atau dekat tingkap yang bercahaya.",
        "Pusingkan badan anda sehingga penanda Matahari pada pukul 12 menghala ke matahari sebenar. Jangan tenung matahari.",
        "Jangan pusing telefon lagi. Garis emas menunjukkan arah Kiblat.",
      ],
      status: ["Pegang mendatar", "Pukul 12 → matahari", "Garis emas = Kiblat"],
      example: "Contoh: George Town, 14 Februari, 5.00 petang",
      try: "Cuba dengan matahari",
    },
    shadow: {
      short: "Bayang",
      title: "Pilihan B · Guna Bayang-bayang",
      steps: [
        "Tegakkan sebatang pen atau objek lurus di bawah matahari supaya bayangnya jelas.",
        "Tukar ke Mod Bayang. Jajarkan garis putus-putus pukul 12 dengan bayang itu, dari pangkal pen ke hujung bayang.",
        "Garis emas kini menunjukkan arah Kiblat.",
      ],
      status: ["Pastikan bayang jelas", "Selari dengan bayang", "Garis emas = Kiblat"],
      example: "Contoh: George Town, 14 Februari, 5.00 petang",
      try: "Cuba dengan bayang",
    },
    moon: {
      short: "Bulan",
      title: "Pilihan C · Menghadap Bulan",
      steps: [
        "Keluar dan cari bulan. Paling mudah bila ia tinggi, tetapi bukan tepat di atas kepala.",
        "Pegang telefon mendatar. Pusingkan badan anda sehingga penanda Bulan pada pukul 12 menghala ke bulan sebenar.",
        "Jangan pusing telefon lagi. Garis emas menunjukkan arah Kiblat.",
      ],
      status: ["Cari bulan", "Pukul 12 → bulan", "Garis emas = Kiblat"],
      example: "Contoh: George Town, 7 Ramadan, 8.30 malam",
      try: "Cuba dengan bulan",
      tip: "Awal bulan Hijrah: cari selepas Maghrib. Selepas purnama: cari lewat malam hingga sebelum Subuh.",
    },
    available: "Sekarang",
    close: "Faham",
    play: "Main",
    pause: "Jeda",
    replay: "Ulang",
    stepOf: "Langkah {n} / 3",
    you: "Telefon",
    qibla: "KIBLAT",
    moonMode: "Bulan",
    moonAzimuthLabel: "Arah bulan",
    moonAltitudeLabel: "Tinggi bulan",
    moonInstruction:
      "Halakan penanda Bulan ke bulan sebenar. Garis emas menunjukkan Kiblat.",
    moonBelow: "Bulan belum terbit. Ia terbit pukul {time}.",
    moonSet: "Bulan sudah terbenam. Ia terbit semula pukul {time}.",
    moonLow: "Bulan masih rendah. Cuba semula sekitar pukul {time}.",
    moonHigh:
      "Bulan hampir tepat di atas kepala, jadi arahnya sukar dibaca. Cuba semula sekitar pukul {time}.",
    moonThin: "Bulan terlalu nipis untuk dilihat malam ini.",
    useOther: "Guna Kompas atau Peta Satelit",
    useCompassBtn: "Guna Kompas",
    useMapBtn: "Peta Satelit",
    istiwaAzamNotice:
      "Matahari tepat di atas Kaabah pada pukul {time} waktu anda. Ketika itu, bayang objek yang tegak sejajar dengan Kiblat: Kiblat ialah arah dari hujung bayang ke pangkal objek.",
  },
  en: {
    skyTabLabel: "Sky",
    title: "Check Qibla using the sky",
    subtitle:
      "No compass needed, so metal and magnets won't interfere. Make sure your location and phone clock are correct.",
    sun: {
      short: "Sun",
      title: "Option A · Face the Sun",
      steps: [
        "Hold your phone flat in direct sunlight, or by a sunny window.",
        "Turn until the Sun marker at 12 o'clock points at the real sun. Don't stare at the sun.",
        "Keep the phone still. The gold line points toward Qibla.",
      ],
      status: ["Hold flat", "12 o'clock → sun", "Gold line = Qibla"],
      example: "Example: George Town, 14 February, 5:00 pm",
      try: "Try with the sun",
    },
    shadow: {
      short: "Shadow",
      title: "Option B · Use a Shadow",
      steps: [
        "Stand a pen or straight object upright in sunlight so it casts a clear shadow.",
        "Switch to Shadow Mode. Line up the dashed 12 o'clock line with the shadow, from the pen's base to the shadow's tip.",
        "The gold line now points toward Qibla.",
      ],
      status: ["Cast a clear shadow", "Match the shadow", "Gold line = Qibla"],
      example: "Example: George Town, 14 February, 5:00 pm",
      try: "Try with a shadow",
    },
    moon: {
      short: "Moon",
      title: "Option C · Face the Moon",
      steps: [
        "Go outside and find the moon. It works best when the moon is high, but not right overhead.",
        "Hold your phone flat. Turn until the Moon marker at 12 o'clock points at the real moon.",
        "Keep the phone still. The gold line points toward Qibla.",
      ],
      status: ["Find the moon", "12 o'clock → moon", "Gold line = Qibla"],
      example: "Example: George Town, 7 Ramadan, 8:30 pm",
      try: "Try with the moon",
      tip: "Early in the Hijri month, look after Maghrib. After the full moon, look late at night, until just before Fajr.",
    },
    available: "Now",
    close: "Got it",
    play: "Play",
    pause: "Pause",
    replay: "Replay",
    stepOf: "Step {n} of 3",
    you: "Phone",
    qibla: "QIBLA",
    moonMode: "Moon",
    moonAzimuthLabel: "Moon direction",
    moonAltitudeLabel: "Moon height",
    moonInstruction:
      "Point the Moon marker at the real moon. The gold line shows Qibla.",
    moonBelow: "The moon isn't up yet. It rises at {time}.",
    moonSet: "The moon has set. It rises again at {time}.",
    moonLow: "The moon is still low. Try again around {time}.",
    moonHigh:
      "The moon is almost overhead, so its direction is hard to read. Try again around {time}.",
    moonThin: "The moon is too thin to see tonight.",
    useOther: "Use the Compass or Satellite Map",
    useCompassBtn: "Use Compass",
    useMapBtn: "Satellite Map",
    istiwaAzamNotice:
      "The sun is directly above the Kaaba at {time} your time. At that moment, the shadow of an upright object lines up with Qibla: face from the shadow's tip toward the object's base.",
  },
  id: {
    skyTabLabel: "Langit",
    title: "Periksa Kiblat dengan langit",
    subtitle:
      "Tanpa kompas, jadi besi dan magnet tidak berpengaruh. Pastikan lokasi dan jam ponsel Anda benar.",
    sun: {
      short: "Matahari",
      title: "Pilihan A · Arahkan ke Matahari",
      steps: [
        "Pegang ponsel mendatar di bawah sinar matahari atau dekat jendela yang terang.",
        "Putar tubuh hingga penanda Matahari di arah jam 12 menunjuk ke matahari asli. Jangan menatap matahari.",
        "Jangan putar ponsel lagi. Garis emas menunjukkan arah Kiblat.",
      ],
      status: ["Pegang mendatar", "Jam 12 → matahari", "Garis emas = Kiblat"],
      example: "Contoh: George Town, 14 Februari, pukul 17.00",
      try: "Coba dengan matahari",
    },
    shadow: {
      short: "Bayangan",
      title: "Pilihan B · Gunakan Bayangan",
      steps: [
        "Tegakkan pena atau benda lurus di bawah sinar matahari agar bayangannya jelas.",
        "Beralih ke Mode Bayangan. Sejajarkan garis putus-putus jam 12 dengan bayangan, dari pangkal pena ke ujung bayangan.",
        "Garis emas kini menunjukkan arah Kiblat.",
      ],
      status: ["Pastikan bayangan jelas", "Sejajar dengan bayangan", "Garis emas = Kiblat"],
      example: "Contoh: George Town, 14 Februari, pukul 17.00",
      try: "Coba dengan bayangan",
    },
    moon: {
      short: "Bulan",
      title: "Pilihan C · Arahkan ke Bulan",
      steps: [
        "Keluar dan cari bulan. Paling mudah saat bulan tinggi, tetapi tidak tepat di atas kepala.",
        "Pegang ponsel mendatar. Putar tubuh hingga penanda Bulan di arah jam 12 menunjuk ke bulan asli.",
        "Jangan putar ponsel lagi. Garis emas menunjukkan arah Kiblat.",
      ],
      status: ["Cari bulan", "Jam 12 → bulan", "Garis emas = Kiblat"],
      example: "Contoh: George Town, 7 Ramadan, pukul 20.30",
      try: "Coba dengan bulan",
      tip: "Awal bulan Hijriah: cari setelah Maghrib. Setelah purnama: cari larut malam hingga menjelang Subuh.",
    },
    available: "Sekarang",
    close: "Mengerti",
    play: "Putar",
    pause: "Jeda",
    replay: "Ulangi",
    stepOf: "Langkah {n} / 3",
    you: "Ponsel",
    qibla: "KIBLAT",
    moonMode: "Bulan",
    moonAzimuthLabel: "Arah bulan",
    moonAltitudeLabel: "Tinggi bulan",
    moonInstruction:
      "Arahkan penanda Bulan ke bulan asli. Garis emas menunjukkan Kiblat.",
    moonBelow: "Bulan belum terbit. Bulan terbit pukul {time}.",
    moonSet: "Bulan sudah terbenam. Terbit lagi pukul {time}.",
    moonLow: "Bulan masih rendah. Coba lagi sekitar pukul {time}.",
    moonHigh:
      "Bulan hampir tepat di atas kepala, jadi arahnya sulit dibaca. Coba lagi sekitar pukul {time}.",
    moonThin: "Bulan terlalu tipis untuk terlihat malam ini.",
    useOther: "Gunakan Kompas atau Peta Satelit",
    useCompassBtn: "Gunakan Kompas",
    useMapBtn: "Peta Satelit",
    istiwaAzamNotice:
      "Matahari tepat di atas Ka'bah pada pukul {time} waktu Anda. Saat itu bayangan benda tegak sejajar dengan Kiblat: Kiblat adalah arah dari ujung bayangan ke pangkal benda.",
  },
  ar: {
    skyTabLabel: "السماء",
    title: "التحقق من القبلة عبر السماء",
    subtitle:
      "من دون بوصلة، فلا يؤثر الحديد أو المغناطيس. تأكد من صحة الموقع وساعة الهاتف.",
    sun: {
      short: "الشمس",
      title: "الخيار أ · التوجيه نحو الشمس",
      steps: [
        "أمسك هاتفك أفقياً في ضوء الشمس أو قرب نافذة مشمسة.",
        "استدر حتى يشير رمز الشمس عند الساعة 12 إلى الشمس الحقيقية. لا تحدّق في الشمس.",
        "ثبّت الهاتف. الخط الذهبي يشير نحو القبلة.",
      ],
      status: ["أمسكه أفقياً", "الساعة 12 ← الشمس", "الخط الذهبي = القبلة"],
      example: "مثال: جورج تاون، 14 فبراير، 5:00 مساءً",
      try: "جرّب بالشمس",
    },
    shadow: {
      short: "الظل",
      title: "الخيار ب · استخدام الظل",
      steps: [
        "أوقف قلماً أو جسماً مستقيماً عمودياً في الشمس ليرسم ظلاً واضحاً.",
        "انتقل إلى وضع الظل. طابق الخط المتقطع عند الساعة 12 مع الظل، من قاعدة القلم إلى طرف الظل.",
        "الخط الذهبي يشير الآن نحو القبلة.",
      ],
      status: ["ظل واضح", "طابق الظل", "الخط الذهبي = القبلة"],
      example: "مثال: جورج تاون، 14 فبراير، 5:00 مساءً",
      try: "جرّب بالظل",
    },
    moon: {
      short: "القمر",
      title: "الخيار ج · التوجيه نحو القمر",
      steps: [
        "اخرج وابحث عن القمر. الأفضل أن يكون مرتفعاً، لكن ليس فوق الرأس تماماً.",
        "أمسك هاتفك أفقياً. استدر حتى يشير رمز القمر عند الساعة 12 إلى القمر الحقيقي.",
        "ثبّت الهاتف. الخط الذهبي يشير نحو القبلة.",
      ],
      status: ["ابحث عن القمر", "الساعة 12 ← القمر", "الخط الذهبي = القبلة"],
      example: "مثال: جورج تاون، 7 رمضان، 8:30 مساءً",
      try: "جرّب بالقمر",
      tip: "في أول الشهر الهجري ابحث بعد المغرب. وبعد اكتمال القمر ابحث في آخر الليل قبل الفجر.",
    },
    available: "الآن",
    close: "فهمت",
    play: "تشغيل",
    pause: "إيقاف مؤقت",
    replay: "إعادة",
    stepOf: "الخطوة {n} / 3",
    you: "الهاتف",
    qibla: "القبلة",
    moonMode: "القمر",
    moonAzimuthLabel: "اتجاه القمر",
    moonAltitudeLabel: "ارتفاع القمر",
    moonInstruction:
      "وجّه رمز القمر إلى القمر الحقيقي. الخط الذهبي يشير إلى القبلة.",
    moonBelow: "لم يطلع القمر بعد. يطلع الساعة {time}.",
    moonSet: "غاب القمر. يطلع مجدداً الساعة {time}.",
    moonLow: "القمر منخفض. حاول قرابة الساعة {time}.",
    moonHigh:
      "القمر فوق الرأس تقريباً، فيصعب تحديد اتجاهه. حاول قرابة الساعة {time}.",
    moonThin: "القمر رفيع جداً ولا يُرى الليلة.",
    useOther: "استخدم البوصلة أو خريطة الأقمار الصناعية",
    useCompassBtn: "استخدم البوصلة",
    useMapBtn: "خريطة الأقمار الصناعية",
    istiwaAzamNotice:
      "تكون الشمس فوق الكعبة تماماً الساعة {time} بتوقيتك. عندها يكون ظل الجسم العمودي على خط القبلة: القبلة من طرف الظل نحو قاعدة الجسم.",
  },
};

export function getSkyTutorialCopy(lang: AppLanguageId): SkyTutorialCopy {
  return QIBLAT_TUTORIAL_COPY[lang] ?? QIBLAT_TUTORIAL_COPY.ms;
}
