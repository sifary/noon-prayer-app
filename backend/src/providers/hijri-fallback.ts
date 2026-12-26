/**
 * Zero-dependency calculated Islamic (Hijri) calendar conversion for providers that
 * do not publish a Hijri date column (e.g., Kemenag/MyQuran v2 and MUIS data.gov.sg).
 *
 * Always paired with `hijriSource: "calculated"` so clients can present it honestly
 * without claiming official moonsighting endorsement.
 */

const umalquraFormatter = (() => {
  try {
    return new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  } catch {
    return null;
  }
})();

/** Pure tabular Islamic calendar fallback (civil epoch) when ICU data is minimal. */
function gregorianToTabularHijriIso(
  year: number,
  month: number,
  day: number
): string {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  const jdn =
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;

  let l = jdn - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  l = l - 10631 * n + 354;
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;
  const hMonth = Math.floor((24 * l) / 709);
  const hDay = l - Math.floor((709 * hMonth) / 24);
  const hYear = 30 * n + j - 30;

  return `${String(hYear).padStart(4, "0")}-${String(hMonth).padStart(
    2,
    "0"
  )}-${String(hDay).padStart(2, "0")}`;
}

export function computeCalculatedHijriIso(gregorianIso: string): string {
  const match = gregorianIso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (umalquraFormatter) {
    try {
      const parts = umalquraFormatter.formatToParts(
        new Date(Date.UTC(year, month - 1, day, 12))
      );
      const hy = parts.find((p) => p.type === "year")?.value.replace(/\D/g, "");
      const hm = parts.find((p) => p.type === "month")?.value.replace(/\D/g, "");
      const hd = parts.find((p) => p.type === "day")?.value.replace(/\D/g, "");
      if (hy && hm && hd && Number(hy) >= 1300 && Number(hy) <= 1600) {
        return `${hy.padStart(4, "0")}-${hm.padStart(2, "0")}-${hd.padStart(
          2,
          "0"
        )}`;
      }
    } catch {
      // Fall through to pure tabular math
    }
  }

  return gregorianToTabularHijriIso(year, month, day);
}
