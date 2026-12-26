import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = fs.existsSync(path.resolve(process.cwd(), "mobile", "package.json"))
  ? process.cwd()
  : path.resolve(process.cwd(), "..");
const MODULE = path.join(REPO_ROOT, "mobile", "modules", "noon-phone-alerts", "android", "src", "main");
const RES = path.join(MODULE, "res");
const ALERTS = path.join(MODULE, "java", "com", "noon", "mobile", "alerts");
const read = (...parts: string[]) => fs.readFileSync(path.join(...parts), "utf8");

describe("Phase 8: the timer follows the phone's light or dark theme", () => {
  for (const design of ["cincin", "sehari"]) {
    it(`collapsed ${design} has no panel and no colours of its own`, () => {
      const xml = read(RES, "layout", `noon_countdown_${design}_collapsed.xml`);
      assert.doesNotMatch(xml, /fitXY|noon_art_bg|android:background/);
      assert.doesNotMatch(xml, /#[0-9A-Fa-f]{6}/, "colours belong in values/ and values-night/");
      assert.match(xml, /android:layout_height="48dp"/);
      assert.match(xml, /@\+id\/noon_art_on_light"\s+style="@style\/NoonArtOnLight"/);
      assert.match(xml, /@\+id\/noon_art_on_dark"\s+style="@style\/NoonArtOnDark"/);
      assert.match(xml, /@\+id\/noon_place_text/);
    });

    it(`expanded ${design} scales its sky evenly`, () => {
      const xml = read(RES, "layout", `noon_countdown_${design}_expanded.xml`);
      assert.doesNotMatch(xml, /fitXY/);
      assert.match(xml, /@drawable\/noon_panel_bg/);
    });
  }

  it("light and dark define the same colours, and show opposite pictures", () => {
    const light = read(RES, "values", "noon_notification.xml");
    const dark = read(RES, "values-night", "noon_notification.xml");
    const colours = (xml: string) => [...xml.matchAll(/<color name="(\w+)"/g)].map((m) => m[1]).sort();
    assert.deepEqual(colours(light), colours(dark));
    const shown = (xml: string, style: string) =>
      xml.match(new RegExp(`name="${style}">\\s*<item name="android:visibility">(\\w+)<`))?.[1];
    assert.deepEqual([shown(light, "NoonArtOnLight"), shown(light, "NoonArtOnDark")], ["visible", "gone"]);
    assert.deepEqual([shown(dark, "NoonArtOnLight"), shown(dark, "NoonArtOnDark")], ["gone", "visible"]);
  });

  it("the pin follows the card", () => {
    assert.doesNotMatch(read(RES, "drawable", "ic_noon_pin.xml"), /#E8C680/i);
  });

  it("no notification code reads or sets a theme", () => {
    for (const file of fs.readdirSync(ALERTS).filter((f) => f.endsWith(".kt"))) {
      assert.doesNotMatch(read(ALERTS, file), /setApplicationNightMode|setDefaultNightMode/, file);
    }
    for (const file of [
      "NoonCountdownNotificationManager.kt",
      "PhonePrayerAlarmScheduler.kt",
      "NoonTimerRenderer.kt",
      "NoonCollapsedArt.kt",
    ]) {
      assert.doesNotMatch(
        read(ALERTS, file),
        /UI_MODE_NIGHT|\buiMode\b/,
        `${file} must not choose light or dark. Android does, through values-night/`
      );
    }
  });
});
