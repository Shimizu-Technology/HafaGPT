"""Who someone is here, in both modes: the two settings, /api/me, edits, and what happens when something is down."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
import logging
import threading
import time
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import httpx
import pytest
from clerk_backend_api.models import SDKError
from fastapi import HTTPException
from fastapi.testclient import TestClient

from api import accounts, clerk_users, paid_plans
from api.accounts import Member
from api.models import AdminUserInfo
from test_every_route_checks_members import main  # noqa: F401

ME, ADMIN, OWNER = 'user_me', 'user_admin', 'user_owner'
DAY = 24 * 60 * 60 * 1000


@pytest.fixture(autouse=True)
def settings(monkeypatch):
    for name in ('ACCOUNTS_SOURCE', 'ADMIN_EDITS', 'OWNER_ADMIN_IDS'):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setattr(paid_plans, '_answers', {})
    monkeypatch.setattr(paid_plans, '_plans', {})


# The settings

@pytest.mark.parametrize('value,ours,said', [
    (None, False, 'source=clerk (not set)'), ('', False, 'source=clerk (not set)'), ('clerk', False, 'source=clerk,'),
    ('our', False, 'source=clerk,'), ('true', False, 'source=clerk,'), ('ours', True, 'source=ours,'), (' Ours ', True, 'source=ours,'),
])
def test_only_the_exact_word_moves_to_our_table_and_startup_says_which(monkeypatch, caplog, value, ours, said):
    if value is not None:
        monkeypatch.setenv('ACCOUNTS_SOURCE', value)
    caplog.set_level(logging.INFO)
    accounts.log_settings()
    assert accounts.ours() is ours and said in caplog.text
    assert ('is neither "clerk" nor "ours", so it is "clerk"' in caplog.text) == (value in ('our', 'true'))


@pytest.mark.parametrize('value,on', [(None, True), ('', True), ('on', True), ('ON ', True), ('off', False), ('of', False), ('false', False)])
def test_a_misspelled_pause_still_pauses(monkeypatch, value, on):
    if value is not None:
        monkeypatch.setenv('ADMIN_EDITS', value)
    assert accounts.edits_on() is on


@pytest.mark.parametrize('value,owners', [
    ('', set()), (' , ', set()), ('user_1', {'user_1'}), (' user_1 , user_2,', {'user_1', 'user_2'}),
    ('*', set()), ('someone@example.test', set()), ('user_', set()), ('user_1 user_2', set()), ('user_1,leon', {'user_1'}),
])
def test_an_owner_is_named_by_a_member_id_and_nothing_else(monkeypatch, value, owners):
    monkeypatch.setenv('OWNER_ADMIN_IDS', value)
    assert accounts.owners() == owners


def test_startup_names_nobody_and_warns_when_there_is_no_owner(monkeypatch, caplog):
    caplog.set_level(logging.INFO)
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    accounts.log_settings()
    assert 'OWNER_ADMIN_IDS names nobody' in caplog.text
    caplog.clear()
    monkeypatch.setenv('OWNER_ADMIN_IDS', 'user_secret,someone@example.test')
    accounts.log_settings()
    assert 'owners=1' in caplog.text and 'has 1 entry(s) that are not' in caplog.text
    assert 'user_secret' not in caplog.text and 'someone' not in caplog.text and 'names nobody' not in caplog.text


@pytest.fixture
def table(monkeypatch):
    """What our table says, or `down`."""
    held = SimpleNamespace(rows={}, down=False)

    def read_many(ids):
        if held.down:
            raise OSError('postgresql://secret')
        return {name: held.rows[name] for name in ids if name in held.rows}
    monkeypatch.setattr(accounts, 'read_many', read_many)
    monkeypatch.setattr(accounts, 'any_rows', lambda: bool(held.rows))
    return held


@pytest.mark.parametrize('source', ['clerk', 'ours'])
def test_without_an_owner_nobody_gains_anything(monkeypatch, table, source):
    monkeypatch.setenv('ACCOUNTS_SOURCE', source)
    assert accounts.read(ME) == Member()
    table.rows = {ADMIN: Member(is_admin=True)}
    assert accounts.read(ADMIN).is_admin and not accounts.read(ME).is_admin


def test_an_owner_is_never_banned_and_is_an_admin_only_with_our_table(monkeypatch, table):
    monkeypatch.setenv('OWNER_ADMIN_IDS', OWNER)
    table.rows = {OWNER: Member(banned=True)}
    assert accounts.allowed(OWNER) == Member()
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    assert accounts.allowed(OWNER) == Member(is_admin=True)
    monkeypatch.setenv('OWNER_ADMIN_IDS', '')  # Taken out: the access goes at once
    with pytest.raises(HTTPException) as refusal:
        accounts.allowed(OWNER)
    assert refusal.value.status_code == 403


def test_an_unread_table_lets_nobody_in_not_even_an_owner(monkeypatch, table, caplog):
    monkeypatch.setenv('OWNER_ADMIN_IDS', OWNER)
    table.down = True
    for name in (ME, OWNER):
        with pytest.raises(HTTPException) as refusal:
            accounts.allowed(name)
        assert (refusal.value.status_code, refusal.value.detail) == (503, accounts.CANNOT_CHECK)
    assert 'secret' not in caplog.text and ME not in caplog.text


# A paid plan, with our own table

def plan(status='active', *, default=False, ends_in=20 * DAY, name='Premium'):
    return SimpleNamespace(status=status, period_end=None if ends_in is None else int(time.time() * 1000) + ends_in,
        plan=name and SimpleNamespace(is_default=default, name=name))


FREE = plan(default=True, ends_in=None, name='Free')


def refusal_from_clerk(status):
    return SDKError('refused', httpx.Response(status, request=httpx.Request('GET', 'https://clerk.test')), '{}')


def clerk_with(*items, record=None, error=None):
    clerk = Mock()
    clerk.users.get.return_value = SimpleNamespace(public_metadata=record or {}, first_name='Demo', last_name='Admin')
    clerk.users.get_billing_subscription.return_value = SimpleNamespace(subscription_items=list(items))
    clerk.users.get_billing_subscription.side_effect = error
    return clerk


@pytest.mark.parametrize('items,error,premium,name', [
    ([FREE], None, False, None),
    ([], None, False, None),
    ([plan()], None, True, 'Premium'),
    ([plan('canceled')], None, True, 'Premium'),
    ([plan('canceled', ends_in=-DAY), FREE], None, False, None),
    ([plan(name=None)], None, None, None),  # Running, but Clerk doesn't say which
    ([], refusal_from_clerk(404), False, None),
    ([], refusal_from_clerk(500), None, None),
    ([], refusal_from_clerk(429), None, None),
    ([], refusal_from_clerk(401), None, None),
    ([], httpx.ReadTimeout('slow'), None, None),
])
def test_a_plan_is_read_from_clerk_and_never_guessed(monkeypatch, table, items, error, premium, name):
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    clerk = clerk_with(*items, record={'is_premium': True}, error=error)  # An old flag doesn't decide
    got = paid_plans.standing(ME, clerk, Member())
    assert (got.premium, got.plan_name) == (premium, name)
    assert paid_plans.has_paid_plan(ME, clerk) is (premium is not False)  # Can't tell: the member isn't stopped
    clerk.users.get.assert_not_called()
    assert clerk.users.get_billing_subscription.call_count == 1  # Remembered
    assert clerk.users.get_billing_subscription.call_args.kwargs['timeout_ms'] <= 5000


@pytest.mark.parametrize('member,why', [
    (Member(friends_family=True), 'friends_family'), (Member(given_premium=True), 'given'),
    (Member(friends_family=True, given_premium=True), 'friends_family'),
])
def test_what_an_admin_gave_needs_no_call_to_clerk(monkeypatch, table, member, why):
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    table.rows, clerk = {ME: member}, Mock()
    assert paid_plans.standing(ME, clerk, member) == paid_plans.Standing(True, why)
    assert paid_plans.has_paid_plan(ME, clerk) and clerk.mock_calls == []
    table.rows = {}  # Taken back: counts at once
    clerk = clerk_with(FREE)
    assert not paid_plans.has_paid_plan(ME, clerk)


def test_being_an_admin_does_not_give_premium(monkeypatch, table):
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    monkeypatch.setenv('OWNER_ADMIN_IDS', ME)
    table.rows = {ME: Member(is_admin=True)}
    assert not paid_plans.has_paid_plan(ME, clerk_with(FREE))


@pytest.mark.parametrize('items,seconds', [
    (lambda: plan(), 300), (lambda: plan(ends_in=60_000), 60), (lambda: FREE, 15), (lambda: plan(name=None), 60)])
def test_an_answer_is_not_kept_past_the_paid_period(monkeypatch, items, seconds):
    clock = SimpleNamespace(now=1000.0)
    monkeypatch.setattr(paid_plans.time, 'monotonic', lambda: clock.now)
    clerk = clerk_with(items())
    paid_plans.running_plan(ME, clerk)
    clock.now += seconds - 3
    paid_plans.running_plan(ME, clerk)
    assert clerk.users.get_billing_subscription.call_count == 1
    clock.now += 4
    paid_plans.running_plan(ME, clerk)
    assert clerk.users.get_billing_subscription.call_count == 2


def test_from_the_end_of_the_paid_period_clerk_is_asked_each_time():
    clerk = clerk_with(plan(ends_in=-5000))  # Clerk still says active: a renewal is on its way, or not
    assert paid_plans.running_plan(ME, clerk).premium is True
    clerk.users.get_billing_subscription.return_value = SimpleNamespace(subscription_items=[FREE])
    assert paid_plans.running_plan(ME, clerk).premium is False


# Over HTTP, in the real app

@pytest.fixture
def web(main, table, monkeypatch):  # noqa: F811
    """`web(ME, 'GET', '/api/me')`. The sign-in token is the member's ID; the gift is off."""
    monkeypatch.setattr(main, '_decode_clerk_token', lambda token: {'sub': token})
    monkeypatch.setattr(main, 'check_rate_limit', lambda _: True)
    monkeypatch.setattr(main, 'get_site_setting', lambda key, default=None: {'promo_enabled': 'false'}.get(key, default))
    monkeypatch.setattr(main, 'admin_user_info', AsyncMock(return_value=AdminUserInfo(user_id=ME)))
    client = TestClient(main.app)

    def ask(user, method, path, **body):
        reply = client.request(method, path, headers={'Authorization': f'Bearer {user}'} if user else {}, **({'json': body} if body else {}))
        ask.headers = reply.headers
        answer = reply.json()
        return reply.status_code, answer if reply.is_success or 'error' not in answer else answer['error']
    ask.clerk = lambda *args, **more: monkeypatch.setattr(main, 'clerk', clerk_with(*args, **more)) or main.clerk
    ask.clerk(FREE)
    return ask


def me(web):
    status, answer = web(ME, 'GET', '/api/me')
    assert status == 200 and web.headers['cache-control'] == 'no-store'
    return {key: value for key, value in answer.items() if value is not None or key == 'premium'}


# A free plan that was written down as Premium.
FREE_RECORD = {'is_premium': True, 'subscription_status': 'active', 'plan_name': 'Free'}
PLAIN = dict(admin=False, owner=False, banned=False, premium=False)


@pytest.mark.parametrize('record,said', [
    ({}, {}),
    ({'role': 'admin'}, {'admin': True}),
    ({'is_premium': True, 'whitelisted': True, 'updated_by': 'x'}, {'premium': True, 'premium_from': 'friends_family'}),
    ({'is_premium': True, 'updated_by': 'x'}, {'premium': True, 'premium_from': 'given'}),
    ({'is_premium': True, 'subscription_status': 'active', 'plan_name': 'Premium'},
        {'premium': True, 'premium_from': 'plan', 'plan_name': 'Premium'}),
    (FREE_RECORD, {}),
    (FREE_RECORD | {'role': 'admin'}, {'admin': True}),
])
def test_me_says_what_clerk_says_until_the_switch(web, table, record, said):
    table.rows = {ME: Member(is_admin=True, given_premium=True)}  # Doesn't decide yet
    web.clerk(plan(), record=record)
    assert me(web) == PLAIN | said


@pytest.mark.parametrize('change,why', [
    ({'updated_by': 'x'}, 'given'), ({'premium_source': 'admin'}, 'given'), ({'premium_source': 'billing'}, 'plan'),
    ({'premium_source': 'someone'}, 'plan'), ({'subscription_status': None}, 'given'),
    ({'is_whitelisted': True}, 'friends_family'), ({'whitelisted': True}, 'friends_family'),
    ({'plan_name': 'Premium'}, 'plan'), ({'plan_name': 'free'}, 'plan'), ({'plan_name': 'Free trial'}, 'plan'), ({'plan_name': None}, 'plan'),
])
def test_only_a_free_plan_nobody_else_touched_is_left_out(change, why):
    assert paid_plans.recorded_standing(FREE_RECORD) == paid_plans.Standing(False)
    kept = paid_plans.recorded_standing(FREE_RECORD | change)
    assert (kept.premium, kept.why) == (True, why)


@pytest.mark.parametrize('row,items,said', [
    (Member(), [FREE], {}),
    (Member(is_admin=True), [FREE], {'admin': True}),
    (Member(friends_family=True), [FREE], {'premium': True, 'premium_from': 'friends_family'}),
    (Member(given_premium=True), [plan()], {'premium': True, 'premium_from': 'given'}),
    (Member(), [plan()], {'premium': True, 'premium_from': 'plan', 'plan_name': 'Premium'}),
    (Member(), [plan(name=None)], {'premium': None}),
])
def test_me_says_what_our_table_and_the_subscription_say_after_it(web, table, monkeypatch, row, items, said):
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    table.rows = {ME: row}
    clerk = web.clerk(*items, record={'role': 'admin', 'is_premium': True})
    assert me(web) == PLAIN | said
    clerk.users.get.assert_not_called()


@pytest.mark.parametrize('source', ['clerk', 'ours'])
def test_me_tells_a_banned_member_and_nothing_more(web, table, monkeypatch, source):
    monkeypatch.setenv('ACCOUNTS_SOURCE', source)
    table.rows = {ME: Member(is_admin=True, given_premium=True, banned=True)}
    clerk = web.clerk(record={'role': 'admin', 'is_premium': True})
    assert me(web) == PLAIN | {'banned': True}
    assert clerk.mock_calls == []


def test_me_with_clerk_down(web, table, monkeypatch):
    web.clerk().users.get.side_effect = httpx.ReadTimeout('slow')
    assert web(ME, 'GET', '/api/me') == (503, accounts.CANNOT_CHECK)
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    web.clerk(error=httpx.ReadTimeout('slow'))
    assert me(web) == PLAIN | {'premium': None}


@pytest.mark.parametrize('source', ['clerk', 'ours'])
def test_the_gift_shows_its_end_and_asks_nothing_about_a_plan(web, main, monkeypatch, source):  # noqa: F811
    monkeypatch.setenv('ACCOUNTS_SOURCE', source)
    monkeypatch.setattr(main, 'get_site_setting',
        lambda key, default=None: {'promo_enabled': 'true', 'promo_end_date': '2026-12-31'}[key])
    from datetime import date
    monkeypatch.setattr(main, 'get_guam_date', lambda: date(2026, 12, 31))
    clerk = web.clerk(plan())
    assert me(web) == PLAIN | {'premium': True, 'premium_from': 'gift', 'gift_ends_at': '2027-01-01T00:00:00+10:00'}
    clerk.users.get_billing_subscription.assert_not_called()
    monkeypatch.setattr(main, 'get_guam_date', lambda: date(2027, 1, 1))
    web.clerk(FREE)
    assert me(web) == PLAIN


def test_a_request_that_reaches_a_limit_still_reads_the_table_once(web, main, table, monkeypatch):  # noqa: F811
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    real, asked = accounts.read_many, []
    monkeypatch.setattr(accounts, 'read_many', lambda ids: asked.append(ids) or real(ids))
    counts = Mock()
    counts.cursor.return_value.fetchone.return_value = (8, 0, 0)
    monkeypatch.setattr(main.conversations, 'get_db_connection_with_retry', lambda **_: counts)
    monkeypatch.setattr(main.tutor_reservations, 'reserve_usage', lambda *_, is_premium, **__: dict(
        success=is_premium, status='reserved' if is_premium else 'retryable', new_count=8, remaining=0, limit=8, is_premium=is_premium))
    for method, path in (('GET', '/api/usage/today'), ('POST', '/api/usage/increment/chat')):
        for row, premium in ((Member(given_premium=True), True), (Member(), False), (Member(friends_family=True), True)):
            table.rows = {ME: row}
            asked.clear()
            status, answer = web(ME, method, path)
            assert (status, answer['is_premium'], asked) == (200, premium, [[ME]])  # Once, and never the last request's


def test_a_thread_of_the_request_knows_who_was_checked(table):
    accounts.remember(ME, Member(given_premium=True))
    table.down, found = True, []
    look = lambda: found.append(accounts.checked(ME))  # noqa: E731
    threading.Thread(target=accounts.in_this_request(look)).run()
    assert found == [Member(given_premium=True)]
    with pytest.raises(HTTPException):
        accounts.checked('user_2')  # Someone else is never answered from memory


NEW, OLD = f'/api/admin/members/{ME}', f'/api/admin/users/{ME}'


def test_edits_go_to_clerk_until_the_switch_from_either_page(web, table, monkeypatch):
    saved = Mock()
    monkeypatch.setattr(accounts, 'edit', saved)
    for path, body in ((NEW, {'friends_family': True}), (OLD, {'is_whitelisted': True})):
        clerk = web.clerk(record={'role': 'admin'})
        assert web(ADMIN, 'PATCH', path, **body)[0] == 200
        sent = clerk.users.update_metadata.call_args.kwargs
        assert sent['user_id'] == ME and sent['public_metadata']['is_whitelisted'] is True
    saved.assert_not_called()


@pytest.mark.parametrize('body,sent', [
    ({'is_admin': True}, {'role': 'admin'}), ({'is_admin': False}, {'role': None}),
    ({'given_premium': True}, {'is_premium': True, 'premium_source': 'admin'}),
])
def test_each_new_field_has_its_old_one(web, body, sent):
    clerk = web.clerk(record={'role': 'admin'})
    assert web(ADMIN, 'PATCH', NEW, **body)[0] == 200
    assert sent.items() <= clerk.users.update_metadata.call_args.kwargs['public_metadata'].items()


def test_after_the_switch_the_new_page_saves_here_and_the_old_one_says_reload(web, table, monkeypatch):
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    table.rows = {ADMIN: Member(is_admin=True)}
    asked = []

    def save(admin, member, changes, exists):
        asked.append((admin, member, changes, exists()))
        return list(changes)
    monkeypatch.setattr(accounts, 'edit', save)
    clerk = web.clerk()
    assert web(ADMIN, 'PATCH', NEW, given_premium=False, is_admin=True)[0] == 200
    assert asked == [(ADMIN, ME, {'given_premium': False, 'is_admin': True}, True)]
    assert web(ADMIN, 'PATCH', OLD, role='admin') == (409, accounts.RELOAD)
    clerk.users.update_metadata.assert_not_called()
    clerk.users.get.side_effect = refusal_from_clerk(404)
    web(ADMIN, 'PATCH', NEW, banned=True)
    assert asked[-1][3] is False
    clerk.users.get.side_effect = httpx.ReadTimeout('slow')
    assert web(ADMIN, 'PATCH', NEW, banned=True) == (503, accounts.CANNOT_CHECK)


@pytest.mark.parametrize('source', ['clerk', 'ours'])
def test_a_pause_stops_both_pages_and_reading_still_works(web, table, monkeypatch, source):
    monkeypatch.setenv('ACCOUNTS_SOURCE', source)
    monkeypatch.setenv('ADMIN_EDITS', 'off')
    monkeypatch.setattr(accounts, 'edit', Mock(side_effect=AssertionError))
    monkeypatch.setattr(accounts, 'last_changes', lambda: [])
    table.rows = {ADMIN: Member(is_admin=True)}
    clerk = web.clerk(record={'role': 'admin'})
    for path, body in ((NEW, {'banned': True}), (OLD, {'is_banned': True})):
        assert web(ADMIN, 'PATCH', path, **body) == (409, accounts.EDITS_PAUSED)
    clerk.users.update_metadata.assert_not_called()
    assert web(ADMIN, 'GET', '/api/admin/member-changes') == (200, [])


def test_an_edit_says_exactly_what_changes(web, table, monkeypatch):
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    table.rows = {ADMIN: Member(is_admin=True)}
    assert web(ADMIN, 'PATCH', NEW, is_admin=None)[0] == 400
    assert web(ADMIN, 'PATCH', NEW, is_admin='yes')[0] == 422
    assert web(ADMIN, 'PATCH', NEW, role='admin')[0] == 422
    assert web(ME, 'PATCH', NEW, is_admin=True) == (403, 'Admin access required')


@pytest.mark.parametrize('rows', [{}, {ME: Member(banned=True)}])
@pytest.mark.parametrize('banned', [True, False])
def test_until_our_table_decides_a_ban_is_refused_and_nothing_is_written(web, table, rows, banned):
    table.rows = rows
    clerk = web.clerk(record={'role': 'admin'})
    for path, body in ((NEW, {'banned': banned}), (NEW, {'banned': banned, 'given_premium': True}), (OLD, {'is_banned': banned})):
        assert web(ADMIN, 'PATCH', path, **body) == (409, "Bans can't be changed right now.")
    clerk.users.update_metadata.assert_not_called()


def test_a_person_says_whether_their_ban_can_be_changed(main, web, table, monkeypatch):  # noqa: F811
    monkeypatch.setenv('OWNER_ADMIN_IDS', OWNER)
    asked = [SimpleNamespace(id=name, public_metadata={}) for name in (ME, OWNER)]
    assert [facts['can_change_ban'] for facts in main.member_facts(asked).values()] == [False, False]
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    assert [facts['can_change_ban'] for facts in main.member_facts(asked).values()] == [True, False]


def test_going_back_keeps_bans(web, table):
    """ACCOUNTS_SOURCE=clerk again, after the table was filled and used."""
    table.rows = {ME: Member(banned=True), 'user_2': Member(is_admin=True)}
    web.clerk(record={'role': 'admin'})
    assert web(ME, 'GET', '/api/admin/member-changes') == (403, accounts.BANNED)
    web.clerk(record={'role': 'user'})
    assert web('user_2', 'GET', '/api/admin/member-changes')[0] == 403  # Clerk decides who is an admin again


def test_the_history_shows_names_and_still_shows_without_clerk(web, table, monkeypatch):
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    table.rows = {ADMIN: Member(is_admin=True)}
    line = dict(changed_at='2027-01-01T00:00:00Z', changed_by=ADMIN, member_id='deleted-account', field='banned', new_value=True)
    monkeypatch.setattr(accounts, 'last_changes', lambda: [dict(line)])
    clerk = web.clerk()
    clerk.users.list.return_value = [SimpleNamespace(id=ADMIN, first_name='Demo', last_name='Admin', email_addresses=[])]
    status, lines = web(ADMIN, 'GET', '/api/admin/member-changes')
    assert status == 200 and lines == [{**line, 'changed_by_name': 'Demo Admin', 'member_name': None}]
    assert clerk.users.list.call_args.kwargs['request']['user_id'] == [ADMIN]
    clerk.users.list.side_effect = httpx.ReadTimeout('slow')
    assert web(ADMIN, 'GET', '/api/admin/member-changes') == (200, [{**line, 'changed_by_name': None, 'member_name': None}])


# The person an admin opens

@pytest.fixture
def person(web, main, table, monkeypatch):  # noqa: F811
    """`person(plan(...), row=Member(...), record={...})`: what the admin page gets for them."""
    counts = Mock()
    counts.cursor.return_value.fetchone.return_value = (0, 0, 0)
    counts.cursor.return_value.fetchall.return_value = []
    monkeypatch.setattr('psycopg2.connect', lambda *_: counts)
    monkeypatch.setenv('DATABASE_URL', 'postgresql://localhost:1/none')

    def look(*items, row=Member(), record=None, error=None):
        paid_plans.forget(ME)
        table.rows = {ADMIN: Member(is_admin=True), ME: row}
        clerk = web.clerk(*items, error=error)
        clerk.users.get.return_value = SimpleNamespace(id=ME, public_metadata=record or {})
        shown = main._admin_user_info(ME)
        return shown
    return look


@pytest.mark.parametrize('items,error,row,said', [
    ([plan()], None, Member(), (True, 'Premium', 'active', False)),
    ([plan('canceled', ends_in=200_000)], None, Member(), (True, 'Premium', 'canceled', True)),
    ([plan('canceled', ends_in=-1000), FREE], None, Member(), (False, None, None, False)),
    ([plan('past_due'), FREE], None, Member(), (False, 'Premium', 'past_due', False)),
    ([FREE], None, Member(), (False, None, None, False)),
    ([], httpx.ReadTimeout('slow'), Member(), (None, None, 'unknown', False)),
    ([plan(name=None)], None, Member(), (None, None, 'unknown', False)),
    # What an admin gave is known either way, and says nothing about the plan.
    ([], httpx.ReadTimeout('slow'), Member(given_premium=True), (True, None, 'unknown', False)),
    ([plan('canceled', ends_in=200_000)], None, Member(friends_family=True), (True, 'Premium', 'canceled', True)),
    ([FREE], None, Member(friends_family=True), (True, None, None, False)),
])
def test_a_person_shows_what_they_can_use_apart_from_their_plan(person, monkeypatch, items, error, row, said):
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    shown = person(*items, row=row, error=error)
    assert (shown.is_premium, shown.plan_name, shown.subscription_status, bool(shown.paid_until)) == said
    if shown.paid_until:
        assert shown.paid_until[:10] == time.strftime('%Y-%m-%d', time.gmtime(items[0].period_end / 1000))


@pytest.mark.parametrize('row,record,banned', [
    (Member(), {'is_banned': True}, False), (Member(banned=True), {}, True), (Member(banned=True), {'is_banned': False}, True)])
def test_after_the_table_was_filled_its_ban_is_the_one_shown(person, row, record, banned):
    assert person(row=row, record=record).is_banned is banned


def test_before_the_table_is_filled_clerks_ban_is_shown_and_an_owners_never(main, web, table, monkeypatch):  # noqa: F811
    asked = [SimpleNamespace(id=ME, public_metadata={'is_banned': True}), SimpleNamespace(id=OWNER, public_metadata={})]
    asked[1].public_metadata['is_banned'] = True
    monkeypatch.setenv('OWNER_ADMIN_IDS', OWNER)
    assert [facts['is_banned'] for facts in main.member_facts(asked).values()] == [True, False]
    table.rows = {OWNER: Member(banned=True)}
    assert [facts['is_banned'] for facts in main.member_facts(asked).values()] == [False, False]


@pytest.mark.parametrize('record,kept', [
    ({'is_premium': True, 'updated_by': 'x', 'subscription_status': 'active'}, None),
    ({'is_premium': True, 'updated_by': 'x'}, None), ({}, None),
    ({'is_premium': True, 'subscription_status': 'active'}, 'billing'),
    ({'is_premium': True, 'premium_source': 'admin', 'updated_by': 'x'}, 'admin'),
])
def test_an_edit_that_is_not_about_premium_writes_down_no_guess(web, record, kept):
    clerk = web.clerk(record={'role': 'admin'} | record)
    before = paid_plans.source({'role': 'admin'} | record)
    assert web(ADMIN, 'PATCH', NEW, is_admin=False)[0] == 200
    sent = clerk.users.update_metadata.call_args.kwargs['public_metadata']
    assert sent.get('premium_source') == kept
    assert paid_plans.source({**record, **sent}) == before  # And the daily count reads it as before


# An edit whose answer is lost

def lost_at(step):
    conn = Mock()
    conn.cursor.return_value.fetchall.return_value = [(ADMIN, True, False, False, False)]
    if step == 'commit':
        conn.commit.side_effect = OSError('gone')
    else:
        conn.cursor.return_value.execute.side_effect = OSError('gone')
    conn.rollback.side_effect = OSError('gone too')
    return conn


def test_an_edit_whose_answer_is_lost_is_not_called_unchanged(web, table, monkeypatch, caplog):
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    table.rows = {ADMIN: Member(is_admin=True)}
    monkeypatch.setattr(accounts, '_connect', lambda: lost_at('commit'))
    assert web(ADMIN, 'PATCH', NEW, banned=True) == (
        503, "We couldn't confirm whether this was saved. Reload this person to check.")
    assert 'unconfirmed: OSError' in caplog.text and ME not in caplog.text
    monkeypatch.setattr(accounts, '_connect', lambda: lost_at('write'))
    assert web(ADMIN, 'PATCH', NEW, banned=True) == (503, 'Nothing was changed. Please try again.')


def test_an_edit_that_is_saved_but_cannot_be_shown_says_saved(web, main, table, monkeypatch):  # noqa: F811
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    table.rows = {ADMIN: Member(is_admin=True)}
    monkeypatch.setattr(accounts, 'edit', lambda *_: ['banned'])
    monkeypatch.setattr(main, 'admin_user_info', AsyncMock(side_effect=HTTPException(status_code=500, detail='private')))
    assert web(ADMIN, 'PATCH', NEW, banned=True) == (503, 'Saved. Reload this person to see it.')


@pytest.mark.parametrize('path,body', [(NEW, {'given_premium': True}), (OLD, {'is_premium': True})])
def test_an_edit_saved_in_clerk_that_cannot_be_shown_says_saved(web, main, monkeypatch, path, body):  # noqa: F811
    clerk = web.clerk(record={'role': 'admin'})
    monkeypatch.setattr(main, 'admin_user_info', AsyncMock(side_effect=HTTPException(status_code=500, detail='private')))
    assert web(ADMIN, 'PATCH', path, **body) == (503, 'Saved. Reload this person to see it.')
    clerk.users.update_metadata.assert_called_once()
    clerk.users.update_metadata.side_effect = OSError('down')
    assert web(ADMIN, 'PATCH', path, **body)[0] == 500  # Not saved, so it doesn't say so


# One slow thing doesn't hold up the rest

class Slow:
    """Takes 0.6 seconds, and knows how many are at it."""
    def __init__(self, answer=None):
        self.answer, self.running, self.lock = answer, 0, threading.Lock()

    def __call__(self, *_, **__):
        with self.lock:
            self.running += 1
        time.sleep(0.6)
        with self.lock:
            self.running -= 1
        return self.answer


def at_once(main, slow, method, path, asks=45, quick='/api/vocabulary/stats'):  # noqa: F811
    """A public page answers while all of these requests are still waiting for `slow`."""
    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=main.app), base_url='http://test') as client:
            assert (await client.get(quick)).status_code == 200  # Loaded before the clock starts
            started = time.monotonic()  # Before the pause: a blocked event loop would sit in it unseen
            waiting = [asyncio.create_task(client.request(method, path, headers={'Authorization': f'Bearer {ME}'}))
                for _ in range(asks)]
            await asyncio.sleep(0.15)
            assert (await client.get(quick)).status_code == 200
            took, running, done = time.monotonic() - started, slow.running, sum(task.done() for task in waiting)
            await asyncio.gather(*waiting)
            assert running and not done and took < 0.5, (took, running, done)
    asyncio.run(run())


def test_slow_member_checks_leave_public_pages_alone(web, main, table, monkeypatch):  # noqa: F811
    slow = Slow({})
    monkeypatch.setattr(accounts, 'read_many', slow)
    at_once(main, slow, 'GET', '/api/admin/member-changes')
    at_once(main, slow, 'GET', '/api/usage/today')


def test_a_slow_clerk_leaves_public_pages_and_the_member_check_alone(web, main, table, monkeypatch):  # noqa: F811
    clerk = web.clerk()
    clerk.users.get.side_effect = slow = Slow(SimpleNamespace(public_metadata={}))
    at_once(main, slow, 'GET', '/api/me')


@pytest.mark.parametrize('path', ['/api/usage/increment/chat', '/api/usage/increment/chat?logical_send_id=send_number_1'])
def test_a_slow_clerk_at_the_daily_limit_leaves_public_pages_alone(web, main, table, monkeypatch, path):  # noqa: F811
    monkeypatch.setattr(main.tutor_reservations, 'reserve_usage', lambda *_, is_premium, **__: dict(
        success=is_premium, status='reserved' if is_premium else 'retryable', new_count=8, remaining=0, limit=8, is_premium=is_premium))
    slow = Slow(True)
    monkeypatch.setattr(paid_plans, 'has_paid_plan', slow)
    at_once(main, slow, 'POST', path)
    assert web(ME, 'POST', path)[1]['success'] is True  # And the plan still lifts the limit


def test_the_list_of_people_is_read_off_the_event_loop(web, main, person, monkeypatch):  # noqa: F811
    person()
    threads, clerk = [], web.clerk(record={'role': 'admin'})

    def note(answer):
        def call(**_):
            try:
                asyncio.get_running_loop()
                threads.append('event loop')
            except RuntimeError:
                threads.append('thread')
            return answer
        return call
    clerk.users.list.side_effect = note([SimpleNamespace(id=ME, public_metadata={})])
    clerk.users.count.side_effect = note(SimpleNamespace(total_count=1))
    for path in ('/api/admin/users', '/api/admin/stats', '/api/admin/analytics/growth'):
        web(ADMIN, 'GET', path)
    assert threads == ['thread'] * 4
    assert all(call.kwargs['retries'] is None and call.kwargs['timeout_ms'] <= 15000
        for call in clerk.users.list.call_args_list + clerk.users.count.call_args_list)


@pytest.fixture
def keys(main, monkeypatch):  # noqa: F811
    """Clerk's sign-in keys: what reading them does, how often it was asked, and nothing remembered yet."""
    monkeypatch.setattr(main, '_clerk_jwks_cache', {'keys': [], 'expires_at': 0.0, 'asked_at': 0.0, 'read_at': 0.0, 'failed_at': 0.0})
    monkeypatch.setattr(main, 'clerk', Mock())
    return main.clerk.jwks.get_jwks


def test_one_failed_read_of_the_keys_is_shared(main, keys, monkeypatch):  # noqa: F811
    def fail(**_):
        time.sleep(0.03)
        raise OSError('down')
    keys.side_effect = fail

    def ask(_):
        with pytest.raises(HTTPException) as refusal:
            main._get_clerk_jwks()
        return refusal.value.status_code
    with ThreadPoolExecutor(40) as pool:
        assert set(pool.map(ask, range(40))) == {503}
    assert keys.call_count == 1
    clock = time.time() + main.CLERK_JWKS_PAUSE_SECONDS + 1
    monkeypatch.setattr(main.time, 'time', lambda: clock)
    keys.side_effect, keys.return_value = None, SimpleNamespace(keys=['key'])
    assert main._get_clerk_jwks() == ['key']  # A few seconds later it is tried again


def test_a_sign_in_with_an_unknown_key_holds_up_nobody_else(main, keys):  # noqa: F811
    keys.return_value = SimpleNamespace(keys=['key'])
    assert main._get_clerk_jwks() == ['key'] and main._get_clerk_jwks(force_refresh=True) == ['key']
    assert keys.call_count == 1  # Read a moment ago
    main._clerk_jwks_cache['read_at'] -= 60
    reading, go_on = threading.Event(), threading.Event()
    keys.side_effect = lambda **_: reading.set() or go_on.wait(5) and SimpleNamespace(keys=['new'])
    with ThreadPoolExecutor(1) as pool:
        forced = pool.submit(main._get_clerk_jwks, True)
        assert reading.wait(5)
        started = time.monotonic()
        assert main._get_clerk_jwks() == ['key'] and time.monotonic() - started < 0.5
        go_on.set()
        assert forced.result() == ['new']


def signer(name):
    """A key as Clerk lists it, and an Authorization header signed with it."""
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from jose import jwk, jwt
    pem = rsa.generate_private_key(public_exponent=65537, key_size=2048).private_bytes(serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()
    return jwk.construct(pem, 'RS256').public_key().to_dict() | {'kid': name, 'use': 'sig'}, 'Bearer ' + jwt.encode(
        {'sub': ME, 'exp': int(time.time()) + 600}, pem, 'RS256', headers={'kid': name})


@pytest.fixture
def sign_in(main, keys, monkeypatch):  # noqa: F811
    """The member's ID, or the status of the refusal."""
    monkeypatch.setattr(main, 'CLERK_ISSUER', None)
    monkeypatch.setattr(main, 'validate_clerk_session_claims', lambda *_: None)

    def ask(header):
        try:
            return main.signed_in_user(header)
        except HTTPException as refusal:
            return refusal.status_code
    return ask


def test_a_sign_in_with_a_key_clerk_just_changed_to_is_told_to_try_again(main, keys, sign_in, monkeypatch):  # noqa: F811
    (old, before), (new, after), (_, made_up) = signer('old'), signer('new'), signer('made-up')
    keys.return_value = SimpleNamespace(keys=[old])
    assert sign_in(made_up) == 401  # Clerk was asked for this one, and doesn't know it
    assert sign_in(before) == ME
    keys.return_value = SimpleNamespace(keys=[new, old])
    assert sign_in(after) == 503 and keys.call_count == 1  # Not asked again so soon, so not "sign in again"
    clock = time.time() + main.CLERK_JWKS_PAUSE_SECONDS + 1
    monkeypatch.setattr(main.time, 'time', lambda: clock)
    assert sign_in(after) == ME and sign_in(before) == ME and keys.call_count == 2


def test_everyone_who_waits_for_the_new_keys_gets_in(main, keys, sign_in):  # noqa: F811
    (old, before), (new, after) = signer('old'), signer('new')
    keys.return_value = SimpleNamespace(keys=[old])
    assert sign_in(before) == ME
    main._clerk_jwks_cache.update(asked_at=time.time() - 60, read_at=time.time() - 60)
    keys.side_effect = lambda **_: time.sleep(0.1) or SimpleNamespace(keys=[new])
    with ThreadPoolExecutor(20) as pool:
        assert set(pool.map(sign_in, [after] * 20)) == {ME}
    assert keys.call_count == 2


@pytest.mark.parametrize('people', [0, 3, 500, 501, 1000, 1204])
def test_everyone_is_read_page_by_page(people):
    accounts_there = [SimpleNamespace(id=f'user_{number}') for number in range(people)]
    clerk = Mock()
    clerk.users.list.side_effect = lambda request, **_: accounts_there[request['offset']:][:request['limit']]
    assert clerk_users.everyone(clerk) == accounts_there
    assert clerk.users.list.call_count == people // 500 + 1


def test_someone_new_while_everyone_is_read_is_counted_once():
    clerk = Mock()
    first = [SimpleNamespace(id=f'user_{number}') for number in range(500)]
    clerk.users.list.side_effect = [first, first[-1:] + [SimpleNamespace(id='user_new')]]
    assert len(clerk_users.everyone(clerk)) == 501


def test_a_deleted_persons_page_says_404_and_other_faults_do_not(web, main):
    clerk = web.clerk()
    for status, answer in ((404, (404, 'This account no longer exists.')), (500, 500)):
        clerk.users.get.side_effect = refusal_from_clerk(status)
        with pytest.raises(HTTPException) as refused:
            main._admin_user_info(ME)
        got = (refused.value.status_code, refused.value.detail)
        assert (got if status == 404 else got[0]) == answer
