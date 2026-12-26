# Noon (ن) Brand System 2.0

**Brand idea:** Prayer, quietly present.  
**Creative principle:** A calm instrument for sacred time—precise enough to trust, restrained enough to disappear.

This guide supersedes visual styling guidance in v1 while preserving its verified product rules, haptic values, event model, and source/freshness semantics. The mark remains a proposed original vector and requires qualified Arabic calligraphic review before production or trademark filing.

## 1. Brand foundations

### Positioning

Noon is a prayer-time companion for phone and wrist. It should feel closer to a finely made timepiece and a quiet printed almanac than a productivity dashboard.

### Design pillars

1. **Quiet precision** — time, authority and freshness are instantly legible.
2. **Sacred restraint** — faith is never reduced to decoration, streaks or moral scoring.
3. **Tactile presence** — haptics communicate without demanding a screen.
4. **Atmospheric duality** — warm paper by day, obsidian/OLED at night; function stays consistent.

### Voice

- Short, factual, calm and localizable.
- Prefer “Zohor in 15 min” and “Cached through 31 Dec”.
- Avoid urgency, guilt, gamification and unsupported religious claims.
- A configured follow-up is “Post-prayer reminder”, never “prayer ending”.

## 2. Identity

### Mark anatomy

The mark combines the bowl of Arabic **nūn**, an ascending horizon, and a zenith dot. It must remain font-independent and must not be mirrored in RTL layouts.

| Rule | Specification |
|---|---|
| Clear space | At least one dot diameter on every side |
| Minimum mark | 24dp digital; 8mm print |
| Minimum lockup | 100dp digital; 28mm print |
| Primary dark use | Gold mark on Obsidian or OLED Black |
| Primary light use | Forest Ink mark on Warm Paper |
| Monochrome | 100% black or white only |

**Do:** use one-color artwork, preserve proportions, and position with generous space.  
**Do not:** mirror, outline, bevel, shadow, gradient-fill, crop the dot, or place over detailed photography.

### Supplied assets

- `assets/noon-mark.svg` — currentColor master mark.
- `assets/noon-lockup-dark.svg` and `noon-lockup-light.svg` — presentation lockups.
- `assets/noon-app-icon.svg` and `noon-app-icon-1024.png` — app-icon masters.
- `assets/noon-horizon-day.svg` and `noon-horizon-night.svg` — atmospheric hero art.
- `assets/noon-icons.svg` — 45-symbol currentColor product icon sprite.

## 3. Colour

### Core palette

| Role | Dark | Light | Purpose |
|---|---:|---:|---|
| Canvas | `#0D1010` | `#F7F5EF` | Primary phone canvas |
| Watch canvas | `#000000` | — | Wear OS OLED surfaces only |
| Surface | `#151A1A` | `#FFFFFF` | Cards and sheets |
| Raised | `#1D2423` | `#EAEDE7` | Selected or nested regions |
| Text | `#F4F1E9` | `#15231E` | Primary text |
| Muted | `#B3BDB7` | `#45574F` | Supporting text |
| Gold | `#E8C680` | `#795714` | Brand, next event, primary action |
| Emerald | `#10B981` | `#006B4F` | Verified state and elapsed progress |
| Error | `#FFB4AB` | `#A92528` | Unavailable/invalid states |

Gold is not a universal decoration. Emerald never means “official” without an explicit source label. Status must always include text or an icon; never rely on colour alone.

### Atmospheric accents

- Pearl Night `#DCE6F5` — moonlight and night illustration only.
- Twilight `#0A0F1F` — launch/hero ambience, not a control surface.
- Horizon Moss `#25372F` — illustration depth and subtle tonal fields.
- Archive Gold `#C7922A` — illustration on light backgrounds; not body text.

## 4. Typography

No fonts are bundled. Use native-first stacks to keep Android, Wear OS and offline documentation reliable.

- **Editorial display:** `Iowan Old Style`, `Palatino Linotype`, `Book Antiqua`, `Georgia`, serif.
- **UI:** `Roboto Flex`, `Roboto`, `Aptos`, `Segoe UI`, sans-serif.
- **Arabic display:** `Noto Naskh Arabic`, `Amiri`, `Geeza Pro`, serif.
- **Arabic UI:** `Noto Sans Arabic`, system Arabic sans-serif.
- All times and countdowns use tabular numerals.

Editorial serif is reserved for brand statements, large moments and documentation. Product controls stay in the UI family. Do not fake Arabic calligraphy with a Latin display font.

## 5. Composition and visual language

### The zenith grid

Layouts use a 12-column grid on wide screens and four columns on compact screens. Key moments may break the grid vertically, but functional content stays aligned. The zenith dot acts as a compositional anchor: one deliberate circle or light source per view, never a field of decorative dots.

### Spacing

Use the 4dp base scale: `0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64`. Default section gaps are 64–96px in brand/editorial contexts and 24–32dp in product contexts.

### Shape

- 8dp: compact elements.
- 12dp: controls.
- 20dp: standard cards.
- 28dp: hero cards and sheets.
- Pill radius: chips only, not every surface.

Avoid nesting rounded rectangles more than two levels deep. Prefer whitespace and one fine divider over another container.

### Illustration and imagery

Illustration is abstract, calligraphic and topographic: horizon silhouettes, sparse celestial forms, tonal depth, no literal mosque clip-art. Photography, when used, should show place, material, light and human scale without staging prayer as lifestyle decoration.

Never place Qur’anic text as a repeating texture, wallpaper, badge or background motif.

## 6. Iconography

Icons use a 24×24 viewBox, 1.75 rounded strokes and `currentColor`. Default display is 24dp on phone and 20dp in compact watch contexts. Touch targets remain at least 48dp.

- Use the supplied domain icons for prayer events and haptic stages.
- Decorative icons are hidden from assistive technology.
- Icon-only controls require an accessible label.
- Do not mix filled third-party icons with Noon's outline family in the same control group.
- Do not mirror the brand mark, sun path or moon semantics in RTL. Directional navigation chevrons may mirror.

## 7. Components and states

### Hierarchy

1. One primary action per region.
2. Gold communicates next/primary.
3. Emerald communicates verified/progress.
4. Raised surfaces communicate selection.
5. Labels explicitly state source, freshness and next-event status.

### Trust model

Source (`official_authority`, `global_api`, `calculated`, `unavailable`) and freshness (`fresh`, `cached_valid`, `expired`) are independent. Never inherit an official badge onto fallback calculations. Never present an expired schedule as verified.

### Touch and focus

- Phone controls: minimum 48×48dp.
- Watch: use platform components and test 192/225/240dp devices.
- Focus rings use `focus` tokens and must remain visible in both themes.
- Use native modal focus management and state restoration.

## 8. Motion and haptics

Motion should clarify transition, never delay access.

| Motion | Duration | Use |
|---|---:|---|
| Quick | 120ms | Micro feedback |
| Standard | 220ms | State transition |
| Emphasis | 320ms | Sheet/hero reveal |
| Express launch | under 400ms target | Warm resume/reduced motion |

Use ease-out for entry and ease-in for exit. Respect `prefers-reduced-motion` and Android reduced-motion settings. No autoplaying decorative loops in functional views.

Haptics remain the v1 970ms non-repeating waveforms. A disabled reminder is different from a zero-minute reminder. If reminders collide within 60 seconds of Waktu, play only the primary Waktu rhythm.

## 9. Accessibility and localization

- Minimum text contrast is WCAG AA; controls and focus indicators target 3:1 against adjacent colours.
- Verify actual rendered gradients and overlays, not only solid token pairs.
- TalkBack should read a prayer row as a single semantic unit.
- Use start/end layout properties and bidi isolation for numeric times.
- Support long translated labels and font scaling without truncating prayer identity or time.
- Arabic copy, the mark and sacred-content usage require qualified review.

## 10. Release governance

Before release:

1. Run token parity checks across CSS, DTCG, TypeScript and Kotlin.
2. Validate JSON and build native exports.
3. Test dark, light, OLED and ambient states.
4. Test TalkBack, keyboard focus, RTL, font scaling and reduced motion.
5. Review source/freshness truthfulness, cache rollover and travel-zone handling.
6. Test real Wear OS hardware for tile fit, burn-in, complications and haptics.
7. Obtain calligraphic, religious-content and trademark review.

See `COMPATIBILITY.md` for implementation details and `index.html` for the interactive reference.
