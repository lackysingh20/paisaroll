# ADR 0311: Icons from two small Material Symbols Rounded fonts, embedded at build time

- **Status:** Accepted (owner decision D2, 2026-12-22, conflict-log 93); the subset and the build script are Proposed
- **Workstream:** WS3

**Decision:** `Icon` in `@paisaroll/ui` draws Material Symbols Rounded on Android and iOS from two static fonts in `apps/mobile/assets/fonts`: `MaterialSymbolsRounded.ttf` (outlined) and `MaterialSymbolsRoundedFilled.ttf`. The `expo-font` config plugin embeds them, as in ADR 0301, so they're there at launch. No npm package is added.

- **Source and licence:** `variablefont/MaterialSymbolsRounded[FILL,GRAD,opsz,wght].ttf`, version 2.978, from [google/material-design-icons](https://github.com/google/material-design-icons) at commit `10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7`. Apache 2.0; the licence is beside the fonts and in the app's licences list.
- **Our changes to it:** only the 28 icons the app uses; axes fixed at weight 400, grade 0, optical size 24; ligatures removed (icons are drawn by code point); renamed, because iOS finds a font by PostScript name and Android by file name; line height set to exactly 1 em, so an icon of size N is N high.
- **Size:** 14,280 bytes for both (6,996 + 7,284). The variable font is 15,235,612 bytes, half of the 30 MB app budget, and React Native can't be relied on to set its FILL axis per icon.
- **Adding an icon:** add its name to `ICONS` in `build-material-symbols.py` (needs Python and fontTools, on a developer's machine only) and run it. It writes both fonts and `packages/ui/src/iconGlyphs.ts`, so an icon that isn't in the fonts fails typecheck. The app then needs a new native build.

**Not chosen:** `expo-symbols`, which can only show SF Symbols on iOS. It stays installed for now: `IconButton` still uses it (WS-3.md, Lane F), and `expo-router` brings it in for the tab bar. **Not chosen:** `@expo-google-fonts/material-symbols`, whose outlined and filled Regular files add about 2.4 MB because they hold every icon.
