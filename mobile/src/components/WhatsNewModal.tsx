import React, { useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, {
  Circle,
  Line,
  Path,
  Rect,
} from "react-native-svg";
import type { AppLanguageId } from "@shared/src/prayer-types";
import { getPhase7Copy } from "../i18n/phase7Locale";
import { playUiMicroTick } from "../services/haptics";
import {
  NOON_FONTS,
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { OneLightStepBar } from "./OneLightStepBar";

interface WhatsNewModalProps {
  visible: boolean;
  appLanguage: AppLanguageId;
  palette: NoonPalette;
  onClose: () => void;
}

/**
 * Phase 7 Post-Install Quiet Card: `"Lihat apa yang baharu"` — 3 pictures, ~20 seconds.
 */
export function WhatsNewModal({
  visible,
  appLanguage,
  palette,
  onClose,
}: WhatsNewModalProps) {
  const insets = useSafeAreaInsets();
  const copy = getPhase7Copy(appLanguage);
  const isRtl = appLanguage === "ar";
  const [slideIndex, setSlideIndex] = useState(0);
  const slide = copy.whatsNewSlides[slideIndex] ?? copy.whatsNewSlides[0];
  const isLast = slideIndex >= copy.whatsNewSlides.length - 1;

  const handleClose = () => {
    setSlideIndex(0);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.scrim} onPress={handleClose} />
        <View
          style={[
            styles.card,
            {
              backgroundColor: palette.surface,
              borderColor: palette.lineSoft,
              paddingBottom: Math.max(20, insets.bottom + 12),
            },
          ]}
        >
          <OneLightStepBar
            currentStep={slideIndex + 1}
            totalSteps={3}
            palette={palette}
            accessibilityLabel={`${slideIndex + 1} / 3`}
          />

          <Text
            style={[
              styles.kicker,
              { color: palette.gold, textAlign: isRtl ? "right" : "left" },
            ]}
          >
            {copy.whatsNewModalTitle}
          </Text>

          {/* Calm SVG Illustration for each of the 3 pictures */}
          <View
            style={[
              styles.artBox,
              { backgroundColor: "#0C1222", borderColor: "#223052" },
            ]}
          >
            <Svg width="100%" height={138} viewBox="0 0 300 138">
              {slideIndex === 0 && (
                <>
                  <Circle cx={150} cy={69} r={46} fill="none" stroke="#83DDB9" strokeWidth={2.5} strokeDasharray="10 6" />
                  <Circle cx={150} cy={69} r={32} fill="none" stroke="#E8C680" strokeWidth={3.5} />
                  <Circle cx={150} cy={69} r={16} fill="#F9E6B8" />
                </>
              )}
              {slideIndex === 1 && (
                <>
                  <Rect x={24} y={24} width={156} height={90} rx={16} fill="#141F35" stroke="#2D3E63" strokeWidth={1.5} />
                  <Path d="M 42 86 Q 102 48 162 86" fill="none" stroke="#E8C680" strokeWidth={3} strokeLinecap="round" />
                  <Circle cx={102} cy={66} r={7} fill="#F9E6B8" />
                  <Rect x={196} y={24} width={80} height={90} rx={16} fill="#141F35" stroke="#2D3E63" strokeWidth={1.5} />
                  <Circle cx={236} cy={56} r={16} fill="none" stroke="#E8C680" strokeWidth={2.5} />
                  <Circle cx={236} cy={56} r={7} fill="#F9E6B8" />
                </>
              )}
              {slideIndex === 2 && (
                <>
                  <Circle cx={95} cy={69} r={38} fill="#080B10" stroke="#384340" strokeWidth={2} />
                  <Circle cx={95} cy={69} r={30} fill="none" stroke="#83DDB9" strokeWidth={2} strokeDasharray="8 6" />
                  <Circle cx={95} cy={69} r={22} fill="none" stroke="#E8C680" strokeWidth={3} />
                  <Circle cx={205} cy={69} r={36} fill="#0E162B" stroke="#2A3B63" strokeWidth={1.6} />
                  <Circle cx={205} cy={38} r={9} fill="#DCE6F5" />
                  <Line x1={205} y1={69} x2={182} y2={48} stroke="#E8C680" strokeWidth={3} strokeLinecap="round" />
                  <Circle cx={205} cy={69} r={4} fill="#E8C680" />
                </>
              )}
            </Svg>
          </View>

          <Text
            style={[
              styles.title,
              { color: palette.text, textAlign: isRtl ? "right" : "left" },
            ]}
          >
            {slide.title}
          </Text>
          <Text
            style={[
              styles.body,
              { color: palette.muted, textAlign: isRtl ? "right" : "left" },
            ]}
          >
            {slide.body}
          </Text>
          <Text
            style={[
              styles.caption,
              { color: palette.subtle, textAlign: isRtl ? "right" : "left" },
            ]}
          >
            {slide.caption}
          </Text>

          <View style={styles.actions}>
            <Pressable
              onPress={() => {
                void playUiMicroTick();
                if (isLast) {
                  handleClose();
                } else {
                  setSlideIndex((i) => i + 1);
                }
              }}
              style={[styles.primaryBtn, { backgroundColor: palette.gold }]}
              accessibilityRole="button"
            >
              <Text style={[styles.primaryText, { color: palette.onGold }]}>
                {isLast ? copy.whatsNewDoneBtn : copy.whatsNewNextBtn}
              </Text>
            </Pressable>
            {!isLast && (
              <Pressable
                onPress={() => {
                  void playUiMicroTick();
                  handleClose();
                }}
                style={styles.ghostBtn}
                accessibilityRole="button"
              >
                <Text style={[styles.ghostText, { color: palette.muted }]}>
                  {copy.whatsNewDoneBtn}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.72)",
  },
  scrim: {
    flex: 1,
  },
  card: {
    borderTopLeftRadius: NOON_RADIUS.hero,
    borderTopRightRadius: NOON_RADIUS.hero,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 10,
  },
  kicker: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  artBox: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 21,
    fontWeight: "700",
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
  },
  caption: {
    fontSize: 12.5,
    fontWeight: "500",
  },
  actions: {
    marginTop: 6,
    gap: 6,
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: {
    fontSize: 15,
    fontWeight: "700",
  },
  ghostBtn: {
    minHeight: NOON_TOUCH_TARGET,
    alignItems: "center",
    justifyContent: "center",
  },
  ghostText: {
    fontSize: 14,
    fontWeight: "600",
  },
});
