#!/usr/bin/env python3
"""Work out which typed answers are right or close in the hand-written quizzes.

The hand-written quizzes live in the web app, which has no dictionary. This applies the dictionary
quizzes' own judge to each one and writes web/src/data/guidedAnswers.json. It also writes otherWords.json:
the real words that are spelled nearly like an answer, so that bihu (grandfather) is never taken for a
slip in tihu (uncle). Nobody edits those two files.

    cd api && PYTHONPATH=. python scripts/build_guided_answers.py --write

A question listed here says what it asks for. In a sentence (`BLANKS`) another word with the same meaning
may not fit, so only other spellings of the written answer are right and the rest are close.
"""

import json
import re
import sys
from pathlib import Path

from api.dictionary_service import (
    DictionaryService,
    _exact_term_key,
    _is_quiz_word,
    _meanings,
    _search_reference_words,
    _spelling_fold,
    get_dictionary_service,
    normalize_chamorro,
)

WEB_DATA = Path(__file__).resolve().parents[2] / "web" / "src" / "data"
OUTPUT = WEB_DATA / "guidedAnswers.json"
OTHER_WORDS = WEB_DATA / "otherWords.json"
# The web app calls a spelling near when at least this much of it is the same (judgeAnswer in quizData.ts).
NEAR = 0.75

# Either meaning is enough when a question names two ("store" or "shop").
ASKS = {
    "greet-3": ["goodbye"],
    "fam-3": ["sibling", "sibling, brother, sister"],
    "fam-7": ["uncle"],
    "num-2": ["2"],
    "num-6": ["7"],
    "food-3": ["fish"],
    "food-7": ["coconut"],
    "phrase-7": ["please"],
    "animal-3": ["fish"],
    "animal-7": ["turtle", "turtle, tortoise"],
    "color-3": ["green"],
    "quest-3": ["where"],
    "body-3": ["hand"],
    "body-4": ["ear"],
    "days-3": ["Monday"],
    "days-4": ["Saturday"],
    "month-3": ["July"],
    "month-4": ["June", "June (month). Also Hunio", "June. Also Junio"],
    "adj-3": ["small"],
    "adj-4": ["beautiful"],
    "sent-4": ["there is, have"],
    "place-3": ["store", "shop"],
    "place-5": ["ocean, sea"],
    "weather-3": ["wind"],
    "weather-5": ["moon"],
    "house-3": ["table"],
    "house-5": ["window"],
    "dir-3": ["up", "above"],
    "dir-5": ["car"],
    "shop-3": ["sell"],
    "shop-5": ["price"],
    "daily-3": ["student"],
    "daily-5": ["finish, complete"],
    "cult-3": ["respect"],
    "cult-5": ["wedding celebration"],
}
BLANKS = {
    "greet-4": [],
    "greet-8": ["days"],
    "fam-5": ["grandfather"],
    "num-4": ["3"],
    "num-8": ["10"],
    "food-5": ["water"],
    "phrase-4": ["help"],
    "phrase-8": ["from"],
    "animal-5": ["pig"],
    "color-4": ["yellow"],
    "quest-5": ["because of"],
    "verb-4": ["drink"],
}
# A whole sentence, or an answer in English: only what is written there is right.
AS_WRITTEN = {"greet-7", "phrase-3", "color-7", "sent-3"}

_QUESTION = re.compile(r"\n      \{\n        id: id\('(\w+)', (\d+)\),\n        type: '(?:type_answer|fill_blank)',(.*?)\n      \}", re.S)
_TEXT = r"'((?:\\'|[^'])*)'"


def written_answers() -> dict[str, list[str]]:
    """The hand-written right answers of every typed question, as they stand in quizData.ts."""

    answers = {}
    for prefix, number, body in _QUESTION.findall((WEB_DATA / "quizData.ts").read_text(encoding="utf-8")):
        listed = re.search(r"acceptableAnswers: \[(.*?)\]", body)
        found = re.findall(rf"correctAnswer: {_TEXT}", body) + (re.findall(_TEXT, listed[1]) if listed else [])
        answers[f"{prefix}-{number}"] = list(dict.fromkeys(_exact_term_key(text.replace("\\'", "'")) for text in found))
    return answers


def _same_word(headword: str) -> str:
    """One key for the spellings of a word that differ in marks or in o/u and e/i."""

    return _spelling_fold(normalize_chamorro(headword))


def judge(service: DictionaryService, written: list[str], asks: list[str], blank: bool) -> dict[str, list[str]]:
    answers = service._answers
    right: list[str] = []
    close: list[str] = []
    for asked in asks:
        accepted, near = answers.judge({"chamorro": written[0], "definition": asked, "part_of_speech": ""}, asked)
        right += accepted
        close += near
        # Kånnai and kannai are one word here, because the dictionaries list kånnai as "hand".
        listed = answers.judge({"chamorro": "", "definition": asked, "part_of_speech": ""}, asked)
        right += [form for forms in listed for form in forms if form and _same_word(form) == _same_word(written[0])]
    if blank:
        close += right
        right = [form for form in right if _same_word(form) == _same_word(written[0])]
    right = [form for form in dict.fromkeys(right) if form not in written]
    # Another word in the same letters is close: hulu is thunder, and hulu' is up.
    letters = {normalize_chamorro(form) for form in [*written, *right]}
    close += [word for form in sorted(letters) for word in sorted(answers.by_letters.get(form, ()))]
    return {"right": right, "close": [form for form in dict.fromkeys(close) if form and form not in right and form not in written]}


def build() -> dict[str, dict[str, list[str]]]:
    written, service = written_answers(), get_dictionary_service()
    listed = {**ASKS, **BLANKS}
    if set(written) != set(listed) | AS_WRITTEN:
        raise ValueError(f"Say what these questions ask for: {sorted(set(written) ^ (set(listed) | AS_WRITTEN))}")
    return {
        question: found
        for question in written if question in listed
        if any((found := judge(service, written[question], listed[question], question in BLANKS)).values())
    }


def _far_apart(a: str, b: str, most: int) -> bool:
    """Whether it takes more than `most` letters to turn one word into the other."""

    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        before, row = row, [i]
        for j, y in enumerate(b, 1):
            row.append(min(before[j] + 1, row[j - 1] + 1, before[j - 1] + (x != y)))
        if min(row) > most:
            return True
    return row[-1] > most


def _near(word: str, by_length: dict[int, list[tuple[str, int]]]) -> set[str]:
    """Every real word the web app would take for a slip in this one."""

    letters, found = _letters(word), set()
    for length in range(int(len(word) * NEAR), int(len(word) / NEAR) + 1):
        most = int(max(len(word), length) * (1 - NEAR))
        for other, used in by_length.get(length, ()) if most else ():
            # Each letter that only one of them has costs a change, and one change settles two at most.
            if (letters ^ used).bit_count() <= 2 * most and other != word and not _far_apart(word, other, most):
                found.add(other)
    return found


def _letters(word: str) -> int:
    return sum(1 << (ord(letter) % 64) for letter in set(word))


# A nickname or a piece of a word is not what someone types for an answer, so it is more likely a slip.
_NOT_TYPED = re.compile(r"(?:nickname|family name)\b", re.I)
_MINOR = {"and", "the", "for", "with", "that", "not", "one", "from", "used", "use", "also", "any", "its", "etc"}


def _topics(meanings: list[str]) -> set[str]:
    return {word[:4] for meaning in meanings for word in re.findall(r"[a-z]{3,}", meaning.lower())} - _MINOR


def build_other_words(table: dict[str, dict[str, list[str]]]) -> dict[str, list[str]]:
    """`words`: real words nearly spelled like an answer. `sameSpelling`: those that differ only in o/u or e/i.

    O and u, or e and i, are usually the Guam and the CNMI spelling of one word. Only the pairs with no
    meaning in common are listed, so sina (can) is not taken for sena (dinner).
    """

    service = get_dictionary_service()
    meanings: dict[str, list[str]] = {}
    for entry in [*service._word_list, *_search_reference_words()]:
        found = [meaning for meaning in _meanings(entry) if not _NOT_TYPED.match(meaning)]
        if found and re.fullmatch(r"\w.*\w", entry["chamorro"].strip("'")) and "…" not in entry["chamorro"]:
            meanings.setdefault(normalize_chamorro(entry["chamorro"]), []).extend(found)
    decks = (WEB_DATA / "defaultFlashcards.ts").read_text(encoding="utf-8")
    taught = re.findall(rf"front: {_TEXT}", decks) + [form for forms in written_answers().values() for form in forms]
    for word in taught:
        meanings.setdefault(normalize_chamorro(word.replace("\\'", "'")).strip(" .,!?"), [])

    asked = [(written, table.get(question, {}).get("right", [])) for question, written in written_answers().items()]
    for topic in service._categories_cache.values():
        for word in filter(_is_quiz_word, topic):
            asked.append(([word["chamorro"]], service._answers.judge(word, service._answers.prompt(word))[0]))
    by_length: dict[int, list[tuple[str, int]]] = {}
    for word in meanings:
        by_length.setdefault(len(word), []).append((word, _letters(word)))

    words, pairs, known = set(), set(), {}
    for written, right in asked:
        answers = {normalize_chamorro(form) for form in [*written, *right]}
        about = _topics([meaning for answer in answers for meaning in meanings.get(answer, [])])
        for answer in answers:
            if answer not in known:
                known[answer] = _near(answer, by_length)
            for other in known[answer] - answers:
                words.add(other)
                if _spelling_fold(other) == _spelling_fold(answer) and meanings[other] and not about & _topics(meanings[other]):
                    pairs.add(f"{answer} {other}")
    return {"words": sorted(words), "sameSpelling": sorted(pairs)}


def as_text(table: dict) -> str:
    rows = ",\n".join(f"  {json.dumps(key)}: {json.dumps(value, ensure_ascii=False)}" for key, value in table.items())
    return f"{{\n{rows}\n}}\n"


def other_words_text(table: dict[str, list[str]]) -> str:
    return f"{json.dumps(table, ensure_ascii=False, separators=(',', ':'))}\n"


if __name__ == "__main__":
    answers = build()
    for output, text in ((OUTPUT, as_text(answers)), (OTHER_WORDS, other_words_text(build_other_words(answers)))):
        if "--write" in sys.argv:
            output.write_text(text, encoding="utf-8")
        elif not output.exists() or output.read_text(encoding="utf-8") != text:
            sys.exit(f"{output.name} is out of date. Run this again with --write.")
