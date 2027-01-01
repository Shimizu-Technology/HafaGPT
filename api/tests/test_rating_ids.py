"""One rating counts once, however often its page has to send it.

The first tests need nothing. The rest call the real routes against every real migration:
RATING_TEST_DATABASE_URL names a disposable local database that has had `alembic upgrade head`.
Each test uses a made-up member of its own and removes them afterwards.
"""

import ast
import logging
import os
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional
from uuid import uuid4

import psycopg
import pytest
from fastapi import FastAPI, Header, HTTPException
from fastapi.testclient import TestClient

from api.learning_concepts import RETIRED_CONCEPT_IDS
from api.models import ReviewCardRequest, ReviewCardResponse, SpacedRepetitionReviewRequest
from api.server_errors import server_error
from api.spaced_repetition import RatingIdReused, quality_from_confidence, rate_once, upsert_spaced_repetition_review

SIGNED_IN = {'Authorization': 'Bearer fixture'}


class Stored:
    """A cursor that has one rating on file."""
    def __init__(self, row):
        self.row, self.queries = row, []

    def execute(self, query, _params):
        self.queries.append(' '.join(query.split()))

    def fetchone(self):
        return self.row


def test_a_known_id_returns_its_first_answer_and_writes_nothing():
    cursor = Stored(('card', {'interval_days': 6}))
    answer = rate_once(cursor, user_id='m', card_id='card', rating_id=uuid4(), write=lambda: pytest.fail('written twice'))
    assert answer == {'interval_days': 6}
    assert 'pg_advisory_xact_lock' in cursor.queries[0]  # Before looking, or two at once would both find nothing
    assert len(cursor.queries) == 2


def test_an_id_from_another_card_is_refused_before_anything_is_written():
    with pytest.raises(RatingIdReused):
        rate_once(Stored(('other', {})), user_id='m', card_id='card', rating_id=uuid4(), write=lambda: pytest.fail('written'))


def test_a_page_that_sends_no_id_never_touches_the_new_table():
    cursor = Stored(None)
    assert rate_once(cursor, user_id='m', card_id='card', rating_id=None, write=lambda: {'saved': True}) == {'saved': True}
    assert not [query for query in cursor.queries if 'card_ratings' in query]


def client(user_id='nobody', **changed):
    """The two real routes, without loading the whole AI application."""
    async def verify_user(authorization):
        if authorization != 'Bearer fixture':
            raise HTTPException(status_code=401)
        return user_id

    app = FastAPI()
    names = {'review_flashcard', 'record_flashcard_review'}
    source = Path(__file__).resolve().parents[1] / 'api' / 'main.py'
    nodes = [node for node in ast.parse(source.read_text()).body if getattr(node, 'name', None) in names]
    assert len(nodes) == len(names)
    exec(compile(ast.Module(body=nodes, type_ignores=[]), str(source), 'exec'), dict(
        app=app, Optional=Optional, Header=Header, HTTPException=HTTPException, os=os, server_error=server_error, logger=logging.getLogger(__name__),
        verify_user=verify_user, RETIRED_CONCEPT_IDS=RETIRED_CONCEPT_IDS, ReviewCardRequest=ReviewCardRequest,
        ReviewCardResponse=ReviewCardResponse, SpacedRepetitionReviewRequest=SpacedRepetitionReviewRequest,
        RatingIdReused=RatingIdReused, rate_once=rate_once, quality_from_confidence=quality_from_confidence,
        upsert_spaced_repetition_review=upsert_spaced_repetition_review) | changed)
    return TestClient(app)


@pytest.mark.parametrize('bad', ['', 'not-an-id', 7])
@pytest.mark.parametrize('path, body', [
    ('/api/flashcards/review', {'card_id': 'c', 'deck_id': 'd', 'quality': 4}),
    ('/api/flashcards/decks/review', {'user_id': 'nobody', 'flashcard_id': 'c', 'confidence': 2}),
])
def test_a_malformed_id_is_refused_by_name_before_the_database(monkeypatch, path, body, bad):
    monkeypatch.setenv('DATABASE_URL', 'postgresql://127.0.0.1:1/never')
    refused = client().post(path, json={**body, 'rating_id': bad}, headers=SIGNED_IN)
    assert refused.status_code == 422
    assert refused.json()['detail'][0]['loc'] == ['body', 'rating_id']


class Member:
    """A made-up member with a saved deck of two cards, and both ways to rate a card."""
    def __init__(self, dsn, connection):
        self.id, self.db, self.dsn = f'rating-{uuid4()}', connection, dsn
        deck = self.one("INSERT INTO flashcard_decks (id, user_id, topic, title, card_type) VALUES (%s, %s, 'animals', 'Demo', 'custom') RETURNING id", str(uuid4()), self.id)
        self.cards = [str(self.one("INSERT INTO flashcards (deck_id, front, back) VALUES (%s, %s, 'demo') RETURNING id", deck, front)) for front in ('one', 'two')]

    def one(self, query, *values):
        return self.db.execute(query, values).fetchone()[0]

    def send(self, path, card, quality, rating_id=None, **changed):
        body = {'quality': quality, **({'rating_id': str(rating_id)} if rating_id else {})}
        body |= {'user_id': self.id, 'flashcard_id': self.cards[card], 'confidence': 2} if path == 'saved' else {'card_id': f'demo-{card}', 'deck_id': 'demo'}
        return client(self.id, **changed).post(f"/api/flashcards/{'decks/' if path == 'saved' else ''}review", json=body, headers=SIGNED_IN)

    def counted(self, path, card):
        """Times the schedule counted this card, and the older table too for a saved one."""
        name = f'v1:saved:{self.cards[card]}' if path == 'saved' else f'demo-{card}'
        times = [self.one('SELECT coalesce(max(total_reviews), 0) FROM spaced_repetition WHERE user_id = %s AND card_id = %s', self.id, name)]
        if path == 'saved':
            times.append(self.one('SELECT coalesce(max(times_reviewed), 0) FROM user_flashcard_progress WHERE user_id = %s AND flashcard_id::text = %s', self.id, self.cards[card]))
        assert len(set(times)) == 1, 'The two tables disagree'
        return times[0]

    def ids(self):
        return self.one('SELECT count(*) FROM card_ratings WHERE user_id = %s', self.id)

    def lock(self, path, *cards):
        """Hold the lock of these cards, as a rating being saved does."""
        holder = psycopg.connect(self.dsn)
        for card in cards:
            name = f'v1:saved:{self.cards[card]}' if path == 'saved' else f'demo-{card}'
            holder.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))', (f'{len(self.id)}:{self.id}{name}',))
        return holder

    def wait_until_blocked(self, count):
        """The requests have reached the database and wait there, so they really overlap."""
        deadline = datetime.now() + timedelta(seconds=10)
        while self.one("SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'") < count:
            assert datetime.now() < deadline, 'The requests never met'
            self.db.execute('SELECT pg_sleep(0.02)')


@pytest.fixture
def member(monkeypatch):
    dsn = os.getenv('RATING_TEST_DATABASE_URL')
    if not dsn:
        pytest.skip('Set RATING_TEST_DATABASE_URL to a disposable migrated local database')
    with psycopg.connect(dsn, autocommit=True) as connection:
        assert connection.info.host in ('localhost', '127.0.0.1', '/tmp'), 'Local database only'
        assert re.fullmatch(r'hafagpt_ratings_test\w*', connection.info.dbname), 'Disposable database only'
        monkeypatch.setenv('DATABASE_URL', dsn)
        member = Member(dsn, connection)
        try:
            yield member
        finally:
            for table in ('card_ratings', 'user_flashcard_progress', 'spaced_repetition', 'practice_days'):
                connection.execute(f'DELETE FROM {table} WHERE user_id = %s', (member.id,))
            connection.execute('DELETE FROM flashcards WHERE id::text = ANY(%s)', (member.cards,))
            connection.execute('DELETE FROM flashcard_decks WHERE user_id = %s', (member.id,))


both = pytest.mark.parametrize('path', ['curated', 'saved'])


@both
def test_a_rating_sent_again_gets_the_first_answer_and_counts_once(member, path):
    rating = uuid4()
    first, again = (member.send(path, 0, 4, rating) for _ in range(2))
    assert (first.status_code, again.status_code) == (200, 200)
    assert again.json() == first.json()
    assert member.counted(path, 0) == 1


@both
def test_two_copies_at_the_same_moment_count_once(member, path):
    rating, holder = uuid4(), member.lock(path, 0)
    with ThreadPoolExecutor(2) as pool:
        copies = [pool.submit(member.send, path, 0, 4, rating) for _ in range(2)]
        member.wait_until_blocked(2)
        holder.rollback()
        answers = [copy.result() for copy in copies]
    holder.close()
    assert [answer.status_code for answer in answers] == [200, 200]
    assert answers[0].json() == answers[1].json()
    assert (member.counted(path, 0), member.ids()) == (1, 1)


@both
def test_one_id_for_two_cards_at_once_saves_only_one_of_them(member, path):
    rating, holder = uuid4(), member.lock(path, 0, 1)
    with ThreadPoolExecutor(2) as pool:
        ratings = [pool.submit(member.send, path, card, 4, rating) for card in (0, 1)]
        member.wait_until_blocked(2)
        holder.rollback()
        answers = [rating.result().status_code for rating in ratings]
    holder.close()
    assert sorted(answers) == [200, 409]
    assert [member.counted(path, card) for card in (0, 1)] == [int(status == 200) for status in answers]


@both
def test_an_id_another_card_is_still_saving_is_refused_with_nothing_written(member, path):
    # Always the late way: the other card's rating is in, but not committed, so only its key can stop this one.
    rating = uuid4()
    with psycopg.connect(member.dsn) as other, ThreadPoolExecutor(1) as pool:
        other.execute("INSERT INTO card_ratings (user_id, rating_id, card_id, answer) VALUES (%s, %s, 'another', '{}')", (member.id, rating))
        late = pool.submit(member.send, path, 0, 4, rating)
        member.wait_until_blocked(1)
        other.commit()
        assert late.result().status_code == 409
    assert (member.counted(path, 0), member.ids()) == (0, 1)


@both
def test_a_quick_correction_counts_and_an_older_rating_sent_again_does_not_undo_it(member, path):
    again, good = uuid4(), uuid4()
    lost = member.send(path, 0, 1, again)
    member.send(path, 0, 5, good)
    due = member.one('SELECT next_review FROM spaced_repetition WHERE user_id = %s', member.id)
    assert member.send(path, 0, 1, again).json() == lost.json()
    assert member.one('SELECT next_review FROM spaced_repetition WHERE user_id = %s', member.id) == due
    assert member.counted(path, 0) == 2


@both
def test_a_page_without_ids_counts_every_request_as_before(member, path):
    assert [member.send(path, 0, 4).status_code for _ in range(2)] == [200, 200]
    assert (member.counted(path, 0), member.ids()) == (2, 0)


@both
def test_a_rating_that_failed_keeps_no_id_so_it_can_be_sent_again(member, path):
    def fails(cursor, **rating):
        upsert_spaced_repetition_review(cursor, **rating)
        raise RuntimeError('The database went away')
    rating = uuid4()
    assert member.send(path, 0, 4, rating, upsert_spaced_repetition_review=fails).status_code == 500
    assert (member.counted(path, 0), member.ids()) == (0, 0)
    assert member.send(path, 0, 4, rating).status_code == 200
    assert (member.counted(path, 0), member.ids()) == (1, 1)


def test_a_card_of_someone_else_keeps_no_id(member):
    member.cards[0] = str(uuid4())
    assert member.send('saved', 0, 4, uuid4()).status_code == 404
    assert member.ids() == 0


def test_the_answer_kept_is_only_what_the_page_was_told(member):
    member.send('saved', 0, 4, uuid4())
    member.send('curated', 0, 4, uuid4())
    kept = [set(answer) for answer, in member.db.execute('SELECT answer FROM card_ratings WHERE user_id = %s ORDER BY card_id DESC', (member.id,))]
    assert kept == [{'next_review', 'message', 'days_until_next', 'interval_days'}, {
        'card_id', 'deck_id', 'quality', 'is_correct', 'easiness_factor', 'interval_days', 'repetition',
        'next_review', 'total_reviews', 'correct_count', 'incorrect_count'}]


def test_a_saved_card_says_when_the_schedule_brings_it_back(member):
    # Two pages rate one card. Each hears what its own rating scheduled, also when it asks again.
    first, second = uuid4(), uuid4()
    assert member.send('saved', 0, 4, first).json()['interval_days'] == 1
    assert member.send('saved', 0, 4, second).json()['interval_days'] == 6
    assert member.one('SELECT interval FROM spaced_repetition WHERE user_id = %s', member.id) == 6
    assert member.send('saved', 0, 4, first).json()['interval_days'] == 1


def test_ids_older_than_a_month_go_with_the_next_rating(member):
    for age in (31, 29):
        member.db.execute("INSERT INTO card_ratings VALUES (%s, %s, 'old', '{}', now() - make_interval(days => %s))", (member.id, uuid4(), age))
    member.send('curated', 0, 4, uuid4())
    assert member.ids() == 2


def test_the_old_ids_of_another_member_stay(member):
    other = f'rating-{uuid4()}'
    try:
        for owner in (member.id, other):
            member.db.execute("INSERT INTO card_ratings VALUES (%s, %s, 'old', '{}', now() - interval '60 days')", (owner, uuid4()))
        member.send('curated', 0, 4, uuid4())
        assert member.ids() == 1  # Only the new one
        assert member.one('SELECT count(*) FROM card_ratings WHERE user_id = %s', other) == 1
    finally:
        member.db.execute('DELETE FROM card_ratings WHERE user_id = %s', (other,))
