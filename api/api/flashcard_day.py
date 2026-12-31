"""How many times a day a member may ask for newly written flashcards."""
from __future__ import annotations

from contextlib import closing
from datetime import date
import logging
import os
from typing import Any, Callable

from .database_connections import get_db_connection_with_retry

logger = logging.getLogger(__name__)

DEFAULT_DAILY_REQUESTS = 40


def daily_requests() -> int:
    """Zero turns new flashcards off. A missing or unreadable value uses the default."""
    try:
        return max(0, int(os.environ['FLASHCARD_DAILY_REQUESTS']))
    except (KeyError, ValueError):
        return DEFAULT_DAILY_REQUESTS


def _connect() -> Any:
    return get_db_connection_with_retry(max_retries=2, connect_timeout=5,
        options='-c statement_timeout=5000 -c lock_timeout=5000')


def count_request(user_id: str, *, today: date, limit: int, connect: Callable = _connect) -> bool:
    """Check and count in one step, before anything is written. False means the day's limit.

    ``today`` must be Guam's date. Errors propagate: without a count, no new cards.
    """
    if limit <= 0:
        return False
    with closing(connect()) as conn, closing(conn.cursor()) as cursor:
        cursor.execute('''INSERT INTO user_daily_usage (user_id, usage_date, flashcard_count)
            VALUES (%s, %s, 1)
            ON CONFLICT (user_id, usage_date) DO UPDATE
            SET flashcard_count = user_daily_usage.flashcard_count + 1, updated_at = now()
            WHERE user_daily_usage.flashcard_count < %s
            RETURNING flashcard_count''', (user_id, today, limit))
        counted = cursor.fetchone() is not None
        conn.commit()
        return counted


def give_back(user_id: str, *, counted_on: date, connect: Callable = _connect) -> None:
    """Return the one use of a request that ended before a model was asked, to the day it was counted."""
    try:
        with closing(connect()) as conn, closing(conn.cursor()) as cursor:
            cursor.execute('''UPDATE user_daily_usage SET flashcard_count = GREATEST(0, flashcard_count - 1),
                updated_at = now() WHERE user_id = %s AND usage_date = %s''', (user_id, counted_on))
            conn.commit()
    except Exception as error:
        logger.warning('FLASHCARD_DAY give_back_failed=%s', type(error).__name__)
