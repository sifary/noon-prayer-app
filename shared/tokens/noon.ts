// Generated from Noon design tokens; React Native design values.
export const noon = {
  "version": "1.0.0",
  "color": {
    "background": "#0D1010",
    "watch": "#000000",
    "surface": "#151A1A",
    "raised": "#1D2423",
    "border": "#384340",
    "lineSoft": "#26312E",
    "outline": "#74847F",
    "text": "#F4F1E9",
    "muted": "#B3BDB7",
    "subtle": "#8D9B95",
    "gold": "#E8C680",
    "onGold": "#241C0D",
    "emerald": "#10B981",
    "onEmerald": "#06271C",
    "error": "#FFB4AB",
    "warning": "#F3CE8B",
    "focus": "#F7E3B3",
    "track": "#293531",
    "lightBackground": "#F7F5EF",
    "lightSurface": "#FFFFFF",
    "lightRaised": "#EAEDE7",
    "lightBorder": "#CFD6CD",
    "lightOutline": "#68766F",
    "lightText": "#15231E",
    "lightMuted": "#45574F",
    "lightSubtle": "#51645B",
    "lightGold": "#795714",
    "lightEmerald": "#006B4F",
    "lightError": "#A92528"
  },
  "typography": {
    "display": {
      "size": 48,
      "lineHeight": 52,
      "weight": 500
    },
    "countdown": {
      "size": 40,
      "lineHeight": 44,
      "weight": 500
    },
    "title": {
      "size": 24,
      "lineHeight": 30,
      "weight": 600
    },
    "heading": {
      "size": 18,
      "lineHeight": 24,
      "weight": 600
    },
    "body": {
      "size": 16,
      "lineHeight": 24,
      "weight": 400
    },
    "label": {
      "size": 14,
      "lineHeight": 20,
      "weight": 500
    },
    "caption": {
      "size": 12,
      "lineHeight": 16,
      "weight": 500
    },
    "watchCountdown": {
      "size": 36,
      "lineHeight": 40,
      "weight": 500
    },
    "watchTitle": {
      "size": 18,
      "lineHeight": 21,
      "weight": 600
    },
    "watchBody": {
      "size": 14,
      "lineHeight": 17,
      "weight": 500
    },
    "watchCaption": {
      "size": 12,
      "lineHeight": 15,
      "weight": 500
    }
  },
  "font": {
    "ui": "Roboto / system sans-serif",
    "wear": "Roboto Flex / system sans-serif",
    "arabic": "Noto Sans Arabic / system Arabic fallback",
    "numerals": "tabular-nums"
  },
  "space": [
    0,
    4,
    8,
    12,
    16,
    20,
    24,
    32,
    40,
    48,
    64
  ],
  "radius": {
    "small": 8,
    "control": 12,
    "card": 20,
    "hero": 28,
    "pill": 999
  },
  "size": {
    "phoneTouch": 48,
    "watchTouchTargetGoal": 48,
    "icon": 24,
    "iconSmall": 20,
    "watchSafeInsetPercent": 6,
    "watchTestDiametersDp": [
      192,
      225,
      240
    ]
  },
  "motion": {
    "quickMs": 120,
    "standardMs": 220,
    "emphasisMs": 320,
    "launchMinMs": 2200,
    "launchMaxMs": 3500,
    "expressTargetMs": 400
  },
  "haptics": {
    "defaultProfile": "noon_classic",
    "pre": {
      "label": "Pre-prayer",
      "timings": [
        0,
        450,
        140,
        120,
        140,
        120
      ],
      "amplitudes": [
        0,
        220,
        0,
        180,
        0,
        180
      ],
      "durationMs": 970,
      "repeat": -1
    },
    "waktu": {
      "label": "Prayer time (Waktu)",
      "timings": [
        0,
        120,
        140,
        450,
        140,
        120
      ],
      "amplitudes": [
        0,
        190,
        0,
        255,
        0,
        190
      ],
      "durationMs": 970,
      "repeat": -1
    },
    "post": {
      "label": "Post-prayer",
      "timings": [
        0,
        120,
        140,
        120,
        140,
        450
      ],
      "amplitudes": [
        0,
        180,
        0,
        180,
        0,
        230
      ],
      "durationMs": 970,
      "repeat": -1
    }
  },
  "prayerKeys": [
    "imsak",
    "fajr",
    "sunrise",
    "dhuhr",
    "asr",
    "maghrib",
    "isha"
  ],
  "namingPresets": {
    "ms": [
      "Imsak",
      "Subuh",
      "Syuruk",
      "Zohor",
      "Asar",
      "Maghrib",
      "Isyak"
    ],
    "id": [
      "Imsak",
      "Subuh",
      "Terbit",
      "Dzuhur",
      "Ashar",
      "Maghrib",
      "Isya"
    ],
    "en": [
      "Imsak",
      "Fajr",
      "Sunrise",
      "Dhuhr",
      "Asr",
      "Maghrib",
      "Isha"
    ],
    "ar": [
      "إمساك",
      "الفجر",
      "الشروق",
      "الظهر",
      "العصر",
      "المغرب",
      "العشاء"
    ]
  }
} as const;
