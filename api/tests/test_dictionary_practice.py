"""Cards, quizzes and games built from the dictionary are fair, credited and honestly counted."""

import json
import random
import re
from pathlib import Path

import pytest

from api.dictionary_service import DictionaryService, _gloss_keys, _short_meanings

CATEGORIES = [
    "greetings", "family", "numbers", "colors", "food", "animals", "body", "nature", "places", "time", "verbs", "phrases",
]
WEB = Path(__file__).resolve().parents[2] / "web" / "src"


@pytest.fixture(scope="module")
def service():
    return DictionaryService()


def quizzes(service, category, seeds=12, count=10):
    for seed in range(seeds):
        random.seed(seed)
        yield from service.generate_quiz_questions(category, count=count)["questions"]


def test_the_topics_are_the_ones_walked_here(service):
    assert [category["id"] for category in service.get_categories()] == CATEGORIES


def test_every_word_for_a_meaning_is_a_right_answer(service):
    """Asking for February accepts Maimu, Fibreru and Chamoru.info's Febreru."""

    questions = service.generate_quiz_questions("time", count=500, question_types=["type_answer"])["questions"]
    february = next(question for question in questions if question["english_meaning"] == "February")
    assert {"maimu", "fibreru", "febreru"} <= set(february["acceptable_answers"])


@pytest.mark.parametrize("category", [*CATEGORIES, "all"])
def test_no_quiz_marks_a_right_answer_wrong(service, category):
    for question in quizzes(service, category):
        word = question["chamorro_word"]
        records = [entry for entry in service._word_list if entry["chamorro"].lower() == word.lower()]
        right = set().union(*map(_gloss_keys, records))
        if question["type"] == "multiple_choice":
            wrong = [option for index, option in enumerate(question["options"]) if index != question["correct_answer"]]
            assert len({option.casefold() for option in question["options"]}) == 4
            assert not any(_short_meanings(option) & right for option in wrong), question
        else:
            asked = _short_meanings(question["english_meaning"])
            also_right = {
                entry["chamorro"].lower() for entry in service._categories_cache.get(category, []) if asked & _gloss_keys(entry)
            }
            assert also_right <= set(question["acceptable_answers"]), question


def test_each_item_names_its_own_source(service):
    """Onsi's "Eleven" comes from Chamoru.info, while the rest of Numbers is the Revised dictionary."""

    cards = {card["front"]: card for card in service.get_flashcards("numbers", count=500)["cards"]}
    quiz = service.generate_quiz_questions("numbers", count=500, question_types=["multiple_choice"])["questions"]
    questions = {question["chamorro_word"]: question for question in quiz}
    for items in (cards, questions):
        assert items["onsi"]["trust"]["sources"][0]["name"] == "Chamoru.info dictionary"
        assert items["unu"]["trust"]["sources"][0]["name"] == "Revised Chamorro dictionary"


def test_one_to_ten_are_all_on_cards(service):
    backs = {card["back"].split(";")[0] for card in service.get_flashcards("numbers", count=500)["cards"]}
    assert {"one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"} <= backs


def test_slang_and_sexual_senses_stay_on_the_word_page(service):
    shown = [card["back"] for category in CATEGORIES for card in service.get_flashcards(category, count=1000)["cards"]]
    assert not [back for back in shown if re.search(r"\(slang\)|\(vulgar\)|men's language|intercourse|\bpenis\b", back)]


def test_counts_are_the_words_a_learner_can_get(service):
    for category in service.get_categories():
        cards = service.get_flashcards(category["id"], count=10_000)["cards"]
        quiz = service.generate_quiz_questions(category["id"], count=1)
        assert category["flashcard_count"] == len(cards)
        assert category["quiz_count"] == quiz["available_words"]
        assert category["quiz_count"] <= category["word_count"]
    assert sum(category["quiz_count"] for category in service.get_categories()) < 1_000


def test_the_web_app_walks_the_real_wordle_pools(service):
    """ChamorroWordle.choices.test.tsx plays every topic and level from this list, so it must match the dictionary.

    When a topic's words change on purpose, write the new pools to web/src/test/wordleTopics.json.
    """

    pools = {
        category: sorted({
            card["front"] for card in service.get_flashcards(category, count=10_000)["cards"] if len(card["front"]) in {4, 5, 6}
        })
        for category in CATEGORIES
    }
    assert json.loads((WEB / "test" / "wordleTopics.json").read_text(encoding="utf-8")) == pools
