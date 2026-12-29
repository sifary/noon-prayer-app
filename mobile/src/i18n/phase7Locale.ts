import type { AppLanguageId } from "@shared/src/prayer-types";

export interface Phase7Copy {
  widgetRowTitle: string;
  widgetPageTitle: string;
  widgetRowAddValue: string;
  widgetRowActiveValue: (count: number) => string;
  widgetIntro: string;
  widgetWideTitle: string;
  widgetWideSub: string;
  widgetSmallTitle: string;
  widgetSmallSub: string;
  widgetAddBtn: string;
  widgetAddedCount: (count: number) => string;
  widgetPinnedHint: string;
  widgetManualHint: string;
  semakWidgetTitle: string;
  semakWidgetSub: string;
  semakWidgetAddWideBtn: string;
  semakWidgetAddSmallBtn: string;
  gentleGlowTitle: string;
  gentleGlowSub: string;
  whatsNewRowTitle: string;
  whatsNewModalTitle: string;
  whatsNewModalSub: string;
  whatsNewNextBtn: string;
  whatsNewDoneBtn: string;
  whatsNewSlides: readonly [
    { title: string; body: string; caption: string },
    { title: string; body: string; caption: string },
    { title: string; body: string; caption: string }
  ];
}

export const PHASE7_COPY: Record<AppLanguageId, Phase7Copy> = {
  ms: {
    widgetRowTitle: "Widget Skrin Utama",
    widgetPageTitle: "Widget Skrin Utama",
    widgetRowAddValue: "Tambah",
    widgetRowActiveValue: (n) => `${n} aktif`,
    widgetIntro:
      "Letak waktu solat terus di Skrin Utama. Ia sentiasa dikemas kini bersama jadual walaupun timer notifikasi ditutup.",
    widgetWideTitle: "Widget Lebar · Sehari",
    widgetWideSub: "Semua lima waktu solat, garis cahaya hari ini, dan tempat anda.",
    widgetSmallTitle: "Widget Kecil · Cincin",
    widgetSmallSub: "Dua halo cahaya, kiraan detik, dan nama tempat ringkas.",
    widgetAddBtn: "Tambah ke Skrin Utama",
    widgetAddedCount: (n) => `${n} di Skrin Utama`,
    widgetPinnedHint: "Sahkan pada paparan sistem untuk meletakkan widget.",
    widgetManualHint:
      "Tekan lama Skrin Utama → Widget → pilih Noon untuk menambah secara manual.",
    semakWidgetTitle: "Widget Skrin Utama",
    semakWidgetSub: "Lihat waktu solat di Skrin Utama tanpa membuka aplikasi.",
    semakWidgetAddWideBtn: "Tambah Lebar",
    semakWidgetAddSmallBtn: "Tambah Kecil",
    gentleGlowTitle: "Cahaya lembut",
    gentleGlowSub:
      "Cahaya matahari atau bulan bernafas perlahan bila timer dibuka. Tiada sebelum Subuh.",
    whatsNewRowTitle: "Lihat apa yang baharu",
    whatsNewModalTitle: "Apa yang baharu di Noon",
    whatsNewModalSub: "Tiga pembaharuan tenang dalam 20 saat.",
    whatsNewNextBtn: "Seterusnya",
    whatsNewDoneBtn: "Faham",
    whatsNewSlides: [
      {
        title: "Dua halo & rekaan Sehari",
        body: "Timer kini menunjukkan lengkung waktu solat yang bercahaya lembut, bersama halo Ramadan dan Hari Raya yang ikut tarikh sebenar.",
        caption: "Pilih Cincin atau Sehari di Tetapan → Timer",
      },
      {
        title: "Widget Skrin Utama sentiasa tepat",
        body: "Widget lebar dan kecil mengikut setiap waktu solat, pertukaran zon, dan tengah malam — walaupun timer notifikasi ditutup.",
        caption: "Tambah terus dari Tetapan → Widget Skrin Utama",
      },
      {
        title: "Jam boleh berfungsi sendiri & Kiblat langit",
        body: "Jam mengemas kini waktu solat sendiri, berkongsi 7 gaya getaran yang sama, dan Kiblat kini boleh disahkan dengan matahari, bayang, atau bulan.",
        caption: "Cuba tab Kiblat → Langit pada bila-bila masa",
      },
    ],
  },
  en: {
    widgetRowTitle: "Home Screen widget",
    widgetPageTitle: "Home Screen widget",
    widgetRowAddValue: "Add",
    widgetRowActiveValue: (n) => `${n} active`,
    widgetIntro:
      "Place prayer times right on your Home Screen. Widgets stay current at every prayer and zone change, even if the notification timer is off.",
    widgetWideTitle: "Wide widget · Sehari",
    widgetWideSub: "All five prayer times, today's glowing arc, and your place.",
    widgetSmallTitle: "Small widget · Cincin",
    widgetSmallSub: "Twin glowing halos, live countdown, and short place name.",
    widgetAddBtn: "Add to Home Screen",
    widgetAddedCount: (n) => `${n} on Home Screen`,
    widgetPinnedHint: "Confirm in the system prompt to place the widget.",
    widgetManualHint:
      "Long-press your Home Screen → Widgets → choose Noon to place it manually.",
    semakWidgetTitle: "Home Screen widget",
    semakWidgetSub: "Glance at prayer times on your Home Screen without opening Noon.",
    semakWidgetAddWideBtn: "Add Wide",
    semakWidgetAddSmallBtn: "Add Small",
    gentleGlowTitle: "Gentle glow",
    gentleGlowSub:
      "The light around the sun or moon breathes softly when the timer opens. Never before Fajr.",
    whatsNewRowTitle: "See what's new",
    whatsNewModalTitle: "What's new in Noon",
    whatsNewModalSub: "Three calm updates in 20 seconds.",
    whatsNewNextBtn: "Next",
    whatsNewDoneBtn: "Got it",
    whatsNewSlides: [
      {
        title: "Two halos & Sehari timer",
        body: "The timer now fills a glowing ring as the next prayer gets closer. An outer ring counts the days of Ramadan and to Eid.",
        caption: "Choose Cincin or Sehari in Settings → Timer",
      },
      {
        title: "Always-current Home Screen widgets",
        body: "Wide and small widgets update at every prayer, midnight, restart, and zone change — even when the notification timer is off.",
        caption: "Add from Settings → Home Screen widget",
      },
      {
        title: "Independent watch & Sky Qibla",
        body: "Your watch updates its own schedule and has the same 7 vibration styles. Qibla now works with the sun, shadows, or the moon.",
        caption: "Try Qibla → Sky any time",
      },
    ],
  },
  id: {
    widgetRowTitle: "Widget Layar Utama",
    widgetPageTitle: "Widget Layar Utama",
    widgetRowAddValue: "Tambah",
    widgetRowActiveValue: (n) => `${n} aktif`,
    widgetIntro:
      "Pasang waktu salat langsung di Layar Utama. Widget selalu mutakhir di setiap waktu salat dan perubahan zona, meski timer notifikasi dimatikan.",
    widgetWideTitle: "Widget Lebar · Sehari",
    widgetWideSub: "Lima waktu salat, lengkung cahaya hari ini, dan lokasi Anda.",
    widgetSmallTitle: "Widget Kecil · Cincin",
    widgetSmallSub: "Dua halo cahaya, hitung mundur langsung, dan nama tempat.",
    widgetAddBtn: "Tambah ke Layar Utama",
    widgetAddedCount: (n) => `${n} di Layar Utama`,
    widgetPinnedHint: "Konfirmasi di dialog sistem untuk memasang widget.",
    widgetManualHint:
      "Tekan lama Layar Utama → Widget → pilih Noon untuk memasang manual.",
    semakWidgetTitle: "Widget Layar Utama",
    semakWidgetSub: "Lihat waktu salat di Layar Utama tanpa membuka aplikasi.",
    semakWidgetAddWideBtn: "Tambah Lebar",
    semakWidgetAddSmallBtn: "Tambah Kecil",
    gentleGlowTitle: "Cahaya lembut",
    gentleGlowSub:
      "Cahaya matahari atau bulan bernapas lembut saat timer dibuka. Tidak menyala sebelum Subuh.",
    whatsNewRowTitle: "Lihat yang terbaru",
    whatsNewModalTitle: "Yang baru di Noon",
    whatsNewModalSub: "Tiga pembaruan tenang dalam 20 detik.",
    whatsNewNextBtn: "Lanjut",
    whatsNewDoneBtn: "Mengerti",
    whatsNewSlides: [
      {
        title: "Dua halo & tampilan Sehari",
        body: "Timer kini menampilkan lengkung waktu salat yang bercahaya lembut bersama halo Ramadan dan Lebaran sesuai tanggal.",
        caption: "Pilih Cincin atau Sehari di Pengaturan → Timer",
      },
      {
        title: "Widget Layar Utama selalu tepat",
        body: "Widget lebar dan kecil diperbarui di setiap waktu salat, tengah malam, dan perpindahan zona — meski timer notifikasi nonaktif.",
        caption: "Tambah dari Pengaturan → Widget Layar Utama",
      },
      {
        title: "Jam mandiri & Kiblat langit",
        body: "Jam memperbarui jadwal sendiri, berbagi 7 gaya getaran yang sama, dan Kiblat kini bisa memakai matahari, bayangan, atau bulan.",
        caption: "Coba tab Kiblat → Langit kapan saja",
      },
    ],
  },
  ar: {
    widgetRowTitle: "ودجت الشاشة الرئيسية",
    widgetPageTitle: "ودجت الشاشة الرئيسية",
    widgetRowAddValue: "إضافة",
    widgetRowActiveValue: (n) => `${n} مفعّل`,
    widgetIntro:
      "اعرض أوقات الصلاة مباشرة على الشاشة الرئيسية. يتحدّث الودجت تلقائياً عند كل صلاة وتغيير منطقة حتى لو كان إشعار المؤقت متوقفاً.",
    widgetWideTitle: "ودجت عريض · Sehari",
    widgetWideSub: "الصلوات الخمس مع قوس اليوم وموقعك الحالي.",
    widgetSmallTitle: "ودجت صغير · Cincin",
    widgetSmallSub: "هالتا النور والعدّ التنازلي واسم المكان.",
    widgetAddBtn: "إضافة إلى الشاشة الرئيسية",
    widgetAddedCount: (n) => `${n} على الشاشة الرئيسية`,
    widgetPinnedHint: "أكّد من نافذة النظام لتثبيت الودجت.",
    widgetManualHint:
      "اضغط مطولاً على الشاشة الرئيسية ← التطبيقات المصغّرة ← اختر نون لإضافته يدوياً.",
    semakWidgetTitle: "ودجت الشاشة الرئيسية",
    semakWidgetSub: "طالع مواقيت الصلاة من الشاشة الرئيسية مباشرة.",
    semakWidgetAddWideBtn: "إضافة عريض",
    semakWidgetAddSmallBtn: "إضافة صغير",
    gentleGlowTitle: "توهّج هادئ",
    gentleGlowSub:
      "يتنفس نور الشمس أو القمر بهدوء عند فتح المؤقت. لا يظهر قبل الفجر.",
    whatsNewRowTitle: "شاهد ما الجديد",
    whatsNewModalTitle: "الجديد في نون",
    whatsNewModalSub: "ثلاث إضافات هادئة في 20 ثانية.",
    whatsNewNextBtn: "التالي",
    whatsNewDoneBtn: "فهمت",
    whatsNewSlides: [
      {
        title: "هالتان وتصميم Sehari",
        body: "يعرض المؤقت قوس الصلاة المضيء مع هالة رمضان والعيد حسب التاريخ الفعلي والقمر.",
        caption: "اختر Cincin أو Sehari من الإعدادات ← المؤقت",
      },
      {
        title: "ودجت دقيق دائماً",
        body: "يتحدّث الودجت العريض والصغير عند كل صلاة ومنتصف الليل وتغيير المنطقة حتى لو أوقفت المؤقت.",
        caption: "أضفه من الإعدادات ← ودجت الشاشة الرئيسية",
      },
      {
        title: "ساعة مستقلة وقبلة بالسماء",
        body: "تحدّث الساعة جدولها بنفسها مع 7 أنماط اهتزاز متطابقة، ويمكن التحقق من القبلة بالشمس أو الظل أو القمر.",
        caption: "جرّب القبلة ← السماء في أي وقت",
      },
    ],
  },
};

export function getPhase7Copy(lang: AppLanguageId): Phase7Copy {
  return PHASE7_COPY[lang] ?? PHASE7_COPY.ms;
}
