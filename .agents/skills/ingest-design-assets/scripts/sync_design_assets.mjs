#!/usr/bin/env node
// Reads brand_style_guide/ (READ-ONLY) and syncs canonical tokens + extracts
// all 45 SVG icons, 13 brand variants, 4 illustrations, and 3 Android adaptive
// SVGs into shared/ and wear-os/.

import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const sourceDir = path.join(root, "brand_style_guide");
const htmlPath = path.join(sourceDir, "Noon_Design_System.html");

if (!fs.existsSync(htmlPath)) {
  console.error(`Missing read-only source file: ${htmlPath}`);
  process.exit(1);
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function copyReadOnly(srcRel, destRel) {
  const src = path.join(sourceDir, srcRel);
  const dest = path.join(root, destRel);
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
  return destRel;
}

const written = [];

// 1. Sync canonical tokens into shared/tokens/ and wear-os/
written.push(copyReadOnly("noon.ts", "shared/tokens/noon.ts"));
written.push(copyReadOnly("noon.tokens.json", "shared/tokens/noon.tokens.json"));
written.push(copyReadOnly("noon.dtcg.json", "shared/tokens/noon.dtcg.json"));
written.push(copyReadOnly("noon.css", "shared/tokens/noon.css"));
written.push(
  copyReadOnly(
    "NoonTokens.kt",
    "wear-os/app/src/main/java/com/noon/design/NoonTokens.kt"
  )
);

// 2. Copy sprite & high-res app icon PNG
written.push(copyReadOnly("noon-icons.svg", "shared/assets/icons/noon-icons-sprite.svg"));
written.push(
  copyReadOnly("noon-app-icon-1024.png", "shared/assets/brand/noon-app-icon-1024.png")
);

// 3. Extract all embedded canonical SVGs from Noon_Design_System.html
const html = fs.readFileSync(htmlPath, "utf8");
const match = html.match(/const ASSETS=(\{[\s\S]*?\});const PRESETS=/);
if (!match) {
  console.error("Could not locate embedded ASSETS map in Noon_Design_System.html");
  process.exit(1);
}

const assets = JSON.parse(match[1]);
let iconCount = 0;
let brandCount = 0;
let illustrationCount = 0;
let androidSvgCount = 0;

for (const [assetKey, content] of Object.entries(assets)) {
  if (!assetKey.startsWith("assets/")) continue;
  const relOut = path.join("shared", assetKey);
  const fullOut = path.join(root, relOut);
  ensureDir(path.dirname(fullOut));
  fs.writeFileSync(fullOut, String(content), "utf8");
  written.push(relOut.replaceAll("\\", "/"));

  if (assetKey.startsWith("assets/icons/")) iconCount++;
  else if (assetKey.startsWith("assets/brand/")) brandCount++;
  else if (assetKey.startsWith("assets/illustrations/")) illustrationCount++;
  else if (assetKey.startsWith("assets/android/")) androidSvgCount++;
}

console.log(
  JSON.stringify(
    {
      status: "ok",
      sourceDir: "brand_style_guide (read-only)",
      counts: {
        icons: iconCount,
        brandLogos: brandCount,
        illustrations: illustrationCount,
        androidSvgs: androidSvgCount,
        totalWritten: written.length,
      },
    },
    null,
    2
  )
);
