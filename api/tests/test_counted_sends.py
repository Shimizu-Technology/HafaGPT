"""Every Tutor answer is counted once, whichever way it is asked for. No provider calls."""
import ast
import asyncio
import json
import logging
from collections.abc import AsyncIterator, Iterator
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from unittest.mock import Mock

import pytest

from api import counted_sends, paid_plans
from api.atomic_regeneration import atomic_regeneration_events
from api.counted_sends import LIMIT_REACHED, CountedSend
from api.models import ChatResponse, SourceInfo
from api.provider_errors import TurnFailed
from api.tutor_intent import normalize_tutor_intent  # noqa: F401  The routes import it when called.
from test_tutor_reservations import (  # noqa: F401
    AUTH, MAIN, TODAY, api_reserve, count, db, endpoint, payload, reserve, reservations)

ROUTES = ('stream', 'chat', 'edit')
LIMIT = 10  # The test site's free limit


@pytest.fixture
def tutor(endpoint, db):
    """The three routes that ask a model, with a stand-in model."""
    client, stream = endpoint
    names = client.app.state.names
    site = SimpleNamespace(client=client, answers=0, fail=None, db=db)

    def ask(**options):
        if site.fail == 'before':
            raise RuntimeError('nothing was asked')
        options['on_provider_start']()
        site.answers += 1
        if site.fail == 'after':
            raise RuntimeError('the model did not answer')

    def streamed(**options):
        ask(**options)
        yield {'type': 'chunk', 'content': 'Local fixture'}
        yield {'type': 'done', 'saved': True, 'complete': True, 'response_time': 0.1}

    def whole(**options):
        ask(**options)
        return dict(response='Local fixture', sources=[], used_rag=False, used_web_search=False,
            response_time=0.1, cancelled=False, saved=True)
    stream.side_effect = streamed
    names['conversations'].get_regeneration_snapshot = lambda *_: SimpleNamespace(revision='r1')
    names['conversations'].regeneration_prefix_rows = lambda _: []
    names['conversations'].replace_regenerated_exchange = lambda *_, **__: 99
    names.update(Any=Any, Iterator=Iterator, AsyncIterator=AsyncIterator, asyncio=asyncio, json=json,
        LIMIT_REACHED=LIMIT_REACHED, ChatResponse=ChatResponse, SourceInfo=SourceInfo, TurnFailed=TurnFailed,
        get_chatbot_response=whole,
        atomic_regeneration_events=atomic_regeneration_events, conversation_rows_to_history=lambda rows: rows,
        is_message_cancelled=lambda _: False)
    for node in ast.parse(MAIN.read_text()).body:
        if getattr(node, 'name', None) in ('chat', 'regenerate_conversation_message'):
            exec(compile(ast.Module(body=[node], type_ignores=[]), str(MAIN), 'exec'), names)

    def send(route, pending_id, **changes):
        path = {'stream': '/api/chat/stream', 'chat': '/api/chat',
            'edit': '/api/conversations/conv-a/messages/2/regenerate'}[route]
        return client.post(path, headers=AUTH, json=dict(message='English local fixture', mode='english',
            conversation_id='conv-a', pending_id=pending_id, edit_revision='r1', **changes))
    site.send = send
    site.count_first = lambda: client.post('/api/usage/increment/chat', headers=AUTH).json()
    return site


def answered(response):
    return response.status_code == 200 and 'Local fixture' in response.text


@pytest.mark.parametrize('route', ROUTES)
def test_the_server_counts_each_answer_and_stops_at_the_limit(tutor, db, route):
    assert all(answered(tutor.send(route, f'pending_{number}')) for number in range(LIMIT))
    assert count(db) == LIMIT
    refused = tutor.send(route, 'pending_over')
    assert not answered(refused)
    assert "You've used your 10 free messages for today." in refused.text
    assert refused.status_code == (429 if route == 'chat' else 200)
    assert tutor.answers == count(db) == LIMIT


@pytest.mark.parametrize('route', ROUTES)
def test_the_same_request_twice_counts_once_and_is_answered_once(tutor, db, route):
    assert answered(tutor.send(route, 'pending_same'))
    again = tutor.send(route, 'pending_same')
    assert not answered(again) and 'Checking your earlier send' in again.text
    assert tutor.answers == count(db) == 1


@pytest.mark.parametrize('route', ROUTES)
def test_the_same_request_at_the_same_moment_counts_once(tutor, db, route):
    with ThreadPoolExecutor(max_workers=6) as pool:
        replies = list(pool.map(lambda _: tutor.send(route, 'pending_same'), range(6)))
    assert sum(map(answered, replies)) == 1
    assert tutor.answers == count(db) == 1


@pytest.mark.parametrize('route', ROUTES)
def test_a_page_that_counts_first_is_not_counted_again(tutor, db, route):
    for number in range(LIMIT):
        first = tutor.count_first()
        assert first == dict(success=True, new_count=number + 1, limit=LIMIT, remaining=LIMIT - number - 1, is_premium=False)
        assert answered(tutor.send(route, f'pending_{number}'))
        assert count(db) == number + 1
    # The last one was sent at the limit and still went through. Nothing is left over.
    assert tutor.count_first()['success'] is False
    assert not answered(tutor.send(route, 'pending_over'))
    assert tutor.answers == count(db) == LIMIT


def test_a_count_whose_send_never_arrived_serves_the_next_send(tutor, db):
    tutor.count_first()
    assert answered(tutor.send('edit', 'pending_later'))
    assert count(db) == 1
    assert answered(tutor.send('edit', 'pending_next'))
    assert count(db) == 2


def test_one_count_does_not_serve_two_sends_at_once(tutor, db):
    tutor.count_first()
    with ThreadPoolExecutor(max_workers=6) as pool:
        assert all(map(answered, pool.map(lambda number: tutor.send('edit', f'pending_{number}'), range(6))))
    assert count(db) == 6


def test_counting_many_times_at_once_does_not_pass_the_limit(tutor, db):
    with ThreadPoolExecutor(max_workers=8) as pool:
        counted = list(pool.map(lambda _: tutor.count_first()['success'], range(LIMIT * 2)))
    assert sum(counted) == count(db) == LIMIT


@pytest.mark.parametrize('days,minutes,charged', [(1, 0, 0), (1, 20, 1)])
def test_a_count_from_just_before_midnight_still_serves_its_send_but_an_old_one_does_not(tutor, db, days, minutes, charged):
    tutor.count_first()
    with db() as conn:
        conn.execute('UPDATE tutor_usage_reservations SET usage_date=%s, created_at=now() - %s * interval \'1 minute\'',
            (TODAY - timedelta(days=days), minutes))
        conn.execute('UPDATE user_daily_usage SET usage_date=%s', (TODAY - timedelta(days=days),))
    assert answered(tutor.send('edit', 'pending_after'))
    assert count(db) == charged


@pytest.mark.parametrize('counted_first', [True, False])
@pytest.mark.parametrize('fail,charged', [('before', 0), ('after', 1)])
@pytest.mark.parametrize('route', ROUTES)
def test_an_answer_is_charged_only_once_a_model_was_asked(tutor, db, route, fail, charged, counted_first):
    if counted_first:
        tutor.count_first()
    tutor.fail = fail
    assert not answered(tutor.send(route, 'pending_fails'))
    assert count(db) == charged
    tutor.fail = None
    assert answered(tutor.send(route, 'pending_retry'))
    assert count(db) == charged + 1


@pytest.mark.parametrize('route', ROUTES)
def test_a_refused_request_is_not_counted(tutor, db, route):
    assert tutor.send(route, 'pending_wrong', learning_topic_id='x' * 200).status_code == 400
    assert count(db) == 0


@pytest.mark.parametrize('route', ROUTES)
def test_a_paid_plan_passes_the_limit(tutor, db, route):
    tutor.client.app.state.clerk.users.get.return_value = SimpleNamespace(
        public_metadata={'is_premium': True, 'is_whitelisted': True})
    assert all(answered(tutor.send(route, f'pending_{number}')) for number in range(LIMIT + 2))
    assert count(db) == LIMIT + 2


def test_a_send_with_its_own_reservation_leaves_other_counts_alone(tutor, db):
    tutor.count_first()
    approval = api_reserve(tutor.client)
    assert count(db) == 2
    assert answered(tutor.client.post('/api/chat/stream', headers=AUTH, json=payload(approval)))
    assert answered(tutor.send('edit', 'pending_edit'))
    assert count(db) == 2


def test_a_page_cannot_name_a_count_of_the_servers_own(tutor, db):
    reply = tutor.client.post('/api/usage/increment/chat?logical_send_id=prepaid:guess', headers=AUTH)
    assert reply.status_code == 400 and count(db) == 0


def test_another_members_count_is_not_used(tutor, db):
    reserve(db, logical_id=reservations.prepaid_id(), owner='learner-b')
    assert answered(tutor.send('edit', 'pending_mine'))
    assert (count(db), count(db, owner='learner-b')) == (1, 1)


# Without a database, so these also run in CI.

@pytest.fixture
def ledger(monkeypatch):
    calls = SimpleNamespace(finish=Mock(), claim=Mock(return_value=dict(claimed=True, status='running', conversation_id=None)))
    monkeypatch.setattr(counted_sends.tutor_reservations, 'claim_send', calls.claim)
    monkeypatch.setattr(counted_sends.tutor_reservations, 'finish_send', calls.finish)
    calls.reserve = Mock(return_value=dict(success=True, status='reserved', dispatch_token='token', limit=8))
    calls.send = lambda **own: CountedSend(calls.reserve, 'member', 'conv-a', 'pending_1', **own)
    return calls


def test_nothing_is_claimed_over_the_limit(ledger):
    ledger.reserve.return_value = dict(success=False, status='retryable', dispatch_token=None, limit=8)
    send = ledger.send()
    assert send.begin()['code'] == LIMIT_REACHED and not send.started
    send.finish('failed')
    ledger.claim.assert_not_called()
    ledger.finish.assert_not_called()


def test_a_page_with_its_own_reservation_is_not_counted_again(ledger):
    assert ledger.send(logical_id='tutor_12345678', token='its-own').begin() is None
    ledger.reserve.assert_not_called()
    ledger.claim.assert_called_once_with('member', 'tutor_12345678', 'its-own', 'conv-a')


@pytest.mark.parametrize('asked', [True, False])
def test_the_end_of_an_answer_says_whether_a_model_was_asked(ledger, asked):
    send = ledger.send()
    assert send.begin() is None
    if asked:
        send.model_asked()
    send.finish('failed')
    assert ledger.finish.call_args.kwargs == dict(provider_started=asked, expected_token='token')


def test_the_same_request_keeps_one_id_and_a_request_without_one_gets_its_own():
    counted_id = reservations.counted_id
    assert counted_id('pending_1') == counted_id('pending_1') != counted_id('pending_2')
    assert counted_id(None) != counted_id(None)
    assert reservations.valid_logical_id(counted_id('p' * 200))


def test_every_route_that_asks_the_tutor_model_counts_first():
    routes = [node for node in ast.parse((Path(__file__).resolve().parents[1] / 'api' / 'main.py').read_text()).body
        if isinstance(node, ast.AsyncFunctionDef)]
    asks = {node.name for node in routes if {'get_chatbot_response', 'get_chatbot_response_stream'} & {
        name.id for name in ast.walk(node) if isinstance(name, ast.Name)}}
    counts = {node.name for node in routes if 'CountedSend' in {
        name.id for name in ast.walk(node) if isinstance(name, ast.Name)}}
    assert asks - counts == {'eval_chat'}  # Needs the evaluation key, not a member's account.
