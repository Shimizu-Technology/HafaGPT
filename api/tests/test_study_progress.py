"""What the deck list, the quiz list and the rating buttons are told.

The routes are the real ones. RATING_TEST_DATABASE_URL names a disposable local database that has had
`alembic upgrade head`. Each test uses made-up members of its own and removes them afterwards.
"""

import ast
import logging
import os
import re
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable, List, Optional
from uuid import uuid4

import psycopg2
import pytest
from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.testclient import TestClient
from starlette.concurrency import run_in_threadpool

from api import study_progress
from api.learning_concepts import RETIRED_CONCEPT_IDS
from api.spaced_repetition import calculate_sm2, upsert_spaced_repetition_review

SIGNED_IN = {'Authorization': 'Bearer fixture'}
PATHS = ['/api/flashcards/next-days?card_id=a', '/api/flashcards/stats/decks', '/api/quiz/stats/last-scores']
NAMES = {'_read_study_progress', 'get_next_days', 'get_deck_progress', 'get_last_quiz_scores', 'get_due_flashcards'}


def client(user_id='nobody'):
    """The real routes, without loading the whole AI application."""
    async def verify_user(authorization):
        if authorization != 'Bearer fixture':
            raise HTTPException(status_code=401)
        return user_id

    app = FastAPI()
    source = Path(__file__).resolve().parents[1] / 'api' / 'main.py'
    nodes = [node for node in ast.parse(source.read_text()).body if getattr(node, 'name', None) in NAMES]
    assert len(nodes) == len(NAMES)
    exec(compile(ast.Module(body=nodes, type_ignores=[]), str(source), 'exec'), dict(
        app=app, Any=Any, Callable=Callable, List=List, Optional=Optional, Header=Header, Query=Query, HTTPException=HTTPException, os=os,
        logger=logging.getLogger(__name__), verify_user=verify_user, run_in_threadpool=run_in_threadpool,
        study_progress=study_progress, RETIRED_CONCEPT_IDS=RETIRED_CONCEPT_IDS))
    return TestClient(app)


@pytest.mark.parametrize('path', PATHS)
def test_nobody_reads_these_signed_out(path):
    assert client().get(path).status_code == 401


@pytest.mark.parametrize('path', PATHS)
def test_an_unreachable_database_says_so_and_nothing_else(monkeypatch, path):
    monkeypatch.setenv('DATABASE_URL', 'postgresql://127.0.0.1:1/never')
    answer = client().get(path, headers=SIGNED_IN)
    assert answer.status_code == 503
    assert answer.json() == {'detail': 'Progress could not be read'}


def test_more_cards_than_a_page_shows_are_refused():
    many = '&'.join(f'card_id={number}' for number in range(study_progress.MOST_CARDS + 1))
    assert client().get(f'/api/flashcards/next-days?{many}', headers=SIGNED_IN).status_code == 422


@pytest.mark.parametrize('state', [study_progress.NEW_CARD, (2.5, 1, 1), (1.3, 6, 2), (2.36, 45, 8)])
def test_the_buttons_say_what_the_scheduler_works_out(state):
    assert study_progress.days_by_rating(*state) == {str(rating): calculate_sm2(rating, *state)[1] for rating in (2, 3, 4, 5)}


class Counting:
    """A cursor that counts what it is asked."""
    def __init__(self, cursor):
        self.cursor, self.asked = cursor, []

    def execute(self, query, values=None):
        self.asked.append(query)
        self.cursor.execute(query, values)

    def __getattr__(self, name):
        return getattr(self.cursor, name)


class Database:
    def __init__(self, cursor):
        self.cursor = cursor
        self.member, self.other = f'progress-{uuid4()}', f'progress-{uuid4()}'

    def rate(self, member, card, quality, deck='greetings', **more):
        self.cursor.execute('BEGIN')  # One transaction, as a request has
        answer = upsert_spaced_repetition_review(self.cursor, user_id=member, card_id=card, deck_id=deck, quality=quality, **more)
        self.cursor.execute('COMMIT')
        return answer

    def quiz(self, member, category, score, minutes_ago=0):
        self.cursor.execute(
            """INSERT INTO quiz_results (id, user_id, category_id, category_title, score, total, percentage, created_at)
               VALUES (%s, %s, %s, 'Demo', %s, 8, %s, now() - %s * interval '1 minute')""",
            (str(uuid4()), member, category, score, score * 12.5, minutes_ago))

    def ask(self, member, path):
        answer = client(member).get(path, headers=SIGNED_IN)
        assert answer.status_code == 200, answer.text
        return answer.json()


@pytest.fixture
def db(monkeypatch):
    dsn = os.environ.get('RATING_TEST_DATABASE_URL')
    if not dsn:
        pytest.skip('RATING_TEST_DATABASE_URL not supplied')
    connection = psycopg2.connect(dsn)
    connection.autocommit = True
    assert connection.info.host in ('localhost', '127.0.0.1', '/tmp')
    assert re.fullmatch(r'hafagpt_ratings_test\w*', connection.info.dbname), 'Disposable database only'
    monkeypatch.setenv('DATABASE_URL', dsn)
    used = Database(connection.cursor())
    yield used
    for table in ('spaced_repetition', 'quiz_results', 'practice_days'):
        used.cursor.execute(f'DELETE FROM {table} WHERE user_id IN (%s, %s)', (used.member, used.other))
    connection.close()


@pytest.mark.parametrize('before', [[], [2], [4], [4, 4], [5, 5, 3], [4, 4, 4, 2], [3, 3, 3, 3]])
@pytest.mark.parametrize('rating', [2, 3, 4, 5])
def test_a_card_comes_back_when_its_button_said(db, before, rating):
    for quality in before:
        db.rate(db.member, 'card', quality)
    said = db.ask(db.member, '/api/flashcards/next-days?card_id=card')['cards']['card'][str(rating)]
    now = datetime.now(timezone.utc)
    assert db.rate(db.member, 'card', rating, reviewed_at=now)['next_review'] == now + timedelta(days=said)
    db.cursor.execute('SELECT next_review FROM spaced_repetition WHERE user_id = %s', (db.member,))
    assert db.cursor.fetchone()[0] == now + timedelta(days=said)


def test_a_due_card_brings_its_times_along(db):
    for quality in (4, 4, 4):
        db.rate(db.member, 'card', quality, content={'front': 'one', 'back': 'two'}, reviewed_at=datetime.now(timezone.utc) - timedelta(days=90))
    [card] = db.ask(db.member, '/api/flashcards/due')['due_cards']
    assert card['next_days'] == db.ask(db.member, '/api/flashcards/next-days?card_id=card')['cards']['card']


def test_another_members_rows_never_show(db):
    for quality in (5, 5, 5):
        db.rate(db.other, 'card', quality)
    db.quiz(db.other, 'greetings', 8)
    assert db.ask(db.member, '/api/flashcards/next-days?card_id=card')['cards']['card'] == study_progress.days_by_rating(*study_progress.NEW_CARD)
    assert db.ask(db.member, '/api/flashcards/stats/decks') == {'decks': {}}
    assert db.ask(db.member, '/api/quiz/stats/last-scores') == {'quizzes': {}}
    # Asking for somebody by name changes nothing: the member comes from the sign-in only.
    for path in PATHS[1:]:
        assert list(db.ask(db.member, f'{path}?user_id={db.other}').values()) == [{}]


def test_a_deck_counts_its_rated_and_its_remembered_cards(db):
    for card, qualities in {'a': [4], 'b': [3], 'c': [2], 'd': [5, 2], 'e': [2, 4]}.items():
        for quality in qualities:
            db.rate(db.member, card, quality)
    db.rate(db.member, 'f', 4, deck='numbers')
    db.cursor.execute(
        "INSERT INTO spaced_repetition (user_id, card_id, deck_id, easiness_factor, interval, repetition, total_reviews) VALUES (%s, %s, 'verbs', 2.5, 45, 8, 10)",
        (db.member, sorted(RETIRED_CONCEPT_IDS)[0]))
    assert db.ask(db.member, '/api/flashcards/stats/decks')['decks'] == {
        'greetings': {'rated': 5, 'remembered': 3}, 'numbers': {'rated': 1, 'remembered': 1}}


def test_a_quiz_shows_its_latest_score_not_its_best(db):
    db.quiz(db.member, 'greetings', 8, minutes_ago=10)
    db.quiz(db.member, 'greetings', 5)
    db.quiz(db.member, 'numbers', 7)
    assert db.ask(db.member, '/api/quiz/stats/last-scores')['quizzes'] == {
        'greetings': {'score': 5, 'total': 8}, 'numbers': {'score': 7, 'total': 8}}


def test_each_page_costs_one_query_that_only_reads(db):
    for read in (
        lambda cursor: study_progress.next_days(cursor, user_id=db.member, card_ids=[str(number) for number in range(60)]),
        lambda cursor: study_progress.deck_progress(cursor, user_id=db.member),
        lambda cursor: study_progress.last_quiz_scores(cursor, user_id=db.member),
    ):
        counting = Counting(db.cursor)
        read(counting)
        assert len(counting.asked) == 1
        assert counting.asked[0].split()[0] == 'SELECT'


def test_a_slow_database_is_left_alone_after_three_seconds(db, monkeypatch):
    monkeypatch.setattr(study_progress, 'deck_progress', lambda cursor, user_id: cursor.execute('SELECT pg_sleep(20)'))
    started = time.monotonic()
    answer = client(db.member).get('/api/flashcards/stats/decks', headers=SIGNED_IN)
    assert (answer.status_code, answer.json()) == (503, {'detail': 'Progress could not be read'})
    assert 2 < time.monotonic() - started < 6
