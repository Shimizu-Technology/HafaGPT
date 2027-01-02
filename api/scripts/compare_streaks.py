#!/usr/bin/env python3
"""Compare everyone's days in a row before and after the change of what counts as a day.

    python scripts/compare_streaks.py --database NAME

It only reads, in a transaction that the database itself keeps read-only, and it also runs before
the migration. NAME is the database name in DATABASE_URL, typed again on purpose. It prints counts,
never a member ID.

It ends with an error, and the release stops, when any number on any page would go down, or when
SAVED_WORK_FROM isn't later than today in Guam.
"""
from __future__ import annotations

import argparse
from collections import Counter
from contextlib import closing
from datetime import date, timedelta
import os
from pathlib import Path
import sys
from typing import Any

API_ROOT = Path(__file__).resolve().parents[1]
if str(API_ROOT) not in sys.path:
    sys.path.insert(0, str(API_ROOT))

import psycopg  # noqa: E402

from api import streaks  # noqa: E402
from api.time_utils import get_guam_date  # noqa: E402

MEMBERS = '''
    SELECT user_id FROM user_daily_usage UNION SELECT user_id FROM user_topic_progress
    UNION SELECT user_id FROM game_results UNION SELECT user_id FROM quiz_results
'''

# The query and both loops as they were in main.py, so that the comparison isn't with itself.
OLD_DAYS = """
    SELECT DISTINCT activity_date FROM (
        SELECT usage_date as activity_date
        FROM user_daily_usage
        WHERE user_id = %s
        AND (chat_count > 0 OR game_count > 0 OR quiz_count > 0)
        UNION
        SELECT DATE(started_at AT TIME ZONE 'Pacific/Guam') as activity_date
        FROM user_topic_progress
        WHERE user_id = %s AND started_at IS NOT NULL
        UNION
        SELECT DATE(completed_at AT TIME ZONE 'Pacific/Guam') as activity_date
        FROM user_topic_progress
        WHERE user_id = %s AND completed_at IS NOT NULL
    ) combined_activities
    ORDER BY activity_date DESC
"""


def old_my_day(activity_days: list[date], today: date) -> int:
    current_streak = 0
    check_date = today
    for activity_date in activity_days:
        if activity_date == check_date:
            current_streak += 1
            check_date = check_date - timedelta(days=1)
        elif activity_date == check_date - timedelta(days=1):
            current_streak += 1
            check_date = activity_date - timedelta(days=1)
        else:
            break
    return current_streak


def old_progress(activity_days: list[date], today: date) -> tuple[int, int]:
    """Days in a row, and the longest run."""
    current_streak = 0
    check_date = today
    for activity_date in activity_days:
        if activity_date == check_date:
            current_streak += 1
            check_date = check_date - timedelta(days=1)
        elif activity_date == check_date - timedelta(days=1):
            if current_streak == 0:
                check_date = activity_date
                current_streak = 1
                check_date = check_date - timedelta(days=1)
            else:
                break
        else:
            break

    longest_streak = current_streak
    if activity_days:
        temp_streak = 1
        prev_date = activity_days[0]
        for activity_date in activity_days[1:]:
            if prev_date - activity_date == timedelta(days=1):
                temp_streak += 1
                longest_streak = max(longest_streak, temp_streak)
            else:
                temp_streak = 1
            prev_date = activity_date
    return current_streak, longest_streak


def compare(cursor: Any, members: list[str], today: date) -> Counter:
    """How many members' numbers go up, stay or go down, for each number a page shows."""
    found: Counter = Counter()
    for member in members:
        cursor.execute(OLD_DAYS, (member, member, member))
        days = [row[0] for row in cursor.fetchall()]
        current, longest = old_progress(days, today)
        new = streaks.count_days(streaks.practice_dates(cursor, member, today), today)
        for page, before, after in (
            ('My day', old_my_day(days, today), new['current_streak']),
            ('Progress', current, new['current_streak']),
            ('Progress, longest run', longest, new['longest_streak']),
        ):
            found[page, 'up' if after > before else 'down' if after < before else 'same'] += 1
    return found


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--database', required=True, metavar='NAME')
    wanted = parser.parse_args(arguments).database
    with closing(psycopg.connect(os.environ['DATABASE_URL'])) as connection:
        if connection.info.dbname != wanted:
            print(f'DATABASE_URL is the database {connection.info.dbname}, not {wanted}. Nothing was read.')
            return 2
        # One moment for everyone, also while members go on.
        server = connection.info.host
        connection.isolation_level = psycopg.IsolationLevel.REPEATABLE_READ
        connection.read_only = True
        with connection.cursor() as cursor:
            cursor.execute(MEMBERS)
            members = [row[0] for row in cursor.fetchall()]
            today = get_guam_date()
            found = compare(cursor, members, today)
        connection.rollback()

    print(f'Database:            {wanted} on {server}')
    print(f'Today in Guam:       {today}')
    print(f'The new rule starts: {streaks.SAVED_WORK_FROM}')
    print(f'Members read:        {len(members)}')
    for page in ('My day', 'Progress', 'Progress, longest run'):
        print(f'{page + ":":<23}' + ', '.join(f'{found[page, way]} {way}' for way in ('up', 'same', 'down')))

    problems = []
    if any(way == 'down' and count for (_page, way), count in found.items()):
        problems.append('A number would go down.')
    if streaks.SAVED_WORK_FROM <= today:
        problems.append('The new rule has to start later than today. Choose the day after the release.')
    print('\n'.join([*problems, 'STOP: do not release.']) if problems else 'No number goes down.')
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
