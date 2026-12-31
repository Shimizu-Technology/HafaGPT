"""What a member has done, for the deck list, the quiz list and the rating buttons.

Everything here only reads, and only the rows of the member it is given.
"""

from __future__ import annotations

from typing import Any

from .learning_concepts import RETIRED_CONCEPT_IDS
from .spaced_repetition import NEW_CARD, calculate_sm2

#: The four rating buttons: Again, Hard, Good and Easy.
RATINGS = (2, 3, 4, 5)
#: More cards than one page can show.
MOST_CARDS = 60


def days_by_rating(easiness_factor: float, interval: int, repetition: int) -> dict[str, int]:
    """In how many days a card comes back for each rating, from the function that will schedule it."""

    return {str(rating): calculate_sm2(rating, easiness_factor, interval, repetition)[1] for rating in RATINGS}


def next_days(cursor: Any, *, user_id: str, card_ids: list[str]) -> dict[str, dict[str, int]]:
    """`days_by_rating` for every card asked about, in one query. A card without a rating is a new one."""

    cursor.execute(
        """
        SELECT card_id, easiness_factor, interval, repetition
        FROM spaced_repetition
        WHERE user_id = %s AND card_id = ANY(%s)
        """,
        (user_id, card_ids),
    )
    rated = {card_id: (float(ease), interval, repetition) for card_id, ease, interval, repetition in cursor.fetchall()}
    return {card_id: days_by_rating(*rated.get(card_id, NEW_CARD)) for card_id in card_ids}


def deck_progress(cursor: Any, *, user_id: str) -> dict[str, dict[str, int]]:
    """For each deck, how many cards were rated, and how many were remembered the last time. One query."""

    cursor.execute(
        """
        SELECT deck_id, COUNT(*), COUNT(*) FILTER (WHERE repetition > 0)
        FROM spaced_repetition
        WHERE user_id = %s AND NOT (card_id = ANY(%s)) AND total_reviews > 0
        GROUP BY deck_id
        """,
        (user_id, sorted(RETIRED_CONCEPT_IDS)),
    )
    return {deck_id: {"rated": rated, "remembered": remembered} for deck_id, rated, remembered in cursor.fetchall()}


def last_quiz_scores(cursor: Any, *, user_id: str) -> dict[str, dict[str, int]]:
    """The latest score of each quiz. One query."""

    cursor.execute(
        """
        SELECT DISTINCT ON (category_id) category_id, score, total
        FROM quiz_results
        WHERE user_id = %s
        ORDER BY category_id, created_at DESC
        """,
        (user_id,),
    )
    return {category_id: {"score": score, "total": total} for category_id, score, total in cursor.fetchall()}
