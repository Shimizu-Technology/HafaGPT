"""Whether a member has paid use, asked only once the free daily count says no.

Clerk holds two records. The member's `is_premium` flag is what the website shows; an
admin or the billing webhook sets it. The subscription lists the plans themselves, and
every member has one, since the free plan counts as a plan.
"""
from __future__ import annotations

import logging
import time
from typing import Any

from clerk_backend_api.models import ClerkBaseError

logger = logging.getLogger(__name__)

PAID_SECONDS = 300
FREE_SECONDS = 15  # Short, so a new plan works moments after paying
UNREAD_SECONDS = 60
# The SDK's own retries can run for an hour, so they are off.
REQUEST = {'timeout_ms': 4000, 'retries': None}
_MAX_REMEMBERED = 5000

_answers: dict[str, tuple[bool, float]] = {}


def _unreachable(error: Exception) -> bool:
    """No usable answer this time, unlike a clear reply that there is nothing to read."""
    return not isinstance(error, ClerkBaseError) or error.status_code == 429 or error.status_code >= 500


def _given_by_hand(record: dict) -> bool:
    """An admin's grant has no subscription behind it."""
    return bool(record.get('is_premium')) and bool(
        record.get('is_whitelisted') or record.get('updated_by') or 'subscription_status' not in record)


def _runs_now(item: Any) -> bool:
    # A canceled plan was paid for, so it runs to the end of its period.
    return item.status == 'active' or (
        item.status == 'canceled' and (item.period_end or 0) > time.time() * 1000)


def _ask(user_id: str, clerk: Any) -> bool:
    record = clerk.users.get(user_id=user_id, **REQUEST).public_metadata or {}
    if _given_by_hand(record):
        return True
    try:
        subscription = clerk.users.get_billing_subscription(user_id=user_id, **REQUEST)
    except Exception as error:
        if _unreachable(error):
            raise
        logger.warning('PLAN_CHECK subscription_unread=%s', type(error).__name__)
        return bool(record.get('is_premium'))
    plans = [item.plan for item in subscription.subscription_items if _runs_now(item)]
    if any(plan and not plan.is_default for plan in plans):
        return True
    # A plan that isn't named can't be told from the free one, so the website's flag decides.
    return bool(record.get('is_premium')) and not all(plans)


def has_paid_plan(user_id: str, clerk: Any) -> bool:
    """Also true when Clerk can't be read: a paying member must not be turned away."""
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
