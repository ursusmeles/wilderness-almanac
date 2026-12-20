# Development guide

Wilderness Almanac uses JavaScript ES modules, Vite and pinned Three.js 0.160.1.
The DOM UI stays framework-free; campaign maps use React 19.3.1 and React Three
Fiber 9.8.2 for retained chunk ownership. Generation and campaign data are
independent of the DOM and Three.js.
IndexedDB stores browser campaigns; an optional Node/SQLite API stores explicit
account copies. See [project state](PROJECT_STATE.md), [repository instructions](../AGENTS.md),
and the [user guide](USER_GUIDE.md).

## Setup and verification

Use Node.js 24 or later. Install frontend dependencies with `npm ci`; start Vite
with `npm run dev`. The browser-only app needs no environment variables. Backend
work additionally needs `npm ci --prefix server`; see [self-hosting](SELF_HOSTING.md).

| Command                         | Purpose                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------- |
| `npm run lint`                  | ESLint correctness and unused-variable checks across application, backend, tests and tooling |
| `npm run typecheck:incremental` | Scoped JSDoc/`@ts-check` verification for the incremental renderer and its integration tests |
| `npm run format:check`          | Check Prettier formatting                                                                    |
| `npm test`                      | Frontend Node tests                                                                          |
| `npm run test:animals`          | Animal encounter compatibility, context, Weight and replay checks                            |
| `npm run audit:animals`         | Repeatable animal distribution and full-map fauna audit                                      |
| `npm run demo:animals`          | Export the animal demo as one self-contained HTML file in `dist/`                            |
| `npm run test:exploration`      | Visit odds, solo animals, elevation, monsters, people, locations and items                   |
| `npm run audit:exploration`     | Category, POI, relationship and shared-map encounter audit                                   |
| `npm run demo:exploration`      | Export the combined exploration demo as a self-contained HTML file                           |
| `npm run test:server`           | Backend auth, SQLite, proxy and backup tests                                                 |
| `npm run build`                 | Build application and website map embeds                                                     |
| `npm run preview`               | Serve the production build                                                                   |
| `npm run test:e2e`              | Production-build desktop and mobile browser tests; build first                               |
| `npm run test:account`          | Source-served account dialog tests with mocked HTTP                                          |
| `npm run test:storage`          | Source-served real IndexedDB tests                                                           |
| `npm run test:workspace`        | Source-served journal pagination, panel and workspace checks                                 |
| `npm run check`                 | Frontend lint, formatting, Node tests, build and desktop/mobile browser tests                |

Install browser binaries with `npx playwright install chromium`. For a focused
Node check use `node --test tests/NAME.test.js`; for a browser subset pass a spec
and `--project=desktop` or `--project=mobile` to `npm run test:e2e --`.
`check` does not include backend, account or storage suites; run those separately.
`npm run format` rewrites formatting across the repository; prefer formatting only
touched files during focused work.

Prefer focused checks while editing. Broad suites and builds are appropriate for
explicit requests or substantial risk, once changes settle. Report actual checks
and limitations. Browser viewport emulation does not verify physical-phone touch
behavior or hardware performance.

The `PR checks` workflow runs lint and formatting for non-draft pull requests,
cancels superseded runs and has a five-minute job limit. It installs no browsers
and runs no builds or test suites. Behaviour checks are selected locally from
the [verification skill](../.agents/skills/verify-twa/SKILL.md); a green PR check
alone does not establish that a feature works.

The manually dispatched workflow in `.github/workflows/checks.yml` runs lint,
formatting, frontend/backend Node tests, build, account checks and desktop browser
tests. Broad automatic push runs and mobile CI runs remain paused. Storage checks
are available separately and are not part of that workflow. Browser suites use one
worker; map tests use software WebGL, a 20-minute overall limit, and ignored trace,
screenshot and HTML-report directories. Map checks request reduced motion by default;
renderer and navigation suites explicitly exercise motion and transitions.
Do not poll Actions after pushing.

### Review scope and cost

Follow the change-sized verification and review rules in [AGENTS.md](../AGENTS.md).
Cosmetic edits use diff review and focused visual inspection where useful; shared
layout changes also get a relevant narrow-screen inspection. Behaviour changes
use the smallest relevant checks. Saving/imports, replay, renderer lifecycle and
broad refactors warrant their corresponding regression checks once changes settle.
Avoid new tests for margins or copy, repeated builds, and repository-wide cleanup
during ordinary feature work.

Substantive work gets one independent review of the changed area when an
authorized review service or tool is available. Require evidence, impact and a
remedy for concrete regressions, unmet requirements or material architecture
problems. Unrelated cleanup remains a follow-up; file length alone is not a
failure. Fix accepted findings, rerun affected checks, and re-review only if the
fix adds substantial logic or leaves a concrete concern unresolved. Report an
unavailable reviewer or incomplete check instead of claiming it passed.

`.coderabbit.yaml` configures quiet, manually requested reviews with automatic
and per-push reviews disabled. The GitHub App must be installed on the repository
for this configuration to take effect; adding the file does not install it.
When review is authorized, request `@coderabbitai review` once on a ready,
substantive PR. Cosmetic edits do not need it. See the
[CodeRabbit configuration reference](https://docs.coderabbit.ai/reference/configuration).

ESLint rejects direct UI, renderer, persistence-adapter and Three.js imports in
world/campaign core modules, including literal dynamic imports, and direct use
of `document`, `window` or `navigator` there. These checks enforce module boundaries
without model review; they do not replace behaviour or renderer fixture checks.

## Architecture

| Area                                                              | Responsibility                                                                                          |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `src/generation.js`                                               | Public generation and campaign-editing API                                                              |
| `src/map-data.js`, `src/generation/`                              | Topology, deterministic world pipeline, placement, dressing and numeric geometry                        |
| `src/application/`                                                | Campaign validation, session actions/history, fog, party, journal, palettes and account synchronization |
| `src/persistence/`                                                | IndexedDB transactions, revisions, recovery and account HTTP client                                     |
| `src/rendering/`                                                  | Three.js meshes, materials, lighting, picking, controls and motion                                      |
| `src/ui/`                                                         | DOM tools, dialogs, preferences, navigation, thumbnails and lazy map entry                              |
| `src/main.js`                                                     | Library boot, settings, route handling and the entry shell                                              |
| `src/campaign-workspace.js`                                       | Lazily mounted session, inspectors, journals, map commands and preview requests                         |
| `server/`, `functions/api/`, `compose.yaml`                       | Optional SQLite API, Cloudflare proxy and container deployment                                          |
| `src/hero-embed.js`, `embed/hero/`, `tools/hero-scene-plugin.mjs` | Website hero embed and build-time scene data                                                            |
| `tests/`, `e2e/`                                                  | Numeric/unit regressions and browser behavior                                                           |

Keep Three.js behind the lazy `src/ui/map-view.js` entry. The menu and Inspector
share a still-preview renderer; do not introduce per-hex WebGL contexts. Mesh
builders stay independent of browser lifecycle. `prop-batches.js` writes component
transforms, index expansion and packed foliage directly into final batch buffers;
source arrays stay unchanged and component geometries are disposed once. Packing
also accumulates bounds from the final Float32 positions and computes the exact
bounding sphere with one radius pass. Pixel crown/dressing templates share read-only
typed arrays, not geometries or attributes; far crowns feed those arrays directly
to the batch writer. Transform meshes or owned output buffers, never template-backed
geometry in place.
Scene, controls, geometry, materials, textures, preview jobs and listeners each have
explicit disposal owners.

`generateWorld(seed, { preferences, generatorVersion })` creates plain world data;
`generateDressing(world, variant)` creates cosmetic descriptors; `prepareMap(world,
dressing)` creates numeric renderer data. `campaignWorld` and `campaignDressing`
resolve edits and locks over the generated base. Use named random streams.

`prepareMap` remains eager by default. Campaigns opt into `deferRiverSurfaces`:
river/mouth tiles carry plain, cloneable descriptors with owned numeric inputs.
`generation/river-surface-cache.js` resolves the exact triangulation once per
descriptor through a WeakMap. Shallow source/fog copies share it; undiscovered
fog tiles omit it. Terrain, ground/beam lighting, selection rings and party height
resolve surfaces when needed, including required neighbouring surfaces. Snapshots
flush all queued chunks. This moves work, not geometry detail: shared boundaries,
triangle order, bevels and clipped water remain unchanged. River triangulation
reuses sector lattice samples and skips island-bank comparisons for empty island
fields; it retains the cross-sector lookup and first-encounter ordering.

Mountain preparation uses a weak world/dressing identity cache guarded by value
snapshots of every consumed topology, shape and revision input. Dressing placement,
locked-prop adjustment and map preparation reuse the numeric work, while every
caller receives independent mutable maps and arrays. In-place input edits invalidate
the cache; custom ridge closures bypass it. Nothing is added to saved dressing.
When adding mountain inputs or output fields, update both the signature and copying
logic and retain uncached-output/mutation tests.

Only generator **10** is supported. The number remains explicit in campaigns and
shared URLs; unsupported versions are rejected. Refactors must preserve current
world/dressing hashes and visuals. Future intentional generation changes require
a version decision. There is no runtime spreadsheet dependency: rules and names
come from `src/data/world-rules.json`.

The session owns campaign actions, selection and at most 20 Undo states. Derive and
validate complete edits before one commit/save; multi-edit remains atomic. Failed
persistence keeps live edits and history available for retry/download. Palette
changes survive hex Undo; navigation guards unsaved form drafts.

## Campaign library

The library renders saved metadata and actions as soon as storage resolves.
Until then the count is pending and the list reserves space. A direct campaign
route keeps the library out of layout, including its footer images.

Keep the startup graph small. The library uses `application/campaign-records.js`
for validation, creation and export. The library import action loads
`application/campaigns.js` to replay edits and validate dressing. Valid files
are saved as separate campaigns with new IDs, independently of Appearance.
The generator number lives in
`generation/generator-version.js`. Library validation uses the IDs in
`data/exploration-ids.json` without loading encounter generators. Regenerate
them with `node tools/generate-exploration-ids.mjs` after changing animal or
monster rules and run `node --test tests/campaign-exploration.test.js`.
The engine's resolved activities include site-specific actions.

`ui/library-summaries.js` gets water ratios and fallback icons from an existing
world or the optional `wilderness-almanac:library-summaries` IndexedDB cache.
A digest covers generator version, seed, normalized preferences and the structural
fields used by `campaignWorld`. Keep `campaignWorldInput` in sync with those fields.
A single worker handles visible misses one at a time. Leaving or rerendering the
library discards outstanding requests. A blocked worker leaves a dash until a
campaign opens. The thumbnail cache and bundled fallback work independently.
Campaign saves, recovery and exports do not depend on either cache.

## Campaign entry

Campaign entry commits the workspace loading shell before importing the renderer
or generating the world. The shell applies the incoming campaign's palette before
painting, then restores panel sizing and the campaign title,
conceals retained canvas/details without collapsing their boxes, and paints before
synchronous preparation starts. A static inline SVG hex grid fills the map box.
The screen-reader status becomes a visible “Preparing map…” after 800 ms.
After eight seconds without terrain, a native Back to campaigns link outside
the inert workspace lets the user leave even during an unresolved import.
The first terrain draw signals `terrainready` to clear both timers and the
visible feedback. The grid remains below the permanently transparent WebGL
canvas until the renderer draws the settled map. No opacity
mode switch or additional observer is needed. The CSS background matches the
campaign's palette, lighting and UI scheme before the renderer loads; UI and
renderer share the numeric night tint. It needs neither renderer imports nor WebGL, and the shell restores its
markup on retry if a WebGL error replaced it with a message. The grid uses the
initial camera projection and horizontal span from `map-framing.js`, rather than
an arbitrary hex size. Projection tests keep the static SVG in sync with the
camera constants on desktop and mobile.

After that paint opportunity, the app requests the workspace and map view on
campaign entry. Map preparation can run while the renderer loads. For a new
seed link, start the renderer request before generating the initial world and
saving its campaign record. Observe rejection immediately and pass that same
promise and base world to entry. `prepareCampaignEntry` waits for both data and
renderer before `session.openPrepared` commits an active entry. Synchronous
`session.open` uses the same commit path.

Only one view participates in layout. Navigation
remains queued; failed imports or WebGL setup return to the menu with controls
restored. The shell ends after `setMap` schedules rendering, not after all chunks
finish. Direct campaign URLs suppress the library before the app module starts
and open the shell before storage initialization; startup does not render library
cards or animate from the library. Invalid routes/replays and failed loads restore
the library. Creation starts the renderer import alongside preview preparation
after the dialog can paint. Create pauses preview builds until the shell takes
over. Entry can reuse the plain base world, edited world, dressing and deferred
layout when seed, version, preferences and variant match and there are no edits.
The preview and workspace always own separate WebGL resources.

Back restores focus to the originating campaign button when available.
The renderer suspends before the session saves. It closes the frame gate,
stops motion, cancels gestures and queued frames, then clears the incremental
scheduler and its retained records. A successful entry resumes with the new
campaign's motion preference and a fresh map scope. The WebGL context survives.

`ui/deferred-map-work.js` starts optional previews only when the workspace is
visible, the shell has closed and the main canvas is ready. A single queue
serializes access to the shared still renderer, prioritizing the discovery
window, visible inspectors and the chosen cover. Held pointers and the golden
reveal block new jobs. After map readiness or input, visible previews wait
32 ms for selection changes to settle and use a 50 ms idle timeout. Background
work waits 180 ms and alternate covers wait for 1.2 seconds of quiet.

The discovery window and Inspector check the shared tile cache before queuing
a render. While loading, `ui/blank-tile.js` projects a bare tile with the map's
camera and palette. Cache these projections by visible height and surface for
the current palette only. Always use the tile from the visible layout.
Fog projections have separate identities. Back and replacement requests
cancel stale results, including unfinished readbacks.

Check the campaign, artwork identity and current selection again after image
decode. Library covers retain the tower fallback or the matching decoded image
until the replacement is ready. Inspector and party slots keep their dimensions
while waiting. Clear an obsolete image immediately when selection or visibility
changes. Creation keeps the last valid preview on input changes and failed
refreshes, with a stale label or Retry. Only a matching preview can be reused.

Only the preview renderer preserves its drawing buffer. A WebGL fence lets
the page yield while GPU work completes. Canvas blob encoding and FileReader
produce the same PNG data URLs as the existing thumbnail cache. Export
snapshots remain synchronous. The party icon uses its CSS width with
the renderer's pixel ratio and keeps its SVG fallback until ready.

## Interface feedback

The view transition commits layout once. Never await decorative completion
before accepting input. Back restores the library scroll offset and originating
card. Direct entry skips the transition. Use `ui/motion.js` for cancellable
reveals and `ui/copy-feedback.js` for the transient check after a successful
copy. Release busy controls even if the user left before the promise resolved.

Mark foreground actions busy immediately. The local progress line waits 180 ms.
`ui/save-status.js` measures the entire pending local write queue, showing
Saving… after 800 ms without resetting the timer on each edit. Keep failures
independent for campaigns and preferences. Retry and download remain available
when local persistence fails. Account transfers are explicit. Only describe a
local copy as saved after its writes have settled successfully, and distinguish
it from a confirmed account response.

## Journal updates

The journal toolbars stay mounted. `ui/journal-rows.js` reconciles entries
by ID and keeps up to three 50-entry pages in the Party Journal. Hidden
journals consume the latest state on reveal. When reading older entries,
preserve the first visible entry and its offset across updates. Follow the
end only when already there or explicitly navigating. Restore focus to a
surviving action or neighbour after edits and deletions.

## Incremental campaign rendering

`src/ui/campaign-map-view.js` extends the shared entry with `createIncrementalMapRenderer` for interactive creation
previews and `createCampaignMapRenderer` for the campaign's transparent canvas and
opaque snapshots. Inspector thumbnails, party previews and website embeds retain
the synchronous `createMapRenderer`. React/Fiber stay
behind this lazy entry; there is one WebGL context per renderer, not one per chunk.

New-campaign previews start with the centre hex and its immediate neighbours, then
build and animate the remaining chunks. They defer numeric river surfaces like
campaign maps, honour the default Movement preference and reduced motion, and
preserve pan/zoom between generations. Preview status observes canvas state and
reports ready only once geometry and arrivals settle; editing and creation do not
wait for that optional presentation. Replacing the seed or art style cancels the old
chunk queue; closing the dialog or creating a campaign disposes the preview owner.

Fog toggles apply directly after the unsaved-edit guard, without the two-frame
feedback wait in `mapAction.run`. Missing chunks are scheduled by the renderer;
cache hits and restrictive concealment apply in the same task. Keep the paint
opportunity for heavy synchronous actions such as regeneration. Browser checks
assert switch and renderer state immediately after dispatch, before yielding.

`incremental-builds.js` groups the saved party hex and its existing immediate
neighbours into one initial chunk. It draws fully visible, without arrival
materials, and gets a paint opportunity before other geometry builds. The rest
of the map keeps axial 4×4 chunks. Each campaign entry supplies a fresh scope.
The partition stays fixed within that scope while topology matches. Each chunk
caches the source and latest fog view. An edit compares the full prepared tiles,
including shared edges, props and deferred surface inputs. Unchanged chunks
keep their geometry. An invalidated record can remain mounted until the next
complete geometry, lights and picker replace it. Only lighthouse beams and
Pixelart city glow depend on other tiles and need refreshing on retained records.

An 8 ms cooperative budget applies between groups of river lattice rows,
terrain, groups of props, tiles and material batches. Only one mesh iterator
can be open at a time. After the starting batch paints, the scheduler yields
to input between slices and the renderer can combine multiple commits in one
frame. Individual operations and scene
commits can exceed the budget. Cancellation closes the iterator and disposes
unfinished geometry. Snapshots drain the same builders synchronously.

Fog signatures include neighboring visibility for
river banks, shorelines and shared edges. Restrictive updates detach stale chunks
and picking targets synchronously, including when only a neighbour becomes hidden.
Exploration retains mounted terrain and its picker until each replacement is ready,
then swaps it atomically without replaying arrivals on already known terrain.
Concealment compares against the mounted record, so interrupted builds cannot expose
stale geometry. A style change invalidates both slots. A new entry, topology
change or return to the menu cancels pending work and clears all records.
Before each slice, camera matrices refresh and pending chunks are scored once
against conservative projected footprint/height bounds. Viewport intersections
rank first, then distance to the centre, with deterministic chunk-ID ties. This
follows initial party focus and subsequent pan/zoom; it is scheduling, not culling.
All chunks still build, including offscreen shadow/light dependencies.

`selection-outlines.js` caches numeric outlines per cell and checks the surface,
height, shape and position on reuse. A temporary triangle index accelerates
surface sampling without changing face order. Refreshing the picker keeps the
combined geometry while the selection and outlines match. The Inspector computes
legal road exits when editing starts and when relevant draft fields change.

The controls and CSS own canvas dimensions. After Fiber configures the shared
renderer, the controls restore its current viewport and remove fixed inline
canvas dimensions. Panel and window resizes must keep the displayed canvas and
pointer coordinate space aligned. Divider drags apply the latest position
once per animation frame and flush the last movement on release. The controls
measure the host and update projection. The renderer applies changed drawing
buffer sizes just before clearing and drawing. Camera changes and partial
chunk commits re-pick the last valid mouse position. Wheel and pinch anchor
at the pointer and midpoint respectively. Keyboard and buttons use the centre.
The mobile token and Explore or View buttons sit 2px apart. Their 44px-tall
touch targets meet halfway across the gap and extend beyond the outer edges.
If a second finger lands on the action or map during a press, the
overlay hands both pointers to the map controls for a pinch. A single tap
still activates the button. Browser zoom remains available outside the map.

While dragging, the party piece uses the map picker once per frame with new
pointer input. The overlay draws a thin white outline around the destination
hex. Releasing within three CSS pixels of the preview
keeps its destination at shared edges. A release outside the map cancels the move.
Opening the party inspector can resize the map, so selection waits until
release and the destination is resolved against the original layout.

`retained-chunk-scene.js` mounts memoized chunk primitives through an R3F portal.
Primitives use record-identity keys so an outgoing fog record can remain mounted
under its arriving replacement. The build cache owns geometry disposal; React owns attachments. The existing
renderer still owns controls, camera framing, ambient motion, shadows and the party
overlay. `incremental-map-builds.js` supplies complete projected cell metadata
immediately, caches pickers per chunk, and updates feature lights during partial
reveals using the full target layout for clipping. Partial commits refresh picking
without cancelling gestures or changing camera framing. The canvas exposes
`data-renderer="fiber-retained"`, `data-render-state` and `aria-busy` for inspection.
The state distinguishes geometry `building`, presentation `settling`, and `ready`.
Campaign snapshots composite the background and transparent canvas into a separate
2D canvas, keeping PNGs opaque without modifying the live scene. Explicitly
transparent preview snapshots remain transparent. Browser compositing can round
antialiased edge channels differently from the former opaque WebGL background;
compare decoded pixels rather than assuming byte-identical PNGs across those paths.

`chunk-transitions.js` reveals individual hexes with a 120 ms quartic ease-out rise
and fade, starting about six CSS pixels below their resting position. Geometry and
4×4 batches remain intact. Within each ready chunk, the closest hexes start first,
8 ms apart: at most 120 ms of stagger, not a whole-map queue. Each retained record
only arrives on its first presentation. Switching between cached full-map and fog
views restores settled terrain in the same task, including interrupted first arrivals.
Replacements containing known terrain also skip arrivals; concealment stays instantaneous.
Movement off and reduced motion skip arrivals, and disabling motion settles an
active arrival on the next frame. Each new arrival anchors its clock after the
first frame's render submission, so initial shader/setup cost does not consume
its rise. Subsequent frames advance by at most 32 ms of animation time, so a
long chunk build stretches the arrival instead of skipping its intermediate
positions. The nominal duration remains 120 ms per hex, but elapsed wall time
can be longer under load. This is a CPU submission boundary, not a guarantee
of GPU completion or smooth frames under load.

Batched geometry retains one byte per vertex for stable hex ownership. Per-hex
delay uniforms drive color, rise and depth shaders; no per-hex draw calls or
per-frame vertex uploads are added. Temporary materials restore after arrival;
record release disposes their cached wrappers. Wind/wave hooks and original geometry
buffers remain intact. Per-mesh bounding spheres cover the shader displacement;
picking follows each hex's offset and skips hexes that have not appeared yet.
Light meshes retain source-hex ranges and native light intensity follows the fade.
The existing render loop drives arrivals and refreshes shadows.

A previous, no-more-revealing cached record can remain underneath the arrival.
Its temporary shader biases depth behind incoming geometry and removes each hex
as its replacement finishes. Underlays never participate in picking, and detach
immediately on concealment; retiring one settles its arrival before release.
Palette/lighting changes settle active arrivals first. Snapshots flush both queued
geometry and transitions, restoring original materials and bounds.

The standalone comparison tool has its own pinned dependencies and compares
monolithic, native incremental, declarative Fiber and retained Fiber modes:

```sh
npm ci --prefix tools/incremental-renderer
npm run check --prefix tools/incremental-renderer
npm run build --prefix tools/incremental-renderer
npm run preview --prefix tools/incremental-renderer  # http://127.0.0.1:4187
# In another terminal; Chrome must be installed:
SIZES=4 ROUNDS=3 WARMUPS=1 npm run compare --prefix tools/incremental-renderer
```

Set `CHROME_EXECUTABLE` for a specific Chrome binary. `VERIFY=1 ROUNDS=1` captures
verification images separately from timing runs. Results go to ignored
`test-results/incremental-renderer/`. The tool does not exercise campaign controls
or the integrated lighting/picking adapter; use the application and
`e2e/incremental-renderer.spec.js` for that boundary. Detailed measurements and
trade-offs belong in the PR description, not a separate performance document.

## Focused references

- [Browser storage](BROWSER_STORAGE.md): initialization, transactions, conflicts, recovery and transfers.
- [World preferences](WORLD_PREFERENCES.md): bounded inputs, terrain rules and composition.
- [Fog of war](FOG_OF_WAR.md): visibility, water sight, masking and editing restrictions.
- [Design system](DESIGN_SYSTEM.md): UI tokens, theme, settings and responsive ownership.
- [Art styles](ART_STYLES.md): Low poly/Pixelart models, batching, lighting and disposal.
- [Animal exploration prototype](ANIMAL_EXPLORATION.md): isolated test map, encounter logic and audit.
- [Hex exploration](HEX_EXPLORATION.md) covers campaign Journals, GM tools, shared discoveries and the demo.
- [Self-hosting](SELF_HOSTING.md): accounts, proxy configuration, SQL migrations and backups.

## Fixtures and maintenance tools

`tests/fixtures/generation-v10.json` records world/dressing hashes for ordinary,
custom-preference and seven-hex worlds. World hashes remain exact. Dressing
fingerprints round numbers to 12 decimal places in test serialization only:
ARM64/x64 native math differs by up to `2.22e-16` in the captured cases. The portable
fingerprints were derived from commit `1a35236` after verifying its original exact
x64 hashes; generation and saved data are not rounded. Nonfinite dressing numbers
fail rather than silently becoming JSON `null`.

`tests/fixtures/rendering.json` records version-10 Low poly mesh buffers, materials,
transforms and picking metadata. Normal buffers must be finite. At river-mouth
support boundaries, field differences can include `-Infinity`; the renderer uses
an outward geometric wall normal there and preserves finite field normals. The
reviewed fixture correction affects 25 wall segments across five mouth meshes,
including their winding where necessary. Wall corners, counts, materials and
picking are unchanged; corrected buffers match byte-for-byte on ARM64 and x64.
Do not regenerate fixtures merely to hide failures. Preserve distinct Pixelart checks.
`tests/fixtures/river-surfaces-v10.json` records baseline numeric surface digests,
including signed zero and ordering, for generated, edited and locked river replay.

Browser fixtures seed current IndexedDB records directly through `e2e/data.js`.
They do not depend on localStorage campaign migration. The journal pagination component check imports source modules and runs through `test:workspace`, separately from production-build tests. Simulated failures stay in
test setup and browser contexts are isolated. Campaign preview scheduling is
covered by `e2e/deferred-previews.spec.js` in the source-served workspace suite.
`e2e/campaign-preparation.spec.js` holds the renderer import to verify concurrent
preparation, failed-import persistence isolation and retry. Both use asserted
test-only instrumentation and are excluded from production-bundle suites.

`node tools/render-default-icon.mjs /tmp/default-icon.svg` renders the bundled
fallback from shared mesh builders without WebGL; rasterize at 384px with
`rsvg-convert`. `python3 tools/render-brand-icons.py` regenerates favicons from the
active antler mark and requires librsvg and Pillow. See [branding](../public/brand/README.md).

Vite's scene plugin prepares the seven-hex hero and 14-hex footer trail in Node,
keeping generation out of the embed bundles. `website-path-world.js` builds an
embed-only path through a coastal village, farmland, two-hex walled city, rising forests and
mountains with an abbey and watchtower; it does not reserve a campaign seed or
change generator replay. Roads use reciprocal exits and ordinary dressing.
The path bends north and south, widening to paired hexes around landmarks,
between a southwest coast and northeastern mountain range.
`/embed/hero/` and `/embed/footer/` have separate scene entries and share
`map-embed.js`, styling, keyboard selection and the lazy renderer boundary.
Both use Pixelart/Thronefall, ambient motion and fixed cameras without a party.
The hero initially selects the abbey; the footer waits for a selection.
The plugin collects shape keys with the tree builders’ species, variant and style
rules. Each fixed scene packs both detail levels into its own geometry and texture
layout. Campaigns still use the full atlas. Shadow maps cover proportionally
smaller areas at the original world units per texel (hero 512, footer 1024,
campaigns 2048). Only palette changes and transitions into or out of Night
require repainting textures. The lazy `src/ui/map-view.js` entry exposes the
synchronous renderer without importing the campaign adapter or previews.
Vercel caches fingerprinted assets immutably, leaving the HTML revalidatable.

URL parameters supply initial background, time, optional selection and insets.
Parent messages require matching source, origin and `twa-hero` or `twa-footer`
prefix. With `picker=parent`, the landing page owns the picker and announcement.
Standalone maps retain their own selector. The parent sends `select` with a
known key and `appearance` with changed time, background or insets. Legacy
`time` messages remain supported. Embedded wind waits for visibility. Covered
scenes apply the latest pending appearance on return. Reduced motion remains
owned by the renderer. Context loss cancels readiness, disposes the renderer
and signals an error so the website can start a fresh frame on request.
Keep both embeds working when changing shared renderer or scene-generation modules.

## Licensing

Keep the application AGPLv3 license and bundled font/icon licenses and attribution.
Major Arcana images retain [YY Game's separate usage terms](../public/images/major-arcana/README.md).
Oracle dice retain [Ävos Grosimbourg's separate usage terms](../public/images/oracle-dice/README.md).
User instructions belong in the README/user guide; implementation contracts belong
in these maintainer documents, without chronological task logs or stale test counts.
