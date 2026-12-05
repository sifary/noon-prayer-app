/**
 * Noon (نٓ) v1.1.0 Canonical Brand Vector Geometry & Morph Engine.
 *
 * Derived directly from the read-only design studio specifications in
 * `brand_style_guide/upcoming design system/`:
 * - Classic Qalam `نٓ` emblem (`noon_vector_logo_brand_identity_studio.html`)
 * - Calligraphic Mountain Horizon & Zenith Nuqta (`noon_calligraphic_mountain_zenith_sun_studio.html`)
 * - 3-part Logo ↔ Quranic Manuscript Naskh morph (`noon_logo_to_quranic_verse_morph_studio.html`)
 */

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export const NOON_LOGO_VIEWBOX = "0 0 512 512";

export const NOON_LOGO_COLORS = {
  obsidianBgCenter: "#1A1C16",
  obsidianBgEdge: "#0E100D",
  goldLight: "#F2DA9C",
  goldMid: "#E6C67E",
  goldDeep: "#C8A152",
  goldFlat: "#E8CA86",
  nightBgTop: "#101422",
  nightBgBottom: "#07090F",
  nightInkStart: "#F2F6FF",
  nightInkMid: "#CBD8F2",
  nightInkEnd: "#7B8EB8",
  nightMoonCore: "#F8FBFF",
} as const;

/**
 * Exact Classic Qalam 3-part calligraphic `نٓ` mark in 512x512 viewBox.
 * Never stretch, drop-shadow, or mirror horizontally in RTL layouts.
 */
export const NOON_LOGO_PATHS = {
  /** Sweeping Maddah wave crest (ٓ) with oblique qalam right cut */
  maddah:
    "M 126 136 C 162 152, 204 154, 244 130 C 286 105, 340 99, 383 134 C 386 137, 385 144, 379 149 C 376 152, 372 152, 368 150 C 334 133, 294 137, 256 159 C 212 185, 158 177, 126 136 Z",
  /** Tilted calligraphic diamond Nuqta (dot) optically centered in bowl throat */
  nuqta:
    "M 244.2 225.0 Q 253.4 224.6 258.5 231.2 L 281.7 254.0 Q 285.9 262.7 279.7 268.2 L 253.8 291.0 Q 244.6 291.4 239.5 284.8 L 216.3 262.0 Q 212.1 253.3 218.3 247.8 Z",
  /** Deep asymmetrical calligraphic crescent bowl (ن) with taller right cusp */
  bowl:
    "M 124 248 C 116 336, 174 406, 252 406 C 336 406, 396 336, 386 220 C 368 302, 318 354, 250 354 C 184 354, 138 310, 124 248 Z",
} as const;

type CubicSeg = readonly [Point2D, Point2D, Point2D, Point2D];

function evalCubic(p0: Point2D, c1: Point2D, c2: Point2D, p3: Point2D, t: number): Point2D {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * c1.x + 3 * mt * t2 * c2.x + t2 * t * p3.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * c1.y + 3 * mt * t2 * c2.y + t2 * t * p3.y,
  };
}

function toNorm(x: number, y: number): Point2D {
  return { x: (x - 256) / 256, y: (y - 256) / 256 };
}

function normSegs(segs: readonly (readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]])[]): CubicSeg[] {
  return segs.map(([p0, c1, c2, p3]) => [
    toNorm(p0[0], p0[1]),
    toNorm(c1[0], c1[1]),
    toNorm(c2[0], c2[1]),
    toNorm(p3[0], p3[1]),
  ]);
}

function sampleBezierChain(segments: readonly CubicSeg[], count: number): Point2D[] {
  const densePerSeg = 32;
  const raw: Point2D[] = [];
  for (let s = 0; s < segments.length; s += 1) {
    const [p0, c1, c2, p3] = segments[s]!;
    for (let i = 0; i < densePerSeg; i += 1) {
      if (s > 0 && i === 0) continue;
      raw.push(evalCubic(p0, c1, c2, p3, i / densePerSeg));
    }
  }
  raw.push(segments[segments.length - 1]![3]);

  const cum = [0];
  for (let i = 1; i < raw.length; i += 1) {
    cum.push(cum[i - 1]! + Math.hypot(raw[i]!.x - raw[i - 1]!.x, raw[i]!.y - raw[i - 1]!.y));
  }
  const total = cum[cum.length - 1] || 1;

  const out: Point2D[] = [];
  let idx = 0;
  for (let k = 0; k < count; k += 1) {
    const target = (k / count) * total;
    while (idx < cum.length - 2 && cum[idx + 1]! < target) idx += 1;
    const segLen = cum[idx + 1]! - cum[idx]! || 1e-6;
    const u = (target - cum[idx]!) / segLen;
    out.push({
      x: raw[idx]!.x + (raw[idx + 1]!.x - raw[idx]!.x) * u,
      y: raw[idx]!.y + (raw[idx + 1]!.y - raw[idx]!.y) * u,
    });
  }
  return out;
}

function sampleDiamondContour(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rotDeg: number,
  roundness: number,
  count: number
): Point2D[] {
  const rad = (rotDeg * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);
  const rawPts = [
    { x: 0, y: -ry },
    { x: rx, y: 0 },
    { x: 0, y: ry },
    { x: -rx, y: 0 },
  ].map((p) => toNorm(cx + p.x * cosR - p.y * sinR, cy + p.x * sinR + p.y * cosR));

  const r = Math.max(0.04, Math.min(0.32, roundness));
  const cornerPairs = rawPts.map((curr, i) => {
    const prev = rawPts[(i + 3) % 4]!;
    const next = rawPts[(i + 1) % 4]!;
    return {
      curr,
      pIn: { x: curr.x + (prev.x - curr.x) * r, y: curr.y + (prev.y - curr.y) * r },
      pOut: { x: curr.x + (next.x - curr.x) * r, y: curr.y + (next.y - curr.y) * r },
    };
  });

  const segs: CubicSeg[] = [];
  for (let i = 0; i < 4; i += 1) {
    const { curr, pIn, pOut } = cornerPairs[i]!;
    const nextIn = cornerPairs[(i + 1) % 4]!.pIn;
    const qc1 = { x: pIn.x + (2 / 3) * (curr.x - pIn.x), y: pIn.y + (2 / 3) * (curr.y - pIn.y) };
    const qc2 = { x: pOut.x + (2 / 3) * (curr.x - pOut.x), y: pOut.y + (2 / 3) * (curr.y - pOut.y) };
    segs.push([pIn, qc1, qc2, pOut]);
    const lc1 = { x: pOut.x + (nextIn.x - pOut.x) / 3, y: pOut.y + (nextIn.y - pOut.y) / 3 };
    const lc2 = {
      x: pOut.x + ((nextIn.x - pOut.x) * 2) / 3,
      y: pOut.y + ((nextIn.y - pOut.y) * 2) / 3,
    };
    segs.push([pOut, lc1, lc2, nextIn]);
  }
  return sampleBezierChain(segs, count);
}

export interface LogoMorphContours {
  readonly logoBowl: readonly Point2D[];
  readonly quranBowl: readonly Point2D[];
  readonly logoDot: readonly Point2D[];
  readonly quranDot: readonly Point2D[];
  readonly logoMaddah: readonly Point2D[];
  readonly quranMaddah: readonly Point2D[];
}

let cachedMorphContours: LogoMorphContours | null = null;

/**
 * Returns matched closed normalized [-1, +1] contour vertex arrays for
 * 60fps morphing between the Classic Qalam `نٓ` emblem and Quranic Naskh `نٓ`.
 */
export function getLogoMorphContours(): LogoMorphContours {
  if (cachedMorphContours) return cachedMorphContours;

  const bowlHalf = 36; // 72 vertices
  const dotVerts = 32;
  const maddahHalf = 28; // 56 vertices

  const logoBowl = [
    ...sampleBezierChain(
      normSegs([
        [[386, 220], [396, 336], [336, 406], [252, 406]],
        [[252, 406], [174, 406], [116, 336], [124, 248]],
      ]),
      bowlHalf
    ),
    ...sampleBezierChain(
      normSegs([
        [[124, 248], [138, 310], [184, 354], [250, 354]],
        [[250, 354], [318, 354], [368, 302], [386, 220]],
      ]),
      bowlHalf
    ),
  ];

  const quranBowl = [
    ...sampleBezierChain(
      normSegs([
        [[374, 208], [392, 318], [334, 392], [254, 392]],
        [[254, 392], [172, 392], [124, 326], [138, 232]],
      ]),
      bowlHalf
    ),
    ...sampleBezierChain(
      normSegs([
        [[138, 232], [148, 298], [192, 344], [254, 344]],
        [[254, 344], [316, 344], [358, 294], [374, 208]],
      ]),
      bowlHalf
    ),
  ];

  const logoDot = sampleDiamondContour(249, 258, 37 * 0.98, 37 * 0.91, 7.5, 0.17, dotVerts);
  const quranDot = sampleDiamondContour(256, 250, 30.5, 28.5, 8.5, 0.14, dotVerts);

  const logoMaddah = [
    ...sampleBezierChain(
      normSegs([
        [[126, 136], [162, 152], [204, 154], [244, 130]],
        [[244, 130], [286, 105], [340, 99], [383, 134]],
      ]),
      maddahHalf
    ),
    ...sampleBezierChain(
      normSegs([
        [[383, 134], [386, 137], [385, 144], [379, 149]],
        [[379, 149], [376, 152], [372, 152], [368, 150]],
        [[368, 150], [334, 133], [294, 137], [256, 159]],
        [[256, 159], [212, 185], [158, 177], [126, 136]],
      ]),
      maddahHalf
    ),
  ];

  const quranMaddah = [
    ...sampleBezierChain(
      normSegs([
        [[146, 138], [178, 152], [214, 150], [250, 132]],
        [[250, 132], [288, 112], [334, 108], [368, 134]],
      ]),
      maddahHalf
    ),
    ...sampleBezierChain(
      normSegs([
        [[368, 134], [371, 137], [370, 143], [365, 146]],
        [[365, 146], [362, 148], [358, 148], [354, 146]],
        [[354, 146], [326, 132], [290, 136], [258, 154]],
        [[258, 154], [218, 174], [174, 168], [146, 138]],
      ]),
      maddahHalf
    ),
  ];

  cachedMorphContours = {
    logoBowl,
    quranBowl,
    logoDot,
    quranDot,
    logoMaddah,
    quranMaddah,
  };
  return cachedMorphContours;
}

/**
 * Builds an SVG closed `<Path d="..." />` string interpolating two matched
 * normalized contours at morph progress `t` in [0, 1].
 */
export function buildMorphedSvgPath(
  polyA: readonly Point2D[],
  polyB: readonly Point2D[],
  t: number,
  cx: number,
  cy: number,
  scale: number,
  rotRad = 0,
  yOffset = 0
): string {
  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);
  const parts: string[] = [];

  for (let i = 0; i < polyA.length; i += 1) {
    const a = polyA[i]!;
    const b = polyB[i]!;
    const lx = a.x + (b.x - a.x) * t;
    const ly = a.y + (b.y - a.y) * t;
    const rx = (lx * cosR - ly * sinR) * scale + cx;
    const ry = (lx * sinR + ly * cosR) * scale + cy + yOffset;
    parts.push(`${i === 0 ? "M" : "L"}${rx.toFixed(1)} ${ry.toFixed(1)}`);
  }
  parts.push("Z");
  return parts.join(" ");
}

/**
 * Builds a softly rounded rotated calligraphic Qalam diamond SVG path
 * matching `buildNuqtaSvgPath` in `noon_calligraphic_mountain_zenith_sun_studio.html`.
 */
export function buildNuqtaDiamondSvgPath(
  cx: number,
  cy: number,
  radius: number,
  angleRad = (7.5 * Math.PI) / 180,
  roundRatio = 0.14
): string {
  const verts: Point2D[] = [];
  for (let i = 0; i < 4; i += 1) {
    const a = -Math.PI / 2 + angleRad + (i * Math.PI) / 2;
    verts.push({
      x: cx + Math.cos(a) * radius,
      y: cy + Math.sin(a) * radius,
    });
  }
  const segs: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    const prev = verts[(i + 3) % 4]!;
    const curr = verts[i]!;
    const next = verts[(i + 1) % 4]!;
    const pInX = curr.x + (prev.x - curr.x) * roundRatio;
    const pInY = curr.y + (prev.y - curr.y) * roundRatio;
    const pOutX = curr.x + (next.x - curr.x) * roundRatio;
    const pOutY = curr.y + (next.y - curr.y) * roundRatio;
    segs.push(
      `${i === 0 ? "M" : "L"}${pInX.toFixed(1)} ${pInY.toFixed(1)} Q${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${pOutX.toFixed(1)} ${pOutY.toFixed(1)}`
    );
  }
  segs.push("Z");
  return segs.join(" ");
}

/**
 * Calligraphic Mountain Horizon ribbon sample (Right -> Left sweep) from
 * `noon_calligraphic_mountain_zenith_sun_studio.html`, harmonized with the
 * Classic Qalam `نٓ` bowl (`512x512` normalized space).
 */
export interface HorizonRibbonSample {
  readonly s: number; // 0 (East) -> 1 (West)
  readonly ix: number;
  readonly iy: number;
  readonly ox: number;
  readonly oy: number;
  readonly region: "east" | "crescent" | "west";
}

function catmullRom(p0: Point2D, p1: Point2D, p2: Point2D, p3: Point2D, t: number): Point2D {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function buildRidgeRibbon(
  ctrlPts: readonly Point2D[],
  count: number,
  sStart: number,
  sEnd: number,
  isEastern: boolean
): HorizonRibbonSample[] {
  const raw: Point2D[] = [];
  const segs = ctrlPts.length - 1;
  const subSteps = 18;
  for (let i = 0; i < segs; i += 1) {
    const p0 = ctrlPts[Math.max(0, i - 1)]!;
    const p1 = ctrlPts[i]!;
    const p2 = ctrlPts[i + 1]!;
    const p3 = ctrlPts[Math.min(segs, i + 2)]!;
    for (let j = 0; j < subSteps; j += 1) {
      if (i > 0 && j === 0) continue;
      raw.push(catmullRom(p0, p1, p2, p3, j / subSteps));
    }
  }
  raw.push(ctrlPts[segs]!);

  const cum = [0];
  for (let i = 1; i < raw.length; i += 1) {
    cum.push(cum[i - 1]! + Math.hypot(raw[i]!.x - raw[i - 1]!.x, raw[i]!.y - raw[i - 1]!.y));
  }
  const totalLen = cum[cum.length - 1] || 1;

  const pts: Array<{ x: number; y: number; u: number }> = [];
  let idx = 0;
  for (let k = 0; k <= count; k += 1) {
    const u = k / count;
    const target = u * totalLen;
    while (idx < cum.length - 2 && cum[idx + 1]! < target) idx += 1;
    const segLen = cum[idx + 1]! - cum[idx]! || 1e-6;
    const lt = (target - cum[idx]!) / segLen;
    pts.push({
      x: raw[idx]!.x + (raw[idx + 1]!.x - raw[idx]!.x) * lt,
      y: raw[idx]!.y + (raw[idx + 1]!.y - raw[idx]!.y) * lt,
      u,
    });
  }

  return pts.map((pt, k) => {
    const prev = pts[Math.max(0, k - 1)]!;
    const next = pts[Math.min(count, k + 1)]!;
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;
    const taper = isEastern
      ? Math.sin(Math.PI * Math.pow(pt.u, 0.85))
      : Math.sin(Math.PI * Math.pow(1 - pt.u, 0.85));
    const hw = 0.002 + 0.017 * taper;
    return {
      s: sStart + pt.u * (sEnd - sStart),
      ix: pt.x + nx * hw,
      iy: pt.y + ny * hw,
      ox: pt.x - nx * hw,
      oy: pt.y - ny * hw,
      region: isEastern ? "east" : "west",
    };
  });
}

let cachedSkylineSamples: readonly HorizonRibbonSample[] | null = null;

/**
 * Unified R->L calligraphic mountain skyline whose central valley (0.26..0.74)
 * is the exact Classic Qalam `ن` crescent bowl (`512x512` normalized space).
 */
export function getMountainSkylineSamples(): readonly HorizonRibbonSample[] {
  if (cachedSkylineSamples) return cachedSkylineSamples;

  // Classic Qalam bowl horn tips in normalized [-1, +1] space
  const rightTip = toNorm(386, 220);
  const leftTip = toNorm(124, 248);

  const eastCtrl: Point2D[] = [
    { x: 1.56, y: 0.28 },
    { x: 1.28, y: 0.17 },
    { x: 1.02, y: 0.05 },
    { x: 0.76, y: -0.07 },
    rightTip,
  ];
  const westCtrl: Point2D[] = [
    leftTip,
    { x: -0.78, y: 0.03 },
    { x: -1.04, y: 0.14 },
    { x: -1.30, y: 0.22 },
    { x: -1.56, y: 0.28 },
  ];

  // Sample exact Classic Qalam bowl (outer & inner arcs Right -> Left)
  const outerSegs = normSegs([
    [[386, 220], [396, 336], [336, 406], [252, 406]],
    [[252, 406], [174, 406], [116, 336], [124, 248]],
  ]);
  const innerSegs = normSegs([
    [[386, 220], [368, 302], [318, 354], [250, 354]],
    [[250, 354], [184, 354], [138, 310], [124, 248]],
  ]);

  const crescentCount = 64;
  const outerPts = sampleBezierChain(outerSegs, crescentCount);
  const innerPts = sampleBezierChain(innerSegs, crescentCount);
  outerPts.push(leftTip);
  innerPts.push(leftTip);

  const crescentSamples: HorizonRibbonSample[] = outerPts.map((o, k) => {
    const u = k / crescentCount;
    const inn = innerPts[k]!;
    return {
      s: 0.26 + u * (0.74 - 0.26),
      ix: inn.x,
      iy: inn.y,
      ox: o.x,
      oy: o.y,
      region: "crescent",
    };
  });

  const eastSamples = buildRidgeRibbon(eastCtrl, 28, 0.0, 0.26, true);
  const westSamples = buildRidgeRibbon(westCtrl, 28, 0.74, 1.0, false);

  cachedSkylineSamples = [
    ...eastSamples.slice(0, -1),
    ...crescentSamples,
    ...westSamples.slice(1),
  ];
  return cachedSkylineSamples;
}

/**
 * Slices the unified R->L ribbon between `[startS, endS]` and formats an SVG
 * filled polygon path for smooth progressive reed-pen brush rendering.
 */
export function buildSkylineSliceSvgPath(
  samples: readonly HorizonRibbonSample[],
  startS: number,
  endS: number,
  cx: number,
  cy: number,
  scale: number
): string {
  const slice = samples.filter((pt) => pt.s >= startS && pt.s <= endS);
  if (slice.length < 2) return "";

  const cmds: string[] = [];
  for (let i = 0; i < slice.length; i += 1) {
    const pt = slice[i]!;
    const x = cx + pt.ox * scale;
    const y = cy + pt.oy * scale;
    cmds.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  for (let i = slice.length - 1; i >= 0; i -= 1) {
    const pt = slice[i]!;
    const x = cx + pt.ix * scale;
    const y = cy + pt.iy * scale;
    cmds.push(`L${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  cmds.push("Z");
  return cmds.join(" ");
}
