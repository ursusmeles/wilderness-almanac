# Combined exploration assessment

`npm run audit:exploration` evaluates independent scene
controls, thematic POI comparisons, relationship and activity checks, landmark
samples and four full-map walks. The audit uses fixed random streams. Normal
play draws fresh campaign and encounter randomness.

## Landmark actions

The audit draws 1,000 monsters at each of the 16 landmarks from the same
campaign with empty history. Among these 16,000 fresh rolls, **6,412 (40.1%)**
referred to the selected site. The site share overlaps all three activity tiers.

| Monster activity | Target | Observed | Count |
| ---------------- | ------ | -------- | ----- |
| Mundane          | 60%    | 59.8%    | 9,571 |
| Distinctive      | 30%    | 30.4%    | 4,869 |
| Exceptional      | 10%    | 9.8%     | 1,560 |

The tier and site choice precede ordinary trait selection. A focused abbey
check gives just one trait pair the ability to ring the bell and still
reaches the 10% exceptional share. Compatibility, missing vocabulary, nearby
repeats, connected groups and the separate forest guardian affect live play.

A separate check of all 118 traits at the 16 sites covered 6,248 compatible
pairs and 488,000 combinations of pair, quantity and site. All 160 site
actions were reachable. Checks included sight, flight, hands, diet, physical
bodies, egg-laying, group size, site identity and normalized probabilities.
This verifies explicit rule constraints. Fantasy combinations still need
judgment at the table.

## Independent controls

The audit draws 1,000 fresh single-slot controls per scene with no accumulated
Weight. These isolate the first category. Across eight scenes, 3,739 draws
returned people.

| Measure           | Mundane | Distinctive | Exceptional |
| ----------------- | ------- | ----------- | ----------- |
| People target     | 50%     | 40%         | 10%         |
| People observed   | 50.1%   | 39.6%       | 10.3%       |
| Activity target   | 65%     | 30%         | 5%          |
| Activity observed | 66.3%   | 28.8%       | 4.9%        |

2,450 people results (65.5%) had a descriptor, including 233 with two.
A map-specific role or descriptor appeared in 2,481 results (66.4%). This
measure excludes goods and ordinary roles favoured by the name. It describes
one profile with fresh history at each draw. Repeated visits reduce repetition
and the available choices vary with geography.

### Monster controls

Among monster rolls, matching fey/fungal traits increased from 29.6% to 61.6%
with a mystic site. Undead/immaterial traits increased from 1.2% to 18.6% with a
battlefield and from 1.4% to 13.2% with an abbey. These are matched physical
contexts with/without that POI, using one campaign's frozen vocabulary. They
are not universal quotas across arbitrary campaign pools.

The forest guardian reserved branch appeared in 17.0% of its 600 independent
monster rolls. At threshold 2, 16.7% of the separate mountain monster control
used a pack, party, brood or horde quantity. Default-threshold map walks stayed
mostly single/pair encounters. Connection copying, the 15% gate boundaries,
hint wording, distance, local bans and parent deletion have focused regressions.

Mundane activities appeared in 59.8% of 500 independent ordinary mountain
monster rolls, against a 60% target. Exact probability checks cover the
three activity shares, settled-area preferences, a lone repeated action,
the 10% exceptional cap and exhaustion. Campaign tests cover the seven
theme choices, keyword selection, explicit overrides and the additional
pool-share adjustment required for animal likeness.
Every campaign reserves an actual undead trait rather than allowing a lone
incorporeal descriptor to satisfy that coverage. Fey, fungal and four-element
coverage also stays inside the existing 60-trait pool. Focused checks cover the
terrain boosts, real water/cliff activity requirements and nonliving constructs.

## Shared-map results and interpretation

Four campaigns walked the same fixture in both directions. The 192 visits
produced **464 results**, averaging 2.42 per visit. There were 112 doubles
and 80 triples. Every visit included a distinctive discovery, an exceptional
discovery or a monster. No visit used more than one mundane slot, excluding
monster activity. Categories overlap on a visit.

| Category  | Visits | Share of visits | Results |
| --------- | ------ | --------------- | ------- |
| Animals   | 80     | 41.7%           | 80      |
| Monsters  | 63     | 32.8%           | 63      |
| People    | 69     | 35.9%           | 85      |
| Locations | 139    | 72.4%           | 139     |
| Items     | 97     | 50.5%           | 97      |

Monster visits included 33 close encounters. One of the two visits with
both people and monsters linked them. Focused tests cover the 80% link threshold.

There were 68 visits with both a location and an item. A local discovery
provided the setting for 41 items and 25 actors. The 97 finds included
30 mundane and 67 distinctive objects. None rolled exceptional in these
four walks. Sixty-eight had a compatible clue available and 18 linked to visible discoveries within two
hexes. Tests cover reusing a place, placement constraints and keeping the
identity behind signs secret.

The 143 creature results comprised 24 signs, 55 sightings and 64 close
encounters. Sixteen signs started trails, four continued them and four
pointed back to earlier creatures. Nine trails led to a reveal. Some
routes skipped clues. A separate test checks the 70% roll at the endpoint.

## Travel pacing on generated maps

A separate calibration used nine default generator-10 maps (`density-1` through
`density-9`). Each route searched all eligible hexes once using the campaign
roller and accumulated discoveries, trails and Weight. Routes alternated
between nearest neighbour, centre out and shuffled order. The comparison
kept routes, campaign profiles and independent per-visit random streams
fixed across both sets of rules. Open water accounted for 906 excluded hexes.

| Measure over 3,315 searches | One to three | Two to three |
| --------------------------- | ------------ | ------------ |
| Mean discoveries per hex    | 1.92         | 2.39         |
| Exactly one discovery       | 1,068        | 0            |
| Exactly two discoveries     | 1,430        | 2,026        |
| Exactly three discoveries   | 817          | 1,289        |
| Animals, including signs    | 60.39%       | 56.11%       |
| Monsters, including signs   | 24.68%       | 30.14%       |
| People                      | 15.75%       | 19.70%       |
| Locations                   | 47.69%       | 71.01%       |
| Items                       | 41.81%       | 59.37%       |
| Both monsters and people    | 0.81%        | 1.09%        |

Percentages measure the share of hexes with at least one result of that
kind. The demo has more landmarks than an ordinary campaign. On generated
maps the new rules averaged 2.33 discoveries on roads without settlements
or POIs, 2.45 at POIs outside settlements and 2.63 in settlements.
The map-wide mean is a tuning target. Individual journeys will vary.

### Limits

The layer creates recognisable differences between settled roads, haunted
sites, enchanted places and remote wilderness. Preferred campaign categories add
continuity, while related smaller groups can imply a nearby lair or faction.
Heavy groups remain exceptional, with quieter animals becoming more likely
as nearby narrative Weight grows. Repetition rules prevent identical actions
and monster descriptors from filling one hex.

The composer intentionally permits folklore biology and chimeras. It does not
generate motivations, encounters with consequences, territories or an ecology.
General activities can still be vague. Group hints establish a mechanical
connection, not a full faction simulation. GM playtesting is needed to judge
pacing and which combinations deserve further curation.

The focused animal/monster and bundle checks cover input immutability, physical
water requirements, conditional domestic shares, grammar, shared Weight,
exhaustion, generator-10 replay and self-contained packaging. Desktop browser
interaction complements these checks; it does not verify physical Android
performance or touch behaviour.
