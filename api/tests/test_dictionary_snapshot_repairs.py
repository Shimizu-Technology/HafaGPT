"""The bundled dictionary's known extraction faults stay repaired or plainly marked."""

import json
import re

import pytest

from api import dictionary_snapshot
from api.dictionary_service import DictionaryService, dictionary_word_id

EDITOR_NOTE = re.compile(r"\d{2}/[A-Z][a-z]{2}/\d{4}|TBD|\?\?|ends here|tocheck|\bedr\b|\\st|\(Tita ")


@pytest.fixture(scope="module")
def service():
    return DictionaryService()


def meanings(entry):
    return [entry["definition"], *(meaning["definition"] for meaning in entry.get("other_meanings", []))]


def test_no_editor_note_reaches_a_headword_or_meaning(service):
    leaked = [
        (entry["chamorro"], text)
        for entry in service._word_list
        for text in [entry["chamorro"], *meanings(entry)]
        if EDITOR_NOTE.search(text)
    ]
    assert leaked == []


def test_a_cleaned_headword_keeps_the_id_saved_cards_and_links_use(service):
    raw = json.loads(dictionary_snapshot.SNAPSHOT_PATH.read_text(encoding="utf-8"))
    raw_key = next(key for key in raw if key.startswith("sitenta sopblu") and "Manny" in key)
    entry = service.get_word_by_id(dictionary_word_id(raw_key))

    assert entry["chamorro"] == "sitenta sopblu"
    assert service.get_word("sitenta sopblu")["word_id"] == entry["word_id"]
    assert len(service._word_list) == len(raw)


def test_every_repair_still_matches_a_snapshot_record():
    raw = json.loads(dictionary_snapshot.SNAPSHOT_PATH.read_text(encoding="utf-8"))
    raw_keys = {dictionary_snapshot.one_line(key) for key in raw}
    shown = {dictionary_snapshot.display_headword(key) for key in raw}
    repairs = dictionary_snapshot.repairs()

    assert set(repairs["headwords"]) <= raw_keys
    assert set(repairs["definitions"]) <= raw_keys
    assert set(repairs["later_senses"]) <= raw_keys
    assert set(repairs["supplied_meanings"]) <= shown
    assert set(repairs["doubts"]) <= shown
    assert dictionary_snapshot.incomplete_headwords() <= shown


def test_every_meaning_shown_reads_as_a_whole_english_meaning(service):
    """All 10,350 entries: no Chamorro sentence, cut-off phrase, open bracket or editor's note."""

    assert len(service._word_list) == 10_350
    damaged = [
        (entry["chamorro"], text, dictionary_snapshot.meaning_fault(text))
        for entry in service._word_list
        for text in meanings(entry)
        if text and dictionary_snapshot.meaning_fault(text)
    ]
    assert damaged == []


@pytest.mark.parametrize("text, fault", [
    ("Kao siña hu hånao gi tasi yan i påtgon", "a Chamorro sentence"),
    ("touches the", "it stops mid-phrase"),
    ("shortened form of", "it stops mid-phrase"),
    ("cut off (esp", "a bracket is not closed"),
    ("bird or fish ??", "an editor's note"),
    ("go, leave", None),
    ("village in southern Guam (pronounced hågat)", None),
])
def test_the_check_knows_each_kind_of_damage(text, fault):
    assert dictionary_snapshot.meaning_fault(text) == fault


def test_a_meaning_cut_at_italic_text_is_repaired():
    """The extraction moved italic text out of a meaning and left a trailing space behind."""

    whole_anyway = {"asta ngai'an", "båsta hiya'", "disdi ngai'an", "håfa na klåsi", "laputa", "manó"}
    raw = json.loads(dictionary_snapshot.SNAPSHOT_PATH.read_text(encoding="utf-8"))
    cut = {
        dictionary_snapshot.one_line(key) for key, data in raw.items()
        if isinstance(data, dict) and str(data.get("Definition", "")).endswith(" ")
    }
    assert len(cut) > 100
    assert cut - whole_anyway <= set(dictionary_snapshot.repairs()["definitions"])


@pytest.mark.parametrize("headword", ["hånåo", "tunulåda", "ménchagu'"])
def test_a_meaning_we_had_to_leave_out_is_not_hidden(service, headword):
    assert service.get_word(headword)["more_meanings_url"]


def test_a_doubt_the_source_states_is_passed_on_and_the_word_is_not_taught(service):
    doubts = dictionary_snapshot.repairs()["doubts"]
    assert "fa'sahngi" in doubts
    listed = {entry["chamorro"] for words in service._categories_cache.values() for entry in words}
    for headword, doubt in doubts.items():
        assert service.get_word(headword)["source_doubt"] == doubt
        assert headword not in listed
    assert "source_doubt" not in service.get_word("unu")


def test_every_record_of_agat_says_southern_and_names_what_that_rests_on(service):
    results = [word for word in service.search("Agat", limit=50) if word["chamorro"] in {"Agat", "Hågat", "Ågat"}]
    assert {word["chamorro"] for word in results} == {"Agat", "Hågat", "Ågat"}
    for word in results:
        assert "southern Guam" in word["definition"]
        assert "central" not in word["definition"]
        sources = [source["name"] for source in word["trust"]["sources"]]
        assert sources[0] == "Mayors' Council of Guam"
        assert len(sources) > 1
        assert "central Guam" in word["trust"]["summary"]


def test_a_word_with_lost_meanings_says_so_and_links_to_the_source(service):
    pulan = service.get_word("pulan")
    assert pulan["more_meanings_url"] == "https://natibunmarianas.org/p/"
    assert "more_meanings_url" not in service.get_word("unu")


def test_later_senses_already_in_the_snapshot_are_shown(service):
    assert "grandfather" in " ".join(meanings(service.get_word("tåta"))[1:])


def test_a_supplied_meaning_leads_and_names_its_own_source(service):
    for headword, supplied in dictionary_snapshot.repairs()["supplied_meanings"].items():
        entry = service.get_word(headword)
        assert entry["definition"] == supplied["definition"]
        assert entry["trust"]["sources"][0] == supplied["source"]
        assert supplied["source"]["name"] in {"HåfaGPT vocabulary list", "Chamoru.info dictionary"}
        # The dictionary's own meaning stays, credited to the dictionary.
        assert entry["other_meanings"][0]["source"] == "Revised Chamorro dictionary"


@pytest.mark.parametrize("query, headword", [("mince", "pika"), ("mangan", "mångga")])
def test_search_still_finds_a_word_by_the_meaning_that_moved_down(service, query, headword):
    assert headword in {word["chamorro"] for word in service.search(query, limit=200)}


def test_words_with_lost_meanings_are_never_taught(service):
    filled = set(dictionary_snapshot.repairs()["supplied_meanings"])
    partial = dictionary_snapshot.incomplete_headwords() - filled
    listed = {entry["chamorro"] for words in service._categories_cache.values() for entry in words}
    assert listed.isdisjoint(partial)

    quiz = service.generate_quiz_questions("all", count=20_000, question_types=["type_answer"])
    assert quiz["questions"]
    assert {question["chamorro_word"] for question in quiz["questions"]}.isdisjoint(partial)


def test_today_word_never_uses_a_word_with_lost_meanings(service, monkeypatch):
    """Walk two years of days, so a bad word can't be waiting on a later date."""

    import datetime

    from api import dictionary_service

    start = datetime.date(2027, 1, 1)
    seen = set()
    for offset in range(730):
        day = start + datetime.timedelta(days=offset)
        monkeypatch.setattr(dictionary_service, "get_guam_date", lambda moment=None, day=day: day)
        seen.add(service.get_word_of_the_day()["chamorro"])
    folded = {dictionary_service._spelling_fold(word) for word in seen}
    assert len(seen) > 50
    assert folded.isdisjoint(dictionary_service._partial_headword_keys())


def test_today_word_is_an_everyday_word_and_agrees_with_its_entry(service, monkeypatch):
    """Two years of words come from family, food, home and greetings, and say one thing about their source."""

    import datetime

    from api import dictionary_service

    seen = {}
    in_order = []
    for offset in range(730):
        day = datetime.date(2027, 1, 1) + datetime.timedelta(days=offset)
        monkeypatch.setattr(dictionary_service, "get_guam_date", lambda moment=None, day=day: day)
        word = service.get_word_of_the_day()
        seen[word["chamorro"]] = word
        in_order.append(word["chamorro"].casefold())
    # The pool is small, so a word waits its turn before it comes back.
    assert all(len(set(in_order[start:start + 14])) == 14 for start in range(len(in_order) - 13))
    # A goose, two swords, blood (spelled almost like daughter), and spellings we don't teach.
    assert seen.keys().isdisjoint({"gånsu", "espåda", "sapble", "håga'", "Nana", "Mannok"})
    assert {"Nåna", "Guihan", "kuåttu", "Buenas noches"} <= seen.keys()
    linked = [word for word in seen.values() if word.get("word_id")]
    assert len(linked) > 30
    for word in linked:
        entry = service.get_word_by_id(word["word_id"])
        assert entry["chamorro"].lower() == word["chamorro"].strip(" !?.").lower()
        assert word["trust"] == entry["trust"]


def test_numbers_count_from_one_to_ten_first(service):
    words = service.get_category_words("numbers", limit=100)["words"]
    assert [word["definition"] for word in words[:10]] == [
        "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
    ]


@pytest.mark.parametrize("category, headwords", [
    ("animals", ["antikristu", "barigeta", "deris"]),
    ("nature", ["tråk guåfi", "tråk kimasón", "mueyi"]),
    ("food", ["åfuk", "heggåo"]),
    ("family", ["lilis", "anadót"]),
])
def test_categories_hold_only_what_they_name(service, category, headwords):
    listed = {word["chamorro"] for word in service.get_category_words(category, limit=500)["words"]}
    for headword in headwords:
        assert service.get_word(headword) is not None, headword
        assert headword not in listed
    assert not any(re.search(r"antichrist|teacher|battalion", word, re.I) for word in listed)


@pytest.mark.parametrize("definition, category, expected", [
    ("Antichrist", "animals", False),
    ("ant", "animals", True),
    ("type of insect: red ant", "animals", True),
    ("teach, educate", "food", False),
    ("limestone", "nature", False),
    ("seven of hearts (cards)", "numbers", False),
    ("two hundred", "numbers", True),
])
def test_a_category_needs_a_whole_word(service, definition, category, expected):
    assert service._matches_category(definition, "n.", category, []) is expected
