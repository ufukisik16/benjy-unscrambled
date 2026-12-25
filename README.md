# Benjy Unscrambled

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/title-page-night.jpg">
  <img src="docs/title-page.jpg" alt="The reader's title page: a woodcut of a broken fence, beside a list of memories to follow">
</picture>

The first section of William Faulkner's *The Sound and the Fury* moves between times without warning. This project records where Benjy's mind moves, and what in the text sets it off.

The software does not interpret anything. It extracts the section, lists the first ten places to look, and checks that what you write is consistent with the text.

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
- `check` also checks `data/memories.yaml`, if you have one. It exits with an error if something needs fixing. A blank tag is not an error, but a blank field in that file is.

To run the tests: `uv run pytest -q`.

## Open the reader

The reader shows the tagged part of the section as a page of a book. A mark in the margin shows where a shift begins. There are two kinds:

- **Two whole palings, in ink:** the shift is set in italics (`signalled_by: italics`).
- **A broken paling, in dark red:** the text gives no such sign (`signalled_by: none`).

Select a mark to see the words that link the two moments, the two times and the note; press Escape to close. The linking words are underlined in the text, and words that return from earlier have a dashed line.

### Follow one memory

Each memory is cut into stretches, and other times lie between them. To read one memory alone, choose it in the list on the title page, or select a mark and choose "Follow". The page then shows only that memory's stretches, in Faulkner's order.

- Between two stretches, a short note says what cut in, for how many paragraphs in all, and which words return.
- Previous and Next go only to the shifts into that memory.
- "Return to the whole passage", or Escape when nothing is open beside the text, brings back the full text at the same place.

### Ask what happens

Faulkner also tells some memories out of order. While you follow a memory, choose "What happens" at the top of the page for a summary and its events in the order they happened. Choose an event to go to its place in the text.

- The "told" column gives each event's place in the telling. "First, 6" means that it is told twice, first and sixth. A memory told in order has no such column.
- Close, "What happens" again, or Escape closes the help.

The help comes from `data/memories.yaml`; see [Describe the memories](#describe-the-memories).

### How memories are named

The `memory` field in `data/shifts.yaml` decides which shifts are followed together. Shifts with the same `memory` are shown as one, so spell it the same way each time. A shift with no `memory` can't be followed, and the notes call it "another time". The text before the first shift belongs to the memory of any shift whose `to` is the same as the first shift's `from`.

### Start it

You need uv and [Node.js](https://nodejs.org/) 20.19 or later (on version 22, 22.12 or later). Run `uv run benjy.py extract` first if you haven't yet.

```sh
npm --prefix reader ci         # once, to install what the page needs
npm --prefix reader run dev    # then open the address it prints
```

- `dev` first runs `uv run benjy.py export`, which joins the text and your tags in `data/text/reader.json`. It stops if `check` would find a problem.
- After you edit a tag or the help, run `uv run benjy.py export`, or restart `dev`, to see the change.
- `npm --prefix reader test` runs the page's tests.

**Don't publish a build without deciding to.** `npm --prefix reader run build` writes the page to `reader/dist/`, and that folder contains the novel's text. Git ignores it. Read [Copyright](#copyright) before you put it anywhere public.

## Tag the shifts

Open `data/shifts.yaml` beside your copy of the novel. Each entry shows where an italic passage begins. Fill in the blank fields:

| Field | What to write |
| --- | --- |
| `page` | Optional. Where the passage is in your own edition. It isn't checked. |
| `is_shift` | `yes` if the time changes here, `no` if it doesn't. This marks the entry as judged. |
| `from`, `to` | The two times the shift joins. A date or a scene name both work. |
| `memory` | A short name for the scene the shift moves to, the same each time that scene returns. |
| `trigger` | The words that set off the shift, quoted from the text before it. |
| `answer` | The words after the shift that the trigger links to, quoted. |
| `trigger_type` | `touch`, `sound`, `smell`, `sight`, `name`, `place` or `unclear`. |
| `confidence` | `high`, `medium` or `low`: how sure you are that the words link the two moments or, for `unclear`, that nothing in the words does. Put doubts about the scene or its date in the `note`. |
| `last_heard`, `heard_again` | For words that return, such as a sentence that was cut off: the quotation from before the shift, and the one from after it. Fill in both or neither. |
| `note` | Anything else. |

- `unclear` is a real answer. It needs no `trigger`, and it does not count as a quoted trigger.
- If a quotation occurs more than once, the reader marks the nearest one on its own side of the shift.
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

Use `signalled_by: none`, or `italics` for an italic passage beyond the first ten. The reader uses it to choose the mark. `paragraph` is the number in `data/text/benjy.json`. Leave out `candidate: true`, which marks the original ten. Your own shifts are checked but are not part of the score out of ten.

Tag before you consult scholars' timelines, so that the readings are your own. Compare them afterwards.

## Describe the memories

`data/memories.yaml` holds the help that the reader shows for a followed memory. It is optional, and so is the help for any one memory. This example is invented:

```yaml
- memory: The kettle
  summary: "Ada makes tea on the morning of the storm."
  events:
    - what: "She fills the kettle."
      paragraphs: [31]
    - what: "It boils over."
      paragraphs: [12, 40]
```

| Field | What to write |
| --- | --- |
| `memory` | The same name as in `data/shifts.yaml`. Each memory can have one entry. |
| `summary` | What the memory is about, in a sentence or two. |
| `events` | What happens, listed in the order it happened, not the order it is told. |
| `what` | One event, in your own words. |
| `paragraphs` | Where the text tells it, as numbers from `data/text/benjy.json`. Give more than one if it is told more than once. |

The reader works out the order of the telling from `paragraphs`. `check` reports a paragraph that is not part of that memory.

## Copyright

The text comes from [Project Gutenberg #75170](https://www.gutenberg.org/ebooks/75170). It is in the public domain in the United States. Other countries differ, so check the law where you are.

The novel's text is not in this repository. `extract` downloads it to `data/text/`, which git ignores. The reader's export goes there too. Only short quotations that locate each passage are included.

The reader's typefaces, Sorts Mill Goudy and Goudy Bookletter 1911, are under the SIL Open Font License and are bundled with the page.

## Licence

- **Code:** [MIT](LICENSE), © 2026 Ufuk Işık.
- **Readings in `data/shifts.yaml` and `data/memories.yaml`:** [Creative Commons Attribution 4.0](data/LICENSE), © 2026 Ufuk Işık. You may reuse and change them if you give credit. This covers the readings, not Faulkner's quoted words.
