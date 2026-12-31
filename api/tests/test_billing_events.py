"""Billing events and admin edits of a member's record. No Clerk or database calls."""
import ast
import asyncio
import json
import logging
import time
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from typing import Optional
from unittest.mock import AsyncMock, Mock, create_autospec

import httpx
import pytest
from clerk_backend_api import Clerk
from clerk_backend_api.models import SDKError
from clerk_backend_api.users import Users
from fastapi import Header, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from api import accounts, paid_plans
from api.models import AdminUserUpdateRequest

MAIN = Path(__file__).resolve().parents[1] / 'api' / 'main.py'
DAY = 24 * 60 * 60 * 1000
ROUTES = ('clerk_webhook', 'require_edits_on', 'update_admin_user', 'update_clerk_record', 'reset_user_onboarding', 'update_user_preferences')
BILLED = {'is_premium': True, 'plan_name': 'Premium', 'subscription_status': 'active'}
OTHERS = {'role': 'teacher', 'is_whitelisted': False, 'is_banned': False, 'updated_by': 'admin_1'}


def item(status='active', *, default=False, ends_in=20 * DAY):
    return SimpleNamespace(status=status, period_end=int(time.time() * 1000) + ends_in,
        plan=SimpleNamespace(is_default=default, name='Free' if default else 'Premium'))


FREE = item(default=True)


def refusal(status):
    return SDKError('refused', httpx.Response(status, request=httpx.Request('GET', 'https://clerk.test')), '{}')


def merge(record, changes):
    for key, value in (changes or {}).items():
        record.pop(key, None) if value is None else record.update({key: value})


@pytest.fixture
def site(monkeypatch):
    """The real routes against one member; the calls must fit the installed Clerk package."""
    monkeypatch.setattr(paid_plans, '_answers', {})
    monkeypatch.setattr(accounts, 'any_rows', lambda: False)
    for name in ('ACCOUNTS_SOURCE', 'ADMIN_EDITS'):
        monkeypatch.delenv(name, raising=False)
    # Specs keep a call that the package would refuse from passing here.
    users = create_autospec(Users, instance=True)
    site = SimpleNamespace(record={}, choices={}, items=[FREE], users=users)
    site.admin = dict(first_name='Demo', last_name='Admin', email_addresses=[])
    users.get.side_effect = lambda **_: SimpleNamespace(public_metadata=dict(site.record),
        unsafe_metadata=dict(site.choices), **site.admin)
    users.get_billing_subscription.side_effect = lambda **_: SimpleNamespace(subscription_items=list(site.items))

    def update_metadata(*, user_id, public_metadata=None, unsafe_metadata=None, **_):
        merge(site.record, public_metadata)
        merge(site.choices, unsafe_metadata)
    users.update_metadata.side_effect = update_metadata

    route = lambda *_, **__: lambda function: function
    names = dict(app=SimpleNamespace(post=route, patch=route), Optional=Optional, Header=Header, Request=Request,
        HTTPException=HTTPException, json=json, datetime=datetime, run_in_threadpool=run_in_threadpool,
        accounts=accounts, paid_plans=paid_plans, clerk=SimpleNamespace(users=users), logger=logging.getLogger(__name__),
        CLERK_WEBHOOK_SECRET='', is_production_environment=lambda: False, verify_admin=AsyncMock(return_value='admin_2'),
        admin_user_info=AsyncMock(), AdminUserUpdateRequest=AdminUserUpdateRequest, AdminUserUpdateResponse=Mock)
    for node in ast.parse(MAIN.read_text()).body:
        if getattr(node, 'name', None) in ROUTES:
            exec(compile(ast.Module(body=[node], type_ignores=[]), str(MAIN), 'exec'), names)

    def event(kind='subscription.updated', **data):
        body = json.dumps({'type': kind, 'data': data or {'status': 'active', 'payer': {'user_id': 'member'}}}).encode()
        return asyncio.run(names['clerk_webhook'](SimpleNamespace(body=AsyncMock(return_value=body), headers={})))
    site.event = event
    site.edit = lambda **changes: asyncio.run(names['update_admin_user']('member', AdminUserUpdateRequest(**changes), 'token'))
    site.reset = lambda: asyncio.run(names['reset_user_onboarding']('member', 'token'))
    site.prefer = lambda **changes: asyncio.run(names['update_user_preferences']('member', changes, 'token'))
    return site


@pytest.mark.parametrize('kind', ['subscription.created', 'subscription.active', 'subscriptionItem.active'])
def test_a_paid_plan_makes_a_member_premium_and_keeps_the_rest(site, kind):
    site.record, site.items = dict(OTHERS), [item(), FREE]
    assert site.event(kind)['plan'] == 'premium'
    assert site.record.pop('updated_at')
    assert site.record == {**OTHERS, **BILLED, 'premium_source': 'billing'}


def test_the_free_plan_does_not_make_a_member_premium(site):
    site.record = dict(OTHERS)
    assert site.event('subscription.active')['plan'] == 'free'
    assert site.record['is_premium'] is False
    assert OTHERS.items() <= site.record.items()


def test_a_canceled_plan_stays_until_its_paid_period_ends(site):
    site.items = [item()]
    site.event()
    site.items = [item('canceled'), item('upcoming', default=True)]
    site.event('subscriptionItem.canceled')
    assert site.record['is_premium'] is True and paid_plans.has_paid_plan('member', SimpleNamespace(users=site.users))
    site.items = [item('ended', ends_in=-DAY), FREE]
    site.event('subscriptionItem.ended')
    assert site.record['is_premium'] is False and 'plan_name' not in site.record
    # What was remembered before the event no longer counts.
    assert not paid_plans.has_paid_plan('member', SimpleNamespace(users=site.users))


@pytest.mark.parametrize('grant', [
    pytest.param({'is_premium': True}, id='premium'),
    pytest.param({'is_whitelisted': True}, id='friends and family'),
    pytest.param({'role': 'admin', 'is_premium': True}, id='admin'),
])
def test_an_admins_grant_is_never_removed_by_an_event(site, grant):
    site.edit(**grant)
    before = dict(site.record)
    site.event('subscription.active')
    site.items = [item('ended', ends_in=-DAY), FREE]
    site.event('subscriptionItem.ended')
    assert site.record == before and before['is_premium'] is True


@pytest.mark.parametrize('record', [
    pytest.param({**BILLED, 'updated_by': 'admin_1'}, id='by an admin, before the source was kept'),
    pytest.param({'is_premium': True}, id='in Clerk'),
    pytest.param({'is_premium': True, 'premium_source': 'billing'}, id='in Clerk, after a plan ended'),
])
def test_an_older_or_direct_grant_is_never_removed_by_an_event(site, record):
    site.record = dict(record)
    assert site.event()['plan'] == 'given_by_admin'
    assert site.record == record


def test_an_admin_may_grant_to_a_paying_member_and_the_grant_outlives_the_plan(site):
    site.items = [item()]
    site.event()
    site.edit(is_whitelisted=True)
    site.items = [FREE]
    site.event('subscriptionItem.ended')
    assert site.record['is_premium'] is True


@pytest.mark.parametrize('edit', [{'role': 'teacher'}, {'is_banned': True}])
@pytest.mark.parametrize('record', [BILLED, {**BILLED, 'premium_source': 'billing'}])
def test_another_admin_edit_is_not_a_grant(site, record, edit):
    site.record = dict(record)
    site.edit(**edit)
    assert site.record['updated_by'] == 'admin_2' and site.record['is_premium'] is True
    assert paid_plans.has_paid_plan('member', SimpleNamespace(users=site.users)) is False
    site.event()
    assert site.record['is_premium'] is False


def test_an_admin_who_removes_premium_does_not_block_a_later_payment(site):
    site.edit(is_premium=True)
    site.edit(is_premium=False, is_whitelisted=False)
    assert site.record['is_premium'] is False
    site.items = [item()]
    assert site.event()['plan'] == 'premium'


@pytest.mark.parametrize('removal', [
    pytest.param({'is_whitelisted': False, 'is_premium': False}, id='as the page sends it'),
    pytest.param({'is_whitelisted': False}, id='friends and family alone'),
])
@pytest.mark.parametrize('items,paid', [([item()], True), ([FREE], False)])
def test_taking_back_a_grant_leaves_what_the_member_pays_for(site, removal, items, paid):
    clerk = SimpleNamespace(users=site.users)
    site.edit(is_whitelisted=True)
    assert site.record['plan_name'] == 'Friends & Family' and paid_plans.has_paid_plan('member', clerk)
    site.items = items
    site.edit(**removal)
    assert site.record['is_premium'] is paid and site.record['is_whitelisted'] is False
    assert site.record.get('plan_name') == ('Premium' if paid else None)
    # The answer remembered from before the edit no longer counts.
    assert paid_plans.has_paid_plan('member', clerk) is paid


def test_a_grant_counts_at_once(site):
    clerk = SimpleNamespace(users=site.users)
    assert not paid_plans.has_paid_plan('member', clerk)
    site.edit(is_premium=True)
    assert paid_plans.has_paid_plan('member', clerk)


def test_a_grant_is_not_taken_back_while_the_plan_cannot_be_read(site):
    site.edit(is_whitelisted=True)
    before = dict(site.record)
    site.users.get_billing_subscription.side_effect = refusal(503)
    with pytest.raises(HTTPException):
        site.edit(is_whitelisted=False, is_premium=False)
    assert site.record == before


@pytest.mark.parametrize('emails,name', [([SimpleNamespace(email_address='demo@example.test')], 'demo@example.test'), ([], 'An admin')])
def test_an_admin_without_a_name_can_save(site, emails, name):
    site.admin = dict(first_name=None, last_name=None, email_addresses=emails)
    site.edit(role='teacher')
    assert site.record['role'] == 'teacher' and site.record['updated_by_name'] == name


def test_logs_name_nobody(site, caplog):
    site.admin = dict(first_name='Private', last_name='Person', email_addresses=[])
    with caplog.at_level(logging.INFO):
        site.edit(is_whitelisted=True, role='teacher')
        site.prefer(skill_level='advanced')
        site.reset()
        site.event()
        site.users.update_metadata.side_effect = RuntimeError('private detail')
        for save in (lambda: site.edit(role='x'), lambda: site.prefer(skill_level='x'), site.reset):
            with pytest.raises(HTTPException):
                save()
    assert caplog.records
    for private in ('Private', 'Person', 'admin_2', 'member', 'teacher', 'advanced', 'private detail'):
        assert private not in caplog.text


def test_a_repeated_event_writes_once(site):
    site.items = [item()]
    site.event()
    site.event()
    site.users.update_metadata.assert_called_once()


def test_a_late_event_does_not_bring_an_old_plan_back(site):
    site.items = [item('ended', ends_in=-DAY), FREE]
    site.event('subscriptionItem.ended')
    site.event('subscription.created', status='active', payer={'user_id': 'member'},
        items=[{'status': 'active', 'plan': {'name': 'Premium', 'is_default': False}}])
    assert site.record['is_premium'] is False


def test_a_plan_that_changes_while_an_event_is_handled_is_seen(site):
    site.items = [item()]
    write = site.users.update_metadata.side_effect

    def ends_meanwhile(**changes):
        write(**changes)
        site.items = [FREE]
    site.users.update_metadata.side_effect = ends_meanwhile
    assert site.event()['plan'] == 'free'
    assert site.record['is_premium'] is False


@pytest.mark.parametrize('failure', [httpx.ConnectTimeout('slow'), refusal(500), refusal(429), refusal(401)])
@pytest.mark.parametrize('call', ['get', 'get_billing_subscription', 'update_metadata'])
def test_an_event_that_cannot_be_handled_is_asked_for_again(site, caplog, call, failure):
    site.items = [item()]
    getattr(site.users, call).side_effect = failure
    with pytest.raises(HTTPException) as refused:
        site.event()
    assert refused.value.status_code == 503 and site.record == {}
    assert 'member' not in caplog.text


@pytest.mark.parametrize('call', ['get', 'get_billing_subscription', 'update_metadata'])
def test_an_event_for_a_deleted_member_is_not_asked_for_again(site, call):
    site.items = [item()]
    getattr(site.users, call).side_effect = refusal(404)
    assert site.event()['plan'] == 'not_found'
    assert site.record == {}


def test_a_plan_that_is_not_named_changes_nothing(site):
    site.record = dict(BILLED)
    site.items = [SimpleNamespace(status='active', plan=None, period_end=None)]
    assert site.event()['plan'] == 'unclear'
    assert site.record == BILLED


def test_an_admin_can_clear_a_role_without_touching_the_rest(site):
    site.record = {**BILLED, 'role': 'teacher', 'note': 'kept'}
    site.edit(role='')
    assert 'role' not in site.record and site.record['note'] == 'kept' and BILLED.items() <= site.record.items()


def test_onboarding_and_preferences_keep_the_members_other_choices(site):
    site.choices = {'skill_level': 'beginner', 'learning_goal': 'all', 'onboarding_completed': True, 'preferred_theme': 'dark'}
    assert site.prefer(skill_level='advanced')['preferences'] == {**site.choices}
    assert site.choices == {'skill_level': 'advanced', 'learning_goal': 'all', 'onboarding_completed': True, 'preferred_theme': 'dark'}
    site.reset()
    assert site.choices == {'preferred_theme': 'dark'}


def test_the_package_sends_a_merge_and_keeps_the_nulls_that_remove_a_key():
    sent = []

    def answer(request):
        sent.append((request.method, request.url.path, json.loads(request.content)))
        return httpx.Response(500)
    clerk = Clerk(bearer_auth='test', client=httpx.Client(transport=httpx.MockTransport(answer)))
    with pytest.raises(Exception):
        clerk.users.update_metadata(user_id='member', public_metadata={'role': None}, **paid_plans.REQUEST)
    assert sent == [('PATCH', '/v1/users/member/metadata', {'public_metadata': {'role': None}})]


def test_with_our_own_table_an_event_changes_nothing(site, monkeypatch):
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    site.items = [item()]
    assert site.event() == {'received': True, 'processed': False, 'reason': 'not_needed'}
    assert site.users.mock_calls == []
