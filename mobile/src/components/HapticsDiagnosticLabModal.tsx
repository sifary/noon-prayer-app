import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { HapticPhase, HapticStrengthPreset } from "@shared/src/prayer-types";
import {
  clearHapticDiagnosticTraces,
  getDetailedHapticDiagnostics,
  logHapticDiagnosticNote,
  playDiagnosticHapticProbe,
  playRawCandidatePhoneHaptic,
  type DetailedHapticDiagnosticsBundle,
  type DiagnosticProbeItem,
  type HapticPlaybackTraceItem,
} from "../services/phoneAlertsBridge";
import { stopNoonPhoneHaptic } from "../services/haptics";
import { NOON_RADIUS, NOON_TOUCH_TARGET, type NoonPalette } from "../theme/noonTheme";
import { NoonIcon } from "./NoonIcons";

type LabTab = "caps" | "probes" | "candidates" | "blind";
type ProbeRenderMode =
  | "auto"
  | "waveform_amp"
  | "waveform_timings_only"
  | "predefined_tier_c";
type ProbeObservation = "distinct" | "merged_buzz" | "single_tap" | "not_felt";
type BlindFeel = "single_tap" | "short_buzz" | "distinct_crested";
type BlindMode = "waktu_7" | "all_21";
type BlindDistinct = "clearly_unique" | "similar_to_another" | "weak_or_flat";

interface CandidateProfileInfo {
  readonly id: string;
  readonly name: string;
  readonly structure: string;
}

const FINAL_7_PROFILES: readonly CandidateProfileInfo[] = [
  { id: "noon_classic", name: "Noon Classic (Control)", structure: "Locked 970 ms · 120-450-120 + 140 ms gaps" },
  { id: "zenith_chime", name: "Zenith Chime", structure: "Sparse bell strikes + cathedral 340–400 ms voids" },
  { id: "silk_breath", name: "Silk Breath", structure: "Soft cushioned swells (<= 156 amp) + 215–265 ms breath pauses" },
  { id: "heartbeat_nudge", name: "Calm Pulse", structure: "Paired cardiac lub-dub · centred LUB-DUB Waktu + settling pair" },
  { id: "noor", name: "Noor · نور", structure: "Rising staircase crests -> framed 230 ms zenith -> descending resolve" },
  { id: "coin_spin", name: "Coin Spin", structure: "Accelerating spin -> 170 ms catch -> slowing wobble & settle" },
  { id: "dewdrop_tap", name: "Dewdrop Tap", structure: "Crisp staccato drops -> centred 78+48 ms impact+splash -> fading ripple" },
];

const CANDIDATE_BY_ID: Record<string, CandidateProfileInfo> = Object.fromEntries(
  FINAL_7_PROFILES.map((c) => [c.id, c])
);

interface BlindTrial {
  trialNo: number;
  profileId: string;
  phase: HapticPhase;
  feltType?: BlindFeel;
  guessedStage?: HapticPhase;
  distinctness?: BlindDistinct;
}

interface HapticsDiagnosticLabModalProps {
  visible: boolean;
  palette: NoonPalette;
  strength: HapticStrengthPreset;
  reducedSensory: boolean;
  timerPreviewLabel?: string;
  onOpenTimerPreview?: () => void;
  onClose: () => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  "00_control": "0. Positive Control (Noon Classic)",
  "01_count": "1. Event Count (1 / 2 / 3 / 5 Taps)",
  "02_even": "2. Evenly Spaced Taps",
  "03_duration_contrast": "3–4. Short-Short-Long vs Long-Short-Short",
  "04_tempo": "5–6. Accelerating vs Decelerating Intervals",
  "05_grouping": "7. Group-Pause-Group",
  "06_contour": "8–10. Ramp-Up, Ramp-Down, Rise-and-Fall",
  "07_masking": "11–13. Masking Proof (Discrete vs Continuous vs Layered)",
  "08_gap_120": "14A. Silence Threshold Sweep (120 ms Pulses)",
  "09_gap_45": "14B. Silence Threshold Sweep (45 ms Pulses)",
  "10_amplitude": "15. Amplitude Discrimination (32..255)",
  "11_duration": "16. Pulse Body Duration (15..400 ms)",
};

function buildBlindTrials(mode: BlindMode): BlindTrial[] {
  const pool: Array<{ profileId: string; phase: HapticPhase }> = [];
  for (const cand of FINAL_7_PROFILES) {
    if (mode === "waktu_7") {
      pool.push({ profileId: cand.id, phase: "waktu" });
    } else {
      pool.push({ profileId: cand.id, phase: "pre" });
      pool.push({ profileId: cand.id, phase: "waktu" });
      pool.push({ profileId: cand.id, phase: "post" });
    }
  }
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  return pool.map((item, idx) => ({
    trialNo: idx + 1,
    profileId: item.profileId,
    phase: item.phase,
  }));
}

export function HapticsDiagnosticLabModal({
  visible,
  palette,
  strength,
  reducedSensory,
  timerPreviewLabel,
  onOpenTimerPreview,
  onClose,
}: HapticsDiagnosticLabModalProps) {
  const [tab, setTab] = useState<LabTab>("candidates");
  const [renderMode, setRenderMode] = useState<ProbeRenderMode>("auto");
  const [labStrength, setLabStrength] = useState<HapticStrengthPreset>(strength);
  const [bundle, setBundle] = useState<DetailedHapticDiagnosticsBundle | null>(null);
  const [lastTrace, setLastTrace] = useState<HapticPlaybackTraceItem | null>(null);
  const [probeObs, setProbeObs] = useState<Record<string, ProbeObservation>>({});
  const [blindMode, setBlindMode] = useState<BlindMode>("waktu_7");
  const [blindTrials, setBlindTrials] = useState<BlindTrial[]>(() => buildBlindTrials("waktu_7"));
  const [blindIndex, setBlindIndex] = useState(0);
  const [blindRevealed, setBlindRevealed] = useState(false);
  const [logStatus, setLogStatus] = useState<string | null>(null);

  const refreshDiagnostics = useCallback(async () => {
    const data = await getDetailedHapticDiagnostics();
    setBundle(data);
    if (data?.traces && data.traces.length > 0) {
      setLastTrace(data.traces[data.traces.length - 1] ?? null);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      setLabStrength(strength);
      void refreshDiagnostics();
    }
  }, [visible, strength, refreshDiagnostics]);

  const groupedProbes = useMemo(() => {
    const map = new Map<string, DiagnosticProbeItem[]>();
    for (const p of bundle?.probes ?? []) {
      const list = map.get(p.category) ?? [];
      list.push(p);
      map.set(p.category, list);
    }
    return Array.from(map.entries());
  }, [bundle]);

  const handlePlayProbe = async (probeId: string) => {
    const trace = await playDiagnosticHapticProbe(probeId, renderMode, "alarm");
    if (trace) setLastTrace(trace);
    void refreshDiagnostics();
  };

  const handleTagProbe = (probeId: string, obs: ProbeObservation) => {
    setProbeObs((prev) => ({ ...prev, [probeId]: obs }));
    void logHapticDiagnosticNote("PROBE_OBS", { probeId, obs, renderMode });
  };

  const handlePlayCandidate = async (id: string, phase: HapticPhase) => {
    await playRawCandidatePhoneHaptic(id, phase, labStrength, reducedSensory);
    setTimeout(() => {
      void refreshDiagnostics();
    }, 80);
  };

  const currentBlindTrial = blindTrials[blindIndex] ?? null;

  const updateCurrentBlindTrial = (patch: Partial<BlindTrial>) => {
    setBlindTrials((prev) =>
      prev.map((t, idx) => {
        if (idx !== blindIndex) return t;
        const updated = { ...t, ...patch };
        void logHapticDiagnosticNote("BLIND_TRIAL_UPDATE", updated);
        return updated;
      })
    );
  };

  const handleExportBlindLog = async () => {
    const chunkSize = 7;
    for (let i = 0; i < blindTrials.length; i += chunkSize) {
      await logHapticDiagnosticNote("BLIND_SUMMARY", {
        mode: blindMode,
        strength: labStrength,
        part: `${Math.floor(i / chunkSize) + 1}/${Math.ceil(blindTrials.length / chunkSize)}`,
        trials: blindTrials.slice(i, i + chunkSize),
      });
    }
    setLogStatus("Logged blind summary to NoonHapticDiag (readable via adb logcat)");
    setTimeout(() => setLogStatus(null), 3500);
  };

  const renderLastTraceBar = () => {
    if (!lastTrace) return null;
    const stats = lastTrace.waveformStats;
    return (
      <View
        style={[
          styles.traceBanner,
          { backgroundColor: palette.raised, borderColor: palette.gold },
        ]}
      >
        <Text style={[styles.traceTitle, { color: palette.gold }]}>
          Rendered · {lastTrace.tierChosen ?? "unknown"}
          {lastTrace.probeId
            ? ` (${lastTrace.probeId})`
            : lastTrace.requested
              ? ` (${lastTrace.requested.profile} / ${lastTrace.requested.phase} · ${lastTrace.requested.strength})`
              : ""}
        </Text>
        <Text style={[styles.traceMono, { color: palette.text }]} numberOfLines={2}>
          {lastTrace.renderedEffect ?? "null"}
        </Text>
        {stats ? (
          <Text style={[styles.traceMeta, { color: palette.muted }]}>
            Pulses: {stats.pulseCount ?? 0} ({stats.minPulseMs ?? 0}–{stats.maxPulseMs ?? 0}ms) ·
            Silence Gaps: {stats.zeroGapCount ?? 0} ({stats.minZeroGapMs ?? 0}–{stats.maxZeroGapMs ?? 0}ms) ·
            Total: {stats.totalDurationMs ?? 0}ms
          </Text>
        ) : null}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={() => {
        void stopNoonPhoneHaptic();
        onClose();
      }}
    >
      <View style={[styles.root, { backgroundColor: palette.background }]}>
        <View
          style={[
            styles.header,
            { backgroundColor: palette.surface, borderBottomColor: palette.border },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: palette.text }]}>
              Android Phone Haptics Diagnostic Lab
            </Text>
            <Text style={[styles.headerSub, { color: palette.muted }]}>
              Silence-First Final 7 · 6 Validated + Noon Classic Control
            </Text>
          </View>
          <Pressable
            onPress={() => {
              void stopNoonPhoneHaptic();
              onClose();
            }}
            style={[styles.closeBtn, { backgroundColor: palette.raised }]}
          >
            <NoonIcon name="close" size={18} color={palette.text} />
          </Pressable>
        </View>

        {onOpenTimerPreview && (
          <View
            style={{
              paddingHorizontal: 16,
              paddingVertical: 10,
              backgroundColor: palette.surface,
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: palette.border,
            }}
          >
            <Pressable
              onPress={() => {
                void stopNoonPhoneHaptic();
                onOpenTimerPreview();
              }}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                minHeight: NOON_TOUCH_TARGET,
                borderRadius: NOON_RADIUS.control,
                backgroundColor: palette.gold,
                opacity: pressed ? 0.85 : 1,
                paddingHorizontal: 14,
              })}
            >
              <NoonIcon name="timer" size={16} color={palette.onGold} />
              <Text
                style={{
                  color: palette.onGold,
                  fontSize: 13.5,
                  fontWeight: "700",
                }}
              >
                {timerPreviewLabel ?? "Timer Preview (Ramadan–Raya)"}
              </Text>
            </Pressable>
          </View>
        )}

        {/* 4 Lab Tabs */}
        <View
          style={[
            styles.tabRow,
            { backgroundColor: palette.surface, borderBottomColor: palette.border },
          ]}
        >
          {(
            [
              { id: "candidates", label: "7 Profiles" },
              { id: "blind", label: "Blind Test" },
              { id: "probes", label: "14 Probes" },
              { id: "caps", label: "Path & Caps" },
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setTab(t.id)}
                style={[
                  styles.tabBtn,
                  {
                    borderBottomColor: active ? palette.gold : "transparent",
                  },
                ]}
              >
                <Text
                  style={[
                    styles.tabText,
                    { color: active ? palette.gold : palette.muted },
                  ]}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tab !== "blind" && renderLastTraceBar()}

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
        >
          {tab === "candidates" && (
            <View style={styles.section}>
              <View style={styles.chipWrap}>
                {(["soft", "balanced", "amplified"] as const).map((st) => {
                  const sel = labStrength === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => setLabStrength(st)}
                      style={[
                        styles.modeChip,
                        {
                          backgroundColor: sel ? palette.gold : palette.surface,
                          borderColor: sel ? palette.gold : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.modeChipText,
                          { color: sel ? palette.onGold : palette.text },
                        ]}
                      >
                        Strength: {st}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {FINAL_7_PROFILES.map((cand) => (
                <View
                  key={cand.id}
                  style={[
                    styles.card,
                    {
                      backgroundColor: palette.surface,
                      borderColor:
                        cand.id === "noon_classic" ? palette.gold : palette.border,
                    },
                  ]}
                >
                  <Text style={[styles.probeLabel, { color: palette.text }]}>
                    {cand.name}
                  </Text>
                  <Text style={[styles.probeDesc, { color: palette.muted }]}>
                    {cand.structure}
                  </Text>
                  <View style={styles.stageBtnRow}>
                    {(["pre", "waktu", "post"] as const).map((ph) => (
                      <Pressable
                        key={ph}
                        onPress={() => void handlePlayCandidate(cand.id, ph)}
                        style={[
                          styles.stageBtn,
                          {
                            backgroundColor: palette.raised,
                            borderColor: palette.border,
                          },
                        ]}
                      >
                        <NoonIcon name="play" size={11} color={palette.gold} />
                        <Text style={[styles.stageBtnText, { color: palette.text }]}>
                          {ph === "waktu" ? "PRAYER" : ph.toUpperCase()}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          )}

          {tab === "blind" && (
            <View style={styles.section}>
              <View style={styles.chipWrap}>
                {(
                  [
                    { id: "waktu_7", label: "Round A: 7 Prayer Identities" },
                    { id: "all_21", label: "Round B: Full 21 Stage+Identity" },
                  ] as const
                ).map((m) => {
                  const sel = blindMode === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => {
                        setBlindMode(m.id);
                        setBlindTrials(buildBlindTrials(m.id));
                        setBlindIndex(0);
                        setBlindRevealed(false);
                      }}
                      style={[
                        styles.modeChip,
                        {
                          backgroundColor: sel ? palette.gold : palette.surface,
                          borderColor: sel ? palette.gold : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.modeChipText,
                          { color: sel ? palette.onGold : palette.text },
                        ]}
                      >
                        {m.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => {
                    setBlindTrials(buildBlindTrials(blindMode));
                    setBlindIndex(0);
                    setBlindRevealed(false);
                  }}
                  style={[
                    styles.smallAction,
                    { backgroundColor: palette.raised, borderColor: palette.border, borderWidth: 1 },
                  ]}
                >
                  <Text style={[styles.smallActionText, { color: palette.text }]}>
                    Reshuffle
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setBlindRevealed((v) => !v)}
                  style={[styles.smallAction, { backgroundColor: palette.gold }]}
                >
                  <Text style={[styles.smallActionText, { color: palette.onGold }]}>
                    {blindRevealed ? "Hide Labels" : "Reveal"}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleExportBlindLog()}
                  style={[styles.smallAction, { backgroundColor: palette.emerald }]}
                >
                  <Text style={[styles.smallActionText, { color: palette.onEmerald }]}>
                    Log to ADB
                  </Text>
                </Pressable>
              </View>

              {logStatus ? (
                <Text style={[styles.traceMeta, { color: palette.emerald }]}>
                  {logStatus}
                </Text>
              ) : null}

              {!blindRevealed && currentBlindTrial ? (
                <View
                  style={[
                    styles.card,
                    { backgroundColor: palette.surface, borderColor: palette.gold },
                  ]}
                >
                  <Text style={[styles.cardHeading, { color: palette.gold }]}>
                    Blind Trial #{currentBlindTrial.trialNo} of {blindTrials.length} (Names & Charts Hidden)
                  </Text>

                  <Pressable
                    onPress={() =>
                      void handlePlayCandidate(
                        currentBlindTrial.profileId,
                        currentBlindTrial.phase
                      )
                    }
                    style={[styles.bigBlindPlay, { backgroundColor: palette.gold }]}
                  >
                    <NoonIcon name="haptics" size={20} color={palette.onGold} />
                    <Text style={[styles.bigBlindPlayText, { color: palette.onGold }]}>
                      Feel Blind Cue
                    </Text>
                  </Pressable>

                  <Text style={[styles.probeDesc, { color: palette.muted }]}>
                    1. Physical structure felt (touch only):
                  </Text>
                  <View style={styles.chipWrap}>
                    {(
                      [
                        { id: "single_tap", label: "1 Generic Tap" },
                        { id: "short_buzz", label: "1 Unbroken Buzz" },
                        { id: "distinct_crested", label: "Distinct Crests + Silence" },
                      ] as const
                    ).map((opt) => {
                      const sel = currentBlindTrial.feltType === opt.id;
                      return (
                        <Pressable
                          key={opt.id}
                          onPress={() => updateCurrentBlindTrial({ feltType: opt.id })}
                          style={[
                            styles.modeChip,
                            {
                              backgroundColor: sel ? palette.emerald : palette.raised,
                              borderColor: sel ? palette.emerald : palette.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.modeChipText,
                              { color: sel ? palette.onEmerald : palette.text },
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Text style={[styles.probeDesc, { color: palette.muted }]}>
                    2. Distinctness vs other cues:
                  </Text>
                  <View style={styles.chipWrap}>
                    {(
                      [
                        { id: "clearly_unique", label: "Clearly Unique" },
                        { id: "similar_to_another", label: "Overlaps Another" },
                        { id: "weak_or_flat", label: "Weak / Flat" },
                      ] as const
                    ).map((opt) => {
                      const sel = currentBlindTrial.distinctness === opt.id;
                      return (
                        <Pressable
                          key={opt.id}
                          onPress={() => updateCurrentBlindTrial({ distinctness: opt.id })}
                          style={[
                            styles.modeChip,
                            {
                              backgroundColor: sel ? palette.gold : palette.raised,
                              borderColor: sel ? palette.gold : palette.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.modeChipText,
                              { color: sel ? palette.onGold : palette.text },
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {blindMode === "all_21" && (
                    <>
                      <Text style={[styles.probeDesc, { color: palette.muted }]}>
                        3. Guessed stage by touch alone:
                      </Text>
                      <View style={styles.stageBtnRow}>
                        {(["pre", "waktu", "post"] as const).map((st) => {
                          const sel = currentBlindTrial.guessedStage === st;
                          return (
                            <Pressable
                              key={st}
                              onPress={() => updateCurrentBlindTrial({ guessedStage: st })}
                              style={[
                                styles.stageBtn,
                                {
                                  backgroundColor: sel ? palette.gold : palette.raised,
                                  borderColor: sel ? palette.gold : palette.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.stageBtnText,
                                  { color: sel ? palette.onGold : palette.text },
                                ]}
                              >
                                {st === "waktu" ? "PRAYER" : st.toUpperCase()}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </>
                  )}

                  <View style={styles.actionRow}>
                    <Pressable
                      disabled={blindIndex === 0}
                      onPress={() => setBlindIndex((i) => Math.max(0, i - 1))}
                      style={[
                        styles.smallAction,
                        {
                          backgroundColor: palette.raised,
                          opacity: blindIndex === 0 ? 0.4 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.smallActionText, { color: palette.text }]}>
                        Prev Trial
                      </Text>
                    </Pressable>
                    <Pressable
                      disabled={blindIndex >= blindTrials.length - 1}
                      onPress={() =>
                        setBlindIndex((i) => Math.min(blindTrials.length - 1, i + 1))
                      }
                      style={[
                        styles.smallAction,
                        {
                          backgroundColor: palette.gold,
                          opacity: blindIndex >= blindTrials.length - 1 ? 0.4 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.smallActionText, { color: palette.onGold }]}>
                        Next Trial
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View
                  style={[
                    styles.card,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.cardHeading, { color: palette.gold }]}>
                    Revealed Blind Touch-Only Results
                  </Text>
                  {blindTrials.map((t) => {
                    const name = CANDIDATE_BY_ID[t.profileId]?.name ?? t.profileId;
                    const stageMatch = t.guessedStage === t.phase;
                    return (
                      <View
                        key={t.trialNo}
                        style={[styles.traceItem, { borderTopColor: palette.border }]}
                      >
                        <Text style={[styles.probeLabel, { color: palette.text }]}>
                          #{t.trialNo} · {name} ({t.phase})
                        </Text>
                        <Text
                          style={[
                            styles.traceMeta,
                            {
                              color:
                                t.feltType === "distinct_crested"
                                  ? palette.emerald
                                  : palette.warning,
                            },
                          ]}
                        >
                          Felt: {t.feltType ?? "unrated"} · Identity:{" "}
                          {t.distinctness ?? "unrated"}
                          {t.guessedStage
                            ? ` · Stage: ${t.guessedStage} ${stageMatch ? "✓" : "✗"}`
                            : ""}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          )}

          {tab === "probes" && (
            <View style={styles.section}>
              <Text style={[styles.cardHeading, { color: palette.muted }]}>
                Render Mode Override
              </Text>
              <View style={styles.chipWrap}>
                {(
                  [
                    { id: "auto", label: "Auto" },
                    { id: "waveform_amp", label: "Waveform Amp" },
                    { id: "waveform_timings_only", label: "Timings Only" },
                    { id: "predefined_tier_c", label: "Tier C Predefined" },
                  ] as const
                ).map((m) => {
                  const sel = renderMode === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => setRenderMode(m.id)}
                      style={[
                        styles.modeChip,
                        {
                          backgroundColor: sel ? palette.gold : palette.surface,
                          borderColor: sel ? palette.gold : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.modeChipText,
                          { color: sel ? palette.onGold : palette.text },
                        ]}
                      >
                        {m.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {groupedProbes.map(([category, probes]) => (
                <View
                  key={category}
                  style={[
                    styles.card,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.cardHeading, { color: palette.gold }]}>
                    {CATEGORY_LABELS[category] ?? category}
                  </Text>
                  {probes.map((probe) => {
                    const obs = probeObs[probe.id];
                    return (
                      <View
                        key={probe.id}
                        style={[styles.probeRow, { borderTopColor: palette.border }]}
                      >
                        <View style={styles.probeHeader}>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.probeLabel, { color: palette.text }]}>
                              {probe.label}
                            </Text>
                            <Text style={[styles.probeDesc, { color: palette.muted }]}>
                              {probe.description}
                            </Text>
                          </View>
                          <Pressable
                            onPress={() => void handlePlayProbe(probe.id)}
                            style={[styles.playBtn, { backgroundColor: palette.gold }]}
                          >
                            <NoonIcon name="play" size={12} color={palette.onGold} />
                            <Text style={[styles.playBtnText, { color: palette.onGold }]}>
                              Feel
                            </Text>
                          </Pressable>
                        </View>
                        <View style={styles.obsRow}>
                          {(
                            [
                              { id: "distinct", label: "Distinct" },
                              { id: "merged_buzz", label: "Buzz" },
                              { id: "single_tap", label: "1 Tap" },
                              { id: "not_felt", label: "Not Felt" },
                            ] as const
                          ).map((o) => {
                            const active = obs === o.id;
                            return (
                              <Pressable
                                key={o.id}
                                onPress={() => handleTagProbe(probe.id, o.id)}
                                style={[
                                  styles.obsChip,
                                  {
                                    backgroundColor: active
                                      ? palette.emerald
                                      : palette.raised,
                                    borderColor: active
                                      ? palette.emerald
                                      : palette.border,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.obsText,
                                    {
                                      color: active
                                        ? palette.onEmerald
                                        : palette.muted,
                                    },
                                  ]}
                                >
                                  {o.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          )}

          {tab === "caps" && (
            <View style={styles.section}>
              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => void refreshDiagnostics()}
                  style={[styles.smallAction, { backgroundColor: palette.gold }]}
                >
                  <Text style={[styles.smallActionText, { color: palette.onGold }]}>
                    Refresh Caps & Traces
                  </Text>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    await clearHapticDiagnosticTraces();
                    setLastTrace(null);
                    await refreshDiagnostics();
                  }}
                  style={[
                    styles.smallAction,
                    { backgroundColor: palette.raised, borderColor: palette.border, borderWidth: 1 },
                  ]}
                >
                  <Text style={[styles.smallActionText, { color: palette.text }]}>
                    Clear Traces
                  </Text>
                </Pressable>
              </View>

              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.cardHeading, { color: palette.gold }]}>
                  Hardware Capabilities
                </Text>
                <Text style={[styles.monoBlock, { color: palette.text }]}>
                  {JSON.stringify(bundle?.capabilities ?? { status: "Native module unavailable" }, null, 2)}
                </Text>
              </View>

              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.cardHeading, { color: palette.gold }]}>
                  Recent Requested-vs-Rendered Traces ({bundle?.traces?.length ?? 0})
                </Text>
                {(bundle?.traces ?? [])
                  .slice()
                  .reverse()
                  .slice(0, 15)
                  .map((tr, idx) => (
                    <View
                      key={`${tr.timestampMs ?? idx}-${idx}`}
                      style={[styles.traceItem, { borderTopColor: palette.border }]}
                    >
                      <Text style={[styles.traceTitle, { color: palette.text }]}>
                        {tr.sourcePath} · {tr.tierChosen} ·{" "}
                        {tr.probeId ?? `${tr.requested?.profile}/${tr.requested?.phase}`}
                      </Text>
                      <Text style={[styles.traceMono, { color: palette.muted }]}>
                        {tr.renderedEffect}
                      </Text>
                      {tr.waveformStats ? (
                        <Text style={[styles.traceMeta, { color: palette.subtle }]}>
                          timings={JSON.stringify(tr.waveformStats.timingsMs)} amps=
                          {JSON.stringify(tr.waveformStats.amplitudes)}
                        </Text>
                      ) : null}
                    </View>
                  ))}
              </View>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerTitle: { fontSize: 16, fontWeight: "700" },
  headerSub: { fontSize: 11.5, marginTop: 2 },
  closeBtn: {
    width: NOON_TOUCH_TARGET,
    height: NOON_TOUCH_TARGET,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  tabRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
  },
  tabBtn: {
    flex: 1,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    borderBottomWidth: 2,
  },
  tabText: { fontSize: 12, fontWeight: "700" },
  traceBanner: {
    marginHorizontal: 12,
    marginTop: 10,
    padding: 10,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    gap: 3,
  },
  traceTitle: { fontSize: 12, fontWeight: "700" },
  traceMono: { fontSize: 10.5, fontFamily: "monospace" },
  traceMeta: { fontSize: 11 },
  scroll: { flex: 1 },
  scrollContent: { padding: 12, paddingBottom: 32 },
  section: { gap: 12 },
  card: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  cardHeading: { fontSize: 13, fontWeight: "700" },
  monoBlock: { fontSize: 11, fontFamily: "monospace", lineHeight: 16 },
  actionRow: { flexDirection: "row", gap: 8 },
  smallAction: {
    flex: 1,
    minHeight: 40,
    borderRadius: NOON_RADIUS.control,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  smallActionText: { fontSize: 12, fontWeight: "700" },
  traceItem: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    gap: 3,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  modeChip: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  modeChipText: { fontSize: 12, fontWeight: "600" },
  probeRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 8,
  },
  probeHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  probeLabel: { fontSize: 13.5, fontWeight: "600" },
  probeDesc: { fontSize: 11.5, marginTop: 2 },
  playBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
  },
  playBtnText: { fontSize: 12, fontWeight: "700" },
  obsRow: { flexDirection: "row", gap: 6 },
  obsChip: {
    flex: 1,
    minHeight: 30,
    borderRadius: NOON_RADIUS.small,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  obsText: { fontSize: 11, fontWeight: "600" },
  stageBtnRow: { flexDirection: "row", gap: 8 },
  stageBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    minHeight: 40,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
  },
  stageBtnText: { fontSize: 12, fontWeight: "700" },
  bigBlindPlay: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    minHeight: 56,
    borderRadius: NOON_RADIUS.card,
  },
  bigBlindPlayText: { fontSize: 16, fontWeight: "700" },
});
