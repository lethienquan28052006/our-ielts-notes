# IELTS mind map

My IELTS notes as three light mind maps: Writing, Speaking and Vocab.

```
content/          the notes, the only part to edit
  writing/        one file = one branch, _root.md = the middle circle
  speaking/
  vocab/
scripts/build.py  notes -> site/data.json
site/             the website: plain HTML, CSS and JS
```

Still to come: the Excel vocab bank (`content/vocab/`) and automatic publishing to GitHub Pages.

## Preview

```bash
python3 scripts/build.py && python3 -m http.server -d site
```

Then open http://localhost:8000.

## Add new knowledge

Headings are circles. The text under the last heading is its card.

```markdown
# Modifiers

## Prep phrase [W5]
Prep + Object, bổ nghĩa cho tất cả
> The book {M on the table} is mine.
x a wrong example
---
- extra notes, hidden behind "Thêm"
```

- `[W5]` is the week. `[next]` means not learned yet.
- `{S …}`, `{FV …}` and `{M …}` colour the subject, verb and modifiers.
- Keep one short rule per card and at most 6 circles per level.
- Renaming a heading resets its saved progress, which lives only in your browser.
