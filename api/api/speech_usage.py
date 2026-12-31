"""Daily live-speech allowance, shared by every server process.

Speech is counted in characters, before it is generated, and is not returned if
generation fails: a request that timed out may still have been completed.
Only the member, the Guam date and a character count are stored, never the text.
When an account is deleted, its count moves to one row a day that names nobody.
"""
from __future__ import annotations

from contextlib import closing
from datetime import date
import logging
import os
from typing import Any, Callable, Literal

from .database_connections import get_db_connection_with_retry

logger = logging.getLogger(__name__)

DEFAULT_MEMBER_CHARACTERS = 40_000
DEFAULT_SITE_CHARACTERS = 100_000
DELETED_ACCOUNTS = 'deleted-accounts'
Allowance = Literal['allowed', 'member_limit', 'site_limit']


def _limit(name: str, default: int) -> int:
    """Zero turns live speech off. A missing or unreadable value uses the default."""
    try:
        return max(0, int(os.environ[name]))
    except (KeyError, ValueError):
        return default


def member_daily_characters() -> int:
    return _limit('LIVE_SPEECH_MEMBER_DAILY_CHARACTERS', DEFAULT_MEMBER_CHARACTERS)


def site_daily_characters() -> int:
    return _limit('LIVE_SPEECH_SITE_DAILY_CHARACTERS', DEFAULT_SITE_CHARACTERS)


def _connect() -> Any:
    return get_db_connection_with_retry(max_retries=2, connect_timeout=5,
        options='-c statement_timeout=5000 -c lock_timeout=5000')


def _lock_day(cursor: Any, day: date) -> None:
    """One change at a time to a day's count, until the transaction ends."""
    cursor.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))',
        (f'speech_daily_usage:{day.isoformat()}',))


def forget_member(cursor: Any, user_id: str, *, today: date) -> int:
    """Remove a member's rows but keep their characters in each day's site total.

    Runs in the caller's transaction, which must commit soon: speech for ``today``
    (Guam's date) waits for it. Returns how many rows named the member.
    """
    cursor.execute('SELECT usage_date FROM speech_daily_usage WHERE user_id = %s', (user_id,))
    # Today is always locked, so a request already on its way can't add a row in between.
    for day in sorted({today, *(row[0] for row in cursor.fetchall())}):
        _lock_day(cursor, day)
    cursor.execute('''INSERT INTO speech_daily_usage (usage_date, user_id, characters)
        SELECT usage_date, %s, characters FROM speech_daily_usage WHERE user_id = %s AND characters > 0
        ON CONFLICT (usage_date, user_id) DO UPDATE
        SET characters = speech_daily_usage.characters + EXCLUDED.characters''',
        (DELETED_ACCOUNTS, user_id))
    cursor.execute('DELETE FROM speech_daily_usage WHERE user_id = %s', (user_id,))
    return cursor.rowcount


def reserve_speech(user_id: str, characters: int, *, today: date,
                   connect: Callable = _connect) -> Allowance:
    """Check both limits and count the characters in one locked step.

    ``today`` must be Guam's date. Errors propagate: without a count, no speech.
    """
    with closing(connect()) as conn:
        try:
            with closing(conn.cursor()) as cursor:
                # One reservation at a time for the day, so two processes can't both pass at the edge.
                _lock_day(cursor, today)
                cursor.execute('''SELECT COALESCE(SUM(characters), 0),
                                         COALESCE(SUM(characters) FILTER (WHERE user_id = %s), 0)
                                  FROM speech_daily_usage WHERE usage_date = %s''', (user_id, today))
                site, member = cursor.fetchone()
                result: Allowance = 'allowed'
                if member + characters > member_daily_characters():
                    result = 'member_limit'
                elif site + characters > site_daily_characters():
                    result = 'site_limit'
                if result == 'allowed':
                    cursor.execute('''INSERT INTO speech_daily_usage (usage_date, user_id, characters)
                        VALUES (%s, %s, %s) ON CONFLICT (usage_date, user_id) DO UPDATE
                        SET characters = speech_daily_usage.characters + EXCLUDED.characters''',
                        (today, user_id, characters))
                    first_today = False
                else:
                    # An empty marker row, so the processes write one log line a day between them.
                    cursor.execute('''INSERT INTO speech_daily_usage (usage_date, user_id, characters)
                        VALUES (%s, %s, 0) ON CONFLICT DO NOTHING''', (today, f'notice:{result}'))
                    first_today = cursor.rowcount == 1
            conn.commit()
        except BaseException:
            conn.rollback()
            raise
    if first_today:
        logger.warning('LIVE_SPEECH daily %s reached for %s; device voices take over',
            'site limit' if result == 'site_limit' else 'member limit', today.isoformat())
    return result
