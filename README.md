# our-ielts-notes

Our IELTS notes as three light mind maps: Writing, Speaking and Vocab.

```
content/          the notes, the only part to edit
  writing/        one file = one branch, _root.md = the middle circle
  speaking/
  vocab/          vocab.xlsx = the word bank
scripts/build.py  notes -> site/data.json
site/             the website: plain HTML, CSS and JS
```

## Preview

```bash
pip install openpyxl
```

```bash
python3 scripts/build.py && python3 -m http.server -d site
```

Then open http://localhost:8000.

## Add new knowledge

Headings are nodes of the roadmap: click to expand, click again to reduce.
The text under the last heading is its card.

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
- Keep one short rule per card and at most 6 nodes per level.
- Renaming a heading resets its saved progress, which lives only in your browser.

## Add new words

Add a row to `content/vocab/vocab.xlsx`, in the sheet Vocabulary, Collocations or Verb Patterns.
The TOPIC column decides which circle it goes to; empty means "Chung".
Words without a meaning also appear under "Cần bổ sung" until you fill them in.

## Publish

Every push to `main` rebuilds the site (`.github/workflows/pages.yml`).
Turn it on once: Settings → Pages → Source → GitHub Actions.
