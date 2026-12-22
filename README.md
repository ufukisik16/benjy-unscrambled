# Benjy Unscrambled

The first section of William Faulkner's *The Sound and the Fury* moves between times without warning. This project records where Benjy's mind moves, and what in the text sets it off.

The software does not interpret anything. It extracts the section, lists the first ten places to look, and checks that what you write is consistent with the text.

**The current tags are a draft, and have not been checked yet.** Entries still in that state say "Draft, unchecked" in their `note`.

## Run it

You need [uv](https://docs.astral.sh/uv/).

```sh
uv run benjy.py extract      # download the novel and extract Benjy's section
uv run benjy.py candidates   # write data/shifts.yaml, if it does not exist yet
uv run benjy.py show p10     # print one passage with the text around it
uv run benjy.py check        # check your tags and count them
```

- `extract` writes `data/text/benjy.json`. It stops if the text differs from the version this project was built on.
- `candidates` never changes an existing `data/shifts.yaml`, so your tags are safe. The repository already includes that file.
- `show` takes an entry's `id` and prints five paragraphs either side. `>` marks the paragraph the entry points to, and `_underscores_` mark italics. It changes nothing.
- `check` exits with an error if something needs fixing. A blank field is not an error.

To run the tests: `uv run pytest -q`.

## Tag the shifts

Open `data/shifts.yaml` beside your copy of the novel. Each entry shows where an italic passage begins. Fill in the blank fields:

| Field | What to write |
| --- | --- |
| `page` | Optional. Where the passage is in your own edition. It isn't checked. |
| `is_shift` | `yes` if the time changes here, `no` if it doesn't. This marks the entry as judged. |
| `from`, `to` | The two times the shift joins. A date or a scene name both work. |
| `trigger` | The words that set off the shift, quoted from anywhere in the section. |
| `trigger_type` | `touch`, `sound`, `smell`, `sight`, `name`, `place` or `unclear`. |
| `confidence` | `high`, `medium` or `low`. |
| `note` | Anything else. |

- `unclear` is a real answer. It needs no `trigger`, and it does not count as a quoted trigger.
- Capitals, spacing and curly or straight quotation marks don't matter in a quotation.
- If a value contains a colon or quotation marks, wrap the whole value in single quotes and double any apostrophe inside it: `'"It''s late," she said'`.

**Your edition may differ.** The number in an `id` such as `p10` counts paragraphs in the Project Gutenberg text; it is not a page number. Wording and italics can vary between editions, and `check` compares your quotations with Gutenberg's. If a quotation is rejected, use `show` to see Gutenberg's wording, and leave out the underscores.

**Italics are a hint, not an answer.** They suggest that something moves, but they do not say which time you are in or which you came from. Shifts can also happen with no italics at all.

If you notice a shift that isn't listed, add it between the others. This example is invented:

```yaml
- id: my-first
  paragraph: 7
  starts_with: "the kettle hissed"
  signalled_by: none
  is_shift: yes
```

Use `signalled_by: none`, or `italics` for an italic passage beyond the first ten. `paragraph` is the number in `data/text/benjy.json`. Leave out `candidate: true`, which marks the original ten. Your own shifts are checked but are not part of the score out of ten.

Tag before you consult scholars' timelines, so that the readings are your own. Compare them afterwards.

## Copyright

The text comes from [Project Gutenberg #75170](https://www.gutenberg.org/ebooks/75170). It is in the public domain in the United States. Other countries differ, so check the law where you are.

The novel's text is not in this repository. `extract` downloads it to `data/text/`, which git ignores. Only short quotations that locate each passage are included.
