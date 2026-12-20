# App design foundations

The Wilderness Almanac app consumes the portable CSS foundations established in the separate `wilderness-landing` repository. Its canonical sources are `src/styles/colors.css` and the general declarations in `src/styles/tokens.css` there. The app keeps local copies, with source comments, so builds require only this repository. Changes to shared foundations should be reconciled with the landing sources deliberately; there is no runtime or package dependency between the projects.

## Ownership and application

- `src/styles/colors.css` holds the shared OKLCH brand anchors, derived palette and light/dark semantic roles. Dialogs and the shared tooltip re-establish these roles even inside a campaign.
- `src/styles/tokens.css` contains portable spacing, type, font, radius, border, shadow, duration and stacking foundations. Website layouts, heading selectors and component defaults are excluded.
- `src/styles/app-tokens.css` holds the approved app adaptations. Use role tokens rather than adding component-specific font sizes or parallel scales.
- `src/styles.css` preserves the existing CUBE layer order and consumes these foundations for app structure and states. Semantic heading level does not determine interface title size.
- `src/styles/landing-footer.css` copies the landing footer's lower section and its consumed base/composition/control rules, scoped to `#app-footer`. It shares the foundation tokens but retains the landing's fluid type, container, forest, spacing and theme-button motion. Home/GitHub navigation replaces the landing links; the invitation/map and Back to top are omitted. Reconcile this copy with the landing's `Footer.astro`, `Logo.astro`, `ThemeSwitch.astro` and shared styles when updating it.

The shared fluid spacing replaces the old fixed names: 4/8/12/16/24/32px correspond to `--space-3xs`, `--space-2xs`, `--space-xs`, `--space-s`, `--space-m` and `--space-l`. These are contextual mappings, not fixed pixel aliases. Use larger steps or pairs only where the layout calls for them. Icons, touch targets, panel bounds, resize interaction thresholds and stable map viewport rules retain independent dimensions. The app’s `--panel-margin` uses shared `--space-3xs-2xs` (4–8px), setting both desktop viewport margins and gaps between panels. Mobile edges remain flush.

## Type and interaction

The app uses local Geist Pixel Square and Geist Sans. The wordmark retains its optical proportions, tracking and line spacing. Sizes below describe the rem tokens at the default root size.

| Role                                        | Face and weight               | Size / line height |
| ------------------------------------------- | ----------------------------- | ------------------ |
| Dialog and campaign titles                  | Pixel Square 400              | 24 / 30 px         |
| Narrow campaign titles, hex and party names | Pixel Square 400              | 20 / 25 px         |
| Panel headings                              | Sans 500                      | 16 / 20 px         |
| Prose, instructions and Journal text        | Sans 400                      | 14 / 21 px         |
| Controls and secondary labels               | Sans 500 and 400 respectively | 12 / 15 px         |
| Metadata, dates and counts                  | Sans 500 with tabular numbers | 12 / 18 px         |

Campaign names use −0.02em tracking in the library and workspace. Keep distances aligned right and reserve the cover slot while artwork decodes. Three 6 × 13 px swatches supplement the palette name. On phones the swatches sit next to the label. Standard and compact controls use 40 and 32 px targets respectively, increasing to 44 px on touch. The five Party metadata shortcuts use 24 px targets (30 px on coarse pointers) to leave more room for the Journal. Token appearance controls retain the standard compact sizing.

Controls, cards, panels and dialogs use the shared medium radius (2px). Deliberate round indicators, hex shapes and thumbnail corners retain their roles. Thin/thick borders, focus, shadows, disabled opacity and animation timing use shared tokens. Stacking tokens apply within isolated contexts. Native dialogs and tooltip popovers keep their browser top-layer behaviour.

Use `src/styles/motion.css` for control and dialog states and `src/ui/motion.js` for short effects triggered by content changes. Arrivals use `--ease-out-3`. Keep focus rings, layout changes, camera gestures and selection immediate.

- `--d-press` (80 ms) moves button contents down 1 px inside a stationary target. Suggestion menus dismiss in the same interval.
- `--d-fast` (120 ms) covers release, hover, artwork, newly revealed content and menu entry from 4 px. A successful copy shows a check in the icon slot for 1.5 seconds.
- `--d-surface` (180 ms) introduces dialogs from 6 px below and incoming views from 10 px along the navigation direction. Nested dialogs share one dim layer. Native close restores focus immediately, with a 120 ms fade where supported.
- `--d-normal` (220 ms) fades the edited Journal row's 8% accent tint. Explicit Find party uses the same duration in the map render loop.

System reduced motion skips decorative effects. Movement controls map effects independently. The party token's existing 400 ms nudge retains its own reduced-motion check. Theme changes suppress intermediate control colours.

## UI schemes and map independence

Dark is the default, independent of system appearance. A small head script restores `wilderness-theme` before the stylesheet and application initialise. `src/ui/theme.js` synchronises the library toggle, global App theme radios in both Settings contexts, browser theme colour, storage events and restored pages. Storage restrictions leave manual switching usable in memory. The app-wide preference belongs to this origin; the landing page's identically named key is stored separately on its own origin.

The library uses shared brand colours. Campaign palette variables live on the body. While the workspace is visible, one CSS rule applies the workspace colour roles to every dialog, including dialogs mounted outside the workspace. Accent, focus and error colours retain the shared brand roles.

`campaignUITheme(seeds, scheme)` in `src/ui/campaign-theme.js` refreshes workspace colours when the palette or scheme changes. Backgrounds, borders and secondary labels take their hue from the ground seed. Primary text uses the element seed. Each tint reaches its own OKLCH chroma limit at seed chroma 0.1 and fades proportionally towards grey below that. Dark backgrounds use lightness 0.155–0.22 and at most 0.026 chroma. Light backgrounds stay at lightness 0.96 with at most 0.012 chroma.

The scene backdrop follows the workspace background. Night adds its usual tint in dark mode. Undiscovered fog tiles share the dark background and border colours from `paletteTheme` in both schemes. Terrain, water and prop colours use the original palette seeds independently of UI tints.

The map’s ground-shadow catcher sits just below tile bases at y=0 to retain contact at low sun angles. The offscreen preview renderer hides this catcher while retaining shadows from props onto the tile, and uses alpha, so tile icons, party portraits and Find party miniatures inherit their themed CSS surface without rerendering on theme changes. Hex previews and campaign thumbnails fit actual geometry, including tall props. Campaign images anchor their enlargement and cover cropping at the top, allowing the base to crop before the treetops. The baked fallback is regenerated from `tools/render-default-icon.mjs` with a transparent canvas. Thumbnail signatures include a cache revision and art style; obsolete previews are discarded.

## Campaign settings

The desktop appearance bar contains the palette picker, Time and a right-aligned Appearance action using the 16px swatches icon. Narrow desktop maps show just the icon for this action. On mobile the icon sits above Expand in both map views and the bar is hidden. The magnifying glass beneath the discovery compass opens **Go to**. Compact landscape layouts place zoom controls beside this pair. Search focuses the close button on mobile and the text field on desktop.

`ui/settings.js` reuses the Appearance dialog for library defaults and campaign settings. Both contexts list App theme, map art style, time of day, palette, time increment and the Animation switch. The segmented highlights and switch thumb slide for 180 ms unless the device requests reduced motion. Changes apply immediately. A small live status label stays below the scrollable controls and names the latest change. Closing with ×, Escape or the backdrop keeps the changes. Appearance and New campaign prevent the library behind them from scrolling.

The library uses the swatches icon for Appearance. The **Import campaign** button sits between the plus and the New campaign label. Its arrow points into the tray. The export arrow points out. Footer links show underlines on hover or keyboard focus.

Palette, time of day and art style are applied together through `campaign-session.appearance`, preserving geography, edits and Undo history. Motion and time increment are validated under `campaignSettings[id]` in browser-local UI preferences. Unset choices inherit library defaults. The theme is global under `wilderness-theme`. Theme-only saves create no campaign UI overrides. Changing UI choices alone does not write campaign content.

Hex Explorer and Party share title typography, portrait frames, metadata columns and spacing. The Party artwork fills 80% of its frame, with the full frame available for interaction. Interactive Party values use the gold accent on hover and keyboard focus. Hex Explorer pairs the selected hex name with **Edit mode** on the right of the bar. On mobile the action uses the Party name pencil icon immediately left of the expand button. Region and Status start the metadata list. The Exploration divider shares its type and rules with the Party Journal period heading. The edit form replaces the contents and changes the bar to **Edit mode** with a close button. Both selection and form actions use three equal columns.

Built-in swatches are native colour inputs. A committed colour change creates a named custom copy while preserving the source; opening or cancelling the colour picker creates none. Library mode retains custom-palette editing and default selection. Campaign mode uses **Use palette**, forks edits to existing presets, and permits rename/delete only for copies created in the current Appearance session. The manager saves completed colour, name and library changes immediately. Selecting a row alone leaves the active palette unchanged.

Pixelart’s resource warning uses the shared tooltip on the option in Appearance and New campaign, with a visually hidden description retained for assistive technology.

The app and landing theme controls use the pinned Pixelarticons lightbulb for the light-mode action and moon for dark mode, at the 16px Settings icon size.

## Visual review and verification

Focused checks cover contrast for bundled and extreme custom palettes, agreement between the loading and rendered backdrops, preference restoration and restricted storage, cross-tab controls, campaign isolation, transparent previews, staged cancellation and fog-safe regeneration. Browser inspection covers overflow, map clearance, panel scrolling and native layering. Emulated mobile checks do not establish physical-device touch behaviour.
