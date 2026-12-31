"""Live speech needs a member and stays within its limits. The provider is never called for real."""
import ast
import asyncio
from datetime import date, datetime, timedelta, timezone
import json
import logging
import os
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request
from fastapi.testclient import TestClient
import pytest

from api import live_speech, speech_usage

API = Path(__file__).resolve().parents[1]
MAIN = ast.parse((API / 'api' / 'main.py').read_text(encoding='utf-8'))
LINE = 'Si Yu’os ma’åse’'


@pytest.fixture
def provider(monkeypatch):
    calls = []
    def generate(text, **options):
        calls.append((text, options))
        return b'ID3fixture', {}
    monkeypatch.setattr(live_speech.audio_synthesis, 'generate_speech', generate)
    monkeypatch.setenv('ELEVENLABS_LIVE_MODEL', 'eleven_v4')
    return calls


def member(user_id='user_a'):
    async def verify(authorization):
        if authorization != 'Bearer good':
            raise HTTPException(status_code=401, detail='Please sign in again.')
        return user_id
    return verify


def client(**overrides):
    options = dict(verify_user=member(), allow_request=lambda user_id: True,
        pronounce=lambda text: text, reserve=lambda *args, **kwargs: 'allowed') | overrides
    app = FastAPI()
    app.include_router(live_speech.create_live_speech_router(**options))
    return TestClient(app)


def say(api, text=LINE, token='good'):
    headers = {} if token is None else {'Authorization': f'Bearer {token}'}
    return api.post('/api/tts', data={'text': text, 'voice': 'shimmer'}, headers=headers)


def must_not_reserve(*args, **kwargs):
    pytest.fail('a refused request must not be counted')


def test_a_member_hears_live_speech_and_the_spoken_characters_are_counted(provider):
    counted = []
    api = client(pronounce=lambda text: text + '!!',
        reserve=lambda user_id, characters, *, today: counted.append((user_id, characters)) or 'allowed')
    response = say(api)
    assert response.status_code == 200 and response.json()['format'] == 'mp3'
    assert [text for text, _ in provider] == [LINE]
    assert counted == [('user_a', len(LINE))]


def test_the_respelled_text_is_what_gets_counted_and_said(provider, monkeypatch):
    monkeypatch.setenv('ELEVENLABS_LIVE_MODEL', 'eleven_multilingual_v2')
    counted = []
    api = client(pronounce=lambda text: text + '!!',
        reserve=lambda user_id, characters, *, today: counted.append(characters) or 'allowed')
    assert say(api).status_code == 200
    assert [text for text, _ in provider] == [LINE + '!!'] and counted == [len(LINE) + 2]


@pytest.mark.parametrize('token', [None, '', 'made-up'])
def test_signed_out_or_made_up_sign_in_gets_401_and_no_speech(provider, token):
    response = say(client(reserve=must_not_reserve, allow_request=must_not_reserve), token=token)
    assert response.status_code == 401
    assert provider == []


def _server_verify_user(signing_key):
    """The real sign-in check from main.py, with a local key in place of Clerk's."""
    from api.auth_policy import validate_clerk_session_claims
    from typing import Optional
    from fastapi import Header
    names = {'_extract_bearer_token', '_key_to_dict', '_decode_clerk_token', 'verify_user'}
    nodes = [node for node in MAIN.body if getattr(node, 'name', None) in names]
    assert {node.name for node in nodes} == names
    namespace = {'HTTPException': HTTPException, 'Header': Header, 'Optional': Optional,
        'logger': logging.getLogger('live-speech-test'), 'CLERK_ISSUER': None,
        'CLERK_AUTHORIZED_PARTIES': ('https://hafagpt.com',),
        'validate_clerk_session_claims': validate_clerk_session_claims,
        '_get_clerk_jwks': lambda force_refresh=False: [signing_key]}
    exec(compile(ast.Module(body=nodes, type_ignores=[]), 'main.py', 'exec'), namespace)
    return namespace['verify_user']


def test_the_servers_own_sign_in_check_guards_speech(provider):
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from jose import jwk, jwt

    def pem(key):
        return key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption()).decode()

    ours, theirs = (rsa.generate_private_key(public_exponent=65537, key_size=2048) for _ in range(2))
    public = jwk.construct(pem(ours), 'RS256').public_key().to_dict() | {'kid': 'local'}
    now = datetime.now(timezone.utc)

    def token(key=ours, minutes=5, **claims):
        return jwt.encode({'sub': 'user_a', 'azp': 'https://hafagpt.com',
            'exp': now + timedelta(minutes=minutes)} | claims, pem(key), 'RS256', headers={'kid': 'local'})

    counted = []
    api = client(verify_user=_server_verify_user(public),
        reserve=lambda user_id, characters, *, today: counted.append(user_id) or 'allowed')
    for refused in (token(minutes=-5), token(key=theirs), token(azp='https://elsewhere.example'), 'a.b.c'):
        assert say(api, token=refused).status_code == 401
    assert provider == [] and counted == []
    assert say(api, token=token()).status_code == 200
    assert len(provider) == 1 and counted == ['user_a']


def test_burst_limit_counts_by_member(provider):
    seen = []
    api = client(allow_request=lambda user_id: seen.append(user_id) or len(seen) < 2)
    assert say(api).status_code == 200
    assert say(api).status_code == 429
    assert seen == ['user_a', 'user_a'] and len(provider) == 1


@pytest.mark.parametrize('allowance, status', [('member_limit', 429), ('site_limit', 503)])
def test_over_a_daily_limit_nothing_is_generated(provider, allowance, status):
    assert say(client(reserve=lambda *args, **kwargs: allowance)).status_code == status
    assert provider == []


def test_text_that_is_too_long_is_refused_whole_and_not_counted(provider):
    api = client(reserve=must_not_reserve)
    assert say(api, 'a' * (live_speech.MAX_SPEECH_CHARACTERS + 1)).status_code == 413
    assert say(api, '   ').status_code == 422
    assert provider == []
    assert say(client(), 'a' * live_speech.MAX_SPEECH_CHARACTERS).status_code == 200


def test_no_count_means_no_speech(provider):
    def broken(*args, **kwargs):
        raise RuntimeError('private database detail')
    response = say(client(reserve=broken))
    assert response.status_code == 503 and response.json()['detail'] == live_speech.UNAVAILABLE
    assert provider == []


def test_limits_come_from_the_environment_with_safe_defaults(monkeypatch):
    for name in ('LIVE_SPEECH_MEMBER_DAILY_CHARACTERS', 'LIVE_SPEECH_SITE_DAILY_CHARACTERS'):
        monkeypatch.delenv(name, raising=False)
    assert (speech_usage.member_daily_characters(), speech_usage.site_daily_characters()) == (40_000, 100_000)
    monkeypatch.setenv('LIVE_SPEECH_SITE_DAILY_CHARACTERS', 'lots')
    assert speech_usage.site_daily_characters() == 100_000
    monkeypatch.setenv('LIVE_SPEECH_SITE_DAILY_CHARACTERS', '0')
    monkeypatch.setenv('LIVE_SPEECH_MEMBER_DAILY_CHARACTERS', '-1')
    assert (speech_usage.member_daily_characters(), speech_usage.site_daily_characters()) == (0, 0)


def test_the_app_serves_speech_only_through_the_guarded_router():
    source = ast.unparse(MAIN)
    assert source.count('create_live_speech_router(verify_user=verify_user, allow_request=check_tts_rate_limit') == 1
    assert "'/api/tts'" not in source


# --- The shared count, on a real local database -------------------------------------------------

TODAY = date(2026, 12, 31)


def _run_migration(connection, step):
    path = next((API / 'alembic' / 'versions').glob('v6w7x8y9z0a1_*.py'))
    node = next(n for n in ast.parse(path.read_text()).body if getattr(n, 'name', None) == step)
    namespace = {'op': SimpleNamespace(execute=connection.execute,
        drop_table=lambda name: connection.execute(f'DROP TABLE {name}'))}
    exec(compile(ast.Module(body=[node], type_ignores=[]), str(path), 'exec'), namespace)
    namespace[step]()


@pytest.fixture
def database(monkeypatch):
    dsn = os.getenv('SPEECH_USAGE_TEST_DATABASE_URL')
    if not dsn:
        pytest.skip('Set SPEECH_USAGE_TEST_DATABASE_URL to a disposable local PostgreSQL database')
    import psycopg
    schema = 'speech_test_' + uuid4().hex
    def connect():
        connection = psycopg.connect(dsn)
        assert connection.info.host in ('localhost', '127.0.0.1', '/tmp'), 'Local database only'
        connection.execute(f'SET search_path TO "{schema}"')
        connection.commit()
        return connection
    with connect() as connection:
        connection.execute(f'CREATE SCHEMA "{schema}"')
        _run_migration(connection, 'upgrade')
    monkeypatch.setenv('LIVE_SPEECH_MEMBER_DAILY_CHARACTERS', '100')
    monkeypatch.setenv('LIVE_SPEECH_SITE_DAILY_CHARACTERS', '250')
    try:
        yield connect
    finally:
        with connect() as connection:
            connection.execute(f'DROP SCHEMA "{schema}" CASCADE')


def _used(connect):
    with connect() as connection:
        return dict(connection.execute('''SELECT user_id, characters FROM speech_daily_usage
            WHERE usage_date = %s AND characters > 0''', (TODAY,)).fetchall())


def test_counts_per_member_per_day_up_to_each_limit(database):
    def reserve(user_id, characters, today=TODAY):
        return speech_usage.reserve_speech(user_id, characters, today=today, connect=database)
    assert reserve('user_a', 60) == 'allowed'
    assert reserve('user_a', 41) == 'member_limit'
    assert reserve('user_a', 40) == 'allowed'
    assert reserve('user_a', 1) == 'member_limit'
    assert reserve('user_b', 100) == 'allowed'
    assert reserve('user_c', 51) == 'site_limit'
    assert reserve('user_c', 50) == 'allowed'
    assert reserve('user_a', 100, TODAY + timedelta(days=1)) == 'allowed'
    assert _used(database) == {'user_a': 100, 'user_b': 100, 'user_c': 50}


@pytest.mark.parametrize('users, limit', [(['user_a'] * 40, 100), ([f'user_{n}' for n in range(40)], 250)])
def test_requests_at_the_same_moment_cannot_pass_a_limit_together(database, users, limit):
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=20) as pool:
        results = list(pool.map(lambda user: speech_usage.reserve_speech(user, 7, today=TODAY, connect=database), users))
    assert results.count('allowed') == limit // 7
    assert sum(_used(database).values()) == limit // 7 * 7


def test_deleting_an_account_does_not_give_the_site_its_characters_back(database):
    def reserve(user_id, characters, today=TODAY):
        return speech_usage.reserve_speech(user_id, characters, today=today, connect=database)
    yesterday = TODAY - timedelta(days=1)
    assert reserve('user_a', 30, yesterday) == 'allowed'
    for user, characters in (('user_a', 100), ('user_b', 100), ('user_c', 50)):
        assert reserve(user, characters) == 'allowed'
    assert reserve('user_d', 1) == 'site_limit'
    for user, rows in (('user_a', 2), ('user_b', 1), ('user_never_spoke', 0)):
        with database() as connection, connection.cursor() as cursor:
            assert speech_usage.forget_member(cursor, user, today=TODAY) == rows
        assert reserve('user_d', 1) == 'site_limit'
    assert _used(database) == {speech_usage.DELETED_ACCOUNTS: 200, 'user_c': 50}
    with database() as connection:
        assert connection.execute('SELECT characters, user_id FROM speech_daily_usage WHERE usage_date = %s',
            (yesterday,)).fetchall() == [(30, speech_usage.DELETED_ACCOUNTS)]


def test_speech_waits_for_an_account_deletion_in_progress(database):
    from concurrent.futures import ThreadPoolExecutor, TimeoutError as StillWaiting
    for user, characters in (('user_a', 100), ('user_b', 100), ('user_c', 50)):
        assert speech_usage.reserve_speech(user, characters, today=TODAY, connect=database) == 'allowed'
    with ThreadPoolExecutor(max_workers=1) as pool:
        with database() as connection, connection.cursor() as cursor:
            speech_usage.forget_member(cursor, 'user_a', today=TODAY)
            waiting = pool.submit(speech_usage.reserve_speech, 'user_d', 1, today=TODAY, connect=database)
            with pytest.raises(StillWaiting):
                waiting.result(timeout=0.5)
        assert waiting.result(timeout=5) == 'site_limit'


def test_a_reached_limit_writes_one_plain_log_line_a_day(database, caplog, monkeypatch):
    monkeypatch.setenv('LIVE_SPEECH_SITE_DAILY_CHARACTERS', '0')
    with caplog.at_level(logging.WARNING, logger='api.speech_usage'):
        for user in ('user_a', 'user_b', 'user_a'):
            assert speech_usage.reserve_speech(user, 5, today=TODAY, connect=database) == 'site_limit'
    assert len(caplog.messages) == 1
    assert '2026-12-31' in caplog.messages[0] and 'user_' not in caplog.messages[0]


def test_migration_goes_down_cleanly(database):
    with database() as connection:
        _run_migration(connection, 'downgrade')
        assert connection.execute("SELECT to_regclass('speech_daily_usage')").fetchone()[0] is None
        _run_migration(connection, 'upgrade')
        assert connection.execute("SELECT to_regclass('speech_daily_usage')").fetchone()[0]


def _account_deletion(monkeypatch, database_url):
    """Run the app's own account-deletion handler for user_a."""
    node = next(n for n in MAIN.body if getattr(n, 'name', None) == 'clerk_webhook')
    node = ast.fix_missing_locations(ast.AsyncFunctionDef(**{**dict(ast.iter_fields(node)), 'decorator_list': []}))
    namespace = {'Request': Request, 'HTTPException': HTTPException, 'json': json, 'os': os,
        'logger': logging.getLogger('live-speech-test'), 'CLERK_WEBHOOK_SECRET': None,
        'is_production_environment': lambda: False, 'clerk': None,
        'forget_member': speech_usage.forget_member, 'get_guam_date': lambda: TODAY}
    exec(compile(ast.Module(body=[node], type_ignores=[]), 'main.py', 'exec'), namespace)
    monkeypatch.setenv('DATABASE_URL', database_url)

    async def body():
        return json.dumps({'type': 'user.deleted', 'data': {'id': 'user_a'}}).encode()
    return asyncio.run(namespace['clerk_webhook'](SimpleNamespace(body=body, headers={})))


def test_account_deletion_moves_the_speech_count_before_its_one_commit(monkeypatch):
    import psycopg2
    ran = []

    class Cursor:
        rowcount = 1
        def execute(self, query, params=()): ran.append((repr(query), params))
        def fetchone(self): return ('exists',)
        def fetchall(self): return []
        def close(self): pass
    monkeypatch.setattr(psycopg2, 'connect', lambda url: SimpleNamespace(
        cursor=Cursor, commit=lambda: ran.append(('commit', ())), rollback=lambda: None, close=lambda: None))
    _account_deletion(monkeypatch, 'postgresql://localhost/never-opened')
    speech = [n for n, (query, _) in enumerate(ran) if 'speech_daily_usage' in query and 'FROM' in query]
    assert 'INSERT' in ran[speech[-2]][0] and ran[speech[-2]][1] == (speech_usage.DELETED_ACCOUNTS, 'user_a')
    assert 'DELETE' in ran[speech[-1]][0] and ran[speech[-1]][1] == ('user_a',)
    assert [n for n, (query, _) in enumerate(ran) if query == 'commit'] == [speech[-1] + 1]
