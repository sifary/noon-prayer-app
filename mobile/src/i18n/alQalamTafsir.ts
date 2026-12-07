import type { AppLanguageId } from "@shared/src/prayer-types";

export interface TafsirSection {
  readonly id: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly arabicVerse?: string;
  readonly verseTranslation?: string;
}

export interface LocalizedTafsirPack {
  readonly sourceLabel: string;
  readonly summaryLabel: string;
  readonly summary: string;
  readonly fullTitle: string;
  readonly showMoreLabel: string;
  readonly showLessLabel: string;
  readonly originalEnglishLabel: string;
  readonly translatedLabel: string;
  readonly tapToReturn: string;
  readonly returnButtonLabel: string;
  readonly sections: readonly TafsirSection[];
}

const ABU_HATIM_ARABIC =
  "إِذَا أَقْسَمَ الأَبْطَالُ يَوْماً بِسَيْفِهِمْ  وَعَدُّوهُ مِمَّا يَكْسِبُ المَجْدَ وَالكَرَمْ\nكَفَى قَلَمَ الكُتَّابِ عِزّاً وَرِفْعَةً  مَدَى الدَّهْرِ أَنَّ اللهَ أَقْسَمَ بِالقَلَمْ";

export const AL_QALAM_TAFSIR_BY_LANG: Record<AppLanguageId, LocalizedTafsirPack> = {
  en: {
    sourceLabel: "Ma'ariful Qur'an · Surah Al-Qalam (68:1–2)",
    summaryLabel: "Tafsir Summary",
    summary:
      "Following Surah Al-Mulk's proof of Allah's Oneness and creative order, Surah Al-Qalam opens with an emphatic oath defending the Prophet's ﷺ truth and sublime sanity against the Makkah pagans' taunts. Nūn (نٓ) is an isolated letter whose hidden mystery rests with Allah alone. Allah swears by Al-Qalam — embracing the Pen of Destinies created 50,000 years before the heavens and earth (At-Tirmidhi, Sahih Muslim), the pen of angels, and the human pen (Surah Al-'Alaq 96:4) — and by all that is written (mā yasṭurūn), summoning the recorded testimony of world history to confirm that by his Lord's grace, the Messenger ﷺ is completely free of insanity.",
    fullTitle: "Full Commentary — Surah Al-Qalam (68:1–2)",
    showMoreLabel: "Show full tafsir",
    showLessLabel: "Show less",
    originalEnglishLabel: "Original English",
    translatedLabel: "English",
    tapToReturn: "Tap outside to return",
    returnButtonLabel: "Return to Schedule",
    sections: [
      {
        id: "linkage",
        heading: "1. Linkage of Surahs & Refutation of False Charges",
        paragraphs: [
          "The preceding Surah (Al-Mulk) dealt with the existence of Allah, His Oneness, and His knowledge and power, adducing as positive proof that Allah is the Creator of death and life and of the entire universe through whose component parts runs the beautiful order pervading the cosmos. He created man to serve a sublime object and achieve a noble goal, yet man in ingratitude rejected the Divine Message — mentioned with particular reference to the pagans of Makkah.",
          "Surah Al-Qalam deals with the truth of the Holy Prophet's ﷺ claim and provides sound, solid proof of it, rebutting the pagans' criticisms and taunts. Their first accusation was that he was (God forbid!) insane, whereas he was a perfectly sane person, an embodiment of knowledge and a paragon of virtues.",
          "One reason they called him insane was that whenever an installment of revelation descended upon the Holy Prophet ﷺ, a physical change came over him — his face would redden, he would sometimes breathe heavily or appear in grief, or hang his head down — and once it passed, he recited the revealed verses. Beyond their comprehension, they mistook the awe of revelation for insanity.",
          "They also called him insane because he proclaimed to his people and the whole world that none is worthy of worship except Allah, exposing their self-carved idols as insensate and powerless to benefit or harm. Standing with a lone voice of Truth without worldly means against the entire world, people lacking insight judged his mission impossible and dubbed him insane; others did so with no argument at all. The opening verses of Surah Al-Qalam refute these false charges under emphatic oath.",
        ],
      },
      {
        id: "isolated_letter",
        heading: "2. The Isolated Letter Nūn (نٓ)",
        paragraphs: [
          "نٓ وَالْقَلَمِ وَمَا يَسْطُرُونَ ۝ مَا أَنتَ بِنِعْمَةِ رَبِّكَ بِمَجْنُونٍ — \"Nūn, by the pen and what they write, with the grace of your Lord, you are not insane\" (68:1–2).",
          "The letter Nūn is one of the isolated letters (al-ḥurūf al-muqaṭṭa'ah) revealed at the beginning of many Surahs. They are secret signs, symbols, and mysteries of Allah: Allah alone knows their hidden meaning, or He made their mysterious meanings known to His Messenger ﷺ. The Ummah is not permitted to speculate into the hidden meaning of such isolated letters.",
        ],
      },
      {
        id: "pen_significance",
        heading: "3. The Pen and Its Significance",
        paragraphs: [
          "In wal-qalami, the wāw is the particle of oath (\"by the pen\"). Qalam refers to the pen — an instrument for writing (as noted by Abu Hatim Al-Busti) — and encompasses three types of pen: [1] the Pen of Destinies, [2] the pen of angels, and [3] the pen of human beings.",
          "According to Sayyidna Ibn 'Abbas ؓ, it specifically refers to the Pen of Destinies. Sayyidna 'Ubadah Ibn Samit ؓ narrates that the Messenger of Allah ﷺ said: \"The first thing Allah created was the pen, and He told it to write, and when it asked Him what it should write, He told it to write what was predestined, so it wrote what would take place to all eternity.\" (At-Tirmidhi, gharib). Sayyidna 'Abdullah Ibn 'Umar ؓ narrated that the Messenger of Allah ﷺ said: \"Allah recorded the destiny of all creatures 50,000 years before creating the heavens and the earth.\" (Sahih Muslim).",
          "Qatadah (رح) observed that the pen is a great gift Allah bestowed upon His servants. Some scholars note that Allah first created the Pen of Decrees that recorded the destinies of all creation, and then the second pen used by the inhabitants of the earth — mentioned in Surah Iqra' (96:4): عَلَّمَ بِالْقَلَمِ (\"He who taught by the pen\"). And Allah knows best.",
          "Whether qalam refers to the supreme Pen of Destinies or to all pens in general, swearing by it is deeply fitting: all great human endeavors are accomplished by the pen, reflecting the famous saying that the pen is mightier than the sword. Abu Hatim Al-Busti captured this honor in two celebrated verses:",
        ],
        arabicVerse: ABU_HATIM_ARABIC,
        verseTranslation:
          "\"When the brave swear by their sword some day, and count it among things that bring honor and nobility — the writers' pen suffices for their honor and elevation for all time, because Allah has sworn an oath by the pen.\"",
      },
      {
        id: "special_note",
        heading: "4. Special Note: Qur'anic Oath as Historical Testimony",
        paragraphs: [
          "Swearing by what the pens have written and will record (مَا يَسْطُرُونَ), Allah refutes the false charge of madness: مَا أَنتَ بِنِعْمَةِ رَبِّكَ بِمَجْنُونٍ (\"with the grace of your Lord, you are not insane\", 68:2). The phrase \"with the grace of your Lord\" states not merely a claim, but evidence substantiating it: anyone who turns the pages of history realizes that a person of the Messenger's ﷺ caliber — endowed with Allah's immense blessings and grace — cannot be insane; calling such a sane person insane is itself insanity.",
          "Scholars explain the Qur'anic principle of oath: wherever Allah swears by an object or phenomenon, its subject serves as testimony proving the claim. Here, مَا يَسْطُرُونَ (\"what they write\") cites recorded world history as testimony, challenging critics to search the annals of humanity for anyone of such lofty stature and noble morals ever being insane — for he ﷺ in fact safeguards the sanity and guidance of others.",
        ],
      },
    ],
  },

  ms: {
    sourceLabel: "Ma'ariful Qur'an · Surah Al-Qalam (68:1–2)",
    summaryLabel: "Ringkasan Tafsir",
    summary:
      "Menyambung hujah Surah Al-Mulk tentang keesaan dan aturan ciptaan Allah, Surah Al-Qalam dimulakan dengan sumpah tegas mempertahankan kebenaran serta kesempurnaan akal Rasulullah ﷺ daripada tuduhan kaum musyrikin Makkah. Huruf Nūn (نٓ) ialah huruf muqatta‘ah yang hikmah penuhnya hanya di sisi Allah. Allah bersumpah dengan Al-Qalam — merangkumi Pena Takdir yang dicipta 50,000 tahun sebelum langit dan bumi (At-Tirmidhi, Sahih Muslim), pena para malaikat, dan pena manusia (Surah Al-‘Alaq 96:4) — serta segala yang dicatat (mā yasṭurūn), menjadikan catatan sejarah dunia sebagai saksi bahawa dengan nikmat Tuhanmu, Baginda ﷺ sama sekali tidak gila.",
    fullTitle: "Tafsir Penuh — Surah Al-Qalam (68:1–2)",
    showMoreLabel: "Baca tafsir penuh",
    showLessLabel: "Ringkaskan",
    originalEnglishLabel: "Teks Asal (EN)",
    translatedLabel: "Bahasa Melayu",
    tapToReturn: "Sentuh di luar kotak untuk kembali",
    returnButtonLabel: "Kembali ke Jadual",
    sections: [
      {
        id: "linkage",
        heading: "1. Kaitan Surah & Sangkal Tuduhan Musyrikin",
        paragraphs: [
          "Surah sebelumnya (Al-Mulk) membahaskan kewujudan Allah, keesaan-Nya, ilmu dan kekuasaan-Nya dengan bukti bahawa Dialah Pencipta mati dan hidup serta seluruh alam yang tersusun indah. Manusia diciptakan demi tujuan mulia, namun akibat keingkaran sebahagian mereka — khususnya musyrikin Makkah — mereka menolak risalah Ilahi.",
          "Surah Al-Qalam membuktikan kebenaran seruan Nabi Muhammad ﷺ dengan hujah kukuh dan menangkis tohmahan musyrikin. Tuduhan pertama mereka ialah menuduh Baginda ﷺ gila (na‘ūdhubillāh), sedangkan Baginda seorang yang amat waras, gedung ilmu dan teladan akhlak terpuji.",
          "Antara sebab tuduhan itu ialah perubahan fizikal yang dialami Rasulullah ﷺ ketika wahyu diturunkan — wajah Baginda menjadi kemerahan, kadangkala kedengaran dengkuran berat, tampak sugul atau menundukkan kepala — lalu setelah berlalu, Baginda membacakan ayat-ayat wahyu. Kerana melampaui jangkauan akal mereka, kaum musyrikin menyalahertikan kehebatan wahyu itu sebagai kegilaan.",
          "Mereka juga menuduh Baginda gila kerana menyeru seluruh manusia mentauhidkan Allah semata-mata serta mendedahkan bahawa berhala ukiran mereka tidak berakal dan tidak mampu memberi manfaat atau mudarat. Baginda berdiri teguh seorang diri menyuarakan kebenaran tanpa dukungan duniawi menentang seluruh dunia; golongan yang cetek pandangan menganggap matlamat itu mustahil, manakala sebahagian lain menuduh tanpa sebarang hujah. Ayat-ayat awal Surah Al-Qalam menyangkal semua tuduhan palsu itu dengan sumpah yang tegas.",
        ],
      },
      {
        id: "isolated_letter",
        heading: "2. Huruf Muqatta‘ah Nūn (نٓ)",
        paragraphs: [
          "نٓ وَالْقَلَمِ وَمَا يَسْطُرُونَ ۝ مَا أَنتَ بِنِعْمَةِ رَبِّكَ بِمَجْنُونٍ — \"Nun. Demi pena dan apa yang mereka tulis. Berkat nikmat Tuhanmu, engkau (Muhammad) sekali-kali bukanlah orang gila\" (68:1–2).",
          "Huruf Nūn termasuk dalam huruf-huruf terpisah (al-ḥurūf al-muqaṭṭa‘ah) di pembukaan banyak surah. Ia adalah rahsia dan simbol khusus milik Allah; hanya Allah mengetahui makna tersembunyinya, atau Allah mengkhabarkannya kepada Rasul-Nya ﷺ, dan umat tidak dibenarkan membuat telahan melampau mengenai rahsia tersiratnya.",
        ],
      },
      {
        id: "pen_significance",
        heading: "3. Pena (Al-Qalam) dan Kemuliaannya",
        paragraphs: [
          "Dalam kalimah wal-qalami, huruf wāw ialah huruf sumpah (\"demi pena\"). Al-Qalam bermaksud pena sebagai alat menulis (seperti penjelasan Abu Hatim Al-Busti), dan merangkumi tiga jenis pena: [1] Pena Takdir, [2] pena para malaikat, dan [3] pena manusia.",
          "Menurut Sayyidina Ibn ‘Abbas ؓ, ia secara khusus merujuk kepada Pena Takdir. Sayyidina ‘Ubadah Ibn Samit ؓ meriwayatkan sabda Rasulullah ﷺ: \"Makhluk pertama yang Allah ciptakan ialah pena. Allah berfirman kepadanya: Tulislah! Ia bertanya: Apa yang harus aku tulis? Allah berfirman: Tulislah takdir segala sesuatu, maka ia menulis segala yang bakal berlaku hingga akhir zaman.\" (Riwayat At-Tirmidhi, gharīb). Sayyidina ‘Abdullah Ibn ‘Umar ؓ pula meriwayatkan sabda Baginda ﷺ: \"Allah telah mencatat takdir semua makhluk 50,000 tahun sebelum menciptakan langit dan bumi.\" (Sahih Muslim).",
          "Qatadah (رح) menyatakan bahawa pena ialah anugerah besar Allah kepada hamba-Nya. Sebahagian ulama menghuraikan bahawa Allah terlebih dahulu menciptakan Pena Takdir bagi seluruh alam, kemudian pena kedua yang digunakan penduduk bumi sebagaimana firman-Nya dalam Surah Al-‘Alaq (96:4): عَلَّمَ بِالْقَلَمِ (\"Yang mengajar dengan perantaraan pena\"). Wallāhu a‘lam.",
          "Sama ada qalam merujuk kepada Pena Takdir atau semua pena secara umum, sumpah dengannya amat tepat kerana segala urusan besar tercapai dengan pena — seiring ungkapan masyhur bahawa mata pena lebih tajam daripada mata pedang. Abu Hatim Al-Busti merakamkan kemuliaan ini dalam dua bait syair:",
        ],
        arabicVerse: ABU_HATIM_ARABIC,
        verseTranslation:
          "\"Apabila para pahlawan bersumpah suatu hari dengan pedang mereka, dan menganggapnya sumber kemuliaan dan kehormatan — cukuplah bagi pena para penulis kemuliaan dan darjat tinggi sepanjang zaman, kerana Allah sendiri bersumpah dengan pena.\"",
      },
      {
        id: "special_note",
        heading: "4. Catatan Khas: Sumpah Al-Quran sebagai Kesaksian Sejarah",
        paragraphs: [
          "Dengan bersumpah demi segala yang ditulis oleh pena dahulu dan akan datang (مَا يَسْطُرُونَ), Allah menyangkal tuduhan dusta kaum kafir: مَا أَنتَ بِنِعْمَةِ رَبِّكَ بِمَجْنُونٍ (68:2). Ungkapan \"dengan nikmat Tuhanmu\" bukan sekadar pernyataan, bahkan bukti kukuh: sesiapa yang menelaah lembaran sejarah akan menyedari bahawa insan seagung Rasulullah ﷺ yang dikurniakan limpahan rahmat Allah mustahil gila; menuduh insan sewaras itu sebagai gila itulah sebenarnya kegilaan.",
          "Para ulama menjelaskan kaedah sumpah Al-Quran: setiap kali Allah bersumpah dengan sesuatu objek atau fenomena, perkara itu dijadikan hujah dan saksi bagi pernyataan selepasnya. Di sini, مَا يَسْطُرُونَ (\"apa yang mereka tulis\") menjadikan seluruh catatan sejarah dunia sebagai saksi agar pengkritik meneliti adakah pernah wujud insan setinggi keperibadian dan akhlak Rasulullah ﷺ yang gila — sedangkan Bagindalah ﷺ yang memelihara kewarasan dan hidayah umat manusia.",
        ],
      },
    ],
  },

  id: {
    sourceLabel: "Ma'ariful Qur'an · Surah Al-Qalam (68:1–2)",
    summaryLabel: "Ringkasan Tafsir",
    summary:
      "Melanjutkan argumen Surah Al-Mulk tentang keesaan dan keteraturan ciptaan Allah, Surah Al-Qalam diawali sumpah tegas untuk membela kebenaran serta kesempurnaan akal Rasulullah ﷺ dari ejekan kaum musyrik Makkah. Huruf Nūn (نٓ) adalah huruf muqatta‘ah yang rahasianya hanya diketahui Allah. Allah bersumpah demi Al-Qalam — mencakup Pena Takdir yang diciptakan 50.000 tahun sebelum langit dan bumi (At-Tirmidhi, Sahih Muslim), pena malaikat, serta pena manusia (Surah Al-‘Alaq 96:4) — dan apa yang mereka tuliskan (mā yasṭurūn), menghadirkan catatan sejarah dunia sebagai bukti bahwa berkat nikmat Tuhanmu, Nabi ﷺ sama sekali bukan orang gila.",
    fullTitle: "Tafsir Lengkap — Surah Al-Qalam (68:1–2)",
    showMoreLabel: "Baca tafsir lengkap",
    showLessLabel: "Ringkas",
    originalEnglishLabel: "Teks Asli (EN)",
    translatedLabel: "Bahasa Indonesia",
    tapToReturn: "Ketuk di luar kartu untuk kembali",
    returnButtonLabel: "Kembali ke Jadwal",
    sections: [
      {
        id: "linkage",
        heading: "1. Keterkaitan Surah & Bantahan Tuduhan Palsu",
        paragraphs: [
          "Surah sebelumnya (Al-Mulk) membahas keberadaan Allah, keesaan-Nya, ilmu dan kekuasaan-Nya, dengan bukti nyata bahwa Dialah Pencipta kematian, kehidupan, dan keteraturan indah di seluruh alam semesta. Manusia diciptakan untuk tujuan mulia, tetapi dalam keingkarannya — khususnya kaum kafir Makkah — mereka menolak risalah Ilahi.",
          "Surah Al-Qalam menegaskan kebenaran dakwah Nabi Muhammad ﷺ dengan bukti kokoh sekaligus membantah ejekan mereka. Tuduhan pertama kaum musyrik ialah bahwa beliau ﷺ (na‘ūdzubillāh) gila, padahal beliau sosok yang paling waras, sumber ilmu, dan teladan akhlak luhur.",
          "Salah satu sebab mereka menuduh demikian ialah perubahan fisik yang tampak pada Nabi ﷺ setiap kali wahyu turun — wajah beliau memerah, terkadang terdengar tarikan napas berat, tampak duka, atau menundukkan kepala — lalu setelah keadaan itu berlalu, beliau membacakan ayat-ayat wahyu. Karena melampaui pemahaman mereka, pengalaman menerima wahyu itu mereka salah artikan sebagai kegilaan.",
          "Mereka juga menuduh beliau gila karena menyeru kaumnya dan seluruh dunia untuk hanya menyembah Allah serta menegaskan bahwa berhala pahatan mereka tidak berakal dan tidak dapat memberi manfaat atau mudarat. Beliau berdiri teguh seorang diri menyuarakan kebenaran tanpa dukungan duniawi menghadapi seluruh dunia; orang-orang yang dangkal pandangannya menganggap misi itu mustahil, sementara sebagian lain menuduh tanpa alasan apa pun. Ayat-ayat pembuka Surah Al-Qalam membantah semua tuduhan palsu itu dengan sumpah tegas.",
        ],
      },
      {
        id: "isolated_letter",
        heading: "2. Huruf Muqatta‘ah Nūn (نٓ)",
        paragraphs: [
          "نٓ وَالْقَلَمِ وَمَا يَسْطُرُونَ ۝ مَا أَنتَ بِنِعْمَةِ رَبِّكَ بِمَجْنُونٍ — \"Nun. Demi pena dan apa yang mereka tuliskan. Berkat nikmat Tuhanmu, engkau (Muhammad) sekali-kali bukan orang gila\" (68:1–2).",
          "Huruf Nūn termasuk huruf-huruf terpisah (al-ḥurūf al-muqaṭṭa‘ah) di awal banyak surah. Ia adalah tanda dan rahasia Allah semata; hanya Allah yang mengetahui makna batinnya, atau Allah memberitahukannya kepada Rasul-Nya ﷺ. Umat tidak diperkenankan berspekulasi atas makna tersembunyi huruf-huruf tersebut.",
        ],
      },
      {
        id: "pen_significance",
        heading: "3. Pena (Al-Qalam) dan Keagungannya",
        paragraphs: [
          "Pada frasa wal-qalami, huruf wāw adalah huruf sumpah (\"demi pena\"). Qalam berarti pena sebagai alat menulis (sebagaimana pandangan Abu Hatim Al-Busti), dan mencakup tiga jenis pena: [1] Pena Takdir, [2] pena para malaikat, dan [3] pena manusia.",
          "Menurut Sayyidina Ibn ‘Abbas ؓ, ayat ini secara khusus merujuk pada Pena Takdir. Sayyidina ‘Ubadah Ibn Samit ؓ meriwayatkan sabda Rasulullah ﷺ: \"Yang pertama kali diciptakan Allah adalah pena, lalu Allah berfirman kepadanya: Tulislah! Ia bertanya: Apa yang harus kutulis? Allah berfirman: Tulislah takdir segala sesuatu, maka ia menulis segala yang akan terjadi hingga selamanya.\" (HR At-Tirmidhi, gharīb). Sayyidina ‘Abdullah Ibn ‘Umar ؓ meriwayatkan sabda Nabi ﷺ: \"Allah telah mencatat takdir seluruh makhluk 50.000 tahun sebelum menciptakan langit dan bumi.\" (Sahih Muslim).",
          "Qatadah (رح) menyatakan bahwa pena adalah karunia agung yang Allah anugerahkan kepada hamba-hamba-Nya. Sebagian ulama menjelaskan bahwa Allah pertama menciptakan Pena Ketetapan yang mencatat takdir seluruh alam, lalu pena kedua yang digunakan penduduk bumi sebagaimana disebutkan dalam Surah Iqra' (96:4): عَلَّمَ بِالْقَلَمِ (\"Yang mengajar dengan pena\"). Wallāhu a‘lam.",
          "Baik qalam merujuk pada Pena Takdir maupun pena secara umum, sumpah dengannya sangat tepat karena segala karya besar terwujud melalui pena — sejalan dengan pepatah bahwa pena lebih tajam daripada pedang. Abu Hatim Al-Busti merangkum kemuliaan ini dalam dua bait syair:",
        ],
        arabicVerse: ABU_HATIM_ARABIC,
        verseTranslation:
          "\"Bila para pemberani suatu hari bersumpah dengan pedang mereka, dan menganggapnya jalan meraih kehormatan dan kemuliaan — cukuplah bagi pena para penulis kemuliaan dan ketinggian derajat sepanjang masa, karena Allah sendiri telah bersumpah dengan pena.\"",
      },
      {
        id: "special_note",
        heading: "4. Catatan Khusus: Sumpah Al-Qur'an sebagai Kesaksian Sejarah",
        paragraphs: [
          "Dengan bersumpah demi apa yang telah dan akan dicatat oleh pena (مَا يَسْطُرُونَ), Allah membantah tuduhan dusta kaum kafir: مَا أَنتَ بِنِعْمَةِ رَبِّكَ بِمَجْنُونٍ (68:2). Ungkapan \"berkat nikmat Tuhanmu\" bukan sekadar pernyataan, melainkan bukti yang menguatkannya: siapa pun yang membuka lembaran sejarah akan sadar bahwa pribadi seagung Rasulullah ﷺ yang dilimpahi karunia Allah mustahil gila; menuduh sosok sewaras beliau sebagai gila itulah kegilaan sejati.",
          "Para ulama menjelaskan konsep sumpah dalam Al-Qur'an: setiap kali Allah bersumpah dengan suatu objek atau fenomena, hal itu dijadikan dalil dan kesaksian untuk menguatkan pernyataan. Di sini, مَا يَسْطُرُونَ (\"apa yang mereka tulis\") menghadirkan sejarah dunia sebagai saksi agar para pengkritik meneliti adakah dalam sejarah umat manusia seorang tokoh setinggi kualitas dan akhlak Rasulullah ﷺ yang gila — justru beliau ﷺ yang menjaga kewarasan dan petunjuk umat manusia.",
        ],
      },
    ],
  },

  ar: {
    sourceLabel: "معارف القرآن · سورة القلم (68:1–2)",
    summaryLabel: "خلاصة التفسير",
    summary:
      "امتداداً لما قرّرته سورة الملك من إثبات وجود الله ووحدانيته وبديع نظام الكون، تُفتتح سورة القلم بقسمٍ جازم يدحض افتراء مشركي مكة ويُثبت صدق النبي ﷺ وكمال عقله. فحرف «نٓ» من الحروف المقطّعة التي يُردّ سرّها إلى الله وحده، ثم يقسم الله بـ«القلم» — الشامل لقلم الأقدار الذي خُلق قبل السماوات والأرض بخمسين ألف سنة (الترمذي، صحيح مسلم)، وقلم الملائكة، وقلم البشر (سورة العلق 96:4) — وبـ«ما يسطرون»، مستشهداً بصفحات التاريخ المسطورة على أن رسول الله ﷺ بنعمة ربه منزّهٌ تماماً عن الجنون.",
    fullTitle: "التفسير الكامل — سورة القلم (68:1–2)",
    showMoreLabel: "عرض التفسير كاملاً",
    showLessLabel: "إخفاء التفاصيل",
    originalEnglishLabel: "النص الإنجليزي الأصلي",
    translatedLabel: "العربية",
    tapToReturn: "اضغط خارج البطاقة للعودة",
    returnButtonLabel: "العودة إلى المواقيت",
    sections: [
      {
        id: "linkage",
        heading: "١. مناسبة السورة والرد على افتراء المشركين",
        paragraphs: [
          "تناولت السورة السابقة (الملك) إثبات وجود الله ووحدانيته وعلمه وقدرته، واستدلت بخلق الموت والحياة والنظام البديع الساري في أرجاء الكون. وقد خُلق الإنسان لغاية سامية، غير أن جحود كثير من الناس — وخصوصاً مشركي مكة — جعلهم يردّون الرسالة الإلهية.",
          "وجاءت سورة القلم لإثبات صدق دعوى النبي ﷺ بالبرهان القاطع وتفنيد مطاعن المشركين. وكان أول مطاعنهم رميه — حاشاه — بالجنون، مع أنه ﷺ أكمل الناس عقلاً ومجمعُ العلم وقدوةُ الفضائل.",
          "ومن أسباب قولهم ذلك ما كان يعتريه ﷺ من أحوالٍ ظاهرة عند نزول الوحي — كاحمرار وجهه أو الغطيط أو الحزن وإطراق الرأس — ثم يتلو على الناس ما أُوحي إليه؛ فلما قصُرت أفهامهم عن إدراك هيبة الوحي نسبوا ذلك إلى الجنون.",
          "كما رموه بالجنون لأنه جهر في قومه وفي العالم كله بأن لا معبود بحق إلا الله، وبيّن أن أصنامهم المنحوتة لا تعقل ولا تنفع ولا تضر، ووقف وحيداً بصوت الحق بلا أسباب مادية ظاهرة أمام العالم بأسره؛ فاستبعد قاصرو النظر بلوغه غايته، ورمى آخرون بالتهمة بغير حجة. فجاءت مطالع سورة القلم تردّ افتراءهم بقسمٍ مؤكد.",
        ],
      },
      {
        id: "isolated_letter",
        heading: "٢. الحرف المقطّع «نٓ»",
        paragraphs: [
          "قال تعالى: ﴿نٓ ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ ۝ مَا أَنتَ بِنِعْمَةِ رَبِّكَ بِمَجْنُونٍ﴾ (القلم: 1–2).",
          "حرف «نٓ» من الحروف المقطّعة في أوائل كثير من السور، وهي رموزٌ وأسرارٌ إلهية استأثر الله بعلمها، أو أطلع عليها رسوله ﷺ، ولا ينبغي للأمة التكلّف في الخوض بأسرارها الخفية.",
        ],
      },
      {
        id: "pen_significance",
        heading: "٣. القلم ومنزلته الرفيعة",
        paragraphs: [
          "الواو في «والقلم» واو القسم، والقلم أداة الكتابة كما بيّن أبو حاتم البستي، ويشمل ثلاثة أنواع: [١] قلم الأقدار، [٢] قلم الملائكة، [٣] قلم بني آدم.",
          "وروى ابن عباس رضي الله عنهما أنه قلم الأقدار؛ وفي حديث عبادة بن الصامت رضي الله عنه قال رسول الله ﷺ: «إن أول ما خلق الله القلم، فقال له: اكتب، قال: رب وماذا أكتب؟ قال: اكتب مقادير كل شيء حتى تقوم الساعة» (رواه الترمذي وقال غريب). وروى عبد الله بن عمر رضي الله عنهما قال رسول الله ﷺ: «كتب الله مقادير الخلائق قبل أن يخلق السماوات والأرض بخمسين ألف سنة» (صحيح مسلم).",
          "وقال قتادة رحمه الله: القلم نعمةٌ عظيمة من الله على عباده. وذكر بعض العلماء أن الله خلق أولاً قلم المقادير الذي سطّر مصير الخلائق، ثم خلق القلم الثاني الذي يكتب به أهل الأرض والمذكور في سورة اقرأ ﴿عَلَّمَ بِالْقَلَمِ﴾ (96:4). والله أعلم.",
          "وسواء أريد بالقلم قلم الأقدار أو جنس القلم عموماً فالقسم به في غاية المناسبة؛ إذ به تُنجز أعظم المقاصد، وفي الأثر أن القلم أمضى من السيف. وقد أوجز أبو حاتم البستي هذا الشرف في بيتين بليغين:",
        ],
        arabicVerse: ABU_HATIM_ARABIC,
        verseTranslation:
          "إذا أقسم الأبطال يوماً بسيفهم وعدّوه سبيلاً للمجد والكرم، فحسبُ قلم الكتّاب عزّاً ورفعةً أبد الدهر أن الله تعالى أقسم بالقلم.",
      },
      {
        id: "special_note",
        heading: "٤. فائدة خاصة: القسم القرآني شهادةٌ تاريخية",
        paragraphs: [
          "أقسم الله بما سطّرته الأقلام وما تسطّره (مَا يَسْطُرُونَ) ليدحض تهمة الجنون بقوله: ﴿مَا أَنتَ بِنِعْمَةِ رَبِّكَ بِمَجْنُونٍ﴾ (68:2). ولا يقتصر قوله «بنعمة ربك» على مجرد الدعوى، بل يتضمن برهانها: فمن قلّب صفحات التاريخ أدرك أن عظيماً كرسول الله ﷺ أفاض الله عليه نعمه وفضله لا يمكن أن يكون مجنوناً، بل رميُ هذا العاقل الكامل بالجنون هو عين الجنون.",
          "وقد بيّن أهل العلم أن من سنن القسم القرآني أن المُقسَم به يكون حجةً وشاهداً على المُقسَم عليه؛ فـ«ما يسطرون» يستحضر سجلّ التاريخ الإنساني شاهداً يتحدى المنتقدين أن يجدوا في مدوّنات البشرية صاحب مقامٍ وخلقٍ عظيم كالنبي ﷺ كان مجنوناً — بل هو ﷺ الذي يُصلح عقول الناس ويهديهم إلى الرشد.",
        ],
      },
    ],
  },
};
