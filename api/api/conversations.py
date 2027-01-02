"""
Conversation management endpoints

Simple CRUD operations for conversations.
"""

import uuid
import hashlib
import json
from dataclasses import dataclass
from contextlib import closing, suppress
from datetime import datetime
from typing import Any, Callable, Optional
import logging

from .database_connections import get_db_connection, get_db_connection_with_retry
from .member_files import addresses, remove_unused
from .models import (
    ConversationCreate,
    ConversationResponse,
    ConversationListResponse,
    MessagesResponse,
    MessageResponse,
    SourceInfo
)
from .provider_errors import STORED_FAILURE_PLACEHOLDER, is_stored_failure_marker
from .server_errors import error_label
from .source_citations import format_source_citations
from .upload_storage import resolve_private_upload_reference

logger = logging.getLogger(__name__)


def conversation_belongs_to_user(
    conversation_id: str,
    user_id: str,
    include_deleted: bool = False,
) -> bool:
    """
    Check whether a conversation belongs to the given user.

    Args:
        conversation_id: Conversation ID to check
        user_id: Owning user ID
        include_deleted: When True, allow soft-deleted conversations to match
    """
    try:
        with closing(get_db_connection_with_retry()) as conn:
            with closing(conn.cursor()) as cursor:
                query = """
                    SELECT 1
                    FROM conversations
                    WHERE id = %s
                      AND user_id = %s
                """
                if not include_deleted:
                    query += "\n                      AND deleted_at IS NULL"
                query += "\n                    LIMIT 1"

                cursor.execute(query, (conversation_id, user_id))
                return cursor.fetchone() is not None
    except Exception as e:
        logger.error(f"Failed to verify conversation ownership: {error_label(e)}")
        raise


def create_conversation(
    user_id: str,
    title: str = "New Chat",
    learning_topic_id: Optional[str] = None,
) -> ConversationResponse:
    """
    Create a new conversation.
    
    Args:
        user_id: User ID (required - authentication enforced)
        title: Conversation title
        learning_topic_id: Optional stable learning topic that started the chat
        
    Returns:
        ConversationResponse with new conversation details
    """
    conversation_id = str(uuid.uuid4())
    logger.info(f"🆕 Creating conversation: id={conversation_id}, user_id={user_id}, title={title}")
    
    try:
        with closing(get_db_connection_with_retry()) as conn:
            with closing(conn.cursor()) as cursor:
                cursor.execute("""
                    INSERT INTO conversations (
                        id, user_id, title, learning_topic_id, created_at, updated_at
                    )
                    VALUES (%s, %s, %s, %s, NOW(), NOW())
                    RETURNING id, user_id, title, created_at, updated_at, learning_topic_id
                """, (conversation_id, user_id, title, learning_topic_id))
                row = cursor.fetchone()
                conn.commit()
        
        result = ConversationResponse(
            id=row[0],
            user_id=row[1],
            title=row[2],
            created_at=row[3],
            updated_at=row[4],
            message_count=0,
            learning_topic_id=row[5],
        )
        logger.info(f"✅ Created conversation: {result.id} for user: {result.user_id}")
        return result
    except Exception as e:
        logger.error(f"Failed to create conversation: {error_label(e)}")
        raise


def get_conversations(
    user_id: str,
    limit: int = 50,
    learning_topic_id: Optional[str] = None,
) -> ConversationListResponse:
    """
    Get list of conversations for a user.
    
    Args:
        user_id: User ID to filter by (required - authentication enforced)
        limit: Max number of conversations to return
        learning_topic_id: Optional stable topic filter
        
    Returns:
        ConversationListResponse with list of conversations
    """
    try:
        logger.info(
            "Fetching conversations: topic_filter=%s limit=%s",
            learning_topic_id is not None,
            limit,
        )
        with closing(get_db_connection_with_retry()) as conn:
            with closing(conn.cursor()) as cursor:
                # Get conversations (excluding soft-deleted) without a costly COUNT.
                query = """
                    SELECT
                        c.id,
                        c.user_id,
                        c.title,
                        c.created_at,
                        c.updated_at,
                        c.learning_topic_id
                    FROM conversations c
                    WHERE c.deleted_at IS NULL
                      AND c.user_id = %s
                """
                params: list[object] = [user_id]
                if learning_topic_id is not None:
                    query += "\n                      AND c.learning_topic_id = %s"
                    params.append(learning_topic_id)
                query += """
                    ORDER BY c.updated_at DESC
                    LIMIT %s
                """
                params.append(limit)

                cursor.execute(query, tuple(params))
                rows = cursor.fetchall()
                logger.info(f"📊 Query returned {len(rows)} rows")
        
        conversations = [
            ConversationResponse(
                id=row[0],
                user_id=row[1],
                title=row[2],
                created_at=row[3],
                updated_at=row[4],
                message_count=0,  # Default to 0 - not counting for performance
                learning_topic_id=row[5],
            )
            for row in rows
        ]
        
        logger.info(f"✅ Returning {len(conversations)} conversations")
        return ConversationListResponse(conversations=conversations)
    except Exception as e:
        logger.error(f"Failed to get conversations: {error_label(e)}")
        raise


def get_conversation(conversation_id: str, user_id: str) -> Optional[ConversationResponse]:
    """Return one non-deleted conversation when it belongs to the user."""
    try:
        with closing(get_db_connection_with_retry()) as conn:
            with closing(conn.cursor()) as cursor:
                cursor.execute(
                    """
                    SELECT id, user_id, title, created_at, updated_at, learning_topic_id
                    FROM conversations
                    WHERE id = %s
                      AND user_id = %s
                      AND deleted_at IS NULL
                    LIMIT 1
                    """,
                    (conversation_id, user_id),
                )
                row = cursor.fetchone()
        if row is None:
            return None
        return ConversationResponse(
            id=row[0],
            user_id=row[1],
            title=row[2],
            created_at=row[3],
            updated_at=row[4],
            message_count=0,
            learning_topic_id=row[5],
        )
    except Exception as e:
        logger.error(f"Failed to get conversation: {error_label(e)}")
        raise


@dataclass(frozen=True)
class RegenerationSnapshot:
    """Owner-scoped revision captured before generating an edited exchange."""
    conversation_id: str
    user_id: str
    message_id: int
    rows: list[tuple[Any, ...]]
    revision: str


class SaveUnknown(RuntimeError):
    """The save was sent, and the connection failed before the answer. It may have been kept."""


class RegenerationConflict(ValueError):
    """The conversation changed while its replacement was being generated."""


class RegenerationCancelled(ValueError):
    """Cancellation won before the replacement transaction committed."""


# Edit revisions hash full rows, so this projection must match the one in
# get_conversation_messages column for column (tests/test_transcript_revision_projection.py).
def _owned_regeneration_rows(cursor: Any, conversation_id: str, user_id: str, for_update: bool = False) -> list[tuple[Any, ...]]:
    """Read one active owner's transcript in the same order used by the UI."""
    query = """
        SELECT logs.id, logs.role, logs.user_message, logs.bot_response,
               logs.timestamp, logs.sources_used, logs.used_rag, logs.used_web_search,
               logs.image_url, logs.mode, logs.response_time_seconds, logs.file_urls, logs.pending_id,
               logs.tutor_intent
        FROM conversations AS conversation
        JOIN conversation_logs AS logs ON logs.conversation_id = conversation.id
        WHERE conversation.id = %s AND conversation.user_id = %s
          AND conversation.deleted_at IS NULL AND logs.user_id = %s
        ORDER BY logs.timestamp ASC, logs.id ASC
        """
    if for_update:
        query += " FOR UPDATE OF logs"
    cursor.execute(query, (conversation_id, user_id, user_id))
    return cursor.fetchall()


def _transcript_revision(rows: list[tuple[Any, ...]]) -> str:
    """Compare full stored rows, including background attachment updates."""
    return hashlib.sha256(json.dumps(rows, sort_keys=True, default=str).encode()).hexdigest()


def get_regeneration_snapshot(conversation_id: str, message_id: int, user_id: str) -> Optional[RegenerationSnapshot]:
    """Validate the original user exchange without writing or deleting anything."""
    with closing(get_db_connection_with_retry()) as conn:
        with closing(conn.cursor()) as cursor:
            rows = _owned_regeneration_rows(cursor, conversation_id, user_id)
    boundary = next((row for row in rows if row[0] == message_id), None)
    if boundary is None or boundary[1] not in (None, "user"):
        return None
    if boundary[2] is None and not boundary[8] and not boundary[11]:
        return None
    return RegenerationSnapshot(conversation_id, user_id, message_id, rows, _transcript_revision(rows))


def regeneration_prefix_rows(snapshot: RegenerationSnapshot) -> list[tuple[Any, ...]]:
    """Exclude the original exchange and its entire suffix from model context."""
    prefix = []
    for row in snapshot.rows:
        if row[0] == snapshot.message_id:
            break
        if row[1] != "system":
            prefix.append((row[2], row[3], row[8], row[11], row[4], row[13] if len(row) > 13 else None))
    return prefix


def replace_regenerated_exchange(
    snapshot: RegenerationSnapshot, message: str, response: str, mode: str,
    sources: list[dict[str, Any]], used_rag: bool, used_web_search: bool,
    response_time: float, session_id: Optional[str], pending_id: str,
    file_urls: list[dict[str, Any]], cancelled: Callable[[], bool],
    tutor_intent: Optional[str] = None,
) -> int:
    """Swap the unchanged owned suffix and complete replacement in one short transaction."""
    conn = None
    cursor = None
    try:
        conn = get_db_connection_with_retry()
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id FROM conversations WHERE id = %s AND user_id = %s AND deleted_at IS NULL FOR UPDATE",
            (snapshot.conversation_id, snapshot.user_id),
        )
        if cursor.fetchone() is None:
            raise RegenerationConflict("Conversation unavailable")
        rows = _owned_regeneration_rows(cursor, snapshot.conversation_id, snapshot.user_id, for_update=True)
        if _transcript_revision(rows) != snapshot.revision:
            raise RegenerationConflict("Conversation changed")
        boundary_index = next((index for index, row in enumerate(rows) if row[0] == snapshot.message_id), None)
        if boundary_index is None:
            raise RegenerationConflict("Original exchange unavailable")
        if cancelled():
            raise RegenerationCancelled()
        cursor.execute(
            "DELETE FROM conversation_logs WHERE conversation_id = %s AND user_id = %s AND id = ANY(%s)",
            (snapshot.conversation_id, snapshot.user_id, [row[0] for row in rows[boundary_index:]]),
        )
        image_url = next((file["url"] for file in file_urls if file.get("type") == "image"), None)
        cursor.execute(
            """
            INSERT INTO conversation_logs (
                session_id, user_id, conversation_id, role, mode, user_message, bot_response,
                sources_used, used_rag, used_web_search, response_time_seconds, image_url, file_urls, pending_id,
                tutor_intent
            ) VALUES (%s, %s, %s, 'user', %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (session_id, snapshot.user_id, snapshot.conversation_id, mode, message, response,
             json.dumps(sources), used_rag, used_web_search, response_time, image_url,
             json.dumps(file_urls) if file_urls else None, pending_id, tutor_intent),
        )
        message_id = cursor.fetchone()[0]
        cursor.execute(
            "UPDATE conversations SET updated_at = NOW() WHERE id = %s AND user_id = %s AND deleted_at IS NULL",
            (snapshot.conversation_id, snapshot.user_id),
        )
        if cancelled():
            raise RegenerationCancelled()
        try:
            conn.commit()
        except Exception as error:
            raise SaveUnknown() from error
        return message_id
    except SaveUnknown:
        with suppress(Exception):  # On a lost connection this fails too, and would hide the reason
            conn.rollback()
        raise
    except Exception:
        if conn is not None:
            conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        if conn is not None:
            conn.close()


def replaced_uploads(snapshot: RegenerationSnapshot) -> set[str]:
    """The private files of the exchanges a saved edit has replaced."""
    boundary = next((index for index, row in enumerate(snapshot.rows) if row[0] == snapshot.message_id), len(snapshot.rows))
    return addresses((row[8], row[11]) for row in snapshot.rows[boundary:])


def remove_unused_uploads(found: set[str], user_id: Optional[str]) -> None:
    remove_unused(found, user_id, get_db_connection_with_retry)


def get_conversation_attachment(
    conversation_id: str, message_id: int, file_index: int, user_id: str,
) -> Optional[dict]:
    """Return one raw stored reference only from an owned, active exchange."""
    if file_index < 0 or file_index >= 10:
        return None
    with closing(get_db_connection_with_retry()) as conn:
        with closing(conn.cursor()) as cursor:
            cursor.execute(
                """
                SELECT logs.file_urls, logs.image_url
                FROM conversations AS conversation
                JOIN conversation_logs AS logs ON logs.conversation_id = conversation.id
                WHERE conversation.id = %s AND conversation.user_id = %s
                  AND conversation.deleted_at IS NULL
                  AND logs.id = %s AND logs.user_id = %s
                """,
                (conversation_id, user_id, message_id, user_id),
            )
            row = cursor.fetchone()
    if row is None:
        return None
    files, image_url = row
    if files:
        if not isinstance(files, list) or file_index >= len(files):
            return None
        metadata = files[file_index]
        return metadata if isinstance(metadata, dict) else None
    if file_index == 0 and image_url:
        return {"url": image_url, "type": "image"}
    return None


def get_conversation_messages(conversation_id: str, user_id: Optional[str] = None) -> MessagesResponse:
    """
    Get all messages for a conversation.
    
    Args:
        conversation_id: Conversation ID
        
    Returns:
        MessagesResponse with list of messages
    """
    try:
        conn = get_db_connection_with_retry()
        cursor = conn.cursor()
        
        edit_enabled = False
        if user_id is not None:
            cursor.execute(
                "SELECT id FROM conversations WHERE id = %s AND user_id = %s AND deleted_at IS NULL",
                (conversation_id, user_id),
            )
            edit_enabled = cursor.fetchone() is not None
        # Get messages for conversation (even if conversation is soft-deleted)
        # This allows access to historical data for analytics
        query = """
            SELECT 
                id,
                role,
                user_message,
                bot_response,
                timestamp,
                sources_used,
                used_rag,
                used_web_search,
                image_url,
                mode,
                response_time_seconds,
                file_urls,
                pending_id,
                tutor_intent
            FROM conversation_logs
            WHERE conversation_id = %s
        """
        params = (conversation_id,)
        if user_id is not None:
            query += " AND user_id = %s"
            params += (user_id,)
        query += " ORDER BY timestamp ASC, id ASC"
        cursor.execute(query, params)
        
        rows = cursor.fetchall()
        edit_revision = _transcript_revision(rows) if edit_enabled else None
        messages = []
        
        # Convert to messages based on role
        for row in rows:
            role = row[1]
            file_urls_data = row[11]  # file_urls JSONB column
            
            # Parse file_urls if present
            file_urls = None
            if file_urls_data:
                from .models import FileInfo
                file_urls = [
                    FileInfo(
                        url=resolve_private_upload_reference(f.get('url', '')) or '',
                        filename=f.get('filename', 'file'),
                        type=f.get('type', 'document'),
                        content_type=f.get('content_type')
                    )
                    for f in file_urls_data
                ]
            
            if role == 'system':
                # System message (mode change, etc.)
                messages.append(MessageResponse(
                    id=row[0],
                    role="system",
                    content=row[2] or "",  # System message stored in user_message column
                    timestamp=row[4],
                    sources=[],
                    used_rag=False,
                    used_web_search=False,
                    image_url=None,
                    file_urls=None,
                    mode=row[9],  # Mode from database
                    response_time=None  # System messages don't have response time
                ))
                continue

            # User message
            if row[2] is not None or row[8] is not None or file_urls:
                # User message
                messages.append(MessageResponse(
                    id=row[0],
                    role="user",
                    pending_id=row[12] if user_id is not None else None,
                    edit_protocol="atomic-v1" if edit_revision and role in (None, "user") else None,
                    edit_revision=edit_revision if role in (None, "user") else None,
                    content=row[2],
                    timestamp=row[4],
                    sources=[],
                    used_rag=False,
                    used_web_search=False,
                    image_url=resolve_private_upload_reference(row[8]),
                    file_urls=file_urls,  # New: all file URLs
                    response_time=None  # User messages don't have response time
                ))
            
            # Assistant message
            if row[3] and row[3].strip():
                sources = []
                if row[5]:  # sources_used (JSONB)
                    sources = [
                        SourceInfo(**source)
                        for source in format_source_citations(row[5])
                    ]
                messages.append(MessageResponse(
                    id=row[0],
                    role="assistant",
                    pending_id=row[12] if user_id is not None else None,
                    # Raw provider text saved by earlier versions never leaves the API.
                    content=STORED_FAILURE_PLACEHOLDER if is_stored_failure_marker(row[3]) else row[3],
                    timestamp=row[4],
                    sources=sources,
                    used_rag=row[6],
                    used_web_search=row[7],
                    image_url=None,  # Assistant messages don't have images
                    file_urls=None,
                    response_time=row[10]  # Response time from database
                ))
        
        cursor.close()
        conn.close()
        
        return MessagesResponse(
            conversation_id=conversation_id,
            messages=messages
        )
    except Exception as e:
        logger.error(f"Failed to get messages: {error_label(e)}")
        raise


def delete_conversation(conversation_id: str, user_id: Optional[str] = None) -> bool:
    """
    Permanently delete an owned conversation, its messages, and private uploads.
    
    Args:
        conversation_id: Conversation ID to delete
        user_id: Optional user ID to verify ownership
        
    Returns:
        True if deleted, False if not found
    """
    conn = None
    cursor = None
    try:
        conn = get_db_connection_with_retry()
        cursor = conn.cursor()
        
        ownership_clause = "user_id = %s" if user_id else "user_id IS NULL"
        ownership_params = (conversation_id, user_id) if user_id else (conversation_id,)
        cursor.execute(
            f"SELECT id FROM conversations WHERE id = %s AND {ownership_clause} AND deleted_at IS NULL",
            ownership_params,
        )
        if cursor.fetchone() is None:
            return False

        # Someone else's message stays theirs, as when an account is deleted.
        cursor.execute(
            """UPDATE conversation_logs SET conversation_id = NULL
               WHERE conversation_id = %s AND user_id IS NOT NULL AND user_id IS DISTINCT FROM %s""",
            (conversation_id, user_id),
        )

        # Delete children explicitly so the behavior is consistent across legacy
        # schemas that predate cascade constraints.
        cursor.execute("DELETE FROM shared_conversations WHERE conversation_id = %s", (conversation_id,))
        cursor.execute("SELECT to_regclass('public.message_feedback')")
        if cursor.fetchone()[0] is not None:
            cursor.execute("DELETE FROM message_feedback WHERE conversation_id = %s", (conversation_id,))
        # From the rows as they go, so a file attached a moment ago isn't missed.
        cursor.execute(
            "DELETE FROM conversation_logs WHERE conversation_id = %s RETURNING image_url, file_urls", (conversation_id,))
        uploads = addresses(cursor.fetchall())
        cursor.execute("DELETE FROM conversations WHERE id = %s", (conversation_id,))

        deleted = cursor.rowcount > 0
        conn.commit()

        if deleted:
            logger.info(f"Permanently deleted conversation {conversation_id}")
            remove_unused_uploads(uploads, user_id)

        return deleted
    except Exception as e:
        if conn is not None:
            conn.rollback()
        logger.error(f"Failed to delete conversation: {error_label(e)}")
        raise
    finally:
        if cursor is not None:
            cursor.close()
        if conn is not None:
            conn.close()


def update_conversation_title(conversation_id: str, title: str, user_id: Optional[str] = None) -> bool:
    """
    Update conversation title.
    
    Args:
        conversation_id: Conversation ID
        title: New title
        user_id: Optional user ID to verify ownership
        
    Returns:
        True if updated, False if not found
    """
    try:
        conn = get_db_connection_with_retry()
        cursor = conn.cursor()
        
        if user_id:
            cursor.execute("""
                UPDATE conversations
                SET title = %s, updated_at = NOW()
                WHERE id = %s AND user_id = %s AND deleted_at IS NULL
            """, (title, conversation_id, user_id))
        else:
            cursor.execute("""
                UPDATE conversations
                SET title = %s, updated_at = NOW()
                WHERE id = %s AND user_id IS NULL AND deleted_at IS NULL
            """, (title, conversation_id))
        
        updated = cursor.rowcount > 0
        conn.commit()
        cursor.close()
        conn.close()
        
        return updated
    except Exception as e:
        logger.error(f"Failed to update conversation: {error_label(e)}")
        raise


def delete_messages_from(conversation_id: str, message_id: int, user_id: str) -> Optional[int]:
    """Delete an owned log row and its chronological suffix atomically.

    One persisted log row holds both sides of an exchange. The database's exact
    timestamp and ID tie-breaker match message history ordering; no client clock,
    timezone conversion or lost millisecond precision determines the boundary.
    A page that sends the exchange again sends its files again too.
    """
    conn = None
    cursor = None
    try:
        conn = get_db_connection_with_retry()
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT logs.timestamp, logs.id
            FROM conversations AS conversation
            JOIN conversation_logs AS logs ON logs.conversation_id = conversation.id
            WHERE conversation.id = %s
              AND conversation.user_id = %s
              AND conversation.deleted_at IS NULL
              AND logs.id = %s
              AND logs.user_id = %s
            FOR UPDATE OF conversation, logs
            """,
            (conversation_id, user_id, message_id, user_id),
        )
        boundary = cursor.fetchone()
        if boundary is None:
            conn.rollback()
            return None

        timestamp, boundary_id = boundary
        # PostgreSQL ASC puts NULL timestamps last. Preserve that ordering for
        # legacy rows too, while ID orders exchanges sharing one timestamp.
        if timestamp is None:
            cursor.execute(
                """
                DELETE FROM conversation_logs
                WHERE conversation_id = %s AND user_id = %s
                  AND timestamp IS NULL AND id >= %s
                RETURNING image_url, file_urls
                """,
                (conversation_id, user_id, boundary_id),
            )
        else:
            cursor.execute(
                """
                DELETE FROM conversation_logs
                WHERE conversation_id = %s AND user_id = %s
                  AND (timestamp > %s OR (timestamp = %s AND id >= %s)
                       OR timestamp IS NULL)
                RETURNING image_url, file_urls
                """,
                (conversation_id, user_id, timestamp, timestamp, boundary_id),
            )
        deleted_count = cursor.rowcount
        uploads = addresses(cursor.fetchall())
        conn.commit()
        remove_unused_uploads(uploads, user_id)
        return deleted_count
    except Exception as error:
        if conn is not None:
            conn.rollback()
        logger.error("Failed to delete messages from persisted boundary: %s", error_label(error))
        raise
    finally:
        if cursor is not None:
            cursor.close()
        if conn is not None:
            conn.close()


def delete_messages_after(conversation_id: str, timestamp: int, user_id: Optional[str] = None) -> int:
    """
    Delete all messages in a conversation after a given timestamp.
    Used for Edit & Regenerate feature.
    
    Args:
        conversation_id: Conversation ID
        timestamp: Unix timestamp (milliseconds) - delete messages after this time
        user_id: Optional user ID to verify ownership
        
    Returns:
        Number of messages deleted
    """
    try:
        conn = get_db_connection_with_retry()
        cursor = conn.cursor()
        
        # Convert milliseconds to timestamp
        from datetime import datetime
        dt = datetime.fromtimestamp(timestamp / 1000.0)
        
        # Delete messages after the given timestamp
        # Include user_id check for security if provided
        if user_id:
            cursor.execute("""
                DELETE FROM conversation_logs
                WHERE conversation_id = %s 
                AND user_id = %s
                AND timestamp > %s
                RETURNING image_url, file_urls
            """, (conversation_id, user_id, dt))
        else:
            cursor.execute("""
                DELETE FROM conversation_logs
                WHERE conversation_id = %s 
                AND timestamp > %s
                RETURNING image_url, file_urls
            """, (conversation_id, dt))
        
        deleted_count = cursor.rowcount
        uploads = addresses(cursor.fetchall())
        conn.commit()
        cursor.close()
        conn.close()
        remove_unused_uploads(uploads, user_id)
        
        logger.info(f"🗑️ Deleted {deleted_count} messages after {dt} in conversation {conversation_id} (Edit & Regenerate)")
        return deleted_count
    except Exception as e:
        logger.error(f"Failed to delete messages after timestamp: {error_label(e)}")
        raise


def create_system_message(
    conversation_id: str,
    content: str,
    mode: Optional[str] = None,
    user_id: Optional[str] = None,
    session_id: Optional[str] = None
) -> bool:
    """
    Create a system message (e.g., mode change indicator).
    
    Args:
        conversation_id: Conversation ID
        content: System message content
        mode: Mode for mode change messages
        user_id: Optional user ID
        session_id: Optional session ID
        
    Returns:
        True if created successfully
    """
    try:
        with closing(get_db_connection_with_retry()) as conn:
            with closing(conn.cursor()) as cursor:
                cursor.execute("""
                    INSERT INTO conversation_logs (
                        session_id, user_id, conversation_id, role, mode,
                        user_message, bot_response, sources_used,
                        used_rag, used_web_search, response_time_seconds
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """, (
                    session_id,
                    user_id,
                    conversation_id,
                    'system',
                    mode,
                    content,
                    '',
                    '[]',
                    False,
                    False,
                    0.0,
                ))
                if user_id:
                    cursor.execute(
                        """
                        UPDATE conversations
                        SET updated_at = NOW()
                        WHERE id = %s
                          AND user_id = %s
                          AND deleted_at IS NULL
                        """,
                        (conversation_id, user_id),
                    )
                conn.commit()
        
        logger.info(f"✅ Created system message in conversation {conversation_id}: {content}")
        return True
    except Exception as e:
        logger.error(f"Failed to create system message: {error_label(e)}")
        raise
