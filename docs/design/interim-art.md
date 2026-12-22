# Interim art: what is used, where, and whose it is

> **Status:** 2026-12-22, lane D of batch 7. It stands in until the commissioned art of [art-direction.md](art-direction.md) arrives (conflict-log 97). The owner named the identity objects; **every other choice is PROPOSED**.

The files are in `apps/mobile/assets/art/`: `<name>.webp`, `<name>@2x.webp` and `<name>@3x.webp`. `apps/mobile/src/features/art/sources.ts` says which goes where. `art.test.tsx` beside it fails if a file misses a size or isn't used. Every picture is credited (once for its three files) in `assets/art/credits.json`, which the app shows under You → Licences and [asset-credits.md](asset-credits.md) is made from; `scripts/art-credits.mjs` checks it.

**Size:** 30 pictures, 90 files, **473,512 bytes (0.45 MB)** of the 4 MB budget, all three densities counted. The animations beside them are WS3's and not counted here.

## 1. Where each one goes

| Place | Shows | File |
|---|---|---|
| Empty: no spends (P-Spends) | A blank notepad | `spiral-notepad` |
| Empty: no goals (P-Goals) | A target | `bullseye` |
| Empty: insights not ready (P-Insights tiles) | A magnifying glass | `magnifying-glass-tilted-left` |
| Empty: no bills (P-Bills) | A bell: the screen offers reminders | `bell` |
| Empty: no badges yet (P-Rewards) | A medal with a star, above the locked badges until one is earned | `sports-medal` |
| Empty: statement upload (P-StmtUpload) | An open folder | `open-file-folder` |
| Empty: no coins yet (P-CoinHistory) | A star | `star` |
| Offline, on every screen that had the offline icon | A cloud | `cloud` |
| Something went wrong, on every screen that had the error icon | A toolbox | `toolbox` |
| Goal: emergency fund | A ring buoy | `ring-buoy` |
| Goal: new phone | A phone | `mobile-phone` |
| Goal: trip | A suitcase | `luggage` |
| Goal: bike | A scooter, as on paisaroll.com | `motor-scooter` |
| Goal: wedding | Flowers, not a ring (no luxury props) | `bouquet` |
| Goal: education | Books | `books` |
| Goal: something else | A wrapped gift | `wrapped-gift` |
| Identity: The Rookie | A backpack | `backpack` |
| Identity: The Grinder | Bricks | `brick` |
| Identity: The Strategist | A map | `world-map` |
| Identity: The Money Master | A potted plant | `potted-plant` |
| Identity: The High Roller | A mountain | `mountain` |
| P-CheckIn `your_week` | A calendar page without numbers | `spiral-calendar` |
| P-CheckIn `spending` | Shopping bags, as on paisaroll.com | `shopping-bags` |
| P-CheckIn `win` | A star | `star` |
| P-CheckIn `try_next` | A light bulb | `light-bulb` |
| P-CheckIn `coming_up` | A bell | `bell` |
| P-MonthlyRead `headline` | A seedling | `seedling` |
| P-MonthlyRead `numbers` | Three plain bars | `bar-chart` |
| P-MonthlyRead `report_card` | A clipboard | `clipboard` |
| P-MonthlyRead `money_type` | A mirror | `mirror` |
| P-MonthlyRead `next_month` | A compass | `compass` |
| P-Welcome hero | The paisaroll.com town | `welcome-town` |

## 2. Sizes and themes (PROPOSED)

| Use | Object | Disc behind it |
|---|---|---|
| Goal card | 28 | 40 |
| Empty states and story cards | 80 | 112 |
| Identity (P-Reveal, P-LevelUp) | 120 | 168 (limit: 200) |
| Welcome | Full width, 16:9, corner radius `xl` | None: the picture has its own background |

The disc is `tint` in both themes, which is `surface.raised` in dark. The light theme has it too because the cloud is almost white. A graduation cap (education) and an umbrella (emergency fund) were tried and dropped: both nearly vanish on the dark disc.

Every picture is decoration and hidden from screen readers. They fade in once through `ArtImage` (not with Reduce Motion) and then stay still.

## 3. What was considered

- **The small 3D icons on paisaroll.com are Microsoft's Fluent Emoji 3D**, not our own drawings. `bags`, `food`, `home`, `popcorn`, `qmark`, `scooter` and `coin` were compared with the originals on 2026-12-22: the mean difference per colour channel is under 3 of 255, which is what resizing and compression leave. The app therefore uses the larger originals and credits Microsoft. The licence allows the website's use too, but asks for its copyright notice to be kept.
- **The site's character isn't used for the identities.** There are five pictures of him, by mood, not by identity: the site shows one for the first two identities and another for the other three. Two of the five (shocked, slumped) break art-direction.md §2.4.
- **3dicons isn't used.** Its licence file could not be read from the build session, and the rule is to read it first. Fluent Emoji alone also keeps to one family.
- **No LottieFiles animation** is used: every place here is a still.
- Fluent Emoji 3D is published at 256 px only, so the identity objects are 256 px at 3x.

## 4. Credits

| File | Source | Author | Licence | What we changed |
|---|---|---|---|---|
| `backpack` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Backpack/3D/backpack_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 120, 240 and 256 px (256 is the original; there is no larger one); PNG to WebP |
| `bar-chart` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Bar%20chart/3D/bar_chart_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `bell` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Bell/3D/bell_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `books` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Books/3D/books_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 28, 56 and 84 px; PNG to WebP |
| `bouquet` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Bouquet/3D/bouquet_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 28, 56 and 84 px; PNG to WebP |
| `brick` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Brick/3D/brick_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 120, 240 and 256 px (256 is the original; there is no larger one); PNG to WebP |
| `bullseye` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Bullseye/3D/bullseye_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `clipboard` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Clipboard/3D/clipboard_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `cloud` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Cloud/3D/cloud_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `compass` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Compass/3D/compass_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `light-bulb` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Light%20bulb/3D/light_bulb_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `luggage` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Luggage/3D/luggage_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 28, 56 and 84 px; PNG to WebP |
| `magnifying-glass-tilted-left` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Magnifying%20glass%20tilted%20left/3D/magnifying_glass_tilted_left_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `mirror` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Mirror/3D/mirror_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `mobile-phone` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Mobile%20phone/3D/mobile_phone_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 28, 56 and 84 px; PNG to WebP |
| `motor-scooter` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Motor%20scooter/3D/motor_scooter_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 28, 56 and 84 px; PNG to WebP |
| `mountain` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Mountain/3D/mountain_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 120, 240 and 256 px (256 is the original; there is no larger one); PNG to WebP |
| `open-file-folder` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Open%20file%20folder/3D/open_file_folder_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `potted-plant` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Potted%20plant/3D/potted_plant_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 120, 240 and 256 px (256 is the original; there is no larger one); PNG to WebP |
| `ring-buoy` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Ring%20buoy/3D/ring_buoy_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 28, 56 and 84 px; PNG to WebP |
| `seedling` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Seedling/3D/seedling_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `shopping-bags` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Shopping%20bags/3D/shopping_bags_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `spiral-calendar` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Spiral%20calendar/3D/spiral_calendar_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `spiral-notepad` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Spiral%20notepad/3D/spiral_notepad_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `sports-medal` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Sports%20medal/3D/sports_medal_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `star` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Star/3D/star_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `toolbox` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Toolbox/3D/toolbox_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 80, 160 and 240 px; PNG to WebP |
| `welcome-town` | https://paisaroll.com/assets/hero/city-d.webp | PaisaRoll | Owned by PaisaRoll; rights confirmed by the owner (conflict-log 97, Q40) | Resized from 1920 × 1080 to 361, 722 and 1083 px wide; re-encoded as WebP |
| `world-map` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/World%20map/3D/world_map_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 120, 240 and 256 px (256 is the original; there is no larger one); PNG to WebP |
| `wrapped-gift` | https://github.com/microsoft/fluentui-emoji/blob/main/assets/Wrapped%20gift/3D/wrapped_gift_3d.png | Microsoft Corporation (Fluent Emoji 3D) | MIT | Resized to 28, 56 and 84 px; PNG to WebP |

### Fluent Emoji licence

Read on 2026-12-22 at https://github.com/microsoft/fluentui-emoji/blob/main/LICENSE.

```
MIT License

Copyright (c) Microsoft Corporation.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE
```
