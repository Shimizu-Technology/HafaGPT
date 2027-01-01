"""What goes when a member deletes their account: all of it, or none until the next try.

Clerk sends the deletion again after an error, so every step can run twice.
"""
from __future__ import annotations

from contextlib import closing
import logging
from typing import Any, Callable

from psycopg import sql

from .accounts import lock_member
from .database_connections import get_db_connection_with_retry
from .member_files import addresses, removable
from .speech_usage import forget_member
from .upload_storage import delete_private_upload_references

logger = logging.getLogger(__name__)

# Rows inside something of the member's, whoever they name: feedback can be anonymous.
# Messages by someone else are taken out of the conversation first.
INSIDE = (
    ('shared_conversations', 'conversation_id', 'conversations'),
    ('message_feedback', 'conversation_id', 'conversations'),
    ('conversation_logs', 'conversation_id', 'conversations'),
    ('flashcards', 'deck_id', 'flashcard_decks'),
)
# Rows with the member's ID. Quiz answers and learning attempts go with their results.
OWNED = (
    'shared_conversations', 'message_feedback', 'conversation_logs', 'conversations', 'chat_requests',
    'quiz_results', 'game_results', 'learning_attempts', 'tutor_usage_reservations', 'user_daily_usage',
    'user_flashcard_progress', 'spaced_repetition', 'card_ratings', 'flashcard_decks', 'xp_history', 'user_xp',
    'lesson_concept_exposures', 'user_topic_progress', 'practice_days',
    # Only in older databases
    'learning_activities', 'topic_progress',
)
# The site's own records of what an admin did. They stay, and no longer say who.
ACTED = (
    ('site_settings', 'updated_by'), ('audio_pilot_items', 'created_by'), ('audio_candidates', 'created_by'),
    ('audio_candidates', 'reviewed_by'), ('audio_publications', 'published_by'),
    ('member_changes', 'changed_by'), ('member_changes', 'member_id'),
)
DELETED_ACCOUNT = 'deleted-account'
# A message is the member's when it names them, or names nobody inside their conversation.
THEIRS = '''(user_id = %(member)s OR (user_id IS NULL
    AND conversation_id IN (SELECT id FROM conversations WHERE user_id = %(member)s)))'''


def _connect() -> Any:
    return get_db_connection_with_retry(max_retries=2, connect_timeout=5,
        options='-c statement_timeout=30000 -c lock_timeout=5000')


def _uploads(cursor: Any, user_id: str) -> list[str]:
    """The private files that are this member's alone."""
    member = {'member': user_id}
    cursor.execute(f'''SELECT image_url, file_urls FROM conversation_logs
        WHERE (image_url IS NOT NULL OR file_urls IS NOT NULL) AND {THEIRS}''', member)
    # Without storage settings this raises: the rows are the only record of where the files are.
    return removable(cursor, addresses(cursor.fetchall()), user_id, going=THEIRS, values=member)


def delete_account_data(user_id: str, connect: Callable[[], Any] = _connect) -> dict[str, int]:
    """Remove the member's files, then their rows in one transaction. Errors propagate."""
    if not user_id:
        raise ValueError('No account named')
    with closing(connect()) as conn:
        try:
            with closing(conn.cursor()) as cursor:
                references = _uploads(cursor, user_id)
                conn.commit()  # Nothing is held open while the files are removed
                # Files first: their rows are the only record of where they are.
                removed = {'uploads': delete_private_upload_references(references)}

                def there(table: str) -> bool:
                    cursor.execute('SELECT to_regclass(%s)', (table,))
                    return cursor.fetchone()[0] is not None

                def run(name: str, statement: str, *values: str, **names: str) -> None:
                    cursor.execute(sql.SQL(statement).format(
                        **{key: sql.Identifier(value) for key, value in names.items()}), values)
                    removed[name] = removed.get(name, 0) + cursor.rowcount

                if there('conversation_logs') and there('conversations'):
                    # Someone else's message stays theirs; it would go with the conversation.
                    cursor.execute('''UPDATE conversation_logs SET conversation_id = NULL WHERE user_id <> %s
                        AND conversation_id IN (SELECT id FROM conversations WHERE user_id = %s)''', (user_id, user_id))
                if there('members'):
                    lock_member(cursor, user_id)
                for table, column, parent in INSIDE:
                    if there(table) and there(parent):
                        run(table, 'DELETE FROM {table} WHERE {column} IN (SELECT id FROM {parent} WHERE user_id = %s)',
                            user_id, table=table, column=column, parent=parent)
                for table in filter(there, OWNED):
                    run(table, 'DELETE FROM {table} WHERE user_id = %s', user_id, table=table)
                if there('members'):
                    run('members', 'DELETE FROM {table} WHERE member_id = %s', user_id, table='members')
                for table, column in ACTED:
                    if there(table):
                        run('admin_records', 'UPDATE {table} SET {column} = %s WHERE {column} = %s',
                            DELETED_ACCOUNT, user_id, table=table, column=column)
                if there('speech_daily_usage'):
                    # The site's daily totals keep the characters.
                    removed['speech_days'] = forget_member(cursor, user_id)
            conn.commit()
        except BaseException:
            conn.rollback()
            raise
    return removed
