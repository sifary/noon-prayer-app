# Noon 2.0 Compatibility Notes

## Compatibility strategy

Noon 2.0 is a **visual and governance refresh**, not a breaking token migration. The established public token names, 970ms haptic arrays, event keys and naming presets are preserved so existing Android, React Native and web implementations can adopt the new assets and guidance incrementally.

## Included exports

| File | Intended use | Notes |
|---|---|---|
| `tokens/noon.dtcg.json` | Design-token tools | DTCG-shaped values with explicit sRGB colour objects |
| `tokens/noon.tokens.json` | Platform-neutral source | Human-readable source including motion, haptics and localization |
| `tokens/noon.ts` | TypeScript / React Native | Read-only `as const` object; no runtime dependency |
| `tokens/NoonTokens.kt` | Android / Compose | Native `Color`, `dp`, `sp`, timing and amplitude values |
| `tokens/noon.css` | Web prototypes | Dark default, light override, focus and reduced-motion styles |
| `assets/noon-icons.svg` | Web SVG sprite | 45 `currentColor` symbols on 24×24 viewBoxes |

## Adoption

1. Keep `noon.tokens.json` as the product-level source of truth.
2. Use `noon.dtcg.json` only where the consuming tool supports the current DTCG colour object syntax.
3. Treat generated TypeScript, Kotlin and CSS exports as build artifacts in a production token pipeline.
4. Preserve public token names until a separately versioned migration introduces semantic aliases.
5. Load the SVG sprite once and reference symbols with `<use href="...#symbol-id">`.

## Known boundaries

- Native Material themes still require mapping these values into application theme objects.
- CSS components are reference primitives, not a production component library.
- The token files do not encode every editorial-only accent used by the style guide; Pearl Night, Twilight and archive illustration tones are brand-art values, not functional UI tokens.
- `font` values describe preferred stacks; fonts are intentionally not bundled.
- Android exact alarms, notification channels, Wear OS tiles and complication rendering remain platform implementation concerns.
- SVG `<use>` behavior varies when cross-origin; serve the sprite from the same origin or inline it.

## Validation performed

- JSON parsing for both token JSON files.
- XML parsing for all supplied SVG assets and the symbol sprite.
- File-level parity review for colour values, typography, spacing, radii, motion and haptics.
- Browser syntax and interaction check for the offline guide.

Production acceptance still requires Android/Compose compilation, React Native integration, accessibility testing, RTL testing, and physical Wear OS verification.
