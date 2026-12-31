"""Which of a member's chat files can go, and removing them. Used wherever message rows are deleted."""
from __future__ import annotations

from contextlib import closing
import logging
import os
from typing import Any, Callable, Iterable

from .upload_storage import delete_private_upload_references, parse_private_upload_reference

logger = logging.getLogger(__name__)


def addresses(rows: Iterable[tuple[Any, Any]]) -> set[str]:
    """The private files in (image_url, file_urls) rows."""
    return {address for image_url, files in rows
        for address in [image_url, *(file.get('url') for file in files or [] if isinstance(file, dict))]
        if isinstance(address, str) and parse_private_upload_reference(address)}


def removable(cursor: Any, found: set[str], user_id: str | None, going: str = 'false',
        values: dict[str, Any] | None = None) -> list[str]:
    """The ones that are this member's chat uploads and that no row still points to.

    `going` is the SQL condition for rows that are about to be deleted, if they are still there.
    """
    if not found:
        return []
    bucket = os.getenv('AWS_PRIVATE_UPLOADS_BUCKET', '').strip()
    if not bucket:
        raise RuntimeError('Private upload storage is not configured')
    cursor.execute(f'''SELECT image_url, file_urls FROM conversation_logs
        WHERE (image_url IS NOT NULL OR file_urls IS NOT NULL) AND ({going}) IS NOT TRUE''', values or {})
    theirs = sorted(address for address in found - addresses(cursor.fetchall())
        if _is_chat_upload(address, bucket, user_id))
    if len(theirs) < len(found):
        logger.warning('Kept %s chat file(s)', len(found) - len(theirs))
    return theirs


def remove_unused(found: set[str], user_id: str | None, connect: Callable[[], Any]) -> None:
    """Call once the change to the rows is saved. It never raises: that change stands either way."""
    if not found:
        return
    try:
        with closing(connect()) as conn, closing(conn.cursor()) as cursor:
            going = removable(cursor, found, user_id)
            conn.rollback()  # Nothing is held open while the files are removed
        delete_private_upload_references(going)
    except Exception as error:
        logger.error('Up to %s unused chat file(s) not removed: %s', len(found), type(error).__name__)


def _is_chat_upload(address: str, bucket: str, user_id: str | None) -> bool:
    found_in, key = parse_private_upload_reference(address)
    folder, _, rest = key.partition('/')
    return found_in == bucket and (folder == 'chamorro_uploads'
        or (folder == 'uploads' and rest.partition('/')[0] in (user_id, 'anonymous')))
