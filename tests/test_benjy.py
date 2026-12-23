import json
import re

import pytest
import yaml

import benjy

# Invented prose, laid out like the Gutenberg page.
HTML = """
<h1>SOMETHING ELSE</h1>
<p class="pindent">Not this paragraph.</p>
<h1 id="a">APRIL SEVENTH, 1928</h1>
<p class="noindent">The kettle hissed on
the stove &amp; Ada counted <span class="it">seven
<span class="pageno" title="2" id="Page_2"></span></span>
<span class="it">blue cups</span> aloud.</p>
<p class="pindent">Nobody “answered” her.</p>
<h1 id="b">JUNE SECOND, 1910</h1>
<p class="pindent">Nor this one.</p>
"""


def roman(text):
    return {"text": text, "italic": False}


def italic(text):
    return {"text": text, "italic": True}


def numbered(*paragraphs):
    return [{"number": n, "runs": runs} for n, runs in enumerate(paragraphs, start=1)]


# Twelve paragraphs, each with one separate italic passage.
TWELVE = numbered(
    *[
        [roman(f"Ada’s kettle hissed {n} times. "), italic(f"Ring bell {n} now"), roman(" she said.")]
        for n in range(1, 13)
    ]
)


@pytest.fixture(autouse=True)
def project(tmp_path, monkeypatch):
    def no_network(*args, **kwargs):
        raise AssertionError("tests must stay offline")

    monkeypatch.setattr(benjy.urllib.request, "urlopen", no_network)
    monkeypatch.setattr(benjy, "PAGE", tmp_path / "data/text/page.html")
    monkeypatch.setattr(benjy, "TEXT", tmp_path / "data/text/benjy.json")
    monkeypatch.setattr(benjy, "TAGS", tmp_path / "data/shifts.yaml")
    monkeypatch.setattr(benjy, "MEMORIES", tmp_path / "data/memories.yaml")
    monkeypatch.setattr(benjy, "READER", tmp_path / "data/text/reader.json")
    (tmp_path / "data/text").mkdir(parents=True)


@pytest.fixture
def tagged():
    benjy.TEXT.write_text(json.dumps(TWELVE), "utf-8")
    assert benjy.main(["candidates"]) == 0


def fill(entry_id, **values):
    """Fill in fields of one entry the way a person would, by typing after the colon."""
    head, marker, rest = benjy.TAGS.read_text("utf-8").partition(f"- id: {entry_id}\n")
    entry, gap, tail = rest.partition("\n- id: ")
    for field, value in values.items():
        entry = re.sub(rf"(?m)^  {field}:.*$", lambda _: f"  {field}: {value}", entry)
    benjy.TAGS.write_text(head + marker + entry + gap + tail, "utf-8")


# REQ-01, INV-1


def test_extract_writes_numbered_paragraphs_with_italics(monkeypatch):
    expected = numbered(
        [
            roman("The kettle hissed on the stove & Ada counted "),
            italic("seven blue cups"),
            roman(" aloud."),
        ],
        [roman("Nobody “answered” her.")],
    )
    monkeypatch.setattr(benjy, "FINGERPRINT", benjy.fingerprint(expected))
    monkeypatch.setattr(benjy, "download", lambda: HTML.encode())
    assert benjy.main(["extract"]) == 0
    assert json.loads(benjy.TEXT.read_text("utf-8")) == expected

    # The second run uses the cached page.
    monkeypatch.setattr(benjy, "download", lambda: pytest.fail("downloaded twice"))
    assert benjy.main(["extract"]) == 0


# REQ-02


@pytest.mark.parametrize("cached", [True, False])
def test_changed_source_writes_nothing(cached, monkeypatch, capsys):
    monkeypatch.setattr(benjy, "download", lambda: HTML.encode())
    if cached:
        benjy.PAGE.write_text(HTML, "utf-8")
    benjy.TEXT.write_text("earlier extract", "utf-8")
    assert benjy.main(["extract"]) == 1
    assert "source changed" in capsys.readouterr().err
    assert benjy.TEXT.read_text("utf-8") == "earlier extract"
    assert benjy.PAGE.exists() == cached


def test_fingerprint_notices_a_change_of_italics():
    assert benjy.fingerprint(numbered([roman("tea")])) != benjy.fingerprint(numbered([italic("tea")]))


# REQ-03, INV-2


def test_candidates_are_ten_located_and_blank(tagged):
    entries = yaml.safe_load(benjy.TAGS.read_text("utf-8"))
    assert [entry["id"] for entry in entries] == [f"p{n}" for n in range(1, 11)]
    assert entries[1] == {
        "id": "p2",
        "candidate": True,
        "paragraph": 2,
        "before": "...now she said. Ada’s kettle hissed 2 times.",
        "starts_with": "Ring bell 2",
        "signalled_by": "italics",
        "page": None,
        "is_shift": None,
        "from": None,
        "to": None,
        "memory": None,
        "trigger": None,
        "answer": None,
        "trigger_type": None,
        "confidence": None,
        "last_heard": None,
        "heard_again": None,
        "note": None,
    }


def test_candidates_without_text(capsys):
    assert benjy.main(["candidates"]) == 1
    assert "benjy.py extract" in capsys.readouterr().err
    assert not benjy.TAGS.exists()


def test_two_candidates_in_one_paragraph_get_separate_ids():
    paragraphs = numbered([italic("One"), roman(" then "), italic("two"), roman(" then "), italic("three")])
    passages = benjy.add_ids(benjy.find_passages(paragraphs))
    assert [passage["id"] for passage in passages] == ["p1", "p1b", "p1c"]


@pytest.mark.parametrize(
    "paragraphs",
    [
        numbered([italic("Ring"), roman(" "), italic("the bell")]),
        numbered([italic("Ring"), roman(", — "), italic("the bell")]),
        numbered([italic("Ring")], [italic("the bell")]),
        numbered([italic("Ring"), roman(",")], [roman("“"), italic("the bell")]),
    ],
)
def test_adjoining_italics_are_one_candidate(paragraphs):
    assert len(benjy.find_passages(paragraphs)) == 1


# INV-3


def test_rerun_keeps_the_tag_file(tagged, capsys):
    fill("p1", is_shift="yes", note="mine")
    before = benjy.TAGS.read_bytes()
    benjy.TEXT.unlink()
    assert benjy.main(["candidates"]) == 0
    assert "Kept" in capsys.readouterr().out
    assert benjy.TAGS.read_bytes() == before


# REQ-04


@pytest.mark.parametrize(
    "field", ["trigger", "starts_with", "answer", "last_heard", "heard_again"]
)
def test_quotation_not_in_text_is_reported(tagged, capsys, field):
    fill("p3", **{field: "a purple walrus"})
    assert benjy.main(["check"]) == 1
    assert f'p3: {field} "a purple walrus" is not in' in capsys.readouterr().out


@pytest.mark.parametrize(
    "field, other", [("last_heard", "heard_again"), ("heard_again", "last_heard")]
)
def test_returning_words_need_both_halves(tagged, capsys, field, other):
    fill("p3", **{field: "kettle"})
    assert benjy.main(["check"]) == 1
    assert f"p3: {field} is filled but {other} is blank" in capsys.readouterr().out
    fill("p3", **{other: "kettle"})
    assert benjy.main(["check"]) == 0


def test_quotations_ignore_case_spacing_and_curly_quotes(tagged):
    fill("p3", trigger="ADA'S   kettle hissed 12", starts_with="ring BELL")
    assert benjy.main(["check"]) == 0


@pytest.mark.parametrize("field", ["trigger_type", "confidence", "signalled_by"])
def test_unknown_category_is_reported_with_allowed_values(tagged, capsys, field):
    fill("p4", trigger="kettle", **{field: "wobbly"})
    assert benjy.main(["check"]) == 1
    allowed = ", ".join(benjy.CATEGORIES[field])
    assert f'p4: {field} "wobbly" should be one of: {allowed}' in capsys.readouterr().out


def test_is_shift_must_be_yes_or_no(tagged, capsys):
    fill("p4", is_shift="perhaps")
    assert benjy.main(["check"]) == 1
    assert "p4: is_shift" in capsys.readouterr().out


def test_trigger_type_needs_a_trigger_unless_unclear(tagged, capsys):
    fill("p4", trigger_type="unclear")
    assert benjy.main(["check"]) == 0
    fill("p4", trigger_type="sound")
    assert benjy.main(["check"]) == 1
    assert "p4: trigger_type is sound but trigger is blank" in capsys.readouterr().out


def test_answer_needs_a_trigger(tagged, capsys):
    fill("p4", answer="kettle")
    assert benjy.main(["check"]) == 1
    assert "p4: answer is filled in but trigger is blank" in capsys.readouterr().out


def test_signalled_by_cannot_be_blank(tagged, capsys):
    fill("p4", signalled_by="")
    assert benjy.main(["check"]) == 1
    assert "p4: signalled_by is blank" in capsys.readouterr().out


def test_blank_file_is_valid(tagged, capsys):
    assert benjy.main(["check"]) == 0
    assert "0 of 10 candidates judged" in capsys.readouterr().out


@pytest.mark.parametrize("typo", ['"kettle', "kettle: hissed", '"kettle" hissed', "kettle \x07"])
def test_broken_yaml_gives_one_line_with_its_number(tagged, capsys, typo):
    fill("p10", note=typo)
    lines = benjy.TAGS.read_text("utf-8").split("\n")
    number = next(n for n, line in enumerate(lines, start=1) if typo in line)
    capsys.readouterr()
    assert benjy.main(["check"]) == 1
    output = capsys.readouterr()
    assert output.out == ""
    assert output.err.count("\n") == 1
    assert f"line {number}:" in output.err


# REQ-05


def test_repeated_field_is_reported_instead_of_losing_a_reading(tagged, capsys):
    text = benjy.TAGS.read_text("utf-8")
    benjy.TAGS.write_text(text.replace("  trigger: ", "  trigger: kettle\n  trigger: ", 1), "utf-8")
    capsys.readouterr()
    assert benjy.main(["check"]) == 1
    assert "trigger appears twice in one entry" in capsys.readouterr().err


def test_tag_file_in_another_encoding_gives_one_line(tagged, capsys):
    benjy.TAGS.write_text(benjy.TAGS.read_text("utf-8"), "utf-16")
    capsys.readouterr()
    assert benjy.main(["check"]) == 1
    assert "not saved as UTF-8" in capsys.readouterr().err


def test_interrupted_download_gives_one_line(monkeypatch, capsys):
    def dropped(*args, **kwargs):
        raise benjy.http.client.IncompleteRead(b"")

    monkeypatch.setattr(benjy.urllib.request, "urlopen", dropped)
    assert benjy.main(["extract"]) == 1
    assert "Could not download" in capsys.readouterr().err


def test_score_counts_judged_shifts_and_quoted_triggers(tagged, capsys):
    fill("p1", is_shift="yes", trigger="kettle", trigger_type="sound")
    fill("p2", is_shift="yes", trigger_type="unclear")
    fill("p3", is_shift="yes", trigger="kettle", trigger_type="unclear")
    fill("p4", is_shift="no", trigger="kettle", trigger_type="sound")
    fill("p5", trigger="kettle")
    assert benjy.main(["check"]) == 0
    output = capsys.readouterr().out
    assert "4 of 10 candidates judged" in output
    assert "3 shifts, 1 with a quoted trigger" in output


ADDED = """
- id: mine
  paragraph: 2
  starts_with: "she said"
  signalled_by: none
  is_shift: yes
  trigger: {trigger}
  trigger_type: sound
"""


def add_shift(trigger):
    head, marker, tail = benjy.TAGS.read_text("utf-8").partition("\n- id: p3\n")
    benjy.TAGS.write_text(head + ADDED.format(trigger=trigger) + marker + tail, "utf-8")


def test_added_shift_is_valid_but_not_scored(tagged, capsys):
    add_shift("kettle")
    assert benjy.main(["check"]) == 0
    output = capsys.readouterr().out
    assert "0 of 10 candidates judged" in output
    assert "0 shifts, 0 with" in output


def test_added_shift_is_checked(tagged, capsys):
    add_shift("a purple walrus")
    assert benjy.main(["check"]) == 1
    assert "mine: trigger" in capsys.readouterr().out


def test_added_shift_marked_as_a_candidate_is_reported(tagged, capsys):
    add_shift("kettle\n  candidate: true")
    assert benjy.main(["check"]) == 1
    assert "11 entries are marked" in capsys.readouterr().out


# REQ-09


def test_page_is_optional_and_free_text(tagged):
    fill("p1", page="12-13, top")
    assert benjy.main(["check"]) == 0


# REQ-10


def test_show_prints_the_passage_and_its_surroundings(tagged, capsys):
    before = benjy.TAGS.read_bytes()
    capsys.readouterr()
    assert benjy.main(["show", "p7"]) == 0
    output = capsys.readouterr().out
    assert output.startswith("p7: paragraph 7, starts with: Ring bell 7\n")
    assert ">    7  Ada’s kettle hissed 7 times. _Ring bell 7 now_ she said." in output
    shown = [int(number) for number in re.findall(r"(?m)^[> ] +(\d+)  ", output)]
    assert shown == list(range(2, 13))
    assert benjy.TAGS.read_bytes() == before


def test_show_at_the_start_of_the_section(tagged, capsys):
    capsys.readouterr()
    assert benjy.main(["show", "p1"]) == 0
    assert "\n>    1  Ada’s" in capsys.readouterr().out


def test_show_keeps_every_word_of_a_long_paragraph(tagged, capsys):
    words = "The well-worn kettle hissed again " * 20
    benjy.TEXT.write_text(json.dumps(numbered([roman(words.strip())])), "utf-8")
    capsys.readouterr()
    assert benjy.main(["show", "p1"]) == 0
    lines = capsys.readouterr().out.splitlines()[2:]
    assert max(map(len, lines)) <= benjy.SHOW_WIDTH
    assert " ".join(line[8:] for line in lines) == words.strip()


def test_show_finds_an_added_shift(tagged, capsys):
    add_shift("kettle")
    assert benjy.main(["show", "mine"]) == 0
    assert "mine: paragraph 2, starts with: she said" in capsys.readouterr().out


def test_show_with_an_unknown_id_lists_the_known_ones(tagged, capsys):
    assert benjy.main(["show", "p99"]) == 1
    assert "no entry p99. It has: p1, p2," in capsys.readouterr().err


def test_show_with_a_repeated_id_gives_one_line(tagged, capsys):
    text = benjy.TAGS.read_text("utf-8")
    benjy.TAGS.write_text(text.replace("- id: p4\n", "- id: p3\n"), "utf-8")
    assert benjy.main(["show", "p3"]) == 1
    assert "p3: id is used more than once" in capsys.readouterr().err


def test_show_with_a_bad_paragraph_gives_one_line(tagged, capsys):
    fill("p3", paragraph="900")
    assert benjy.main(["show", "p3"]) == 1
    assert "p3: paragraph should be a number from 1 to 12" in capsys.readouterr().err


def test_show_without_text(capsys):
    assert benjy.main(["show", "p1"]) == 1
    assert "benjy.py extract" in capsys.readouterr().err


# REQ-07


def exported():
    assert benjy.main(["export"]) == 0
    return json.loads(benjy.READER.read_text("utf-8"))


def quoted_at(data, place):
    text = benjy.paragraph_text(data["paragraphs"][place["paragraph"] - 1])
    return text[place["start"] : place["end"]]


def test_export_holds_the_passage_and_only_the_shifts(tagged):
    fill("p1", is_shift="no")
    fill("p2", is_shift="yes", trigger="hissed 2", trigger_type="sound", **{"from": "today", "to": "1910"})
    fill("p2", memory="The bell", answer="bell 2", last_heard="hissed 1", heard_again="hissed 3")
    fill("p4", is_shift="yes")
    data = exported()
    # The eleventh paragraph begins the first passage after the ten candidates.
    assert data["paragraphs"] == json.loads(benjy.TEXT.read_text("utf-8"))[:10]
    assert [shift["id"] for shift in data["shifts"]] == ["p2", "p4"]
    assert data["shifts"][0] == {
        "id": "p2",
        "signalled_by": "italics",
        "page": None,
        "from": "today",
        "to": "1910",
        "memory": "The bell",
        "trigger": "hissed 2",
        "answer": "bell 2",
        "trigger_type": "sound",
        "confidence": None,
        "last_heard": "hissed 1",
        "heard_again": "hissed 3",
        "note": None,
        "at": {"paragraph": 2, "start": 29},
        "trigger_at": {"paragraph": 2, "start": 13, "end": 21},
        "answer_at": {"paragraph": 2, "start": 34, "end": 40},
        "last_heard_at": {"paragraph": 1, "start": 13, "end": 21},
        "heard_again_at": {"paragraph": 3, "start": 13, "end": 21},
    }
    assert data["shifts"][1]["trigger"] is None
    assert data["shifts"][1]["trigger_at"] is None


def test_export_ends_with_the_section_when_no_passage_follows(tagged):
    benjy.TEXT.write_text(json.dumps(TWELVE[:10] + numbered(*[[roman("Tea.")]] * 12)[10:]), "utf-8")
    assert len(exported()["paragraphs"]) == 12


def test_export_puts_shifts_in_text_order(tagged):
    fill("p2", is_shift="yes")
    add_shift("kettle")
    text = benjy.TAGS.read_text("utf-8")
    moved = text.replace('starts_with: "she said"', 'starts_with: "hissed 2"')
    benjy.TAGS.write_text(moved, "utf-8")
    assert [shift["id"] for shift in exported()["shifts"]] == ["mine", "p2"]


def test_export_prefers_the_italic_occurrence_of_a_shift(tagged):
    paragraphs = json.loads(json.dumps(TWELVE))
    paragraphs[1]["runs"] = [roman("Ring bell 2, Ada said."), italic(" Ring bell 2"), roman(" again.")]
    benjy.TEXT.write_text(json.dumps(paragraphs), "utf-8")
    fill("p2", is_shift="yes")
    assert exported()["shifts"][0]["at"] == {"paragraph": 2, "start": 23}


def test_export_marks_quotations_on_their_own_side_of_the_shift(tagged):
    fill("p3", is_shift="yes", trigger="SHE  said", answer="ada's kettle")
    fill("p3", last_heard="she said", heard_again="ada's kettle")
    shift = exported()["shifts"][0]
    # In paragraph 3 both quotations are nearer the shift, but on the wrong side of it.
    assert [shift[f"{field}_at"]["paragraph"] for field in benjy.QUOTATIONS] == [2, 4, 2, 4]


def test_export_marks_the_nearest_quotation_when_its_side_has_none(tagged):
    fill("p3", is_shift="yes", trigger="now she said", answer="hissed 3")
    fill("p1", is_shift="yes", trigger="she  SAID", answer="ada's kettle hissed 1")
    data = exported()
    first, third = data["shifts"]
    assert first["trigger_at"]["paragraph"] == 1
    assert quoted_at(data, first["trigger_at"]) == "she said"
    assert quoted_at(data, first["answer_at"]) == "Ada’s kettle hissed 1"
    assert third["trigger_at"]["paragraph"] == 2
    assert quoted_at(data, third["answer_at"]) == "hissed 3"


@pytest.mark.parametrize("trigger", ["hissed 12 times", "she said. Ada's kettle hissed 3"])
def test_export_leaves_out_a_trigger_it_cannot_mark(tagged, trigger):
    fill("p3", is_shift="yes", trigger=trigger)
    shift = exported()["shifts"][0]
    assert shift["trigger"] == trigger
    assert shift["trigger_at"] is None


def test_export_counts_positions_as_javascript_does(tagged):
    paragraphs = json.loads(json.dumps(TWELVE))
    # An emoji counts as two, and a sharp s matches "ss" but counts as one.
    paragraphs[1]["runs"] = [roman("🫖 Weiß  tea. "), italic("Ring bell 2 now")]
    benjy.TEXT.write_text(json.dumps(paragraphs), "utf-8")
    fill("p2", is_shift="yes", trigger="weiss tea")
    shift = exported()["shifts"][0]
    assert shift["trigger_at"] == {"paragraph": 2, "start": 3, "end": 12}
    assert shift["at"] == {"paragraph": 2, "start": 14}


def test_export_without_text(capsys):
    assert benjy.main(["export"]) == 1
    assert "benjy.py extract" in capsys.readouterr().err
    assert not benjy.READER.exists()


@pytest.mark.parametrize("value", ["perhaps", '"yes'])
def test_export_refuses_invalid_tags(tagged, capsys, value):
    benjy.READER.write_text("earlier export", "utf-8")
    fill("p3", is_shift=value)
    capsys.readouterr()
    assert benjy.main(["export"]) == 1
    output = capsys.readouterr()
    assert output.out == ""
    assert output.err.count("\n") == 1
    assert benjy.READER.read_text("utf-8") == "earlier export"


# REQ-15


@pytest.fixture
def remembered(tagged):
    """The bell and the present take turns, each beginning within a paragraph."""
    fill("p2", is_shift="yes", memory="The bell", **{"from": "today", "to": "1910"})
    fill("p4", is_shift="yes", memory="The present", **{"from": "1910", "to": "today"})
    fill("p5", is_shift="yes", memory="The bell", **{"from": "today", "to": "1910"})
    fill("p6", is_shift="yes", memory="The present", **{"from": "1910", "to": "today"})


HELP = """
- memory: The bell
  summary: "Ada rings a bell."
  events:
    - what: "Ada rings it."
      paragraphs: [3]
    - what: "Ada polishes it: no one hears."
      paragraphs: [2, 5]
"""


def write_help(old="", new=""):
    assert old in HELP
    benjy.MEMORIES.write_text(HELP.replace(old, new, 1) if old else HELP, "utf-8")


def test_help_is_optional(remembered):
    assert benjy.main(["check"]) == 0
    assert exported()["memories"] == []


def test_export_holds_the_help(remembered):
    write_help()
    assert benjy.main(["check"]) == 0
    assert exported()["memories"] == [
        {
            "name": "The bell",
            "summary": "Ada rings a bell.",
            "events": [
                {"what": "Ada rings it.", "paragraphs": [3]},
                {"what": "Ada polishes it: no one hears.", "paragraphs": [2, 5]},
            ],
        }
    ]


@pytest.mark.parametrize(
    "old, new, problem",
    [
        ("The bell", "The bull", "The bull: memory is not one the reader can follow"),
        ("The bell", "", "memories.yaml entry 1: memory is blank"),
        ('"Ada rings a bell."', "", "The bell: summary is blank"),
        ('"Ada rings a bell."', "[Ada, rings]", "The bell: summary should be a sentence"),
        ('"Ada rings it."', "[Ada, rings]", "The bell: event 1: what should be a sentence"),
        ('"Ada polishes it: no one hears."', '" "', "The bell: event 2: what is blank"),
        ("      paragraphs: [3]\n", "", "The bell: event 1: paragraphs is blank"),
        ("[3]", "[]", "The bell: event 1: paragraphs is blank"),
        ("[3]", "3", "The bell: event 1: paragraphs should be a list of numbers"),
        ("[2, 5]", "[2, 7]", "The bell: event 2: paragraph 7 is not in this memory's own"),
        ("[2, 5]", "[2, 900]", "The bell: event 2: paragraph 900 is not in this memory's own"),
        ("[2, 5]", "[2, 2]", "The bell: event 2: paragraph 2 is listed more than once"),
    ],
)
def test_problem_in_the_help_is_reported(remembered, capsys, old, new, problem):
    write_help(old, new)
    capsys.readouterr()
    assert benjy.main(["check"]) == 1
    output = capsys.readouterr()
    assert problem in output.out
    assert "Problems to fix: 1\n" in output.err
    assert benjy.main(["export"]) == 1
    assert "memories.yaml has problems to fix: 1" in capsys.readouterr().err
    assert not benjy.READER.exists()


def test_memory_with_help_twice_is_reported(remembered, capsys):
    benjy.MEMORIES.write_text(HELP + HELP, "utf-8")
    assert benjy.main(["check"]) == 1
    assert "The bell: memory is used more than once" in capsys.readouterr().out


@pytest.mark.parametrize("text", ["- just words", "- memory: The bell\n  events: none"])
def test_help_in_the_wrong_shape_gives_no_traceback(remembered, text):
    benjy.MEMORIES.write_text(text, "utf-8")
    assert benjy.main(["check"]) == 1


def test_help_is_checked_as_far_as_possible_when_the_tags_have_problems(remembered, capsys):
    fill("p3", starts_with="a purple walrus")
    write_help('"Ada rings it."', "")
    assert benjy.main(["check"]) == 1
    output = capsys.readouterr().out
    assert "a purple walrus" in output
    assert "The bell: event 1: what is blank" in output


def test_a_memory_has_the_paragraphs_the_reader_shows(remembered):
    def paragraphs_of():
        entries = benjy.load_tags()
        return {
            name: sorted(map(int, numbers))
            for name, numbers in benjy.find_memory_paragraphs(entries, TWELVE).items()
        }

    # The passage opens in the present, and each shift comes after the paragraph's first words.
    expected = {"The present": [1, 2, 4, 5, 6, 7, 8, 9, 10], "The bell": [2, 3, 4, 5, 6]}
    assert paragraphs_of() == expected
    # Quotation marks before a shift go with it, but words do not.
    paragraphs = json.loads(json.dumps(TWELVE))
    paragraphs[1]["runs"] = [roman(" “"), italic("Ring bell 2"), roman("” she said.")]
    entries = benjy.load_tags()
    assert "2" not in benjy.find_memory_paragraphs(entries, paragraphs)["The present"]
    # An opening that no shift returns to belongs to no memory.
    fill("p2", **{"from": "1928"})
    assert paragraphs_of()["The present"] == expected["The present"][2:]
