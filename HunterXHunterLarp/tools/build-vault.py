#!/usr/bin/env python3
"""Rebuild the player-facing Obsidian vault from the campaign files.

    python tools/build-vault.py

The campaign folder is the source of truth. This script copies the parts players
may read into `obsidian/Hunter x Hunter larp/` as linked notes, one per place,
group, person, era and Nen topic.

Rules it follows:
  * GM-private material never enters the vault: GM.md, threads/, and
    entities/npcs/original.md are not read at all, any "GM-private" line or
    section in the other files is removed, and so is each group's
    "Next, if nobody interferes" line (the GM's view of what is coming).
  * A manifest records ownership of generated notes and assets. Templates omit
    the generated marker and footer so they can be used in human notes.
  * Stale owned notes and assets are moved to `obsidian/_retired/`, and the
    whole player-visible vault is validated. Nothing is deleted.
"""
import io
import json
import os
import tempfile
from datetime import date
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent          # HunterXHunterLarp/
VAULT = ROOT / "obsidian" / "Hunter x Hunter larp"
GMRULES = ROOT.parent / "gm-rules"
PLAYERS = ["Sammy", "Tamarii", "Noah", "David", "Gino"]  # one question sheet each

MARK = "generated: true"
F_START, F_PLAY, F_ZERO, F_WORLD = "00 Start Here", "01 How We Play", "02 Session Zero", "03 World"
F_CHARS, F_CHAPTERS, F_IMAGES, F_TEMPLATES = "04 Characters", "05 Chapters", "06 Images", "Templates"
F_STORY = F_CHAPTERS + "/Story"

# Strings that exist only in GM-private files. If one shows up in the vault, stop.
SPOILER_SENTINELS = ["Karsa Codex", "Karsa Breath", "Absalom", "Promissory Note", "hidden patron",
                     "Sump Vault", "Trophy Room", "Ambrose Fitch", "Alder Dunmore", "Housecall",
                     "Drowned Foreman"]

# Backticked file references in the source text -> note names in the vault.
PATHMAP = {
    "rules/nen.md": "Nen", "nen.md": "Nen",
    "rules/progression.md": "Progression", "progression.md": "Progression",
    "rules/universe.md": "World guide",
    "rules/house-rules.md": "House rules",
    "entities/locations.md": "Places",
    "entities/factions.md": "Groups",
    "entities/npcs/canon.md": "People", "canon.md": "People",
    "session-zero.md": "Session zero",
    "canon-exceptions.md": "Canon exceptions",
    "rulings-log.md": "Rulings log",
    "STATE.md": "Current state",
    "visuals/style-bible.md": "Style bible",
    "gm-rules/UNIVERSAL_GM_RULES_v2.md": "GM rules v2 (full text)",
    "gm-rules/image-workflow.md": "Image workflow (full text)",
    "gm-rules/campaign-folder.md": "Campaign folder guide (full text)",
    "gm-rules/lessons-from-past-campaigns.md": "Lessons from Naruto and Black Clover",
    "gm-rules/README.md": "What changed from v1 and why",
    "UNIVERSAL_GM_RULES_v2.md": "GM rules v2 (full text)",
    "image-workflow.md": "Image workflow (full text)",
    "campaign-folder.md": "Campaign folder guide (full text)",
    "lessons-from-past-campaigns.md": "Lessons from Naruto and Black Clover",
}

# Lines that are the GM's and must not reach the vault, beyond the GM-private labels.
PRIVATE_LINES = [r"^\s*-\s+\*\*Next, if nobody interferes:?\*\*"]
SOURCE_SPOILERS = ("> [!warning] Spoilers for the manga and anime\n> These notes describe what happens in the "
                   "source story, including deaths and endings of arcs. They do not spoil our own story.")

# heading (number and tag removed) -> (note title, aliases)
OVERRIDES = {
    # places
    "Zaban City and the Exam entrance": ("Zaban City", []),
    "The Milsy Wetlands (Swindlers' Swamp)": ("Milsy Wetlands", ["Swindlers' Swamp", "Numere Wetlands"]),
    "Visca Forest Preserve and Split Mountain": ("Visca Forest Preserve", ["Visca Forest", "Split Mountain"]),
    "Kukuroo Mountain (Republic of Padokea)": ("Kukuroo Mountain", ["Republic of Padokea", "Padokea"]),
    "Lukso Province (the Kurta lands)": ("Lukso Province", []),
    "The Mitene Union": ("Mitene Union", ["NGL", "East Gorteau", "Peijin"]),
    "Swaldani City (Hunter Association HQ)": ("Swaldani City", []),
    "The Kakin Empire": ("Kakin Empire", ["Kakin"]),
    "Lake Mobius and the Dark Continent's edge": ("Lake Mobius", []),
    "The Black Whale No. 1": ("Black Whale", ["Black Whale No. 1"]),
    "The World Tree": ("World Tree", []),
    "The Verrow Reach": ("Verrow Reach", []),
    "The Ashfall Line": ("Ashfall Line", []),
    # groups
    "The Hunter Association": ("Hunter Association", ["Association"]),
    "The Zoldyck Family": ("Zoldyck Family", ["Zoldycks", "Zoldyck family"]),
    "The Phantom Troupe (Genei Ryodan)": ("Phantom Troupe", ["Troupe", "Genei Ryodan"]),
    "The Mafia Community and the Ten Dons": ("Mafia Community", ["Ten Dons", "Shadow Beasts", "mafia community"]),
    "The Nostrade Family": ("Nostrade Family", ["Nostrade family"]),
    "The Kakin Royal Family and its Mafia Families": ("Kakin Royal Family", []),
    "The Chimera Ants and Survivors": ("Chimera Ants", ["Chimera Ant"]),
    "NGL's Hidden Leadership (Gyro's D2 trade)": ("NGL's Hidden Leadership", ["Gyro"]),
    "Kurta Survivors": ("Kurta Survivors", ["Kurta"]),
    "Heavens Arena's Floor Masters": ("Heavens Arena's Floor Masters", ["Floor Masters"]),
    "The Quiet Ledger": ("Quiet Ledger", ["Ledger"]),
    "Greywater Salvage Company": ("Greywater Salvage Company", ["Greywater"]),
    "The Lantern Wardens": ("Lantern Wardens", ["Wardens"]),
    "The Collectors' Table": ("Collectors' Table", []),
    "The Null Choir": ("Null Choir", ["Choir"]),
    # people
    "Isaac Netero": ("Isaac Netero", ["Netero"]),
    "Cheadle Yorkshire": ("Cheadle Yorkshire", ["Cheadle"]),
    "Pariston Hill": ("Pariston Hill", ["Pariston"]),
    "Ging Freecss": ("Ging Freecss", ["Ging"]),
    "Mizaistom Nana": ("Mizaistom Nana", ["Mizaistom"]),
    'Biscuit "Bisky" Krueger': ("Biscuit Krueger", ["Biscuit", "Bisky"]),
    "Morel Mackernasey": ("Morel Mackernasey", ["Morel"]),
    "Knuckle Bine and Shoot McMahon": ("Knuckle Bine and Shoot McMahon", ["Knuckle", "Shoot McMahon"]),
    "Knov and Palm Siberia": ("Knov and Palm Siberia", ["Knov", "Palm Siberia"]),
    "Gon Freecss": ("Gon Freecss", ["Gon"]),
    "Killua Zoldyck": ("Killua Zoldyck", ["Killua"]),
    "Leorio Paradinight": ("Leorio Paradinight", ["Leorio"]),
    "Hisoka Morow": ("Hisoka Morow", ["Hisoka"]),
    "Illumi Zoldyck": ("Illumi Zoldyck", ["Illumi"]),
    "Silva and Zeno Zoldyck": ("Silva and Zeno Zoldyck", ["Silva", "Zeno"]),
    "Gotoh and the butlers": ("Gotoh and the butlers", ["Gotoh"]),
    "Chrollo Lucilfer": ("Chrollo Lucilfer", ["Chrollo"]),
    "The Spiders (rank and file)": ("Spiders (Troupe members)", ["Spiders"]),
    "Light and Neon Nostrade": ("Light and Neon Nostrade", ["Light Nostrade", "Neon Nostrade", "Neon"]),
    "The Ten Dons and the Shadow Beasts": ("Ten Dons and Shadow Beasts (people)", []),
    "Battera and Tsezguerra": ("Battera and Tsezguerra", ["Battera", "Tsezguerra"]),
    "The surviving Ants: Meleoron, Ikalgo, Colt, Welfin and others": ("Surviving Chimera Ants", ["Meleoron", "Ikalgo", "Colt", "Welfin"]),
    "The Zodiacs as a body": ("Zodiacs", []),
    "The Kakin princes": ("Kakin princes", []),
    # world guide sections
    "The Hunter Association (world guide)": ("Hunter Association - licence, exam and ranks", []),
    "Confidence report": ("Confidence report (what we are unsure of)", []),
    # nen
    'Capacity ("memory")': ("Capacity (memory)", ["Capacity"]),
    "Conditions, limitations and vows": ("Conditions, limitations and vows", ["vows", "Vows"]),
    "Aura bands": ("Aura bands", ["aura bands"]),
    "The Hatsu worksheet": ("Hatsu worksheet", []),
    "The hexagon": ("The hexagon", []),
}

written = {}      # relative path -> content, everything this run produced
skipped = []      # notes we would have written but someone owns
notes = []        # generated notes awaiting linking: dicts
forms = {}
assets = {}
manifest = None


# ---------------------------------------------------------------- helpers

def read(path):
    return Path(path).read_text(encoding="utf-8").replace("\r\n", "\n")


LABEL = r"gm[- ]?private"
LABEL_FORM = r"(?:\*\*(?:\[" + LABEL + r"\]|" + LABEL + r":?)\*\*:?|\[" + LABEL + r"\]|" + LABEL + r":)"
LIST = re.compile(r"^(\s*)(?:[-*+]\s+|\d+\.\s+)(.*)$")
HEADING = re.compile(r"^ {0,3}(#{1,6})\s+(?:\d+[a-z]?\.\s*)?(.*)$", re.I)


def fence_lines(text):
    fence = None
    for line in text.splitlines(keepends=True):
        m = re.match(r"^ {0,3}(`{3,}|~{3,})", line)
        inside = fence is not None
        if m:
            marker = m.group(1)
            if fence is None:
                fence = marker
            elif marker[0] == fence[0] and len(marker) >= len(fence) and not line[m.end():].strip():
                fence = None
            yield line, True
        else:
            yield line, inside


def strip_private(text, source=None):
    if source:
        first = [line for line in text.splitlines() if line.strip()][:5]
        if any(re.match(r"^\s*(?:\*\*)?" + LABEL + r"\b", line, re.I) for line in first):
            sys.exit("STOP: private file banner in " + str(source))
    lines = list(fence_lines(text))
    out, private_level, i = [], None, 0
    while i < len(lines):
        line, code = lines[i]
        h = None if code else HEADING.match(line)
        if private_level is not None:
            if not h or len(h.group(1)) > private_level:
                i += 1
                continue
            private_level = None
        if h and re.match(LABEL + r"\b", h.group(2), re.I):
            private_level = len(h.group(1))
            i += 1
            continue
        item = None if code else LIST.match(line)
        private_item = item and (re.match(LABEL_FORM, item.group(2), re.I) or
                                 any(re.match(p, line) for p in PRIVATE_LINES))
        if private_item:
            indent = len(item.group(1).expandtabs(4))
            i += 1
            while i < len(lines):
                nxt, nxt_code = lines[i]
                if not nxt.strip():
                    if i + 1 < len(lines) and lines[i+1][0].strip() and len(lines[i+1][0].expandtabs(4)) - len(lines[i+1][0].expandtabs(4).lstrip()) > indent:
                        i += 1
                        continue
                    break
                next_item = None if nxt_code else LIST.match(nxt)
                if (not nxt_code and HEADING.match(nxt)) or (next_item and len(next_item.group(1).expandtabs(4)) <= indent):
                    break
                i += 1
            continue
        if not code and not item and re.match(r"^\s*" + LABEL_FORM, line, re.I):
            i += 1
            while i < len(lines) and lines[i][0].strip():
                i += 1
            continue
        out.append(line)
        i += 1
    return "".join(out).rstrip("\n")


def split_on(text, level):
    pat = re.compile(r"^" + "#" * level + r" (.+)$")
    matches, pos = [], 0
    for line, code in fence_lines(text):
        m = None if code else pat.match(line.rstrip("\n"))
        if m:
            matches.append((pos, pos + len(line.rstrip("\n")), m.group(1)))
        pos += len(line)
    if not matches:
        return text, []
    return text[:matches[0][0]], [(h, text[end:matches[i+1][0] if i+1 < len(matches) else len(text)])
                                  for i, (_, end, h) in enumerate(matches)]


def parse_heading(h):
    """'22. Port Verrow `[O]`' -> ('Port Verrow', 'O')."""
    h = h.strip()
    tag = None
    m = re.search(r"\s*`?\[([^\]]+)\]`?\s*$", h)
    if m:
        tag, h = m.group(1), h[:m.start()].strip()
    h = re.sub(r"^\d+[a-z]?\.\s*", "", h)
    return h, tag


def title_for(heading, kind=None):
    key = heading + " (world guide)" if kind == "guide" and heading == "The Hunter Association" else heading
    if key in OVERRIDES:
        return OVERRIDES[key]
    t = re.sub(r"\s*\([^)]*\)\s*$", "", heading)
    return t, []


def safe_name(s):
    s = re.sub(r'[\\/:*?"<>|#^\[\]]', "", s)
    return re.sub(r"\s+", " ", s).strip().rstrip(".")


def canon_tag(tag):
    if not tag:
        return None
    t = tag.strip()
    if t.startswith("C?"):
        return "canon/unsure"
    if t.startswith("C"):
        return "canon/source"
    if t.startswith("O"):
        return "canon/original"
    return None


def map_paths(text):
    for key in sorted(PATHMAP, key=len, reverse=True):
        text = re.sub(r"`(?:\.\./)*" + re.escape(key) + r"`", "[[" + PATHMAP[key] + "]]", text)
    return text


def trim(text):
    lines = text.split("\n")
    while lines and lines[0].strip() in ("", "---"):
        lines.pop(0)
    while lines and lines[-1].strip() in ("", "---"):
        lines.pop()
    return "\n".join(lines)


def drop_h1(text):
    return re.sub(r"\A\s*# .*\n", "", text, count=1)


def add(folder, title, body, source, tags=(), aliases=(), link=True, extra=None):
    notes.append({"path": (folder + "/" if folder else "") + safe_name(title) + ".md", "title": safe_name(title),
                  "body": trim(body), "source": source, "tags": [t for t in tags if t],
                  "aliases": list(aliases), "link": link, "extra": extra or {}})


def autolink(body, targets, self_title):
    lines, used = body.split("\n"), set()
    fenced = list(fence_lines(body))
    for i, line in enumerate(lines):
        if (i < len(fenced) and fenced[i][1]) or line.startswith("#") or not line.strip():
            continue
        indent = len(line.expandtabs(4)) - len(line.expandtabs(4).lstrip())
        if indent >= 4:
            previous = next((x for x in reversed(lines[:i]) if x.strip() and len(x.expandtabs(4)) - len(x.expandtabs(4).lstrip()) < indent), "")
            if not LIST.match(previous):
                continue
        is_table = line.lstrip().startswith("|")
        for name, title in targets:
            if title == self_title or title in used or name not in line:
                continue
            pat = re.compile(r"(?<![\w\[|/-])" + re.escape(name) + r"(?![\w\]|])")
            segs = re.split(r"(`[^`]*`|\[\[[^\]]*\]\]|\[[^\]]*\]\([^)]*\)|<https?://[^>]+>|https?://[^\s<>]+)", line)
            for si in range(0, len(segs), 2):
                m = pat.search(segs[si])
                if not m:
                    continue
                if name == title:
                    link = "[[" + title + "]]"
                elif is_table:
                    link = "[[" + title + "\\|" + name + "]]"
                else:
                    link = "[[" + title + "|" + name + "]]"
                segs[si] = segs[si][:m.start()] + link + segs[si][m.end():]
                line = "".join(segs)
                used.add(title)
                break
        lines[i] = line
    return "\n".join(lines)


def yaml_list(key, items):
    if not items:
        return ""
    return key + ":\n" + "".join('  - "' + str(x).replace('"', "'") + '"\n' for x in items)


def render(n):
    template = n["path"].startswith(F_TEMPLATES + "/")
    fm = "---\n" + ("" if template else MARK + "\n") + 'source: "' + n["source"] + '"\n'
    for k, v in n["extra"].items():
        fm += k + ': "' + str(v).replace('"', "'") + '"\n'
    fm += yaml_list("tags", n["tags"]) + yaml_list("aliases", n["aliases"]) + "---\n\n"
    foot = ("\n\n---\n*Built from `" + n["source"] + "`. Change that file and rebuild; edits made here are "
            "overwritten. Tags such as [C] and [O] are explained in [[Canon and invention]].*\n")
    return fm + n["body"] + ("\n" if template else foot)


def is_ours(path):
    try:
        head = read(path)
    except OSError:
        return False
    m = re.match(r"\A---\s*\n(.*?)\n---\s*(?:\n|$)", head, re.S)
    return bool(m and re.search(r"^generated: true$", m.group(1), re.M))


def atomic_write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and path.read_bytes() == data:
        return
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        f.write(data)
        temp = f.name
    os.replace(temp, path)


def write(rel, content):
    path = VAULT / rel
    if path.exists() and not (rel in manifest["notes"] if manifest is not None else is_ours(path)):
        skipped.append(rel)
        return
    written[rel] = content
    atomic_write(path, content.encode("utf-8"))


def create_once(rel, content):
    if (VAULT / rel).exists():
        return False
    forms[rel] = content
    return True


# ---------------------------------------------------------------- world

def build_universe():
    src = "rules/universe.md"
    text = strip_private(read(ROOT / src), ROOT / src)
    _, secs = split_on(text, 2)
    by = {parse_heading(h)[0]: b for h, b in secs}
    guide_links = []
    for h, b in secs:
        name, _ = parse_heading(h)
        if name in ("Premise", "Tone and texture", "Nen in one paragraph"):
            continue
        if name == "Era table":
            intro, eras = split_on(b, 3)
            rows = []
            for eh, eb in eras:
                et = safe_name(eh.replace(":", " -"))
                add(F_WORLD + "/Eras", et, map_paths(eb), src, tags=["world/era", "canon/unsure"])
                rows.append("| [[" + et + "\\|" + eh.split(":")[0] + "]] | " + eh.split(":", 1)[1].strip() + " |")
            body = (SOURCE_SPOILERS + "\n\n" + trim(map_paths(intro)) + "\n\nThe era the story starts in has **not** been chosen. "
                    "See [[2 When and where]].\n\n| Code | Period |\n|---|---|\n" + "\n".join(rows))
            add(F_WORLD, "Eras", body, src, tags=["world/hub"], link=False)
            guide_links.append("Eras")
            continue
        title, aliases = title_for(name, "guide")
        add(F_WORLD + "/Guide", title, map_paths(b), src, tags=["world/guide"], aliases=aliases)
        guide_links.append(safe_name(title))
    body = ("## Premise\n\n" + trim(by["Premise"]) + "\n\n## Tone and texture\n\n" + trim(by["Tone and texture"])
            + "\n\n## Nen in one paragraph\n\n" + trim(map_paths(by["Nen in one paragraph"]))
            + "\n\n## The rest of the guide\n\n" + "\n".join("- [[" + t + "]]" for t in guide_links)
            + "\n- [[Places]], [[Groups]], [[People]]\n- [[Nen]] and [[Progression]]\n- [[Canon and invention]]")
    add(F_WORLD, "World guide", body, src, tags=["world/hub"], link=False)


def build_entities(src, folder, kind_tag, hub, hub_intro, oneliner):
    text = strip_private(read(ROOT / src), ROOT / src)
    _, secs = split_on(text, 2)
    rows = {"canon/source": [], "canon/unsure": [], "canon/original": []}
    for h, b in secs:
        name, tag = parse_heading(h)
        if name in ("Original factions",):
            continue
        title, aliases = title_for(name)
        ct = canon_tag(tag) or "canon/source"
        add(F_WORLD + "/" + folder, title, map_paths(b), src, tags=[kind_tag, ct], aliases=aliases)
        m = re.search(oneliner, b, re.M)
        line = m.group(1).strip() if m else ""
        rows[ct].append("- [[" + safe_name(title) + "]]" + (": " + line if line else ""))
    body = hub_intro + "\n\n## From the source\n\n" + "\n".join(rows["canon/source"] + rows["canon/unsure"]) \
        + "\n\n## Original to this campaign\n\n" + "\n".join(rows["canon/original"])
    add(F_WORLD, hub, body, src, tags=["world/hub"], link=False)


def build_people():
    src = "entities/npcs/canon.md"
    text = strip_private(read(ROOT / src), ROOT / src)
    _, secs = split_on(text, 2)
    hub = [SOURCE_SPOILERS, "", "Characters from the source that a group could plausibly meet. Whatever the canon dial is set to, "
           "they never take the deciding action in our story: see [[Rules for using canon characters]].",
           "", "People invented for this campaign are not listed here. Meeting them is part of the story."]
    for h, b in secs:
        group, _ = parse_heading(h)
        if group == "Rules for using canon characters":
            add(F_WORLD + "/People", group, b, src, tags=["world/guide"])
            continue
        _, people = split_on(b, 3)
        hub += ["", "## " + group, ""]
        for ph, pb in people:
            name, tag = parse_heading(ph)
            title, aliases = title_for(name)
            add(F_WORLD + "/People", title, pb, src, tags=["world/person", canon_tag(tag) or "canon/source"],
                aliases=aliases, extra={"group": group})
            m = re.search(r"^- \*\*Role:\*\*\s*(.+)$", pb, re.M)
            hub.append("- [[" + safe_name(title) + "]]" + (": " + m.group(1).strip() if m else ""))
    add(F_WORLD, "People", "\n".join(hub), src, tags=["world/hub"], link=False)


def build_nen():
    src = "rules/nen.md"
    text = strip_private(read(ROOT / src), ROOT / src)
    _, secs = split_on(text, 2)
    titles = {}
    for h, _ in secs:
        num = re.match(r"^(\d+)\.", h.strip())
        name, _t = parse_heading(h)
        titles[num.group(1)] = safe_name(title_for(name)[0])

    def secref(m, table=False):
        t = titles.get(m.group(1))
        return ("[[" + t + ("\\|" if table else "|") + "section " + m.group(1) + "]]") if t else m.group(0)

    listing = []
    for h, b in secs:
        name, tag = parse_heading(h)
        title, aliases = title_for(name)
        b = map_paths(b)
        b = "\n".join(re.sub(r"\bsection (\d+)\b", lambda m, tb=ln.lstrip().startswith("|"): secref(m, tb), ln)
                      for ln in b.split("\n"))
        add(F_WORLD + "/Nen", title, b, src, tags=["world/nen", canon_tag(tag)], aliases=aliases)
        listing.append(str(len(listing) + 1) + ". [[" + safe_name(title) + "]]")
    body = ("How Nen works at our table. Canon where the source is clear, house rules where it is not; "
            "every line says which.\n\nThree things to know before reading:\n\n"
            "- **No numeric aura pool.** Aura is tracked in four bands: Fresh, Working, Strained, Spent. "
            "The only counting is how much room an ability takes: one to three units.\n"
            "- **Ask for more, get a price.** The GM answers a request for more power with a cost or a route, not a bare no.\n"
            "- **A narrow power with a real price beats a broad one.**\n\n## Topics, in reading order\n\n"
            + "\n".join(listing) + "\n\nHow characters grow: [[Progression]].")
    add(F_WORLD, "Nen", body, src, tags=["world/hub"], link=False)

    psrc = "rules/progression.md"
    ptext = drop_h1(strip_private(read(ROOT / psrc), ROOT / psrc))
    ptext = re.sub(r"`nen\.md` section (\d+)",
                   lambda m: "[[" + titles[m.group(1)] + "]]" if m.group(1) in titles else m.group(0), ptext)
    add(F_WORLD, "Progression", map_paths(ptext), psrc, tags=["world/nen"])


# ---------------------------------------------------------------- copies

def copy_whole(src_path, src_label, folder, title, tags, link=True):
    if not src_path.exists():
        print("Warning: missing source " + str(src_path))
        return
    text = map_paths(drop_h1(strip_private(read(src_path), src_path)))
    add(folder, title, text, src_label, tags=tags, link=link)


def build_copies():
    copy_whole(ROOT / "rules/house-rules.md", "rules/house-rules.md", F_PLAY, "House rules", ["rules"])
    copy_whole(GMRULES / "UNIVERSAL_GM_RULES_v2.md", "../gm-rules/UNIVERSAL_GM_RULES_v2.md", F_PLAY,
               "GM rules v2 (full text)", ["rules"], link=False)
    copy_whole(GMRULES / "lessons-from-past-campaigns.md", "../gm-rules/lessons-from-past-campaigns.md", F_PLAY,
               "Lessons from Naruto and Black Clover", ["rules", "lessons"], link=False)
    copy_whole(GMRULES / "image-workflow.md", "../gm-rules/image-workflow.md", F_PLAY,
               "Image workflow (full text)", ["rules", "images"], link=False)
    copy_whole(GMRULES / "campaign-folder.md", "../gm-rules/campaign-folder.md", F_PLAY,
               "Campaign folder guide (full text)", ["rules"], link=False)
    copy_whole(GMRULES / "README.md", "../gm-rules/README.md", F_PLAY,
               "What changed from v1 and why", ["rules"], link=False)
    copy_whole(ROOT / "session-zero.md", "session-zero.md", F_ZERO, "Session zero", ["session-zero"])
    copy_whole(ROOT / "canon-exceptions.md", "canon-exceptions.md", F_WORLD, "Canon exceptions", ["world/guide"])
    copy_whole(ROOT / "rulings-log.md", "rulings-log.md", F_CHAPTERS, "Rulings log", ["continuity"], link=False)
    copy_whole(ROOT / "STATE.md", "STATE.md", F_CHAPTERS, "Current state", ["continuity"])
    copy_whole(ROOT / "visuals/style-bible.md", "visuals/style-bible.md", F_IMAGES, "Style bible", ["images"], link=False)
    copy_whole(ROOT / "entities/characters/_TEMPLATE.md", "entities/characters/_TEMPLATE.md", F_TEMPLATES,
               "Character sheet", ["template"], link=False)
    chars = ROOT / "entities" / "characters"
    rows = []
    for p in sorted(chars.glob("*.md")):
        if p.name.startswith("_"):
            continue
        title = p.stem.replace("-", " ").title()
        copy_whole(p, "entities/characters/" + p.name, F_CHARS, title, ["character"])
        rows.append("- [[" + safe_name(title) + "]]")
    body = ("Our player characters. One sheet each, built from `entities/characters/`.\n\n"
            + ("\n".join(rows) if rows else
               "**Nobody has a character yet.** That is on purpose: we make them together.\n\n"
               "1. Settle the group first: [[3 Who we are as a group]].\n"
               "2. Each player answers their own sheet of questions in the Session Zero folder "
               "(\"4 Character questions - your name\").\n"
               "3. The GM turns the answers into a sheet using the blank [[Character sheet]], and it appears here "
               "after the next rebuild.")
            + "\n\nHow Nen abilities are built: [[Hatsu worksheet]]. How characters grow: [[Progression]].")
    add(F_CHARS, "Characters", body, "entities/characters/", tags=["character", "hub"], link=False)


def build_chapters():
    text = strip_private(read(ROOT / "OGFile.md"), ROOT / "OGFile.md")
    pat = re.compile(r"^# Chapter (\d+) — (.+)$", re.M)
    positions, pos = [], 0
    for line, code in fence_lines(text):
        if not code:
            positions.append((pos, pos + len(line)))
        pos += len(line)
    ms = [m for m in pat.finditer(text) if any(a <= m.start() < b for a, b in positions)]
    # one-line details per chapter from chapters/index.md (number | title | played | characters | images | one line)
    info = {}
    idx = ROOT / "chapters" / "index.md"
    if idx.exists():
        for line in read(idx).split("\n"):
            cells = [c.strip().replace("\\|", "-")
                     for c in re.split(r"(?<!\\)\|", line.strip().strip("|"))]
            if len(cells) >= 6 and cells[0].isdigit():
                info[int(cells[0])] = {"played": cells[2], "who": cells[3], "line": cells[5]}
    chapters = []
    for i, m in enumerate(ms):
        end = ms[i + 1].start() if i + 1 < len(ms) else len(text)
        n, title = int(m.group(1)), m.group(2).strip()
        chapters.append((n, title, safe_name("Chapter %03d - %s" % (n, safe_name(title))), text[m.end():end]))
    rows = []
    for i, (n, title, name, body) in enumerate(chapters):
        prev_link = "[[" + chapters[i - 1][2] + "|← Chapter " + str(chapters[i - 1][0]) + "]]" if i > 0 else "← (start)"
        next_link = ("[[" + chapters[i + 1][2] + "|Chapter " + str(chapters[i + 1][0]) + " →]]"
                     if i + 1 < len(chapters) else "(latest chapter) →")
        nav = prev_link + " · [[Chapters|All chapters]] · " + next_link
        d = info.get(n, {})
        extra = {"chapter": n}
        if d.get("played"):
            extra["played"] = d["played"]
        head = "# Chapter %d: %s\n\n%s\n" % (n, title, nav)
        if d.get("who"):
            who = [w.strip() for w in d["who"].split(",") if w.strip()]
            who = ["[[" + w + "]]" if (ROOT / "entities" / "characters" / (w.lower().replace(" ", "-") + ".md")).exists() else w
                   for w in who]
            head += "\n*In it: " + ", ".join(who) + "*\n"
        add(F_STORY, name, head + "\n" + trim(strip_private(body)) + "\n\n---\n\n" + nav,
            "OGFile.md", tags=["chapter"], extra=extra)
        rows.append("| %d | [[%s\\|%s]] | %s | %s |" % (n, name, title.replace("|", "-"),
                                                       d.get("played", ""), d.get("line", "").replace("|", "-")))
    if rows:
        latest = chapters[-1]
        listing = ("**Latest:** [[" + latest[2] + "]]. Its last section, \"Your turn\", holds the question for "
                   "each of us.\n\n| # | Chapter | Played | What happens |\n|---|---|---|---|\n" + "\n".join(rows))
    else:
        listing = ("**No chapter has been written yet.** We choose our characters, "
                   "the era and the starting place first: see [[Session zero]].")
    body = ("The story so far, one note per chapter, built from the transcript. The chapter notes are in the "
            "**Story** folder, numbered so they sort in order; each one has links to the chapter before and after.\n\n"
            + listing
            + "\n\nAlso here: [[Current state]] (where everyone is right now) and [[Rulings log]] (what was ruled, and why)."
            "\n\nHow a new chapter gets started: [[How to start a new chapter]].")
    add(F_CHAPTERS, "Chapters", body, "OGFile.md", tags=["chapter", "hub"], link=False)


# ---------------------------------------------------------------- session zero forms

def form_from(section_text):
    out = []
    for line in section_text.strip("\n").split("\n"):
        m = re.match(r"^(\d+)\. (.+)$", line)
        if m:
            out += ["### " + m.group(1) + ". " + m.group(2), "", "- Answer: ", ""]
        else:
            out.append(line)
    return "\n".join(out).strip() + "\n"


def build_forms():
    text = strip_private(read(ROOT / "session-zero.md"), ROOT / "session-zero.md")
    _, secs = split_on(text, 2)
    sec = {}
    for h, b in secs:
        m = re.match(r"^(\d+)\.", h)
        if m:
            sec[m.group(1)] = b.split("\n---")[0]
    head = "---\ntags:\n  - session-zero\n  - to-answer\n---\n\n"
    note = "> [!todo] Ours to fill in\n> Type under each question. The vault rebuild never touches this note.\n\n"
    made = []
    forms = [
        ("1 Table agreements", sec.get("1", "")),
        ("2 When and where", "## When\n\n" + sec.get("2", "").strip() + "\n\n### Our choice of era\n\n- Answer: \n\n## Where\n\n"
         + sec.get("3", "").strip() + "\n\n### Our choice of starting place\n\n- Answer: \n"),
        ("3 Who we are as a group", sec.get("4", "")),
        ("5 Images", sec.get("6", "")),
    ]
    for title, src in forms:
        body = src if title.startswith("2 ") else form_from(src)
        if create_once(F_ZERO + "/" + title + ".md", head + note + map_paths(body)):
            made.append(title)
    qs = form_from(sec.get("5", ""))
    for p in PLAYERS:
        t = "4 Character questions - " + p
        if create_once(F_ZERO + "/" + t + ".md", head.replace("---\n\n", "player: " + p + "\n---\n\n", 1) + note + qs):
            made.append(t)
    # the same questions as an insertable template (generated, so it follows session-zero.md)
    add(F_TEMPLATES, "Character questions", qs, "session-zero.md", tags=["template"], link=False)
    return made


# ---------------------------------------------------------------- images

def build_images():
    out_dir = VAULT / F_IMAGES / "files"
    try:
        from PIL import Image
    except ImportError:
        Image = None
    copied = []

    def bring(src, name):
        key = (name + ".jpg").lower()
        if key in sources and sources[key] != src:
            sys.exit("STOP: image name collision: " + str(sources[key]) + " and " + str(src))
        sources[key] = src
        rel = (Path(F_IMAGES) / "files" / (name + ".jpg")).as_posix()
        dst = VAULT / rel
        owned = rel in manifest["assets"] if manifest is not None else dst.stem == src.stem
        if dst.exists() and not owned:
            print("Left attachment alone: " + rel)
            return None
        if Image is None:
            if dst.exists():                       # Pillow missing: keep the copy we already own
                assets[rel] = None
                copied.append(dst.name)
                return dst.name
            return None
        if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
            image = Image.open(src).convert("RGB")
            image.thumbnail((1600, 1600))
            buf = io.BytesIO()
            image.save(buf, "JPEG", quality=88)
            assets[rel] = buf.getvalue()
        else:
            assets[rel] = None
        copied.append(dst.name)
        return dst.name

    sources = {}

    body = ["Pictures made for the campaign. The full-size originals and the exact prompt for each are in "
            "`HunterXHunterLarp/visuals/`; what you see here are smaller copies.", ""]
    tests = sorted((ROOT / "visuals" / "_smoke-test").glob("*.png"))
    # accepted chapter images, from the manifest
    man = ROOT / "visuals" / "manifest.md"
    chapters = {}
    if man.exists():
        for line in read(man).split("\n"):
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if len(cells) >= 7 and cells[6] == "accepted" and cells[0].isdigit():
                rel = cells[1].strip("`")
                src = ROOT / "visuals" / rel
                if src.exists():
                    chapters.setdefault(int(cells[0]), []).append((src, cells[2]))
    for src in tests + [src for group in chapters.values() for src, _ in group]:
        key = (src.stem + ".jpg").lower()
        if key in sources and sources[key] != src:
            sys.exit("STOP: image name collision: " + str(sources[key]) + " and " + str(src))
        sources[key] = src
    if tests:
        body += ["## Style candidates (tool test, 2026-11-21)", "",
                 "One from each Codex account, same prompt, different finish. **Neither is approved.** "
                 "They show an invented port, Port Verrow, with no characters of ours. "
                 "Which look we want is a question in [[5 Images]].", ""]
        for p in tests:
            n = bring(p, p.stem)
            label = "Candidate A: crisp line, flat colour (Codex A)" if p.stem.endswith("-a") else \
                    "Candidate B: softer line, painterly (Codex B)"
            body += ["### " + label, "", ("![[" + n + "]]") if n else "`visuals/_smoke-test/" + p.name + "`", ""]
    body += ["## Chapter images", ""]
    if not chapters:
        body += ["None yet. Images are made only after a chapter exists: at most one per player and two more."]
    for ch in sorted(chapters):
        body += ["### Chapter %d" % ch, ""]
        for src, slot in chapters[ch]:
            n = bring(src, src.stem)
            body += ["**" + slot + "**", "", ("![[" + n + "]]") if n else "`" + src.relative_to(ROOT).as_posix() + "`", ""]
    # character reference pictures go at the top of each character sheet (newest version only)
    by_path = {n["path"]: n for n in notes}
    for cdir in sorted(p for p in (ROOT / "visuals" / "characters").glob("*") if p.is_dir()):
        refs = sorted(cdir.glob("ref*.png"))
        sheet = by_path.get(F_CHARS + "/" + safe_name(cdir.name.replace("-", " ").title()) + ".md")
        if not refs or sheet is None:
            continue
        src = refs[-1]
        n = bring(src, cdir.name + "-" + src.stem)
        if not n:
            continue
        label = ("Reference picture: **draft, not approved yet**" if "candidate" in src.stem
                 else "Reference picture")
        sheet["body"] = ("> [!note] " + label + "\n> ![[" + n + "|400]]\n\n" + sheet["body"])
    body += ["", "How this works: [[Images - how it works]]. The fixed look: [[Style bible]]."]
    add(F_IMAGES, "Gallery", "\n".join(body), "visuals/manifest.md", tags=["images", "hub"], link=False)
    return copied


# ---------------------------------------------------------------- main

def private_hits(content):
    hits = []
    for line, code in fence_lines(content):
        for sentinel in SPOILER_SENTINELS:
            if sentinel in line:
                hits.append(sentinel)
        if not code:
            h = HEADING.match(line)
            m = re.search(LABEL_FORM, line, re.I)
            if m:
                hits.append(m.group())
            elif h and re.match(LABEL + r"\b", h.group(2), re.I):
                hits.append(h.group(2).strip())
            for pattern in PRIVATE_LINES:
                match = re.search(pattern, line)
                if match:
                    hits.append(match.group().strip())
    return hits


def main():
    global manifest
    written.clear(); skipped.clear(); notes.clear(); forms.clear(); assets.clear()
    manifest_path = VAULT / ".build-manifest.json"
    manifest = json.loads(read(manifest_path)) if manifest_path.exists() else None
    if not VAULT.exists():
        sys.exit("Vault folder not found: " + str(VAULT))
    if manifest is not None:
        for rel in manifest["notes"] + manifest["assets"]:
            path = Path(rel)
            if path.is_absolute() or ".." in path.parts:
                sys.exit("STOP: invalid manifest path: " + rel)
    build_universe()
    build_entities("entities/locations.md", "Places", "world/place", "Places",
                   "Where things happen. Each place has its own note: what it looks, sounds and smells like, who holds "
                   "power there, what goes on whether or not we show up, and a few hooks. "
                   "The starting place has **not** been chosen.", r"^- \*\*Where:\*\*\s*(.+)$")
    build_entities("entities/factions.md", "Groups", "world/group", "Groups",
                   "Who wants what. Each group has its own note: what it wants, how it works, what it would offer us "
                   "and what it would do to us. What each group is about to do is the GM's to know.",
                   r"\A\s*([^\n-][^\n]+)$")
    build_people()
    build_nen()
    build_copies()
    build_chapters()
    made = build_forms()
    imgs = build_images()

    targets = []
    for n in notes:
        if any(t in n["tags"] for t in ("world/place", "world/group", "world/person")):
            targets.append((n["title"], n["title"]))
            targets += [(a, n["title"]) for a in n["aliases"]]
    targets += [("Nen", "Nen")]
    targets.sort(key=lambda x: len(x[0]), reverse=True)

    titles = {}
    for n in notes:
        if n["title"].lower() in titles:
            sys.exit("Two notes would share the name '" + n["title"] + "': " + n["path"] + " and " + titles[n["title"].lower()])
        titles[n["title"].lower()] = n["path"]

    rendered = {}
    for n in notes:
        if n["link"]:
            n["body"] = autolink(n["body"], targets, n["title"])
        rendered[n["path"]] = render(n)
    for rel, content in list(rendered.items()) + list(forms.items()):
        hits = private_hits(content)
        if hits:
            sys.exit("STOP: private text in " + rel + ": " + ", ".join(hits))

    # Reject unsafe existing human notes before changing ownership or retiring files.
    failures = []
    for path in VAULT.rglob("*.md"):
        rel = path.relative_to(VAULT).as_posix()
        owned = rel in manifest["notes"] if manifest is not None else is_ours(path)
        if owned and (rel in rendered or manifest is not None):
            continue
        for hit in private_hits(read(path)):
            failures.append((path, hit))
    if failures:
        for path, hit in failures:
            print("STOP: " + str(path) + ": " + hit)
        sys.exit("STOP: private text remains in vault")

    for rel, content in rendered.items():
        write(rel, content)
    for rel, content in forms.items():
        atomic_write(VAULT / rel, content.encode("utf-8"))
    for rel, data in assets.items():
        if data is not None:
            atomic_write(VAULT / rel, data)

    stale = []
    if manifest is not None:
        for rel in manifest["notes"] + manifest["assets"]:
            path = VAULT / rel
            if rel in rendered or rel in assets or not path.is_file():
                continue
            target = ROOT / "obsidian" / "_retired" / date.today().isoformat() / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            base, number = target, 1
            while target.exists():
                target = base.with_name(base.stem + "-" + str(number) + base.suffix)
                number += 1
            os.replace(path, target)
            stale.append(rel)
            print("Retired: " + rel + " -> " + str(target))

    failures = []
    for path in VAULT.rglob("*.md"):
        for hit in private_hits(read(path)):
            failures.append((path, hit))
    if failures:
        for path, hit in failures:
            print("STOP: " + str(path) + ": " + hit)
        sys.exit("STOP: private text remains in vault")
    new_manifest = {"notes": sorted(written), "assets": sorted(assets)}
    atomic_write(manifest_path, (json.dumps(new_manifest, indent=2) + "\n").encode("utf-8"))

    print("Vault:", VAULT)
    print("Generated notes: %d" % len(notes))
    print("Images copied or kept: %d" % len(imgs))
    if made:
        print("Fill-in notes created: " + ", ".join(made))
    if skipped:
        print("Left alone (not generated, someone owns them): " + ", ".join(skipped))
    if stale:
        print("Retired generated notes and assets: " + ", ".join(stale))


if __name__ == "__main__":
    main()
