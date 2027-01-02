"""
Dictionary Service - Loads and serves vocabulary data from dictionary JSON files.

Uses the revised_and_updated_chamorro_dictionary.json as the primary source
(146K lines, most complete with part of speech and examples).
"""

import hashlib
import json
import logging
import re
import threading
import unicodedata
from datetime import datetime, timezone
from functools import lru_cache
from typing import NamedTuple, Optional
from pathlib import Path

from .answer_meanings import (
    ASK_IN_FULL,
    CHAMORRO_NUMBERS,
    is_broad,
    is_native_number,
    listed_meanings,
    meaning_key,
    number_value,
    overlaps,
)
from .source_citations import HAFAGPT_LIST_NAME, REVISED_DICTIONARY_NAME
from .server_errors import error_label
from .time_utils import get_guam_date
from .dictionary_glosses import definition_gloss_segments, format_definition
from .dictionary_example_validation import supported_example_pair
from .dictionary_snapshot import (
    corrected_reference_definition,
    definition_evidence,
    display_headword,
    has_lost_sense,
    incomplete_headwords,
    later_senses,
    one_line,
    part_of_speech,
    repaired_definition,
    repairs,
    source_doubt,
    source_page_url,
    supplied_meaning,
)

logger = logging.getLogger(__name__)

API_ROOT = Path(__file__).resolve().parents[1]
CANONICAL_VOCABULARY_PATH = API_ROOT / "language_content" / "canonical_vocabulary.json"

DICTIONARY_TRUST = {
    "level": "source_backed",
    "label": "From a published dictionary",
    "summary": (
        f"This entry comes from the {REVISED_DICTIONARY_NAME}. "
        "Guåhan spelling may differ. No fluent speaker has checked it for HåfaGPT."
    ),
    "sources": [
        {
            "name": REVISED_DICTIONARY_NAME,
            "url": "https://natibunmarianas.org/dictionary-introduction/",
        }
    ],
    "region": "CNMI",
    "orthography": "CNMI 2010",
    "independentlyReviewed": False,
    "notes": ["Where this dictionary's text came from, and permission to reuse it, are still being confirmed."],
}

DEVELOPING_CORPUS_TRUST = {
    "level": "developing",
    "label": "Not yet checked by a fluent speaker",
    "summary": (
        "This word comes from HåfaGPT's own learning list. We have not finished matching it "
        "to a published dictionary, and no fluent speaker has checked it for us."
    ),
    "sources": [{"name": "HåfaGPT learning corpus"}],
    "region": "Mixed or not yet fully labeled",
    "orthography": "Source-specific",
    "independentlyReviewed": False,
}


def dictionary_word_id(headword: str) -> str:
    """Create a versioned identity that is independent of source order and meaning."""

    identity_headword = unicodedata.normalize("NFC", headword).strip()
    digest = hashlib.sha256(identity_headword.encode("utf-8")).hexdigest()
    return f"revised-word-v1-{digest}"


_REVIEW_GATED_ENTRY_STATUSES = {"needs_review", "deprecated", "do_not_teach"}
_REVIEW_GATED_VARIANT_STATUSES = {"needs_review", "deprecated", "do_not_teach"}


def _exact_term_key(term: str) -> str:
    """The written form of a term: Unicode-composed, lower-cased, one apostrophe.

    Unlike normalize_chamorro this keeps å, ñ, and the glottal stop, so Nåna and
    Nana, or Å'paka' and A'paka', stay different words.
    """

    exact = unicodedata.normalize("NFC", term or "").strip().casefold()
    return re.sub("[\u2018\u2019\u02bc`\u00b4]", "'", exact)


@lru_cache(maxsize=1)
def _review_gate_tables() -> tuple[frozenset[str], frozenset[str]]:
    """(folded, exact) terms the canonical layer says must not be taught as settled.

    Reads the same `review_status` fields the canonical audit uses, so a term
    added to the review gate there is excluded here without a second list.

    A whole entry marked for review is gated under every spelling a learner or a
    keyboard might give its phrase (folded: diacritics and apostrophes ignored).
    A single variant or listed term marked for review is gated only as written.
    Folding it would also hide the entry's own source-backed word, because the
    flagged form is usually the same word without its diacritics (the ASCII
    fallback A'paka' for Å'paka', or Nanå, the Wordle accent, for Nåna).
    """

    if not CANONICAL_VOCABULARY_PATH.exists():
        return frozenset(), frozenset()
    payload = json.loads(CANONICAL_VOCABULARY_PATH.read_text(encoding="utf-8"))
    folded: set[str] = set()
    exact: set[str] = set()
    protected: set[str] = set()
    for entry in payload.get("entries", []):
        entry_gated = entry.get("review_status") in _REVIEW_GATED_ENTRY_STATUSES
        if entry_gated:
            folded.update(
                normalize_chamorro(term)
                for term in (entry.get("canonical_chamorro"), entry.get("recommended_teaching_term"))
                if term
            )
        else:
            protected.update(
                _exact_term_key(term)
                for term in (entry.get("canonical_chamorro"), entry.get("recommended_teaching_term"))
                if term
            )
        for variant in entry.get("variants", []) or []:
            term = variant.get("term")
            if not term:
                continue
            if entry_gated:
                folded.add(normalize_chamorro(term))
            elif variant.get("status") in _REVIEW_GATED_VARIANT_STATUSES:
                exact.add(_exact_term_key(term))
            elif variant.get("status") == "source_backed":
                protected.add(_exact_term_key(term))
        exact.update(_exact_term_key(item["term"]) for item in entry.get("needs_review_terms", []) or [] if item.get("term"))
    return frozenset(folded), frozenset(exact - protected)


def _review_gated_terms() -> frozenset[str]:
    """Normalized phrases of entries that are themselves held for review."""

    return _review_gate_tables()[0]


def _is_review_gated(term: str) -> bool:
    folded, exact = _review_gate_tables()
    return normalize_chamorro(term) in folded or _exact_term_key(term) in exact


# Today's word is one a family can use that day: these parts of the learning list and
# the dictionary, plus a few things around the house that have a recording.
_EVERYDAY_CANONICAL_TOPICS = {"greetings", "basics", "family", "food", "common_phrases"}
_EVERYDAY_DICTIONARY_TOPICS = ("greetings", "family", "food")
_EVERYDAY_HOME_WORDS = {"kuåttu", "bintåna", "alunan", "pusuelu", "kichåla", "ténidut"}


def _is_everyday(chamorro: str, canonical_entry: dict | None, everyday_headwords: set[str]) -> bool:
    """Whether a word belongs to family, food, home or greetings. The spelling has to be the taught one."""

    if canonical_entry:
        taught = {canonical_entry.get("canonical_chamorro"), canonical_entry.get("recommended_teaching_term")}
        spelled = {term.strip(" !?.").casefold() for term in taught if term}
        return (
            canonical_entry.get("id", "").split(".")[0] in _EVERYDAY_CANONICAL_TOPICS
            and chamorro.strip(" !?.").casefold() in spelled
        )
    return chamorro in everyday_headwords or chamorro in _EVERYDAY_HOME_WORDS


def _word_of_day_pools(words: list[dict]) -> tuple[list[dict], list[dict]]:
    """Partition daily words without dropping developing canonical entries."""

    preferred = [
        word
        for word in words
        if word["canonical_entry"]
        and word["canonical_entry"].get("review_status")
        in {"verified", "source_backed", "variant"}
        and word["canonical_entry"].get("confidence") in {"high", "medium"}
    ]
    broader = [word for word in words if word not in preferred]
    return preferred, broader


@lru_cache(maxsize=1)
def _canonical_trust_index() -> dict[str, dict]:
    """Index canonical terms and safe recorded variants for learner-facing trust metadata."""

    if not CANONICAL_VOCABULARY_PATH.exists():
        return {}
    payload = json.loads(CANONICAL_VOCABULARY_PATH.read_text(encoding="utf-8"))
    index: dict[str, dict] = {}
    for entry in payload.get("entries", []):
        terms = [entry.get("canonical_chamorro"), entry.get("recommended_teaching_term")]
        terms.extend(
            variant.get("term")
            for variant in entry.get("variants", [])
            if variant.get("status") == "source_backed"
        )
        for term in terms:
            if term:
                index.setdefault(normalize_chamorro(term), entry)
    return index


@lru_cache(maxsize=1)
def _taught_words() -> dict[str, set[str]]:
    """Chamorro words the lessons teach from published sources, by the English they teach.

    "Mother / mom" is two English words. They stay as typed: folding them would read *mango'* as "mango".
    """

    taught: dict[str, set[str]] = {}
    for entry in _canonical_trust_index().values():
        if entry.get("review_status") != "source_backed":
            continue
        for english in (entry.get("english") or "").split("/"):
            if english.strip():
                # "I buy", *Hu fåhan*: the dictionary lists the verb alone.
                taught.setdefault(_typed_english(english).removeprefix("i "), set()).update(
                    normalize_chamorro(term).removeprefix("hu ")
                    for term in (entry.get("canonical_chamorro"), entry.get("recommended_teaching_term")) if term
                )
    return taught


def _typed_english(text: str) -> str:
    return text.strip(" !?.").casefold()


def _canonical_trust(entry: dict) -> dict:
    """Convert a canonical vocabulary entry into learner-facing trust metadata."""

    review_status = entry.get("review_status", "needs_review")
    source_names = []
    for citation in entry.get("source_citations", []):
        source_name = citation.get("source")
        if source_name and source_name not in source_names:
            source_names.append(source_name)

    is_source_backed = review_status in {"verified", "source_backed", "variant"}
    trust = {
        "level": "source_backed" if is_source_backed else "developing",
        "label": "From a published source" if is_source_backed else "Not yet checked by a fluent speaker",
        "summary": (
            "This word matches an entry in the HåfaGPT vocabulary list, supported by named references."
            if is_source_backed
            else "This word is recorded in the HåfaGPT vocabulary list with a concern that still needs resolution."
        ),
        "sources": [{"name": name} for name in source_names[:3]]
        or [{"name": HAFAGPT_LIST_NAME}],
        "region": "Guåhan and CNMI source lineage",
        "orthography": "Entry-specific",
        # Canonical/source verification is not the same thing as an independent
        # educator or native-speaker review of the learner-facing material.
        "independentlyReviewed": False,
        "notes": [
            f"Vocabulary list confidence: {entry.get('confidence', 'unknown')}.",
            "The vocabulary list entry is source-verified; independent educator or native-speaker review has not been completed."
            if review_status == "verified"
            else "Independent educator or native-speaker review has not been completed.",
        ],
    }
    return trust


def normalize_chamorro(text: str) -> str:
    """
    Normalize Chamorro text for search by removing diacritics and special characters.
    
    Handles:
    - å → a (a with ring above)
    - ñ → n (n with tilde)
    - ' (glottal stop) → removed
    - á, é, í, ó, ú → a, e, i, o, u (acute accents)
    
    Examples:
    - "hånum" → "hanum"
    - "ma'åse'" → "maase"
    - "Si Yu'os Ma'åse'" → "si yuos maase"
    """
    if not text:
        return ""
    
    # Convert to lowercase first
    text = text.lower()
    
    # Replace specific Chamorro characters
    replacements = {
        'å': 'a',
        'ñ': 'n',
        "'": '',   # Glottal stop (apostrophe)
        "’": '',   # Right curly apostrophe
        "‘": '',   # Left curly apostrophe
        "‑": '-',  # Non-breaking hyphen to regular hyphen
    }
    
    for old, new in replacements.items():
        text = text.replace(old, new)
    
    # Use Unicode normalization to handle other diacritics (á, é, etc.)
    # NFD decomposes characters, then we remove combining marks
    normalized = unicodedata.normalize('NFD', text)
    # Remove combining diacritical marks (category 'Mn')
    text = ''.join(c for c in normalized if unicodedata.category(c) != 'Mn')
    
    return text


@lru_cache(maxsize=1)
def _search_reference_words() -> tuple[dict, ...]:
    """Expose the existing Chamoru.info snapshot for search, with its own IDs.

    Category practice and the daily-word pool keep their Revised snapshot scope.
    No new source text is downloaded or added to a RAG collection here.
    """
    path = API_ROOT / "dictionary_data" / "chamoru_info_dictionary.json"
    dictionary = json.loads(path.read_text(encoding="utf-8"))
    trust = {
        **DICTIONARY_TRUST,
        "summary": "This entry comes from the bundled Chamoru.info dictionary. Its source traditions and regional spellings vary.",
        "sources": [{"name": "Chamoru.info dictionary", "url": "http://www.chamoru.info/dictionary/"}],
        "region": "Guam",
        "orthography": "Mixed source lineage",
    }
    words = []
    for headword, definition in dictionary.items():
        corrected = corrected_reference_definition(headword)
        if corrected:
            definition = corrected["definition"]
        digest = hashlib.sha256(unicodedata.normalize("NFC", headword).strip().encode("utf-8")).hexdigest()
        words.append({
            "word_id": f"chamoru-info-word-v1-{digest}",
            "source_id": f"chamoru-info-v1:{headword}",
            "chamorro": headword,
            "part_of_speech": "",
            "definition": format_definition(definition),
            "examples": [],
            "trust": _corrected_trust(trust, corrected) if corrected else trust,
        })
    return tuple(words)


@lru_cache(maxsize=1)
def _reference_records_by_spelling() -> dict[str, list[dict]]:
    records: dict[str, list[dict]] = {}
    for entry in _search_reference_words():
        records.setdefault(_spelling_fold(entry["chamorro"]), []).append(entry)
    return records


@lru_cache(maxsize=1)
def _search_reference_ids() -> dict[str, dict]:
    return {word["word_id"]: word for word in _search_reference_words()}


def _corrected_trust(trust: dict, corrected: dict) -> dict:
    """Say where a corrected fact comes from, beside the dictionary it corrects."""

    return {
        **trust,
        "label": "Corrected from a named source",
        "summary": corrected["evidence_note"],
        "sources": [*corrected["evidence"], *trust["sources"]],
    }


def _add_meanings(entry: dict, senses: list[str], lost_sense: bool = False) -> None:
    """Attach the meanings beyond the first, and say when the source has still more."""

    headword = entry["chamorro"]
    other_meanings = [{"definition": sense} for sense in senses]
    supplied = supplied_meaning(headword)
    if supplied:
        # The snapshot kept a lesser meaning (nåna, "type of plant"). Lead with the
        # main one, credited to the source that gives it, and keep the other below.
        other_meanings.insert(0, {"definition": entry["definition"], "source": REVISED_DICTIONARY_NAME})
        source = supplied["source"]
        spelled = supplied["source_headword"]
        entry.update({
            "definition": supplied["definition"],
            "part_of_speech": "",
            "examples": [],
            "trust": {
                **DICTIONARY_TRUST,
                "label": "From a named source",
                "summary": (
                    f"The first meaning comes from the {source['name']}, which spells the word “{spelled}”. "
                    f"Other meanings come from the {REVISED_DICTIONARY_NAME}. "
                    "No fluent speaker has checked this entry for HåfaGPT."
                ),
                "sources": [source, *DICTIONARY_TRUST["sources"]],
                "region": "Guåhan and CNMI sources",
                "orthography": "Spelling varies by source",
            },
        })
    if other_meanings:
        entry["other_meanings"] = other_meanings
    doubt = source_doubt(headword)
    if doubt:
        entry["source_doubt"] = doubt
    if lost_sense or headword in incomplete_headwords():
        entry["more_meanings_url"] = source_page_url(headword)


_NOT_FOR_CARDS = re.compile(
    r"\((?:informal, )?(?:slang|vulgar)\)|men's language|\bsex(?:ual|ually)?\b|intercourse|\bpenis\b|vagina|orgasm|testicle|clitoris|genital",
    re.I,
)


def _all_meanings(entry: dict) -> str:
    """The meanings we hold, on one line, for a card or a quiz explanation.

    Slang and sexual senses stay on the word's own page, not in practice.
    """

    later = [item["definition"] for item in entry.get("other_meanings", [])]
    meanings = [entry["definition"], *(meaning for meaning in later if not _NOT_FOR_CARDS.search(meaning))]
    return "; also ".join(meaning.rstrip(".") for meaning in meanings if meaning)


_BETWEEN_MEANINGS = re.compile(r"[;,](?![^(]*\))")


def _primary_gloss(entry: dict) -> str:
    """The first short meaning, so a question or a choice stays readable."""

    first = _BETWEEN_MEANINGS.split(entry["definition"], maxsplit=1)[0]
    return re.split(r"(?<=[a-z]{3})\.\s", first, maxsplit=1)[0].strip().rstrip(".")


def _meanings(entry: dict) -> list[str]:
    """Each whole meaning we hold for the word."""

    later = (item["definition"] for item in entry.get("other_meanings", []))
    return [meaning for meaning in (entry["definition"], *later) if meaning]


def _word_kind(part_of_speech: str) -> str:
    """Noun, verb or adjective, or nothing when the source doesn't say."""

    label = part_of_speech.lower()
    if label.startswith(("n.", "name")):
        return "noun"
    return "verb" if label.startswith("v") else "adjective" if label.startswith("adj") else ""


class _Answers:
    """Every headword in both dictionaries, by what it can answer in a quiz."""

    def __init__(self, words: list[dict]):
        kinds: dict[str, set[str]] = {}
        for entry in words:
            kinds.setdefault(_spelling_fold(entry["chamorro"]), set()).add(_word_kind(entry["part_of_speech"]))
        self.by_meaning: dict[str, list[tuple[str, str]]] = {}
        self.by_listed_meaning: dict[str, list[tuple[str, str, bool]]] = {}
        self.by_number: dict[int, list[tuple[str, bool]]] = {}
        for entry in [*words, *_search_reference_words()]:
            headword = entry["chamorro"]
            # Chamoru.info rarely names the part of speech, so use the Revised one for the same word.
            known = {_word_kind(entry["part_of_speech"])} - {""} or kinds.get(_spelling_fold(headword), set())
            kind = next(iter(known)) if len(known) == 1 else ""
            for meaning in _meanings(entry):
                value = number_value(meaning)
                if value is not None:
                    self.by_number.setdefault(value, []).append((headword, is_native_number(meaning)))
                    continue
                self.by_meaning.setdefault(meaning_key(meaning), []).append((headword, kind))
                for place, listed in enumerate(listed_meanings(meaning)):
                    self.by_listed_meaning.setdefault(listed, []).append((headword, kind, place == 0 and "--" not in meaning))
        for headword, value in CHAMORRO_NUMBERS.items():
            self.by_number.setdefault(value, []).append((headword, False))
        self.by_letters: dict[str, set[str]] = {}
        for entry in [*words, *_search_reference_words()]:
            self.by_letters.setdefault(normalize_chamorro(entry["chamorro"]), set()).add(_exact_term_key(entry["chamorro"]))

    def prompt(self, word: dict) -> str:
        """The short meaning, or the whole one when the short one could ask for something else.

        "Sand" alone asks for unai, so pepa' is asked as "sand, use sandpaper on".
        """

        short, kind = _primary_gloss(word), _word_kind(word["part_of_speech"])
        if short in ASK_IN_FULL:
            return word["definition"].strip().rstrip(".")
        for listed in listed_meanings(short):
            for _, other, first in self.by_listed_meaning.get(listed, ()):
                if first and kind and other and other != kind:
                    return word["definition"].strip().rstrip(".")
        return short

    def judge(self, word: dict, asked: str) -> tuple[list[str], list[str]]:
        """The words that are right for the question, and the ones too close to call wrong."""

        value = number_value(asked)
        if value is not None:
            native = is_native_number(asked)
            right = [headword for headword, older in self.by_number[value] if older or not native]
            near = [headword for headword, _ in self.by_number[value]]
        else:
            kind = _word_kind(word["part_of_speech"])

            def fits(other: str) -> bool:
                return not kind or not other or kind == other

            keys = dict.fromkeys((meaning_key(asked), meaning_key(word["definition"])))
            whole = [found for key in keys for found in self.by_meaning.get(key, ())]
            right = [headword for headword, other in whole if fits(other)]
            near = [headword for headword, _ in whole] + [
                headword
                for listed in listed_meanings(asked)
                for headword, other, first in self.by_listed_meaning.get(listed, ())
                if first or fits(other)
            ]
        right = [word["chamorro"], *right]
        # The Guam and CNMI spellings (sogro, sogru) are one word, so either is right.
        spellings = {_spelling_fold(headword) for headword in right}
        right += [headword for headword in near if _spelling_fold(headword) in spellings]
        right = list(dict.fromkeys(map(_exact_term_key, right)))
        accepted = self._typed_forms(right)
        # Håga is daughter and håga' is blood: another word in the same letters is close, never right.
        same_letters = [other for headword in right for other in sorted(self.by_letters.get(normalize_chamorro(headword), ()))]
        close = [*self._typed_forms([_exact_term_key(headword) for headword in near]), *same_letters]
        return accepted, [form for form in dict.fromkeys(close) if form not in accepted]

    def _typed_forms(self, headwords: list[str]) -> list[str]:
        """Each word as written, and without its marks unless that spells another word (kuñåo, kunao)."""

        plain = [form for form in map(normalize_chamorro, headwords) if form not in self.by_letters.get(form, ())]
        return list(dict.fromkeys([*headwords, *plain]))


def _is_flashcard_word(entry: dict) -> bool:
    """A meaning that fits a card: "one" is short enough, a taxonomic note is not a meaning."""

    definition = entry["definition"]
    return 3 <= len(definition) < 200 and not definition.lower().startswith(("type of", "see "))


def _is_quiz_word(entry: dict) -> bool:
    """A single word with a meaning short enough to ask about."""

    definition = entry["definition"]
    return (
        len(entry["chamorro"]) <= 20
        and 3 <= len(definition) <= 100
        and not definition.lower().startswith(("type of", "see "))
        and " " not in entry["chamorro"][:10]
    )


def _is_partial(entry: dict) -> bool:
    """True when what we show may leave out the word's main meaning."""

    headword = entry["chamorro"]
    return headword in incomplete_headwords() and supplied_meaning(headword) is None


def _is_teachable(entry: dict) -> bool:
    """Practice uses only words whose main meaning is whole and not doubted by its source."""

    return bool(entry["definition"]) and not _is_partial(entry) and "source_doubt" not in entry


@lru_cache(maxsize=1)
def _partial_headword_keys() -> frozenset[str]:
    """Folded spellings of headwords that must not be taught, for lists that are not keyed by record."""

    partial = {headword for headword in incomplete_headwords() if supplied_meaning(headword) is None}
    return frozenset(_spelling_fold(headword) for headword in partial | set(repairs()["doubts"]))


def _spelling_fold(term: str) -> str:
    """Fold the Guam/CNMI vowel spellings (hånom, hånum) but keep å and the glottal stop."""

    return _exact_term_key(term).replace("u", "o").replace("i", "e")


def get_spelling_variants(text: str) -> list[str]:
    """
    Generate common Chamorro spelling variants for fuzzy matching.
    
    In Chamorro, there are common spelling variations:
    - o/u are often interchangeable (hanom/hanum)
    - e/i can be interchangeable in some words
    
    This helps users find words even with alternate spellings.
    """
    normalized = normalize_chamorro(text)
    variants = [normalized]
    
    # Generate o/u variants
    if 'o' in normalized:
        variants.append(normalized.replace('o', 'u'))
    if 'u' in normalized:
        variants.append(normalized.replace('u', 'o'))
    
    # For words with multiple o/u, generate combinations
    # e.g., "chocho" -> "chucho", "chochu", "chuchu"
    if normalized.count('o') + normalized.count('u') > 1:
        # Simple approach: swap all o<->u
        swapped = normalized.replace('o', 'X').replace('u', 'o').replace('X', 'u')
        if swapped not in variants:
            variants.append(swapped)
    
    return variants

# Category mappings - map words to categories based on patterns/keywords
CATEGORY_DEFINITIONS = {
    "greetings": {
        "title": "Greetings & Basics",
        "icon": "👋",
        "description": "Essential greetings and polite expressions",
        "keywords": ["hello", "goodbye", "thank", "please", "excuse", "sorry", "welcome", "greet", "morning", "afternoon", "evening", "night"]
    },
    "family": {
        "title": "Family",
        "icon": "👨‍👩‍👧",
        "description": "Family members and relationships",
        "keywords": ["mother", "father", "brother", "sister", "son", "daughter", "child", "parent", "grandmother", "grandfather", "uncle", "aunt", "cousin", "spouse", "husband", "wife", "family", "sibling", "baby", "elder"]
    },
    "numbers": {
        "title": "Numbers",
        "icon": "🔢",
        "description": "Count from 1 to 100 and beyond",
        "keywords": ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty", "hundred", "thousand", "first", "second", "third", "number", "count"]
    },
    "colors": {
        "title": "Colors",
        "icon": "🎨",
        "description": "Learn color words in Chamorro",
        "keywords": ["red", "blue", "green", "yellow", "white", "black", "orange", "pink", "purple", "brown", "gray", "color"]
    },
    "food": {
        "title": "Food & Drink",
        "icon": "🍲",
        "description": "Food, drinks, and cooking terms",
        "keywords": ["food", "eat", "drink", "water", "rice", "fish", "meat", "chicken", "pork", "beef", "vegetable", "fruit", "coconut", "banana", "cook", "soup", "bread", "milk", "coffee", "hungry", "thirsty"]
    },
    "animals": {
        "title": "Animals",
        "icon": "🐕",
        "description": "Common animals and creatures",
        "keywords": ["dog", "cat", "bird", "fish", "pig", "chicken", "cow", "horse", "buffalo", "crab", "turtle", "lizard", "gecko", "animal", "insect"]
    },
    "body": {
        "title": "Body Parts",
        "icon": "🖐️",
        "description": "Parts of the human body",
        "keywords": ["head", "eye", "ear", "nose", "mouth", "hand", "arm", "leg", "foot", "stomach", "hair", "tooth", "finger", "body"]
    },
    "nature": {
        "title": "Nature & Weather",
        "icon": "🌴",
        "description": "Nature, weather, and environment",
        "keywords": ["sun", "moon", "star", "rain", "wind", "ocean", "sea", "land", "tree", "flower", "sky", "cloud", "storm", "typhoon", "weather", "hot", "cold", "mountain", "river", "beach"]
    },
    "places": {
        "title": "Places & Home",
        "icon": "🏠",
        "description": "Locations, buildings, and home",
        "keywords": ["house", "home", "school", "church", "store", "village", "road", "street", "room", "door", "window", "table", "chair", "bed", "kitchen", "bathroom"]
    },
    "time": {
        "title": "Time & Days",
        "icon": "📅",
        "description": "Days, months, and time expressions",
        "keywords": ["today", "tomorrow", "yesterday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "week", "month", "year", "day", "night", "morning", "afternoon", "hour", "minute", "time"]
    },
    "verbs": {
        "title": "Common Verbs",
        "icon": "🏃",
        "description": "Action words and doing words",
        "keywords": ["go", "come", "see", "hear", "eat", "drink", "sleep", "walk", "run", "speak", "say", "tell", "know", "understand", "want", "need", "like", "love", "make", "do", "give", "take", "buy", "sell"]
    },
    "phrases": {
        "title": "Useful Phrases",
        "icon": "💬",
        "description": "Common expressions for daily life",
        "keywords": ["yes", "no", "maybe", "where", "what", "when", "why", "how", "who", "can", "cannot", "problem", "help", "understand"]
    }
}


def _whole_words(terms: str) -> str:
    return "(?:" + "|".join(re.escape(term.strip()) for term in terms.split(",")) + r")(?:e?s)?(?![\w'-])"


def _leading(terms: str, extra: str = "") -> re.Pattern:
    """Match a meaning that opens with one of these words, or with "type of <word>"."""

    kind = r"(?:(?:a |any )?types? of (?:[\w-]+ ){0,2}?)?"
    return re.compile(f"{kind}{_whole_words(terms)}" + (f"|{extra}" if extra else ""))


def _category_sort_key(category_id: str, word: dict) -> tuple:
    """Numbers run one, two, three; every other list is alphabetical."""

    headword = word["chamorro"].lower()
    if category_id != "numbers":
        return (0, 0, headword)
    value = number_value(word["definition"])
    # The everyday (Spanish-derived) numbers come first, then the older Chamorro ones.
    older = is_native_number(word["definition"])
    # Counting starts at one; zero follows the numbers it is not counted with.
    return (1 if older else 0, value or 10**12, headword)


# (what a meaning must open with, what rules it out)
_CATEGORY_RULES: dict[str, tuple[re.Pattern, re.Pattern | None]] = {
    "greetings": (
        re.compile(r"(?:hello|hi|goodbye|good-bye|farewell|thank you|thanks|please|excuse me|sorry|welcome|"
                   r"good (?:morning|afternoon|evening|night|day)|greetings?)(?![\w'-])"),
        None,
    ),
    "family": (
        re.compile(_whole_words(
            "mother, father, brother, sister, son, daughter, parent, grandmother, grandfather, grandparent, "
            "grandchild, grandson, granddaughter, uncle, aunt, cousin, spouse, husband, wife, sibling, family, relative, "
            "ancestor, descendant, nephew, niece, stepmother, stepfather, stepchild, child, children, baby, infant, "
            "godmother, godfather, godchild, brother-in-law, sister-in-law, mother-in-law, father-in-law, "
            "son-in-law, daughter-in-law")),
        re.compile(r"\b(?:superior|name|nickname|crib|sitter|tooth|teeth|talk|tree|plan|bottle|carriage|abuse|"
                   r"planning|birth|clothes|buggy|powder|mullet|christ|lord|god|church|catholic|nun|priest|order|jesus|"
                   r"rosary|walker|cradle|procreate)\b"),
    ),
    "colors": (
        re.compile(r"(?:(?:red|blue|green|yellow|white|black|orange|pink|purple|brown|gr[ae]y)"
                   r"(?:ish)?(?: \(?color\)?)?(?=$|[,;(])|(?:blue|purpl|green|whit|yellow|black)i?e?ish\b)"),
        re.compile(r"\b(?:race|person|people|skin|eye|fruit|plant|dressed)\b"),
    ),
    "food": (
        _leading("food, rice, coconut, banana, meat, beef, pork, vegetable, fruit, soup, broth, bread, milk, coffee, tea, "
                 "beverage, meal, dessert, candy, cake, sauce, salt, sugar, butter, egg, taro, yam, sweet potato, "
                 "potato, mango, papaya, guava, lemon, pancake, noodle, flour, cheese, breakfast, lunch, dinner, supper",
                 r"(?:cooked|fried|red|roasted?|boiled|barbecued?|green|young|sour|salted) "
                 r"(?:rice|meat|fish|banana|chicken|pork|egg|coconut|corn)\b"),
        re.compile(r"\b(?:tree|frond|lea(?:f|ves)|husk|shell|container|grater|plate|tray|eggplant|bush|vine|weed|crab|shoot|"
                   r"tear|torch|broom|core|fiber|poison\w*|time|bowl|pot|pan|box|bag|room|cup|dish towel|fish trap|shaped|"
                   r"disease|dispenser|shaker|beater|spoon|knife|poacher|scraper|plantation|field|store|eating|eggs? of|lice|"
                   r"cloth|dreg|dregs|sheath|bud|trough|husker|seedling|streak|spray|sac|mill|hatch|not edible|without any)\b"),
    ),
    "animals": (
        _leading("dog, cat, bird, pig, chicken, hen, rooster, cow, bull, horse, buffalo, carabao, crab, turtle, lizard, gecko, "
                 "fish, goat, deer, rat, mouse, snake, frog, toad, insect, bee, ant, spider, butterfly, eel, shark, "
                 "octopus, squid, shrimp, lobster, monkey, sheep, duck, dove, crow, bat, fruit bat, mosquito, "
                 "cockroach, centipede, scorpion, fly, snail, whale, dolphin, iguana, wasp, termite, animal"),
        re.compile(r"\b(?:pox|pen|trap|line|pole|net|spear|spearing|scale|gill|egg|eggs|nest|coop|hook|bait|bite|vendor|food|"
                   r"feed|tattoo|manure|droppings|meat|catcher|fin|sound|paddle|fishing|constellation|swatter|"
                   r"house|call|whip|race|rider|cart|away|ball|constantly|out|over|back|up|trousers|move|poison|hunting|"
                   r"sanctuary|hive|doughnut|nets|repellent|coil|stinger|shell|mango)\b"),
    ),
    "body": (
        re.compile(_whole_words(
            "head, eye, eyeball, eyebrow, eyelash, eyelid, ear, nose, mouth, tongue, lip, tooth, teeth, hand, arm, leg, foot, feet, "
            "finger, toe, fingernail, toenail, hair, face, neck, throat, shoulder, chest, breast, stomach, belly, abdomen, knee, kneecap, elbow, "
            "wrist, ankle, skin, bone, blood, heart, brain, waist, hip, thigh, calf, heel, armpit, chin, cheek, forehead, "
            "jaw, rib, liver, lung, kidney, spine, backbone, navel, palm, skull, muscle, vein")
            + r"|(?:back|upper|lower|front|inner) (?:part )?of (?:the )?(?:body|head|neck|leg|arm|foot|hand)\b"),
        re.compile(r"\b(?:grenade|over|fan|cover|feed|feed\w*|lotion|pin|net|clip|ache|attack|disease|fungus|rash|band|to face|face down|"
                   r"withstand|canoe|corn|ship|boat|chief|boss|leader|money|made|bag|bags|cut|cuts|style|tree|plant|wash|dye|"
                   r"tonic|spray|brush|comb|drum|poison\w*|pressure|clot|beat|vessel type|office|school|house|line|start|"
                   r"bandana|rest|wood|print|of (?:a )?(?:pig|cow|fish|animal|bird|bullet|spear|table)|umbrella|harmonica|sunday|drawers|"
                   r"measurement|inches|needle|mask|one another|tool|nudge|illness|shoe|direction|shape|coconut|cow)\b"),
    ),
    "nature": (
        _leading("sun, moon, star, rain, rainbow, wind, breeze, air, ocean, sea, reef, lagoon, island, land, soil, dirt, mud, sand, stone, rock, "
                 "tree, flower, plant, grass, vine, weed, bush, shrub, leaf, forest, jungle, sky, cloud, storm, typhoon, tide, wave, "
                 "weather, thunder, lightning, earthquake, mountain, hill, cliff, cave, valley, river, stream, spring, "
                 "lake, waterfall, beach, shore, seashore, coast, seaweed, coral, coral reef, shell, seashell, moonlight, sunlight, sunrise, sunset, "
                 "sunshine, fog, dew, shade, smoke, fire"),
        re.compile(r"\b(?:arm|hat|music|language|title|owner|mine|for sale|crab|fish|bird|fighter|conditioner|station|baby|"
                   r"seasoning|bullet|instrument|breaker|person|farmer|cutter|money|star (?:apple)|snail|truck|metal|"
                   r"(?:sun|wind)(?:burn|stroke|mill)|out|into|away|up|signal|extinguisher|gun|bouquet|"
                   r"prints|clock|raid|gutter)\b"),
    ),
    "places": (
        _leading("village, house, home, school, church, chapel, store, market, road, street, highway, path, trail, bridge, room, bedroom, "
                 "bathroom, kitchen, living room, dining room, door, doorway, window, table, chair, bench, bed, cot, stairs, stairway, roof, floor, wall, ceiling, "
                 "hospital, clinic, library, office, bank, airport, harbor, port, seaport, cemetery, graveyard, farm, ranch, city, town, country, "
                 "building, restaurant, bakery, jail, prison, court, courthouse, hotel, theater, park, plaza, fence, yard, garden, "
                 "shower, toilet, closet, cabinet, furniture, warehouse, academy, convent, post office, shelf, porch",
                 r"(?:capital of|the capital of) "),
        re.compile(r"\b(?:arrest|sale|hopping|keeper|lizard|gecko|spider|mate|maker|sick|sickness|fly|flies|wine|court (?:a|some)|"
                   r"tennis|made|cricket|warming|guest|ruler|sport|money|test|hall monitor|bully|leader|chief|tile|fence post|paper|cover|knife|whales|lawsuit|"
                   r"measurement|stud|frame|vehicle)\b"),
    ),
    "time": (
        _leading("today, tomorrow, yesterday, monday, tuesday, wednesday, thursday, friday, saturday, sunday, january, "
                 "february, march, april, may, june, july, august, september, october, november, december, day, day after tomorrow, day before yesterday, "
                 "week, month, year, night, morning, afternoon, evening, noon, midnight, dawn, daybreak, dusk, sunset, hour, minute, second, "
                 "time, date, century, season, now, later, tonight, early morning, last night, last week, last year, next week, next year, "
                 "sometimes, always, never, christmas, christmas eve, new year, easter, holiday",
                 r"(?:new year's|good friday|all souls'? day|holy week)\b"),
        re.compile(r"\b(?:glory|jasmine|blindness|fishing|labor|hand|person|worker|may (?:he|it|be)|second hand|"
                   r"dream|blooming|march (?:in|along)|sickness|gown|breast|parade|walk|letter|open|ask|now that|now if|therefore|mass|"
                   r"meal|snack|bell|motion|fish|(?:january|may) \d)\b|^may(?! \(|$)|^march,"),
    ),
    "verbs": (
        re.compile(_whole_words(
            "go, come, see, look, look at, hear, listen, listen to, eat, drink, sleep, wake up, walk, run, speak, talk, say, tell, know, "
            "understand, want, need, like, love, make, do, give, take, buy, sell, help, ask, answer, read, write, sing, dance, "
            "play, work, study, learn, teach, sit, stand, stand up, sit down, open, close, cook, clean, wash, bring, carry, put, "
            "get, find, look for, wait, wait for, stop, begin, start, finish, cry, laugh, smile, swim, jump, throw, catch, cut, pull, push, "
            "bathe, rest, return, arrive, leave, live, die, think, believe, remember, forget, call, pay, visit, kiss, hug, count")
            + r"(?=$|[,;(]| \()"),
        None,
    ),
    "phrases": (
        re.compile(r"(?:yes|no|maybe|perhaps|where|what|when|why|how|who|cannot|can not|help|thank you|you're welcome|"
                   r"you are welcome|i understand|i don't understand|i do not understand|excuse me|please|sorry)"
                   r"(?:\? ?\([\w ,-]+\))?\.?(?=$|[,;?])"),
        None,
    ),
}


class _SearchForms(NamedTuple):
    """What search compares for one entry."""

    entry: dict
    headword: str
    plain_headword: str
    definition: str
    later_meanings: str
    glosses: dict[str, int]
    later_glosses: frozenset[str]


def _search_forms(entry: dict) -> _SearchForms:
    later = [meaning["definition"] for meaning in entry.get("other_meanings", [])]
    glosses: dict[str, int] = {}
    for gloss, rank in definition_gloss_segments(entry["definition"]):
        glosses[gloss] = min(rank, glosses.get(gloss, rank))
    return _SearchForms(
        entry,
        entry["chamorro"].lower(),
        normalize_chamorro(entry["chamorro"]),
        entry["definition"].lower(),
        " ; ".join(later).lower(),
        glosses,
        frozenset(gloss for meaning in later for gloss, _rank in definition_gloss_segments(meaning)),
    )


class DictionaryUnavailable(RuntimeError):
    """The dictionary files could not be read. The next request tries again."""


class DictionaryService:
    """Service for loading and querying Chamorro dictionary data."""
    
    _instance = None
    _loading = threading.RLock()
    _dictionary: dict = {}
    _word_list: list = []
    _words_by_id: dict = {}
    _words_by_headword: dict = {}
    _answers_index: _Answers | None = None
    _search_entries: list[_SearchForms] | None = None
    _records_by_spelling: dict = {}
    _categories_cache: dict = {}
    
    def __new__(cls):
        # Startup loads the dictionary in a thread. A request that comes in meanwhile waits for all of it.
        # A failed load raises before the service is kept, so the next request tries again.
        with cls._loading:
            if cls._instance is None:
                instance = super().__new__(cls)
                instance._load_dictionary()
                cls._instance = instance
        return cls._instance
    
    def _load_dictionary(self):
        """Load the dictionary JSON file into memory."""
        dict_path = Path(__file__).parent.parent / "dictionary_data" / "revised_and_updated_chamorro_dictionary.json"
        
        try:
            with open(dict_path, 'r', encoding='utf-8') as f:
                dictionary = json.load(f)
            _search_reference_words()
            
            # Validate and build the searchable state before exposing any of it.
            word_list = []
            words_by_id = {}
            words_by_headword = {}
            for source_index, (raw_word, data) in enumerate(dictionary.items()):
                # The ID stays tied to the snapshot's own key, so saved cards and links survive.
                word_id = dictionary_word_id(raw_word)
                word = display_headword(raw_word)
                if isinstance(data, dict):
                    examples, unpaired = self._parse_examples(data.get("Other", []), word)
                    entry = {
                        "word_id": word_id,
                        "source_id": f"revised-dictionary-v1:{source_index}",
                        "chamorro": word,
                        "part_of_speech": part_of_speech(data),
                        "definition": repaired_definition(raw_word, data),
                        "examples": examples,
                        "unpaired_examples": unpaired,
                        "trust": DICTIONARY_TRUST,
                    }
                else:
                    # Simple string definition
                    entry = {
                        "word_id": word_id,
                        "source_id": f"revised-dictionary-v1:{source_index}",
                        "chamorro": word,
                        "part_of_speech": "",
                        "definition": one_line(data),
                        "examples": [],
                        "trust": DICTIONARY_TRUST,
                    }
                corrected = definition_evidence(word)
                if corrected:
                    entry["trust"] = _corrected_trust(DICTIONARY_TRUST, corrected)
                _add_meanings(entry, later_senses(raw_word, data), has_lost_sense(raw_word, data))
                existing_entry = words_by_id.get(word_id)
                if existing_entry is not None:
                    raise ValueError(
                        "Dictionary word identity collision between "
                        f"'{existing_entry['chamorro']}' and '{word}'"
                    )
                word_list.append(entry)
                words_by_id[word_id] = entry
                headword_key = unicodedata.normalize("NFC", word).strip()
                first_entry = words_by_headword.setdefault(headword_key, entry)
                if first_entry is not entry:
                    # Two records share a headword once an editor's note is stripped
                    # (påsu). Each shows the other's meaning instead of hiding it.
                    first_meaning = first_entry["definition"]
                    first_entry.setdefault("other_meanings", []).append({"definition": entry["definition"]})
                    entry.setdefault("other_meanings", []).append({"definition": first_meaning})

            self._dictionary = dictionary
            self._word_list = word_list
            self._words_by_id = words_by_id
            self._words_by_headword = words_by_headword
            self._answers_index = None
            self._search_entries = None
            self._records_by_spelling = {}
            for entry in word_list:
                self._records_by_spelling.setdefault(_spelling_fold(entry["chamorro"]), []).append(entry)
            self._categories_cache = {}
            
            # Pre-categorize words
            self._build_category_cache()
            
            logger.info(f"✅ Dictionary loaded: {len(self._word_list)} words")
            
        except Exception as error:
            # An empty dictionary would answer "nothing found" to everyone until a restart.
            logger.error(f"Failed to load dictionary: {error_label(error)}")
            raise DictionaryUnavailable("The dictionary could not be read") from error
    
    @staticmethod
    def _parse_examples(other_data: list, headword: str = "") -> tuple[list[dict], list[str]]:
        """Pair only the snapshot's delimited alternating example blocks.

        The leading empty field is a delimiter, not a Chamorro sentence. Other
        layouts contain sense numbers, taxonomy, or flattened multi-sentence
        strings. Preserve those as unpaired source text rather than guessing.
        """
        if not isinstance(other_data, list) or not all(isinstance(item, str) for item in other_data):
            return [], []
        fields = [item.strip() for item in other_data]
        while fields and not fields[-1]:
            fields.pop()
        if not fields:
            return [], []
        if fields[0]:
            return [], [item for item in fields if item]
        fields = fields[1:]
        metadata = re.compile(r"^(?:Syn|Variant|See|Cf|Alt|From|Ant|Note|Pl|Sg)\s*:", re.I)
        for index, field in enumerate(fields):
            if metadata.match(field):
                fields = fields[:index]
                break
        examples, unpaired = [], []
        for index in range(0, len(fields), 2):
            pair = fields[index:index + 2]
            # Three or more spaces mark collapsed fields in this extraction
            # (e.g. chinikulåti na kulót); do not split or relabel their text.
            if (len(pair) < 2 or not all(pair)
                    or not supported_example_pair(pair[0], pair[1], headword)
                    or any(re.search(r"\S\s{3,}\S|\n|\b(?:Syn|Variant|See|From):|^\d+\)|Information\s+forthcoming|Please\s+check\s+later|^Family\b", field, re.I)
                           for field in pair)):
                # Never resume after uncertainty: a collapsed/missing field
                # may have changed the parity of every remaining field.
                unpaired.extend(item for item in fields[index:] if item)
                break
            chamorro, english = pair
            examples.append({"chamorro": chamorro, "english": english})
        return examples[:3], unpaired

    def _extract_examples(self, other_data: list, headword: str = "") -> list:
        return self._parse_examples(other_data, headword)[0]

    def _build_category_cache(self):
        """Pre-categorize words into categories based on definitions."""
        self._categories_cache = {cat_id: [] for cat_id in CATEGORY_DEFINITIONS.keys()}
        
        for entry in self._word_list:
            # Category lists feed flashcards, quizzes, and games. A word whose main
            # meaning may be missing stays in search, where its page can say so.
            if not _is_teachable(entry):
                continue
            definition_lower = entry["definition"].lower()
            part_of_speech = entry.get("part_of_speech", "").lower()
            
            for cat_id, cat_info in CATEGORY_DEFINITIONS.items():
                if self._matches_category(definition_lower, part_of_speech, cat_id, cat_info["keywords"]):
                    self._categories_cache[cat_id].append(entry)
                    break  # Only add to first matching category
        
        # Log category counts
        for cat_id, words in self._categories_cache.items():
            logger.info(f"  Category '{cat_id}': {len(words)} words")
    
    def _matches_category(self, definition: str, part_of_speech: str, category_id: str, keywords: list) -> bool:
        """Whether a meaning is about the category, judged by whole words.

        A category word has to name the thing ("fish", "type of bird: ..."). It is
        not enough for the letters to appear ("Antichrist" holds "ant") or for the
        thing to be mentioned ("chicken pox", "back up, reverse").
        """

        definition = " ".join(definition.lower().split())
        if category_id == "numbers":
            return number_value(definition) is not None
        rule = _CATEGORY_RULES.get(category_id)
        if rule is None:
            return False
        if category_id == "verbs":
            return part_of_speech.strip(".") in {"vt", "vi", "v"} and bool(rule[0].match(definition))
        include, exclude = rule
        return bool(include.match(definition)) and not (exclude and exclude.search(definition))
    
    def get_categories(self) -> list:
        """Get list of all vocabulary categories with word counts."""
        categories = []
        for cat_id, cat_info in CATEGORY_DEFINITIONS.items():
            words = self._categories_cache.get(cat_id, [])
            word_count = len(words)
            categories.append({
                "id": cat_id,
                "title": cat_info["title"],
                "icon": cat_info["icon"],
                "description": cat_info["description"],
                "word_count": word_count,
                "flashcard_count": sum(map(_is_flashcard_word, words)),
                "quiz_count": sum(map(_is_quiz_word, words)),
            })
        return categories
    
    def get_category_words(self, category_id: str, limit: int = 100, offset: int = 0, query: str = "") -> dict:
        """Get words in a specific category."""
        if category_id not in self._categories_cache:
            return {"words": [], "total": 0, "category": None}
        
        cat_info = CATEGORY_DEFINITIONS.get(category_id, {})
        words = self._categories_cache[category_id]
        
        # Search the entire category before pagination, including diacritic variants.
        normalized_query = normalize_chamorro(query.strip())
        matching_words = [word for word in words if not normalized_query or
                          normalized_query in normalize_chamorro(word["chamorro"]) or
                          normalized_query in normalize_chamorro(word["definition"])]
        sorted_words = sorted(matching_words, key=lambda word: _category_sort_key(category_id, word))
        
        return {
            "words": sorted_words[offset:offset + limit],
            "total": len(sorted_words),
            "category_total": len(words),
            "category": {
                "id": category_id,
                "title": cat_info.get("title", ""),
                "icon": cat_info.get("icon", ""),
                "description": cat_info.get("description", "")
            }
        }
    
    @property
    def _search_index(self) -> list[_SearchForms]:
        """Every entry with the forms search compares, worked out once however many searches ask first."""

        with self._loading:
            if self._search_entries is None:
                self._search_entries = [_search_forms(entry) for entry in [*self._word_list, *_search_reference_words()]]
            return self._search_entries

    def warm_search(self) -> None:
        """Build the search index ahead of the first search. The API does this as it starts."""

        self._search_index

    def search(self, query: str, limit: int = 50) -> list:
        """
        Search for words matching the query in Chamorro or English.
        
        Supports:
        - Diacritic-insensitive search: "hanum" finds "hånum"
        - Spelling variant search: "hanom" finds "hånum" (o/u variants)
        - "maase" will find "ma'åse'"
        - English search: "water" finds Chamorro words meaning "water"
        
        Priority system ensures best matches appear first:
        - Below 0: the query is an English word the lessons teach ("no"), so words that mean it lead
        - Priority 0-1: Exact Chamorro matches
        - Priority 1.6-1.8: Complete English glosses
        - Priority 2.5: English definition starts with a whole query word
        - Priority 3-4: Chamorro starts-with/contains
        - Priority 5: English as complete word (e.g., "water" in "fresh water")
        - Priority 6+: Partial matches
        """
        if not query or len(query) < 2:
            return []
        
        query_lower = query.lower().strip()
        query_normalized = normalize_chamorro(query_lower)
        query_variants = get_spelling_variants(query_lower)  # e.g., ["hanom", "hanum"]
        results = []
        
        starts_with_query = re.compile(rf"{re.escape(query_lower)}\b")
        whole_word = re.compile(rf"\b{re.escape(query_lower)}\b")
        
        # Search through all words
        for entry, chamorro_lower, chamorro_normalized, definition_lower, later_lower, glosses, other_glosses in self._search_index:
            # Priority 0: Exact Chamorro match (with diacritics)
            if query_lower == chamorro_lower:
                results.append((0, entry))
                continue
            
            # Priority 1: Exact Chamorro match (normalized/without diacritics)
            if query_normalized == chamorro_normalized:
                results.append((1, entry))
                continue
            
            # Priority 1.5: Exact match with spelling variant (o/u swap)
            if chamorro_normalized in query_variants:
                results.append((1, entry))
                continue
            
            # Complete glosses outrank a longer definition that merely begins
            # with the query ("tree" versus "tree fern"). Use the same conservative
            # segments as deterministic tutor lookup, including semicolon senses.
            if query_normalized in glosses:
                results.append((1.5 + glosses[query_normalized] / 10, entry))
                continue

            if starts_with_query.match(definition_lower):
                results.append((2.5, entry))
                continue

            # A later meaning that is exactly the query ("sky" for airi, "air, wind")
            if query_normalized in other_glosses:
                results.append((2.6, entry))
                continue

            # Priority 3: Chamorro starts with (with diacritics)
            if chamorro_lower.startswith(query_lower):
                results.append((3, entry))
                continue
            
            # Priority 4: Chamorro starts with (normalized)
            if chamorro_normalized.startswith(query_normalized):
                results.append((4, entry))
                continue
            
            # Priority 4.5: Starts with spelling variant
            if any(chamorro_normalized.startswith(v) for v in query_variants):
                results.append((4, entry))
                continue
            
            # Priority 5: English definition contains query as a complete word
            # Use word boundary check to avoid matching "water" in "underwater"
            if query_lower in definition_lower and whole_word.search(definition_lower):
                results.append((5, entry))
                continue
            if later_lower and query_lower in later_lower and whole_word.search(later_lower):
                results.append((5.5, entry))
                continue
            
            # Priority 6: Chamorro contains (with diacritics)
            if query_lower in chamorro_lower:
                results.append((6, entry))
                continue
            
            # Priority 7: Chamorro contains (normalized)
            if query_normalized in chamorro_normalized:
                results.append((7, entry))
                continue
            
            # Priority 7.5: Contains spelling variant
            if any(v in chamorro_normalized for v in query_variants):
                results.append((7, entry))
                continue
            
            # Priority 8: English definition contains query (partial match)
            if query_lower in definition_lower:
                results.append((8, entry))
            elif query_lower in later_lower:
                results.append((8.5, entry))
        
        taught = _taught_words().get(_typed_english(query))
        if taught:
            # "no" is also a Chamorro word. Someone typing an everyday English word wants its Chamorro first.
            def lead(rank: float, entry: dict) -> float:
                begins = bool(starts_with_query.match(entry["definition"].lower()))
                # Only a whole meaning counts, so a bird that is "white-throated" does not lead for "white".
                means = begins or 1 < rank < 3 or query_lower in entry["definition"].lower().split(" / ")
                if means and normalize_chamorro(entry["chamorro"]) in taught:
                    return rank / 10 - (4 if begins else 3)
                return rank - 3 if 1.5 <= rank < 2.5 else rank

            results = [(lead(rank, entry), entry) for rank, entry in results]

        # Sort by priority, then alphabetically
        results.sort(key=lambda x: (x[0], len(x[1]["chamorro"]), x[1]["chamorro"].lower()))
        
        unique = {}
        for _rank, entry in results:
            unique.setdefault(entry["chamorro"].casefold(), entry)
        return list(unique.values())[:limit]
    
    def get_word(self, word: str) -> Optional[dict]:
        """
        Get detailed information for a specific word.
        
        Supports diacritic-insensitive lookup:
        - "hanom" will find "hånum"
        """
        # Try exact match first while preserving the record's stable identity
        # and legacy source provenance.
        exact_word = unicodedata.normalize("NFC", word).strip()
        exact_entry = self._words_by_headword.get(exact_word)
        if exact_entry:
            return dict(exact_entry)
        
        for reference_word in _search_reference_words():
            if reference_word["chamorro"].casefold() == exact_word.casefold():
                return dict(reference_word)

        # Try case-insensitive match
        word_lower = word.lower()
        for entry in self._word_list:
            if entry["chamorro"].lower() == word_lower:
                return dict(entry)
        
        # Try normalized match (diacritic-insensitive)
        word_normalized = normalize_chamorro(word)
        for entry in self._word_list:
            if normalize_chamorro(entry["chamorro"]) == word_normalized:
                return dict(entry)
        
        # Try spelling variants (o/u swaps, etc.)
        for variant in get_spelling_variants(word):
            for entry in self._word_list:
                if normalize_chamorro(entry["chamorro"]) == variant:
                    return dict(entry)
        
        return None

    def get_word_by_id(self, word_id: str) -> Optional[dict]:
        """Return the one exact dictionary record addressed by a stable word ID."""

        if len(word_id) > 100:
            return None
        entry = self._words_by_id.get(word_id) or _search_reference_ids().get(word_id)
        return dict(entry) if entry else None
    
    def get_word_with_morphology(self, word: str) -> dict:
        """
        Enhanced word lookup that uses Chamorro morphology to find root words.
        
        Returns a dict with:
        - found: bool - whether any definition was found
        - word: str - the original word
        - definition: dict or None - the dictionary entry if found
        - root_word: str or None - the root word if different from original
        - morphology_note: str or None - explanation of the word form
        - suggestions: list - other possible lookups to try
        """
        from .chamorro_morphology import normalize_for_lookup, get_root_candidates
        
        result = {
            "found": False,
            "word": word,
            "definition": None,
            "root_word": None,
            "morphology_note": None,
            "suggestions": []
        }
        
        # Try direct lookup first
        direct_result = self.get_word(word)
        if direct_result:
            result["found"] = True
            result["definition"] = direct_result
            return result
        
        # Try morphological variants
        lookup_variants = normalize_for_lookup(word)
        for variant in lookup_variants:
            if variant == word:
                continue
            variant_result = self.get_word(variant)
            if variant_result:
                result["found"] = True
                result["definition"] = variant_result
                result["root_word"] = variant
                break
        
        # Get morphology explanation
        candidates = get_root_candidates(word)
        if candidates:
            # Use the first candidate's explanation
            root, explanation = candidates[0]
            result["morphology_note"] = explanation
            
            # If we found a definition via variant, update the note
            if result["found"] and result["root_word"]:
                result["morphology_note"] = f"'{word}' is a form of '{result['root_word']}'"
            
            # Add suggestions for words we didn't find
            if not result["found"]:
                for root, _ in candidates[:3]:
                    if root not in result["suggestions"]:
                        result["suggestions"].append(root)
        
        return result
    
    def get_stats(self) -> dict:
        """Get dictionary statistics."""
        return {
            "total_words": len(self._word_list),
            "categories": len(CATEGORY_DEFINITIONS),
            "words_per_category": {
                cat_id: len(words) 
                for cat_id, words in self._categories_cache.items()
            }
        }
    
    def get_flashcards(self, category_id: str, count: int = 10, shuffle: bool = True) -> dict:
        """
        Get flashcard-formatted words from a category.
        
        Returns words formatted for flashcard display:
        - front: Chamorro word
        - back: English definition
        - part_of_speech: Part of speech
        - examples: Example sentences (if available)
        
        Args:
            category_id: The category to get words from
            count: Number of flashcards to return
            shuffle: Whether to shuffle the cards (for variety)
        """
        import random
        
        if category_id not in self._categories_cache:
            return {"cards": [], "total": 0, "category": None}
        
        cat_info = CATEGORY_DEFINITIONS.get(category_id, {})
        words = self._categories_cache[category_id]
        
        good_words = [word for word in words if _is_flashcard_word(word)]
        
        # Shuffle for variety if requested
        if shuffle:
            random.shuffle(good_words)
        
        # Take the requested count
        selected = good_words[:count]
        
        # Format as flashcards
        flashcards = []
        for word in selected:
            # Get first example if available
            example = None
            if word.get("examples") and len(word["examples"]) > 0:
                ex = word["examples"][0]
                example = f"{ex.get('chamorro', '')} - {ex.get('english', '')}"
            
            shown = {meaning_key(meaning) for meaning in _meanings(word)}
            flashcards.append({
                "word_id": word["word_id"],
                "source_id": word["source_id"],
                "front": word["chamorro"],
                "back": _all_meanings(word),
                # Not shown. A game keeps two cards apart by these, as a quiz does with its choices.
                "also_means": [
                    meaning for meaning in self._every_meaning(word)
                    if meaning_key(meaning) not in shown and not _NOT_FOR_CARDS.search(meaning)
                ],
                "part_of_speech": word.get("part_of_speech", ""),
                "example": example,
                "trust": word.get("trust", DICTIONARY_TRUST),
            })
        
        return {
            "cards": flashcards,
            "total": len(good_words),
            "trust": DICTIONARY_TRUST,
            "category": {
                "id": category_id,
                "title": cat_info.get("title", ""),
                "icon": cat_info.get("icon", ""),
                "description": cat_info.get("description", "")
            }
        }
    
    def get_word_of_the_day(self) -> dict:
        """
        Get a word of the day based on the current date.
        
        Uses a deterministic selection based on the Guam date so everyone
        sees the same word on the same day. ONLY picks from words with
        pre-generated audio for consistent TTS playback.
        """
        import hashlib
        import json
        from pathlib import Path
        
        # One reading of the clock, so the date and server_time can't straddle Guam midnight.
        served_at = datetime.now(timezone.utc)
        today = get_guam_date(served_at)
        
        # Load pre-generated audio manifest - this is our ONLY source for Word of the Day
        manifest_path = Path(__file__).parent.parent / "audio_generation" / "manifest.json"
        manifest_words = {}
        if manifest_path.exists():
            try:
                with open(manifest_path, 'r', encoding='utf-8') as f:
                    manifest = json.load(f)
                manifest_words = manifest.get("words", {})
                logger.info(f"📢 [WOTD] Loaded {len(manifest_words)} pre-generated audio words")
            except Exception as e:
                logger.warning(f"⚠️ [WOTD] Failed to load audio manifest: {error_label(e)}")
        
        # BLOCKLIST - Words that shouldn't be word of the day
        blocklist = {
            "takmi'", "takme'", "mutot", "mumu", "ngånga'", "ñaknak",
            "chi'ok", "podong", "mamokkat", "pokpok", "mamuti",
            "matai", "puno'", "patgon matai", "poksai", "dåkon", "båba",
            "magåhet", "umassagua",
        }
        
        # Build list of good words directly from manifest
        # This ensures we ONLY use pre-generated audio words
        good_words = []
        taken = set()
        canonical_index = _canonical_trust_index()
        everyday_headwords = {
            entry["chamorro"]
            for topic in _EVERYDAY_DICTIONARY_TOPICS
            for entry in getattr(self, "_categories_cache", {}).get(topic, [])
        }
        for chamorro, word_data in manifest_words.items():
            # Skip blocklisted words
            if chamorro.lower() in blocklist:
                continue
            
            # Skip terms the canonical layer holds for review
            if _is_review_gated(chamorro):
                continue

            # Skip words whose dictionary entry is known to be missing meanings
            if _spelling_fold(chamorro) in _partial_headword_keys():
                continue

            # Skip very long words
            if len(chamorro) > 25:
                continue
            
            # Get English translation from manifest
            english = word_data.get("english", "")
            if not english or len(english) < 2:
                continue
            
            # Skip definitions with inappropriate keywords
            english_lower = english.lower()
            if any(word in english_lower for word in ['urinate', 'feces', 'excrement', 'buttocks', 'genitals', 'prostitute', 'drunk']):
                continue
            
            # Skip proper names
            if 'nickname' in english_lower or 'proper name' in english_lower:
                continue

            canonical_entry = canonical_index.get(normalize_chamorro(chamorro))
            if not _is_everyday(chamorro, canonical_entry, everyday_headwords):
                continue

            # The recordings hold some words twice, as "Tihu" and "tihu"
            spelling = chamorro.strip(" !?.").casefold()
            if spelling in taken:
                continue
            taken.add(spelling)

            trust = (
                _canonical_trust(canonical_entry)
                if canonical_entry
                else DEVELOPING_CORPUS_TRUST
            )
            
            # Create entry compatible with existing format
            good_words.append({
                "chamorro": chamorro,
                "definition": english,
                "category": word_data.get("category", "vocabulary"),
                "part_of_speech": "",
                "examples": [],
                "trust": trust,
                "canonical_entry": canonical_entry,
                "audio_review_status": word_data.get("review_status", "unknown"),
            })
        
        logger.info(f"📢 [WOTD] {len(good_words)} words available for Word of the Day")
        
        # Safety check - if no manifest words available, return a default
        if not good_words:
            logger.warning("⚠️ [WOTD] No pre-generated words available - returning default")
            fallback = {
                "chamorro": "Håfa Adai",
                "english": "Hello; a common Chamorro greeting",
                "part_of_speech": "interjection",
                "example": {
                    "chamorro": "Håfa Adai! Håfa tatatmånu hao?",
                    "english": "Hello! How are you?"
                },
                "category": "Greetings & Basics",
                "date": today.isoformat(),
                "server_time": served_at.isoformat(),
                "trust": DEVELOPING_CORPUS_TRUST,
                "audio_review_status": "unknown",
            }
            dictionary_entry = self._words_by_headword.get("Håfa Adai")
            if dictionary_entry:
                fallback["word_id"] = dictionary_entry["word_id"]
            return fallback
        
        # Prefer canonical source-backed terms on most days without removing the
        # broader learning corpus from the rotation. Every fifth Guam calendar day
        # intentionally draws from the broader pool when one is available.
        preferred_words, broader_words = _word_of_day_pools(good_words)
        day_number = today.toordinal()
        fifth_days, on_fifth_day = divmod(day_number, 5)
        if broader_words and (on_fifth_day == 0 or not preferred_words):
            selection_pool, turn = broader_words, fifth_days if preferred_words else day_number
        else:
            selection_pool = preferred_words
            turn = day_number - fifth_days if broader_words else day_number

        # Walk through the pool in one fixed shuffled order. Everyone sees the same word on
        # the same Guam day, and no word returns until every other one in its pool has had a turn.
        selection_pool = sorted(
            selection_pool,
            key=lambda entry: hashlib.md5(entry["chamorro"].encode("utf-8")).hexdigest(),
        )
        index = turn % len(selection_pool)
        
        word = selection_pool[index]
        
        logger.info(f"📢 [WOTD] Selected: {word['chamorro']} = {word['definition']}")
        
        response = {
            "chamorro": word["chamorro"],
            "english": word["definition"],
            "part_of_speech": word.get("part_of_speech", ""),
            "example": None,  # Manifest words don't have examples
            "category": word.get("category", "Vocabulary"),
            "date": today.isoformat(),
            "server_time": served_at.isoformat(),
            "trust": word["trust"],
            "audio_review_status": word["audio_review_status"],
        }
        # The learning list writes "Håga" and "Håfa Adai!"; the dictionary writes "håga" and "håfa adai".
        headword = unicodedata.normalize("NFC", word["chamorro"]).strip()
        dictionary_entry = self._words_by_headword.get(headword) or self._words_by_headword.get(
            headword.strip(" !?.").lower()
        )
        if dictionary_entry:
            response["word_id"] = dictionary_entry["word_id"]
            # The card links to this entry, so both say the same thing about where the word is from.
            response["trust"] = dictionary_entry.get("trust", DICTIONARY_TRUST)
        return response
    
    def generate_quiz_questions(self, category_id: str, count: int = 10, question_types: list = None) -> dict:
        """
        Generate quiz questions from dictionary words.
        
        Question types:
        - multiple_choice: "What does X mean?" with 4 options
        - type_answer: "How do you say X in Chamorro?"
        - fill_blank: "Complete: X means ___"
        
        Args:
            category_id: Category to generate questions from (or "all" for mixed)
            count: Number of questions to generate
            question_types: List of question types to include (default: all types)
        """
        import random
        
        if question_types is None:
            question_types = ["multiple_choice", "type_answer"]
        
        # Get words from category or all words
        if category_id == "all":
            words = [word for word in self._word_list if _is_teachable(word)]
            category_title = "Mixed Categories"
        elif category_id in self._categories_cache:
            words = self._categories_cache[category_id]
            category_title = CATEGORY_DEFINITIONS[category_id]["title"]
        else:
            return {"questions": [], "total": 0, "category": None}
        
        good_words = [word for word in words if _is_quiz_word(word)]
        
        if len(good_words) < 4:
            return {"questions": [], "total": 0, "category": category_title}
        
        random.shuffle(good_words)
        topic_words = [word for topic in self._categories_cache.values() for word in topic if _is_quiz_word(word)]

        questions = []
        asked_meanings: set[str | int] = set()
        for word in good_words:
            if len(questions) >= count:
                break
            q_type = question_types[len(questions) % len(question_types)]
            correct_gloss = self._answers.prompt(word) if q_type == "type_answer" else _primary_gloss(word)
            value = number_value(correct_gloss)
            asked = meaning_key(correct_gloss) if value is None else value
            # Two words can share a meaning. Ask for its Chamorro once per quiz, and what the other word means.
            if q_type == "type_answer" and asked in asked_meanings:
                if "multiple_choice" not in question_types:
                    continue
                q_type, correct_gloss = "multiple_choice", _primary_gloss(word)
            wrong_glosses: list[str] = []
            if q_type == "multiple_choice":
                # A small topic can lack three meanings that are plainly wrong. The other topics fill the gap.
                pool = [*random.sample(good_words, len(good_words)), *random.sample(topic_words, len(topic_words))]
                wrong_glosses = self._wrong_glosses(word, pool)
            question = {
                "id": f"q{len(questions) + 1}",
                "word_id": word["word_id"],
                "type": q_type,
                "chamorro_word": word["chamorro"],
                "english_meaning": correct_gloss,
                "trust": word.get("trust", DICTIONARY_TRUST),
            }
            if q_type == "multiple_choice":
                options = [*wrong_glosses, correct_gloss]
                random.shuffle(options)
                question.update({
                    "question": f"What does '{word['chamorro']}' mean?",
                    "options": options,
                    "correct_answer": options.index(correct_gloss),
                    "explanation": f"'{word['chamorro']}' means '{_all_meanings(word)}'",
                })
            else:
                right, close = self._answers.judge(word, correct_gloss)
                question.update({
                    "question": f"How do you say '{correct_gloss}' in Chamorro?",
                    "correct_answer": word["chamorro"].lower(),
                    "acceptable_answers": right,
                    # The web app says these are close and leaves the question out of the score.
                    "close_answers": close,
                    "hint": f"Starts with '{word['chamorro'][0]}'",
                    "explanation": f"'{correct_gloss}' in Chamorro is '{word['chamorro']}'",
                })
            asked_meanings.add(asked)
            questions.append(question)
        
        return {
            "questions": questions,
            "total": len(questions),
            "category": category_title,
            "available_words": len(good_words),
            "trust": DICTIONARY_TRUST,
        }

    @property
    def _answers(self) -> _Answers:
        """Built with the first quiz, because it reads both dictionaries."""

        with self._loading:
            if self._answers_index is None:
                self._answers_index = _Answers(self._word_list)
            return self._answers_index

    def _every_meaning(self, word: dict) -> list[str]:
        """Each meaning either dictionary gives for this spelling. All of them are right for the word."""

        spelling = _spelling_fold(word["chamorro"])
        records = [*self._records_by_spelling[spelling], *_reference_records_by_spelling().get(spelling, ())]
        return list(dict.fromkeys(meaning.rstrip(".") for record in records for meaning in _meanings(record)))

    def _wrong_glosses(self, word: dict, pool: list[dict], wanted: int = 3) -> list[str]:
        """Meanings from the pool that are plainly wrong for this word, and unlike each other.

        A word can have several records in either dictionary, and all their meanings are right.
        """

        taken = [_primary_gloss(word), *self._every_meaning(word)]
        wrong: list[str] = []
        for other in pool:
            gloss = _primary_gloss(other)
            if not is_broad(gloss) and not any(overlaps(gloss, meaning) for meaning in taken):
                wrong.append(gloss)
                taken.append(gloss)
            if len(wrong) == wanted:
                break
        return wrong


# Singleton instance
_dictionary_service: Optional[DictionaryService] = None


def get_dictionary_service() -> DictionaryService:
    """Get the singleton dictionary service instance."""
    global _dictionary_service
    if _dictionary_service is None:
        _dictionary_service = DictionaryService()
    return _dictionary_service
