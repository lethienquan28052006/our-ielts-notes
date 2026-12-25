"""Turn content/**/*.md into site/data.json. Needs only Python 3.

Usage: python3 scripts/build.py
"""
import json
import re
import sys
from pathlib import Path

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
    if len(kids) > MAX_CHILDREN:
        problems.append(f"{where}: {len(kids)} circles, try to keep {MAX_CHILDREN} or fewer")
    if not kids and not node["body"] and node["tag"] != "next":
        problems.append(f"{where}: empty card")
    seen = set()
    for kid in kids:
        slug = re.sub(r"[^\w]+", "-", kid["title"].lower()).strip("-")
        if slug in seen:
            sys.exit(f"{where}: '{kid['title']}' appears twice")
        seen.add(slug)
        finish(kid, f"{node_id}/{slug}", f"{where} > {kid['title']}")


maps = []
for name in MAPS:
    root = parse(ROOT / "content" / name / "_root.md")
    files = sorted(p for p in (ROOT / "content" / name).glob("*.md") if p.name != "_root.md")
    root["children"] = [parse(p) for p in files]
    finish(root, name, name)
    maps.append(root)

(ROOT / "site" / "data.json").write_text(json.dumps(maps, ensure_ascii=False), encoding="utf-8")
print("Built site/data.json")
for p in problems:
    print("  check:", p)
