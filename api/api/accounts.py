"""Who someone is here: banned, an admin, or given Premium. Every signed-in request asks this file.

The `members` table has a row only for someone an admin has set something for.
No row means an ordinary member. Two server settings decide how it is used:

- ACCOUNTS_SOURCE: `ours` reads admins and given Premium from the table. Anything else,
  or nothing, means `clerk`, the member's record in Clerk. Bans count either way.
- ADMIN_EDITS: `off` pauses changes to members. Only `on`, or nothing, allows them.

OWNER_ADMIN_IDS names the owners by Clerk member ID, separated by commas. A ban on them never
counts, and with `ours` they are admins whatever the table says.
"""
from __future__ import annotations

from contextlib import closing, suppress
from contextvars import ContextVar, copy_context
from dataclasses import dataclass, replace
import logging
import os
import re
from typing import Any, Callable, Iterable

from fastapi import HTTPException

from .database_connections import get_db_connection_with_retry

logger = logging.getLogger(__name__)

FIELDS = ('is_admin', 'friends_family', 'given_premium', 'banned')
COLUMNS = 'member_id, is_admin, friends_family, given_premium, banned_at IS NOT NULL'

BANNED = 'This account is suspended.'
CANNOT_CHECK = "We can't check your account right now. Please try again in a moment."
EDITS_PAUSED = 'Changes to members are paused for a few minutes.'
RELOAD = 'Reload this page to make changes.'


def ours() -> bool:
    return os.getenv('ACCOUNTS_SOURCE', '').strip().lower() == 'ours'


def edits_on() -> bool:
    return os.getenv('ADMIN_EDITS', '').strip().lower() in ('', 'on')


def _owner_setting() -> list[str]:
    return [name.strip() for name in os.getenv('OWNER_ADMIN_IDS', '').split(',') if name.strip()]


def owners() -> frozenset[str]:
    """Read each time, so taking an ID out takes the access away."""
    return frozenset(name for name in _owner_setting() if re.fullmatch(r'user_\w+', name))


def log_settings() -> None:
    """Once at startup: what the settings mean, without anyone's ID."""
    source = os.getenv('ACCOUNTS_SOURCE', '').strip()
    if source.lower() not in ('', 'clerk', 'ours'):
        logger.error('ACCOUNTS_SOURCE is neither "clerk" nor "ours", so it is "clerk"')
    logger.info('Accounts: source=%s%s, edits=%s, owners=%s', 'ours' if ours() else 'clerk',
        '' if source else ' (not set)', 'on' if edits_on() else 'off', len(owners()))
    if len(set(_owner_setting())) > len(owners()):
        logger.error('OWNER_ADMIN_IDS has %s entry(s) that are not Clerk member IDs; they are ignored',
            len(set(_owner_setting())) - len(owners()))
    if ours() and not owners():
        logger.error('OWNER_ADMIN_IDS names nobody: only admins in the members table can open the admin page')


@dataclass(frozen=True)
class Member:
    is_admin: bool = False
    friends_family: bool = False
    given_premium: bool = False
    banned: bool = False


def _connect(**options: Any) -> Any:
    # A lost network or a stuck question is noticed in seconds.
    return get_db_connection_with_retry(max_retries=2, retry_delay=0.2, connect_timeout=5, tcp_user_timeout=5000,
        options='-c statement_timeout=5000 -c lock_timeout=5000', **options)


def read_many(member_ids: Iterable[str]) -> dict[str, Member]:
    """The rows as they are now. Someone without one isn't in the answer."""
    # Autocommit: one question and nothing around it, since every signed-in request waits for this.
    with closing(_connect(autocommit=True)) as conn, closing(conn.cursor()) as cursor:
        cursor.execute(f'SELECT {COLUMNS} FROM members WHERE member_id = ANY(%s)', (list(member_ids),))
        return {row[0]: Member(*row[1:]) for row in cursor.fetchall()}


def read(member_id: str) -> Member:
    """This member now, with the owner setting applied. 503 when the table can't be read."""
    try:
        member = read_many([member_id]).get(member_id, Member())
    except Exception as error:
        logger.error('Member check failed: %s', type(error).__name__)
        raise HTTPException(status_code=503, detail=CANNOT_CHECK)
    if member_id in owners():
        return replace(member, is_admin=member.is_admin or ours(), banned=False)
    return member


def allowed(member_id: str) -> Member:
    """The check every signed-in request passes."""
    member = read(member_id)
    if member.banned:
        raise HTTPException(status_code=403, detail=BANNED)
    return member


# What the check of this request found, so that nothing later in the same request asks again.
_this_request: ContextVar[tuple[str, Member] | None] = ContextVar('checked_member', default=None)


def remember(member_id: str, member: Member) -> None:
    """For the request that is running, and for nothing after it."""
    _this_request.set((member_id, member))


def checked(member_id: str) -> Member:
    found = _this_request.get()
    return found[1] if found and found[0] == member_id else read(member_id)


def in_this_request(run: Callable[[], Any]) -> Callable[[], Any]:
    """The same function for a thread of its own, which otherwise doesn't know its request."""
    context = copy_context()
    return lambda: context.run(run)


def any_rows() -> bool:
    with closing(_connect()) as conn, closing(conn.cursor()) as cursor:
        cursor.execute('SELECT EXISTS (SELECT 1 FROM members)')
        return cursor.fetchone()[0]


def lock_member(cursor: Any, member_id: str) -> None:
    """Held to the end of the transaction, so an edit and an account's deletion take turns."""
    cursor.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))', (member_id,))


class EditUnconfirmed(RuntimeError):
    """The edit was sent to be saved, and the connection failed before the answer. It may have been kept."""


def edit(admin_id: str, member_id: str, changes: dict[str, bool], exists: Callable[[], bool],
        connect: Callable[[], Any] | None = None) -> list[str]:
    """Save the fields that change, each with its line in the history, or nothing at all.
    EditUnconfirmed when it can't be told which of the two happened.

    `exists` asks Clerk whether the account is still there. It is asked once this member is
    locked: a deletion that comes later waits, then removes the row this makes.
    """
    with closing((connect or _connect)()) as conn:
        try:
            with closing(conn.cursor()) as cursor:
                cursor.execute("SET LOCAL lock_timeout = '5s'")
                cursor.execute("SET LOCAL statement_timeout = '5s'")
                lock_member(cursor, member_id)
                if not exists():
                    raise HTTPException(status_code=404, detail='This account no longer exists.')
                # Every admin's row, always in the same order: two admins can't remove each other at once.
                cursor.execute(f'''SELECT {COLUMNS} FROM members WHERE is_admin OR member_id = ANY(%s)
                    ORDER BY member_id FOR UPDATE''', ([admin_id, member_id],))
                rows = {row[0]: Member(*row[1:]) for row in cursor.fetchall()}
                now, named = rows.get(member_id, Member()), owners()

                admin = rows.get(admin_id, Member())
                if admin_id not in named and (not admin.is_admin or admin.banned):
                    raise HTTPException(status_code=403, detail='Admin access required')

                changed = [field for field in FIELDS if field in changes and changes[field] != getattr(now, field)]
                if ('is_admin' in changed and not changes['is_admin']) or ('banned' in changed and changes['banned']):
                    if member_id in named:
                        raise HTTPException(status_code=409, detail="The owner's access can't be changed here.")
                    others = [name for name, row in rows.items() if row.is_admin and not row.banned and name != member_id]
                    if not named and not others and now.is_admin and not now.banned:
                        raise HTTPException(status_code=409, detail='This is the last admin. Make someone else an admin first.')
                if changed:
                    cursor.execute('INSERT INTO members (member_id) VALUES (%s) ON CONFLICT DO NOTHING', (member_id,))
                for field in changed:
                    write(cursor, admin_id, member_id, field, changes[field])
            try:
                conn.commit()
            except Exception as error:
                raise EditUnconfirmed() from error
        except BaseException:
            with suppress(Exception):  # On a lost connection this fails too, and would hide the reason
                conn.rollback()
            raise
    return changed


def write(cursor: Any, changed_by: str, member_id: str, field: str, value: bool, banned_at: Any = None) -> None:
    """One field of a row that is there, and its line in the history."""
    if field not in FIELDS:
        raise ValueError(field)
    if field == 'banned':
        cursor.execute('UPDATE members SET banned_at = CASE WHEN %s THEN COALESCE(%s, now()) END WHERE member_id = %s',
            (value, banned_at, member_id))
    else:
        cursor.execute(f'UPDATE members SET {field} = %s WHERE member_id = %s', (value, member_id))
    cursor.execute('''INSERT INTO member_changes (changed_by, member_id, field, old_value, new_value)
        VALUES (%s, %s, %s, %s, %s)''', (changed_by, member_id, field, not value, value))


def last_changes(limit: int = 20) -> list[dict[str, Any]]:
    with closing(_connect()) as conn, closing(conn.cursor()) as cursor:
        cursor.execute('''SELECT changed_at, changed_by, member_id, field, new_value FROM member_changes
            ORDER BY id DESC LIMIT %s''', (limit,))
        return [dict(zip(('changed_at', 'changed_by', 'member_id', 'field', 'new_value'), row)) for row in cursor.fetchall()]
