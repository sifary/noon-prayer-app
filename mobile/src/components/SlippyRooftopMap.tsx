import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import { computeQiblaGeodesy } from "@shared/src/qibla-math";
import type { NoonUiCopy } from "../i18n/noonLocale";
import { NOON_RADIUS, type NoonPalette } from "../theme/noonTheme";
import { NoonIcon } from "./NoonIcons";

type MapLayerMode = "satellite" | "street";

interface SlippyRooftopMapProps {
  baseLat: number;
  baseLng: number;
  palette: NoonPalette;
  qiblaCopy: NoonUiCopy["qibla"];
  onCoordinatesRefined?: (lat: number, lng: number, bearingDeg: number) => void;
}

const TILE_SIZE = 256;
const MAP_HEIGHT = 310;
const DEG_TO_RAD = Math.PI / 180;

function latLngToTileFloat(lat: number, lng: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const latRad = clampedLat * DEG_TO_RAD;
  const x = ((lng + 180) / 360) * n;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y, n };
}

function tileFloatToLatLng(x: number, y: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const lng = (x / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  const lat = (latRad * 180) / Math.PI;
  return { lat, lng };
}

function buildTileUrl(layer: MapLayerMode, z: number, x: number, y: number): string {
  if (layer === "satellite") {
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  }
  return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}

/**
 * Zero-API-Key, $0/month North-Up Satellite & Street Rooftop Qibla Verifier.
 * - Uses public Esri World Imagery (aerial rooftops) + OpenStreetMap (street/building outlines).
 * - PanResponder drag-to-refine room crosshair for indoor GPS drift correction.
 * - Renders a glowing WGS-84 Vincenty golden geodesic ray toward the Holy Kaaba.
 * - Automatically degrades to a crisp Offline Geodesic Grid when disconnected.
 */
export function SlippyRooftopMap({
  baseLat,
  baseLng,
  palette,
  qiblaCopy,
  onCoordinatesRefined,
}: SlippyRooftopMapProps) {
  const [layer, setLayer] = useState<MapLayerMode>("satellite");
  const [zoom, setZoom] = useState<number>(18);
  const [boxWidth, setBoxWidth] = useState<number>(340);
  const [refinedLat, setRefinedLat] = useState<number>(baseLat);
  const [refinedLng, setRefinedLng] = useState<number>(baseLng);
  const [failedTiles, setFailedTiles] = useState<number>(0);

  // Reset crosshair whenever GPS anchor changes significantly
  useEffect(() => {
    setRefinedLat(baseLat);
    setRefinedLng(baseLng);
    setFailedTiles(0);
  }, [baseLat, baseLng]);

  const geodesy = useMemo(
    () => computeQiblaGeodesy(refinedLat, refinedLng),
    [refinedLat, refinedLng]
  );

  useEffect(() => {
    onCoordinatesRefined?.(refinedLat, refinedLng, geodesy.bearingDeg);
  }, [refinedLat, refinedLng, geodesy.bearingDeg, onCoordinatesRefined]);

  const isMovedFromGps =
    Math.abs(refinedLat - baseLat) > 0.00003 ||
    Math.abs(refinedLng - baseLng) > 0.00003;

  const dragOriginRef = useRef<{ tileX: number; tileY: number; zoom: number }>({
    tileX: 0,
    tileY: 0,
    zoom: 18,
  });
  const latestRef = useRef({ lat: refinedLat, lng: refinedLng, zoom });
  latestRef.current = { lat: refinedLat, lng: refinedLng, zoom };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3,
        onPanResponderGrant: () => {
          const cur = latestRef.current;
          const tf = latLngToTileFloat(cur.lat, cur.lng, cur.zoom);
          dragOriginRef.current = { tileX: tf.x, tileY: tf.y, zoom: cur.zoom };
        },
        onPanResponderMove: (_, gesture) => {
          const origin = dragOriginRef.current;
          const nextTileX = origin.tileX - gesture.dx / TILE_SIZE;
          const nextTileY = origin.tileY - gesture.dy / TILE_SIZE;
          const coords = tileFloatToLatLng(nextTileX, nextTileY, origin.zoom);
          setRefinedLat(coords.lat);
          setRefinedLng(coords.lng);
        },
      }),
    []
  );

  const centerFloat = useMemo(
    () => latLngToTileFloat(refinedLat, refinedLng, zoom),
    [refinedLat, refinedLng, zoom]
  );

  const centerTileX = Math.floor(centerFloat.x);
  const centerTileY = Math.floor(centerFloat.y);
  const subPxX = (centerFloat.x - centerTileX) * TILE_SIZE;
  const subPxY = (centerFloat.y - centerTileY) * TILE_SIZE;
  const cx = boxWidth / 2;
  const cy = MAP_HEIGHT / 2;

  const tiles = useMemo(() => {
    const n = Math.pow(2, zoom);
    const items: Array<{ key: string; url: string; left: number; top: number }> =
      [];
    for (let dy = -1; dy <= 1; dy++) {
      const ty = centerTileY + dy;
      if (ty < 0 || ty >= n) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const tx = ((centerTileX + dx) % n + n) % n;
        const left = cx - subPxX + dx * TILE_SIZE;
        const top = cy - subPxY + dy * TILE_SIZE;
        items.push({
          key: `${layer}-${zoom}-${tx}-${ty}`,
          url: buildTileUrl(layer, zoom, tx, ty),
          left,
          top,
        });
      }
    }
    return items;
  }, [layer, zoom, centerTileX, centerTileY, cx, cy, subPxX, subPxY]);

  const offlineFallback = failedTiles >= 6;
  const rayRad = (geodesy.bearingDeg - 90) * DEG_TO_RAD;
  const rayLen = Math.hypot(cx, cy) + 24;
  const rayEndX = cx + Math.cos(rayRad) * rayLen;
  const rayEndY = cy + Math.sin(rayRad) * rayLen;
  const markerDist = Math.min(cx, cy) * 0.68;
  const kaabaX = cx + Math.cos(rayRad) * markerDist;
  const kaabaY = cy + Math.sin(rayRad) * markerDist;

  return (
    <View style={styles.wrapper}>
      {/* Layer Switcher & Zoom Toolbar */}
      <View style={styles.toolbarRow}>
        <View
          style={[
            styles.layerToggle,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          {(["satellite", "street"] as const).map((mode) => {
            const active = layer === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => {
                  setLayer(mode);
                  setFailedTiles(0);
                }}
                style={[
                  styles.layerBtn,
                  active && { backgroundColor: palette.gold },
                ]}
              >
                <Text
                  style={[
                    styles.layerBtnText,
                    { color: active ? palette.onGold : palette.muted },
                  ]}
                >
                  {mode === "satellite"
                    ? qiblaCopy.mapSatelliteLabel
                    : qiblaCopy.mapStreetLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.zoomRow}>
          <Pressable
            onPress={() => setZoom((z) => Math.max(16, z - 1))}
            style={[
              styles.zoomBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
            accessibilityLabel="Zoom out"
          >
            <Text style={[styles.zoomText, { color: palette.text }]}>−</Text>
          </Pressable>
          <Pressable
            onPress={() => setZoom((z) => Math.min(19, z + 1))}
            style={[
              styles.zoomBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
            accessibilityLabel="Zoom in"
          >
            <Text style={[styles.zoomText, { color: palette.text }]}>+</Text>
          </Pressable>
        </View>
      </View>

      {/* Interactive North-Up Rooftop Canvas */}
      <View
        style={[
          styles.mapFrame,
          { borderColor: palette.border, backgroundColor: "#0D1010" },
        ]}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 120) setBoxWidth(w);
        }}
        {...panResponder.panHandlers}
      >
        {!offlineFallback &&
          tiles.map((t) => (
            <Image
              key={t.key}
              source={{
                uri: t.url,
                headers: {
                  "User-Agent":
                    "NoonPrayerApp/1.3.0 (https://github.com/sifary/noon-prayer-app)",
                },
              }}
              style={{
                position: "absolute",
                width: TILE_SIZE,
                height: TILE_SIZE,
                left: t.left,
                top: t.top,
              }}
              resizeMode="cover"
              onError={() => setFailedTiles((c) => c + 1)}
            />
          ))}

        {/* Geodesic Ray + Room Crosshair + Optional Offline Architectural Grid */}
        <Svg
          width={boxWidth}
          height={MAP_HEIGHT}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Defs>
            <LinearGradient id="qiblaRayGrad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#E8C680" stopOpacity="0.98" />
              <Stop offset="100%" stopColor="#F5DC9B" stopOpacity="0.82" />
            </LinearGradient>
          </Defs>

          {offlineFallback ? (
            <G opacity={0.9}>
              <Rect x={0} y={0} width={boxWidth} height={MAP_HEIGHT} fill="#0D1010" />
              {[48, 96, 144].map((r) => (
                <Circle
                  key={r}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke="#293531"
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
              ))}
              <Line x1={cx} y1={16} x2={cx} y2={MAP_HEIGHT - 16} stroke="#293531" strokeWidth={1} />
              <Line x1={16} y1={cy} x2={boxWidth - 16} y2={cy} stroke="#293531" strokeWidth={1} />
              <SvgText x={cx} y={28} fill="#E8C680" fontSize={12} fontWeight="700" textAnchor="middle">
                N
              </SvgText>
              <SvgText x={boxWidth - 22} y={cy + 4} fill="#8D9B95" fontSize={11} textAnchor="middle">
                E
              </SvgText>
              <SvgText x={cx} y={MAP_HEIGHT - 12} fill="#8D9B95" fontSize={11} textAnchor="middle">
                S
              </SvgText>
              <SvgText x={22} y={cy + 4} fill="#8D9B95" fontSize={11} textAnchor="middle">
                W
              </SvgText>
            </G>
          ) : (
            <Rect
              x={0}
              y={0}
              width={boxWidth}
              height={MAP_HEIGHT}
              fill="rgba(13, 16, 16, 0.22)"
            />
          )}

          {/* Soft Golden Halo under Kaaba Geodesic Ray */}
          <Line
            x1={cx}
            y1={cy}
            x2={rayEndX}
            y2={rayEndY}
            stroke="rgba(232, 198, 128, 0.28)"
            strokeWidth={9}
            strokeLinecap="round"
          />
          <Line
            x1={cx}
            y1={cy}
            x2={rayEndX}
            y2={rayEndY}
            stroke="url(#qiblaRayGrad)"
            strokeWidth={2.8}
            strokeLinecap="round"
          />

          {/* Kaaba Diamond Beacon along the Ray */}
          <G transform={`translate(${kaabaX}, ${kaabaY})`}>
            <Circle r={11} fill="#0D1010" stroke="#E8C680" strokeWidth={1.8} />
            <Path d="M0 -5 L5 0 L0 5 L-5 0 Z" fill="#E8C680" />
          </G>

          {/* Center Room Crosshair Reticle */}
          <Circle
            cx={cx}
            cy={cy}
            r={16}
            fill="rgba(13, 16, 16, 0.45)"
            stroke="#F4F1E9"
            strokeWidth={1.4}
          />
          <Line x1={cx - 24} y1={cy} x2={cx - 8} y2={cy} stroke="#F4F1E9" strokeWidth={1.4} />
          <Line x1={cx + 8} y1={cy} x2={cx + 24} y2={cy} stroke="#F4F1E9" strokeWidth={1.4} />
          <Line x1={cx} y1={cy - 24} x2={cx} y2={cy - 8} stroke="#F4F1E9" strokeWidth={1.4} />
          <Line x1={cx} y1={cy + 8} x2={cx} y2={cy + 24} stroke="#F4F1E9" strokeWidth={1.4} />
          <Circle cx={cx} cy={cy} r={3.5} fill="#10B981" />
        </Svg>

        {/* Locked North-Up Pill */}
        <View style={styles.northBadge}>
          <Text style={styles.northBadgeText}>↑ {qiblaCopy.mapLockedNorthBadge}</Text>
        </View>

        {/* Recenter GPS Pill (when dragged) */}
        {isMovedFromGps && (
          <Pressable
            onPress={() => {
              setRefinedLat(baseLat);
              setRefinedLng(baseLng);
            }}
            style={styles.recenterBtn}
          >
            <NoonIcon name="locate" size={13} color="#241C0D" />
            <Text style={styles.recenterText}>{qiblaCopy.mapRecenterBtn}</Text>
          </Pressable>
        )}

        {/* Bearing Readout Chip */}
        <View style={styles.bearingOverlay}>
          <Text style={styles.bearingOverlayText}>
            {geodesy.bearingDeg.toFixed(1)}° {geodesy.cardinal} ·{" "}
            {Math.round(geodesy.distanceKm).toLocaleString()} km
          </Text>
        </View>
      </View>

      {offlineFallback ? (
        <View
          style={[
            styles.hintCard,
            { backgroundColor: palette.surface, borderColor: palette.warning },
          ]}
        >
          <NoonIcon name="offline" size={15} color={palette.warning} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.hintTitle, { color: palette.text }]}>
              {qiblaCopy.mapOfflineFallbackTitle}
            </Text>
            <Text style={[styles.hintSub, { color: palette.muted }]}>
              {qiblaCopy.mapOfflineFallbackBody}
            </Text>
          </View>
        </View>
      ) : (
        <Text style={[styles.dragHint, { color: palette.muted }]}>
          {qiblaCopy.mapDragHint}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 10,
  },
  toolbarRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  layerToggle: {
    flexDirection: "row",
    padding: 3,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    gap: 4,
  },
  layerBtn: {
    paddingHorizontal: 14,
    minHeight: 34,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  layerBtnText: {
    fontSize: 12,
    fontWeight: "600",
  },
  zoomRow: {
    flexDirection: "row",
    gap: 6,
  },
  zoomBtn: {
    width: 36,
    height: 36,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  zoomText: {
    fontSize: 18,
    fontWeight: "600",
    lineHeight: 20,
  },
  mapFrame: {
    width: "100%",
    height: MAP_HEIGHT,
    borderRadius: NOON_RADIUS.hero,
    borderWidth: 1,
    overflow: "hidden",
    position: "relative",
  },
  northBadge: {
    position: "absolute",
    top: 12,
    left: 12,
    backgroundColor: "rgba(13, 16, 16, 0.84)",
    borderColor: "rgba(232, 198, 128, 0.55)",
    borderWidth: 1,
    borderRadius: NOON_RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  northBadgeText: {
    color: "#E8C680",
    fontSize: 11,
    fontWeight: "700",
  },
  recenterBtn: {
    position: "absolute",
    top: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#E8C680",
    borderRadius: NOON_RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  recenterText: {
    color: "#241C0D",
    fontSize: 11,
    fontWeight: "700",
  },
  bearingOverlay: {
    position: "absolute",
    bottom: 12,
    alignSelf: "center",
    backgroundColor: "rgba(13, 16, 16, 0.86)",
    borderColor: "rgba(232, 198, 128, 0.45)",
    borderWidth: 1,
    borderRadius: NOON_RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  bearingOverlayText: {
    color: "#F4F1E9",
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  dragHint: {
    fontSize: 12,
    textAlign: "center",
    lineHeight: 17,
  },
  hintCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 12,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
  },
  hintTitle: {
    fontSize: 13,
    fontWeight: "600",
  },
  hintSub: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
});
