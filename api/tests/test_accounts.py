"""Who someone is here, in both modes: the two settings, /api/me, edits, and what happens when something is down."""
import logging
import time
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import httpx
import pytest
from clerk_backend_api.models import SDKError
from fastapi import HTTPException
from fastapi.testclient import TestClient

from api import accounts, paid_plans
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


# Over HTTP, in the real app

@pytest.fixture
def web(main, table, monkeypatch):  # noqa: F811
    """`web(ME, 'GET', '/api/me')`. The sign-in token is the member's ID; the gift is off."""
    monkeypatch.setattr(main, '_decode_clerk_token', lambda token: {'sub': token})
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


PLAIN = dict(admin=False, owner=False, banned=False, premium=False)


@pytest.mark.parametrize('record,said', [
    ({}, {}),
    ({'role': 'admin'}, {'admin': True}),
    ({'is_premium': True, 'whitelisted': True, 'updated_by': 'x'}, {'premium': True, 'premium_from': 'friends_family'}),
    ({'is_premium': True, 'updated_by': 'x'}, {'premium': True, 'premium_from': 'given'}),
    ({'is_premium': True, 'subscription_status': 'active', 'plan_name': 'Premium'},
        {'premium': True, 'premium_from': 'plan', 'plan_name': 'Premium'}),
])
def test_me_says_what_clerk_says_until_the_switch(web, table, record, said):
    table.rows = {ME: Member(is_admin=True, given_premium=True)}  # Doesn't decide yet
    web.clerk(plan(), record=record)
    assert me(web) == PLAIN | said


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
    import threading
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
    ({'is_admin': True}, {'role': 'admin'}), ({'is_admin': False}, {'role': None}), ({'banned': True}, {'is_banned': True}),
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


def test_going_back_keeps_bans_and_closes_ban_edits(web, table):
    """ACCOUNTS_SOURCE=clerk again, after the table was filled and used."""
    table.rows = {ME: Member(banned=True), 'user_2': Member(is_admin=True)}
    web.clerk(record={'role': 'admin'})
    assert web(ME, 'GET', '/api/admin/member-changes') == (403, accounts.BANNED)
    for path, body in ((NEW, {'banned': False}), (OLD, {'is_banned': False})):
        assert web(ADMIN, 'PATCH', path, **body) == (409, "Bans can't be changed right now.")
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
