"""Deleting an account removes everything of the member's and nothing of anyone else's."""
import ast
import asyncio
import json
import logging
import os
import re
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi import HTTPException, Request
from starlette.concurrency import run_in_threadpool

from api import account_deletion, upload_storage
from api.account_deletion import ACTED, DELETED_ACCOUNT, OWNED, delete_account_data

API = Path(__file__).resolve().parents[1]
GONE, STAYS = 'user_gone_1', 'user_stays_1'
LISTED = {(table, 'user_id') for table in (*OWNED, 'speech_daily_usage')} | {('members', 'member_id')} | set(ACTED)
SOMEONE = r'(user_id|owner_id|member_id|account_id|\w+_by)'


# Without a database, so these also run in CI.

def test_every_table_that_names_an_account_is_listed():
    """Reads the migration files for the usual ways to add a column. The database test below checks the real ones."""
    found = set()
    for path in (API / 'alembic' / 'versions').glob('*.py'):
        for node in ast.parse(path.read_text()).body:
            if getattr(node, 'name', None) != 'upgrade':
                continue
            for call in (item for item in ast.walk(node) if isinstance(item, ast.Call)):
                name = getattr(call.func, 'attr', '')
                if name in ('create_table', 'add_column') and isinstance(call.args[0], ast.Constant):
                    found |= {(call.args[0].value, column.args[0].value) for column in ast.walk(call)
                        if isinstance(column, ast.Call) and getattr(column.func, 'attr', '') == 'Column'
                        and re.fullmatch(SOMEONE, str(column.args[0].value))}
            text = path.read_text()
            for table, columns in re.findall(r'CREATE TABLE (?:IF NOT EXISTS )?(\w+) \((.*?)\n\s*\)', text, re.S):
                found |= {(table, column) for column in re.findall(rf'(?:^|,|\()\s*{SOMEONE}\s+(?:TEXT|VARCHAR)', columns, re.M)}
    assert len(found) > 20
    assert found - LISTED == set()


def webhook(monkeypatch, remove):
    node = next(n for n in ast.parse((API / 'api' / 'main.py').read_text()).body if getattr(n, 'name', None) == 'clerk_webhook')
    node.decorator_list = []
    names = dict(Request=Request, HTTPException=HTTPException, json=json, logger=logging.getLogger('deletion-test'),
        CLERK_WEBHOOK_SECRET=None, is_production_environment=lambda: False, run_in_threadpool=run_in_threadpool,
        delete_account_data=remove)
    exec(compile(ast.Module(body=[node], type_ignores=[]), 'main.py', 'exec'), names)

    async def body():
        return json.dumps({'type': 'user.deleted', 'data': {'id': GONE}}).encode()
    return asyncio.run(names['clerk_webhook'](SimpleNamespace(body=body, headers={})))


def test_the_event_is_answered_once_the_data_is_gone(monkeypatch, caplog):
    remove = Mock(return_value={'conversations': 2})
    with caplog.at_level(logging.INFO):
        assert webhook(monkeypatch, remove) == {'received': True, 'processed': True, 'event_type': 'user.deleted'}
    remove.assert_called_once_with(GONE)
    assert GONE not in caplog.text


def test_a_failed_deletion_is_not_answered_as_done(monkeypatch, caplog):
    with pytest.raises(HTTPException) as failed, caplog.at_level(logging.INFO):
        webhook(monkeypatch, Mock(side_effect=RuntimeError(f'{GONE} someone@example.test')))
    assert failed.value.status_code == 503 and failed.value.detail == 'Account data not deleted'
    assert GONE not in caplog.text and 'example.test' not in caplog.text


def test_no_account_named_touches_nothing():
    connect = Mock()
    with pytest.raises(ValueError):
        delete_account_data('', connect)
    connect.assert_not_called()


# Against every real migration. ACCOUNT_DELETION_TEST_DATABASE_URL names a disposable
# local database that has had `alembic upgrade head`; everything here is rolled back.

@pytest.fixture
def database():
    dsn = os.getenv('ACCOUNT_DELETION_TEST_DATABASE_URL')
    if not dsn:
        pytest.skip('Set ACCOUNT_DELETION_TEST_DATABASE_URL to a disposable migrated local database')
    import psycopg
    connection = psycopg.connect(dsn)
    assert connection.info.host in ('localhost', '127.0.0.1', '/tmp'), 'Local database only'
    assert 'privacy' in connection.info.dbname, 'Disposable database only'
    connection.execute('SAVEPOINT everything')
    try:
        yield connection
    finally:
        connection.rollback()
        connection.close()


class Kept:
    """The one connection, with commits and rollbacks kept inside the test's own transaction."""
    def __init__(self, connection):
        self.connection, self.log = connection, []
        connection.execute('SAVEPOINT step')

    def cursor(self):
        return self.connection.cursor()

    def commit(self):
        self.log.append('commit')
        self.connection.execute('RELEASE SAVEPOINT step')
        self.connection.execute('SAVEPOINT step')

    def rollback(self):
        self.log.append('rollback')
        self.connection.execute('ROLLBACK TO SAVEPOINT step')

    def close(self):
        self.log.append('close')


def upload(user, name):
    return f's3://private-test/uploads/{user}/{name}'


def fill(connection, user):
    """One of everything for this member, filling whatever else a table requires."""
    run = connection.execute
    chat, word = f'{user}-chat', f'word-{user[5]}'  # The site's own records don't carry the ID in their names
    columns = {}
    for table, column, kind, needed in run('''SELECT table_name, column_name, data_type,
            is_nullable = 'NO' AND is_identity = 'NO' AND column_default IS NULL FROM information_schema.columns
            WHERE table_schema = 'public' ''').fetchall():
        columns.setdefault(table, {})[column] = (kind, needed)

    def value(kind):
        if kind in ('text', 'character varying'):
            return uuid4().hex[:16]
        return {'uuid': str(uuid4()), 'boolean': True, 'date': '2026-12-31', 'bytea': b'x',
            'jsonb': '{}'}.get(kind, '2026-12-31' if 'timestamp' in kind else 1)

    def add(table, **given):
        row = {column: value(kind) for column, (kind, needed) in columns[table].items() if needed} | given
        run(f"INSERT INTO {table} ({', '.join(row)}) VALUES ({', '.join(['%s'] * len(row))})", list(row.values()))

    def last(table):
        return run(f'SELECT id FROM {table} WHERE user_id = %s', (user,)).fetchone()[0]
    add('conversations', id=chat, user_id=user)
    files = json.dumps([{'url': upload(user, 'one')}, {'url': 'https://old.example.test/public'}, {}])
    add('conversation_logs', user_id=user, conversation_id=chat, image_url=upload(user, 'one'), file_urls=files)
    add('conversation_logs', user_id=user, conversation_id=None, image_url=upload(user, 'two'))  # No conversation
    add('conversation_logs', user_id=None, conversation_id=chat, image_url=upload(user, 'three'))
    add('message_feedback', user_id=user, conversation_id=None, feedback_type='up')
    add('message_feedback', user_id=None, conversation_id=chat, feedback_type='down', user_query=f'{user} asked')
    add('shared_conversations', user_id=user, conversation_id=chat, id=f'{user}-share', share_id=f'{user}-link')
    add('chat_requests', user_id=user, pending_id=f'pending_{user}')
    add('quiz_results', user_id=user)
    add('quiz_answers', quiz_result_id=last('quiz_results'))
    add('game_results', user_id=user)
    add('learning_attempts', user_id=user, game_result_id=last('game_results'), duration_bucket='unknown',
        evidence_scope='topic', source='today')
    add('flashcard_decks', user_id=user)
    add('flashcards', deck_id=last('flashcard_decks'))
    card = run('SELECT id FROM flashcards WHERE deck_id = %s', (last('flashcard_decks'),)).fetchone()[0]
    add('user_flashcard_progress', user_id=user, flashcard_id=card)
    for table in ('tutor_usage_reservations', 'user_daily_usage', 'spaced_repetition', 'xp_history', 'user_xp',
            'lesson_concept_exposures', 'user_topic_progress', 'card_ratings', 'practice_days'):
        add(table, user_id=user, **({'usage_type': 'chat', 'state': 'reserved'} if table == 'tutor_usage_reservations' else {}))
    add('speech_daily_usage', user_id=user, characters=5)
    add('site_settings', key=word, updated_by=user)
    add('audio_pilot_items', word=word, created_by=user)
    add('audio_candidates', word=word, input_mode='original', created_by=user, status='approved', reviewed_by=user,
        native_review_confirmed=True, reviewer_name='Demo Reviewer', dialect='Guam', reviewed_at='2026-12-31')
    candidate = run('SELECT id FROM audio_candidates WHERE word = %s', (word,)).fetchone()[0]
    add('audio_publications', word=word, candidate_id=candidate, published_by=user)
    add('members', member_id=user, is_admin=True)
    add('member_changes', changed_by=user, member_id=user, field='is_admin', old_value=False, new_value=True)


def rows(connection):
    """Every row of every table, as text."""
    tables = [name for name, in connection.execute("SELECT tablename FROM pg_tables WHERE schemaname = 'public'").fetchall()]
    return {table: sorted(text for text, in connection.execute(f'SELECT t::text FROM {table} t').fetchall()) for table in tables}


@pytest.fixture
def members(database, monkeypatch):
    fill(database, STAYS)
    monkeypatch.setenv('AWS_PRIVATE_UPLOADS_BUCKET', 'private-test')
    monkeypatch.setattr(account_deletion, 'delete_private_upload_references', Mock(return_value=3))
    return database


def test_every_real_column_that_names_an_account_is_listed(database):
    found = {(table, column) for table, column in database.execute('''SELECT table_name, column_name
        FROM information_schema.columns WHERE table_schema = 'public' ''').fetchall() if re.fullmatch(SOMEONE, column)}
    assert len(found) > 20
    assert found - LISTED == set()


def test_nothing_of_the_members_is_left_and_nothing_of_anyone_elses_is_touched(members):
    others = rows(members)
    fill(members, GONE)
    before = rows(members)
    unfilled = {table for table in before if before[table] == others[table]}
    assert not unfilled & {table for table, _ in LISTED}, 'fill() has to write to every listed table'
    kept = Kept(members)
    delete_account_data(GONE, lambda: kept)
    after = rows(members)
    assert [(table, row) for table, found in after.items() for row in found if GONE in row] == []
    # Only the site's own records and the day's speech total differ from a site that never had the member.
    differs = {table for table in after if after[table] != others[table]}
    assert differs == {'site_settings', 'audio_pilot_items', 'audio_candidates', 'audio_publications', 'speech_daily_usage',
        'member_changes'}
    for table, column in ACTED:
        assert members.execute(f'SELECT count(*) FROM {table} WHERE {column} = %s', (DELETED_ACCOUNT,)).fetchone() == (1,)
    assert members.execute('SELECT user_id, characters FROM speech_daily_usage ORDER BY 1').fetchall() == [
        ('deleted-accounts', 5), (STAYS, 5)]
    assert kept.log == ['commit', 'commit', 'close']
    # Clerk may send it twice.
    assert not any(count for name, count in delete_account_data(GONE, lambda: Kept(members)).items() if name != 'uploads')
    assert rows(members) == after


def test_the_members_files_go_and_only_theirs(members):
    fill(members, GONE)
    delete_account_data(GONE, lambda: Kept(members))
    asked = account_deletion.delete_private_upload_references.call_args.args[0]
    assert {name for name in asked if name.startswith('s3://')} == {upload(GONE, name) for name in ('one', 'two', 'three')}


@pytest.mark.parametrize('part', ['delete_private_upload_references', 'forget_member'])
def test_a_failure_leaves_the_database_as_it_was(members, monkeypatch, part):
    fill(members, GONE)
    before, kept = rows(members), Kept(members)
    monkeypatch.setattr(account_deletion, part, Mock(side_effect=RuntimeError('service')))
    with pytest.raises(RuntimeError):
        delete_account_data(GONE, lambda: kept)
    assert rows(members) == before
    assert kept.log == ['commit', 'rollback', 'close']


class Storage:
    """Stands in for the private bucket. Like S3, removing a file that is already gone is no error."""
    def __init__(self, *addresses, works=99):
        self.files, self.works = set(addresses), works

    def delete_object(self, Bucket, Key):
        if not self.works:
            raise ConnectionError('storage is down')
        self.works -= 1
        self.files.discard(f's3://{Bucket}/{Key}')


@pytest.fixture
def storage(database, monkeypatch):
    """Two members in the database, and every file any row points to in the storage."""
    monkeypatch.setenv('AWS_PRIVATE_UPLOADS_BUCKET', 'private-test')
    fill(database, STAYS)
    fill(database, GONE)
    held = Storage(*(upload(user, name) for user in (GONE, STAYS) for name in ('one', 'two', 'three')))
    monkeypatch.setattr(upload_storage, '_storage_client', lambda: held)
    return held


THEIRS_THAT_STAY = {upload(STAYS, name) for name in ('one', 'two', 'three')}


def message(connection, user, address, conversation=None):
    """A message with one more file, in both columns."""
    connection.execute("""INSERT INTO conversation_logs (session_id, user_id, conversation_id, mode, user_message,
        bot_response, image_url, file_urls) VALUES ('s', %s, %s, 'english', 'q', 'a', %s, %s)""",
        (user, conversation, address, json.dumps([{'url': address}])))


def test_only_the_members_own_files_leave_the_storage(database, storage):
    delete_account_data(GONE, lambda: Kept(database))
    assert storage.files == THEIRS_THAT_STAY


@pytest.mark.parametrize('column', ['image_url', 'file_urls'])
@pytest.mark.parametrize('other', [STAYS, None])
def test_a_file_another_row_points_to_is_kept(database, storage, other, column):
    both = 's3://private-test/chamorro_uploads/both'
    own = 's3://private-test/chamorro_uploads/mine'
    storage.files |= {both, own}
    message(database, GONE, both)
    message(database, GONE, own)
    message(database, other, both)
    database.execute(f"UPDATE conversation_logs SET {column} = NULL WHERE image_url = %s AND user_id IS DISTINCT FROM %s",
        (both, GONE))
    delete_account_data(GONE, lambda: Kept(database))
    assert storage.files == THEIRS_THAT_STAY | {both}
    if other:
        delete_account_data(other, lambda: Kept(database))
        assert storage.files == set()


def test_someone_elses_message_and_file_inside_the_conversation_stay_theirs(database, storage):
    address = 's3://private-test/chamorro_uploads/theirs.jpg'
    storage.files.add(address)
    message(database, STAYS, address, conversation=f'{GONE}-chat')
    delete_account_data(GONE, lambda: Kept(database))
    assert storage.files == THEIRS_THAT_STAY | {address}
    assert database.execute('SELECT user_id, conversation_id FROM conversation_logs WHERE image_url = %s',
        (address,)).fetchall() == [(STAYS, None)]


@pytest.mark.parametrize('address', [
    f's3://private-test/uploads/{STAYS}/four',  # Another member's folder
    f's3://private-test/uploads/{GONE}2/four',  # An ID that only starts the same
    's3://private-test/audio/hafa_adai.mp3',    # The site's own files
    's3://private-test/four',
    f's3://another-bucket/uploads/{GONE}/four',
])
def test_a_file_that_is_not_a_chat_upload_of_theirs_is_never_removed(database, storage, address, caplog):
    storage.files.add(address)
    message(database, GONE, address)
    delete_account_data(GONE, lambda: Kept(database))
    assert storage.files == THEIRS_THAT_STAY | {address}
    assert 'Kept 1 chat file(s)' in caplog.text and GONE not in caplog.text


@pytest.mark.parametrize('works', [0, 1, 2])
def test_storage_down_partway_keeps_every_row_and_the_next_try_finishes(database, storage, works):
    storage.works = works
    before = rows(database)
    with pytest.raises(ConnectionError):
        delete_account_data(GONE, lambda: Kept(database))
    assert len(storage.files) == 6 - works and storage.files > THEIRS_THAT_STAY
    assert rows(database) == before
    storage.works = 99  # Back up: the ones already gone are asked for again, and that is no error
    delete_account_data(GONE, lambda: Kept(database))
    assert storage.files == THEIRS_THAT_STAY
    assert not [row for found in rows(database).values() for row in found if GONE in row]


def test_storage_not_set_up_keeps_the_rows_that_say_where_the_files_are(database, storage, monkeypatch):
    monkeypatch.delenv('AWS_PRIVATE_UPLOADS_BUCKET')
    before = rows(database)
    with pytest.raises(RuntimeError, match='not configured'):
        delete_account_data(GONE, lambda: Kept(database))
    assert rows(database) == before and len(storage.files) == 6
