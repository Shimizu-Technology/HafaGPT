"""When two English meanings are one answer, and when they are too close to ask about together.

A quiz marks a learner right or wrong with these rules, so they stay strict:

- Right: the word's whole meaning is the one asked for, in any order ("goodbye, farewell" and "farewell,
  good-bye"), or both are the same number.
- Close: the word only lists that meaning among others ("go, leave"). Say so, and don't score it.
- Kept apart: one meaning can be read inside the other ("fish" and "fish soup"). Never offer both.

web/src/lib/cardMeanings.ts keeps game cards apart by the same rule and the same word list. The pairs
in web/src/test/meaningPairs.json are checked by both.
"""

import json
import re
from functools import lru_cache
from pathlib import Path

ANSWER_WORDS_PATH = Path(__file__).resolve().parents[1] / "language_content" / "answer_words.json"
_LIST = json.loads(ANSWER_WORDS_PATH.read_text(encoding="utf-8"))
CHAMORRO_NUMBERS: dict[str, int] = _LIST["chamorro"]
ASK_IN_FULL = frozenset(_LIST["ask_in_full"])

_NATIVE_NUMBER = re.compile(r"^(?:the )?(?:indigenous|ancient) chamorro word for the number ")
_ARTICLE = re.compile(r"^(?:(?:a|an|the) (?=\S))+")
_NOTE = re.compile(r"\([^)]*\)")
# Chamoru.info writes "No---negative reply": two or more hyphens end the meaning and start a note.
_BETWEEN = re.compile(r"[;,/.]|--+")
_BETWEEN_WHOLE = re.compile(r"[;,](?![^(]*\))")
_SMALL_WORDS = frozenset(
    "a an the to of in on at by for from with and or as is be it its one's oneself someone something somebody "
    "also esp etc e.g i.e used".split()
)
_LONGEST_LISTED = 4
_DESCRIBES = re.compile(r"(?:including|such as|especially|usually|type of|used)\b")


_LABEL = re.compile(r"^(?:noun|verb|adjective|adverb|pronoun|interjection|conjunction|preposition)\. ")


def _plain(text: str) -> str:
    text = _LABEL.sub("", text.strip().lower())
    return " ".join(re.sub(r"[^\w'’ -]", " ", text.replace("’", "'")).split()).strip(" -'")


def _joined(part: str) -> str:
    """One listed meaning with no article, and no hyphen inside a word: "good-bye" is "goodbye"."""

    return re.sub(r"(?<=\w)-(?=\w)", "", _ARTICLE.sub("", _plain(part)))


@lru_cache(maxsize=None)
def meaning_key(meaning: str) -> str:
    """The whole meaning without its case, punctuation, articles, "noun." label or order: every listed part counts."""

    return "; ".join(sorted({_joined(part) for part in _BETWEEN_WHOLE.split(_LABEL.sub("", meaning.strip().lower()))} - {""}))


def is_native_number(meaning: str) -> bool:
    """True when the meaning asks for the older Chamorro number, not just any word for it."""

    return bool(_NATIVE_NUMBER.match(meaning.lower().strip()))


def _spelled_number(text: str) -> int | None:
    total = current = 0
    words = [word for word in re.split(r"[\s-]+", text) if word and word != "and"]
    if not words:
        return None
    for word in words:
        if word.isdigit():
            current += int(word)
        elif word in _LIST["english"]:
            current += _LIST["english"][word]
        elif word in _LIST["scales"]:
            current = (current or 1) * _LIST["scales"][word]
            if word != "hundred":
                total, current = total + current, 0
        else:
            return None
    return total + current


@lru_cache(maxsize=None)
def number_value(meaning: str) -> int | None:
    """The number a whole meaning stands for ("two hundred", "21", "thousand, one thousand"), or None."""

    text = _NATIVE_NUMBER.sub("", _LABEL.sub("", " ".join(meaning.lower().split())))
    text = re.sub(r" \(number\)\W*$", "", text)
    text = re.sub(r"(?<=\d),(?=\d{3})", "", text)
    text = re.sub(r"^(?:the )?number ", "", text)
    values = {_spelled_number(part.strip(" .!")) for part in re.split(r",| or |[()]", text) if part.strip(" .!")}
    return values.pop() if len(values) == 1 else None


@lru_cache(maxsize=None)
def _parts(meaning: str) -> tuple[str, ...]:
    return tuple(part for piece in _BETWEEN.split(_NOTE.sub(" ", meaning)) if (part := _plain(piece)))


@lru_cache(maxsize=None)
def _words(text: str) -> frozenset[str]:
    """The words that carry the meaning, with a plain plural folded: "ribs" and "rib" are one."""

    tokens = _plain(text).split()
    # "good-bye" is good and bye, and also goodbye.
    words = (word.strip("'-") for token in tokens for word in dict.fromkeys((*token.split("-"), token.replace("-", ""))))
    return frozenset(
        word[:-1] if len(word) > 3 and word.endswith("s") and not word.endswith("ss") else word
        for word in words if word and word not in _SMALL_WORDS
    )


@lru_cache(maxsize=100_000)
def overlaps(first: str, second: str) -> bool:
    """True when a learner could read one meaning inside the other, so both must not be choices."""

    values = number_value(first), number_value(second)
    if None not in values:
        return values[0] == values[1]
    if meaning_key(first) == meaning_key(second):
        return True
    parts = [[_words(part) for part in _parts(meaning)] for meaning in (first, second)]
    if any(words and words <= _words(second) for words in parts[0]) or any(words and words <= _words(first) for words in parts[1]):
        return True
    return any(frozenset((one, other)) in _kept_apart() for one in parts[0] for other in parts[1])


def is_broad(meaning: str) -> bool:
    """True for "animal" or "food": a dog is an animal too, so it is no wrong choice for one."""

    broad = [_words(word) for word in _LIST["broad"]]
    return any(_words(part) in broad for part in _parts(meaning))


@lru_cache(maxsize=1)
def _kept_apart() -> frozenset[frozenset[frozenset[str]]]:
    return frozenset(
        frozenset((_words(word), _words(other))) for word, others in _LIST["apart"].items() for other in others
    )


@lru_cache(maxsize=None)
def listed_meanings(meaning: str) -> tuple[str, ...]:
    """The short meanings a text lists: "go, leave" holds go and leave.

    A long part means the text describes a thing, so only its opening counts: the fish
    inside "soup, a liquid food prepared from fish" is not a meaning of the word.
    """

    parts = _parts(meaning)
    if any(len(part.split()) > _LONGEST_LISTED or _DESCRIBES.match(part) for part in parts):
        parts = parts[:1]
    return tuple(dict.fromkeys(re.sub(r"^to (?=\S)", "", _joined(part)) for part in parts))
