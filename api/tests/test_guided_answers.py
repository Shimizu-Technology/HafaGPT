"""The hand-written quizzes judge typed answers with a table worked out from the two dictionaries."""

import importlib.util
import json
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "build_guided_answers.py"
_spec = importlib.util.spec_from_file_location("build_guided_answers", SCRIPT)
guided = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(guided)


@pytest.fixture(scope="module")
def table():
    return guided.build()


def test_the_web_app_has_the_current_table(table):
    """When a question or the dictionary changes on purpose, run the script with --write."""

    assert guided.OUTPUT.read_text(encoding="utf-8") == guided.as_text(table)
    assert json.loads(guided.as_text(table)) == table


def test_the_web_app_has_the_current_other_words(table):
    found = guided.build_other_words(table)
    assert guided.OTHER_WORDS.read_text(encoding="utf-8") == guided.other_words_text(found)
    words = set(found["words"])
    assert {"bihu", "tihu", "biha", "tiha"} <= words
    # Luisa's nickname and the piece "fan-" are in the dictionary, but nobody answers with them.
    assert not {"chicha", "fan-"} & words
    assert "sena sina" in found["sameSpelling"] and "hanom hanum" not in found["sameSpelling"]


def test_every_typed_question_is_covered():
    lists = [set(guided.ASKS), set(guided.BLANKS), guided.AS_WRITTEN]
    assert set(guided.written_answers()) == set().union(*lists)
    assert sum(map(len, lists)) == len(set().union(*lists)) == 51


def test_numbers_come_from_both_systems(table):
    assert table["num-2"]["right"] == ["hugua"]
    # "Unu, Dos, ___" goes on with tres. Tulu is three too, so it is not called wrong.
    assert table["num-4"] == {"right": [], "close": ["tulu"]}


def test_another_word_in_the_same_letters_is_close(table):
    assert "hulu'" in table["dir-3"]["right"]
    assert "hulu" in table["dir-3"]["close"]


def test_a_sentence_takes_only_spellings_of_its_own_word(table):
    assert table["food-5"]["right"] == ["hånum", "hanum"]
    assert "ågua" in table["food-5"]["close"]
