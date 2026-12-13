# Animal exploration prototype

This document describes the animal category and its standalone generator.
The demo combines animals, monsters, people, locations and items. See
[combined exploration](HEX_EXPLORATION.md) for category probabilities, POIs,
relationships, shared Weight and the current demo controls. Animal-only audit
figures below are not percentages of the combined discovery stream.

Run `npm run dev`, then open `/demo/animals/`. The development server serves this
route as one self-contained HTML response, including the renderer, styles and
fonts, so shared previews do not need to forward Vite's asset/module requests.
It rebuilds on the next page load after source changes; this isolated page does
not use hot module replacement. The production build includes the same route.

For a portable copy, run `npm run demo:animals` and open or share
`dist/animal-exploration-demo.html`. This file needs no development server or
external assets. Its interactive map requires WebGL; the hex selector and animal
rolls remain available when WebGL is unavailable. Preview hosts must allow
JavaScript execution.
Both demo export commands also refresh `demo/animals/index.html` for direct-file
previews. That entry is generated; edit `demo/animals/template.html` instead.

The demo has a fixed, hand-authored 61-hex map with sea, a lake, a
connected river, every terrain, a city/town/village, roads and remote wilderness.
It uses the normal Low poly renderer. It is separate from generator 10 and from
the campaign library, editing, fog and persistence. The campaign Journals use the combined engine.

Select land or river-bank hexes and use **Explore hex · up to 3 discoveries**.
Towns and cities guarantee people and can also contain locations, items
and occasional monsters. Both exclude animals. Open water remains unavailable.
Lake and sea shores have dedicated test shortcuts. Aquatic encounters belong
to the explored shore and describe animals in adjacent water.

Repeated exploration appends discoveries and their narrative Weight. A hex never
repeats a species or activity, and a trait on a single animal or pair cannot
repeat within one hex.
The combined demo draws at most one animal group per visit. If creature
choices run out, settlement minimums still apply. Clear discoveries resets
these restrictions while retaining fauna preferences. New encounter pools
uses the entered name to redraw preferences and clears discoveries. Reload starts
a fresh in-memory session. Adjusting the Weight threshold retains discoveries.

## Runtime and content

`src/data/animal-rules.json` is a checked-in, version-3 snapshot of the Animals,
Activities, Sizes, Adjectives and Locations spreadsheet tabs, extended locally
with everyday activities and compatibility rules. It has 70 animals, 38
activities, 18 adjectives and 53 location phrases. There is no runtime spreadsheet request.
Mythical animals retain their species IDs for behaviour and habitat checks.
Their singular and plural display names describe visible features, including
in campaign lists, item clues and reactions from people or other creatures.
Animal rules versioning is independent of world generator 10.

`animal-context.js` derives context from plain world cells; `animal-exploration.js`
returns plain discovery objects. Neither imports DOM or Three.js. The public
API in `src/generation.js` provides:

- `createAnimalCampaign(name, { random })`: retain every species and freeze
  per-species chances, five preferred natural species and a stronger signature
  species. Campaigns reconstruct the profile from the original name and
  independent random entropy. A display-name edit preserves the profile.
- `generateAnimalEncounters(world, key, campaign, options)`: return up to three
  discoveries without changing inputs. Each carries `type: 'animal'` and its own
  `id`, optionally supplied by `options.nextId`. Defaults are fresh `Math.random` and a
  base Weight threshold of 0.18. Return fewer results at exhaustion; return an
  empty array for an exhausted hex. Physical unavailability still fails explicitly.
- `animalChoices(...)`: expose the exact next-draw probabilities, effective
  species cap, availability, exhaustion flag and explanatory reason.

Every campaign retains all 70 species. Preferences and recognized map-name words
alter chances rather than removing animals. The explicit name dictionary covers
wet, sea, forest, mountain, cold, warm, settled and strange themes. It is a bounded
word dictionary, not general language understanding, and cannot override physical
eligibility. Ordinary mountain coverage includes ibex, mouflon, marmot, mountain
hare and ptarmigan alongside chamois, reindeer and existing predators/birds.

Mythical rarity is balanced as a category independently of its catalogue size.
The pre-domestic target is `(0.1 + 0.3 × habitatWilderness²) × strangeThemeBonus`,
bounded at 50%, then divided by `1 + 0.3 × sqrt(nearbyWeight / localCap)`.
Expected Weight ranks species within the category before that balance; neighbourhood
pressure also reduces the category itself. The roughly 15% target is measured
over a full-map walk, with variation by habitat, history and name. It is not a
flat per-hex 15% roll.

Animals also have an explicit `prominence` multiplier independent of narrative
Weight. Substantial wildlife such as deer, elk, bison, boar, wolves, bears and
mountain herds use 3; ordinary wildlife uses 1; atmospheric fauna such as hares,
sparrows and smaller flocks use 0.5. This favours substantial encounters without
giving harmless birds the same frequency as a useful wilderness discovery.
Every eligible species retains positive probability. Mythical animals use 3,
with their combined rarity controlled by the separate category balance above.
Domestic species keep 1, and prominence is never applied to their chances.
The existing Weight pressure, habitat rules and final probability cap still apply.

### Animals in a combined visit

The five-category demo uses `visitAnimalChoicesForContext` for the
inspector and for draws. Within the ordinary wild share, large animals and
birds of prey such as eagles receive an extra 0.8 on their multiplier.
Dangerous or venomous wildlife gets another 0.8 and hunters of normal or
higher prominence another 0.7. Reapply the cap within that share. This
preserves the probabilities of individual domestic and mythical species.

`drawVisitAnimal` keeps the standalone selector's anatomy and habitat rules.
The combined target is 25% mundane, 60% distinctive and 15% exceptional
over a journey. Mythical species supply the exceptional share. A sign or
reveal counts as distinctive. A mundane result uses an everyday activity,
with a 20% roll for a compatible ordinary adjective. A distinctive or
exceptional result doubles the group and distinctive-action weights,
favours larger groups by their size multiplier and gives eligible singles
and pairs an 80% adjective roll. Weight still limits group size.
A distinctive animal can be resting or passing through. Give it a specific
observation, an interaction or a trail. A lone ordinary animal still provides
a useful detail, setting or link. See [combined exploration](HEX_EXPLORATION.md)
for how the mundane allowance is shared across categories.

## Context and selection

Inputs are map-name themes, current and neighbouring terrain, POL footprints,
roads, sea/freshwater proximity, derived wilderness and existing discoveries.
POI type, presence and proximity are not read. Decorative props, palette,
lighting, time and weather are not inputs. Roads affect exploration even when
the map generator originally connected them to a POI.

Towns, cities and open-water hexes have no animal rolls. Domestic animals are
eligible only in villages, within one hex of a POL footprint, on a road in the
selected hex, or on farmlands regardless of POL distance. A nearby road alone
cannot grant eligibility. The domestic/wild mixture is 75/25 on farmlands and in
villages, and 50/50 on roads or within one hex of a POL; 75% wins overlaps.

Filter discoveries before each draw: reject a species or activity already used
in the selected hex. Reject adjectives used on singles or pairs at distance zero
or one, including Weight opt-outs. When no adjective remains, plain singles and pairs stay
available. Changing the location phrase cannot bypass an activity ban. Each new
result immediately enters the history for subsequent results in the same batch.

Ordinary actions such as grazing, preening and travelling have no nearby
activity penalty. Five actions carry the `distinctive` flag. Building a dam,
spinning webs, gnawing branches, feeding on a carcass and following a scent
receive a quarter of their usual selection weight per use one hex away and
half per use two hexes away. This adjustment is within the chosen animal's
activity list. It does not penalize the animal itself or change narrative Weight.

Activities require the corresponding anatomy or diet. Birds preen, ruminants
chew cud, and fish can glide along the bottom. Flying creatures do not get
walking-trail or fresh-track descriptions. The adjective draw excludes
restless animals at rest and the redundant combination of watchful and keeping
watch. Size and local adjective restrictions still apply.

Species chances normally have an upper bound of 25%. Redistribute clipped mass
among other eligible species while preserving domestic proportions. Exhaustion
can make that quota impossible: the cap takes precedence over a domestic quota,
and with fewer than four species the minimum possible cap is `1 / speciesCount`.
The demo displays this higher cap. Physical restrictions and repetition bans
always take precedence; never invent a candidate or repeat one to fill a batch.

Water-only animals require compatible water within one hex of the explored land.
Freshwater fish use rivers/lakes, marine animals use ocean; an unrelated water
kind cannot grant eligibility. Fish in an adjacent lake can therefore be observed
from a mountain shore without being placed on the mountain. Semi-aquatic land
animals require nearby fresh water or wetlands and are excluded from bare
mountains. Waterbirds require a nearby water edge or wetlands and are also
excluded from bare mountain land scenes. Rivers include traversable banks.

After eligibility/repetition filters, species chances combine frozen preferences,
strong current-terrain affinity, weaker neighbouring terrain, water access,
civilization, wilderness, prominence, expected Weight, mythical rarity and the species cap.
Repeated settlement cells count as one POL; influence weakens at one/two steps,
and distance to civilization still distinguishes the deep wild. POIs are excluded
from every step, including activity and location selection.

Choose species before details: the number of valid activities or locations must
not increase a species' chance. Choose single/group with 60/40 priors when both
are allowed, then an eligible size, activity, optional adjective and location.
Conditional form/size probabilities incorporate Weight without counting it twice.

Singles receive an adjective with 45% probability and pairs with 30%, provided
at least one unused compatible trait remains. Each adjective has explicit
allowed size IDs (`single`, `pair`), anatomy filters and a relative chance.
Larger groups never receive adjectives. The composer inserts pair traits after
“of” and keeps the group's article and plural activity: “A pair of unusually
large deer graze here.” Single articles follow the adjective, including “An
imposing elk” and “A young deer”.

New traits are young, magical, breathtaking, majestic, restless, fearless,
skittish, sleek, imposing and painfully thin. Scarred, limping, one-eyed and painfully thin
are restricted to individuals; anatomy still constrains limping and one-eyed.
Magical and breathtaking each have relative chance 0.65 versus young at 1,
calibrated for approximately 1.5% of all discoveries each across a full map.
Trait spacing and compatible anatomy make this an observed rate rather than a
fixed per-encounter percentage. These are
descriptive prompts, with no spell/power generation or extra narrative Weight.
Adding adjectives does not change species probabilities or domestic proportions.

## Location wording

Every singular/plural activity contains exactly one `{place}` slot and declares
its location family: ground, route, air, cover, burrow, web, perch, bank, water or
shallows. Each Locations row has a phrase, accepted families, required/forbidden
animal tags, allowed terrain, water requirement, minimum wilderness and chance.
Every required tag must match; forbidden tags reject any match; family/terrain
lists are ANY-of filters. A blank terrain or water restriction adds no condition.

Examples include “somewhere around”, “in the nearby bushes”, “beneath the canopy”,
“deep in the forest”, “across the nearby slopes”, “over the treetops” and “in the
waters nearby”. Deep forest requires dense forest and wilderness at least 0.6;
branches/webs require woodland, bushes require cover-seeking anatomy and suitable
terrain, and water phrases require compatible physical water. Generic ground
locations do not get attached to water-only animals: their live/rest/hunt/travel
activities use water locations. Swimming and wading use separate anatomy tags.

Water access codes are `any`, `fresh`, `sea`, `open`, `deep`, `river` and `lake`. `any`
includes a wetland pool for semi-aquatic animals; water-only fish/marine mammals
still need actual river/lake/ocean water. `open` means lake/ocean. `deep` requires
a mapped river, lake or ocean, with no inference about exact depth. Only divers
can dive or surface, and dives exclude shallow and reed-edge phrases. Drinking
requires fresh water and dam-building requires a river. The location must match
that same water requirement even when several kinds of water are nearby.

Prefer unused locations within the selected hex when alternatives remain. This
is a wording preference; species/activity/trait repetition rules are hard bans.
Activities own their sentence structure, so a travel phrase can use “along a
narrow trail” while circling uses “overhead”. The composer adds punctuation and
uses explicit articles for the first spoken noun/adjective/group phrase.

## Narrative Weight

Weight is narrative importance, independent of combat danger and base rarity.
Single animals retain their small positive species Weight; a group multiplies it
by its size factor. A wolf pack is 0.08 × 2 = 0.16. Adjectives add no Weight.

Existing discoveries in the same hex contribute full Weight; distance one/two
contributes 0.75/0.5, and greater distances contribute nothing. The local cap is
`baseThreshold × (0.8 + 0.5 × wilderness)`. This makes an uncivilized area slightly
more able to contain a significant animal. Remote dense forest uses the same
full-wilderness cap as monsters. Animal habitat, group-size and mythical
preferences retain the continuous `habitatWilderness` score (0.965 there).

For candidate encounter Weight `w`:

```text
oversized = max(0, (w - localCap) / localCap)
initial = 1 / (1 + 6 × oversized × (w / 0.08)²)
crowding = (1 + nearbyWeight / localCap)^(-2 × w / 0.20)
chance multiplier = initial × crowding
```

Separating initial oversize from neighbourhood pressure prevents heavy/light
odds from increasing as both candidates pass the cap. The multiplier remains
positive, with a numerical underflow safeguard; ordinary low-Weight encounters
retain much more chance under crowding. Mythical balancing and probability caps
then operate as described above.

This is a soft budget. An important animal always retains a positive chance,
while ordinary low-Weight encounters become more likely as the area fills. The
second and third result see earlier results in the same batch. Results from all
previous explorations remain counted; the demo does not replace earlier rolls.
Future NPC/treasure discoveries can use the same positional Weight interface.
Manual discoveries may opt out with `countsTowardWeight: false`.
The combined demo starts at 0.6 rather than this animal-only API's default 0.18.

## Verification and interpretation

Run `npm run test:animals` for focused invariants and `npm run audit:animals` for
the seeded, repeatable distribution audit. Only verification uses seeded streams;
normal exploration and pool creation use fresh randomness. The audit must pass
before making changes to the demo around new selection rules.
`node --test tests/animal-demo-bundle.test.js` checks standalone packaging and
the development preview route without changing encounter logic.

The audit walks separately sampled preference profiles in both traversal
directions, enumerates compatible helpers/locations, measures independent scene
controls and repeatedly explores a hex until exhaustion. See [the audit
assessment](ANIMAL_EXPLORATION_AUDIT.md) for findings and limits. Replay fixtures
verify that generator-10 world and dressing hashes remain unchanged.

For production saves, editing, Undo, one-time exploration and fog guards, see
[the campaign integration](HEX_EXPLORATION.md#campaign-integration).
