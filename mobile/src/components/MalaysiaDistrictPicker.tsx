import React, { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  getDistrictsForState,
  MALAYSIA_DISTRICTS,
  MALAYSIA_STATES,
  type MalaysiaDistrictEntry,
} from "@shared/src/malaysia-districts";
import type { AppLanguageId } from "@shared/src/prayer-types";
import { getNoonCopy } from "../i18n/noonLocale";
import { playUiMicroTick } from "../services/haptics";
import type { StoredLocationMeta } from "../services/scheduleRepository";
import {
  NOON_FONTS,
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { NoonIcon } from "./NoonIcons";

const REGIONAL_OUTSIDE_MY: readonly StoredLocationMeta[] = [
  {
    lat: 1.3521,
    lng: 103.8198,
    authority: "muis",
    zone: "SG",
    zoneName: "Singapore",
    district: "Singapore",
    state: "Singapore",
    countryCode: "SG",
    countryName: "Singapore",
    timezone: "Asia/Singapore",
    recommendedAladhanMethod: 11,
    locationPrecision: "manual",
  },
  {
    lat: -6.2088,
    lng: 106.8456,
    authority: "kemenag",
    zone: "1301",
    zoneName: "Kota Jakarta",
    district: "Kota Jakarta",
    state: "DKI Jakarta",
    countryCode: "ID",
    countryName: "Indonesia",
    timezone: "Asia/Jakarta",
    locationPrecision: "manual",
  },
];

interface MalaysiaDistrictPickerProps {
  appLanguage: AppLanguageId;
  palette: NoonPalette;
  currentLocation: StoredLocationMeta | null;
  onSelectLocation: (meta: StoredLocationMeta) => void;
  /** Compact height when embedded inside Setup Step 2 */
  maxListHeight?: number;
}

export function buildLocationMetaFromDistrict(
  entry: MalaysiaDistrictEntry,
  zoneOverride?: string
): StoredLocationMeta {
  const zone = zoneOverride ?? entry.zone;
  return {
    lat: entry.lat,
    lng: entry.lng,
    authority: "jakim",
    zone,
    zoneName: entry.state,
    district: entry.district,
    state: entry.state,
    alsoIn: entry.alsoIn ? [...entry.alsoIn] : undefined,
    countryCode: "MY",
    countryName: "Malaysia",
    timezone: "Asia/Kuala_Lumpur",
    locationPrecision: "manual",
  };
}

/**
 * B12: Lets users choose any of Malaysia's 162 districts grouped by 16 states
 * (plus split-district `alsoIn` alternatives and regional Singapore/Jakarta picks),
 * with instant search and >= 48dp touch targets.
 */
export function MalaysiaDistrictPicker({
  appLanguage,
  palette,
  currentLocation,
  onSelectLocation,
  maxListHeight,
}: MalaysiaDistrictPickerProps) {
  const copy = getNoonCopy(appLanguage);
  const [selectedState, setSelectedState] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [pendingSplitEntry, setPendingSplitEntry] =
    useState<MalaysiaDistrictEntry | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const searchMatches = useMemo(() => {
    if (!normalizedQuery) return [];
    return MALAYSIA_DISTRICTS.filter(
      (d) =>
        d.district.toLowerCase().includes(normalizedQuery) ||
        d.state.toLowerCase().includes(normalizedQuery) ||
        d.zone.toLowerCase().includes(normalizedQuery)
    ).slice(0, 30);
  }, [normalizedQuery]);

  const stateDistricts = useMemo(
    () => (selectedState ? getDistrictsForState(selectedState) : []),
    [selectedState]
  );

  const handlePickDistrict = (entry: MalaysiaDistrictEntry) => {
    void playUiMicroTick();
    if (entry.alsoIn && entry.alsoIn.length > 0) {
      setPendingSplitEntry(entry);
      return;
    }
    setPendingSplitEntry(null);
    onSelectLocation(buildLocationMetaFromDistrict(entry));
  };

  const handleConfirmZone = (entry: MalaysiaDistrictEntry, zone: string) => {
    void playUiMicroTick();
    setPendingSplitEntry(null);
    onSelectLocation(buildLocationMetaFromDistrict(entry, zone));
  };

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.searchBox,
          {
            backgroundColor: palette.raised,
            borderColor: palette.border,
          },
        ]}
      >
        <NoonIcon name="location" size={16} color={palette.muted} />
        <TextInput
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setPendingSplitEntry(null);
          }}
          placeholder={copy.locationPicker.searchPlaceholder}
          placeholderTextColor={palette.subtle}
          style={[styles.searchInput, { color: palette.text }]}
          returnKeyType="search"
          accessibilityLabel={copy.locationPicker.searchPlaceholder}
        />
        {query.length > 0 && (
          <Pressable
            onPress={() => setQuery("")}
            style={styles.clearBtn}
            accessibilityRole="button"
            accessibilityLabel={copy.common.close}
          >
            <NoonIcon name="close" size={15} color={palette.muted} />
          </Pressable>
        )}
      </View>

      {/* Split-district zone confirmation (e.g. Bentong -> PHG05 / PHG06) */}
      {pendingSplitEntry && (
        <View
          style={[
            styles.splitCard,
            { backgroundColor: palette.surface, borderColor: palette.gold },
          ]}
        >
          <Text style={[styles.splitTitle, { color: palette.text }]}>
            {pendingSplitEntry.district}, {pendingSplitEntry.state}
          </Text>
          <Text style={[styles.splitBody, { color: palette.muted }]}>
            {copy.locationPicker.splitZoneHint}
          </Text>
          <View style={styles.splitZoneRow}>
            {[pendingSplitEntry.zone, ...(pendingSplitEntry.alsoIn ?? [])].map(
              (z, idx) => (
                <Pressable
                  key={z}
                  onPress={() => handleConfirmZone(pendingSplitEntry, z)}
                  style={[
                    styles.splitZoneBtn,
                    {
                      backgroundColor: idx === 0 ? palette.gold : palette.raised,
                      borderColor: idx === 0 ? palette.gold : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.splitZoneText,
                      { color: idx === 0 ? palette.onGold : palette.text },
                    ]}
                  >
                    {z}
                    {idx === 0 ? ` · ${copy.locationPicker.mainZoneTag}` : ""}
                  </Text>
                </Pressable>
              )
            )}
          </View>
        </View>
      )}

      {/* Search results mode */}
      {normalizedQuery.length > 0 ? (
        <ScrollView
          style={maxListHeight ? { maxHeight: maxListHeight } : undefined}
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
        >
          {searchMatches.length === 0 ? (
            <Text style={[styles.emptyText, { color: palette.muted }]}>
              {copy.locationPicker.noMatch}
            </Text>
          ) : (
            <View
              style={[
                styles.listCard,
                { backgroundColor: palette.surface, borderColor: palette.lineSoft },
              ]}
            >
              {searchMatches.map((entry, idx) => {
                const selected =
                  currentLocation?.district === entry.district &&
                  currentLocation?.zone === entry.zone;
                return (
                  <Pressable
                    key={`${entry.state}-${entry.district}`}
                    onPress={() => handlePickDistrict(entry)}
                    style={({ pressed }) => [
                      styles.row,
                      {
                        backgroundColor: selected
                          ? palette.activeRow
                          : pressed
                            ? palette.raised
                            : "transparent",
                        borderBottomWidth:
                          idx === searchMatches.length - 1
                            ? 0
                            : StyleSheet.hairlineWidth,
                        borderBottomColor: palette.lineSoft,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.rowTitle,
                          { color: selected ? palette.gold : palette.text },
                        ]}
                      >
                        {entry.district}
                      </Text>
                      <Text style={[styles.rowSub, { color: palette.muted }]}>
                        {entry.state} · {entry.zone}
                        {entry.alsoIn?.length ? ` (${entry.alsoIn.join(", ")})` : ""}
                      </Text>
                    </View>
                    <NoonIcon
                      name={selected ? "check" : "chevron-right"}
                      size={16}
                      color={selected ? palette.gold : palette.subtle}
                    />
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>
      ) : selectedState ? (
        /* Step B: Districts inside selected Malaysian state */
        <View style={styles.stateSection}>
          <Pressable
            onPress={() => {
              void playUiMicroTick();
              setSelectedState(null);
              setPendingSplitEntry(null);
            }}
            style={styles.backRow}
            accessibilityRole="button"
          >
            <NoonIcon name="chevron-left" size={18} color={palette.gold} />
            <Text style={[styles.backText, { color: palette.gold }]}>
              {copy.locationPicker.allStatesBtn} · {selectedState}
            </Text>
          </Pressable>

          <ScrollView
            style={maxListHeight ? { maxHeight: maxListHeight } : undefined}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
          >
            <View
              style={[
                styles.listCard,
                { backgroundColor: palette.surface, borderColor: palette.lineSoft },
              ]}
            >
              {stateDistricts.map((entry, idx) => {
                const selected =
                  currentLocation?.district === entry.district &&
                  currentLocation?.zone === entry.zone;
                return (
                  <Pressable
                    key={`${entry.state}-${entry.district}`}
                    onPress={() => handlePickDistrict(entry)}
                    style={({ pressed }) => [
                      styles.row,
                      {
                        backgroundColor: selected
                          ? palette.activeRow
                          : pressed
                            ? palette.raised
                            : "transparent",
                        borderBottomWidth:
                          idx === stateDistricts.length - 1
                            ? 0
                            : StyleSheet.hairlineWidth,
                        borderBottomColor: palette.lineSoft,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.rowTitle,
                          { color: selected ? palette.gold : palette.text },
                        ]}
                      >
                        {entry.district}
                      </Text>
                      <Text style={[styles.rowSub, { color: palette.muted }]}>
                        {entry.zone}
                        {entry.alsoIn?.length ? ` · ${entry.alsoIn.join(", ")}` : ""}
                      </Text>
                    </View>
                    <NoonIcon
                      name={selected ? "check" : "chevron-right"}
                      size={16}
                      color={selected ? palette.gold : palette.subtle}
                    />
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>
      ) : (
        /* Step A: 16 Malaysian states + regional quick picks */
        <ScrollView
          style={maxListHeight ? { maxHeight: maxListHeight } : undefined}
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.groupHeading, { color: palette.muted }]}>
            {copy.locationPicker.malaysiaStatesHeading}
          </Text>
          <View
            style={[
              styles.listCard,
              { backgroundColor: palette.surface, borderColor: palette.lineSoft },
            ]}
          >
            {MALAYSIA_STATES.map((stateName, idx) => {
              const districts = getDistrictsForState(stateName);
              const singleEntry = districts.length === 1 ? districts[0] : null;
              const isCurrentState = currentLocation?.state === stateName;
              return (
                <Pressable
                  key={stateName}
                  onPress={() => {
                    void playUiMicroTick();
                    if (singleEntry) {
                      handlePickDistrict(singleEntry);
                    } else {
                      setSelectedState(stateName);
                    }
                  }}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      backgroundColor: isCurrentState
                        ? palette.activeRow
                        : pressed
                          ? palette.raised
                          : "transparent",
                      borderBottomWidth:
                        idx === MALAYSIA_STATES.length - 1
                          ? 0
                          : StyleSheet.hairlineWidth,
                      borderBottomColor: palette.lineSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.rowTitle,
                      {
                        flex: 1,
                        color: isCurrentState ? palette.gold : palette.text,
                      },
                    ]}
                  >
                    {stateName}
                  </Text>
                  <Text style={[styles.countText, { color: palette.subtle }]}>
                    {singleEntry
                      ? singleEntry.zone
                      : copy.locationPicker.districtCount(districts.length)}
                  </Text>
                  <NoonIcon name="chevron-right" size={16} color={palette.subtle} />
                </Pressable>
              );
            })}
          </View>

          <Text
            style={[
              styles.groupHeading,
              { color: palette.muted, marginTop: 14 },
            ]}
          >
            {copy.locationPicker.otherRegionsHeading}
          </Text>
          <View
            style={[
              styles.listCard,
              { backgroundColor: palette.surface, borderColor: palette.lineSoft },
            ]}
          >
            {REGIONAL_OUTSIDE_MY.map((loc, idx) => {
              const selected =
                currentLocation?.zone === loc.zone &&
                currentLocation?.authority === loc.authority;
              return (
                <Pressable
                  key={`${loc.authority}-${loc.zone}`}
                  onPress={() => {
                    void playUiMicroTick();
                    onSelectLocation(loc);
                  }}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      backgroundColor: selected
                        ? palette.activeRow
                        : pressed
                          ? palette.raised
                          : "transparent",
                      borderBottomWidth:
                        idx === REGIONAL_OUTSIDE_MY.length - 1
                          ? 0
                          : StyleSheet.hairlineWidth,
                      borderBottomColor: palette.lineSoft,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.rowTitle,
                        { color: selected ? palette.gold : palette.text },
                      ]}
                    >
                      {loc.district}
                    </Text>
                    <Text style={[styles.rowSub, { color: palette.muted }]}>
                      {loc.countryName}
                    </Text>
                  </View>
                  <NoonIcon
                    name={selected ? "check" : "chevron-right"}
                    size={16}
                    color={selected ? palette.gold : palette.subtle}
                  />
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: NOON_TOUCH_TARGET,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    paddingVertical: 8,
  },
  clearBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  groupHeading: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  listCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: NOON_TOUCH_TARGET + 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  rowSub: {
    fontSize: 12.5,
    marginTop: 2,
  },
  countText: {
    fontSize: 12.5,
  },
  stateSection: {
    gap: 8,
  },
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: NOON_TOUCH_TARGET,
    paddingHorizontal: 2,
  },
  backText: {
    fontSize: 14.5,
    fontWeight: "700",
  },
  emptyText: {
    fontSize: 13.5,
    textAlign: "center",
    paddingVertical: 20,
  },
  splitCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  splitTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 16,
    fontWeight: "600",
  },
  splitBody: {
    fontSize: 13,
    lineHeight: 18,
  },
  splitZoneRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 2,
  },
  splitZoneBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  splitZoneText: {
    fontSize: 13,
    fontWeight: "700",
  },
});
