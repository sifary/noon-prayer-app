# Google Play Release, Closed-Testing & Rollback Playbook — Noon `2.1.0`

Official references checked:
- [Google Play Console — Prepare and roll out a release / review times](https://support.google.com/googleplay/android-developer/answer/9859348)
- [Google Play Console — Release app updates with staged rollouts & halt rollout](https://support.google.com/googleplay/android-developer/answer/6346149)

Personal Google Play developer accounts created after November 2023 must run a **Closed Test** with at least **12 testers opted in continuously for 14 days** before unlocking Production Access.

**Critical rule for a first public launch:** Google Play **does not allow staged rollouts (percentage rollouts) on an app's very first Production release** — everyone receives it at 100% at once. Therefore, validate the **exact `2.1.0` bundles** (`102100` Phone + `202100` Wear OS) in your Closed Test track first, and **promote those exact bundles** to Production with zero rebuild in between.

---

## 1. Pre-Upload Checklist (One Command)
- [ ] Run the single release command from repo root:
  ```bash
  node scripts/release-noon.mjs
  ```
  Confirm:
  - Typechecks & all automated tests pass (`82` mobile + `33` backend + `24` Wear OS = `139` unit tests).
  - Reflection guard confirms all 30 Ramadan reflections have `needsReview: false`.
  - Play compliance audit (`audit_play_release.mjs`) passes **ALL 38 CHECKS**.
  - Signed Phone `.aab` (`com.noon.prayer`, `2.1.0`, `versionCode 102100`, `targetSdk 36`) and Wear OS `.aab` (`com.noon.prayer`, `2.1.0`, `versionCode 202100`, `targetSdk 35`) share the **exact same upload certificate SHA-256 fingerprint**.
  - Outputs copied to `release/bundles/noon-phone-v2.1.0-102100-release.aab` and `release/bundles/noon-wear-v2.1.0-202100-release.aab` (plus installable release `.apk` test builds).
- [ ] Verify `docs/legal/privacy-policy.html` is live on GitHub Pages (`https://sifary.github.io/noon-prayer-app/legal/privacy-policy.html`) with the updated December 30, 2026 text.
- [ ] Enable **Wear OS** form factor in Play Console (**Setup → Advanced settings → Form factors → Add Wear OS**).
- [ ] *(Android 14+ Phone `shortService` declaration)* If Play Console **App Content → Foreground service permissions** asks about `shortService`, paste:
  > *"Noon uses a short-lived `shortService` foreground service (< 2.4 seconds) triggered strictly by user-configured `SCHEDULE_EXACT_ALARM` prayer alerts so Android 13–16 delivers Noon's custom silent tactile vibration reliably while the device is locked, then immediately posts the calm prayer notice and stops itself."*
- [ ] Upload store graphics from `release/play-store/assets/`, paste 4-language store copy from `release/play-store/store-listing.md`, and paste 3-line release notes from `release/play-store/release-notes.md`.
- [ ] Update Data Safety & App Content using `release/play-store/data-safety-answers.md` (including offline Malaysia district lookup, Wear OS approximate foreground location & watch internet refresh, and Google Play In-App Updates).
- [ ] Upload BOTH `.aab` bundles (`102100` Phone + `202100` Wear OS) to your **Closed Testing** track. Remember: Google Play reviews can take **7 days or longer** (editing a pending submission restarts the queue).

---

## 2. Recruiting 15–18 Testers (Buffer Strategy)
Always recruit **15–18 testers** (not just 12) so accidental opt-outs never reset your 14-day clock:
1. Create a single Google Group or Play Console email list with testers' Google Play Store Gmail addresses.
2. Aim for device diversity:
   - At least **3–4 Wear OS watch owners** (Pixel Watch, Galaxy Watch 4/5/6/7) to verify Tiles, timeline Complications, watch-owned mute, standalone refresh, and 7 wrist vibration styles.
   - Testers across Malaysia, Indonesia (WIB/WITA/WIT), Singapore, and one global timezone.
   - At least **5 non-developer everyday testers** (including older family members / smaller screens) for the Phase 9 five-person test.

---

## 3. Tester Invitation & Check Prompt
- Confirm detected location & prayer times match official local schedules (JAKIM / Kemenag / MUIS).
- Check the collapsed & expanded notification timer in both Light and Dark phone themes (`Cincin` and `Sehari`).
- Try **Semak Noon**, Home Screen widgets (`Sehari` & `Cincin`), Qibla (Compass, Map, Sun/Shadow/Moon), and per-prayer vibration previews.
- Report any clipped text, missed vibration, or confusing copy to `faaiz@outlook.my`.

---

## 4. Tracking the 14-Day Window & Promoting Exact Bundles
- Confirm Play Console shows **`>= 12` testers opted in continuously for 14 days** before applying for Production Access.
- Once Production Access is granted and your closed-test verification (including 1-day phone & watch battery and the 5-person test) passes, open **Closed testing → Promote release → Production** so the **exact tested `2.1.0` bundles (`102100` / `202100`)** go live without rebuilding.

---

## 5. Production Access Questionnaire Summary
- **Audience:** General Android phone and Wear OS users in Malaysia, Indonesia, Singapore, and worldwide seeking an ad-free, offline-first prayer timetable with quiet tactile vibrations and a clear notification timer.
- **Verification:** `139` automated unit tests (`mobile`, `backend`, `wear-os`), `38/38` automated Play compliance checks, 12-place live prayer-time verification against JAKIM e-Solat / Kemenag / MUIS (`release/play-store/accuracy-comparison-2.1.0.md`), full line-by-line bug audit (`release/play-store/bugs-audit-2.1.0.md`), and real-device + closed-test verification.

---

## 6. How to Halt or Respond If Something Is Wrong After Launch

### Case A — Bug Found During a Staged Update Rollout (Post-2.1.0 Future Releases)
1. Open **Google Play Console → Test and release → Production → Releases**.
2. On the active rollout, select **Manage rollout → Halt rollout → Confirm**.
3. **What this does:** Immediately stops the update from reaching new users.
4. **What it does NOT do:** Users who already installed the version stay on it until you ship a fixed build with a **higher `versionCode`**.

### Case B — Critical Bug Found After the 100% Initial Public Launch of `2.1.0`
Because Google Play's first Production launch is 100% (no staged rollout toggle):
1. **Fix fast & ship a hotfix (`2.1.1` / `102101` & `202101`):**
   - Branch/fix with TDD test, bump `version` to `2.1.1` and `versionCode` to `102101` (Phone) / `202101` (Wear OS) — or only the affected form factor's monotonic code.
   - Run `node scripts/release-noon.mjs` and upload the signed hotfix bundle immediately (if you want safety on the hotfix, roll it out staged at `10% → 50% → 100%` — staged rollouts ARE available on updates after the initial release!).
2. **Stop new installs in an extreme emergency (broken times / crash loop):**
   - Open **Play Console → Setup → Advanced settings → App availability → Unpublish → Save changes** to halt all new installs immediately while the hotfix clears review (existing users keep the app and can receive your hotfix once republished).
3. **Server-side emergency rollback (`< 30 seconds`, zero Play Store wait):**
   - If a backend timetable or `/v1/season-config.json` change is wrong, roll back Cloud Run traffic immediately to the previous healthy revision:
     ```bash
     gcloud run revisions list --service=noon-api --project=noon-prayer-app --region=us-central1
     gcloud run services update-traffic noon-api --project=noon-prayer-app --region=us-central1 --to-revisions=<PREVIOUS_GOOD_REVISION>=100
     ```
   - All existing `1.6.0` and `2.1.0` installs continue working on their 30-day offline caches during any backend switch.
