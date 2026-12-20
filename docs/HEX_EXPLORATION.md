# Hex exploration

## Campaign integration

`campaign-session.js` handles both Journal entry points. `hex-journal.js`
in the application layer prepares one atomic change. The session saves it
and remembers the previous exploration snapshot plus any new party event ID.
Undo restores both, retaining unrelated party notes and period changes.
A party search adds one automatic event keyed by hex to the current period.
A repeat opens its original page. Both Journals expose the same discovery
editing actions. Copy uses the displayed description, including the names
of linked hexes. Clearing dice and draws leaves discoveries alone.

The optional version-1 `campaign.exploration` record contains hexes keyed by
axial coordinates. Only display addresses use region-local coordinates.
A hex can have manual discoveries and notes before a search. The presence
of a search period (`week`, including for days and sessions) records exploration
even after all discoveries are removed. A new search moves that hex to the
end of the history. Joined settlements have one record per footprint hex.
Exploration never moves the party, marks visits, changes sight or advances time.

The campaign workspace routes the map action, the hex Journal and the Party
Journal command through the same session operations. `ui/exploration.js`
coordinates the map reveal and the results window. View reads saved results.
The window shares map bounds with oracle rolls and Arcana draws through
`ui/map-dialog.js`. It centres over the map on desktop and uses the viewport
on mobile, where the Journal can scroll below the map.
In the full results window, Regenerate submits the same action as the hex
Journal's confirmed Re-explore.
Saving a manual discovery reveals just that row, even before a first search.
In that window Regenerate confirms a single replacement, then redraws its
description in the same category, retaining its ID, date and attached notes.
The window uses the Journals' discovery list and note editor. It accepts a preview only for its
current opening. Leaving a campaign cancels the reveal and closes both dialogs.

`ui/exploration-overlay.js` projects the action, outline and optional markers
using the live camera and mesh cells. The action targets the selected hex or
the party's current hex when the token is selected. Edit mode and an empty
selection hide the button. On mobile a single destination hex also has a
token button to request a move. This can appear alone on water or under fog.
The group hides when the projected hex diameter drops below 52 CSS pixels.
Unchanged ambient frames skip placement.
The group sits 12 CSS pixels below the projected edge and flips above it
when the viewport or map controls block that position. The 720 ms golden
reveal waits for CSS animation completion. Optional preview jobs pause during
the effect. Reduced motion and disabling Animation skip the effect while retaining
the actions. The window stays usable while its preview loads.

The Party Journal starts each exploration with the discovery list hidden.
Show discoveries and Hide discoveries control the list inline. The map and
hex Journal retain View discoveries for the full results window.

The hex Journal shows the wilderness illustration and introduction only before the first
search and while both discoveries and notes are empty. Adding a note
keeps exploration available. Under fog, an unvisited hex shows only the
locked state. The note editor uses region-local addresses and quotes only
the discovery text shown to the reader. The attachment picker for new notes
uses the visible discovery list. A sign retains its public label.
Saving an attached note moves focus to the new note. Saving a standalone
note keeps Add note focused and scrolls the new entry into view.

The first successful search saves the current campaign name and fresh
32-bit random entropy. `generation/campaign-exploration.js` uses that pair
to recover the profile. Display renames preserve it. Rolls remain independent
of both the profile stream and generator 10. Generation reads edited cells
and current dressed vineyards. Terrain edits leave prose intact but current
eligibility controls future trails and location anchors. Replacing the map
resets both Journals and the profile. The demo below has its own test controls.

With fog off, a GM can prepare a remote hex. Its first party search logs
the prepared results. With fog on, first searches require the party. Visited
hexes allow edits to visible discoveries. `visibleDiscoveries` filters both
Journals and the generator, including dependencies on hidden rows. Destructive
actions check the full record and refuse to alter hidden dependencies without
disclosing their locations. A hidden or emptied
hex still closes a trail route. Trail steps reference their preceding sign.
Public links navigate only to existing observations, never a future path.
Discovery links resolve place names from the visible layout. Manual editors
recalculate saved span offsets when names change.

Manual descriptions and notes allow 1,000 characters, up to 100 manual entries
and 200 notes per hex. Generate offers an editable draft for the selected
category without committing a visit. Manual text does not enter the procedural pools.
New manual rows carry their own `week`, independent of the search period.
Older undated rows stay undated. The shared journal editor records plain-text
offsets for party, period, hex and discovery mentions. Fog hides rows that
depend on unseen targets. Removing a mentioned discovery drops its link and
keeps the original words. The journals omit the shortcut for undoing a manual
addition. Session Undo still restores the full snapshot.
Editing prose preserves generated metadata. Single regeneration keeps the
category, checks retained tiers and reattaches notes. Removal and re-exploration
keep orphaned notes on the hex. Re-exploration replaces only generated rows.
Incoming generated dependencies block destructive edits. `exploration-records.js`
validates records and links on local, JSON and account transfers.

## Combined exploration demo

Run `npm run dev` and open `/demo/animals/`. This existing route now explores
animals, monsters, people, locations and items, returning two or three discoveries per search.
`npm run demo:exploration` exports `dist/hex-exploration-demo.html`, with scripts,
styles, fonts and the renderer embedded. The legacy `demo:animals` command still
works and exports the same combined page under its previous filename.
Both export commands also refresh `demo/animals/index.html` as an identical
self-contained file, so that exact path can be opened directly without a server.
Edit `demo/animals/template.html` for page markup; `index.html` is generated and
ignored by Git. The development route bundles from the template on demand.
An initial static message tells readers to download and open the file in a
browser if the attachment preview does not execute JavaScript. A separate small
classic startup script replaces that message when scripting works, reports
uncaught startup errors/rejections and times out stalled startup. It cannot
enable scripting in a host that blocks it. A live renderer still requires WebGL.

For an interactive conversational preview, `tools/build-exploration-inline-demo.mjs`
exports the same current demo as an HTML fragment under a supplied output path.
Use the conversation's visualization reference, rather than an attachment link,
to present it. It scopes element lookup/readiness to its own root and avoids a
viewport-height inspector. Host state remembers only name/theme, selected hex and
threshold; discoveries and freshly drawn campaign vocabulary remain session-only.
The portable build stores common animal and monster fields once per table.
Its lazy map entry exports only the synchronous renderer used by this fixture.
The inline preview has a 1 MB limit. It embeds the five rule sets, static shader strings and full license notices as compressed
JSON and uses the browser's `DecompressionStream` before starting the demo and
restoring the host controls. The inline demo exposes the licenses in a
collapsible section. The portable file retains the original license comment
and starts synchronously.

The 61-hex fixture includes every terrain, sea/lake/river shores, three POLs,
roads, both grain fields and a vineyard at `0,3`, and shortcuts for all 16 landmarks. Two remote
dense-forest hexes have full wilderness. Both bridge and ferry are present on
the short demo river for testing. The normal crossing spacing in generator 10
is unchanged. The fixture uses the existing Low poly renderer and has no
campaign persistence.

## Category and context

`hex-exploration.js` combines animals, monsters, people, locations and items.
`createExplorationCampaign` freezes the three profiles. The map seed
replays the geography. Campaign preferences and each exploration use fresh
`Math.random` draws, so campaigns sharing a map can discover different things.
Only verification injects repeatable streams. Each discovery gets
its own `id` and `type`. The optional `nextId` function supplies IDs in draw
order without consuming encounter randomness.

`generateExplorationEncounters` returns two or three discoveries by default.
The explicit test limits of one and two return exactly that many when available.
A redraw replaces just one discovery. Saved visits retain their existing results.

Monster presence checks stop at the first viable trait pair. Weighted draws
and full inspections consume the rest in the original order. Only complete
habitat results enter the cache. Static anatomy checks are shared across
group sizes, with quantity restrictions still applied to each form.
Reserve settlement minimums, resolve a trail if it fits, then roll people.
`exploration-probabilities.js` combines the location, item and monster chances
for the remaining space. At most one of each can appear. A successful trail
already uses that creature category. An eligible animal appears with
100% probability if nothing else was drawn, 35% after one result or 15% after
two, provided a slot remains. Draw the animal after
updating shared Weight and activity exclusions for any new monster.

`explorationChoices` accepts the same limit. Outside active trails,
`categoryChances` estimates the chance of each category appearing at least
once, including signs, across all people counts and both passes.
`expectedDiscoveries` counts each expected people group separately and
adds the probabilities of the other four categories. The categories overlap. `monsterChance` is the first-slot probability and
`locationChance` and `itemChance` are inputs to the shared draw. On repeated
demo visits a monster can consume the last eligible animal activity. If that
would leave only the monster, an item fills the second slot. The demo shows the
trail step in place of ordinary estimates when following a clue.

## Density and discovery tiers

Each hex represents several hours of travel. The target on generated maps
is about 2.4 discoveries per search, or roughly 60% doubles and 40% triples.
The route, terrain and past discoveries affect the mix. There is no daily quota.

The first pass decides who is present and may already fill all three slots.
If only one discovery was drawn, `additionalFinds` always adds a missing
location or item. When both fit, a single addition favours a location 70/30.
If local places have run out, the first pass pairs a lone item with an
eligible creature. After two discoveries, a spare slot can take another
missing find at the following rates. Settlements and POIs take precedence.

| Hex                             | Add a third result if eligible |
| ------------------------------- | ------------------------------ |
| Road, meadow or farmland        | 35%                            |
| Other countryside               | 45%                            |
| POL or POI, including crossings | 50%                            |

These conditional rates exclude first-pass triples and visits with both
finds already filled. Choose the content after planning the whole visit
so a place can host an actor or an item from the same search.

| Discovery        | Mundane | Distinctive | Exceptional |
| ---------------- | ------- | ----------- | ----------- |
| Animal           | 25%     | 60%         | 15%         |
| Monster activity | 60%     | 30%         | 10%         |
| People           | 50%     | 40%         | 10%         |
| Location         | 35%     | 55%         | 10%         |
| Item             | 30%     | 65%         | 5%          |

These are targets across many visits. Monsters always count as noteworthy
regardless of activity. `exploration-tiers.js` reserves exceptional people,
places and items first. A single shared draw then allows **at most one**
mundane result among all other discoveries, including separate groups
of people. The remainder use distinctive content. Mythical fauna keep their
habitat-based chance and count as exceptional. Animal clues and trail
reveals count as distinctive. A trail never exposes a hidden creature's
identity in the interface.

Every new search therefore has at least one noteworthy discovery.
Among multiple results, use 55% for people
to compensate for competition between groups, 35% for locations, 30% for
items and 27% for animals before checking for signs and mythical species. For categories with a prior
exceptional roll, divide by the non-exceptional share. Allocate disjoint
intervals on one draw, scaling them down proportionally only when their sum
exceeds one. An unused allowance cannot create a discovery. An exhausted
location tier drops out before allocating the other intervals. A one-slot
control uses the individual category rates.

## People probabilities

The demo reserves up to three results across all five categories. Each
person or group uses one slot and adds no narrative Weight. Reserve these slots before drawing creatures, then choose the people
and their actions once the batch has real discoveries to react to.

`people-exploration.js` uses the strongest eligible source before applying
the road bonus. The table gives the chance of at least one people result
in a fresh exploration. Open water is always unavailable. A failed roll
leaves a building potentially abandoned.

| Source                   | On site      | One step away |
| ------------------------ | ------------ | ------------- |
| City                     | At least two | 45%           |
| Town                     | At least one | 35%           |
| Village                  | At least one | 28%           |
| Ferry                    | 90%          | 20%           |
| Encampment               | 80%          | 25%           |
| Abbey                    | 75%          | 22%           |
| Stronghold               | 65%          | 22%           |
| Farmland                 | 55%          | 20%           |
| Mine                     | 50%          | 18%           |
| Watchtower or lighthouse | 45%          | 18%           |
| Mystic site              | 25%          | 12%           |

Roads add **12 percentage points** once on the selected hex. The bonus
applies only when that hex has no settlement, POI or crossing. A road alone
gives 12%, a road on farmland gives 67%, and a road one step from a village
gives 40%. Neighbouring roads have no effect. Apply occupancy penalties after
the bonus.

A mine is the mine variant of a dungeon. A ferry is a river crossing.
Unlisted sites contribute no chance of their own. A nearby approved source
can still make these hexes eligible. Settlement minimums apply on every
exploration, up to the requested slot count. Extra groups have a 10% chance,
followed by a 2% chance of one further group if room remains.

Previous people or monsters in the hex, including signs, quarter the optional
people chance once. A monster found by following a trail also counts.
Outside settlements, people quarter the monster chance once per visit, capped
at 8%. Settlement rates already include occupation. Towns and cities exclude
animals. When both people and monsters appear, there is an 80% chance
of a link between a particular group of people and a monster result.
`relatedDiscoveryId` can point to an earlier discovery in this hex. The UI
keeps the identity behind a sign hidden. A new person can react to visible
evidence such as paw prints, or respond to the creature once it appears.
A new monster linked to earlier people references the previous discovery
without changing it. When no monster link was reserved, compatible people
can react to an animal or earlier group here on a separate 50% roll.

### People, actions and descriptors

`people-scenes.js` draws from the tables collected by `src/data/people-rules.js`.
Roll for the tier first so that expanding one profession or a list of wares
does not increase its tier's share. The following percentages apply after
a slot has gone to people.

| Roll            | Mundane | Distinctive | Exceptional |
| --------------- | ------- | ----------- | ----------- |
| Person or group | 50%     | 40%         | 10%         |
| Activity        | 65%     | 30%         | 5%          |

Exceptional people split their activities two to one between mundane and
distinctive. Distribute the remaining shares over the other 90% of people
to keep the overall activity targets. A 65% roll adds a descriptor. A single
person with a compatible second detail has a further 15% chance of receiving
it. Rare details are excluded for exceptional people or activities.

The local roster takes priority. A road crossing farmland can also supply
travellers. Away from the source, only mobile people are eligible. A traveller
can come from the next hex, but their work and clothing must fit the current
hex. For example, a monk can travel away from an abbey, while tending its
garden needs the abbey itself. Vine work requires a vineyard. Only a road
with at least three exits counts as a crossroads. A role-specific action
gets six times the weight of a general one, and an action tied to a local
feature gets a further threefold boost.

Choose unused roles, goods and ordinary catalogue actions locally before
recycling the least recent choice. Recent roles and activities within two
steps receive 15% and 20% of their usual weights respectively. These rules
keep repeated settlement visits possible. Exceptional map-specific figures
appear at most once in the discovery history.

### Map names

Whole words in the campaign name activate one or more of 20 themes. All
generated adjectives and nouns are covered. Each theme applies once even
if both words match it. These choices affect the contents of a people slot.
Geography, previous discoveries and settlement minimums still determine how
often the slot appears.

- A matching ordinary profession receives **3×** its usual weight. Special
  roles unlocked by a theme receive **8×** the base weight within their tier.
  The Shattered Marches can produce Lady Mara of the Broken Seal, Dame Isel
  of the North Gate and patrols of the March Watch.
- After choosing a trader, select from goods available at the source. Goods
  favoured by an active theme receive **6×** the normal weight. A merchant in
  a Crossroads town is more likely to trade in silk or spices. A lighthouse
  merchant still brings lamp oil.
- When a suitable unused regional descriptor is available, half of first
  descriptors come from the active themes. A border pass sewn into a sleeve
  belongs to the Marches. A pilgrim’s knot at the wrist suggests Hallowed
  land. Clothing, group size, profession and action restrict the final wording.

## Locations and shared scenes

The following table supplies the initial location rate in
`location-exploration.js` when a slot is available after trails and people.
A later check can add a location if the first pass missed. A location uses one
slot, has its own discovery ID and adds no narrative Weight. Open water stays
unavailable. The party explores shores from adjacent land or a river bank.

| Local context                               | Chance |
| ------------------------------------------- | ------ |
| City                                        | 30%    |
| Town                                        | 28%    |
| Village or POI, including a bridge or ferry | 25%    |
| Lake shore                                  | 22%    |
| Full wilderness                             | 20%    |
| River or bank                               | 18%    |
| Sea shore                                   | 16%    |
| Mountains                                   | 13%    |
| Wetlands                                    | 12%    |
| Dense forest                                | 10%    |
| Light forest                                | 8%     |
| Meadow                                      | 6%     |
| Farmland                                    | 5%     |
| Road minimum                                | 4%     |

Use the highest applicable chance. A road on ordinary land subtracts two
percentage points with a 4% floor. Settlements, landmarks and shorelines
keep their odds. From 80% to 100% wilderness, close the gap between the
local rate and 20% linearly. Higher rates stay unchanged. For example, a 10%
forest reaches 15% at 90% wilderness and 20% at full wilderness.

Elevation changes eligible places within that chance. Lowlands use levels
0–1, uplands start at level 2, and summits require level 4 mountains.
A drop of at least two levels distinguishes a cliff rim from its foot.
Saltwater finds require a real sea shore.

### Catalogue and compatibility

The catalogue in `src/data/location-catalogue.js` includes the three settlement
sizes, 16 site variants, terrain, roads, waterfronts, vineyards and regional
additions. `location-rules.js` supplies descriptors and map-name preferences.

- Select the tier first, targeting 35% mundane, 55% distinctive and 10% exceptional.
  When both pools have choices in that tier, the selected settlement or POI
  supplies 80% of locations. The remaining 20% come from the surroundings.
  Adjacent buildings do not grant rooms. Only cities and towns restrict their
  surroundings to waterfront features.
- A location ID can only appear once per hex. Matching places one and two
  steps away receive 15% and 45% of their usual weights. Exhausted tiers
  drop out and the remaining tiers retain their relative weights.
- Map words reuse the people themes. Favoured places get 3× weight,
  theme-exclusive entries get 7×, and local descriptors get 9×. A name
  cannot supply a missing river, a cliff, an island or a vineyard.
- Waterfalls need a river with a drop along the channel or a high bank where
  a tributary can fall. Island discoveries require island data. A nest owner
  is only inferred from visible nesting activities. A passing creature or
  an unresolved sign cannot identify the owner.
- Places marked `complete` already describe their defining feature and skip
  extra descriptors. Other places have a 75% detail roll. For non-exceptional places, 5% of those rolls
  select an exceptional detail. A prefix can receive a second compatible
  physical detail on a further 15% roll. Recent details lose weight within
  two hexes. Descriptions that imply occupants require actual people here.

### Using a place again

`location-settings.js` selects a suitable location in the same hex, starting
with the newest. A compatible new place has an 80% chance to become a setting.
A previously discovered one gets 40%. The actor stores `settingId` pointing
to the original discovery. The demo displays the location before its actors.

People use profession-specific actions at suitable places. Existing monster
and animal relationships take precedence. Animals keep their activity and
water restrictions. Monsters retain their activity, traits and number, and
large groups stay outside small buildings. Creature clues, trail results
and specific landmark actions retain their original wording. Returning to a
place consumes no extra slot and leaves previous results untouched.

## Items, placement and clues

An item uses one slot and adds no narrative Weight. In the first pass, with
at least two slots free after people and trails, an item has an **18% chance** and a
**36% chance given a new location**. For location chance `L`, the shared
draw gives both a probability of `0.36 × L` and an item without a new
location `0.18 − 0.36 × L`. At a 25% site, 9% of eligible visits get both
and 9% get the item without a new location. On paired
draws the generator can try up to three alternative locations of the same
source and tier for a compatible setting. If none fit, keep the first place.
Only the chosen place gets an ID. The item resolves last so people and
creatures in this visit can supply evidence.

With one slot free, the location has priority. The item then has an 18%
chance if the location missed. For example, in a fresh city with three slots
and no trail, two people are guaranteed. An extra group uses the third slot
10% of the time. Per visit this leaves a 27% chance of a location
(`0.9 × 0.30`), 11.34% of an item (`0.9 × 0.70 × 0.18`) and about 1.03%
of a monster (`0.9 × 0.70 × 0.82 × 0.02`) before Weight. If the third slot
remains empty, the second pass has a 50% chance to add a place or item.
The resulting visit chances are 44.72% for locations, 18.93% for items
and 1.03% for monsters.

- `item-exploration.js` chooses mundane, distinctive and exceptional finds
  at 30/65/5. The newest compatible setting in the hex gets an 85% chance
  when newly discovered or 50% on a later visit. A successful check uses
  that setting’s own pool and stores the original `settingId`.
- Otherwise, settlements and landmarks supply 80% of finds where available.
  Towns and cities use only local sources, including eligible waterfronts.
  Roads and vineyards have double weight among surrounding sources. Water
  requires a real bank or shore. Fully wild hexes gain an additional pool.
  A visible nesting parent limits eggs, remains and body parts according to
  its traits. Passing creatures and signs do not identify a parent.
- `item-catalogue.js` lists objects by source and physical properties.
  The 20 regional themes favour matching items at 3× and unlock special
  finds at 7× within their permitted sources. Prefixes use 6× for thematic
  matches and emblems use 7×. The generator prefers unused local objects,
  then reduces weights for items and details seen within two hexes to 15%.
- When a source and tier offer both adventurers’ gear and other finds, gear
  gets 30% of ordinary draws at a battlefield or stronghold. This falls to
  12% one hex away, at watchtowers, encampments, ruins or dungeons, and 3%
  elsewhere. Links and unique curiosities resolve first. Themes and recent
  finds affect the choice within each group. A nearby landmark changes only
  the odds. A sword in lake shallows still requires a lakeshore, and an axe
  lodged in a trunk requires a forest.
- `item-settings.js` chooses the most specific setting and supplies physical
  placement for every find. Sealed, submerged, floating and inaccessible
  rooms cannot supply interior finds. A laboratory has its own table even
  though it shares the study tag with a library. A shallow ford can supply a
  line of bells below the surface. Objects whose position forms part of the clue
  have fixed placement text.
- `item-descriptions.js` attempts a prefix at 75%, a second at 35% and a
  third at 10%, conditional on the previous draw. Suffixes use 60% and 20%.
  These attempts require compatible words. Material, condition, size and
  existing details constrain additions. A supernatural property cannot
  stack with another. The 20 unique curiosities in `item-rules.js` receive
  25% of unlinked exceptional draws in sources with an unused curiosity.
  Their authored effects are descriptions for play. The demo does not
  track inventory or execute spells.
- `item-links.js` gives a compatible clue a 25% chance within the selected
  tier and source. Examples include a cargo label from a missing shipment,
  a portrait of a visible creature, keys to a discovered prison,
  matching family crests and a map pointing to an earlier clearing. The item records `relatedDiscoveryId` and
  `relatedKey`. The demo shows the linked discovery on request. Only
  public results within two hexes qualify, including the current hex.
  A target can supply one such clue. Earlier entries remain unchanged.

## Creature results and trails

A sign, sighting or encounter costs one slot. Connections and short situational
details are part of the same result.

`exploration-trails.js` uses the campaign's discovery history. Each observation
has its own `id`. The first one supplies the `entityId` for the whole trail.
An initial sign stores the identity and a route of one or two steps. The
player sees only the evidence and next direction. No destination hex is rolled
in advance. Each step must be traversable, unexplored and free of other active
trails. Animal routes must also support the species. Of routes with a second
step available, 40% use it. Domestic animals stay within one step.

The Follow button selects a hex. Exploring that hex normally has the same
effect. At an intermediate hex a different clue occupies the first slot.
At the end, a compatible creature has a 70% chance to occupy that slot. It
retains its appearance and quantity, with an activity chosen for the new hex.
A miss releases the slot to normal exploration. A visited endpoint closes
the trail even if the party skipped the middle. Repeated clicks cannot
retry a missed trail. Clearing discoveries removes all leads.

Only routine rolls can turn into signs. A roll below 8% first looks for
evidence of an already observed, eligible wild creature within two reachable
steps. Each such creature can leave one retrospective sign. Otherwise the
same roll can start a trail below 55% for monsters, 32% for wild animals or
8% for domestic animals. Track-leaving actions always try for a trail. Each
needs a suitable clue and a route. A similar nearby clue suppresses 80% of
new attempts. A hex can hold at most one trail event. Hidden groups cannot
supply parents or receive group hints.

`exploration-scenes.js` distinguishes a sighting at a distance from an
encounter close enough for immediate interaction. The usual sighting chance
is 35%. Explicit distance and direct exchanges take precedence. For routine
scenes, a compatible visible discovery in the same hex gives a 65% chance
of a link, such as a wolf closing in on a deer. Distinctive animals raise that
chance to 90% and otherwise add a specific observation. The link stores the actual
target discovery ID. Otherwise a 70% roll adds a detail about the creature
or the approach, rising to 100% after one plain routine result in a batch.
A routine animal alone always gets a practical cue if it has no link or
setting. Keep its ordinary action. A sleeping animal might reveal a sheltered
approach or a stretch of noisy ground. Use cues compatible with the animal,
activity and local features. Signs, trail reveals and special actions retain
their own wording. The demo tracks no elapsed time or movement between visits.

## Monster presence

A visit has one monster check if a slot remains after trails, people and
finds, and a trail has not already supplied a monster. A group, sign or
sighting counts as one presence. The rates below precede Weight.

| Selected hex                             | Monster chance or adjustment |
| ---------------------------------------- | ---------------------------- |
| Village / town / city                    | 5% / 3% / 2%                 |
| Other land or river bank                 | 20% + 45% × wilderness       |
| Farmland or within one hex of a POL      | Cap at 18%                   |
| Road                                     | Cap at 25%                   |
| Mine, watchtower, stronghold, abbey      | Raise to at least 40%        |
| Ruins, mystic site, battlefield, dungeon | Raise to at least 70%        |
| Lair                                     | Raise to at least 80%        |

Settlements use their own rate. Elsewhere apply the stricter cap, then
the highest local landmark floor, then the people reduction. A watchtower
is a POI. Only villages, towns and cities count as POLs. Encampments and
crossings add activities without raising the monster rate. Neighbouring
POIs can affect people.

Divide the adjusted rate by `1 + 0.25 × sqrt(nearbyWeight / localCap)`.
If the animal pool has run out and nothing else was drawn, an available
monster is the last possible discovery. Guaranteed people remain available
when both creature categories are exhausted. Open water stays unavailable.
Animal domestic shares remain 75/50% **conditional on an animal roll**.
POIs do not change species eligibility or preferences.

Near a POL, on farmland or on a road, exclude resident monster activities such
as living, lairs, breeding, burrowing and territorial stalking. Prefer searching,
travelling, raiding and ambushing; retain compatible sightings and special
actions. Homes, fields and road activities require actual local context.
Abbeys/battlefields multiply undead or incorporeal trait scores by 20; mystic
sites multiply fey/fungal scores by 5. These are preferences, not eligibility
overrides or guarantees; missing campaign traits are never silently injected.

## Monster vocabulary and sampling

`src/data/monster-rules.json` contains 118 adjectives, seven quantities, eight
generic nouns and 70 base activities. `src/data/monster-site-activities.js`
adds 160 site activities. The frozen `MONSTER_RULES.activities` catalogue
includes both sets. There is no runtime spreadsheet connection.

Ordinary monster rolls start at **60% mundane, 30% distinctive and 10%
exceptional**. A general row is mundane. A specific row is distinctive unless
flagged exceptional. Determine the available activities across all legal
trait pairs and quantities after context, anatomy and local history checks.
Choose the tier and whether to reference a site before drawing compatible
traits, quantity, noun and final action. Choosing a creature first would leave
many rolls with no eligible exceptional action. Ordinary trait and quantity
weights still operate within the compatible options. A connected group keeps
its parent's identity, so only its own eligible activities enter the split.
The reserved guardian has a fixed action and remains a separate branch.

If a tier has no compatible actions, mundane actions absorb unused probability.
If mundane actions run out, distinctive ones take the remainder. Exceptional
actions never exceed 10% or become compulsory at exhaustion. A form with
only exceptional choices left is exhausted.

### Landmark activities

Each variant has four mundane, four distinctive and two exceptional actions.
The 16 variants are ruins, encampment, watchtower, lighthouse, stronghold,
abbey, cave, nest, dungeon, mine, battlefield, portal, altar, standing stone,
bridge and ferry. Only actual sites on the selected hex contribute. The
context cache includes the resolved variants. An unspecified lair or mystic
site grants no variant wording. Crossings must be on a river.

When possible, **40% of ordinary monster actions** refer to a landmark. This
is a share within the three tiers. First account for tiers with only site
actions and those with none. Divide the remaining target across tiers with
both types, then apply nearby penalties. Multiple sites share one target.
Availability, repeated activities and fixed encounters can change the observed
rate. A site never forces an activity the campaign cannot perform.

Building a wall or ringing the abbey bell requires hands and cunning.
Carrying ore needs hands and enough room to enter the mine. A parent feeding
young in a lair must be living and have a suitable body. Tending eggs also
requires an egg-layer. A monster can simply pass a nest without claiming it.
References to midnight, visitors and offerings are story prompts. The demo
does not track a clock or the occupants of each landmark.

Following a caravan needs a sighted, cunning single, pair or party on a road
in an inhabited area. Arranging stones requires hands and a river. Hunting
livestock bearing a particular brand requires a sighted living carnivore on
farmland. The map tracks neither caravans nor herds.

### Campaign vocabulary

The adjective pools are 78 primary (`original`, including fey/fungi/elemental), 20 supporting
and 20 animal likenesses. Campaigns select 35/15/10 without replacement and prefer
one category: animal likeness, fungal, fey, classical, undead, elemental, or none. Each row's
`theme` identifies its category; classical covers the core ominous/physical traits,
while neutral supporting descriptors use none. Matching category rows receive
1.75× weight during selection and in frozen roll chances. There are no individual
preferred adjectives. Automatic selection uses matching map-name keywords, or
chooses equally among the seven categories if none match; multiple matching themes
are weighted by keyword strength. The demo also permits an explicit override.
None disables category preference; terrain affinities from the name still apply.
For animal likeness, also multiply the grammatical likeness pool shares by 1.75,
otherwise normalization would cancel the category preference. Preserve tiny (`diminutive` ID)
so swarms stay possible. Within the 35 primary slots, also reserve one fey, one
fungal, one undead trait and coverage for each of the four elements;
select the actual rows randomly with the same category/name weights. This keeps
POI and elemental biases usable in every campaign without adding individual
favourites. Display-name edits do not automatically rebuild a profile.

Elemental traits use an explicit `element` and a further 4× terrain multiplier:
wind prefers mountains or a cliff edge, water prefers rivers and shores of lakes
or sea, earth prefers wetlands/light forest/farmland, and fire prefers meadows.
A cliff edge is a numeric elevation difference of at least two levels across
adjacent hexes, on either side. These are strong preferences, not habitat bans;
water-specific activities still require actual water, and open water cannot be
explored. Different elemental subtypes cannot form the same adjective pair.
Four existing descriptors (water-breathing, fire-breathing, stone-skinned and
smoke-wreathed) join the elemental category. The 18 additions include 16 elemental
traits and two classical construct traits (mercury-jointed and rune-stitched).
Construct traits remove living: they cannot form broods or receive egg-laying
activities. Six specific activities suggest wind-haunted cliffs, silver ripples,
buried circles, cold ash and remnants of forgotten makers. They share the same
30% specialist activity budget; no extra branch dilutes general activities.

Within the selected activity group, sampling chooses an anchor pool (80% primary / 20% likeness), then an
anchor. The second slot chooses primary/supporting/likeness with 50/30/20 shares.
Normalize within viable pools; adding vocabulary rows cannot enlarge a pool's
share. Two supporting traits cannot be the entire monster. Exclusive slots,
redundant same-animal likenesses, tags, number permissions and generic noun rules
filter complete possibilities. Flight alone allows circling. Stretching wings
requires actual wings, and cliff roosting also needs a cliff. Laying eggs
requires a living, physical egg-layer (serpentine or spider-bodied). Watching
requires vision. Wetland pools allow shallow swimming, while diving below the
surface requires a mapped water body. An owl head alone grants neither flight
nor night vision.

Weight scores complete number options and their expected importance before
selecting a pair. Helper counts do not increase pair probability. Static anatomy
templates share compatibility data for either ordering of a trait pair.
Sampling follows the current campaign's order, even after inspecting another
campaign. Physical context options are invalidated when a caller-supplied
pool changes membership or order. History, POI preferences, nearby penalties
and Weight are recomputed for every discovery.

Lower adjective ranks appear first, using text order for ties. Two descriptors
with ranks at least 50 receive a comma. Articles follow the first spoken trait;
groups use A plus their phrase and plural activity. No system-specific combat
stats or named bestiary identity are generated.

## Variety, relationships and Weight

Monster trait IDs cannot repeat within one hex, including previous clicks and
the current batch. At distance one/two, multiply ordinary trait chance by
`0.6 ^ (ring1Uses + 0.5 × ring2Uses)`. Weight opt-outs still affect variety.
Monster activities also cannot repeat within the selected hex. Filter complete
options before drawing traits; if no unused compatible activity remains, stop.
Shared actions use canonical IDs so switching categories cannot bypass this
ban. For example, travelling through and following a woodland trail count as
the same action locally. A landmark prefix such as `bridge/travel` also
shares that ban. Animal species bans and one-hex animal adjective
spacing retain their existing rules.

For each exact repeat one hex away, multiply a specific action's selection
weight by 0.25. Two hexes away the factor is 0.5. This includes discoveries
excluded from narrative Weight. While a fresh ordinary specialist fits, the
specialist share stays intact. If every ordinary specialist would repeat, scale
their combined share by the least severe remaining penalty and give the rest
to general actions. This keeps even a lone repeat from taking the full 30%.
The same rule applies to the exceptional share. A lone exceptional action
repeated one hex away can take at most 2.5% and two hexes away at most 5%.

A 15% connection branch, when eligible, chooses a larger nearby generated group
within two hexes and copies both exact traits and its generic noun into a single
or pair. Physical rules, same-hex bans and Weight remain; nearby trait decay does
not suppress this explicit relationship. Store the parent discovery ID. Each
new result has its own identity, so a later reroll cannot redirect the old link.

Append `They look like a part of a bigger group.` while an active matching larger
group remains nearby. This also applies to incidental ordinary matches. Compare
member ranges, not Weight tiers: the parent's minimum must exceed the child's
maximum. Re-evaluate the hint as discoveries change; removing a parent does not
remove the smaller discovery.

Fully wild (`wilderness === 1`) dense forest starts with a 15% chance of
`A stag-headed, moss-grown beast strips bark from the oldest trees.` It bypasses
campaign membership, nearby trait decay and Weight suppression. A nearby
bark-stripping sighting reduces this branch to 3.75% at one hex or 7.5% at
two. It retains same-hex trait/activity bans and records its normal Weight of
0.21. Ordinary rolls can also produce
this wording. At exhaustion, normalize over remaining viable branches rather
than return an empty roll with valid choices still available.

Monster Weight is `(0.15 + trait1Weight + trait2Weight) × 2^tier × massFactor`.
Swarm mass factor is 0.125 (effective multiplier 4); hordes use multiplier 64.
Host is removed. Quantities retain decreasing base shares. For `r = weight/cap`,
monster chance pressure is
`(1 + 6 × max(0, r-1)^2)^-1 × exp(-2 × r × log1p(used/cap))`, with a positive
underflow floor. This is separate from the calibrated animal scoring curve.
Both creature categories count the same positional Weight: full in the hex, 0.75/0.5 at
distance one/two, and nothing farther away. For repeated observations of one
`entityId`, use the largest local contribution. A sign spends Weight immediately
and later observations never add a second copy. Dense forest at least five steps
from a settlement and more than two from a road has full wilderness for both
categories, giving a shared cap of 0.78 at the default threshold.

The combined demo starts at threshold 0.6 so pairs and occasional packs can be
tested. Raise it to see more groups. Repeated exploration adds history, so actual
category/group frequencies fall under pressure. Clearing discoveries retains
the profiles; rebuilding encounter pools clears history. Reload starts over.

## Verification and limits

`npm run test:exploration` checks visit probabilities, the shared mundane allowance, animal tiers and cues,
elevation, context, compatibility, articles, quantities,
POI bias, local bans, nearby decay, relationships, forest exception, shared Weight,
exhaustion, people rosters, name weights, location eligibility, descriptor
rates, item placement, clue eligibility, settings, action tiers and fixture rendering data. `npm run audit:exploration` measures fresh
scene controls, POI themes, reserved/connection branches, groups, 1,000 fresh
monster draws per landmark and full-map walks. `npm run test:animals` retains the animal regressions and generator-10
replay fixtures; the portable bundle test covers the shared preview route.
See [the audit assessment](HEX_EXPLORATION_AUDIT.md) for measured distributions,
worldbuilding findings and their limits.

The demo does not implement campaign persistence, import/Undo, fog guards,
per-entity editing or one-time production exploration. Exploration order changes
later results. Random samples assess distributions and variety, not narrative
quality or physical-phone behavior. Use `tests/campaign-exploration.test.js`
for campaign state, fog, edits, transfers and trail dependencies. The Journal
workspace tests exercise both panels and persistence across reloads.
