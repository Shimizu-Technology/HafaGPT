"""An error report says what failed and where. It never says who, or what they wrote."""
import json
import logging
import threading
from types import SimpleNamespace

import pytest
import sentry_sdk
from fastapi import HTTPException, Request
from fastapi.testclient import TestClient
from sentry_sdk.transport import Transport

from src.utils import sentry_config
from test_atomic_regeneration import endpoint_namespace, load_endpoint, request_body, snapshot
from test_conversation_edit_boundary import isolated_function

MEMBER, EMAIL, WORDS, INSIDE = 'user_2secretmember', 'someone@example.test', 'my private question', 'text inside the exception'
PRIVATE = (MEMBER, EMAIL, WORDS, INSIDE, 'learner-a', 'conv-a', 'new-pending', 'Bearer', 'secret-token', '203.0.113.7')


@pytest.fixture
def reports(monkeypatch):
    """The real settings, with everything the SDK would send kept in memory."""
    sent = []

    class Memory(Transport):
        def capture_envelope(self, envelope):
            sent.append(envelope)
    start = sentry_sdk.init
    monkeypatch.setattr(sentry_sdk, 'init', lambda **options: start(**options, transport=Memory))
    monkeypatch.setenv('SENTRY_DSN', 'https://publickey@o1.ingest.sentry.io/1')
    monkeypatch.setenv('SENTRY_TRACES_SAMPLE_RATE', '1')
    assert sentry_config.init_sentry()
    yield sent
    sentry_sdk.get_client().close()
    sentry_sdk.get_global_scope().set_client(None)


def read(sent):
    """The events and transactions, after checking every byte that would leave."""
    sentry_sdk.flush()
    raw = b'\n'.join(envelope.serialize() for envelope in sent).decode()
    assert [text for text in PRIVATE if text in raw] == []
    items = [item for envelope in sent for item in envelope.items]
    assert {item.type for item in items} <= {'event', 'transaction', 'sessions', 'client_report'}
    return [item.payload.json for item in items if item.type == 'event'], [item.payload.json for item in items if item.type == 'transaction']


def send(app, address, **options):
    return TestClient(app, raise_server_exceptions=False).post(address, headers={
        'Authorization': 'Bearer token', 'Cookie': 'secret-token', 'X-Forwarded-For': '203.0.113.7'}, **options)


def test_a_failure_in_the_webhook(reports):
    from fastapi import FastAPI
    app, log = FastAPI(), logging.getLogger('webhook-test')

    def fail(*_, **__):
        found = {'id': MEMBER, 'email': EMAIL}
        log.info('Webhook for %s', MEMBER)
        log.error('Could not finish for %s', MEMBER)
        raise RuntimeError(f'{INSIDE} {found}')

    async def in_a_thread(function, *values, **named):
        return function(*values, **named)
    names = dict(app=app, Request=Request, HTTPException=HTTPException, json=SimpleNamespace(loads=fail), logger=log,
        CLERK_WEBHOOK_SECRET=None, is_production_environment=lambda: False, run_in_threadpool=in_a_thread)
    isolated_function('main.py', 'clerk_webhook', names)
    assert send(app, f'/api/webhooks/clerk?member={MEMBER}', json={'type': 'user.deleted', 'data': {
        'id': MEMBER, 'email_addresses': [EMAIL], 'message': WORDS}}).status_code >= 500
    events, transactions = read(reports)
    logged = next(event for event in events if 'exception' not in event)
    assert logged['message'].startswith('webhook-test:fail:') and logged['level'] == 'error'
    assert transactions and all(item['transaction'].endswith('clerk_webhook') for item in [*events, *transactions])
    assert all(item['request'] == {'method': 'POST'} for item in [*events, *transactions])


def test_a_failure_in_a_tutor_request(reports):
    seen = snapshot()
    names = endpoint_namespace(seen)
    done = threading.Event()

    def fail(**given):
        logging.getLogger('tutor-test').warning('Asked by %s: %s', MEMBER, given['message'])
        sentry_sdk.set_user({'id': MEMBER, 'email': EMAIL})  # Even if someone adds this again
        sentry_sdk.set_tag('conversation', 'conv-a')
        sentry_sdk.set_context('chat', {'message': WORDS})
        sentry_sdk.set_extra('email', EMAIL)
        sentry_sdk.add_breadcrumb(message=WORDS, data={'member': MEMBER})
        try:
            raise ValueError(f'{INSIDE} {EMAIL}')
        except ValueError as error:
            raise RuntimeError(f'{WORDS} from {MEMBER}') from error
    names['get_chatbot_response_stream'].side_effect = fail
    names['atomic_regeneration_events'] = lambda generate, *_: generate()
    names['cleanup_cancelled_message'].side_effect = lambda _: done.set()
    load_endpoint(names)
    reply = send(names['app'], '/api/conversations/conv-a/messages/2/regenerate',
        json={**request_body(seen.revision), 'message': WORDS})
    assert reply.status_code == 200 and '"type": "error"' in reply.text and done.wait(5)
    events, _ = read(reports)
    event = next(event for event in events if 'exception' in event)
    assert [error['type'] for error in event['exception']['values']] == ['ValueError', 'RuntimeError']
    assert not any('value' in error for error in event['exception']['values'])
    last = event['exception']['values'][-1]['stacktrace']['frames'][-1]
    assert last['function'] == 'fail' and last['lineno'] and 'vars' not in last
    assert event['transaction'].endswith('regenerate_conversation_message')
    assert not {'user', 'extra', 'breadcrumbs', 'tags', 'logentry'} & set(event)


def test_an_address_that_matches_no_route_is_not_reported_as_one(reports):
    from fastapi import FastAPI
    send(FastAPI(), f'/api/{MEMBER}/{WORDS}')
    sentry_sdk.capture_message(f'{WORDS} {MEMBER}')
    events, transactions = read(reports)
    assert len(events) == 1 and 'message' not in events[0]
    assert transactions[0]['contexts']['trace']['status'] == 'not_found'


def test_calls_to_other_services_are_reported_without_their_address(reports):
    import httpx
    with sentry_sdk.start_transaction(name=f'/users/{MEMBER}', source='url'):
        client = httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(200)))
        client.get(f'https://api.example.test/users/{MEMBER}?q={WORDS}')
    _, transactions = read(reports)
    assert [span['op'] for span in transactions[0]['spans']] == ['http.client']


def test_a_provider_alert_still_says_what_is_wrong(reports):
    from api import provider_errors
    provider_errors.reset_alert_state()
    sentry_sdk.set_user({'id': MEMBER})
    provider_errors._send_alert('credit', 'AI provider is rejecting requests for credit (HTTP 402)', {'kind': 'credit', 'status': 402})
    event = read(reports)[0][0]
    assert event['message'] == 'AI provider is rejecting requests for credit (HTTP 402)'
    assert event['contexts']['provider_alert'] == {'kind': 'credit', 'status': 402}
    assert event['fingerprint'] == ['provider-alert', 'credit'] and event['level'] == 'error'


def test_nothing_personal_is_collected_in_the_first_place(monkeypatch):
    given = {}
    monkeypatch.setattr(sentry_sdk, 'init', lambda **options: given.update(options))
    monkeypatch.setenv('SENTRY_DSN', 'https://publickey@o1.ingest.sentry.io/1')
    assert sentry_config.init_sentry()
    assert (given['send_default_pii'], given['include_local_variables'], given['max_request_body_size'],
        given['auto_enabling_integrations'], given['max_breadcrumbs']) == (False, False, 'never', False, 0)
    assert not hasattr(sentry_config, 'set_user_context')
