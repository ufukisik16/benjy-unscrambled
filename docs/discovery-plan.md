# Discovery Plan: Benjy Unscrambled

**Date**: 2026-12-22
**Product stage**: New
**Purpose**: A GitHub project made for the love of it. No revenue or growth goal.
**Discovery question**: Can code show *why* Benjy's mind moves when it does, without flattening the section that makes it worth reading?

## Ideas explored

Ten ideas were considered. Five were chosen, to be built one at a time in this order:

1. **Benjy Unscrambled** (this plan)
2. Pequod Log
3. Fifteen Voices
4. Bartleby
5. Style linter

Nothing below depends on 2-5.

## What we checked

### The text is usable

| | Project Gutenberg #75170 | Standard Ebooks |
|---|---|---|
| Words in Benjy's section | about 20,400 | about 20,400 |
| Paragraphs | 1,016 | 1,016 |
| Separate italic passages | 62 | 60 |

- Both editions keep the italics. By an automated comparison, all 60 Standard Ebooks passages match a Gutenberg one by their opening words; two Gutenberg passages have no match. Those two need checking by eye.
- Italics signal movement, not "the past". The first italic passage goes back to Caddy at the fence; the next returns to Luster in 1928. Italics can suggest where to look, but a person has to assign the time.
- The text is public domain in the US. Many other countries use the author's life plus 70 years, which for Faulkner (died 1962) runs to the end of 2032.

### Colour-coding has been done

- **Folio Society, 2012**: a limited edition in 14 ink colours, with timelines by Noel Polk and Stephen Ross. Out of print, and expensive second-hand.
- **University of Saskatchewan hypertext, c. 2003**: colour-coded chronological sequencing of Benjy's section. Our automated requests got a 403, so open it in a browser to see what still works. Its site says it hopes to offer the complete edition again.
- A light search found no open-source project or reusable dataset. That is not proof there isn't one.

**Consequence:** colours or chronological order alone would be a remake.

## The sharpened idea

**Map the leaps, not just the times.** For every shift, record what triggers it: a snag on a nail, a golfer's call, a smell, a gate, a name.

The first shift shows it. Benjy catches on a nail in the fence in 1928, and "Caddy uncaught me" is suddenly years earlier. The same snag joins the two moments.

- **The reader**: Faulkner's order by default, with time shown quietly in the margin. Select a shift to see its trigger and the two moments it joins.
- **The dataset**: an open, versioned file of shifts, times and triggers, with a confidence level and a note for each. Others can dispute a reading in a pull request.
- **Chronological view**: optional and secondary, because the disorder is the point.

## Critical assumptions

| # | Assumption | Category | Impact | Uncertainty | Priority |
|---|---|---|---|---|---|
| A1 | Most shifts have a trigger you can name from the text | Value | High | High | **1** |
| A2 | Seeing the triggers deepens the section rather than explaining it away | Value | High | High | **2** |
| A3 | Tagging the whole section stays enjoyable | Feasibility | High | Medium | **3** |
| A4 | Your times are consistent enough to publish as data | Feasibility | Medium | Medium | 4 |
| A5 | It works for someone who hasn't read the novel | Usability | Medium | High | 5 |
| A6 | It differs enough from the earlier projects | Strategy | Medium | Medium | 6 |
| A7 | The text can be extracted with italics intact | Feasibility | High | Low | Checked |

## Experiments

| # | Tests | Method | Success criteria | Effort |
|---|---|---|---|---|
| E1 | A1, A3 | Tag the first 10 shifts by hand | At least 7 have a trigger you can quote, and you want to do 10 more | One or two sittings |
| E2 | A2 | One static page of that passage, plain and annotated | You notice something new after all your readings | Small build |
| E3 | A4 | Re-tag the same 10 a week later without looking | At least 8 of 10 times match | One short sitting |
| E4 | A5 | Give the page to 2-3 people, at least one new to the book | They can say what caused a jump, and want to read on | Short conversations |
| E5 | A6 | Open the Saskatchewan site in a browser | Neither it nor what you can find of the Folio edition maps triggers | Quick look |

### E1 in detail

**Hypothesis**: at least 7 of the first 10 shifts have a trigger you can quote.

Record each shift like this:

```yaml
- id: 1
  paragraph: null        # filled in from the extracted text
  from: 1928-04-07
  to: childhood-uncle-maury-letter
  starts_with: "Caddy uncaught me"
  trigger: "caught on the nail"
  trigger_type: touch    # touch | sound | smell | sight | name | place | unclear
  signalled_by: italics  # italics | none
  confidence: high       # high | medium | low
  note: ""
```

- `unclear` is a real answer. If it keeps coming up, that is the result.
- Keep notes separate from the novel's text, so corrections never touch Faulkner's words.
- Make your own decisions first, then compare with Polk and Ross. Cite them for disagreements; don't copy their scheme.
- Note any shift with no italics. Those are the ones software would miss.

## Sequence

1. **First**: E5, then E1.
2. **Next**: E2, only if E1 passes.
3. **A week after E1**: E3 and E4.
4. **Then decide.**

## Decision framework

- **E1 and E2 succeed** → tag the full section, then build the reader around it.
- **E1 finds few triggers** → publish the times and drop the trigger claim, or move to Pequod Log.
- **E1 works but tagging is a chore** → publish one finished scene and call it done.
- **E2 feels like a crib sheet** → hide annotations until the reader asks for them.
- **E4 fails but you love it** → continue, and describe it as a tool for rereaders.

## First release

**In**: Benjy's section in Faulkner's order, margin timeline, trigger notes, the dataset, and a README explaining your method.

**Out**: Quentin's section, accounts, and any backend. A static site is enough.

## Sources

- [Project Gutenberg #75170](https://www.gutenberg.org/ebooks/75170)
- [Standard Ebooks edition](https://standardebooks.org/ebooks/william-faulkner/the-sound-and-the-fury)
- [Saskatchewan hypertext](https://drc.usask.ca/projects/faulkner) and its [Benjy spectrum](https://drc.usask.ca/projects/faulkner/main/benjy_spectrum.htm) (seen through search results only)
- [Folio Society edition, Mississippi State University](https://newsarchive.msstate.edu/newsroom/article/2012/06/scholars-add-color-new-reading-options-faulkner-classic)
- [Folio Society edition, ABAA](https://mail.abaa.org/blog/post/faulkner-in-color-special-edition-of-the-sound-and-the-fury)
