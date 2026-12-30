# Noon 2.1.0 — Live 12-Place Prayer-Time Accuracy Comparison

- **Verified on:** 2026-12-30T01:30:30.462Z against live Cloud Run service `https://noon-api-287050615413.us-central1.run.app` (revision `noon-api-00005-f5j`, post-`A16` fix)
- **Upstream ground truth:** Official JAKIM e-Solat (`POST period=duration`), official Kemenag RI (`api.myquran.com/v2`), official MUIS (`data.gov.sg` 2026 & 2027 datasets)
- **Dates checked:** Today (`2026-12-30`), +7 days (`2027-01-06`), expected 1 Ramadan 1448 H (`2027-02-08`), expected 1 Syawal / Raya 1448 H (`2027-03-10`)
- **Result:** **48 / 48 exact matches (0 minute differences across all 336 prayer slots — 12 places × 4 dates × 7 slots)**
- **Singapore note:** Because Noon fetches official MUIS `data.gov.sg` 2026 & 2027 timetables directly (`source: official_authority`), Singapore matches MUIS to the exact minute across all 4 dates (**0 differences**; Imsak is derived as Subuh − 10 min).
- **Bug caught & fixed during this check (`A16`, High):** The initial run found `SGR01` (Shah Alam) and `SBH07` (Kota Kinabalu) returning HTTP 503 for 2027 months when `waktusolat.app` returned 404 because primary e-Solat used `period=month`. Fixed in `332a526` (`POST period=duration`) and deployed to Cloud Run `noon-api-00005-f5j`, raising live accuracy from 42/48 to **48/48**.

## Zone Detection Verification (12 / 12 Places)

| Place | Coordinates | Detected Zone | Authority | Timezone | Confidence |
| --- | --- | --- | --- | --- | --- |
| George Town | `5.4141, 100.3288` | `PNG01` (Seluruh Negeri Pulau Pinang) | `jakim` | `Asia/Kuala_Lumpur` | `high` |
| Changlun | `6.433, 100.4275` | `KDH01` (Kota Setar, Kubang Pasu, Pokok Sena (Daerah Kecil)) | `jakim` | `Asia/Kuala_Lumpur` | `high` |
| Ipoh | `4.5975, 101.0901` | `PRK02` (Kuala Kangsar, Sg. Siput, Ipoh, Batu Gajah, Kampar) | `jakim` | `Asia/Kuala_Lumpur` | `high` |
| Shah Alam | `3.0738, 101.5183` | `SGR01` (Gombak, Petaling, Sepang, Hulu Langat, Hulu Selangor, Shah Alam) | `jakim` | `Asia/Kuala_Lumpur` | `high` |
| Kuala Lumpur | `3.139, 101.6869` | `WLY01` (Kuala Lumpur, Putrajaya) | `jakim` | `Asia/Kuala_Lumpur` | `high` |
| Nilai | `2.815, 101.7972` | `NGS03` (Port Dickson, Seremban) | `jakim` | `Asia/Kuala_Lumpur` | `high` |
| Johor Bahru (JB) | `1.4655, 103.7578` | `JHR02` (Johor Bahru, Kota Tinggi, Mersing, Kulai) | `jakim` | `Asia/Kuala_Lumpur` | `high` |
| Kota Bharu | `6.1254, 102.2381` | `KTN01` (Bachok, Kota Bharu, Machang, Pasir Mas, Pasir Puteh, Tanah Merah, Tumpat, Kuala Krai, Mukim Chiku) | `jakim` | `Asia/Kuala_Lumpur` | `high` |
| Kota Kinabalu | `5.9804, 116.0735` | `SBH07` (Kota Kinabalu, Ranau, Kota Belud, Tuaran, Penampang, Papar, Putatan, Bahagian Pantai Barat) | `jakim` | `Asia/Kuala_Lumpur` | `high` |
| Kuching | `1.5533, 110.3592` | `SWK08` (Kuching, Bau, Lundu, Sematan) | `jakim` | `Asia/Kuala_Lumpur` | `high` |
| Denpasar | `-8.6705, 115.2126` | `1709` (Kota Denpasar) | `kemenag` | `Asia/Makassar` | `high` |
| Singapore | `1.3521, 103.8198` | `SG` (Singapore) | `muis` | `Asia/Singapore` | `high` |

*Note on Nilai: Nilai sits in Seremban district (`NGS03` — Rembau, Seremban, Port Dickson — per official JAKIM e-Solat zone table).*

## Minute-by-Minute Prayer Time Comparison (48 Rows · 336 Slots)

| Place | Zone | Date | Milestone | Imsak | Subuh/Fajr | Syuruk | Zohor | Asar | Maghrib | Isyak | Upstream | Diff |
| --- | --- | --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | --- | --- |
| George Town | `PNG01` | 2026-12-30 | Today | 06:03 | 06:13 | 07:25 | 13:23 | 16:45 | 19:17 | 20:32 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| George Town | `PNG01` | 2027-01-06 | 1 week ahead | 06:06 | 06:16 | 07:28 | 13:26 | 16:49 | 19:20 | 20:35 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| George Town | `PNG01` | 2027-02-08 | 1 Ramadan 1448 (exp.) | 06:15 | 06:25 | 07:34 | 13:35 | 16:56 | 19:32 | 20:43 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| George Town | `PNG01` | 2027-03-10 | 1 Syawal / Raya 1448 (exp.) | 06:09 | 06:19 | 07:26 | 13:31 | 16:44 | 19:32 | 20:41 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Changlun | `KDH01` | 2026-12-30 | Today | 06:05 | 06:15 | 07:26 | 13:23 | 16:44 | 19:15 | 20:30 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Changlun | `KDH01` | 2027-01-06 | 1 week ahead | 06:08 | 06:18 | 07:29 | 13:27 | 16:48 | 19:19 | 20:33 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Changlun | `KDH01` | 2027-02-08 | 1 Ramadan 1448 (exp.) | 06:16 | 06:26 | 07:34 | 13:35 | 16:55 | 19:31 | 20:42 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Changlun | `KDH01` | 2027-03-10 | 1 Syawal / Raya 1448 (exp.) | 06:09 | 06:19 | 07:26 | 13:31 | 16:45 | 19:32 | 20:41 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Ipoh | `PRK02` | 2026-12-30 | Today | 05:59 | 06:09 | 07:20 | 13:21 | 16:44 | 19:16 | 20:31 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Ipoh | `PRK02` | 2027-01-06 | 1 week ahead | 06:03 | 06:13 | 07:23 | 13:24 | 16:47 | 19:19 | 20:34 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Ipoh | `PRK02` | 2027-02-08 | 1 Ramadan 1448 (exp.) | 06:12 | 06:22 | 07:29 | 13:33 | 16:53 | 19:30 | 20:42 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Ipoh | `PRK02` | 2027-03-10 | 1 Syawal / Raya 1448 (exp.) | 06:07 | 06:17 | 07:22 | 13:29 | 16:41 | 19:30 | 20:39 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Shah Alam | `SGR01` | 2026-12-30 | Today | 05:55 | 06:05 | 07:16 | 13:18 | 16:41 | 19:16 | 20:30 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Shah Alam | `SGR01` | 2027-01-06 | 1 week ahead | 05:58 | 06:08 | 07:20 | 13:22 | 16:44 | 19:18 | 20:33 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Shah Alam | `SGR01` | 2027-02-08 | 1 Ramadan 1448 (exp.) | 06:08 | 06:18 | 07:27 | 13:30 | 16:51 | 19:29 | 20:40 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Shah Alam | `SGR01` | 2027-03-10 | 1 Syawal / Raya 1448 (exp.) | 06:03 | 06:13 | 07:20 | 13:27 | 16:38 | 19:28 | 20:37 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kuala Lumpur | `WLY01` | 2026-12-30 | Today | 05:55 | 06:05 | 07:17 | 13:18 | 16:41 | 19:16 | 20:30 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kuala Lumpur | `WLY01` | 2027-01-06 | 1 week ahead | 05:57 | 06:07 | 07:19 | 13:21 | 16:44 | 19:19 | 20:33 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kuala Lumpur | `WLY01` | 2027-02-08 | 1 Ramadan 1448 (exp.) | 06:07 | 06:17 | 07:26 | 13:30 | 16:50 | 19:29 | 20:40 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kuala Lumpur | `WLY01` | 2027-03-10 | 1 Syawal / Raya 1448 (exp.) | 06:03 | 06:13 | 07:21 | 13:26 | 16:37 | 19:28 | 20:36 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Nilai | `NGS03` | 2026-12-30 | Today | 05:52 | 06:02 | 07:14 | 13:17 | 16:41 | 19:15 | 20:30 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Nilai | `NGS03` | 2027-01-06 | 1 week ahead | 05:56 | 06:06 | 07:17 | 13:20 | 16:44 | 19:19 | 20:33 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Nilai | `NGS03` | 2027-02-08 | 1 Ramadan 1448 (exp.) | 06:06 | 06:16 | 07:25 | 13:29 | 16:49 | 19:28 | 20:40 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Nilai | `NGS03` | 2027-03-10 | 1 Syawal / Raya 1448 (exp.) | 06:03 | 06:13 | 07:19 | 13:25 | 16:35 | 19:27 | 20:35 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Johor Bahru (JB) | `JHR02` | 2026-12-30 | Today | 05:43 | 05:53 | 07:07 | 13:10 | 16:34 | 19:10 | 20:24 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Johor Bahru (JB) | `JHR02` | 2027-01-06 | 1 week ahead | 05:47 | 05:57 | 07:10 | 13:13 | 16:37 | 19:13 | 20:27 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Johor Bahru (JB) | `JHR02` | 2027-02-08 | 1 Ramadan 1448 (exp.) | 05:58 | 06:08 | 07:18 | 13:22 | 16:42 | 19:22 | 20:33 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Johor Bahru (JB) | `JHR02` | 2027-03-10 | 1 Syawal / Raya 1448 (exp.) | 05:55 | 06:05 | 07:13 | 13:18 | 16:27 | 19:20 | 20:28 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kota Bharu | `KTN01` | 2026-12-30 | Today | 05:57 | 06:07 | 07:21 | 13:16 | 16:37 | 19:08 | 20:19 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kota Bharu | `KTN01` | 2027-01-06 | 1 week ahead | 06:00 | 06:10 | 07:24 | 13:19 | 16:40 | 19:12 | 20:22 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kota Bharu | `KTN01` | 2027-02-08 | 1 Ramadan 1448 (exp.) | 06:08 | 06:18 | 07:29 | 13:28 | 16:48 | 19:24 | 20:31 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kota Bharu | `KTN01` | 2027-03-10 | 1 Syawal / Raya 1448 (exp.) | 06:02 | 06:12 | 07:20 | 13:24 | 16:38 | 19:25 | 20:30 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kota Kinabalu | `SBH07` | 2026-12-30 | Today | 05:01 | 05:11 | 06:24 | 12:20 | 15:41 | 18:13 | 19:28 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kota Kinabalu | `SBH07` | 2027-01-06 | 1 week ahead | 05:04 | 05:14 | 06:27 | 12:23 | 15:45 | 18:16 | 19:31 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kota Kinabalu | `SBH07` | 2027-02-08 | 1 Ramadan 1448 (exp.) | 05:12 | 05:22 | 06:33 | 12:32 | 15:52 | 18:28 | 19:39 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kota Kinabalu | `SBH07` | 2027-03-10 | 1 Syawal / Raya 1448 (exp.) | 05:06 | 05:16 | 06:25 | 12:28 | 15:42 | 18:29 | 19:38 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kuching | `SWK08` | 2026-12-30 | Today | 05:18 | 05:28 | 06:42 | 12:45 | 16:09 | 18:44 | 19:59 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kuching | `SWK08` | 2027-01-06 | 1 week ahead | 05:22 | 05:32 | 06:45 | 12:48 | 16:12 | 18:48 | 20:02 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kuching | `SWK08` | 2027-02-08 | 1 Ramadan 1448 (exp.) | 05:33 | 05:43 | 06:53 | 12:57 | 16:17 | 18:57 | 20:08 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Kuching | `SWK08` | 2027-03-10 | 1 Syawal / Raya 1448 (exp.) | 05:30 | 05:40 | 06:48 | 12:53 | 16:02 | 18:55 | 20:03 | JAKIM e-Solat (period=duration) | **0 min (Exact)** |
| Denpasar | `1709` | 2026-12-30 | Today | 04:29 | 04:39 | 05:59 | 12:25 | 15:51 | 18:43 | 20:00 | Kemenag / MyQuran v2 | **0 min (Exact)** |
| Denpasar | `1709` | 2027-01-06 | 1 week ahead | 04:33 | 04:43 | 06:03 | 12:28 | 15:53 | 18:46 | 20:02 | Kemenag / MyQuran v2 | **0 min (Exact)** |
| Denpasar | `1709` | 2027-02-08 | 1 Ramadan 1448 (exp.) | 04:51 | 05:01 | 06:17 | 12:37 | 15:51 | 18:49 | 20:01 | Kemenag / MyQuran v2 | **0 min (Exact)** |
| Denpasar | `1709` | 2027-03-10 | 1 Syawal / Raya 1448 (exp.) | 04:58 | 05:08 | 06:20 | 12:33 | 15:41 | 18:39 | 19:48 | Kemenag / MyQuran v2 | **0 min (Exact)** |
| Singapore | `SG` | 2026-12-30 | Today | 05:33 | 05:43 | 07:07 | 13:09 | 16:33 | 19:10 | 20:24 | MUIS data.gov.sg (2026) | **0 min (Exact)** |
| Singapore | `SG` | 2027-01-06 | 1 week ahead | 05:37 | 05:47 | 07:10 | 13:12 | 16:36 | 19:13 | 20:27 | MUIS data.gov.sg (2027) | **0 min (Exact)** |
| Singapore | `SG` | 2027-02-08 | 1 Ramadan 1448 (exp.) | 05:48 | 05:58 | 07:17 | 13:20 | 16:40 | 19:23 | 20:33 | MUIS data.gov.sg (2027) | **0 min (Exact)** |
| Singapore | `SG` | 2027-03-10 | 1 Syawal / Raya 1448 (exp.) | 05:46 | 05:56 | 07:12 | 13:16 | 16:24 | 19:18 | 20:27 | MUIS data.gov.sg (2027) | **0 min (Exact)** |
