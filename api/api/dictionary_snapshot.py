"""Read the bundled Revised dictionary snapshot with its extraction faults repaired.

The snapshot file itself stays untouched, so its checksum and record identities
keep meaning what they did. Two small files under ``language_content`` say what
is wrong with it:

- ``dictionary_repairs.json``: editors' notes to strip, entries the extraction cut
  off, and the few meanings another named source we already show can supply.
- ``dictionary_incomplete_headwords.json``: headwords whose source has more entries
  than the snapshot kept. It lists headwords only; the missing text is not ours to copy.

Nothing here writes new Chamorro. Every restored word was already in the snapshot.
"""

import json
import re
from functools import lru_cache
from pathlib import Path

API_ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT_PATH = API_ROOT / "dictionary_data" / "revised_and_updated_chamorro_dictionary.json"
REPAIRS_PATH = API_ROOT / "language_content" / "dictionary_repairs.json"
INCOMPLETE_PATH = API_ROOT / "language_content" / "dictionary_incomplete_headwords.json"

PARTS_OF_SPEECH = frozenset({
    "adj.", "adj.pl.", "adv.", "agr.", "art.", "aux.", "case.", "cnj.", "dem.", "dem.pred.",
    "idiom.", "infx.", "intj.", "n.", "n.pl.", "name.", "neg.", "num.", "part.", "pp.", "pred.",
    "pref-suf.", "pref.", "prep.", "pro.", "suf.", "vi.", "vt.",
})
_LATER_SENSE = re.compile(r"^([2-9])\)\s*(\S.*)$")
_CUT_AT_ABBREVIATION = re.compile(r"\b(?:e|e\.g|i|i\.e|esp|etc|sp|cf|pl|sg|st)$", re.I)


def one_line(text: object) -> str:
    """Join the PDF line wraps the extraction left inside headwords and definitions."""

    return " ".join(str(text or "").split())


@lru_cache(maxsize=1)
def repairs() -> dict:
    return json.loads(REPAIRS_PATH.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def incomplete_headwords() -> frozenset[str]:
    """Headwords, as displayed, for which the source has entries we do not hold."""

    payload = json.loads(INCOMPLETE_PATH.read_text(encoding="utf-8"))
    return frozenset(payload["overwritten_entries"]) | frozenset(payload["dropped_uses"])


def display_headword(raw: str) -> str:
    """The headword without line breaks or an editor's note to a colleague."""

    headword = one_line(raw)
    return repairs()["headwords"].get(headword, headword)


def _with_apostrophes(definition: str, other: list) -> str:
    """Put back apostrophes the extraction deleted ("ones eyes"), from the same record."""

    bare = definition.replace("'", "")
    for field in other:
        candidate = re.sub(r"^\d+\)\s*", "", one_line(field))
        if "'" in candidate and candidate.replace("'", "") == bare:
            return candidate
    return definition


def repaired_definition(raw_headword: str, data: object) -> str:
    """The record's first meaning, without the known extraction faults."""

    headword = one_line(raw_headword)
    fixed = repairs()["definitions"].get(headword)
    if fixed is not None:
        return fixed["definition"]
    if not isinstance(data, dict):
        return one_line(data)
    definition = one_line(data.get("Definition", ""))
    if definition == "n/a":
        return ""
    other = data.get("Other", [])
    return _with_apostrophes(definition, other if isinstance(other, list) else [])


def later_senses(raw_headword: str, data: object) -> list[str]:
    """Meanings numbered 2), 3)... that the snapshot holds outside its definition field."""

    if not isinstance(data, dict):
        return []
    fixed = repairs()["later_senses"].get(one_line(raw_headword))
    if fixed is not None:
        return list(fixed["senses"])
    fields = [one_line(field) for field in data.get("Other", []) if isinstance(field, str)]
    senses = []
    for field in fields:
        match = _LATER_SENSE.match(field)
        if match is None:
            continue
        sense = match[2].strip()
        # The extraction split records at every full stop, so a sense that ends at
        # an abbreviation or inside a parenthesis has lost its tail.
        if (len(sense) < 3 or sense.count("(") != sense.count(")") or _CUT_AT_ABBREVIATION.search(sense)
                or re.match(r"(?:From|Variant|See|Syn|Cf)\s*:", sense)):
            continue
        senses.append(sense)
    return senses


def part_of_speech(data: object) -> str:
    """The record's part of speech, or nothing when the field holds other text."""

    value = one_line(data.get("PartOfSpeech", "")) if isinstance(data, dict) else ""
    return value if value in PARTS_OF_SPEECH else ""


def supplied_meaning(headword: str) -> dict | None:
    """A main meaning the snapshot lost that another source we already show gives."""

    return repairs()["supplied_meanings"].get(headword)


def source_page_url(headword: str) -> str:
    """The published dictionary's page for this word's first letter."""

    word = headword.strip("-‑ ").casefold()
    for start, page in (("ch", "ch"), ("ng", "ng"), ("ñ", "n-2"), ("å", "a-2"), ("á", "a-2"), ("a", "a-2")):
        if word.startswith(start):
            return f"https://natibunmarianas.org/{page}/"
    letter = word[:1].translate(str.maketrans("éíóú", "eiou"))
    return f"https://natibunmarianas.org/{letter}/" if letter in "bdefghiklmnoprstuy" and letter else (
        "https://natibunmarianas.org/chamorro-dictionary/"
    )
