"""Daily live-speech allowance, shared by every server process.

Speech is counted in characters, before it is generated, and is not returned if
generation fails: a request that timed out may still have been completed.
Only the member, the Guam date and a character count are stored, never the text.
When an account is deleted, its count moves to one row a day that names nobody. So does
everyone's once the day is over.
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
ALL_MEMBERS = 'all-members'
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


def forget_member(cursor: Any, user_id: str) -> int:
    """Remove a member's rows but keep their characters in each day's site total.

    Runs in the caller's transaction, with no lock: the characters leave and arrive in the
    same commit, so anyone adding up a day gets the same total before and after. Whatever is
    removed is what is added. Returns how many days were moved.
    """
    # In date order, so two deletions at once can't each hold a day the other needs.
    cursor.execute('''WITH gone AS (
            DELETE FROM speech_daily_usage WHERE user_id = %s RETURNING usage_date, characters)
        INSERT INTO speech_daily_usage (usage_date, user_id, characters)
        SELECT usage_date, %s, characters FROM gone WHERE characters > 0 ORDER BY usage_date
        ON CONFLICT (usage_date, user_id) DO UPDATE
        SET characters = speech_daily_usage.characters + EXCLUDED.characters''',
        (user_id, DELETED_ACCOUNTS))
    return cursor.rowcount


def total_past_days(today: date, connect: Callable = _connect) -> int:
    """Turn each day before ``today`` into one total. Returns how many days changed."""
    with closing(connect()) as conn:
        try:
            with closing(conn.cursor()) as cursor:
                cursor.execute('''WITH past AS (
                        DELETE FROM speech_daily_usage WHERE usage_date < %s AND user_id <> %s
                        RETURNING usage_date, characters)
                    INSERT INTO speech_daily_usage (usage_date, user_id, characters)
                    SELECT usage_date, %s, SUM(characters) FROM past
                    GROUP BY usage_date HAVING SUM(characters) > 0 ORDER BY usage_date
                    ON CONFLICT (usage_date, user_id) DO UPDATE
                    SET characters = speech_daily_usage.characters + EXCLUDED.characters''',
                    (today, ALL_MEMBERS, ALL_MEMBERS))
                changed = cursor.rowcount
            conn.commit()
        except BaseException:
            conn.rollback()
            raise
    return changed


def reserve_speech(user_id: str, characters: int, *, today: date,
                   connect: Callable = _connect) -> Allowance:
    """Check both limits and count the characters in one locked step.

    ``today`` must be Guam's date. Errors propagate: without a count, no speech.
    """
    with closing(connect()) as conn:
        try:
            with closing(conn.cursor()) as cursor:
                # One reservation at a time for the day, so two processes can't both pass at the edge.
                cursor.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))',
                    (f'speech_daily_usage:{today.isoformat()}',))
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
    if result == 'allowed' and site == 0:  # The day's first speech
        try:
            total_past_days(today, connect)
        except Exception as error:
            # The next day's first speech tries again.
            logger.warning('LIVE_SPEECH past days not totalled: %s', type(error).__name__)
    return result
