# Google Play Personal Account Closed-Testing Playbook (12 Testers / 14 Days)

Personal Google Play developer accounts created after November 2023 must run a **Closed Test** with at least **12 testers opted in continuously for 14 days** before unlocking Production Access.

---

## 1. Pre-Upload Checklist (Day 0)
- [ ] Run `node .agents/skills/prepare-play-release/scripts/audit_play_release.mjs` — confirm **ALL CHECKS PASS**.
- [ ] Host `docs/legal/privacy-policy.html` via GitHub Pages (**Repo Settings → Pages → Deploy from branch `main` → `/docs`**) and verify the HTTPS URL loads cleanly.
- [ ] Generate ONE shared Upload Keystore outside Git and configure both Expo EAS (`mobile/eas.json`) and `infra/keystore.properties` (`wear-os/`).
- [ ] Build signed `.aab` bundles:
  - Phone (`com.noon.prayer`, `versionCode 100200`, `targetSdk 36`)
  - Wear OS (`com.noon.prayer`, `versionCode 200200`, `targetSdk 35`)
- [ ] Enable **Wear OS** form factor in Play Console (**Setup → Advanced settings → Form factors → Add Wear OS**).
- [ ] *(Android 14+ Phone `shortService` declaration)* If Play Console **App Content → Foreground service permissions** asks about `shortService`, paste:
  > *"Noon uses a short-lived `shortService` foreground service (< 2.4 seconds) triggered strictly by user-configured `SCHEDULE_EXACT_ALARM` prayer alerts so Android 13–16 delivers Noon's custom silent tactile vibration reliably while the device is locked, then immediately detaches the reminder banner and stops itself."*
- [ ] Upload all graphics from `release/play-store/assets/` (`app-icon-512.png`, `feature-graphic-1024x500.png`, 4 `phone/*.png`, 3 `wear-os/*.png`) and paste `en-US` / `ms-MY` / `id` / `ar` copy from `release/play-store/store-listing.md`.
- [ ] Complete Data Safety, App Content, and Content Rating using `release/play-store/data-safety-answers.md`.
- [ ] Upload BOTH `.aab` bundles (`100200` Phone + `200200` Wear OS) to your **Closed Testing** track and submit for review.

---

## 2. Recruiting 15–18 Testers (Buffer Strategy)
Always recruit **15–18 testers** (not just 12) so 3–6 accidental opt-outs or inactive accounts never reset your 14-day clock:
1. **Create a single Google Group** (e.g., `noon-testers@googlegroups.com`) or a clean Play Console email list with testers' exact Google Play Store Gmail addresses.
2. **Aim for device diversity:**
   - At least **3–4 testers with Wear OS watches** (Pixel Watch, Galaxy Watch 4/5/6/7, OnePlus Watch 2/3) to verify Tiles, Complications, and 970 ms wrist haptics.
   - Testers across Malaysia (`PNG01`, `WLY01`, `SGR01`, `JHR02`), Indonesia (`1301`), and at least one non-MY/ID timezone to verify AlAdhan & DST behavior.
3. **Wait for Play Console Closed Test review approval** (typically 1–3 days), then send out the **Join on the web** opt-in link.

---

## 3. Tester Invitation & Feedback Prompt Template

Send this message once the closed test link is active:

> **Subject:** Help test Noon (ن) — Quiet Prayer Times for Android & Wear OS (14-day beta)
>
> Assalamualaikum / Hi! Thanks for helping test **Noon (ن)** ahead of Google Play launch.
>
> **How to join (takes 2 minutes):**
> 1. Open this opt-in link using the Gmail account logged into Google Play: `<PASTE_PLAY_CONSOLE_OPT_IN_URL>`
> 2. Tap **"Become a tester"**, then tap **"Download it on Google Play"**.
> 3. **Keep Noon installed for at least 14 consecutive days** (please don't opt out early — Google counts continuous opted-in testers!).
> 4. *(Wear OS watch owners)* Open the Play Store directly on your watch → **Apps on your phone** → install **Noon**, then add the **Next Prayer** and **Today's Schedule** Tiles plus a Watch Face Complication.
>
> **Quick things to try & reply with feedback on:**
> - Does your detected prayer zone (`PNG01` / `WLY01` / city) match your official local timetable?
> - Tap any prayer row on **Schedule** to adjust Pre/Waktu/Post offsets and try setting a 0m or 1m offset to see the 60-second collision notice.
> - On **Alerts**, tap **Preview** (and **Feel on Watch** if you have Wear OS) — can you tell the three 970 ms patterns apart by feel?
> - Did anything clip, look hard to read, or behave unexpectedly in Dark/Light mode or offline?
>
> Reply here (or email `faaiz@outlook.my`) with your phone/watch model and any notes!

---

## 4. Tracking the 14-Day Window (Days 1–14)
- **Day 1–2:** Verify Play Console dashboard shows **`>= 12` testers opted in** (ideally 15+) before counting Day 1.
- **Day 5:** Send a friendly check-in asking testers to try offline mode (Airplane mode) and per-prayer alert offsets.
- **Day 7–9:** Ship at least **one meaningful beta update** (`versionCode 100101` / `200101`) addressing real tester feedback (Google Play Production Access reviewers specifically look for genuine iteration during closed testing!).
- **Day 14+:** Once Play Console displays *"12 testers have been opted-in for 14 days continuously"*, click **Apply for production**.

---

## 5. Production Access Questionnaire — Answer Guide

Be concrete, factual, and tie every answer to real actions taken during your 14-day test:

### Part 1: About your closed test
1. **How easy was it to recruit testers?**
   - Answer honestly (e.g., *"Moderate — recruited 16 Android and Wear OS users across Malaysia and Indonesia from personal networks and developer communities."*).
2. **Describe tester engagement during your closed test:**
   - Mention concrete actions: testers installed the app across multiple Android 13–16 phones and Wear OS 4/5 watches, verified JAKIM/Kemenag prayer zone detection, added both Wear OS Tiles and Watch Face Complications, tested the 3 distinct 970 ms haptic waveforms, and tested offline 30-day cache continuity.
3. **Summarize the feedback you received and how you collected it:**
   - Cite real channels (email / group thread / Play Console feedback) and specific observations (e.g., readability on smaller 192dp round watch faces, Exact Alarm permission education on Android 14/15, preferred Malaysian vs English prayer labels, and night-sky Hero card contrast).

### Part 2: About your app / production readiness
1. **Who is the intended audience?**
   - Android smartphone and Wear OS smartwatch users (primarily in Malaysia, Indonesia, Singapore, and worldwide) seeking an ad-free, offline-first Islamic prayer timetable with discreet wrist haptics.
2. **How does your app provide value?**
   - Pairs verified regional authorities (JAKIM 60 zones, Kemenag RI) with a 30-day offline cache, native Wear OS ProtoLayout Tiles & Complications, zero watch GPS battery drain, and three distinguishable 970 ms haptic signatures.
3. **What changes did you make based on closed testing?**
   - List real fixes shipped in your closed-test updates (for example: Wear OS 5 API 35 library updates for `reduce_motion`/`clockwork_sysui_package`, automatic 4-row Tile fallback on compact screens and large font scales, inline Exact Alarm permission prompt on Wear OS, and Bahasa Melayu JAKIM date normalization).
4. **How did you decide your app is ready for production?**
   - Cite your verification gates: automated `audit_play_release.mjs` pre-flight pass, 36 automated unit tests passing across backend/Wear OS/mobile, zero crash reports in Play Console Android Vitals during the 14-day closed test, and confirmed end-to-end Wear OS Tile/Complication/haptic behavior.
