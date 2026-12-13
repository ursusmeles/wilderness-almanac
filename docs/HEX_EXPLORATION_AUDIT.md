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

Each row uses 500 fresh visits with one available slot and no accumulated Weight.
The remaining probability in each row goes to animals.

| Scene | People target | 50% | 40% | 10% |
| People observed | 50.4% | 39.1% | 10.5% |
| Activity target | 65% | 30% | 5% |
| Activity observed | 68.0% | 27.3% | 4.7% |

1,121 people results (66.7%) had a descriptor, including 99 with two.
A map-specific role or descriptor appeared in 1,157 results (68.8%). This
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
produced **416 results**, averaging 2.17 per visit. There were 43 single
results, 74 doubles and 75 triples. In 168 visits (87.5%), at least one
result was distinctive, exceptional or a monster. No visit used more than
one mundane slot, excluding monster activity. Categories overlap on a visit.

| Category  | Visits | Share of visits | Results |
| --------- | ------ | --------------- | ------- |
| Animals   | 101    | 52.6%           | 101     |
| Monsters  | 58     | 30.2%           | 58      |
| People    | 50     | 26.0%           | 57      |
| Locations | 112    | 58.3%           | 112     |
| Items     | 88     | 45.8%           | 88      |

Of 24 visits with just an animal, 17 gave a situational detail. The audit
rejects a plain routine animal as the only result. Monster visits included
nine signs and 27 close encounters. Three of the four visits with people
and monsters linked them. Focused tests cover the 80% link threshold.

There were 66 visits with both a location and an item. A local discovery
provided the setting for 44 items and 19 actors. The 88 finds included
16 mundane, 65 distinctive and seven exceptional objects. Fifty-six had a
compatible clue available and 16 linked to visible discoveries within two
hexes. Tests cover reusing a place, placement constraints and keeping the
identity behind signs secret.

The 159 creature results comprised 28 signs, 64 sightings and 67 close
encounters. Eighteen signs started trails, eight continued them and two
pointed back to earlier creatures. Thirteen trails led to a reveal. Some
routes skipped clues. A separate test checks the 70% roll at the endpoint.

## Travel pacing

A separate comparison replayed 32 fixed routes of 48 different land and
river hexes across four map names. Keeping each route fixed lets different
rolls accumulate Weight and influence later visits without changing the mix
of terrain. This is a sample from the demo map. Settlement density, terrain
and the order of discoveries will differ on other routes.

| Measure over 1,536 visits             | Initial pass only, previous mix | Combined travel rules |
| ------------------------------------- | ------------------------------- | --------------------- |
| Mean results per hex                  | 1.48                            | 2.23                  |
| Visits with only an animal            | 498                             | 164                   |
| At least one monster, including signs | 29.0%                           | 29.0%                 |
| Close monster encounter               | 15.3%                           | 15.6%                 |
| Item placed at a discovered location  | 75                              | 364                   |

The 3,426 results came from 286 singles, 610 doubles and 640 triples.
There were 1,395 noteworthy visits (90.8%), slightly above the 85–90%
target. At two hexes per day, 673 non-overlapping pairs were adjacent.
Only four pairs had just one animal result on each visit, down from 66.
The two-hex day is an interpretation of these routes, not a calendar rule.

| Discovery               | Sample size | Mundane | Distinctive | Exceptional |
| ----------------------- | ----------- | ------- | ----------- | ----------- |
| Animals including signs | 800         | 22.6%   | 63.2%       | 14.1%       |
| People                  | 467         | 48.2%   | 40.3%       | 11.6%       |
| Locations               | 942         | 34.7%   | 55.9%       | 9.3%        |
| Items                   | 771         | 31.4%   | 64.1%       | 4.5%        |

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
