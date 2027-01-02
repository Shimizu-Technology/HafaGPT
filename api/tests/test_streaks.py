"""What makes a day count, before and from the day of the new rule, and that no run gets shorter.

The first tests need nothing. The rest use the real routes and every real migration:
RATING_TEST_DATABASE_URL names a disposable local database that has had `alembic upgrade head`.
Each test uses a made-up member of its own and removes them afterwards.
"""
import ast
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, time, timedelta
import itertools
import logging
import os
from pathlib import Path
import re
import sys
import time as clock
from typing import Optional
from unittest.mock import MagicMock
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.testclient import TestClient
import psycopg
import pytest

from api import learning_attempts, quiz_evidence, spaced_repetition, streaks
from api.server_errors import server_error
from scripts import compare_streaks

#: A date of the tests' own, so that they give the same result before, on and after the day of the release.
#: It is long past because a lesson is stamped with the real time, and a start before START counts as a day.
START = date(2026, 1, 12)
GUAM = ZoneInfo('Pacific/Guam')


@pytest.fixture(autouse=True)
def the_new_rule_starts(monkeypatch):
    monkeypatch.setattr(streaks, 'SAVED_WORK_FROM', START)


def ago(today, *numbers):
    return [today - timedelta(days=number) for number in numbers]


@pytest.mark.parametrize('days_ago, now, best', [
    ([], 0, 0), ([0], 1, 1), ([1], 1, 1), ([2], 0, 1),
    ([0, 1, 2], 3, 3), ([1, 2], 2, 2),
    ([0, 2, 3], 3, 3),        # One missed day
    ([0, 2, 4, 6], 4, 4),     # One each time
    ([0, 3, 4, 5], 1, 3),     # Two missed days end it
    ([3, 4, 5, 6], 0, 4),
])
def test_days_in_a_row(days_ago, now, best):
    assert streaks.count_days(ago(START, *days_ago), START) == {'current_streak': now, 'longest_streak': best}


def test_no_pattern_of_days_gives_a_smaller_number_than_before():
    """Every possible two weeks."""
    for pattern in itertools.product((False, True), repeat=14):
        days = ago(START, *(number for number, used in enumerate(pattern) if used))
        new = streaks.count_days(days, START)
        now, best = compare_streaks.old_progress(days, START)
        assert new['current_streak'] == compare_streaks.old_my_day(days, START) >= now
        assert new['longest_streak'] >= max(best, new['current_streak'])


def test_both_pages_read_the_same_function():
    source = (Path(__file__).resolve().parents[1] / 'api' / 'main.py').read_text()
    assert len(re.findall(r'\bread_streak\(cursor, user_id\)', source)) == 2
    assert 'combined_activities' not in source and 'current_streak' not in re.sub(r'- current_streak:.*', '', source)


def route(user_id, *names, **more):
    """Real routes, without loading the whole AI application."""
    async def verify_user(_authorization):
        return user_id

    app = FastAPI()
    source = Path(__file__).resolve().parents[1] / 'api' / 'main.py'
    nodes = [node for node in ast.parse(source.read_text()).body if getattr(node, 'name', None) in names]
    assert len(nodes) == len(names)
    exec(compile(ast.Module(body=nodes, type_ignores=[]), str(source), 'exec'), dict(
        app=app, Optional=Optional, Header=Header, Query=Query, HTTPException=HTTPException, os=os, datetime=datetime,
        logger=logging.getLogger(__name__), server_error=server_error, verify_user=verify_user, read_streak=streaks.read_streak,
        record_practice_day=streaks.record_practice_day, LESSON_STEPS_THAT_COUNT=streaks.LESSON_STEPS_THAT_COUNT) | more)
    return TestClient(app)


class Member:
    def __init__(self, dsn, connection, monkeypatch):
        self.id, self.dsn, self.db, self.monkeypatch = f'streak-{uuid4()}', dsn, connection, monkeypatch

    def today(self, day):
        self.monkeypatch.setattr(streaks, 'get_guam_date', lambda: day)
        return self

    def used(self, day, **counts):
        """A message, or a game or quiz that was started."""
        for kind, count in counts.items():
            self.db.execute(f'''INSERT INTO user_daily_usage (user_id, usage_date, {kind}_count) VALUES (%s, %s, %s)
                ON CONFLICT (user_id, usage_date) DO UPDATE SET {kind}_count = EXCLUDED.{kind}_count''', (self.id, day, count))

    def saved(self, kind, day, at=time(12)):
        values = dict(user_id=self.id, category_id='greetings', created_at=datetime.combine(day, at, GUAM), score=3)
        values |= {'game_results': dict(game_type='sound_match', time_seconds=30, stars=2),
            'quiz_results': dict(total=5, percentage=60)}[kind]
        self.db.execute(f"INSERT INTO {kind} ({', '.join(values)}) VALUES ({', '.join(['%s'] * len(values))})", tuple(values.values()))

    def lesson(self, topic, started, completed=None):
        noon = [day and datetime.combine(day, time(12), GUAM) for day in (started, completed)]
        self.db.execute('INSERT INTO user_topic_progress (user_id, topic_id, started_at, completed_at) VALUES (%s, %s, %s, %s)', (self.id, topic, *noon))

    def practice(self, *days):
        for day in days:
            self.db.execute('INSERT INTO practice_days (user_id, day) VALUES (%s, %s)', (self.id, day))

    def days(self):
        return [row[0] for row in self.db.execute('SELECT day FROM practice_days WHERE user_id = %s ORDER BY day', (self.id,))]

    def streak(self):
        return route(self.id, 'get_user_streak').get('/api/streaks/me').raise_for_status().json()

    def rate(self, card='a'):
        with psycopg.connect(self.dsn) as connection, connection.cursor() as cursor:
            spaced_repetition.upsert_spaced_repetition_review(cursor, user_id=self.id, card_id=card, deck_id='d', quality=4)

    def step(self, action, topic='greetings', **values):
        return route(self.id, 'update_topic_progress', ALL_TOPICS=[{'id': 'greetings'}], BEGINNER_PATH=[], INTERMEDIATE_PATH=[],
            ADVANCED_PATH=[]).post(f'/api/learning/progress/{topic}', params={'action': action, **values})


TABLES = ('practice_days', 'user_daily_usage', 'user_topic_progress', 'game_results', 'quiz_results', 'spaced_repetition')


@pytest.fixture
def member(monkeypatch):
    dsn = os.getenv('RATING_TEST_DATABASE_URL')
    if not dsn:
        pytest.skip('Set RATING_TEST_DATABASE_URL to a disposable migrated local database')
    with psycopg.connect(dsn, autocommit=True) as connection:
        assert connection.info.host in ('localhost', '127.0.0.1', '/tmp'), 'Local database only'
        assert re.fullmatch(r'hafagpt_ratings_test\w*', connection.info.dbname), 'Disposable database only'
        monkeypatch.setenv('DATABASE_URL', dsn)
        member = Member(dsn, connection, monkeypatch)
        try:
            yield member
        finally:
            for table in TABLES:
                connection.execute(f'DELETE FROM {table} WHERE user_id = %s', (member.id,))


# One thing on one day, and whether that day counts before the date and from it.
KINDS = {
    'a message to the tutor': (lambda who, day: who.used(day, chat=1), True, True),
    'a message given back': (lambda who, day: who.used(day, chat=0), False, False),
    'a game only started': (lambda who, day: who.used(day, game=1), True, False),
    'a quiz only started': (lambda who, day: who.used(day, quiz=1), True, False),
    'a lesson only opened': (lambda who, day: who.lesson('greetings', day), True, False),
    'a lesson finished for the first time': (lambda who, day: (who.lesson('greetings', day - timedelta(days=9), day), who.practice(day)), True, True),
    'a saved game': (lambda who, day: (who.used(day, game=1), who.saved('game_results', day)), True, True),
    'a saved quiz': (lambda who, day: (who.used(day, quiz=1), who.saved('quiz_results', day)), True, True),
    'a rated card or a lesson again': (lambda who, day: who.practice(day), False, True),
}


@pytest.mark.parametrize('kind', KINDS)
@pytest.mark.parametrize('new', [False, True], ids=['the day before', 'the first day'])
def test_what_makes_a_day_count(member, kind, new):
    do, *counts = KINDS[kind]
    day = START if new else START - timedelta(days=1)
    do(member.today(day), day)
    answer = member.streak()
    assert (answer['current_streak'], answer['is_today_active']) == ((1, True) if counts[new] else (0, False))
    assert answer['saved_work_counts'] is new
    assert answer['last_activity_date'] == (str(day) if counts[new] else None)


def test_a_day_of_the_old_rule_still_counts_long_after(member):
    """Only opened or started, every day up to the date. From then on only saved work."""
    before = ago(START, 4, 3, 2, 1)
    member.lesson('greetings', before[0])
    member.used(before[1], game=1)
    member.used(before[2], quiz=1)
    member.lesson('colors', before[3])
    member.today(START)
    assert member.streak()['current_streak'] == 4  # Nothing yet today
    member.saved('game_results', START)
    member.practice(START + timedelta(days=1))
    member.saved('quiz_results', START + timedelta(days=2))
    assert member.today(START + timedelta(days=2)).streak()['current_streak'] == 7
    later = member.today(START + timedelta(days=60)).streak()
    assert (later['current_streak'], later['longest_streak'], later['last_activity_date']) == (0, 7, None)


def test_work_saved_before_the_date_doesnt_add_days_to_the_old_rule(member):
    member.today(START).practice(START - timedelta(days=1))
    assert member.streak()['current_streak'] == 0


@pytest.mark.parametrize('kind', ['game_results', 'quiz_results'])
def test_a_day_begins_at_midnight_in_guam(member, kind):
    member.saved(kind, START - timedelta(days=1), time(23, 59, 59))  # Saved only, so the old rule doesn't know it
    assert member.today(START).streak()['longest_streak'] == 0
    member.saved(kind, START, time(0))
    answer = member.streak()
    assert answer['current_streak'] == 1 and answer['today_activities'][{'game_results': 'games', 'quiz_results': 'quizzes'}[kind]] == 1


def test_what_was_done_today(member):
    day = START - timedelta(days=1)
    for today in (day, START):
        member.used(today, chat=2, game=3, quiz=1)
        member.saved('game_results', today)
    member.lesson('greetings', day)
    assert member.today(day).streak()['today_activities'] == {'chat': 2, 'games': 3, 'quizzes': 1, 'learning': 1}
    member.practice(START)
    assert member.today(START).streak()['today_activities'] == {'chat': 2, 'games': 1, 'quizzes': 0, 'learning': 1}


def test_another_members_days_stay_theirs(member):
    member.today(START).practice(START)
    member.saved('game_results', START)
    member.id, mine = f'streak-{uuid4()}', member.id
    assert member.streak()['longest_streak'] == 0
    member.id = mine


def test_a_rated_card_is_kept_for_its_day_and_rating_it_again_loses_nothing(member):
    for day in ago(START, 0, -1, -2):
        member.today(day).rate()
    assert member.days() == ago(START, 0, -1, -2)
    assert member.streak()['current_streak'] == 3
    member.rate('b')
    assert len(member.days()) == 3


def test_a_lesson_step_is_a_day_each_time_and_opening_it_is_not(member):
    for day in ago(START, 0, -1):
        assert member.today(day).step('start').status_code == 200
        assert day not in member.days()
        assert member.step('flashcard_viewed', flashcards_count=5).status_code == 200
        assert day in member.days()
    member.today(START + timedelta(days=2)).step('quiz_completed', quiz_score=20)
    assert member.streak()['current_streak'] == 3
    assert member.step('dance').status_code == 400 and member.step('quiz_completed').status_code == 400
    assert len(member.days()) == 3


def test_cards_seen_are_counted_and_make_no_day(member):
    """Skipped after one card, left halfway, or an old quiz opened again and closed."""
    member.today(START)
    for seen, most in ((1, 1), (6, 6), (4, 6)):
        assert member.step('cards_seen', flashcards_count=seen).json()['progress']['flashcards_viewed'] == most
    assert member.step('cards_seen').status_code == 400 and member.step('cards_seen', flashcards_count=0).status_code == 400
    assert member.days() == [] and member.streak()['is_today_active'] is False
    assert member.step('flashcard_viewed', flashcards_count=12).json()['progress']['flashcards_viewed'] == 12
    member.step('cards_seen', flashcards_count=12)
    assert member.days() == [START] and member.streak()['current_streak'] == 1


WEB = Path(__file__).resolve().parents[2] / 'web' / 'src'
#: What the site may send for a lesson, and whether it makes a day. A new one is decided here first.
LESSON_STEPS = {'start': False, 'cards_seen': False, 'flashcard_viewed': True, 'quiz_completed': True}


def lesson_steps():
    """The steps of a lesson that the site sends."""
    sources = [path.read_text() for path in [*WEB.rglob('*.ts'), *WEB.rglob('*.tsx')] if '.test.' not in path.name]
    return {step for source in sources if '/api/learning/progress/' in source or 'useUpdateProgress' in source
            for step in re.findall(r"\baction: '(\w+)'", source)}


def test_the_site_and_the_server_agree_on_what_a_step_of_a_lesson_is():
    """The two are released apart, so this is the place where they meet."""
    sent = lesson_steps()
    assert {'start', 'flashcard_viewed', 'quiz_completed'} <= sent <= set(LESSON_STEPS), 'Say in LESSON_STEPS whether it makes a day'
    assert set(streaks.LESSON_STEPS_THAT_COUNT) == {step for step, makes_a_day in LESSON_STEPS.items() if makes_a_day}


def test_the_server_knows_every_step_the_site_sends(monkeypatch):
    """Without a database, so that it also runs where there is none."""
    import psycopg2
    connection = MagicMock()
    connection.cursor.return_value.fetchone.return_value = ('greetings', None, None, 0, 3, None)
    monkeypatch.setattr(psycopg2, 'connect', lambda _url: connection)
    for step in sorted(LESSON_STEPS):
        days = []
        answer = route('member', 'update_topic_progress', ALL_TOPICS=[{'id': 'greetings'}], BEGINNER_PATH=[], INTERMEDIATE_PATH=[],
            ADVANCED_PATH=[], record_practice_day=lambda _cursor, member: days.append(member)).post(
            '/api/learning/progress/greetings', params={'action': step, 'flashcards_count': 3, 'quiz_score': 80})
        assert answer.status_code == 200, step
        assert days == (['member'] if LESSON_STEPS[step] else []), step


def test_what_a_closing_page_sends_makes_no_day():
    """It goes out however the cards end, so it says nothing about a finished deck."""
    for path in [*WEB.rglob('*.ts'), *WEB.rglob('*.tsx')]:
        for call in re.split(r'(?=new URLSearchParams\()', path.read_text())[1:]:
            step = re.match(r"new URLSearchParams\(\{ action: '(\w+)'", call)
            if step and 'keepalive' in call and '.test.' not in path.name:
                assert LESSON_STEPS[step[1]] is False, f'{path.name}: {step[1]}'


def test_two_saves_at_once_leave_one_row_and_both_are_kept(member):
    member.today(START)
    with psycopg.connect(member.dsn) as first, ThreadPoolExecutor() as pool:
        streaks.record_practice_day(first.cursor(), member.id)
        others = [pool.submit(member.rate, card) for card in 'abc']
        while member.db.execute("SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'").fetchone()[0] < 3:
            member.db.execute('SELECT pg_sleep(0.02)')
        first.commit()
        for other in others:
            other.result(timeout=10)
    assert member.days() == [START]
    assert member.db.execute('SELECT count(*) FROM spaced_repetition WHERE user_id = %s', (member.id,)).fetchone()[0] == 3


def test_work_that_fails_leaves_no_day(member):
    member.today(START)
    with pytest.raises(ZeroDivisionError), psycopg.connect(member.dsn) as connection, connection.cursor() as cursor:
        spaced_repetition.upsert_spaced_repetition_review(cursor, user_id=member.id, card_id='a', deck_id='d', quality=4)
        raise ZeroDivisionError
    assert member.days() == []


@pytest.mark.parametrize('driver', ['psycopg', 'psycopg2'])
def test_a_day_that_cant_be_written_never_stops_the_save(member, monkeypatch, caplog, driver):
    """As if the table weren't there. Saved cards use one driver, and lessons and our own cards the other."""
    connect = __import__(driver).connect
    monkeypatch.setattr(streaks, 'get_guam_date', lambda: 'not a day')
    connection = connect(member.dsn)
    with connection, connection.cursor() as cursor:
        answer = spaced_repetition.upsert_spaced_repetition_review(cursor, user_id=member.id, card_id='a', deck_id='d', quality=4)
    connection.close()
    assert answer['total_reviews'] == 1
    assert member.db.execute('SELECT count(*) FROM spaced_repetition WHERE user_id = %s', (member.id,)).fetchone()[0] == 1
    assert member.step('flashcard_viewed').status_code == 200
    assert member.days() == []
    assert 'A practice day was not kept' in caplog.text and member.id not in caplog.text


def test_games_and_quizzes_are_saved_without_the_new_table():
    """Their results have a date of their own, so nothing new happens when they are saved."""
    for module in (learning_attempts, quiz_evidence):
        assert 'practice_day' not in Path(module.__file__).read_text()


def compared(member, capsys, name=None):
    with psycopg.connect(member.dsn) as connection:
        name = name or connection.info.dbname
    return compare_streaks.main(['--database', name]), capsys.readouterr().out


def test_the_comparison_counts_up_and_names_nobody(member, monkeypatch, capsys):
    today = START - timedelta(days=3)
    monkeypatch.setattr(compare_streaks, 'get_guam_date', lambda: today)
    for day in ago(today, 0, 1, 3, 4, 5):  # One missed day: My day said 5, Progress 2, and its longest 3
        member.used(day, chat=1)
    code, said = compared(member, capsys)
    assert code == 0 and 'No number goes down.' in said and member.id not in said
    assert re.search(r'^My day: +0 up, \d+ same, 0 down$', said, re.M)
    assert re.search(r'^Progress: +[1-9]\d* up, \d+ same, 0 down$', said, re.M)
    assert re.search(r'^Progress, longest run: +[1-9]\d* up, \d+ same, 0 down$', said, re.M)


@pytest.mark.parametrize('late', [0, 1])
def test_the_comparison_stops_a_date_that_has_come(member, monkeypatch, capsys, late):
    monkeypatch.setattr(compare_streaks, 'get_guam_date', lambda: START + timedelta(days=late))
    code, said = compared(member, capsys)
    assert code == 1 and 'has to start later than today' in said


def test_the_comparison_stops_when_a_number_would_go_down(member, monkeypatch, capsys):
    """Someone who only opened a lesson today, on a date that has already come."""
    monkeypatch.setattr(compare_streaks, 'get_guam_date', lambda: START)
    member.lesson('greetings', START)
    code, said = compared(member, capsys)
    assert code == 1 and 'A number would go down.' in said and 'STOP: do not release.' in said


def test_the_comparison_reads_only_the_database_it_was_told(member, capsys):
    code, said = compared(member, capsys, 'another')
    assert code == 2 and 'Nothing was read.' in said


def test_the_comparison_runs_before_the_migration_and_cannot_write(member, monkeypatch, capsys):
    monkeypatch.setattr(compare_streaks, 'get_guam_date', lambda: START - timedelta(days=1))
    monkeypatch.setattr(streaks, 'SAVED_DAYS', 'this table is not there yet')
    member.used(START - timedelta(days=1), chat=1)
    assert compared(member, capsys)[0] == 0
    monkeypatch.setattr(compare_streaks, 'MEMBERS', f"INSERT INTO practice_days (user_id, day) VALUES ('{member.id}', now()) RETURNING user_id")
    with pytest.raises(psycopg.errors.ReadOnlySqlTransaction):
        compared(member, capsys)


@pytest.mark.parametrize('name', ['get_user_streak', '_fetch_homepage_data'])
def test_a_streak_that_cant_be_read_says_nothing_about_the_member(monkeypatch, caplog, name):
    """The database repeats the query in its error, and the member is in it."""
    member = 'user_who_asked'

    def unreadable(_cursor, user_id):
        raise RuntimeError(f"relation \"practice_days\" does not exist WHERE user_id = '{user_id}'")

    connection = MagicMock()
    connection.__enter__.return_value = connection
    monkeypatch.setitem(sys.modules, 'psycopg2', MagicMock(connect=lambda *_a, **_k: connection))
    if name == 'get_user_streak':
        answer = route(member, name, read_streak=unreadable).get('/api/streaks/me')
        assert answer.status_code == 500
        assert answer.json()['detail'].startswith('Your streak could not be read. Please try again. If it happens again')
    else:
        source = (Path(__file__).resolve().parents[1] / 'api' / 'main.py').read_text()
        node = next(node for node in ast.parse(source).body if getattr(node, 'name', None) == name)
        others = {found.id: MagicMock() for found in ast.walk(node) if isinstance(found, ast.Name) and found.id.startswith(('_fetch', '_build'))}
        scope = dict(time=clock, logger=logging.getLogger(__name__), read_streak=unreadable, **others)
        exec(compile(ast.Module(body=[node], type_ignores=[]), name, 'exec'), scope)
        assert scope[name](member, 'unused')['streak'] is None
    assert 'RuntimeError' in caplog.text
    assert member not in caplog.text and 'practice_days' not in caplog.text


@pytest.mark.parametrize('opened_first', [True, False])
@pytest.mark.parametrize('scores, best, finished', [
    ([0], 0, False), ([0, 0], 0, False), ([0, 50], 50, False), ([50, 0], 50, False),
    ([0, 80], 80, True), ([80, 0, 60], 80, True), ([69], 69, False), ([70, 90, 85], 90, True),
])
def test_a_lessons_best_score_is_kept_from_the_first_quiz_on(member, opened_first, scores, best, finished):
    """Also when that first one had nothing right. A lower score never takes its place, and 70% finishes the lesson."""
    member.today(START)
    if opened_first:
        assert member.step('start').json()['progress']['best_quiz_score'] is None
    for score in scores:
        answer = member.step('quiz_completed', quiz_score=score).raise_for_status().json()
    assert answer['progress']['best_quiz_score'] == best
    assert answer['is_completed'] is finished and (answer['progress']['completed_at'] is not None) is finished
