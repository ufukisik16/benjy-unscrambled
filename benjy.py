"""Prepare Benjy's section of The Sound and the Fury for tagging by hand."""

import argparse
import bisect
import hashlib
import http.client
import json
import re
import sys
import textwrap
import unicodedata
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent
PAGE = ROOT / "data/text/pg75170-images.html"
TEXT = ROOT / "data/text/benjy.json"
TAGS = ROOT / "data/shifts.yaml"
MEMORIES = ROOT / "data/memories.yaml"
READER = ROOT / "data/text/reader.json"

SOURCE_URL = "https://www.gutenberg.org/cache/epub/75170/pg75170-images.html"
SECTION_HEADING = "APRIL SEVENTH, 1928"
FINGERPRINT = "d2d03ce78e3a724b6eb3e58d4e505848497064cfad474299fedbff88ad683435"

CANDIDATE_COUNT = 10
BEFORE_WORDS = 8
STARTS_WITH_WORDS = 3
SHOW_AROUND = 5
SHOW_WIDTH = 80

CATEGORIES = {
    "signalled_by": ["italics", "none"],
    "trigger_type": ["touch", "sound", "smell", "sight", "name", "place", "unclear"],
    "confidence": ["high", "medium", "low"],
}
YES = ("yes", "true")
NO = ("no", "false")
READER_FIELDS = [
    "id",
    "signalled_by",
    "page",
    "from",
    "to",
    "memory",
    "trigger",
    "answer",
    "trigger_type",
    "confidence",
    "last_heard",
    "heard_again",
    "note",
]
# Each quotation, and whether its words are looked for before or after the shift.
QUOTATIONS = {
    "trigger": "before",
    "answer": "after",
    "last_heard": "before",
    "heard_again": "after",
}


class Stop(Exception):
    """A problem to show the user as one line, without a traceback."""


# Extract


class SectionParser(HTMLParser):
    """Collect the section's paragraphs as lists of [text, italic] pieces."""

    def __init__(self):
        super().__init__()
        self.paragraphs = []
        self.in_section = False
        self.heading = None
        self.in_paragraph = False
        self.spans = []

    def handle_starttag(self, tag, attrs):
        if tag == "h1":
            self.heading = ""
        elif tag == "p" and self.in_section:
            self.in_paragraph = True
            self.spans = []
            self.paragraphs.append([])
        elif tag == "span":
            self.spans.append((dict(attrs).get("class") or "").split())

    def handle_endtag(self, tag):
        if tag == "h1":
            # The next <h1>, "JUNE SECOND, 1910", ends the section.
            self.in_section = self.heading.strip() == SECTION_HEADING
            self.heading = None
        elif tag == "p":
            self.in_paragraph = False
        elif tag == "span" and self.spans:
            self.spans.pop()

    def handle_data(self, data):
        if self.heading is not None:
            self.heading += data
        elif self.in_paragraph and not any("pageno" in span for span in self.spans):
            self.paragraphs[-1].append([data, any("it" in span for span in self.spans)])


def merge_runs(pieces):
    """Collapse whitespace as a browser would and join pieces in the same style."""
    runs = []
    for text, italic in pieces:
        text = re.sub(r"[ \t\r\n]+", " ", text)
        if not runs or runs[-1]["text"].endswith(" "):
            text = text.removeprefix(" ")
        if not text:
            continue
        # A lone space has no visible style, so it stays with the run before it.
        if runs and (text == " " or runs[-1]["italic"] == italic):
            runs[-1]["text"] += text
        else:
            runs.append({"text": text, "italic": italic})
    if runs:
        runs[-1]["text"] = runs[-1]["text"].rstrip(" ")
    return runs


def parse_section(html):
    parser = SectionParser()
    parser.feed(html)
    parser.close()
    return [
        {"number": number, "runs": merge_runs(pieces)}
        for number, pieces in enumerate(parser.paragraphs, start=1)
    ]


def fingerprint(paragraphs):
    content = json.dumps(paragraphs, ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(content.encode()).hexdigest()


def download():
    try:
        with urllib.request.urlopen(SOURCE_URL, timeout=60) as response:
            return response.read()
    except (OSError, http.client.HTTPException) as error:
        raise Stop(f"Could not download {SOURCE_URL}: {error}") from None


def extract():
    cached = PAGE.exists()
    page = PAGE.read_bytes() if cached else download()
    paragraphs = parse_section(page.decode("utf-8", errors="replace"))
    if fingerprint(paragraphs) != FINGERPRINT:
        advice = f" Delete {PAGE} to download it again." if cached else ""
        raise Stop(
            "The source changed: the extracted text does not match the recorded "
            f"fingerprint. Nothing was written.{advice}"
        )
    TEXT.parent.mkdir(parents=True, exist_ok=True)
    if not cached:
        PAGE.write_bytes(page)
    TEXT.write_text(json.dumps(paragraphs, ensure_ascii=False, indent=1) + "\n", "utf-8")
    print(f"Wrote {len(paragraphs)} paragraphs to {TEXT}")


# Candidates


def load_paragraphs():
    if not TEXT.exists():
        raise Stop("The text is missing. Run this first: uv run benjy.py extract")
    return json.loads(TEXT.read_text("utf-8"))


def has_words(text):
    return any(character.isalnum() for character in text)


def find_passages(paragraphs):
    """Locate each italic passage, treating italics with no roman words between as one."""
    passages = []
    before = ""
    in_passage = False
    for paragraph in paragraphs:
        for run in paragraph["runs"]:
            if has_words(run["text"]):
                if run["italic"] and not in_passage:
                    passages.append(
                        {
                            "paragraph": paragraph["number"],
                            "before": "..." + " ".join(before.split()[-BEFORE_WORDS:]),
                            "starts_with": " ".join(run["text"].split()[:STARTS_WITH_WORDS]),
                        }
                    )
                in_passage = run["italic"]
            before += run["text"]
        before += " "
    return passages


def add_ids(passages):
    seen = {}
    for passage in passages:
        number = passage["paragraph"]
        seen[number] = seen.get(number, 0) + 1
        suffix = "" if seen[number] == 1 else chr(ord("a") + seen[number] - 1)
        passage["id"] = f"p{number}{suffix}"
    return passages


def format_candidate(passage):
    def quoted(text):
        return json.dumps(text, ensure_ascii=False)

    return f"""\
- id: {passage["id"]}
  candidate: true
  paragraph: {passage["paragraph"]}
  before: {quoted(passage["before"])}
  starts_with: {quoted(passage["starts_with"])}
  signalled_by: italics
  page:           # in your own edition, optional
  is_shift:       # yes or no
  from:
  to:
  memory:         # a short name for the scene it moves to
  trigger:        # words quoted from the text, before the shift
  answer:         # words quoted from the text, after the shift
  trigger_type:   # {", ".join(CATEGORIES["trigger_type"])}
  confidence:     # {", ".join(CATEGORIES["confidence"])}
  last_heard:     # if words return: where they were before the shift
  heard_again:    # and where they come back after it
  note:
"""


def candidates():
    if TAGS.exists():
        print(f"Kept {TAGS} as it was")
        return
    passages = add_ids(find_passages(load_paragraphs())[:CANDIDATE_COUNT])
    content = "\n".join(format_candidate(passage) for passage in passages)
    with TAGS.open("x", encoding="utf-8") as file:
        file.write(content)
    print(f"Wrote {len(passages)} candidates to {TAGS}")


# Check


class TagLoader(yaml.BaseLoader):
    """Keep every value as typed, so a trigger of "no" stays a word."""

    def construct_mapping(self, node, deep=False):
        # YAML would keep only the last of two repeated fields and lose the other reading.
        seen = []
        for key, _ in node.value:
            if key.value in seen:
                raise yaml.constructor.ConstructorError(
                    problem=f"{key.value} appears twice in one entry",
                    problem_mark=key.start_mark,
                )
            seen.append(key.value)
        return super().construct_mapping(node, deep)


def yaml_error_line(error, text):
    if isinstance(error, yaml.reader.ReaderError):
        return text.count("\n", 0, error.position) + 1
    # For an unfinished quotation or key, the useful line is where it began.
    if error.context_mark and (error.context or "").startswith("while scanning"):
        return error.context_mark.line + 1
    return error.problem_mark.line + 1


def load_entries(path, first_field):
    try:
        text = path.read_text("utf-8")
    except UnicodeDecodeError:
        raise Stop(f"{path.name} is not saved as UTF-8 text") from None
    try:
        entries = yaml.load(text, Loader=TagLoader)
    except yaml.YAMLError as error:
        reason = getattr(error, "problem", None) or error.reason
        line = yaml_error_line(error, text)
        raise Stop(f"{path.name} is not valid YAML, line {line}: {reason}") from None
    if not isinstance(entries, list) or not all(isinstance(e, dict) for e in entries):
        raise Stop(f"{path.name} should be a list of entries, each starting with '- {first_field}:'")
    return entries


def load_tags():
    if not TAGS.exists():
        raise Stop("The tag file is missing. Run this first: uv run benjy.py candidates")
    return load_entries(TAGS, "id")


def load_memories():
    """Return the help for each memory. The file is optional."""
    return load_entries(MEMORIES, "memory") if MEMORIES.exists() else []


def value_of(entry, field):
    """Return the field's value, or None if it is blank."""
    value = entry.get(field)
    if value is None or isinstance(value, str) and value.strip() in ("", "~", "null"):
        return None
    return value if isinstance(value, str) else str(value)


def normalise(text):
    text = text.translate(str.maketrans("‘’“”", "''\"\""))
    return " ".join(text.casefold().split())


def paragraph_text(paragraph):
    return "".join(run["text"] for run in paragraph["runs"])


def check_entry(entry, paragraphs, section):
    """List what is wrong with one entry. Both texts are already normalised."""
    problems = []

    number = value_of(entry, "paragraph")
    starts_with = value_of(entry, "starts_with")
    if number not in paragraphs:
        problems.append(f"paragraph should be a number from 1 to {len(paragraphs)}")
    elif starts_with is None:
        problems.append("starts_with is blank")
    elif normalise(starts_with) not in paragraphs[number]:
        problems.append(f'starts_with "{starts_with}" is not in paragraph {number}')

    for field in QUOTATIONS:
        quotation = value_of(entry, field)
        if quotation is not None and normalise(quotation) not in section:
            problems.append(f'{field} "{quotation}" is not in the text')
    for field, other in [("last_heard", "heard_again"), ("heard_again", "last_heard")]:
        if value_of(entry, field) is not None and value_of(entry, other) is None:
            problems.append(f"{field} is filled but {other} is blank")

    trigger = value_of(entry, "trigger")
    trigger_type = value_of(entry, "trigger_type")
    if trigger is None and trigger_type not in (None, "unclear"):
        problems.append(f"trigger_type is {trigger_type} but trigger is blank")

    if trigger is None and value_of(entry, "answer") is not None:
        problems.append("answer is filled in but trigger is blank")
    if value_of(entry, "signalled_by") is None:
        problems.append("signalled_by is blank")

    is_shift = value_of(entry, "is_shift")
    if is_shift is not None and is_shift.lower() not in YES + NO:
        problems.append(f'is_shift "{is_shift}" should be yes or no')
    for field, allowed in CATEGORIES.items():
        value = value_of(entry, field)
        if value is not None and value not in allowed:
            problems.append(f'{field} "{value}" should be one of: {", ".join(allowed)}')
    return problems


def is_candidate(entry):
    return (value_of(entry, "candidate") or "").lower() in YES


def find_problems(entries, paragraphs):
    texts = {str(p["number"]): normalise(paragraph_text(p)) for p in paragraphs}
    section = " ".join(texts.values())
    problems = []
    seen = set()
    for position, entry in enumerate(entries, start=1):
        name = value_of(entry, "id")
        if name is None:
            name = f"entry {position}"
            problems.append(f"{name}: id is blank")
        elif name in seen:
            problems.append(f"{name}: id is used more than once")
        seen.add(name)
        problems += [f"{name}: {problem}" for problem in check_entry(entry, texts, section)]

    marked = sum(is_candidate(entry) for entry in entries)
    if marked != CANDIDATE_COUNT:
        problems.append(
            f"{marked} entries are marked 'candidate: true' instead of {CANDIDATE_COUNT}; "
            "leave that line out of shifts you add"
        )
    return problems


def opens_paragraph(text, start):
    """Say whether only an opening quotation mark or the like comes before this position."""
    return all(c.isspace() or unicodedata.category(c).startswith("P") for c in text[:start])


def find_memory_paragraphs(entries, paragraphs):
    """Return the numbers of the paragraphs that the reader shows for each memory it can follow.

    The entries must have no problems. This agrees with findStretches in reader/src/memories.js.
    """
    texts = [paragraph_text(paragraph) for paragraph in paragraphs[: passage_end(entries, paragraphs)]]
    shifts = locate_shifts(entries, paragraphs)
    # The passage opens in the time that the first shift leaves, which a later one may name.
    opening = value_of(shifts[0][1], "from") if shifts else None
    returning = [value_of(e, "memory") for _, e in shifts if opening and value_of(e, "to") == opening]
    starts = [(0, 0, next(filter(None, returning), None))]
    for (index, start), entry in shifts:
        offset = 0 if opens_paragraph(texts[index], start) else start
        starts.append((index, offset, value_of(entry, "memory")))

    covered = {}
    for (first, offset, memory), (last, stop, _) in zip(starts, starts[1:] + [(len(texts), 0, None)]):
        for index in range(first, min(last + 1, len(texts))):
            start = offset if index == first else 0
            end = stop if index == last else len(texts[index])
            if memory and end > start:
                covered.setdefault(memory, set()).add(str(paragraphs[index]["number"]))
    return covered


def is_text(entry, field):
    return isinstance(entry.get(field, ""), str)


def check_event(event, covered):
    """List what is wrong with one event. `covered` is None if the memory's place is unknown."""
    if not isinstance(event, dict):
        return ["should have the fields what and paragraphs"]
    problems = []
    if value_of(event, "what") is None:
        problems.append("what is blank")
    elif not is_text(event, "what"):
        problems.append("what should be a sentence")
    numbers = event.get("paragraphs")
    if not numbers:
        problems.append("paragraphs is blank")
    elif not isinstance(numbers, list) or not all(isinstance(n, str) for n in numbers):
        problems.append("paragraphs should be a list of numbers, such as [12] or [12, 40]")
    else:
        for number in dict.fromkeys(numbers):
            if numbers.count(number) > 1:
                problems.append(f"paragraph {number} is listed more than once")
            if covered is not None and number not in covered:
                problems.append(f"paragraph {number} is not in this memory's own stretches")
    return problems


def find_memory_problems(memories, followable):
    """List what is wrong with the help. `followable` is None if the tags have problems."""
    problems = []
    seen = set()
    for position, entry in enumerate(memories, start=1):
        name = value_of(entry, "memory")
        covered = None
        if name is None:
            name = f"{MEMORIES.name} entry {position}"
            problems.append(f"{name}: memory is blank")
        elif name in seen:
            problems.append(f"{name}: memory is used more than once in {MEMORIES.name}")
        elif followable is not None and name not in followable:
            known = ", ".join(followable)
            problems.append(f"{name}: memory is not one the reader can follow. Those are: {known}")
        seen.add(name)
        if followable is not None:
            covered = followable.get(name)

        if value_of(entry, "summary") is None:
            problems.append(f"{name}: summary is blank")
        elif not is_text(entry, "summary"):
            problems.append(f"{name}: summary should be a sentence")
        events = entry.get("events")
        if not events or not isinstance(events, list):
            problems.append(f"{name}: events should be a list, each starting with '- what:'")
            continue
        for number, event in enumerate(events, start=1):
            problems += [f"{name}: event {number}: {p}" for p in check_event(event, covered)]
    return problems


def score(entries, paragraphs):
    section = normalise(" ".join(paragraph_text(p) for p in paragraphs))
    scored = [entry for entry in entries if is_candidate(entry)]
    answers = [(value_of(entry, "is_shift") or "").lower() for entry in scored]
    shifts = [entry for entry, answer in zip(scored, answers) if answer in YES]
    quoted = [
        entry
        for entry in shifts
        if value_of(entry, "trigger")
        and normalise(value_of(entry, "trigger")) in section
        and value_of(entry, "trigger_type") != "unclear"
    ]
    return {
        "judged": sum(answer in YES + NO for answer in answers),
        "shifts": len(shifts),
        "quoted": len(quoted),
    }


def check():
    paragraphs = load_paragraphs()
    entries = load_tags()
    memories = load_memories()
    problems = find_problems(entries, paragraphs)
    # Without sound tags, the stretches of each memory cannot be found.
    followable = None if problems else find_memory_paragraphs(entries, paragraphs)
    problems += find_memory_problems(memories, followable)
    for problem in problems:
        print(problem)
    counts = score(entries, paragraphs)
    print(f"{counts['judged']} of {CANDIDATE_COUNT} candidates judged")
    print(f"{counts['shifts']} shifts, {counts['quoted']} with a quoted trigger")
    if problems:
        raise Stop(f"Problems to fix: {len(problems)}")


# Show


def mark_italics(paragraph):
    """Return the paragraph's text with _underscores_ around its italics."""
    text = ""
    for run in paragraph["runs"]:
        words = run["text"].strip(" ")
        text += run["text"].replace(words, f"_{words}_") if run["italic"] and words else run["text"]
    return text


def show(name):
    paragraphs = load_paragraphs()
    entries = load_tags()
    matches = [entry for entry in entries if value_of(entry, "id") == name]
    if not matches:
        known = ", ".join(filter(None, (value_of(entry, "id") for entry in entries)))
        raise Stop(f"{TAGS.name} has no entry {name}. It has: {known}")
    if len(matches) > 1:
        raise Stop(f"{name}: id is used more than once")
    entry = matches[0]
    number = value_of(entry, "paragraph")
    numbers = [str(paragraph["number"]) for paragraph in paragraphs]
    if number not in numbers:
        raise Stop(f"{name}: paragraph should be a number from 1 to {len(paragraphs)}")

    print(f"{name}: paragraph {number}, starts with: {value_of(entry, 'starts_with') or ''}")
    position = numbers.index(number)
    for paragraph in paragraphs[max(0, position - SHOW_AROUND) : position + SHOW_AROUND + 1]:
        marker = ">" if str(paragraph["number"]) == number else " "
        margin = f"{marker}{paragraph['number']:>5}  "
        print()
        print(
            textwrap.fill(
                mark_italics(paragraph),
                width=SHOW_WIDTH,
                initial_indent=margin,
                subsequent_indent=" " * len(margin),
                break_long_words=False,
                break_on_hyphens=False,
            )
        )


# Export


def find_quotation(quotation, text):
    """Return the (start, end) of each place the quotation occurs, ignoring what normalise does."""
    normalised = ""
    positions = []
    for position, character in enumerate(text):
        # A character becomes several when its case folds that way, and none after a space.
        piece = " " if character.isspace() else normalise(character)
        if piece == " " and normalised.endswith(" "):
            continue
        normalised += piece
        positions += [position] * len(piece)
    wanted = normalise(quotation)
    starts = [m.start() for m in re.finditer(f"(?={re.escape(wanted)})", normalised)]
    return [(positions[start], positions[start + len(wanted) - 1] + 1) for start in starts]


def italic_starts(paragraph):
    """Return where the words of each italic run begin."""
    starts = []
    position = 0
    for run in paragraph["runs"]:
        if run["italic"]:
            starts.append(position + len(run["text"]) - len(run["text"].lstrip()))
        position += len(run["text"])
    return starts


def locate_shift(entry, paragraph):
    text = paragraph_text(paragraph)
    starts = [start for start, _ in find_quotation(value_of(entry, "starts_with"), text)]
    if value_of(entry, "signalled_by") == "italics":
        italics = italic_starts(paragraph)
        starts.sort(key=lambda start: start not in italics)
    return starts[0]


def locate_shifts(entries, paragraphs):
    """Return ((index, start), entry) for each entry judged to be a shift, in text order."""
    located = []
    for entry in entries:
        if (value_of(entry, "is_shift") or "").lower() in YES:
            index = int(value_of(entry, "paragraph")) - 1
            located.append(((index, locate_shift(entry, paragraphs[index])), entry))
    return sorted(located, key=lambda pair: pair[0])


def locate_quotation(entry, field, at, paragraphs):
    """Return (index, start, end) of the nearest occurrence on the field's side of the shift.

    If there is none on that side, take the nearest on the other. Return None if the field is
    blank or the words span paragraphs.
    """
    quotation = value_of(entry, field)
    if quotation is None:
        return None
    texts = [paragraph_text(paragraph) for paragraph in paragraphs]
    offsets = [0]
    for text in texts:
        offsets.append(offsets[-1] + len(text) + 1)
    index, start = at
    shift = offsets[index] + start

    def preference(match):
        start, end = match
        on_its_side = end <= shift if QUOTATIONS[field] == "before" else start >= shift
        return not on_its_side, max(start - shift, shift - end + 1, 0)

    start, end = min(find_quotation(quotation, " ".join(texts)), key=preference)
    index = bisect.bisect_right(offsets, start) - 1
    if end > offsets[index] + len(texts[index]):
        return None
    return index, start - offsets[index], end - offsets[index]


def passage_end(entries, paragraphs):
    """Return how many paragraphs come before the first italic passage after the last entry."""
    last = max(int(value_of(entry, "paragraph")) for entry in entries)
    following = [p["paragraph"] for p in find_passages(paragraphs) if p["paragraph"] > last]
    return following[0] - 1 if following else len(paragraphs)


def javascript_index(paragraph, position):
    """Convert a position to JavaScript's, which counts characters such as emoji as two."""
    return len(paragraph_text(paragraph)[:position].encode("utf-16-le")) // 2


def export_shift(entry, at, paragraphs, end):
    index, start = at
    shift = {field: value_of(entry, field) for field in READER_FIELDS}
    shift["at"] = {
        "paragraph": paragraphs[index]["number"],
        "start": javascript_index(paragraphs[index], start),
    }
    for field in QUOTATIONS:
        shift[f"{field}_at"] = None
        found = locate_quotation(entry, field, at, paragraphs)
        if found and found[0] < end:
            index, start, stop = found
            shift[f"{field}_at"] = {
                "paragraph": paragraphs[index]["number"],
                "start": javascript_index(paragraphs[index], start),
                "end": javascript_index(paragraphs[index], stop),
            }
    return shift


def export_memory(entry):
    return {
        "name": value_of(entry, "memory"),
        "summary": value_of(entry, "summary"),
        "events": [
            {
                "what": value_of(event, "what"),
                "paragraphs": [int(number) for number in event["paragraphs"]],
            }
            for event in entry["events"]
        ],
    }


def stop_for_problems(path, problems):
    if problems:
        raise Stop(
            f"{path.name} has problems to fix: {len(problems)}. "
            "To list them: uv run benjy.py check"
        )


def export():
    paragraphs = load_paragraphs()
    entries = load_tags()
    stop_for_problems(TAGS, find_problems(entries, paragraphs))
    memories = load_memories()
    followable = find_memory_paragraphs(entries, paragraphs)
    stop_for_problems(MEMORIES, find_memory_problems(memories, followable))
    end = passage_end(entries, paragraphs)
    shifts = [export_shift(entry, at, paragraphs, end) for at, entry in locate_shifts(entries, paragraphs)]
    data = {
        "paragraphs": paragraphs[:end],
        "shifts": shifts,
        "memories": [export_memory(entry) for entry in memories],
    }
    content = json.dumps(data, ensure_ascii=False)
    READER.write_text(content + "\n", "utf-8")
    print(f"Wrote {end} paragraphs and {len(shifts)} shifts to {READER}")


def main(arguments=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("extract", help="download the novel and extract Benjy's section")
    commands.add_parser("candidates", help="write the first ten possible shifts to tag")
    commands.add_parser("check", help="check the tags and the help, and count what is judged")
    show_parser = commands.add_parser("show", help="print a passage with the text around it")
    show_parser.add_argument("id", help="the entry's id in the tag file, such as p10")
    commands.add_parser("export", help="join the text and the tags for the reader")
    options = parser.parse_args(arguments)
    try:
        if options.command == "show":
            show(options.id)
        else:
            simple = {
                "extract": extract,
                "candidates": candidates,
                "check": check,
                "export": export,
            }
            simple[options.command]()
    except Stop as stop:
        print(stop, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
