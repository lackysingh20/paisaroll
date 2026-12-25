# ADR 0317: Android tab icons as four small images, so expo-symbols can go

- **Status:** Proposed. The case only: nothing is built or removed
- **Date:** 2026-12-25
- **Owner:** WS3 (app)

## Context

`expo-symbols` costs every install about 80 KB of JavaScript, mostly a table of Android icon names, and a 976 KB font, two thirds of the app's assets (lane P, day five).

**It is in use, for four icons.** The Android tab bar (`src/app/(tabs)/_layout.tsx`) names its icons with `md="home"`, `receipt_long`, `flag` and `account_circle`. expo-router turns a name into a picture with `expo-symbols`, and throws without it. Lane P's day-five report said that our source doesn't use the package; that was wrong. iOS uses SF Symbols and doesn't need it. Nothing else does: `Icon` has its own two small fonts (ADR 0311).

## Decision (proposed)

Give the Android tabs their icons as pictures through expo-router's own `src` property, which is documented to go together with `sf`: `sf` for iOS, `src` for Android. Then remove `expo-symbols` from `apps/mobile` and `packages/ui`.

- **The pictures** come from the same Material Symbols Rounded font as ADR 0311, at 24 dp in the five Android densities: 4 icons, an estimated 10 to 20 KB together. White on clear, so that the tab bar colours them, as it does now.
- **No new package.** One goes, and with it `@expo-google-fonts/material-symbols` and `sf-symbols-typescript`.

## Against

- **The tab bar can only be judged on a phone:** size, sharpness, tint, and the selected state in light and dark. Neither this container nor jest shows it.
- **A name becomes a file:** a fifth tab would need its icon drawn, not just named.
- **The gain is on disk, more than at start:** the font is read only when the tab bar draws. The 80 KB is part of the JavaScript that every start opens.
- **expo-router lists the package as an optional peer,** so a later `md` icon would fail when the screen opens, not at install. The tab bar's test should check that no icon uses `md`.

## Not chosen

- **`drawable`,** Android's own vector icons: smaller still, but it needs a config plugin and a new native build for each icon.
- **A Metro stand-in for the name table:** the font would stay, and the font is the larger part.

## If accepted

One task for WS3: the pictures, the layout, both `package.json` files and the lockfile, the licence list, and screenshots of the tab bar on an Android emulator in light and dark before and after.
