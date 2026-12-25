"""Turn content/**/*.md into site/data.json. Also reads content/vocab/vocab.xlsx.

Setup: pip install openpyxl
Usage: python3 scripts/build.py
"""
import json
import re
import sys
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parent.parent
MAPS = ["writing", "speaking", "vocab"]
MAX_CHILDREN = 6  # more circles than this feels crowded
problems = []


def parse(path):
    """One Markdown file is one branch: headings are circles, text is the card."""
    top, stack = None, []
    for line in path.read_text(encoding="utf-8").splitlines():
        m = re.match(r"(#+)\s+(.*)", line)
        if m:
            tag = re.search(r"\s*\[(W\d+|next)\]\s*$", m[2])
            title = m[2][: tag.start()] if tag else m[2].strip()
            node = {"title": title, "tag": tag[1] if tag else "", "body": [], "children": []}
            depth = len(m[1])
            del stack[depth - 1 :]
            if len(stack) != depth - 1 or (depth == 1 and top):
                sys.exit(f"{path}: heading '{title}' is at the wrong level")
            if stack:
                stack[-1]["children"].append(node)
            else:
                top = node
            stack.append(node)
        elif stack:
            stack[-1]["body"].append(line)
    if not top:
        sys.exit(f"{path}: needs a '# Title' line")
    return top


def finish(node, node_id, where):
    node["id"] = node_id
    node["body"] = "\n".join(node["body"]).strip()
    kids = node["children"]
    if len(kids) > MAX_CHILDREN and not node.get("deck"):
        problems.append(f"{where}: {len(kids)} circles, try to keep {MAX_CHILDREN} or fewer")
    if not kids and not node["body"] and node["tag"] != "next" and "entry" not in node:
        problems.append(f"{where}: empty card")
    seen = set()
    for kid in kids:
        slug = re.sub(r"[^\w]+", "-", kid["title"].lower()).strip("-")
        if node.get("deck"):  # chat (noun) and chat (verb) may share a deck
            base, n = slug, 2
            while slug in seen:
                slug, n = f"{base}-{n}", n + 1
        elif slug in seen:
            sys.exit(f"{where}: '{kid['title']}' appears twice")
        seen.add(slug)
        finish(kid, f"{node_id}/{slug}", f"{where} > {kid['title']}")


def node(title, children=(), **extra):
    return {"title": title, "tag": "", "body": [], "children": list(children), **extra}


def read_sheet(book, name, columns):
    """Rows as dicts, following the column order of the user's workbook."""
    rows = []
    for row in book[name].iter_rows(min_row=2, values_only=True):
        cells = [str(c).strip() if c is not None else "" for c in row[: len(columns)]]
        cells += [""] * (len(columns) - len(cells))
        if cells[0]:
            rows.append(dict(zip(columns, cells)))
    return rows


def word_kind(form):
    f = form.lower()
    if "phr" in f:
        return "Cụm từ"
    if re.match(r"\(?n", f):
        return "Noun"
    if re.match(r"\(?v", f):
        return "Verb"
    if re.match(r"\(?ad", f):
        return "ADJ, ADV"
    return "Khác"


def vocab_branches():
    book = load_workbook(ROOT / "content" / "vocab" / "vocab.xlsx", read_only=True, data_only=True)
    words = read_sheet(book, "Vocabulary", ["word", "form", "pattern", "meaning", "example", "topic"])
    words += [{**r, "form": "adv", "topic": "Chung"} for r in read_sheet(book, "Adverb", ["word", "meaning"])]
    words += [{**r, "form": "Phrase", "topic": "Chung"} for r in read_sheet(book, "Từ nối", ["word", "meaning"])]
    collocations = read_sheet(book, "Collocations", ["word", "meaning", "example", "topic"])
    patterns = read_sheet(book, "Verb Patterns", ["word", "form", "pattern", "example", "topic"])

    seen, cards = {}, {"word": [], "collocation": [], "pattern": []}
    for kind, rows in (("word", words), ("collocation", collocations), ("pattern", patterns)):
        for r in rows:
            entry = {k: r.get(k, "") for k in ("word", "form", "pattern", "meaning", "example")}
            entry["pattern"] = entry["pattern"].replace("\n", " / ")
            entry["form"] = entry["form"] or {"word": "", "collocation": "Collocation", "pattern": "Verb"}[kind]
            key = (kind, r["word"].lower(), word_kind(entry["form"]), entry["pattern"])
            if key in seen:
                problems.append(f"vocab.xlsx: '{r['word']}' is there twice")
            seen[key] = True
            # a verb pattern explains itself; everything else needs a meaning
            entry["todo"] = not entry["pattern"] if kind == "pattern" else not entry["meaning"]
            cards[kind].append((entry, r.get("topic") or "Chung"))

    everything = [c for group in cards.values() for c in group]
    leaf = lambda e: node(e["word"], entry=e)
    deck = lambda title, entries: node(title, [leaf(e) for e in entries], deck=True)
    group = lambda pairs, name: [e for e, t in pairs if t == name]

    topics = []
    for _, t in everything:
        if t not in topics:
            topics.append(t)
    topics.sort(key=lambda t: t == "Chung")
    kinds = ["Noun", "Verb", "ADJ, ADV", "Cụm từ", "Khác"]
    by_kind = [deck(k, [e for e, _ in cards["word"] if word_kind(e["form"]) == k]) for k in kinds]
    todo = [e for e, _ in everything if e["todo"]]
    print(f"Vocab: {len(everything)} entries, {len(todo)} still need a meaning or a pattern")
    return [
        node("Theo chủ đề", [deck(t, group(everything, t)) for t in topics]),
        node("Từ vựng", [d for d in by_kind if d["children"]]),
        deck("Collocation", [e for e, _ in cards["collocation"]]),
        deck("Verb pattern", [e for e, _ in cards["pattern"]]),
        *([deck("Cần bổ sung", todo)] if todo else []),
    ]


def share_progress(root):
    """The same word in two decks is one entry: the id of its first card is the key."""
    first = {}

    def walk(n):
        if "entry" in n:
            key = first.setdefault(id(n["entry"]), n["id"])
            if key != n["id"]:
                n["key"] = key
        for kid in n["children"]:
            walk(kid)

    # type decks first, so moving a word to another topic keeps its progress
    for branch in sorted(root["children"], key=lambda b: b["title"] in ("Theo chủ đề", "Cần bổ sung")):
        walk(branch)


def check_links(roots):
    ids, links = set(), []

    def walk(n):
        ids.add(n["id"])
        links.extend((n["id"], x) for x in re.findall(r"\]\(([^)]+)\)", n["body"]))
        for kid in n["children"]:
            walk(kid)

    for r in roots:
        walk(r)
    problems.extend(f"{where}: link to '{to}' leads nowhere" for where, to in links if to not in ids)


maps = []
for name in MAPS:
    root = parse(ROOT / "content" / name / "_root.md")
    files = sorted(p for p in (ROOT / "content" / name).glob("*.md") if p.name != "_root.md")
    root["children"] = [parse(p) for p in files]
    if name == "vocab":
        root["children"] += vocab_branches()
    finish(root, name, name)
    share_progress(root)
    maps.append(root)

check_links(maps)
(ROOT / "site" / "data.json").write_text(json.dumps(maps, ensure_ascii=False), encoding="utf-8")
print("Built site/data.json")
for p in problems:
    print("  check:", p)
