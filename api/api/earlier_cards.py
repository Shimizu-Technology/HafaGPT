"""The cards a flashcard request says it already has, within a set size."""
import json
import unicodedata

from fastapi import HTTPException

MAX_CARDS = 60
MAX_SIDE = 200  # Characters, each letter with its ring or tilde counting as one


def _side(card: dict, side: str) -> str:
    return unicodedata.normalize('NFC', str(card.get(side) or ''))


def fits(card: dict) -> bool:
    """Whether a later request may name this card."""
    return all(len(_side(card, side)) <= MAX_SIDE for side in ('front', 'back'))


def read_earlier_cards(raw: str) -> list[dict]:
    try:
        cards = json.loads(raw)
    except json.JSONDecodeError:
        return []
    cards = cards or []
    if not isinstance(cards, list) or not all(isinstance(card, dict) for card in cards):
        raise HTTPException(status_code=400, detail='The earlier cards could not be read.')
    if len(cards) > MAX_CARDS:
        raise HTTPException(status_code=400,
            detail=f'This set already has more than {MAX_CARDS} cards. Start a new set to get more.')
    if not all(map(fits, cards)):
        raise HTTPException(status_code=400,
            detail=f'A card in this set has more than {MAX_SIDE} characters on one side.')
    return [{side: _side(card, side) for side in ('front', 'back')} for card in cards]
