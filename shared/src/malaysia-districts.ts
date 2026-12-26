/**
 * Compact index of all 162 Malaysian districts grouped by 16 states/federal territories.
 * District boundaries adapted from open data by the Department of Statistics Malaysia (DOSM)
 * paired with JAKIM prayer zones (not an official JAKIM map).
 */
export interface MalaysiaDistrictEntry {
  readonly district: string;
  readonly state: string;
  readonly zone: string;
  readonly alsoIn?: readonly string[];
  readonly lat: number;
  readonly lng: number;
}

export const MALAYSIA_STATES: readonly string[] = [
  "Johor",
  "Kedah",
  "Kelantan",
  "Kuala Lumpur",
  "Labuan",
  "Melaka",
  "Negeri Sembilan",
  "Pahang",
  "Perak",
  "Perlis",
  "Pulau Pinang",
  "Putrajaya",
  "Sabah",
  "Sarawak",
  "Selangor",
  "Terengganu"
];

export const MALAYSIA_DISTRICTS: readonly MalaysiaDistrictEntry[] = [
  {
    "district": "Batu Pahat",
    "state": "Johor",
    "zone": "JHR04",
    "lat": 1.9132,
    "lng": 103.0154
  },
  {
    "district": "Johor Bahru",
    "state": "Johor",
    "zone": "JHR02",
    "lat": 1.4805,
    "lng": 103.7823
  },
  {
    "district": "Kluang",
    "state": "Johor",
    "zone": "JHR03",
    "lat": 2.0491,
    "lng": 103.3719
  },
  {
    "district": "Kota Tinggi",
    "state": "Johor",
    "zone": "JHR02",
    "lat": 1.6915,
    "lng": 103.9235
  },
  {
    "district": "Kulai",
    "state": "Johor",
    "zone": "JHR02",
    "lat": 1.6642,
    "lng": 103.5504
  },
  {
    "district": "Mersing",
    "state": "Johor",
    "zone": "JHR02",
    "lat": 2.3533,
    "lng": 103.7204
  },
  {
    "district": "Muar",
    "state": "Johor",
    "zone": "JHR04",
    "lat": 2.1332,
    "lng": 102.7847
  },
  {
    "district": "Pontian",
    "state": "Johor",
    "zone": "JHR03",
    "lat": 1.5143,
    "lng": 103.3835
  },
  {
    "district": "Pulau Aur dan Pemanggil",
    "state": "Johor",
    "zone": "JHR01",
    "lat": 2.5129,
    "lng": 104.4292
  },
  {
    "district": "Segamat",
    "state": "Johor",
    "zone": "JHR04",
    "lat": 2.4998,
    "lng": 102.9928
  },
  {
    "district": "Tangkak",
    "state": "Johor",
    "zone": "JHR04",
    "lat": 2.2621,
    "lng": 102.6498
  },
  {
    "district": "Baling",
    "state": "Kedah",
    "zone": "KDH04",
    "lat": 5.7232,
    "lng": 100.8624
  },
  {
    "district": "Bandar Baharu",
    "state": "Kedah",
    "zone": "KDH05",
    "lat": 5.2072,
    "lng": 100.6166
  },
  {
    "district": "Kota Setar",
    "state": "Kedah",
    "zone": "KDH01",
    "lat": 6.1014,
    "lng": 100.3666
  },
  {
    "district": "Kuala Muda",
    "state": "Kedah",
    "zone": "KDH02",
    "lat": 5.7156,
    "lng": 100.5015
  },
  {
    "district": "Kubang Pasu",
    "state": "Kedah",
    "zone": "KDH01",
    "lat": 6.3626,
    "lng": 100.3998
  },
  {
    "district": "Kulim",
    "state": "Kedah",
    "zone": "KDH05",
    "lat": 5.4031,
    "lng": 100.6961
  },
  {
    "district": "Langkawi",
    "state": "Kedah",
    "zone": "KDH06",
    "lat": 6.3154,
    "lng": 99.7929
  },
  {
    "district": "Padang Terap",
    "state": "Kedah",
    "zone": "KDH03",
    "lat": 6.2341,
    "lng": 100.6798
  },
  {
    "district": "Pendang",
    "state": "Kedah",
    "zone": "KDH02",
    "lat": 5.9818,
    "lng": 100.5447
  },
  {
    "district": "Pokok Sena",
    "state": "Kedah",
    "zone": "KDH01",
    "lat": 6.1673,
    "lng": 100.5404
  },
  {
    "district": "Sik",
    "state": "Kedah",
    "zone": "KDH03",
    "lat": 5.9844,
    "lng": 100.8643
  },
  {
    "district": "Yan",
    "state": "Kedah",
    "zone": "KDH02",
    "alsoIn": [
      "KDH07"
    ],
    "lat": 5.8478,
    "lng": 100.3729
  },
  {
    "district": "Bachok",
    "state": "Kelantan",
    "zone": "KTN01",
    "lat": 6.0276,
    "lng": 102.3739
  },
  {
    "district": "Gua Musang",
    "state": "Kelantan",
    "zone": "KTN02",
    "alsoIn": [
      "KTN01"
    ],
    "lat": 5.0237,
    "lng": 102.0544
  },
  {
    "district": "Jeli",
    "state": "Kelantan",
    "zone": "KTN02",
    "lat": 5.5808,
    "lng": 101.8194
  },
  {
    "district": "Kecil Lojing",
    "state": "Kelantan",
    "zone": "KTN02",
    "lat": 4.7721,
    "lng": 101.5886
  },
  {
    "district": "Kota Bharu",
    "state": "Kelantan",
    "zone": "KTN01",
    "lat": 6.0562,
    "lng": 102.2463
  },
  {
    "district": "Kuala Krai",
    "state": "Kelantan",
    "zone": "KTN01",
    "lat": 5.4283,
    "lng": 102.1178
  },
  {
    "district": "Machang",
    "state": "Kelantan",
    "zone": "KTN01",
    "lat": 5.7718,
    "lng": 102.2712
  },
  {
    "district": "Pasir Mas",
    "state": "Kelantan",
    "zone": "KTN01",
    "lat": 6.02,
    "lng": 102.0712
  },
  {
    "district": "Pasir Puteh",
    "state": "Kelantan",
    "zone": "KTN01",
    "lat": 5.842,
    "lng": 102.3997
  },
  {
    "district": "Tanah Merah",
    "state": "Kelantan",
    "zone": "KTN01",
    "lat": 5.7251,
    "lng": 102.0299
  },
  {
    "district": "Tumpat",
    "state": "Kelantan",
    "zone": "KTN01",
    "lat": 6.1667,
    "lng": 102.163
  },
  {
    "district": "Kuala Lumpur",
    "state": "Kuala Lumpur",
    "zone": "WLY01",
    "lat": 3.1421,
    "lng": 101.6861
  },
  {
    "district": "Labuan",
    "state": "Labuan",
    "zone": "WLY02",
    "lat": 5.2893,
    "lng": 115.2256
  },
  {
    "district": "Alor Gajah",
    "state": "Melaka",
    "zone": "MLK01",
    "lat": 2.3836,
    "lng": 102.1066
  },
  {
    "district": "Jasin",
    "state": "Melaka",
    "zone": "MLK01",
    "lat": 2.2933,
    "lng": 102.4527
  },
  {
    "district": "Melaka Tengah",
    "state": "Melaka",
    "zone": "MLK01",
    "lat": 2.1922,
    "lng": 102.2435
  },
  {
    "district": "Jelebu",
    "state": "Negeri Sembilan",
    "zone": "NGS02",
    "lat": 3.0599,
    "lng": 102.1342
  },
  {
    "district": "Jempol",
    "state": "Negeri Sembilan",
    "zone": "NGS01",
    "lat": 2.868,
    "lng": 102.4684
  },
  {
    "district": "Kuala Pilah",
    "state": "Negeri Sembilan",
    "zone": "NGS02",
    "lat": 2.723,
    "lng": 102.2229
  },
  {
    "district": "Port Dickson",
    "state": "Negeri Sembilan",
    "zone": "NGS03",
    "lat": 2.5569,
    "lng": 101.8665
  },
  {
    "district": "Rembau",
    "state": "Negeri Sembilan",
    "zone": "NGS02",
    "lat": 2.5647,
    "lng": 102.1117
  },
  {
    "district": "Seremban",
    "state": "Negeri Sembilan",
    "zone": "NGS03",
    "lat": 2.756,
    "lng": 101.909
  },
  {
    "district": "Tampin",
    "state": "Negeri Sembilan",
    "zone": "NGS01",
    "lat": 2.547,
    "lng": 102.4168
  },
  {
    "district": "Bentong",
    "state": "Pahang",
    "zone": "PHG04",
    "alsoIn": [
      "PHG05",
      "PHG06"
    ],
    "lat": 3.4164,
    "lng": 102.0503
  },
  {
    "district": "Bera",
    "state": "Pahang",
    "zone": "PHG03",
    "lat": 3.136,
    "lng": 102.5382
  },
  {
    "district": "Cameron Highlands",
    "state": "Pahang",
    "zone": "PHG06",
    "lat": 4.4687,
    "lng": 101.4691
  },
  {
    "district": "Jerantut",
    "state": "Pahang",
    "zone": "PHG03",
    "lat": 4.2586,
    "lng": 102.5448
  },
  {
    "district": "Kuantan",
    "state": "Pahang",
    "zone": "PHG02",
    "lat": 3.8976,
    "lng": 103.0768
  },
  {
    "district": "Lipis",
    "state": "Pahang",
    "zone": "PHG04",
    "lat": 4.3428,
    "lng": 101.8794
  },
  {
    "district": "Maran",
    "state": "Pahang",
    "zone": "PHG03",
    "lat": 3.6006,
    "lng": 102.6731
  },
  {
    "district": "Pekan",
    "state": "Pahang",
    "zone": "PHG02",
    "lat": 3.3031,
    "lng": 103.1224
  },
  {
    "district": "Pulau Tioman",
    "state": "Pahang",
    "zone": "PHG01",
    "lat": 2.7963,
    "lng": 104.0874
  },
  {
    "district": "Raub",
    "state": "Pahang",
    "zone": "PHG04",
    "alsoIn": [
      "PHG06"
    ],
    "lat": 3.8727,
    "lng": 101.832
  },
  {
    "district": "Rompin",
    "state": "Pahang",
    "zone": "PHG02",
    "alsoIn": [
      "PHG07"
    ],
    "lat": 2.9195,
    "lng": 103.1665
  },
  {
    "district": "Temerloh",
    "state": "Pahang",
    "zone": "PHG03",
    "lat": 3.6069,
    "lng": 102.2591
  },
  {
    "district": "Bagan Datuk",
    "state": "Perak",
    "zone": "PRK05",
    "lat": 3.8774,
    "lng": 100.9721
  },
  {
    "district": "Batang Padang",
    "state": "Perak",
    "zone": "PRK01",
    "lat": 4.1183,
    "lng": 101.2909
  },
  {
    "district": "Hilir Perak",
    "state": "Perak",
    "zone": "PRK05",
    "lat": 4.0181,
    "lng": 101.0625
  },
  {
    "district": "Hulu Perak",
    "state": "Perak",
    "zone": "PRK03",
    "alsoIn": [
      "PRK04"
    ],
    "lat": 5.4491,
    "lng": 101.31
  },
  {
    "district": "Kampar",
    "state": "Perak",
    "zone": "PRK02",
    "lat": 4.3935,
    "lng": 101.2177
  },
  {
    "district": "Kerian",
    "state": "Perak",
    "zone": "PRK06",
    "lat": 4.9884,
    "lng": 100.549
  },
  {
    "district": "Kinta",
    "state": "Perak",
    "zone": "PRK02",
    "lat": 4.5156,
    "lng": 101.1608
  },
  {
    "district": "Kuala Kangsar",
    "state": "Perak",
    "zone": "PRK02",
    "lat": 4.7996,
    "lng": 101.0971
  },
  {
    "district": "Larut dan Matang",
    "state": "Perak",
    "zone": "PRK06",
    "alsoIn": [
      "PRK07"
    ],
    "lat": 4.8129,
    "lng": 100.7323
  },
  {
    "district": "Manjung",
    "state": "Perak",
    "zone": "PRK05",
    "lat": 4.2768,
    "lng": 100.7011
  },
  {
    "district": "Muallim",
    "state": "Perak",
    "zone": "PRK01",
    "lat": 3.8976,
    "lng": 101.4351
  },
  {
    "district": "Perak Tengah",
    "state": "Perak",
    "zone": "PRK05",
    "lat": 4.2644,
    "lng": 100.9327
  },
  {
    "district": "Selama",
    "state": "Perak",
    "zone": "PRK06",
    "lat": 5.2537,
    "lng": 100.7885
  },
  {
    "district": "Perlis",
    "state": "Perlis",
    "zone": "PLS01",
    "lat": 6.4914,
    "lng": 100.2458
  },
  {
    "district": "Barat Daya",
    "state": "Pulau Pinang",
    "zone": "PNG01",
    "lat": 5.3621,
    "lng": 100.2457
  },
  {
    "district": "George Town",
    "state": "Pulau Pinang",
    "zone": "PNG01",
    "lat": 5.3931,
    "lng": 100.2906
  },
  {
    "district": "Seberang Perai Selatan",
    "state": "Pulau Pinang",
    "zone": "PNG01",
    "lat": 5.2104,
    "lng": 100.4684
  },
  {
    "district": "Seberang Perai Tengah",
    "state": "Pulau Pinang",
    "zone": "PNG01",
    "lat": 5.3645,
    "lng": 100.4491
  },
  {
    "district": "Seberang Perai Utara",
    "state": "Pulau Pinang",
    "zone": "PNG01",
    "lat": 5.4843,
    "lng": 100.4325
  },
  {
    "district": "Putrajaya",
    "state": "Putrajaya",
    "zone": "WLY01",
    "lat": 2.9296,
    "lng": 101.6949
  },
  {
    "district": "Beaufort",
    "state": "Sabah",
    "zone": "SBH09",
    "lat": 5.2913,
    "lng": 115.7046
  },
  {
    "district": "Beluran",
    "state": "Sabah",
    "zone": "SBH02",
    "alsoIn": [
      "SBH01"
    ],
    "lat": 6.1999,
    "lng": 117.3131
  },
  {
    "district": "Kalabakan",
    "state": "Sabah",
    "zone": "SBH04",
    "lat": 4.483,
    "lng": 117.4137
  },
  {
    "district": "Keningau",
    "state": "Sabah",
    "zone": "SBH08",
    "lat": 5.2206,
    "lng": 116.3307
  },
  {
    "district": "Kinabatangan",
    "state": "Sabah",
    "zone": "SBH02",
    "alsoIn": [
      "SBH01"
    ],
    "lat": 5.3318,
    "lng": 118.1254
  },
  {
    "district": "Kota Belud",
    "state": "Sabah",
    "zone": "SBH07",
    "alsoIn": [
      "SBH06"
    ],
    "lat": 6.3592,
    "lng": 116.4667
  },
  {
    "district": "Kota Kinabalu",
    "state": "Sabah",
    "zone": "SBH07",
    "lat": 5.9999,
    "lng": 116.1044
  },
  {
    "district": "Kota Marudu",
    "state": "Sabah",
    "zone": "SBH05",
    "lat": 6.4497,
    "lng": 116.8365
  },
  {
    "district": "Kuala Penyu",
    "state": "Sabah",
    "zone": "SBH09",
    "lat": 5.5058,
    "lng": 115.5151
  },
  {
    "district": "Kudat",
    "state": "Sabah",
    "zone": "SBH05",
    "lat": 7.0037,
    "lng": 117.1294
  },
  {
    "district": "Kunak",
    "state": "Sabah",
    "zone": "SBH03",
    "lat": 4.6858,
    "lng": 118.0323
  },
  {
    "district": "Lahad Datu",
    "state": "Sabah",
    "zone": "SBH03",
    "lat": 5.1184,
    "lng": 118.3666
  },
  {
    "district": "Nabawan",
    "state": "Sabah",
    "zone": "SBH08",
    "lat": 4.693,
    "lng": 116.4642
  },
  {
    "district": "Papar",
    "state": "Sabah",
    "zone": "SBH07",
    "lat": 5.6026,
    "lng": 116.0423
  },
  {
    "district": "Penampang",
    "state": "Sabah",
    "zone": "SBH07",
    "lat": 5.8396,
    "lng": 116.1956
  },
  {
    "district": "Pitas",
    "state": "Sabah",
    "zone": "SBH05",
    "lat": 6.7306,
    "lng": 117.072
  },
  {
    "district": "Putatan",
    "state": "Sabah",
    "zone": "SBH07",
    "lat": 5.8815,
    "lng": 116.0605
  },
  {
    "district": "Ranau",
    "state": "Sabah",
    "zone": "SBH07",
    "alsoIn": [
      "SBH06"
    ],
    "lat": 5.8983,
    "lng": 116.7829
  },
  {
    "district": "Sandakan",
    "state": "Sabah",
    "zone": "SBH01",
    "lat": 5.8096,
    "lng": 117.9807
  },
  {
    "district": "Semporna",
    "state": "Sabah",
    "zone": "SBH03",
    "lat": 4.3944,
    "lng": 118.6083
  },
  {
    "district": "Sipitang",
    "state": "Sabah",
    "zone": "SBH09",
    "lat": 4.6335,
    "lng": 115.6506
  },
  {
    "district": "Tambunan",
    "state": "Sabah",
    "zone": "SBH08",
    "lat": 5.6871,
    "lng": 116.3769
  },
  {
    "district": "Tawau",
    "state": "Sabah",
    "zone": "SBH04",
    "lat": 4.4344,
    "lng": 118.0279
  },
  {
    "district": "Telupid",
    "state": "Sabah",
    "zone": "SBH02",
    "lat": 5.7846,
    "lng": 117.1331
  },
  {
    "district": "Tenom",
    "state": "Sabah",
    "zone": "SBH09",
    "lat": 4.9107,
    "lng": 115.9434
  },
  {
    "district": "Tongod",
    "state": "Sabah",
    "zone": "SBH02",
    "lat": 5.0671,
    "lng": 116.9665
  },
  {
    "district": "Tuaran",
    "state": "Sabah",
    "zone": "SBH07",
    "lat": 6.0634,
    "lng": 116.3118
  },
  {
    "district": "Asajaya",
    "state": "Sarawak",
    "zone": "SWK07",
    "lat": 1.5316,
    "lng": 110.6101
  },
  {
    "district": "Bau",
    "state": "Sarawak",
    "zone": "SWK08",
    "lat": 1.3836,
    "lng": 110.1011
  },
  {
    "district": "Belaga",
    "state": "Sarawak",
    "zone": "SWK03",
    "lat": 2.6609,
    "lng": 114.275
  },
  {
    "district": "Beluru",
    "state": "Sarawak",
    "zone": "SWK02",
    "lat": 3.5523,
    "lng": 114.3392
  },
  {
    "district": "Betong",
    "state": "Sarawak",
    "zone": "SWK06",
    "alsoIn": [
      "SWK07"
    ],
    "lat": 1.4819,
    "lng": 111.4835
  },
  {
    "district": "Bintulu",
    "state": "Sarawak",
    "zone": "SWK03",
    "lat": 3.3139,
    "lng": 113.202
  },
  {
    "district": "Bukit Mabong",
    "state": "Sarawak",
    "zone": "SWK03",
    "lat": 1.7656,
    "lng": 113.8764
  },
  {
    "district": "Dalat",
    "state": "Sarawak",
    "zone": "SWK04",
    "lat": 2.697,
    "lng": 111.9945
  },
  {
    "district": "Daro",
    "state": "Sarawak",
    "zone": "SWK05",
    "lat": 2.5653,
    "lng": 111.4451
  },
  {
    "district": "Julau",
    "state": "Sarawak",
    "zone": "SWK05",
    "lat": 1.8183,
    "lng": 111.9641
  },
  {
    "district": "Kabong",
    "state": "Sarawak",
    "zone": "SWK06",
    "lat": 1.8759,
    "lng": 111.2602
  },
  {
    "district": "Kanowit",
    "state": "Sarawak",
    "zone": "SWK04",
    "lat": 1.9339,
    "lng": 112.2167
  },
  {
    "district": "Kapit",
    "state": "Sarawak",
    "zone": "SWK04",
    "lat": 2.1758,
    "lng": 113.1855
  },
  {
    "district": "Kuching",
    "state": "Sarawak",
    "zone": "SWK08",
    "lat": 1.4285,
    "lng": 110.3202
  },
  {
    "district": "Lawas",
    "state": "Sarawak",
    "zone": "SWK01",
    "alsoIn": [
      "SWK09"
    ],
    "lat": 4.4547,
    "lng": 115.4106
  },
  {
    "district": "Limbang",
    "state": "Sarawak",
    "zone": "SWK01",
    "alsoIn": [
      "SWK09"
    ],
    "lat": 4.3525,
    "lng": 115.1471
  },
  {
    "district": "Lubok Antu",
    "state": "Sarawak",
    "zone": "SWK06",
    "lat": 1.2871,
    "lng": 111.8566
  },
  {
    "district": "Lundu",
    "state": "Sarawak",
    "zone": "SWK08",
    "lat": 1.7496,
    "lng": 109.8649
  },
  {
    "district": "Maradong",
    "state": "Sarawak",
    "zone": "SWK05",
    "lat": 2.1671,
    "lng": 111.6242
  },
  {
    "district": "Marudi",
    "state": "Sarawak",
    "zone": "SWK02",
    "lat": 4.1771,
    "lng": 114.5934
  },
  {
    "district": "Matu",
    "state": "Sarawak",
    "zone": "SWK05",
    "lat": 2.649,
    "lng": 111.7018
  },
  {
    "district": "Miri",
    "state": "Sarawak",
    "zone": "SWK02",
    "lat": 3.7876,
    "lng": 114.7296
  },
  {
    "district": "Mukah",
    "state": "Sarawak",
    "zone": "SWK04",
    "lat": 2.8126,
    "lng": 112.351
  },
  {
    "district": "Pakan",
    "state": "Sarawak",
    "zone": "SWK05",
    "lat": 1.7819,
    "lng": 111.6938
  },
  {
    "district": "Pusa",
    "state": "Sarawak",
    "zone": "SWK06",
    "lat": 1.5482,
    "lng": 111.1591
  },
  {
    "district": "Samarahan",
    "state": "Sarawak",
    "zone": "SWK07",
    "lat": 1.438,
    "lng": 110.4768
  },
  {
    "district": "Saratok",
    "state": "Sarawak",
    "zone": "SWK06",
    "lat": 1.7655,
    "lng": 111.3984
  },
  {
    "district": "Sarikei",
    "state": "Sarawak",
    "zone": "SWK05",
    "lat": 2.0672,
    "lng": 111.4165
  },
  {
    "district": "Sebauh",
    "state": "Sarawak",
    "zone": "SWK03",
    "lat": 3.1511,
    "lng": 113.5292
  },
  {
    "district": "Selangau",
    "state": "Sarawak",
    "zone": "SWK04",
    "lat": 2.4981,
    "lng": 112.4205
  },
  {
    "district": "Serian",
    "state": "Sarawak",
    "zone": "SWK07",
    "lat": 1.1137,
    "lng": 110.6368
  },
  {
    "district": "Sibu",
    "state": "Sarawak",
    "zone": "SWK04",
    "lat": 2.2923,
    "lng": 111.8666
  },
  {
    "district": "Simunjan",
    "state": "Sarawak",
    "zone": "SWK07",
    "lat": 1.2722,
    "lng": 110.8174
  },
  {
    "district": "Song",
    "state": "Sarawak",
    "zone": "SWK04",
    "lat": 1.8146,
    "lng": 112.4751
  },
  {
    "district": "Sri Aman",
    "state": "Sarawak",
    "zone": "SWK06",
    "lat": 1.2128,
    "lng": 111.3002
  },
  {
    "district": "Subis",
    "state": "Sarawak",
    "zone": "SWK02",
    "lat": 3.7597,
    "lng": 113.7276
  },
  {
    "district": "Tanjung Manis",
    "state": "Sarawak",
    "zone": "SWK05",
    "lat": 2.2833,
    "lng": 111.321
  },
  {
    "district": "Tatau",
    "state": "Sarawak",
    "zone": "SWK03",
    "lat": 2.6277,
    "lng": 113.169
  },
  {
    "district": "Tebedu",
    "state": "Sarawak",
    "zone": "SWK07",
    "lat": 1.0352,
    "lng": 110.4509
  },
  {
    "district": "Telang Usan",
    "state": "Sarawak",
    "zone": "SWK02",
    "lat": 3.3142,
    "lng": 114.7752
  },
  {
    "district": "Gombak",
    "state": "Selangor",
    "zone": "SGR01",
    "lat": 3.277,
    "lng": 101.6413
  },
  {
    "district": "Klang",
    "state": "Selangor",
    "zone": "SGR03",
    "lat": 3.0374,
    "lng": 101.3956
  },
  {
    "district": "Kuala Langat",
    "state": "Selangor",
    "zone": "SGR03",
    "lat": 2.8129,
    "lng": 101.4828
  },
  {
    "district": "Kuala Selangor",
    "state": "Selangor",
    "zone": "SGR02",
    "lat": 3.3796,
    "lng": 101.2976
  },
  {
    "district": "Petaling",
    "state": "Selangor",
    "zone": "SGR01",
    "lat": 3.1049,
    "lng": 101.5792
  },
  {
    "district": "Sabak Bernam",
    "state": "Selangor",
    "zone": "SGR02",
    "lat": 3.6787,
    "lng": 101.0793
  },
  {
    "district": "Sepang",
    "state": "Selangor",
    "zone": "SGR01",
    "lat": 2.8054,
    "lng": 101.6811
  },
  {
    "district": "Ulu Langat",
    "state": "Selangor",
    "zone": "SGR01",
    "lat": 3.0749,
    "lng": 101.8456
  },
  {
    "district": "Ulu Selangor",
    "state": "Selangor",
    "zone": "SGR01",
    "lat": 3.5642,
    "lng": 101.5671
  },
  {
    "district": "Besut",
    "state": "Terengganu",
    "zone": "TRG02",
    "lat": 5.6474,
    "lng": 102.5774
  },
  {
    "district": "Dungun",
    "state": "Terengganu",
    "zone": "TRG04",
    "lat": 4.6825,
    "lng": 103.1453
  },
  {
    "district": "Hulu Terengganu",
    "state": "Terengganu",
    "zone": "TRG03",
    "lat": 5.0751,
    "lng": 102.8214
  },
  {
    "district": "Kemaman",
    "state": "Terengganu",
    "zone": "TRG04",
    "lat": 4.2406,
    "lng": 103.1919
  },
  {
    "district": "Kuala Nerus",
    "state": "Terengganu",
    "zone": "TRG01",
    "lat": 5.5241,
    "lng": 103.0241
  },
  {
    "district": "Kuala Terengganu",
    "state": "Terengganu",
    "zone": "TRG01",
    "lat": 5.2803,
    "lng": 103.082
  },
  {
    "district": "Marang",
    "state": "Terengganu",
    "zone": "TRG01",
    "lat": 5.0587,
    "lng": 103.2161
  },
  {
    "district": "Setiu",
    "state": "Terengganu",
    "zone": "TRG02",
    "lat": 5.4555,
    "lng": 102.7946
  }
];

export function getDistrictsForState(state: string): readonly MalaysiaDistrictEntry[] {
  return MALAYSIA_DISTRICTS.filter((d) => d.state === state);
}
