"""Days in a row: what makes a day count, and how the days add up.

One rule for My day and Progress. Until SAVED_WORK_FROM a day counts as it always did, also when a
lesson was only opened or a game only started. From that day on it takes something finished and saved.
Days before it keep the old rule for good, so nobody's run gets shorter.
"""
from __future__ import annotations

from datetime import date, timedelta
import logging
from typing import Any

from .time_utils import get_guam_date

logger = logging.getLogger(__name__)

#: The first Guam day of the new rule. It has to be later than the day of the release: a day that has
#: begun keeps the old rule. `scripts/compare_streaks.py` refuses a date that isn't.
SAVED_WORK_FROM = date(2027, 1, 11)

#: The steps of a lesson that make a day: its deck gone through to the end, and its quiz saved. No other
#: step does, also not one that is added later.
LESSON_STEPS_THAT_COUNT = ('flashcard_viewed', 'quiz_completed')

# What counted before there was a date. Don't change it: it holds the days people already have.
STARTED_DAYS = '''
    SELECT usage_date AS day FROM user_daily_usage
    WHERE user_id = %(member)s AND (chat_count > 0 OR game_count > 0 OR quiz_count > 0)
    UNION
    SELECT DATE(started_at AT TIME ZONE 'Pacific/Guam') FROM user_topic_progress
    WHERE user_id = %(member)s AND started_at IS NOT NULL
    UNION
    SELECT DATE(completed_at AT TIME ZONE 'Pacific/Guam') FROM user_topic_progress
    WHERE user_id = %(member)s AND completed_at IS NOT NULL
'''

# A message to the tutor, a saved game or quiz, and the days that `record_practice_day` wrote down.
SAVED_DAYS = '''
    SELECT usage_date AS day FROM user_daily_usage
    WHERE user_id = %(member)s AND usage_date >= %(from)s AND chat_count > 0
    UNION
    SELECT DATE(created_at AT TIME ZONE 'Pacific/Guam') FROM game_results WHERE user_id = %(member)s
    UNION
    SELECT DATE(created_at AT TIME ZONE 'Pacific/Guam') FROM quiz_results WHERE user_id = %(member)s
    UNION
    SELECT day FROM practice_days WHERE user_id = %(member)s
'''


def record_practice_day(cursor: Any, user_id: str) -> None:
    """Today counts: a card was rated, or a lesson's cards or quiz were saved.

    Cards and lessons only keep the last time they were done, so yesterday's would be lost today.
    It belongs in the caller's transaction, after the work: the day is kept only together with it. The
    work is kept either way. Two saves at once leave one row, and the second waits for the first.
    """
    cursor.execute('SAVEPOINT practice_day')
    try:
        cursor.execute(
            'INSERT INTO practice_days (user_id, day) VALUES (%s, %s) ON CONFLICT DO NOTHING',
            (user_id, get_guam_date()),
        )
    except Exception as error:
        # Without going back to here, the work would be undone with it.
        cursor.execute('ROLLBACK TO SAVEPOINT practice_day')
        logger.error('❌ [STREAKS] A practice day was not kept: %s', type(error).__name__)
    cursor.execute('RELEASE SAVEPOINT practice_day')


def practice_dates(cursor: Any, user_id: str, today: date) -> list[date]:
    """The member's days that count, newest first."""
    values = {'member': user_id, 'from': SAVED_WORK_FROM}
    cursor.execute(f'SELECT day FROM ({STARTED_DAYS}) AS days WHERE day < %(from)s', values)
    days = {row[0] for row in cursor.fetchall()}
    if today >= SAVED_WORK_FROM:
        cursor.execute(f'SELECT day FROM ({SAVED_DAYS}) AS days WHERE day >= %(from)s', values)
        days |= {row[0] for row in cursor.fetchall()}
    return sorted((day for day in days if day <= today), reverse=True)


def count_days(days: list[date], today: date) -> dict[str, int]:
    """How many days in a row, now and at best. One missed day doesn't end a run, two do."""
    runs: list[int] = []
    later = None
    for day in days:
        if later and later - day <= timedelta(days=2):
            runs[-1] += 1
        else:
            runs.append(1)
        later = day
    # Today may still be empty: a run that reached yesterday goes on.
    going = bool(days) and days[0] >= today - timedelta(days=1)
    return {'current_streak': runs[0] if going else 0, 'longest_streak': max(runs, default=0)}


def _today(cursor: Any, user_id: str, today: date) -> dict[str, int]:
    """What was done today, under the rule of today."""
    cursor.execute(
        'SELECT chat_count, game_count, quiz_count FROM user_daily_usage WHERE user_id = %s AND usage_date = %s',
        (user_id, today),
    )
    chat, games, quizzes = (count or 0 for count in cursor.fetchone() or (0, 0, 0))
    if today < SAVED_WORK_FROM:
        cursor.execute('''
            SELECT COUNT(*) FROM user_topic_progress WHERE user_id = %(member)s AND (
                DATE(started_at AT TIME ZONE 'Pacific/Guam') = %(today)s
                OR DATE(completed_at AT TIME ZONE 'Pacific/Guam') = %(today)s)
        ''', {'member': user_id, 'today': today})
        learning = cursor.fetchone()[0]
    else:
        cursor.execute('''
            SELECT (SELECT COUNT(*) FROM game_results
                    WHERE user_id = %(member)s AND DATE(created_at AT TIME ZONE 'Pacific/Guam') = %(today)s),
                   (SELECT COUNT(*) FROM quiz_results
                    WHERE user_id = %(member)s AND DATE(created_at AT TIME ZONE 'Pacific/Guam') = %(today)s),
                   (SELECT COUNT(*) FROM practice_days WHERE user_id = %(member)s AND day = %(today)s)
        ''', {'member': user_id, 'today': today})
        games, quizzes, learning = cursor.fetchone()
    return {'chat': chat, 'games': games, 'quizzes': quizzes, 'learning': learning}


def read_streak(cursor: Any, user_id: str) -> dict[str, Any]:
    """The member's days in a row, for every page that shows them."""
    today = get_guam_date()
    days = practice_dates(cursor, user_id, today)
    counted = count_days(days, today)
    return {
        **counted,
        'is_today_active': today in days,
        'today_activities': _today(cursor, user_id, today),
        'last_activity_date': str(days[0]) if counted['current_streak'] else None,
        # The page says what counts, and that changes on one day, not with a release of the page.
        'saved_work_counts': today >= SAVED_WORK_FROM,
    }
