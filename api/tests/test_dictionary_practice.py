"""Cards, quizzes and games built from the dictionary are fair, credited and honestly counted."""

import json
import random
import re
from pathlib import Path

import pytest

from api.answer_meanings import ANSWER_WORDS_PATH, CHAMORRO_NUMBERS, is_native_number, meaning_key, number_value, overlaps
from api.dictionary_service import (
    DictionaryService,
    _exact_term_key,
    _is_quiz_word,
    _meanings,
    _reference_records_by_spelling,
    _search_reference_words,
    _spelling_fold,
    normalize_chamorro,
)

CATEGORIES = [
    "greetings", "family", "numbers", "colors", "food", "animals", "body", "nature", "places", "time", "verbs", "phrases",
]
WEB = Path(__file__).resolve().parents[2] / "web" / "src"


@pytest.fixture(scope="module")
def service():
    return DictionaryService()


def quizzes(service, category, seeds=40, count=10):
    for seed in range(seeds):
        random.seed(seed)
        yield from service.generate_quiz_questions(category, count=count)["questions"]


def typed_question(service, headword):
    """What a quiz asks for this word, and how it judges the answers."""

    word = next(entry for entry in service._word_list if entry["chamorro"] == headword)
    asked = service._answers.prompt(word)
    right, close = service._answers.judge(word, asked)
    return asked, set(right), set(close)


def short_meanings(text):
    """A looser reading than the app's own, to check it from outside: every piece between commas."""

    pieces = re.split(r"[;,/]|\bor\b", re.sub(r"\([^)]*\)", " ", text.lower()))
    return {re.sub(r"^(?:also |to |an? |the )+", "", piece.strip(" .!?")) for piece in pieces} - {""}


def test_the_topics_are_the_ones_walked_here(service):
    assert [category["id"] for category in service.get_categories()] == CATEGORIES


@pytest.mark.parametrize("asked_for, asked, typed", [
    ("guihan", "fish (generic)", "sopas"),  # soup, which lists fish among its ingredients
    ("åttilung", "black", "hiyuk"),  # a fish with black stripes
    ("minutu", "minute", "chibi'"),  # tiny, minute, small
])
def test_a_word_inside_a_longer_description_is_not_an_answer(service, asked_for, asked, typed):
    question, right, close = typed_question(service, asked_for)
    assert question == asked
    assert typed not in right | close


@pytest.mark.parametrize("headword, right, close", [
    ("dos", {"dos", "hugua"}, set()),
    ("unu", {"unu", "uno", "hacha"}, set()),
    ("kuåttru", {"kuåttru", "kuåtro", "fatfat"}, set()),
    # The question names the older Chamorro number, so the everyday word is close, not right.
    ("hugua", {"hugua"}, {"dos"}),
    ("fatfat", {"fatfat"}, {"kuåttru"}),
    ("Fibreru", {"fibreru", "febreru", "maimu"}, set()),
    # One word in its Guam and CNMI spellings, and a synonym that lists more than was asked.
    ("sogru", {"sogru", "sogro"}, {"suegro"}),
    ("hånåo", {"hånåo", "hanao", "må'pus"}, {"få'pus", "låhu"}),
    # The marks make another word: håga' is blood, malågu is run. Without any marks, haga names no other word.
    ("håga", {"håga", "haga"}, {"håga'", "iha"}),
    ("håga'", {"håga'", "haga"}, {"håga"}),
    ("malagu'", {"malagu'", "malagu"}, {"malågu"}),
    ("malågu", {"malågu", "malagu"}, {"malagu'"}),
    # Left without marks, these are the words for crib, swear, insect repellent, smoke and accept.
    ("kuñåo", {"kuñåo", "kuñao", "kuñådu"}, {"kunao", "kunåo"}),
    ("hula'", {"hula'"}, {"hula"}),
    ("otdu'", {"otdu'", "oddu'"}, {"otdu", "oddu"}),
    ("serå", {"serå"}, {"sera"}),
    # The other dictionary's spelling, a hyphen, and the same two meanings in the other order.
    ("åhi'", {"åhi'", "åhe'"}, set()),
    ("adiós", {"adiós", "ådios", "dispidida"}, set()),
    ("kinientus", {"kinientus", "kinientos"}, set()),
])
def test_right_and_close_answers(service, headword, right, close):
    _, accepted, near = typed_question(service, headword)
    assert right <= accepted
    assert close <= near
    assert not accepted & near


def test_another_word_is_never_right_because_its_marks_were_dropped(service):
    """Marks are forgiven only when what was typed is no word at all."""

    headwords = {_exact_term_key(entry["chamorro"]) for entry in [*service._word_list, *_search_reference_words()]}
    for word in (word for words in service._categories_cache.values() for word in words if _is_quiz_word(word)):
        _, right, close = typed_question(service, word["chamorro"])
        plain = {normalize_chamorro(typed) for typed in right}
        same_letters = {headword for headword in headwords if normalize_chamorro(headword) in plain}
        assert same_letters <= right | close, word["chamorro"]


def test_a_short_question_that_means_two_things_is_asked_in_full(service):
    """"Sand" alone asks for unai. Pepa' is the verb."""

    assert typed_question(service, "pepa'")[0] == "sand, use sandpaper on"
    assert typed_question(service, "unai")[0] == "sand"
    # Bukiya is a young cow, so it is no answer for the calf of the leg.
    asked, right, _ = typed_question(service, "måmahna")
    assert asked.startswith("calf, the fleshy back part of the leg")
    assert "bukiya" not in right


def test_every_accepted_word_has_that_whole_meaning(service):
    """Walk every word a topic quiz can ask, and look its accepted answers up again."""

    records = {}
    for entry in [*service._word_list, *_search_reference_words()]:
        records.setdefault(_exact_term_key(entry["chamorro"]), []).append(entry)
    for word in (word for words in service._categories_cache.values() for word in words if _is_quiz_word(word)):
        asked, right, _ = typed_question(service, word["chamorro"])
        value = number_value(asked)
        whole = {meaning_key(asked), meaning_key(word["definition"])}

        def fits(meaning):
            if value is not None:
                return number_value(meaning) == value and is_native_number(meaning) >= is_native_number(asked)
            return meaning_key(meaning) in whole

        spelled = {
            _spelling_fold(entry["chamorro"])
            for typed in right for entry in records.get(typed, []) if any(map(fits, _meanings(entry)))
        }
        for typed in right - {"uno"}:
            if typed in records:
                assert _spelling_fold(typed) in spelled, (word["chamorro"], typed)
            else:
                assert typed in {normalize_chamorro(other) for other in right & records.keys()}, (word["chamorro"], typed)


@pytest.mark.parametrize("category", [*CATEGORIES, "all"])
def test_no_question_has_two_right_choices(service, category):
    for question in quizzes(service, category):
        if question["type"] != "multiple_choice":
            assert question["correct_answer"] in question["acceptable_answers"]
            continue
        spelling = _spelling_fold(question["chamorro_word"])
        records = [entry for entry in service._word_list if _spelling_fold(entry["chamorro"]) == spelling]
        meanings = [
            meaning for entry in [*records, *_reference_records_by_spelling().get(spelling, [])] for meaning in _meanings(entry)
        ]
        right = set().union(*map(short_meanings, meanings))
        values = [number_value(option) for option in question["options"] if number_value(option) is not None]
        assert len(question["options"]) == 4
        assert len(values) == len(set(values)), question
        for index, option in enumerate(question["options"]):
            if index != question["correct_answer"]:
                assert not short_meanings(option) & right, question
                assert not any(overlaps(option, meaning) for meaning in meanings), question


def test_perhaps_and_maybe_are_never_offered_together(service):
    """Astra's report: phrases, seeds 20, 22 and 24."""

    for seed in (20, 22, 24):
        random.seed(seed)
        for question in service.generate_quiz_questions("phrases", 10)["questions"]:
            assert not {"maybe", "perhaps"} <= {option.lower() for option in question.get("options", [])}, question


def test_a_card_carries_the_meanings_a_quiz_knows(service):
    """Låhu shows "walk" and also means go, so a board can keep it away from hånåo."""

    cards = {card["front"]: card for card in service.get_flashcards("verbs", count=1000)["cards"]}
    assert "Go; walk" in cards["låhu"]["also_means"]


def test_every_counted_word_can_be_asked(service):
    """Greetings has too few unlike meanings for a choice question, so other topics lend it some."""

    choices = service.generate_quiz_questions("greetings", count=10, question_types=["multiple_choice"])
    assert choices["total"] == choices["available_words"] == 5
    for category in CATEGORIES:
        asked = {question["chamorro_word"] for question in quizzes(service, category, seeds=60, count=50)}
        assert asked == {word["chamorro"] for word in service._categories_cache[category] if _is_quiz_word(word)}


def test_the_number_words_come_from_the_dictionaries(service):
    listed = {
        entry["chamorro"].lower(): number_value(meaning)
        for entry in [*service._word_list, *_search_reference_words()]
        for meaning in _meanings(entry)
        if number_value(meaning) is not None
    }
    # "Uno" is unu written with o. It is accepted when typed and never shown.
    assert CHAMORRO_NUMBERS == listed | {"uno": 1}


def test_quizzes_and_games_keep_the_same_meanings_apart():
    """cardMeanings.test.ts checks these pairs with the web app's copy of the rule."""

    assert (WEB / "data" / "answerWords.json").read_bytes() == ANSWER_WORDS_PATH.read_bytes()
    for first, second, apart in json.loads((WEB / "test" / "meaningPairs.json").read_text(encoding="utf-8")):
        assert overlaps(first, second) is apart, (first, second)
        assert overlaps(second, first) is apart, (second, first)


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


@pytest.mark.parametrize("category", CATEGORIES)
def test_a_quiz_has_as_many_questions_as_it_can(service, category):
    """Two words for one meaning used to leave a quiz a question short."""

    for seed in [*range(60), 6109]:
        random.seed(seed)
        quiz = service.generate_quiz_questions(category, count=10)
        assert quiz["total"] == min(10, quiz["available_words"]), seed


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


def test_the_web_app_deals_the_real_cards(service):
    """cardMeanings.test.ts deals boards from this list. Write it again when a topic changes on purpose."""

    cards = {
        category: [[card["front"], card["back"], *card["also_means"]] for card in service.get_flashcards(category, count=10_000, shuffle=False)["cards"]]
        for category in CATEGORIES
    }
    assert json.loads((WEB / "test" / "topicCards.json").read_text(encoding="utf-8")) == cards
