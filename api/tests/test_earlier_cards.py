"""How many earlier cards a flashcard request may carry, against the app's own cards."""
import ast
import json
import logging
import re
import unicodedata
from pathlib import Path
from typing import Optional
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI, Form, Header, HTTPException
from fastapi.testclient import TestClient

from api.dictionary_service import get_dictionary_service
from api.earlier_cards import MAX_CARDS, MAX_SIDE, fits, read_earlier_cards

MAIN = Path(__file__).resolve().parents[1] / 'api' / 'main.py'
DECKS = Path(__file__).resolve().parents[2] / 'web' / 'src' / 'data' / 'defaultFlashcards.ts'


def cards(number, front='guma\'', back='house'):
    return json.dumps([{'front': front, 'back': back}] * number)


def test_the_largest_request_fits_and_one_more_gets_a_plain_message():
    assert len(read_earlier_cards(cards(MAX_CARDS, 'å' * MAX_SIDE, 'ñ' * MAX_SIDE))) == MAX_CARDS
    with pytest.raises(HTTPException) as many:
        read_earlier_cards(cards(MAX_CARDS + 1))
    assert many.value.status_code == 400 and 'more than 60 cards' in many.value.detail
    for side in ('front', 'back'):
        with pytest.raises(HTTPException) as long:
            read_earlier_cards(cards(1, **{side: 'å' * (MAX_SIDE + 1)}))
        assert long.value.status_code == 400 and 'more than 200 characters' in long.value.detail


def test_a_letter_and_its_ring_count_as_one():
    apart = unicodedata.normalize('NFD', 'å' * MAX_SIDE)
    assert len(apart) == 2 * MAX_SIDE
    assert read_earlier_cards(cards(1, apart))[0]['front'] == 'å' * MAX_SIDE


@pytest.mark.parametrize('raw', ['', 'not json', '[]', 'null'])
def test_no_readable_cards_means_none(raw):
    assert read_earlier_cards(raw) == []


@pytest.mark.parametrize('raw', ['{"front": "a"}', '["a"]', '5', '[null]'])
def test_another_shape_is_refused(raw):
    with pytest.raises(HTTPException) as refused:
        read_earlier_cards(raw)
    assert refused.value.status_code == 400


def test_an_empty_side_is_read_as_empty():
    assert read_earlier_cards('[{"front": null}]') == [{'front': '', 'back': ''}]


def test_every_dictionary_card_fits():
    service = get_dictionary_service()
    real = [{'front': card['front'], 'back': card['back']} for category in service._categories_cache
        for card in service.get_flashcards(category, count=10**6, shuffle=False)['cards']]
    assert len(real) > 500
    for start in range(0, len(real), MAX_CARDS):
        batch = real[start:start + MAX_CARDS]
        assert len(read_earlier_cards(json.dumps(batch))) == len(batch)


def test_every_built_in_deck_fits_with_all_three_added_batches():
    decks = re.split(r'\n    cards: \[', DECKS.read_text())[1:]
    assert len(decks) > 15
    for deck in decks:
        sides = [text.replace("\\'", "'") for _, text in re.findall(r"(front|back): '((?:[^'\\]|\\.)*)'", deck)]
        assert sides
        # The page asks three times, for three cards each, and sends everything so far.
        built_in = [{'front': front, 'back': back} for front, back in zip(sides[::2], sides[1::2])]
        added = [{'front': 'å' * 150, 'back': 'x' * 150}] * 9
        assert read_earlier_cards(json.dumps(built_in + added))


def test_the_page_gets_the_message_before_anything_is_looked_up_or_written():
    app = FastAPI()
    names = dict(app=app, Form=Form, Header=Header, Optional=Optional, HTTPException=HTTPException, json=json,
        logger=logging.getLogger(__name__), verify_user=AsyncMock(return_value='member'),
        GenerateFlashcardsResponse=None, read_earlier_cards=read_earlier_cards, fits=fits)
    route = next(node for node in ast.parse(MAIN.read_text()).body if getattr(node, 'name', None) == 'generate_flashcards')
    # No search and no model here: reaching either would fail with a 500, not a 400.
    exec(compile(ast.Module(body=[route], type_ignores=[]), str(MAIN), 'exec'), names)
    reply = TestClient(app).post('/api/generate-flashcards', data={
        'topic': 'food', 'count': '3', 'variety': 'advanced', 'previous_cards': cards(MAX_CARDS + 1)})
    assert reply.status_code == 400
    assert reply.json() == {'detail': 'This set already has more than 60 cards. Start a new set to get more.'}
