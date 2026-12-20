# Using Wilderness Almanac

## Build your campaign

Your first library includes **Demo campaign**. Open it to explore with
The Mighty Five. You can rename, edit or delete it like any other campaign.

Choose **New campaign** to create a world from a seed. Adjust water, elevation,
forests and settlements before creating the campaign. The same seed and world
settings recreate the same map.

Select a hex to see its name in the panel bar. On mobile, tap the bar to
open it. **Region** and **Status** appear first in the hex details.
**Exploration** below the details holds discoveries and notes.
Hover over the hex image or tap it to reveal **Use as campaign icon**.

Choose **Edit mode** in the panel bar to edit that hex. On mobile you can
also press and hold a hex to start with just that hex selected. Tap more
hexes to add or remove them. **Edit** opens the controls and **Done** ends
editing.

Change **Visited**, terrain, settlements or adventure sites, then choose **Apply**.
Select one hex to adjust its road exits. **Discard** clears pending changes.
**Shuffle appearance** refreshes scenery on the selected hexes and releases
their crop choices. **Undo** reverses the last action for the whole selection.
Use **Close** or the × in the bar to leave Edit mode.

Open **Appearance** from the bar beneath the map on desktop or the swatches
icon above Expand on mobile. It offers palettes, lighting, animation and
Low poly or Pixelart models. Pixelart uses more resources. Changes apply
immediately. A message at the bottom confirms each change. Close the panel
with ×, Escape or a tap outside it.

## Run an adventure

Drag the party token to track travel. A white outline shows which hex the
party will land on. On mobile you can also tap
a hex, tap the small party token beside **Explore** or **View**, then confirm.
The token button appears alone when exploration is unavailable. Zoom in if
the buttons are hidden. Moving marks the destination visited.
Fog of war limits what players can see. Turn it off to edit the map.

Tap the magnifying glass under the compass to find the party or return to
a visited hex. Search by name, coordinates (such as `1,0` or `2/1,0` for
Region 2), discovery or hex note. Choose a result to centre and zoom the map
just like **Find party**.

In the Party panel, select the location, nearest settlement or nearest POI
value to centre and zoom the map there. Select the visited and explored
counts to show or hide discoveries and notes.

Use the Party Journal for notes, dice rolls and prompts. On mobile, tap
**•••** beside a note to copy, edit or delete it.

On desktop or in the expanded mobile map, use the dice or fan of cards in
the upper left to roll the oracle or draw a Major Arcana card. Each shortcut records the result
in the current period and keeps your map selection. In the Party Journal,
use **Ask oracle** or **Draw an abstract** for the period you are viewing.
Type a question before choosing **Ask oracle** to include it in the entry.

Each draw shows the card’s three meanings in gold, followed by three
world prompts picked at random from the card’s six. Use one or combine
them to inspire a scene, a rumour or a character’s motives. The Party
Journal keeps the prompts you drew and includes them when you copy the entry.

Click or tap the animation to skip to the answer. **Roll again** and
**Draw again** replace that one result. **Continue** or Escape returns you
to the map or Journal. Turning off Animation or using reduced motion skips the reveal.

An oracle roll or abstract draw shows its artwork until the next Journal entry.
Click or tap any result to show or hide its artwork again.

Organize the journal by week, day or session. Mention hexes with `$`,
the party with `@`, and periods with `#`. Movement is logged automatically.

### Explore a hex

Select a hex or the party token to see **Explore** or **View discoveries** on
the corresponding hex. Click empty space on the map or the workspace
background to clear a hex selection. You can also use
**Explore hex** in the Journal or type `/explore` in the current Party Journal
period. Each new search reveals two or three discoveries. Movement alone never
rolls discoveries or advances time. Explore open water from a shore.

Adventurers’ gear turns up most often on battlefields and in strongholds.
Occasionally you may spot a sword in the shallows or an axe in a tree trunk.
Everyday items remain the most common finds.

Choose **Add note** in the results window or **Continue** to return to the map.
**Regenerate** in the top left draws a fresh set and plays the reveal again.
Manual discoveries and notes stay in the Journal. Notes on replaced discoveries
move to the hex.
Open the results again with **View discoveries** on the map (**View** on small
screens), under **Exploration** or by repeating the command. Party Journal
entries start with discoveries hidden. Use **Show discoveries** or
**Hide discoveries** to expand or collapse each list in place. The compass by the
zoom controls shows discoveries and notes. With fog on it also outlines visited hexes.

Click a linked hex name to open its Journal. Follow linked discoveries to
other hexes, or follow a clue by moving and exploring in the indicated direction.
Trails extend at most two hexes.

With fog on, the first search requires the party to be on a visited hex.
You can add, edit and regenerate visible discoveries on any visited hex.
With fog off, select any land or river hex and use **Explore** on the map. Preparing a
hex away from the party leaves the travel log alone. When the party gets there,
**Explore** records the prepared results in the current period.

Choose **Add note** at the bottom of the hex Journal, even before exploring.
If you have discoveries, use **Attach to** to choose one while you write.
Use the **+** beside a discovery to attach a note directly. Hover over a row
or move keyboard focus to it to see its actions. On touchscreens the icons stay
visible. Use the pencil or trash icon on a note to edit or remove it.
The editor shows the hex address and quotes the discovery if you selected one.
Press Enter for a new line or Ctrl+Enter (⌘+Enter on Mac) to save.

Choose **Add discovery** in the hex Journal, even before exploring. You can also
add one from an exploration entry in the Party Journal.
Write a description or choose a category and use **Generate** for an editable
draft. Type `@` to find the party or a discovery, `$` for a hex, or `#` for a
week, day or session. Select a suggestion or accept it with Tab. Saving shows
the new discovery and records the current period. In this single-discovery
window, **Regenerate** asks before replacing just that description. Its period
and attached notes stay in place.

In either Journal, hover over an entry or tap it on a touchscreen to show
its actions. You can also use Tab to reach them. Discoveries and attached
notes have separate actions. You can copy a discovery's description, edit it,
remove it or attach a note. You can also regenerate a generated discovery
in its original category.
**Re-explore hex** at the top of the Journal asks before replacing the generated
set. It keeps manual entries and notes.
Both Journals show the same discoveries. If another discovery depends on one
you want to replace, remove the dependent one first or edit the description.
Use **Undo** to reverse the latest change.

### Party Journal commands

| Command                         | What it does                                                                                                     |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `/help`                         | Show commands and mentions until the next journal entry.                                                         |
| `/clear`                        | Across all periods, remove rolls and draws without notes or questions; dismiss help. Keep notes and travel logs. |
| `/abstract`                     | Draw a Major Arcana card with three meanings and three random world prompts.                                     |
| `/oracle [modifier] [question]` | Ask a yes/no oracle with a matching die image. Both arguments are optional: `/oracle +1 Is the bridge guarded?`  |
| `/d4`                           | Roll a four-sided die.                                                                                           |
| `/d6`                           | Roll a six-sided die.                                                                                            |
| `/d8`                           | Roll an eight-sided die.                                                                                         |
| `/d10`                          | Roll a ten-sided die.                                                                                            |
| `/d12`                          | Roll a twelve-sided die.                                                                                         |
| `/d20`                          | Roll a twenty-sided die.                                                                                         |
| `/explore`                      | Explore the party's current hex or find its previous discoveries.                                                |

Combine dice and modifiers with `+` or `-`: `/2d6+1` or `/d20-d4`.
Spaces separate rolls: `/2d6+1 4d6 1d20`. Each entry allows up to 100 dice across 20 rolls.
The oracle rolls a d6, applies the modifier and limits the result to 1–6:
No, and… / No / No, but… / Yes, but… / Yes / Yes, and….

## Keep and share your work

Campaigns save automatically in this browser and work offline after loading.
Export campaign JSON regularly: clearing browser storage can erase local work.
To import a copy, use the down arrow beside the plus in the **New campaign**
row and choose the exported file. Share-map links contain the
generated world, without your edits, journal or visited hexes. Separate campaigns
on the same map roll their own discoveries.

Optional **Account & sync** saves and loads account copies on
[configured deployments](SELF_HOSTING.md). Transfers are manual.
If saving fails, download unsaved data before closing the app.

Only generator 10 campaigns are supported. Unsupported stored records remain
available through recovery downloads; recovery files cannot be imported as campaigns.
