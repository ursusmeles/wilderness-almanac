# Animal generation assessment

`tools/audit-animal-exploration.mjs` evaluates independent scene rolls, full-map
history and repeated exploration until exhaustion. It reports metrics, asserted
quality gates and sample sentences. These checks assess a fauna layer; they do
not prove narrative quality or a complete ecosystem.

## Recorded baseline

The standalone version-3 animal rules audit generated **34,101 results**. Sixty distinct
preference profiles walked the **46 rollable hexes** of the 61-hex map in both
traversal directions. This test requests three animals per hex to stress
species and activity variety. The combined demo limits each visit to one
animal group. Towns, cities and open water were checked as unavailable.
The full catalogue was retained in every profile. Independent controls sampled
settlement approaches, wilderness, rivers and lake/sea shores; crowding controls
compared the same mountain scene with zero and 0.6 existing Weight.

The helper count includes 243,759,660 eligible form/adjective/activity/location
combinations summed across profiles. The shared physical map has 4,062,661 such
combinations before discovery restrictions; repeating them over 60 profiles does
not make them distinct sentences or independent samples.

| Measure                                                | Observed       |
| ------------------------------------------------------ | -------------- |
| Distinct preferences from 60 campaigns                 | 60             |
| Fewest species seen during a full walk                 | 42             |
| Species seen across full walks                         | 65 of 70       |
| Everyday activities during full walks                  | 95.97%         |
| Actions beyond living, resting and travelling          | 80.75%         |
| Mythical animals during full walks                     | 14.25%         |
| Substantial wildlife/beasts among non-domestic results | 64.82%         |
| Atmospheric fauna among non-domestic results           | 11.88%         |
| Pairs with an adjective during full walks              | 31.70%         |
| Magical adjective during full walks                    | 1.64%          |
| Breathtaking adjective during full walks               | 1.68%          |
| Sentences containing “here” during full walks          | 3.02%          |
| Location phrases seen during full walks                | 52 of 53       |
| Limping/one-eyed animals during full walks             | 1.75%          |
| Most common species during full walks                  | Chamois, 4.18% |
| Highest next-draw species chance in the walks          | 25%            |
| Highest next-draw giant-raven chance in the walks      | 13.37%         |
| Mean Weight, empty remote mountain control             | 0.0940         |
| Mean Weight, same scene with 0.6 nearby Weight         | 0.0743         |
| Domestic share on the remote forest road               | 50.43%         |
| Domestic share in the village                          | 74.33%         |

The two activity measures overlap. Ordinary behaviours such as preening, grazing
and hunting count toward both. Five activities have the distinctive flag and
receive a nearby repetition penalty. Across 8,280 full-walk results, these
accounted for 4.03%. All 38 actions and 53 locations have eligible combinations
on the fixture, including the location missed in the sample.

The mythical target applies across a full walk. The isolated mountain control
was 35.02% mythical and the crowded comparison was 26.24%. Settled and low-wilderness
controls were much lower. Local probabilities remain uneven, and exact outcomes
vary with campaign preferences, discovery order and fresh randomness.

Focused regressions cover all seven domestic species, the 75% farmland/village
and 50% road/POL mixtures, grammar/articles, shore salinity, all compatible helper
forms, repetition scopes, exhaustion and generator-10 replay fixtures.
Prominence regressions compare against neutral multipliers and verify that
every domestic species retains its probability. Pair regressions check plural
grammar, articles, adjective rates, size restrictions and nearby trait spacing.

## Selection and compatibility findings

- A sampled catalogue plus the old mythical wilderness multiplier allowed a
  giant raven to reach 71.87% in a reproduced mountain case. All 70 animals are
  now retained, ordinary mountain coverage is expanded, mythical rarity has an
  independent category target, and per-species probability is capped at 25%.
  If fewer than four fresh species remain, `1/N` is the smallest possible cap;
  the demo displays this exception. Quotas never bypass physical/repetition bans.
- Species and activities are banned after appearing in a hex. This includes
  earlier explorations, not just the current three-result batch. Changing a
  place phrase cannot evade an activity ban. At exhaustion, return the remaining
  valid results and stop rather than forcing repeats.
- Traits on singles and pairs are banned at distance zero or one after use. Plain
  singles and pairs stay available when traits run out. Weight opt-outs still participate in these
  repetition checks; deleting/clearing history removes their restrictions.
- Open-water hexes cannot be explored. Water-only species use compatible actual
  water within one hex of an explored shore and always receive water wording.
  The freshwater/marine filters keep pike out of ocean-only scenes and dolphins
  out of lake-only scenes. Terrestrial animals do not gain water activities from
  an unrelated nearby body of water.
- The Locations table separates phrases from activity grammar. Terrain, animal
  anatomy, water access and wilderness constrain the phrase, so woodland,
  mountain, bank and aquatic descriptions remain compatible. Swimming and wading
  retain separate requirements. Reusing a place phrase is discouraged while
  alternatives remain; this does not alter species probability.
- Drinking and dam-building filter both the available waters and the wording.
  At a mixed shore a beaver cannot build a dam beside the lake and a deer
  cannot drink from the sea. Diving excludes wetland pools and shallow phrases.
  Focused checks also cover diet, wings, ruminants, tracks, tongue flicking,
  group grammar and adjective conflicts.
- The former combined Weight denominator could increase heavy/light odds after
  both candidates crossed the budget. Initial oversize and neighbourhood
  pressure now multiply separately. Regression tests check that increasing
  nearby Weight consistently decreases heavy/light candidate odds; the full
  control also shows lower average encounter importance under crowding.
- Helper counts never determine species chance. Form/size Weight calculations
  use conditional probabilities, and compatible activities/locations are chosen
  only after species selection. POIs and decorative props remain excluded.
- Explicit prominence multipliers favour substantial wildlife over atmospheric
  fauna independently of narrative Weight. Domestic species and their 50/75%
  mixtures retain their previous probabilities. Mythical rarity has its own
  approximately 15% full-map target, so adding more mythical catalogue rows does
  not make beasts dominate the map.
- Singles have a 45% adjective chance and pairs have 30% while compatible unused
  traits remain. Injury traits stay single-only; larger groups remain plain.
  Magical and breathtaking each target approximately 1.5% of all discoveries.
  Their relative chance is 0.65, versus young at 1. Adjectives
  add no narrative Weight and do not generate mechanical powers.

## Worldbuilding assessment and limits

The results provide varied local texture: domestic country around settlements,
fish observed from banks, woodland predators and large grazers, and mountain
herds between beasts. The woodland control's leading natural species are bison,
deer, bears, wolves and boar. Small fauna remains present, especially as nearby
narrative Weight accumulates. Signatures and name-based preferences distinguish campaigns
without making basic fauna disappear. Different locations make successive
sentences less repetitive while retaining useful actions such as grazing,
hunting, scavenging and dam-building.

The catalogue remains deliberately broad fantasy plausibility. A giant raven
and an ordinary raven are distinct species IDs; likewise, different activities
such as hunting and scavenging can coexist. The system does not infer semantic
synonyms or forbid similar ecological roles. Manual content without structured
species/activity/trait IDs cannot participate in those ID-based bans.

Activity exhaustion is expected in the repeatable test demo. Campaigns
use one-time exploration by default. Deep
repeated tests can distort domestic proportions when unused domestic species
run out, and mythical share can increase if only mythical species remain.
The 25% cap and domestic mixtures are measured on viable fresh candidate sets.

The standalone animal selector does not model territories or migration.
The [combined demo](HEX_EXPLORATION.md) adds short trails, links to visible
discoveries and practical cues for routine solo animals. GM playtesting is still
needed to judge pacing when animals share discoveries with NPCs, locations and
treasure. Browser checks do not establish physical Android behavior.
