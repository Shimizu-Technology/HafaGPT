"""Who may go past the free daily count. No Clerk or database calls."""
import ast
import asyncio
import json
import logging
import time
from datetime import date, datetime
from pathlib import Path
from types import SimpleNamespace
from typing import Optional
from unittest.mock import Mock

import httpx
import pytest
from clerk_backend_api.models import SDKError
from clerk_backend_api.types import UNSET
from fastapi import Header, HTTPException, Query
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from api import own_threads, paid_plans
from api.models import UsageResponse
from api.server_errors import server_error

MAIN = Path(__file__).resolve().parents[1] / 'api' / 'main.py'
DAY = 24 * 60 * 60 * 1000


def item(status='active', *, default=False, ends_in=20 * DAY, period='month'):
    return SimpleNamespace(status=status, plan=SimpleNamespace(is_default=default), plan_period=period,
        period_end=None if ends_in is None else int(time.time() * 1000) + ends_in)


FREE = item(default=True, ends_in=None)
# What the billing webhook writes.
FLAG = {'is_premium': True, 'plan_name': 'Premium', 'subscription_status': 'active'}


def unnamed(plan=None, status='active'):
    return SimpleNamespace(status=status, plan=plan, period_end=int(time.time() * 1000) + DAY)


def refusal(status):
    return SDKError('refused', httpx.Response(status, request=httpx.Request('GET', 'https://clerk.test')), '{}')


@pytest.fixture
def clerk(monkeypatch):
    clock = SimpleNamespace(now=1000.0)
    monkeypatch.setattr(paid_plans, '_answers', {})
    monkeypatch.setattr(paid_plans.time, 'monotonic', lambda: clock.now)
    client = Mock(clock=clock)

    def member(record=None, *items):
        client.users.get.side_effect = client.users.get_billing_subscription.side_effect = None
        client.users.get.return_value = SimpleNamespace(public_metadata=record)
        client.users.get_billing_subscription.return_value = SimpleNamespace(subscription_items=list(items))
    client.member = member
    member({}, FREE)
    return client


@pytest.mark.parametrize('record,items,paid', [
    pytest.param({}, [FREE], False, id='free'),
    pytest.param(None, [], False, id='no record'),
    pytest.param(FLAG, [item(period='month')], True, id='paid monthly'),
    pytest.param(FLAG, [item(period='annual', ends_in=300 * DAY)], True, id='paid yearly'),
    pytest.param(FLAG, [item('canceled'), item('upcoming', default=True)], True, id='canceled, still in the paid period'),
    pytest.param({'is_premium': False}, [item('canceled')], True, id='canceled, flag already removed'),
    pytest.param(FLAG, [item('canceled', ends_in=-DAY), FREE], False, id='canceled, period over'),
    pytest.param(FLAG, [item('ended', ends_in=-DAY), FREE], False, id='ended'),
    pytest.param({'is_premium': False}, [item('past_due')], False, id='payment failed'),
    pytest.param(FLAG, [FREE], False, id='flagged by the free plan itself'),
    pytest.param(FLAG, [unnamed()], True, id='plan not named, flagged'),
    pytest.param(FLAG, [unnamed(UNSET)], True, id='plan left out, flagged'),
    pytest.param({}, [unnamed()], False, id='plan not named, not flagged'),
    pytest.param({}, [unnamed(), item()], True, id='one plan not named, one paid'),
    pytest.param(FLAG, [unnamed(status='ended'), FREE], False, id='plan not named, but over'),
    pytest.param({'is_premium': True, 'is_whitelisted': True, 'updated_by': 'admin'}, [FREE], True, id='friends and family'),
    pytest.param({**FLAG, 'updated_by': 'admin'}, [FREE], True, id='granted by an admin'),
    pytest.param({'is_premium': True}, [FREE], True, id='granted in Clerk'),
])
def test_who_has_paid_use(clerk, record, items, paid):
    clerk.member(record, *items)
    assert paid_plans.has_paid_plan('member', clerk) is paid


def test_without_clerk_nobody_is_paid():
    assert paid_plans.has_paid_plan('member', None) is False


@pytest.mark.parametrize('failure', [httpx.ConnectTimeout('slow'), refusal(500), refusal(429)])
@pytest.mark.parametrize('call', ['get', 'get_billing_subscription'])
def test_a_plan_that_cannot_be_read_is_allowed_and_logged_without_the_member(clerk, caplog, failure, call):
    getattr(clerk.users, call).side_effect = failure
    with caplog.at_level(logging.WARNING):
        assert paid_plans.has_paid_plan('member-private', clerk) is True
    assert 'allowed_unread' in caplog.text and 'member-private' not in caplog.text
    clerk.member({}, FREE)
    clerk.clock.now += paid_plans.UNREAD_SECONDS
    assert paid_plans.has_paid_plan('member-private', clerk) is False


@pytest.mark.parametrize('record,paid', [(FLAG, True), ({}, False)])
def test_without_a_billing_record_the_website_flag_decides(clerk, record, paid):
    clerk.member(record)
    clerk.users.get_billing_subscription.side_effect = refusal(404)
    assert paid_plans.has_paid_plan('member', clerk) is paid


def test_requests_are_short_and_never_retried_by_the_sdk(clerk):
    paid_plans.has_paid_plan('member', clerk)
    for call in (clerk.users.get, clerk.users.get_billing_subscription):
        call.assert_called_once_with(user_id='member', timeout_ms=4000, retries=None)


def test_a_yes_is_remembered_for_minutes_and_a_no_for_seconds(clerk):
    assert paid_plans.has_paid_plan('member', clerk) is False
    clerk.member(FLAG, item())
    assert paid_plans.has_paid_plan('another', clerk) is True
    assert paid_plans.has_paid_plan('member', clerk) is False
    clerk.clock.now += paid_plans.FREE_SECONDS
    assert paid_plans.has_paid_plan('member', clerk) is True
    clerk.member(FLAG, FREE)
    clerk.clock.now += paid_plans.PAID_SECONDS - 1
    assert paid_plans.has_paid_plan('member', clerk) is True
    clerk.clock.now += 1
    assert paid_plans.has_paid_plan('member', clerk) is False


@pytest.fixture
def send(clerk):
    """The real usage routes and gift rule, with the count kept in memory."""
    site = SimpleNamespace(today=date(2027, 1, 1), used=0, clerk=clerk,
        settings={'promo_enabled': 'true', 'promo_end_date': '2026-12-31'}, row=None, open=0, fails=None)

    class Connection:
        """One row of counts, and whether it is still open."""
        def __init__(self):
            self.closed = False
            site.open += 1
        cursor = lambda self: self
        commit = lambda self: None

        def execute(self, query, values):
            if site.fails and site.fails in query:
                raise RuntimeError('database fault')

        def fetchone(self):
            return site.row

        def close(self):
            # The route closes its cursor through here too.
            if not self.closed:
                self.closed, site.open = True, site.open - 1

    def reserve_usage(user_id, usage_type, logical_id, *, today, limit, is_premium):
        allowed = is_premium or site.used < limit
        site.used += allowed
        return dict(success=allowed, new_count=site.used, status='reserved' if allowed else 'retryable')

    async def verify(authorization):
        return 'member'
    names = dict(app=Mock(**{'post.return_value': lambda function: function, 'get.return_value': lambda function: function}), Optional=Optional, Query=Query,
        Header=Header, HTTPException=HTTPException, JSONResponse=JSONResponse, UsageIncrementResponse=Mock,
        run_in_threadpool=run_in_threadpool, own_threads=own_threads, verify_user=verify, paid_plans=paid_plans, clerk=clerk,
        tutor_reservations=SimpleNamespace(from_page=lambda value: True, reserve_usage=reserve_usage),
        get_guam_date=lambda: site.today, UsageResponse=UsageResponse, conversations=SimpleNamespace(get_db_connection_with_retry=Connection), datetime=datetime, is_promo_active=lambda: False,
        get_site_setting=lambda key, default=None: site.settings.get(key, default), server_error=server_error, logger=logging.getLogger(__name__))
    for node in ast.parse(MAIN.read_text()).body:
        if (getattr(node, 'name', None) in ('increment_usage', 'reserve_use', 'only_free_limit_said_no', 'reserve_member_use_for_page', 'get_today_usage', 'is_promo_active_from_db')
                or isinstance(node, ast.Assign) and getattr(node.targets[0], 'id', None) == 'FREE_TIER_LIMITS'):
            exec(compile(ast.Module(body=[node], type_ignores=[]), str(MAIN), 'exec'), names)

    def message():
        reply = asyncio.run(names['increment_usage']('chat', 'send_number_1', 'token'))
        return json.loads(reply.body)['success']
    def usage(*counts):
        site.row = counts
        return asyncio.run(names['get_today_usage']('token'))

    def plain():
        return asyncio.run(names['increment_usage']('quiz', None, 'token'))
    return SimpleNamespace(message=message, usage=usage, plain=plain, site=site, clerk=clerk)


def test_a_free_member_gets_eight_and_not_nine(send):
    assert [send.message() for _ in range(9)] == [True] * 8 + [False]
    assert send.site.used == 8


def test_clerk_is_not_asked_before_the_free_limit(send):
    for _ in range(8):
        send.message()
    send.clerk.users.get.assert_not_called()


def test_a_paid_member_goes_past_eight_and_clerk_is_asked_once(send):
    send.clerk.member(FLAG, item())
    assert all(send.message() for _ in range(12))
    assert send.site.used == 12
    send.clerk.users.get.assert_called_once()


def test_a_member_whose_plan_cannot_be_read_goes_past_eight(send):
    send.clerk.users.get.side_effect = httpx.ConnectError('down')
    assert all(send.message() for _ in range(9))


def test_the_gift_covers_everyone_until_midnight_and_nobody_after(send):
    send.site.today = date(2026, 12, 31)
    assert all(send.message() for _ in range(20))
    send.clerk.users.get.assert_not_called()
    send.site.today, send.site.used = date(2027, 1, 1), 0
    assert [send.message() for _ in range(9)] == [True] * 8 + [False]
    send.clerk.member(FLAG, item())
    send.clerk.clock.now += paid_plans.FREE_SECONDS
    assert send.message() is True


@pytest.mark.parametrize('counts', [(8, 0, 0), (0, 10, 0), (0, 0, 5)])
def test_the_page_hears_unlimited_when_a_canceled_plan_is_still_paid_for(send, counts):
    send.clerk.member({'is_premium': False}, item('canceled'), item('upcoming', default=True))

    def closed_first(**_):
        assert send.site.open == 0
        return SimpleNamespace(public_metadata={})
    send.clerk.users.get.side_effect = closed_first
    usage = send.usage(*counts)
    assert usage.is_premium and (usage.chat_limit, usage.game_limit, usage.quiz_limit) == (-1, -1, -1)
    assert (usage.chat_count, usage.game_count, usage.quiz_count) == counts


def test_the_page_hears_the_free_limits_for_a_free_member(send):
    assert send.usage(7, 9, 4).chat_limit == 8
    send.clerk.users.get.assert_not_called()
    usage = send.usage(8, 10, 5)
    assert not usage.is_premium and (usage.chat_limit, usage.game_limit, usage.quiz_limit) == (8, 10, 5)


def test_the_page_hears_unlimited_during_the_gift_without_asking_clerk(send):
    send.site.today = date(2026, 12, 31)
    assert send.usage(8, 10, 5).chat_limit == -1
    send.clerk.users.get.assert_not_called()


@pytest.mark.parametrize('fails', ['SELECT', 'INSERT'])
def test_a_database_fault_leaves_no_connection_open(send, fails):
    send.site.row, send.site.fails = (0, 0, 5), fails
    send.clerk.member(FLAG, item())
    with pytest.raises(HTTPException):
        send.plain()
    assert send.site.open == 0


def test_a_fault_while_reading_todays_count_leaves_no_connection_open(send):
    send.site.fails = 'SELECT'
    with pytest.raises(HTTPException):
        send.usage(0, 0, 0)
    assert send.site.open == 0


def test_a_stopped_plan_check_leaves_no_connection_open(send, monkeypatch):
    send.site.row = (0, 0, 5)
    monkeypatch.setattr(paid_plans, 'has_paid_plan', Mock(side_effect=asyncio.CancelledError))
    with pytest.raises(asyncio.CancelledError):
        send.plain()
    assert send.site.open == 0
