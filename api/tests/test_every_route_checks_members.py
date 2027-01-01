"""Every signed-in route of the real app passes the one member check. A new route that skips it fails here."""
import asyncio
import inspect
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi import BackgroundTasks, HTTPException, Request, Response
from fastapi.routing import APIRoute
from pydantic import BaseModel
from pydantic.fields import FieldInfo

from api import accounts

# For everyone, signed in or not. A new route goes here only if a stranger may use it.
PUBLIC = {
    'GET /', 'GET /api/health', 'GET /api/promo/status', 'GET /api/share/{share_id}', 'GET /api/stories/available',
    'GET /api/stories/categories', 'GET /api/stories/{story_id}', 'GET /api/vocabulary/categories',
    'GET /api/vocabulary/categories/{category_id}', 'GET /api/vocabulary/flashcards/{category_id}',
    'GET /api/vocabulary/quiz/{category_id}', 'GET /api/vocabulary/search', 'GET /api/vocabulary/stats',
    'GET /api/vocabulary/words/{word_id}', 'GET /api/audio/manifest', 'GET /api/audio/published/{word:path}',
    'GET /api/vocabulary/word-of-the-day', 'GET /api/vocabulary/word/{word}',
    'POST /api/chat',  # Closed: it only says to reload
    'POST /api/webhooks/clerk',  # Clerk's signature
    'POST /api/eval/chat', 'POST /api/eval/conversations',  # Their own key
}
ANSWERS_A_BANNED_MEMBER = {'GET /api/me'}  # So that the page can say so
ANONYMOUS_TOO = {'POST /api/feedback'}


@pytest.fixture(scope='module')
def main():
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv('OPENAI_API_KEY', 'test-key')
        patch.setenv('OPENROUTER_API_KEY', 'test-key')
        patch.setenv('DATABASE_URL', 'postgresql://localhost:1/none')
        from api import main
    return main


def routes(main):
    """Every address of the app, with those in its routers. A kind of route this doesn't know fails."""
    found = {}

    def walk(router, prefix=''):
        for route in router.routes:
            if isinstance(route, APIRoute):
                found.update({f'{method} {prefix}{route.path}': route.endpoint for method in route.methods - {'HEAD'}})
            elif hasattr(route, 'original_router'):
                walk(route.original_router, prefix + route.include_context.prefix)
            else:
                assert route.name in ('openapi', 'swagger_ui_html', 'swagger_ui_redirect', 'redoc_html'), route
    walk(main.app)
    return found


def ask(endpoint, authorization='Bearer token'):
    """Call the route's own function, so a missing field can't answer before the check does."""
    def value(name, wanted):
        if name == 'authorization':
            return authorization
        if name == 'usage_type':
            return 'game'
        kind = wanted.annotation
        if kind is Request:
            return SimpleNamespace(headers={'content-type': 'application/json'}, client=SimpleNamespace(host='127.0.0.1'), json=AsyncMock(return_value={'message': 'hi', 'mode': 'english'}),
                form=AsyncMock(return_value={}), is_disconnected=AsyncMock(return_value=False))
        if kind in (BackgroundTasks, Response):
            return kind()
        if inspect.isclass(kind) and issubclass(kind, BaseModel):
            return Mock()
        default = wanted.default.default if isinstance(wanted.default, FieldInfo) else wanted.default
        return default if default not in (inspect.Parameter.empty, ...) and 'Undefined' not in repr(default) else 'x'
    given = {name: value(name, wanted) for name, wanted in inspect.signature(endpoint, eval_str=True).parameters.items()}

    async def run():
        answer = endpoint(**given)
        return await answer if inspect.isawaitable(answer) else answer
    try:
        return asyncio.run(run())
    except HTTPException as refusal:
        return refusal.status_code, refusal.detail


@pytest.fixture
def site(main, monkeypatch):
    """Someone is signed in, and anything after the check would fail loudly."""
    monkeypatch.setattr(main, '_decode_clerk_token', lambda token: {'sub': 'user_1'})
    monkeypatch.setattr(main.conversations, 'get_db_connection_with_retry', Mock(side_effect=AssertionError('past the check')))
    monkeypatch.setattr(main, 'clerk', Mock())
    main.clerk.users.get.return_value = SimpleNamespace(public_metadata={'role': 'admin'})
    for name in ('ACCOUNTS_SOURCE', 'OWNER_ADMIN_IDS'):
        monkeypatch.delenv(name, raising=False)
    row = SimpleNamespace(now={}, down=False, asked=[])

    def read_many(ids):
        if row.down:
            raise OSError('database')
        row.asked.append(list(ids))
        return row.now
    monkeypatch.setattr(accounts, 'read_many', read_many)
    return row


def test_every_route_is_public_or_asks_who_it_is(main):
    found = routes(main)
    assert len(found) >= 100 and 'GET /api/admin/audio' in found
    without = {name for name, endpoint in found.items() if 'authorization' not in inspect.signature(endpoint).parameters}
    assert without == PUBLIC


def test_no_route_writes_new_flashcards_and_saved_decks_stay(main):
    cards = {name for name in routes(main) if 'flashcard' in name}
    assert cards == {
        'GET /api/vocabulary/flashcards/{category_id}',
        'POST /api/flashcards/decks', 'GET /api/flashcards/decks', 'GET /api/flashcards/decks/{deck_id}/cards',
        'POST /api/flashcards/decks/review', 'POST /api/flashcards/review',
        'GET /api/flashcards/due', 'GET /api/flashcards/stats/summary',
        'GET /api/flashcards/next-days', 'GET /api/flashcards/stats/decks',
    }


@pytest.mark.parametrize('source', ['clerk', 'ours'])
def test_every_signed_in_route_refuses_a_banned_member_and_an_unread_table(main, site, monkeypatch, source):
    monkeypatch.setenv('ACCOUNTS_SOURCE', source)
    asked = {name: endpoint for name, endpoint in routes(main).items() if name not in PUBLIC}
    site.now = {'user_1': accounts.Member(is_admin=True, banned=True)}
    banned = {name: ask(endpoint) for name, endpoint in asked.items() if name not in ANSWERS_A_BANNED_MEMBER}
    assert {name: got for name, got in banned.items() if got != (403, accounts.BANNED)} == {}
    site.down = True
    unread = {name: ask(endpoint) for name, endpoint in asked.items()}
    assert {name: got for name, got in unread.items() if got != (503, accounts.CANNOT_CHECK)} == {}


@pytest.mark.parametrize('source', ['clerk', 'ours'])
def test_no_route_reads_the_same_member_twice(main, site, monkeypatch, source):
    monkeypatch.setenv('ACCOUNTS_SOURCE', source)
    site.now, often = {'user_1': accounts.Member(is_admin=True)}, {}
    for name, endpoint in routes(main).items():
        if name in PUBLIC:
            continue
        site.asked.clear()
        try:
            ask(endpoint)
        except Exception:  # Past the check there is nothing here to answer with
            pass
        if site.asked.count(['user_1']) != 1:
            often[name] = site.asked[:]
    assert often == {}


def test_every_signed_in_route_says_401_when_signed_out(main, site):
    asked = {name: endpoint for name, endpoint in routes(main).items() if name not in PUBLIC | ANONYMOUS_TOO}
    answers = {name: ask(endpoint, None) for name, endpoint in asked.items()}
    assert {name: got for name, got in answers.items() if not isinstance(got, tuple) or got[0] != 401} == {}


@pytest.mark.parametrize('source', ['clerk', 'ours'])
def test_every_admin_route_refuses_someone_who_is_not_an_admin(main, site, monkeypatch, source):
    monkeypatch.setenv('ACCOUNTS_SOURCE', source)
    # Each source says no while the other one would say yes.
    if source == 'clerk':
        main.clerk.users.get.return_value = SimpleNamespace(public_metadata={'role': 'user'})
        site.now = {'user_1': accounts.Member(is_admin=True)}
    asked = {name: endpoint for name, endpoint in routes(main).items() if '/api/admin' in name}
    assert len(asked) >= 25
    answers = {name: ask(endpoint) for name, endpoint in asked.items()}
    assert {name: got for name, got in answers.items() if got != (403, 'Admin access required')} == {}


def test_an_admin_route_stays_closed_when_clerk_cannot_say(main, site):
    main.clerk.users.get.side_effect = OSError('clerk')
    assert ask(routes(main)['GET /api/admin/stats']) == (503, accounts.CANNOT_CHECK)


def test_the_site_can_read_the_answer_when_something_fails(main):
    """CORS goes around the plain answers. The other way round, the browser would hide them."""
    order = [layer.cls.__name__ for layer in main.app.user_middleware]
    assert order.index('CORSMiddleware') < order.index('PlainServerErrors') == len(order) - 1
