"""The daily limit on requests for new flashcards. No search and no model."""
import ast
import json
import logging
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path
from types import SimpleNamespace
from typing import Optional
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi import FastAPI, Form, Header, HTTPException
from fastapi.testclient import TestClient
from starlette.concurrency import run_in_threadpool

from api import flashcard_day
from api.earlier_cards import fits, read_earlier_cards
from api.feature_generation import strip_card_citations
from api.models import FlashcardResponse, GenerateFlashcardsResponse
from test_tutor_reservations import TODAY, count, db, reserve  # noqa: F401

API = Path(__file__).resolve().parents[1]


@pytest.fixture
def day(db):
    """The usage table as the real migration leaves it."""
    migration = next((API / 'alembic' / 'versions').glob('w7x8y9z0a1b2_*.py'))
    upgrade = next(node for node in ast.parse(migration.read_text()).body if getattr(node, 'name', None) == 'upgrade')
    reserve(db)  # A row from before the column was there
    with db() as conn:
        names = {'op': SimpleNamespace(execute=conn.execute)}
        exec(compile(ast.Module(body=[upgrade], type_ignores=[]), str(migration), 'exec'), names)
        names['upgrade']()
    return db


def ask(day, owner='learner-a', today=TODAY, limit=3):
    return flashcard_day.count_request(owner, today=today, limit=limit, connect=day)


def test_requests_stop_at_the_limit_for_that_member_and_that_day(day):
    assert [ask(day) for _ in range(5)] == [True, True, True, False, False]
    assert count(day, kind='flashcard') == 3
    assert ask(day, owner='learner-b') and ask(day, today=TODAY + timedelta(days=1))
    # Tutor messages, games and quizzes are counted as before.
    assert (count(day), count(day, kind='game'), count(day, kind='quiz')) == (1, 0, 0)


def test_a_use_goes_back_to_its_own_member_and_day(day):
    tomorrow = TODAY + timedelta(days=1)
    for owner, today in (('learner-a', TODAY), ('learner-a', tomorrow), ('learner-b', TODAY)):
        assert ask(day, owner, today, limit=1) and not ask(day, owner, today, limit=1)
    flashcard_day.give_back('learner-a', counted_on=TODAY, connect=day)
    assert ask(day, limit=1) and not ask(day, limit=1)
    assert not ask(day, today=tomorrow, limit=1) and not ask(day, owner='learner-b', limit=1)


@pytest.mark.parametrize('fails,left', [('the lookup', 0), ('the model', 1), (None, 1)])
def test_only_a_request_that_reached_the_model_is_counted(day, monkeypatch, fails, left):
    async def cards(*_, **__):
        if fails == 'the model':
            raise HTTPException(status_code=503, detail='Try again')
        return [{'front': 'Word', 'back': 'Meaning'}]
    lookup = Mock(side_effect=RuntimeError('lookup')) if fails == 'the lookup' else Mock(return_value=('Text', []))
    monkeypatch.setitem(sys.modules, 'src.rag.chamorro_rag', SimpleNamespace(rag=SimpleNamespace(create_context=lookup)))
    days = iter([TODAY, TODAY + timedelta(days=1)])  # Midnight passes during the request
    client = page(flashcard_day=SimpleNamespace(daily_requests=lambda: 1,
        count_request=lambda user, **how: flashcard_day.count_request(user, connect=day, **how),
        give_back=lambda user, **how: flashcard_day.give_back(user, connect=day, **how)),
        get_guam_date=lambda: next(days), feature_json=cards)
    reply = client.post('/api/generate-flashcards', data={'topic': 'food', 'count': '3'})
    assert reply.status_code == {'the lookup': 500, 'the model': 503, None: 200}[fails]
    assert count(day, owner='member', kind='flashcard') == left


def test_many_requests_at_once_do_not_pass_the_limit(day):
    with ThreadPoolExecutor(max_workers=8) as pool:
        assert sum(pool.map(lambda _: ask(day, limit=5), range(20))) == 5
    assert count(day, kind='flashcard') == 5


@pytest.mark.parametrize('value,limit', [(None, 40), ('25', 25), ('0', 0), ('-3', 0), ('many', 40)])
def test_the_number_can_be_set_without_a_release(monkeypatch, value, limit):
    monkeypatch.delenv('FLASHCARD_DAILY_REQUESTS', raising=False)
    if value is not None:
        monkeypatch.setenv('FLASHCARD_DAILY_REQUESTS', value)
    assert flashcard_day.daily_requests() == limit


def test_zero_asks_nothing_of_the_database():
    assert flashcard_day.count_request('member', today=TODAY, limit=0, connect=Mock(side_effect=AssertionError)) is False


def page(**changes):
    """The real route, with nothing behind it that could search or ask a model unless given."""
    app = FastAPI()
    names = dict(app=app, Form=Form, Header=Header, Optional=Optional, HTTPException=HTTPException, json=json, time=time,
        logger=logging.getLogger(__name__), verify_user=AsyncMock(return_value='member'), get_guam_date=lambda: TODAY,
        run_in_threadpool=run_in_threadpool, GenerateFlashcardsResponse=GenerateFlashcardsResponse,
        FlashcardResponse=FlashcardResponse, read_earlier_cards=read_earlier_cards, fits=fits, flashcard_llm=None,
        FLASHCARD_MODEL_ID='none', strip_card_citations=strip_card_citations, report_if_provider_error=lambda *_, **__: None)
    names.update(changes)
    main = API / 'api' / 'main.py'
    route = next(node for node in ast.parse(main.read_text()).body if getattr(node, 'name', None) == 'generate_flashcards')
    exec(compile(ast.Module(body=[route], type_ignores=[]), str(main), 'exec'), names)
    return TestClient(app)


def test_over_the_limit_the_page_gets_a_plain_message_before_anything_is_looked_up():
    counted = Mock(return_value=False)
    client = page(flashcard_day=SimpleNamespace(daily_requests=lambda: 40, count_request=counted))
    reply = client.post('/api/generate-flashcards', data={'topic': 'food', 'count': '3'})
    assert reply.status_code == 429
    assert reply.json()['detail'] == "You've asked for new flashcards 40 times today. You can ask again after midnight, Guam time."
    counted.assert_called_once_with('member', today=TODAY, limit=40)
    # A request that is refused anyway isn't counted.
    assert client.post('/api/generate-flashcards', data={'topic': 'other'}).status_code == 400
    counted.assert_called_once()
