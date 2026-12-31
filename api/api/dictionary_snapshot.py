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
_SENSE_NUMBER = re.compile(r"(?:^|\s)([1-9])\)(?=\s|$)")
# The extraction split every record at its full stops, so these are where a meaning was cut in two.
_CUT_AT_ABBREVIATION = re.compile(r"(?:\b(?:e|i)|\be\.g|\bi\.e|\besp|\bcf|\bst)$", re.I)
_CROSS_REFERENCE = re.compile(r"(?:From|Variant|See|Syn|Cf)\s*:")
_BARE_PART_OF_SPEECH = frozenset({"n", "v", "vt", "vi", "adj", "adv", "intj", "pl"})

# What a damaged meaning looks like. Shared by the reader below and by the test
# that walks every meaning we show.
_EDITOR_NOTE = re.compile(
    r"\d{2}/[A-Z][a-z]{2}/\d{4}|\bTBD\b|\?\?|\b(?:starts|ends) here\b|\bto ?check\b|\bcheck later\b|\bedr\b|\\\w+"
    r"|\bhold for\b|\bmore info\b|\bnot sure\b|\bforthcoming\b|\bassigned \d|\bDManglona\b"
)
_CHAMORRO_WORD = re.compile(
    r"[^\W\d_]*[åÅñÑáéíóúÁÉÍÓÚ][^\W\d_]*|\b(?:[Yy]u|[Hh]a|[Tt]i|[Gg]ui)['’]|\b(?:[Ee]sta|gi|ya|yan|nu|[Ee]sti|siha|i|si)\b"
)
# A meaning that needs one more word: "touches the", "shortened form of", "in the card game".
_STOPS_SHORT = re.compile(
    r"(?:(?<=\s)(?:the|a|an|and|than|(?<!oh )my|your|his|her|its|their)"
    r"|\b(?:euphemism for|pronounced|named|written|called|in the card game|(?:form|variant|synonym|leaf|variety|type) of"
    r"|(?<!be )similar to|used (?:with|for|in)|followed by|replaced by|made with|drives a|different from|points in"
    r"|popular name for|used in cooking|rabbitfish after|makes good on|argument in)|[,;:(])$",
    re.I,
)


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


def meaning_fault(text: str) -> str | None:
    """Why this text cannot be shown as an English meaning, or None when it reads as a whole one."""

    outside = re.sub(r"\([^()]*\)|'[^']*'$|\[[^\[\]]*\]", " ", text).strip()
    if text.count("(") != text.count(")") or text.count("[") != text.count("]"):
        return "a bracket is not closed"
    if _EDITOR_NOTE.search(text):
        return "an editor's note"
    words = re.findall(r"[^\W\d_]+", outside)
    chamorro = _CHAMORRO_WORD.findall(outside)
    if len(chamorro) * 5 >= len(words) * 2 and len(words) > 1 and len(chamorro) > 1:
        return "a Chamorro sentence"
    if _STOPS_SHORT.search(text) or _CUT_AT_ABBREVIATION.search(text):
        return "it stops mid-phrase"
    return None


def _with_tail(text: str, following: list[str]) -> str:
    """Rejoin a sense the extraction cut at a full stop ("cut off (esp" + "hair)")."""

    for tail in following[:4]:
        if text.count("(") <= text.count(")") and not _CUT_AT_ABBREVIATION.search(text):
            break
        joint = "." if tail.startswith(")") or (re.search(r"\b[ei]$", text) and len(tail) == 1) else ". "
        text = f"{text}{joint}{tail}"
    return text


def _numbered_senses(data: dict) -> tuple[list[str], bool]:
    """The whole senses numbered 2), 3)..., and whether the record shows that one was lost."""

    fields = [one_line(field) for field in data.get("Other", []) if isinstance(field, str)]
    read: dict[int, str | None] = {}
    for index, field in enumerate(fields):
        # A sense can follow an example that ends in "?", inside the same field.
        numbers = list(_SENSE_NUMBER.finditer(field))
        for position, match in enumerate(numbers):
            last = position == len(numbers) - 1
            text = field[match.end():len(field) if last else numbers[position + 1].start()].strip()
            following = fields[index + 1:] if last else []
            if text in _BARE_PART_OF_SPEECH and following:
                text, following = following[0], following[1:]
            text = _with_tail(text, following)
            number = int(match[1])
            whole = len(text) >= 3 and not _CROSS_REFERENCE.match(text) and meaning_fault(text) is None
            if whole or read.get(number) is None:
                read[number] = text if whole else None
    later = {number: text for number, text in read.items() if number > 1}
    # A lone "1)" says there were more, and so does a gap in the numbers.
    lost = (1 in read and not later) or any(later.get(number) is None for number in range(2, max(later, default=1) + 1))
    return [text for _number, text in sorted(later.items()) if text], lost


def later_senses(raw_headword: str, data: object) -> list[str]:
    """Meanings numbered 2), 3)... that the snapshot holds outside its definition field."""

    fixed = repairs()["later_senses"].get(one_line(raw_headword))
    if fixed is not None:
        return list(fixed["senses"])
    return _numbered_senses(data)[0] if isinstance(data, dict) else []


def has_lost_sense(raw_headword: str, data: object) -> bool:
    """True when the record shows a meaning, beyond the ones we display, that was lost or left out."""

    key = one_line(raw_headword)
    fixed = [repairs()[kind].get(key) for kind in ("definitions", "later_senses")]
    if any(item and item.get("left_out") for item in fixed):
        return True
    return fixed[1] is None and isinstance(data, dict) and _numbered_senses(data)[1]


def source_doubt(headword: str) -> str | None:
    """A doubt the dictionary's editors wrote about this entry, in words for a learner."""

    return repairs()["doubts"].get(headword)


def definition_evidence(headword: str) -> dict | None:
    """What a corrected meaning rests on, when it differs from the dictionary's own words."""

    fixed = repairs()["definitions"].get(headword)
    return fixed if fixed and fixed.get("evidence") else None


def corrected_reference_definition(headword: str) -> dict | None:
    """A correction to an entry of the bundled Chamoru.info dictionary."""

    return repairs()["reference_definitions"].get(headword)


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
