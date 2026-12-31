"""Who has paid use: the one rule for the daily count, the page and billing events.

With ACCOUNTS_SOURCE=ours, what an admin gave comes from our members table and a paid
plan straight from the subscription in Clerk. Nothing is copied. The rest of this note
is about ACCOUNTS_SOURCE=clerk.

Clerk holds two records. The member's `is_premium` flag is what the website shows; an
admin or a billing event sets it. The subscription lists the plans themselves, and
every member has one, since the free plan counts as a plan.
"""
from __future__ import annotations

from dataclasses import dataclass
import logging
import time
from datetime import datetime, timezone
from typing import Any

from clerk_backend_api.models import ClerkBaseError

from . import accounts

logger = logging.getLogger(__name__)

PAID_SECONDS = 300
FREE_SECONDS = 15  # Short, so a new plan works moments after paying
UNREAD_SECONDS = 60
# The SDK's own retries can run for an hour, so they are off.
REQUEST = {'timeout_ms': 4000, 'retries': None}
_MAX_REMEMBERED = 5000
ADMIN, BILLING = 'admin', 'billing'


@dataclass(frozen=True)
class Standing:
    """Whether someone has Premium, and why. `premium` is None when Clerk can't tell."""
    premium: bool | None
    why: str | None = None
    plan_name: str | None = None
    # For the admin page, and only from the subscription itself: Clerk's word for it,
    # and when a canceled plan stops.
    status: str | None = None
    ends_at: str | None = None


_answers: dict[str, tuple[bool, float]] = {}
_plans: dict[str, tuple[Standing, float]] = {}


def _unreachable(error: Exception) -> bool:
    """No usable answer this time, unlike a clear reply that there is nothing to read."""
    return not isinstance(error, ClerkBaseError) or error.status_code == 429 or error.status_code >= 500


def source(record: dict) -> str:
    """Who gave the member Premium, for a record that says so or one from before it did."""
    if not record.get('subscription_status'):
        return ADMIN  # Billing always writes one with Premium.
    return record.get('premium_source') or (ADMIN if record.get('updated_by') else BILLING)


def known_source(record: dict) -> str | None:
    """The same without the guess: None for a record that doesn't tell who gave Premium."""
    return record.get('premium_source') or (
        BILLING if record.get('subscription_status') and not record.get('updated_by') else None)


def free_plan_marked(record: dict) -> bool:
    """The flag was written along with the free plan, and nobody has touched the record since. Not Premium."""
    return bool(record.get('is_premium') and record.get('subscription_status')) and record.get('plan_name') == 'Free' and not any(
        record.get(key) for key in ('premium_source', 'updated_by', 'is_whitelisted', 'whitelisted'))


def _given_by_hand(record: dict) -> bool:
    """An admin's grant, which has no subscription behind it."""
    return bool(record.get('is_premium')) and (
        bool(record.get('is_whitelisted')) or source(record) == ADMIN)


def _record(user_id: str, clerk: Any) -> dict:
    return clerk.users.get(user_id=user_id, **REQUEST).public_metadata or {}


def _runs_now(item: Any) -> bool:
    # A canceled plan was paid for, so it runs to the end of its period.
    return item.status == 'active' or (
        item.status == 'canceled' and (item.period_end or 0) > time.time() * 1000)


def _items(user_id: str, clerk: Any) -> list:
    return clerk.users.get_billing_subscription(user_id=user_id, **REQUEST).subscription_items


def _paid_item(user_id: str, clerk: Any) -> tuple[Any, bool]:
    """The paid plan that runs now, if any, and whether the subscription could tell."""
    return _paid_of(_items(user_id, clerk))


def _paid_of(items: list) -> tuple[Any, bool]:
    running = [item for item in items if _runs_now(item)]
    paid = next((item for item in running if item.plan and not item.plan.is_default), None)
    # A plan that isn't named can't be told from the free one.
    return paid, paid is not None or all(item.plan for item in running)


def _ask(user_id: str, clerk: Any) -> bool:
    record = _record(user_id, clerk)
    if _given_by_hand(record):
        return True
    try:
        paid, clear = _paid_item(user_id, clerk)
    except Exception as error:
        if _unreachable(error):
            raise
        logger.warning('PLAN_CHECK subscription_unread=%s', type(error).__name__)
        paid, clear = None, False
    return paid is not None if clear else bool(record.get('is_premium'))


def _status(item: Any) -> str:
    return getattr(item.status, 'value', item.status)


def _described(items: list) -> tuple[Standing, Any]:
    paid, clear = _paid_of(items)
    if paid:
        ends = _status(paid) == 'canceled' and paid.period_end
        return Standing(True, 'plan', paid.plan.name, _status(paid),
            datetime.fromtimestamp(ends / 1000, timezone.utc).isoformat() if ends else None), paid
    if not clear:
        logger.warning('PLAN_CHECK plan_unnamed')
        return Standing(None), None
    # Not Premium now, and not nothing either: the last payment didn't go through.
    late = next((item for item in items if _status(item) == 'past_due' and item.plan and not item.plan.is_default), None)
    return Standing(False, plan_name=late.plan.name, status='past_due') if late else Standing(False), None


def _flag(paid: Any) -> dict:
    """What the record says about a member who has this paid plan and no grant."""
    return {'is_premium': paid is not None, 'premium_source': BILLING,
        'plan_name': paid.plan.name if paid else None,
        'subscription_status': _status(paid) if paid else None}


def without_grant(user_id: str, clerk: Any) -> dict:
    """The record's plan once an admin takes back what they gave: only what is paid for."""
    try:
        return _flag(_paid_item(user_id, clerk)[0])
    except Exception as error:
        if _unreachable(error):
            raise
        logger.warning('PLAN_CHECK subscription_unread=%s', type(error).__name__)
        return _flag(None)


def forget(user_id: str) -> None:
    """Ask again next time. Other server processes keep their answer until it runs out."""
    _answers.pop(user_id, None)
    _plans.pop(user_id, None)


def update_flag(user_id: str, clerk: Any) -> str:
    """Bring the website's flag in line with the subscription as it is now.

    Billing events can arrive twice or out of order, so an event only says when to look.
    After writing, it looks again: whichever event writes last has then seen the latest
    subscription. Other errors propagate, so that Clerk sends the event again.
    """
    try:
        for _ in range(3):
            paid, clear = _paid_item(user_id, clerk)
            record = _record(user_id, clerk)
            if _given_by_hand(record):
                return 'given_by_admin'
            if not clear:
                logger.warning('PLAN_CHECK event_unclear')
                return 'unclear'
            flag = _flag(paid)
            if all(record.get(key) == value for key, value in flag.items()):
                break
            # Merges: everything else in the record stays, and None removes a key.
            clerk.users.update_metadata(user_id=user_id, public_metadata={
                **flag, 'updated_at': datetime.now(timezone.utc).replace(tzinfo=None).isoformat()}, **REQUEST)
    except ClerkBaseError as error:
        if error.status_code != 404:
            raise
        return 'not_found'  # A deleted member, say. Sending it again won't help.
    finally:
        forget(user_id)
    return 'premium' if paid else 'free'


def running_plan(user_id: str, clerk: Any) -> Standing:
    """The paid plan that runs in Clerk now. Never a guess."""
    if clerk is None:  # Local and test servers without Clerk have no paid plans.
        return Standing(False)
    now = time.monotonic()
    answer, until = _plans.get(user_id, (None, 0.0))
    if answer and now < until:
        return answer
    try:
        answer, paid = _described(_items(user_id, clerk))
    except Exception as error:
        paid, answer = None, Standing(None)
        if isinstance(error, ClerkBaseError) and error.status_code == 404:
            answer = Standing(False)  # Clerk says there is no subscription
        else:
            logger.warning('PLAN_CHECK unread=%s', type(error).__name__)
    seconds = {True: PAID_SECONDS, False: FREE_SECONDS, None: UNREAD_SECONDS}[answer.premium]
    if paid is not None and paid.period_end:  # Never past the end of what was paid for: from then on, ask each time
        seconds = min(seconds, max(paid.period_end / 1000 - time.time(), 0))
    if len(_plans) >= _MAX_REMEMBERED:
        _plans.clear()
    _plans[user_id] = (answer, now + seconds)
    return answer


def standing(user_id: str, clerk: Any, member: accounts.Member) -> Standing:
    """What the page shows: an admin's grant from our table first, which needs no call to Clerk."""
    if member.friends_family:
        return Standing(True, 'friends_family')
    if member.given_premium:
        return Standing(True, 'given')
    return running_plan(user_id, clerk)


def recorded_standing(record: dict) -> Standing:
    """The same with ACCOUNTS_SOURCE=clerk: what the flag in Clerk says, as the page reads it today."""
    if not record.get('is_premium') or free_plan_marked(record):
        return Standing(False)
    if record.get('is_whitelisted') or record.get('whitelisted'):
        return Standing(True, 'friends_family')
    return Standing(True, 'given' if source(record) == ADMIN else 'plan', record.get('plan_name'))


def has_paid_plan(user_id: str, clerk: Any) -> bool:
    """Also true when Clerk can't be read: a paying member must not be turned away."""
    if accounts.ours():
        return standing(user_id, clerk, accounts.checked(user_id)).premium is not False
    if clerk is None:  # Local and test servers without Clerk have no paid plans.
        return False
    now = time.monotonic()
    answer, until = _answers.get(user_id, (False, 0.0))
    if now < until:
        return answer
    try:
        answer = _ask(user_id, clerk)
        seconds = PAID_SECONDS if answer else FREE_SECONDS
    except Exception as error:
        logger.warning('PLAN_CHECK allowed_unread=%s', type(error).__name__)
        answer, seconds = True, UNREAD_SECONDS
    if len(_answers) >= _MAX_REMEMBERED:
        _answers.clear()
    _answers[user_id] = (answer, now + seconds)
    return answer
