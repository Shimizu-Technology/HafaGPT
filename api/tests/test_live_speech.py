"""Live speech needs a member and stays within its limits. The provider is never called for real."""
import ast
import asyncio
from datetime import date, datetime, timedelta, timezone
import json
import logging
import os
from pathlib import Path
from types import SimpleNamespace
from typing import Any, Callable, Iterator
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request
from fastapi.testclient import TestClient
import pytest

from api import live_speech, speech_usage

API = Path(__file__).resolve().parents[1]
MAIN = ast.parse((API / 'api' / 'main.py').read_text(encoding='utf-8'))
LINE = 'Si Yu’os ma’åse’'
Connect = Callable[[], Any]


@pytest.fixture
def provider(monkeypatch: pytest.MonkeyPatch) -> list:
    calls = []
    def generate(text: str, **options: Any) -> tuple[bytes, dict]:
        calls.append((text, options))
        return b'ID3fixture', {}
    monkeypatch.setattr(live_speech.audio_synthesis, 'generate_speech', generate)
    monkeypatch.setenv('ELEVENLABS_LIVE_MODEL', 'eleven_v4')
    return calls


def member(user_id: str = 'user_a') -> Callable:
    async def verify(authorization: str | None) -> str:
        if authorization != 'Bearer good':
            raise HTTPException(status_code=401, detail='Please sign in again.')
        return user_id
    return verify


def client(**overrides: Any) -> TestClient:
    options = dict(verify_user=member(), allow_request=lambda user_id: True,
        pronounce=lambda text: text, reserve=lambda *args, **kwargs: 'allowed') | overrides
    app = FastAPI()
    app.include_router(live_speech.create_live_speech_router(**options))
    return TestClient(app)


def say(api: TestClient, text: str = LINE, token: str | None = 'good') -> Any:
    headers = {} if token is None else {'Authorization': f'Bearer {token}'}
    return api.post('/api/tts', data={'text': text, 'voice': 'shimmer'}, headers=headers)


def must_not_reserve(*args: Any, **kwargs: Any) -> None:
    pytest.fail('a refused request must not be counted')


def test_a_member_hears_live_speech_and_the_spoken_characters_are_counted(provider: list) -> None:
    counted = []
    api = client(pronounce=lambda text: text + '!!',
        reserve=lambda user_id, characters, *, today: counted.append((user_id, characters)) or 'allowed')
    response = say(api)
    assert response.status_code == 200 and response.json()['format'] == 'mp3'
    assert [text for text, _ in provider] == [LINE]
    assert counted == [('user_a', len(LINE))]


def test_the_respelled_text_is_what_gets_counted_and_said(provider: list, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv('ELEVENLABS_LIVE_MODEL', 'eleven_multilingual_v2')
    counted = []
    api = client(pronounce=lambda text: text + '!!',
        reserve=lambda user_id, characters, *, today: counted.append(characters) or 'allowed')
    assert say(api).status_code == 200
    assert [text for text, _ in provider] == [LINE + '!!'] and counted == [len(LINE) + 2]


@pytest.mark.parametrize('token', [None, '', 'made-up'])
def test_signed_out_or_made_up_sign_in_gets_401_and_no_speech(provider: list, token: str | None) -> None:
    response = say(client(reserve=must_not_reserve, allow_request=must_not_reserve), token=token)
    assert response.status_code == 401
    assert provider == []


def _server_verify_user(signing_key: dict) -> Callable:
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


def test_the_servers_own_sign_in_check_guards_speech(provider: list) -> None:
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from jose import jwk, jwt

    def pem(key: Any) -> str:
        return key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption()).decode()

    ours, theirs = (rsa.generate_private_key(public_exponent=65537, key_size=2048) for _ in range(2))
    public = jwk.construct(pem(ours), 'RS256').public_key().to_dict() | {'kid': 'local'}
    now = datetime.now(timezone.utc)

    def token(key: Any = ours, minutes: int = 5, **claims: Any) -> str:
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


def test_burst_limit_counts_by_member(provider: list) -> None:
    seen = []
    api = client(allow_request=lambda user_id: seen.append(user_id) or len(seen) < 2)
    assert say(api).status_code == 200
    assert say(api).status_code == 429
    assert seen == ['user_a', 'user_a'] and len(provider) == 1


@pytest.mark.parametrize('allowance, status', [('member_limit', 429), ('site_limit', 503)])
def test_over_a_daily_limit_nothing_is_generated(provider: list, allowance: str, status: int) -> None:
    assert say(client(reserve=lambda *args, **kwargs: allowance)).status_code == status
    assert provider == []


def test_text_that_is_too_long_is_refused_whole_and_not_counted(provider: list) -> None:
    api = client(reserve=must_not_reserve)
    assert say(api, 'a' * (live_speech.MAX_SPEECH_CHARACTERS + 1)).status_code == 413
    assert say(api, '   ').status_code == 422
    assert provider == []
    assert say(client(), 'a' * live_speech.MAX_SPEECH_CHARACTERS).status_code == 200


def test_no_count_means_no_speech(provider: list) -> None:
    def broken(*args: Any, **kwargs: Any) -> None:
        raise RuntimeError('private database detail')
    response = say(client(reserve=broken))
    assert response.status_code == 503 and response.json()['detail'] == live_speech.UNAVAILABLE
    assert provider == []


def test_limits_come_from_the_environment_with_safe_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in ('LIVE_SPEECH_MEMBER_DAILY_CHARACTERS', 'LIVE_SPEECH_SITE_DAILY_CHARACTERS'):
        monkeypatch.delenv(name, raising=False)
    assert (speech_usage.member_daily_characters(), speech_usage.site_daily_characters()) == (40_000, 100_000)
    monkeypatch.setenv('LIVE_SPEECH_SITE_DAILY_CHARACTERS', 'lots')
    assert speech_usage.site_daily_characters() == 100_000
    monkeypatch.setenv('LIVE_SPEECH_SITE_DAILY_CHARACTERS', '0')
    monkeypatch.setenv('LIVE_SPEECH_MEMBER_DAILY_CHARACTERS', '-1')
    assert (speech_usage.member_daily_characters(), speech_usage.site_daily_characters()) == (0, 0)


def test_the_app_serves_speech_only_through_the_guarded_router() -> None:
    source = ast.unparse(MAIN)
    assert source.count('create_live_speech_router(verify_user=verify_user, allow_request=check_tts_rate_limit') == 1
    assert "'/api/tts'" not in source


# --- The shared count, on a real local database -------------------------------------------------

TODAY = date(2026, 12, 31)


def _run_migration(connection: Any, step: str) -> None:
    path = next((API / 'alembic' / 'versions').glob('v6w7x8y9z0a1_*.py'))
    node = next(n for n in ast.parse(path.read_text()).body if getattr(n, 'name', None) == step)
    namespace = {'op': SimpleNamespace(execute=connection.execute,
        drop_table=lambda name: connection.execute(f'DROP TABLE {name}'))}
    exec(compile(ast.Module(body=[node], type_ignores=[]), str(path), 'exec'), namespace)
    namespace[step]()


@pytest.fixture
def database(monkeypatch: pytest.MonkeyPatch) -> Iterator[Connect]:
    dsn = os.getenv('SPEECH_USAGE_TEST_DATABASE_URL')
    if not dsn:
        pytest.skip('Set SPEECH_USAGE_TEST_DATABASE_URL to a disposable local PostgreSQL database')
    import psycopg
    schema = 'speech_test_' + uuid4().hex
    def connect() -> Any:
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


def _used(connect: Connect) -> dict[str, int]:
    with connect() as connection:
        return dict(connection.execute('''SELECT user_id, characters FROM speech_daily_usage
            WHERE usage_date = %s AND characters > 0''', (TODAY,)).fetchall())


def test_counts_per_member_per_day_up_to_each_limit(database: Connect) -> None:
    def reserve(user_id: str, characters: int, today: date = TODAY) -> str:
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
def test_requests_at_the_same_moment_cannot_pass_a_limit_together(database: Connect, users: list[str], limit: int) -> None:
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=20) as pool:
        results = list(pool.map(lambda user: speech_usage.reserve_speech(user, 7, today=TODAY, connect=database), users))
    assert results.count('allowed') == limit // 7
    assert sum(_used(database).values()) == limit // 7 * 7


def test_deleting_an_account_does_not_give_the_site_its_characters_back(database: Connect) -> None:
    def reserve(user_id: str, characters: int, today: date = TODAY) -> str:
        return speech_usage.reserve_speech(user_id, characters, today=today, connect=database)
    yesterday = TODAY - timedelta(days=1)
    assert reserve('user_a', 30, yesterday) == 'allowed'
    for user, characters in (('user_a', 100), ('user_b', 100), ('user_c', 50)):
        assert reserve(user, characters) == 'allowed'
    assert reserve('user_d', 1) == 'site_limit'
    for user, rows in (('user_a', 2), ('user_b', 1), ('user_never_spoke', 0)):
        with database() as connection, connection.cursor() as cursor:
            assert speech_usage.forget_member(cursor, user) == rows
        assert reserve('user_d', 1) == 'site_limit'
    assert _used(database) == {speech_usage.DELETED_ACCOUNTS: 200, 'user_c': 50}
    with database() as connection:
        assert connection.execute('SELECT characters, user_id FROM speech_daily_usage WHERE usage_date = %s',
            (yesterday,)).fetchall() == [(30, speech_usage.DELETED_ACCOUNTS)]


def test_speech_during_an_account_deletion_gets_the_right_total_without_waiting(database: Connect) -> None:
    from concurrent.futures import ThreadPoolExecutor
    def reserve(user_id: str, characters: int) -> str:
        return speech_usage.reserve_speech(user_id, characters, today=TODAY, connect=database)
    for user, characters in (('user_a', 100), ('user_b', 100), ('user_c', 40)):
        assert reserve(user, characters) == 'allowed'
    with ThreadPoolExecutor(max_workers=1) as pool:
        with database() as connection, connection.cursor() as cursor:
            speech_usage.forget_member(cursor, 'user_a')
            # Not committed yet: the member still counts, and nobody waits.
            assert pool.submit(reserve, 'user_d', 11).result(timeout=2) == 'site_limit'
            assert pool.submit(reserve, 'user_d', 6).result(timeout=2) == 'allowed'
        assert reserve('user_d', 5) == 'site_limit'
        assert reserve('user_d', 4) == 'allowed'
    assert _used(database) == {speech_usage.DELETED_ACCOUNTS: 100, 'user_b': 100, 'user_c': 40, 'user_d': 10}


def test_account_deletions_at_the_same_moment_keep_every_count(database: Connect) -> None:
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    users, days = [f'user_{n}' for n in range(12)], [TODAY - timedelta(days=n) for n in range(3)]
    with database() as connection:
        for index, user in enumerate(users):
            # Written in a different day order for each member.
            for day in days[index % 3:] + days[:index % 3]:
                connection.execute('INSERT INTO speech_daily_usage VALUES (%s, %s, 10)', (day, user))
    together = Barrier(len(users))
    def forget(user: str) -> int:
        with database() as connection, connection.cursor() as cursor:
            together.wait(timeout=10)
            return speech_usage.forget_member(cursor, user)
    with ThreadPoolExecutor(max_workers=len(users)) as pool:
        assert list(pool.map(forget, users)) == [3] * len(users)
    with database() as connection:
        assert sorted(connection.execute('SELECT usage_date, user_id, characters FROM speech_daily_usage').fetchall()) \
            == sorted((day, speech_usage.DELETED_ACCOUNTS, 120) for day in days)


def test_a_count_still_being_written_is_kept_when_its_account_is_deleted(database: Connect) -> None:
    """The member's last request, on a new Guam day, commits while the deletion is already waiting for it."""
    from concurrent.futures import ThreadPoolExecutor, TimeoutError as StillWaiting
    tomorrow = TODAY + timedelta(days=1)
    for day in (TODAY, tomorrow):
        assert speech_usage.reserve_speech('user_a', 30, today=day, connect=database) == 'allowed'
    def forget() -> int:
        with database() as connection, connection.cursor() as cursor:
            return speech_usage.forget_member(cursor, 'user_a')
    with ThreadPoolExecutor(max_workers=1) as pool:
        with database() as connection:
            connection.execute("UPDATE speech_daily_usage SET characters = characters + 7 WHERE usage_date = %s AND user_id = 'user_a'", (tomorrow,))
            deleting = pool.submit(forget)
            with pytest.raises(StillWaiting):
                deleting.result(timeout=0.5)
        assert deleting.result(timeout=5) == 2
    with database() as connection:
        assert sorted(connection.execute('SELECT usage_date, user_id, characters FROM speech_daily_usage').fetchall()) \
            == [(TODAY, speech_usage.DELETED_ACCOUNTS, 30), (tomorrow, speech_usage.DELETED_ACCOUNTS, 37)]


def test_a_reached_limit_writes_one_plain_log_line_a_day(database: Connect, caplog: pytest.LogCaptureFixture, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv('LIVE_SPEECH_SITE_DAILY_CHARACTERS', '0')
    with caplog.at_level(logging.WARNING, logger='api.speech_usage'):
        for user in ('user_a', 'user_b', 'user_a'):
            assert speech_usage.reserve_speech(user, 5, today=TODAY, connect=database) == 'site_limit'
    assert len(caplog.messages) == 1
    assert '2026-12-31' in caplog.messages[0] and 'user_' not in caplog.messages[0]


def test_migration_goes_down_cleanly(database: Connect) -> None:
    with database() as connection:
        _run_migration(connection, 'downgrade')
        assert connection.execute("SELECT to_regclass('speech_daily_usage')").fetchone()[0] is None
        _run_migration(connection, 'upgrade')
        assert connection.execute("SELECT to_regclass('speech_daily_usage')").fetchone()[0]


def _account_deletion(monkeypatch: pytest.MonkeyPatch, database_url: str) -> dict:
    """Run the app's own account-deletion handler for user_a."""
    node = next(n for n in MAIN.body if getattr(n, 'name', None) == 'clerk_webhook')
    node = ast.fix_missing_locations(ast.AsyncFunctionDef(**{**dict(ast.iter_fields(node)), 'decorator_list': []}))
    namespace = {'Request': Request, 'HTTPException': HTTPException, 'json': json, 'os': os,
        'logger': logging.getLogger('live-speech-test'), 'CLERK_WEBHOOK_SECRET': None,
        'is_production_environment': lambda: False, 'clerk': None,
        'forget_member': speech_usage.forget_member}
    exec(compile(ast.Module(body=[node], type_ignores=[]), 'main.py', 'exec'), namespace)
    monkeypatch.setenv('DATABASE_URL', database_url)

    async def body() -> bytes:
        return json.dumps({'type': 'user.deleted', 'data': {'id': 'user_a'}}).encode()
    return asyncio.run(namespace['clerk_webhook'](SimpleNamespace(body=body, headers={})))


def test_account_deletion_moves_the_speech_count_before_its_one_commit(monkeypatch: pytest.MonkeyPatch) -> None:
    import psycopg2
    ran = []

    class Cursor:
        rowcount = 1
        def execute(self, query: Any, params: tuple = ()) -> None: ran.append((repr(query), params))
        def fetchone(self) -> tuple: return ('exists',)
        def close(self) -> None: pass
    monkeypatch.setattr(psycopg2, 'connect', lambda url: SimpleNamespace(
        cursor=Cursor, commit=lambda: ran.append(('commit', ())), rollback=lambda: None, close=lambda: None))
    _account_deletion(monkeypatch, 'postgresql://localhost/never-opened')
    moved = [n for n, (query, _) in enumerate(ran) if 'WITH gone AS' in query]
    assert len(moved) == 1 and ran[moved[0]][1] == ('user_a', speech_usage.DELETED_ACCOUNTS)
    commits = [n for n, (query, _) in enumerate(ran) if query == 'commit']
    assert len(commits) == 1 and moved[0] < commits[0]
