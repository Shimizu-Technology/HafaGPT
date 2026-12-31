"""Files of messages that are edited or deleted go too, unless a saved message still points to them."""
import ast
import json
from pathlib import Path
from unittest.mock import Mock

import pytest

from api import conversations, member_files, upload_storage
from api.member_files import addresses, remove_unused
from test_account_deletion import Kept, Storage, database  # noqa: F401
from test_atomic_regeneration import endpoint_namespace, load_endpoint, request_body, snapshot

ME, OTHER, CHAT = 'user_me', 'user_other', 'chat-1'
API = Path(__file__).resolve().parents[1] / 'api'


def file(name, user=ME):
    return f's3://private-test/uploads/{user}/{name}'


def test_every_place_that_deletes_message_rows_also_removes_their_files():
    """A new one has to call the shared rule, or be added here with a reason."""
    found = set()
    for path in API.glob('*.py'):
        for node in ast.walk(ast.parse(path.read_text())):
            if isinstance(node, ast.FunctionDef) and any(isinstance(item, ast.Constant) and isinstance(item.value, str)
                    and 'DELETE FROM conversation_logs' in ' '.join(item.value.split()) for item in ast.walk(node)):
                names = {item.id for item in ast.walk(node) if isinstance(item, ast.Name)}
                found.add((node.name, 'remove_unused_uploads' in names))
    assert found == {('delete_conversation', True), ('delete_messages_from', True), ('delete_messages_after', True),
        ('replace_regenerated_exchange', False)}  # Its route does it, once the reply is out


@pytest.fixture
def storage(monkeypatch):
    monkeypatch.setenv('AWS_PRIVATE_UPLOADS_BUCKET', 'private-test')
    held = Storage(*map(file, ('one', 'two', 'three', 'new')))
    monkeypatch.setattr(upload_storage, '_storage_client', lambda: held)
    return held


@pytest.fixture
def chat(database, storage, monkeypatch):  # noqa: F811
    """Three messages with a file each, one minute apart."""
    monkeypatch.setattr(conversations, 'get_db_connection_with_retry', lambda **_: Kept(database))
    database.execute("INSERT INTO conversations (id, user_id, title) VALUES (%s, %s, 't')", (CHAT, ME))
    return [say(database, ME, file(name), minute) for minute, name in enumerate(('one', 'two', 'three'))]


def say(connection, user, address, minute=0, conversation=CHAT):
    return connection.execute("""INSERT INTO conversation_logs (session_id, user_id, conversation_id, role, mode,
        user_message, bot_response, sources_used, used_rag, used_web_search, image_url, file_urls, timestamp)
        VALUES ('s', %s, %s, 'user', 'english', 'q', 'a', '[]', false, false, %s, %s, make_timestamp(2026, 12, 31, 12, %s, 0))
        RETURNING id""", (user, conversation, address, json.dumps([{'url': address}]), minute)).fetchone()[0]


def edit(message, *files):
    seen = conversations.get_regeneration_snapshot(CHAT, message, ME)
    conversations.replace_regenerated_exchange(seen, 'q2', 'a2', 'english', [], False, False, 0.1, 's', 'pending-2',
        [{'url': address, 'type': 'image'} for address in files], lambda: False)
    conversations.remove_unused_uploads(conversations.replaced_uploads(seen), ME)


def count(connection):
    return connection.execute('SELECT count(*) FROM conversation_logs').fetchone()[0]


def test_an_edit_removes_the_files_it_replaced_and_keeps_the_rest(database, storage, chat):  # noqa: F811
    edit(chat[1], file('new'))
    assert storage.files == {file('one'), file('new')} and count(database) == 2


def test_an_edit_keeps_a_file_a_saved_message_still_points_to(database, storage, chat):  # noqa: F811
    say(database, OTHER, file('three'), conversation=None)
    edit(chat[1], file('two'))
    assert storage.files == {file('one'), file('two'), file('three'), file('new')}


@pytest.mark.parametrize('delete,left', [
    (lambda ids: conversations.delete_messages_from(CHAT, ids[1], ME), {'one', 'new'}),
    (lambda ids: conversations.delete_messages_after(CHAT, 0, ME), {'new'}),
    (lambda ids: conversations.delete_conversation(CHAT, ME), {'new'}),
])
def test_deleting_messages_removes_their_files(database, storage, chat, delete, left):  # noqa: F811
    assert delete(chat)
    assert storage.files == set(map(file, left)) and count(database) == len(left) - 1


def test_deleting_messages_without_a_time_removes_their_files(database, storage, chat):  # noqa: F811
    database.execute('UPDATE conversation_logs SET timestamp = NULL WHERE id = %s', (chat[2],))
    assert conversations.delete_messages_from(CHAT, chat[2], ME) == 1
    assert storage.files == {file('one'), file('two'), file('new')}


def test_deleting_a_conversation_leaves_someone_elses_message_and_file(database, storage, chat):  # noqa: F811
    storage.files.add(file('theirs', OTHER))
    say(database, OTHER, file('theirs', OTHER))
    say(database, OTHER, file('two'), conversation=None)
    assert conversations.delete_conversation(CHAT, ME)
    assert storage.files == {file('new'), file('two'), file('theirs', OTHER)}
    assert database.execute('SELECT user_id, conversation_id FROM conversation_logs').fetchall() == [(OTHER, None)] * 2


@pytest.mark.parametrize('change', [
    lambda ids: edit(ids[0], file('new')),
    lambda ids: conversations.delete_messages_from(CHAT, ids[0], ME),
    lambda ids: conversations.delete_messages_after(CHAT, 0, ME),
    lambda ids: conversations.delete_conversation(CHAT, ME),
])
def test_storage_down_does_not_undo_the_change(database, storage, chat, change, caplog):  # noqa: F811
    storage.works = 1
    change(chat)
    assert len(storage.files) == 3
    assert database.execute('SELECT count(*) FROM conversation_logs WHERE user_message = %s', ('q',)).fetchone() == (0,)
    assert 'Up to 3 unused chat file(s) not removed: ConnectionError' in caplog.text
    assert not any(secret in caplog.text for secret in (ME, 's3://', 'storage is down'))


# Without a database, so these also run in CI.

def test_nothing_is_asked_when_there_are_no_private_files():
    connect = Mock()
    remove_unused(addresses([(None, None), ('https://old.example.test/a.jpg', [{'url': 5}, 'x', {}])]), ME, connect)
    connect.assert_not_called()


def test_a_missing_setting_or_database_is_logged_and_nothing_is_removed(monkeypatch, caplog):
    removed = Mock()
    monkeypatch.setattr(member_files, 'delete_private_upload_references', removed)
    monkeypatch.delenv('AWS_PRIVATE_UPLOADS_BUCKET', raising=False)
    remove_unused({file('one')}, ME, Mock())
    remove_unused({file('one')}, ME, Mock(side_effect=OSError(ME)))
    removed.assert_not_called()
    assert caplog.text.count('Up to 1 unused chat file(s) not removed') == 2 and ME not in caplog.text


def edit_through_the_route(monkeypatch, swap):
    from fastapi.testclient import TestClient
    row = lambda number: (*snapshot().rows[0][:0], number, 'user', 'q', 'a', snapshot().rows[0][4], [], False, False,  # noqa: E731
        file(str(number)), 'english', 0.1, [{'url': file(f'{number}b')}], f'old-{number}', None)
    seen = snapshot([row(1), row(2), row(3)])
    names = endpoint_namespace(seen)

    async def read(upload):
        return await upload.read()
    names.update(read_upload_with_limit=read, process_uploaded_file=lambda *_: {'text_content': 'text'},
        upload_file_to_s3=Mock(return_value=file('new')))
    asked, done = [], __import__('threading').Event()
    names['conversations'].replace_regenerated_exchange = swap
    names['conversations'].replaced_uploads = conversations.replaced_uploads
    names['conversations'].remove_unused_uploads = lambda found, user: (asked.append((found, user)), done.set())
    load_endpoint(names)
    reply = TestClient(names['app']).post('/api/conversations/conv-a/messages/2/regenerate', data=request_body(seen.revision),
        files={'files': ('note.txt', b'text', 'text/plain')}, headers={'Authorization': 'Bearer token'})
    assert reply.status_code == 200 and done.wait(5)
    return reply.text, asked


def test_the_edit_route_removes_what_a_saved_edit_replaced(monkeypatch):
    text, asked = edit_through_the_route(monkeypatch, Mock(return_value=99))
    assert '"type": "done"' in text
    assert asked == [({file(name) for name in ('2', '2b', '3', '3b')}, 'learner-a')]


def test_the_edit_route_removes_the_new_copy_when_the_edit_was_not_saved(monkeypatch):
    text, asked = edit_through_the_route(monkeypatch, Mock(side_effect=RuntimeError('database')))
    assert '"type": "error"' in text
    assert asked == [({file('new')}, 'learner-a')]
