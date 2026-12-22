"""Prepare Benjy's section of The Sound and the Fury for tagging by hand."""

import argparse
import hashlib
import http.client
import json
import re
import sys
import textwrap
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent
PAGE = ROOT / "data/text/pg75170-images.html"
TEXT = ROOT / "data/text/benjy.json"
TAGS = ROOT / "data/shifts.yaml"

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
  trigger:        # words quoted from the text
  trigger_type:   # {", ".join(CATEGORIES["trigger_type"])}
  confidence:     # {", ".join(CATEGORIES["confidence"])}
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


def load_tags():
    if not TAGS.exists():
        raise Stop("The tag file is missing. Run this first: uv run benjy.py candidates")
    try:
        text = TAGS.read_text("utf-8")
    except UnicodeDecodeError:
        raise Stop(f"{TAGS.name} is not saved as UTF-8 text") from None
    try:
        entries = yaml.load(text, Loader=TagLoader)
    except yaml.YAMLError as error:
        reason = getattr(error, "problem", None) or error.reason
        line = yaml_error_line(error, text)
        raise Stop(f"{TAGS.name} is not valid YAML, line {line}: {reason}") from None
    if not isinstance(entries, list) or not all(isinstance(e, dict) for e in entries):
        raise Stop(f"{TAGS.name} should be a list of entries, each starting with '- id:'")
    return entries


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

    trigger = value_of(entry, "trigger")
    trigger_type = value_of(entry, "trigger_type")
    if trigger is not None and normalise(trigger) not in section:
        problems.append(f'trigger "{trigger}" is not in the text')
    if trigger is None and trigger_type not in (None, "unclear"):
        problems.append(f"trigger_type is {trigger_type} but trigger is blank")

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
    problems = find_problems(entries, paragraphs)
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


def main(arguments=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("extract", help="download the novel and extract Benjy's section")
    commands.add_parser("candidates", help="write the first ten possible shifts to tag")
    commands.add_parser("check", help="check the tag file and count what is judged")
    show_parser = commands.add_parser("show", help="print a passage with the text around it")
    show_parser.add_argument("id", help="the entry's id in the tag file, such as p10")
    options = parser.parse_args(arguments)
    try:
        if options.command == "show":
            show(options.id)
        else:
            {"extract": extract, "candidates": candidates, "check": check}[options.command]()
    except Stop as stop:
        print(stop, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
