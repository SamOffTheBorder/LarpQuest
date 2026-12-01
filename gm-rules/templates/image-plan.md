# Image plan: <campaign> chapter <NNN>, "<chapter title>"

**Players this chapter:** <n>  **Cap:** <n + 2>  **Planned:** <count, at or under the cap>
**Generator:** Codex <A or B>  **Checker:** Codex <B or A>
**Style bible version:** <v>  **Style anchor:** `visuals/style-anchor.png`

At most one slot per player, plus `extra-1` and `extra-2`. A corrected version of a slot is not another image.

Slots with no strong moment are left out. Say which, in one line, so nobody wonders: <for example "No image for Korr this chapter: his scenes were conversation in the dark.">

## Images

### 01, <slot: character name, or extra-1 / extra-2>
- **File:** `ch<NNN>-01-<slot>-v1.png`
- **Moment:** <one sentence>
- **From the chapter:** "<a short quote showing it happened>"
- **In frame:** <character> (appearance block v<k>), <character> (v<k>)
- **References to open:** `visuals/style-anchor.png`, `visuals/characters/<name>/ref-v<k>.png`, <place reference if any>
- **Spoiler check:** <who saw this in the story; "whole table" or names>
- **Prompt (send exactly this):**

```text
<STYLE BIBLE block, pasted whole>

<CHARACTER block(s), pasted whole>

<LOCATION block, pasted whole, if any>

SHOT: <what is happening; who is where; framing and camera height; light; mood; aspect ratio>
```

### 02, <slot>
<same fields>
