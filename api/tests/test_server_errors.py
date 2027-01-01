"""A failure on our side gets a plain sentence and a number. Its own words reach no one."""
import ast
import asyncio
import json
import logging
import os
import queue
import re
import threading
from collections import Counter
from pathlib import Path
from types import SimpleNamespace
from typing import Any, Optional
from unittest.mock import Mock

import pytest
from fastapi import BackgroundTasks, Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.testclient import TestClient

from api import models, server_errors, sse
from api.provider_errors import report_if_provider_error
from api.server_errors import PlainServerErrors, error_label, plain_answer, server_error

API = Path(__file__).resolve().parents[1] / 'api'
MAIN = API / 'main.py'
MEMBER, SHARE, SITE = 'user_2secretmember', 'share-id-1234', 'https://hafagpt.com'
RAW = f"relation \"secrets\" does not exist LINE 1: SELECT * FROM secrets WHERE user_id = '{MEMBER}' at /opt/render/project/src/api"
INSIDE = (MEMBER, SHARE, 'SELECT', 'secrets', '/opt/', 'relation', '.py')
NUMBER = re.compile(r'If it happens again, tell us this number: (\d{4}-\d{4})\.')


class DatabaseGone(RuntimeError):
    pass


def fail(*_, **__):
    raise DatabaseGone(RAW)


def site(*names, **more):
    """Real routes with the site's real way of answering, without loading the whole AI application."""
    app = FastAPI()
    app.add_middleware(PlainServerErrors)
    app.add_middleware(CORSMiddleware, allow_origins=[SITE])
    wanted = {*names, 'http_exception_handler', 'general_exception_handler'}
    nodes = [node for node in ast.parse(MAIN.read_text()).body if getattr(node, 'name', None) in wanted]
    assert len(nodes) == len(wanted)

    async def verify_user(_authorization):
        return MEMBER
    scope = {**{name: getattr(models, name) for name in dir(models) if name[0].isupper()},
        'app': app, 'Optional': Optional, 'Any': Any, 'Header': Header, 'HTTPException': HTTPException, 'Depends': Depends,
        'BackgroundTasks': BackgroundTasks, 'os': os, 'logger': logging.getLogger('site'), 'verify_user': verify_user,
        'server_error': server_error, 'plain_answer': plain_answer, 'error_label': error_label,
        'ReplyCutOff': server_errors.ReplyCutOff, **more}
    exec(compile(ast.Module(body=nodes, type_ignores=[]), str(MAIN), 'exec'), scope)
    return app


def ask(app, address):
    return TestClient(app, raise_server_exceptions=False).get(address, headers={'Origin': SITE, 'Authorization': 'Bearer x'})


def check(said, caplog, what, kind='DatabaseGone'):
    """What the person reads and what the log holds: the same number, and nothing from inside."""
    number = NUMBER.search(said)
    assert number, said
    log = caplog.text
    assert number[1] in log and kind in log and what in log
    assert [text for text in INSIDE if text in said] == []
    lines = '\n'.join(record.getMessage() for record in caplog.records) + ''.join(record.exc_text or '' for record in caplog.records)
    assert [text for text in INSIDE if text in lines] == []


def test_an_open_page(caplog):
    answer = ask(site('get_vocabulary_categories', DictionaryService=object,
        vocabulary_service=lambda: SimpleNamespace(get_categories=fail)), '/api/vocabulary/categories')
    assert answer.status_code == 500 and answer.json()['error'].startswith('Something went wrong on our side. Please try again.')
    check(answer.json()['error'], caplog, 'Failed to get categories')


def test_a_members_page(caplog):
    answer = ask(site('list_conversations', conversations=SimpleNamespace(get_conversations=fail)), '/api/conversations')
    assert answer.status_code == 500
    check(answer.json()['error'], caplog, 'Failed to list conversations')


def test_a_shared_chat(caplog):
    app = site('get_shared_conversation', conversations=SimpleNamespace(get_db_connection_with_retry=fail))
    answer = ask(app, f'/api/share/{SHARE}')
    assert answer.status_code == 500
    check(answer.json()['error'], caplog, 'Failed to get shared conversation')


def test_a_shared_chat_that_is_not_there_still_says_so(caplog):
    connection = SimpleNamespace(cursor=lambda: SimpleNamespace(
        execute=lambda *_: None, fetchone=lambda: None, close=lambda: None), close=lambda: None)
    app = site('get_shared_conversation', conversations=SimpleNamespace(get_db_connection_with_retry=lambda: connection))
    answer = ask(app, f'/api/share/{SHARE}')
    assert answer.status_code == 404 and answer.json() == {'error': 'Share not found', 'detail': 'Share not found'}
    assert not caplog.records


def frames(text):
    return [json.loads(line[6:]) for line in text.splitlines() if line.startswith('data: {')]


def test_a_chat_reply_that_cannot_be_sent(caplog):
    events, done = SimpleNamespace(get_nowait=fail, empty=lambda: True), threading.Event()

    async def read():
        return ''.join([frame async for frame in sse.queue_sse_events(events, done)])
    [event] = frames(asyncio.run(read()))
    assert event['type'] == 'error' and event['content'].startswith('HåfaGPT had a problem answering. Please try again.')
    check(event['content'], caplog, 'The reply could not be sent')


def test_a_chat_reply_that_fails_while_it_is_written(caplog):
    endpoint = next(node for node in ast.parse(MAIN.read_text()).body if getattr(node, 'name', None) == 'chat_stream')
    worker = next(node for node in ast.walk(endpoint) if getattr(node, 'name', None) == 'run_sync_generator')
    events, done = queue.Queue(), threading.Event()
    scope = dict.fromkeys(('mode', 'skill_level', 'intent', 'learning_topic_id', 'session_id', 'image_base64', 'file_url'))
    scope |= dict(vars(server_errors), event_queue=events, stream_done=done, get_chatbot_response_stream=fail,
        pending_id='pending_abcdefgh', user_id=MEMBER, conversation_id='conv-a', message='Hafa adai',
        final_message='Hafa adai', all_image_inputs=[], counted=Mock(**{'begin.return_value': None}), chat_requests=Mock(),
        cancel_pending_message=Mock(), cleanup_cancelled_message=Mock(), report_if_provider_error=report_if_provider_error)
    exec(compile(ast.Module(body=[worker], type_ignores=[]), str(MAIN), 'exec'), scope)
    scope['run_sync_generator']()
    event = events.get_nowait()
    assert done.is_set() and event['type'] == 'error' and event['retryable'] is True
    check(event['content'], caplog, 'Stream generation failed')


def test_a_route_that_catches_nothing(caplog):
    """The site can read the answer, and the log names the route without the ID that was asked for."""
    app = site()
    app.get('/api/things/{thing_id}')(lambda thing_id: fail())
    answer = ask(app, f'/api/things/{SHARE}')
    assert answer.status_code == 500 and answer.headers['access-control-allow-origin'] == SITE
    check(answer.json()['error'], caplog, 'GET /api/things/{thing_id}')


def test_a_reply_cut_off_half_way_is_not_passed_off_as_whole(caplog, monkeypatch):
    sent = Mock()
    monkeypatch.setattr(server_errors.sentry_sdk, 'capture_exception', sent)

    def half():
        yield 'first half'
        fail()
    app = site()
    app.get('/api/things')(lambda: StreamingResponse(half()))
    with pytest.raises(server_errors.ReplyCutOff) as cut:
        TestClient(app).get('/api/things')
    assert cut.value.__suppress_context__
    check(str(cut.value), caplog, 'GET /api/things')
    assert len(caplog.records) == 1  # One crash, one line, one number
    sent.assert_called_once()


def test_work_after_the_reply_does_not_change_it(caplog):
    def route(tasks: BackgroundTasks):
        tasks.add_task(fail)
        return 'saved'
    app = site()
    app.get('/api/things')(route)
    answer = TestClient(app).get('/api/things')
    assert answer.status_code == 200 and answer.json() == 'saved'
    assert 'DatabaseGone' in caplog.text and MEMBER not in caplog.text


def test_the_log_says_where_it_happened():
    try:
        models.ErrorResponse(error=fail())
    except DatabaseGone as error:
        assert re.fullmatch(r'DatabaseGone in test_server_errors\.fail:\d+', error_label(error))


# ---- No route may answer with, or write down, the error itself ----

# These take an error and give back something that is safe to show or log.
SAFE = {'server_error', 'report', 'error_label', 'safe_error_label', 'type', 'isinstance', 'getattr',
    'report_if_provider_error', 'report_provider_failure', 'note_provider_failure', 'on_provider_error',
    '_is_context_length_error', '_is_retryable_llm_error', '_unreachable'}
# Raised with sentences we wrote for the person. Only these may be answered with as they are.
OURS = {'ValueError', 'TurnFailed', 'ReviewConflict'}
# Looked at one by one. The retries read the error to decide whether to connect again, and
# audio_review answers with a SpeechGenerationError's sentence, which we wrote.
# sentry_config says at the start what is wrong with its own address, never the address.
LOOKED_AT = Counter({'database_connections.py uses error': 2, 'chatbot_service.py uses e': 2, 'chamorro_rag.py uses e': 7,
    'audio_review.py uses error': 1, 'sentry_config.py uses error': 1})
# Tools somebody runs by hand, in their own terminal. The site never loads them.
BY_HAND = ('crawlers', 'importers', 'manage_rag_db.py', 'improved_chunker.py', 'inspect_rag_db.py', 'sync_metadata.py',
    'find_max_id.py', 'update_metadata_from_db.py')
SERVED = [file for folder in (API, API.parent / 'src') for file in sorted(folder.rglob('*.py')) if not {*BY_HAND} & {*file.parts}]


def raw_errors(source, name=''):
    """Each place a caught error is used for anything but the safe helpers, or logged with its whole trace."""
    found = []
    for handler in (node for node in ast.walk(ast.parse(source)) if isinstance(node, ast.ExceptHandler)):
        kinds = {ast.unparse(kind).split('.')[-1] for kind in getattr(handler.type, 'elts', [handler.type]) if kind}
        safe = set()
        for node in ast.walk(handler):
            if isinstance(node, ast.Call):
                called = ast.unparse(node.func)
                answers = called in ('HTTPException', 'str') and kinds and kinds <= OURS
                if called.split('.')[-1] in SAFE or answers:
                    safe |= {id(part) for part in ast.walk(node)}
                if called.startswith('logger.'):
                    safe -= {id(part) for part in ast.walk(node)} - {id(part) for inner in ast.walk(node)
                        if isinstance(inner, ast.Call) and ast.unparse(inner.func).split('.')[-1] in SAFE for part in ast.walk(inner)}
                    if called == 'logger.exception' or any(word.arg == 'exc_info' for word in node.keywords):
                        found.append(f'{name}:{node.lineno} logs the whole trace')
            elif isinstance(node, ast.Raise) and node.cause:
                safe |= {id(part) for part in ast.walk(node.cause)}
            elif isinstance(node, ast.Attribute) and (node.attr == 'status_code' or kinds and kinds <= OURS):
                safe |= {id(part) for part in ast.walk(node)}
        found += [f'{name}:{node.lineno} uses {node.id}' for node in ast.walk(handler)
            if handler.name and isinstance(node, ast.Name) and node.id == handler.name
            and isinstance(node.ctx, ast.Load) and id(node) not in safe]
    return found


def test_no_route_answers_with_the_raw_error():
    found = [place for file in SERVED for place in raw_errors(file.read_text(), file.name)]
    unexpected = Counter(re.sub(r':\d+', '', place) for place in found) - LOOKED_AT
    assert not unexpected, found


def test_the_site_loads_none_of_the_tools_left_out():
    tools = {name.removesuffix('.py') for name in BY_HAND}
    for file in SERVED:
        for node in ast.walk(ast.parse(file.read_text())):
            names = [alias.name for alias in node.names] if isinstance(node, (ast.Import, ast.ImportFrom)) else []
            if isinstance(node, ast.ImportFrom):
                names.append(node.module or '')
            assert not tools & {part for name in names for part in name.split('.')}, file.name


@pytest.mark.parametrize('body', [
    'raise HTTPException(status_code=500, detail=str(e))',
    'raise HTTPException(500, f"Failed: {e}")',
    'message = str(e)\n    raise HTTPException(500, message)',
    'return {"error": repr(e)}',
    'logger.error(f"Failed: {e}")',
    'logger.error("Failed: %s", e)',
    'logger.exception("Failed")',
    'logger.error("Failed", exc_info=True)',
])
def test_the_check_notices(body):
    assert raw_errors(f'try:\n    work()\nexcept Exception as e:\n    {body}\n')


@pytest.mark.parametrize('kind, body', [
    ('Exception', 'raise server_error(e, "Failed to work") from None'),
    ('Exception', 'logger.error("Failed: %s", error_label(e))'),
    ('ValueError', 'raise HTTPException(status_code=400, detail=str(e)) from e'),
])
def test_the_check_allows(kind, body):
    assert raw_errors(f'try:\n    work()\nexcept {kind} as e:\n    {body}\n') == []
