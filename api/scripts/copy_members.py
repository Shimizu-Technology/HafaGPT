#!/usr/bin/env python3
"""Copy what admins have set for members from Clerk into our own `members` table.

    python scripts/copy_members.py                                   a dry run: reads both, writes nothing
    python scripts/copy_members.py --write --database NAME           writes, compares everyone, then keeps it
    python scripts/copy_members.py --list-to-check                   the people someone has to look at first
    python scripts/copy_members.py --list-changes                    edits made here since the copy

NAME is the database name that the dry run prints. It prints counts, never a name, an email or
a member ID, except for the two lists: one to look people up, one to redo edits by hand.

Someone with both Premium from an admin and a plan on record stops the write, since the grant
could be a guess an older page wrote down. Once each of them has been looked at, add
--given-with-plan N, with the exact number the dry run printed.

Before anything is kept, everyone is read from Clerk a second time, every check is made again
and people are compared one by one. Any problem or difference undoes the whole copy.
"""
from __future__ import annotations

import argparse
from collections import Counter
from contextlib import closing
from datetime import datetime, timezone
import os
from pathlib import Path
import sys
from typing import Any

API_ROOT = Path(__file__).resolve().parents[1]
if str(API_ROOT) not in sys.path:
    sys.path.insert(0, str(API_ROOT))

import psycopg  # noqa: E402

from api import accounts, paid_plans  # noqa: E402

PAGE = 500
COPY = 'copy-script'
KNOWN_ROLES = (None, '', 'admin', 'user')
FLAGS = ('is_premium', 'is_whitelisted', 'whitelisted', 'is_banned')


class Stop(Exception):
    """Nothing was written, or what was written has been undone."""


def everyone(clerk: Any) -> dict[str, dict[str, Any]]:
    """Every account's record, page by page, oldest first so that a new account can't shift a page."""
    found: dict[str, dict[str, Any]] = {}
    while True:
        page = clerk.users.list(request={'limit': PAGE, 'offset': len(found), 'order_by': '+created_at'},
            timeout_ms=30000, retries=None)
        before = len(found)
        found.update({user.id: user.public_metadata or {} for user in page})
        if len(found) != before + len(page):
            raise Stop('Accounts moved while they were read. Run it again.')
        if len(page) < PAGE:
            break
    if clerk.users.count(request={}, timeout_ms=30000, retries=None).total_count != len(found):
        raise Stop("Clerk's own count is different. Run it again.")
    return found


def is_unclear(record: dict[str, Any]) -> bool:
    """A value this script doesn't know, so a person has to look."""
    return record.get('role') not in KNOWN_ROLES or any(record.get(flag) not in (None, True, False) for flag in FLAGS)


def _is_friend(record: dict[str, Any]) -> bool:
    return bool(record.get('is_whitelisted') or record.get('whitelisted'))


def giver_is_unclear(record: dict[str, Any]) -> bool:
    """Premium that isn't Friends & Family, and the record doesn't say whether an admin or billing gave it.

    Billing always writes a status with Premium. "Billing" without one can be a grant made by hand after a plan ended.
    A free plan marked as Premium is clear: nobody gave anything.
    """
    if paid_plans.free_plan_marked(record):
        return False
    given_by = record.get('premium_source')
    return bool(record.get('is_premium')) and not _is_friend(record) and given_by != paid_plans.ADMIN and not (
        given_by == paid_plans.BILLING and record.get('subscription_status'))


def given_with_plan(record: dict[str, Any]) -> bool:
    """Premium from an admin, and a plan on record as well."""
    return wanted(record).given_premium and bool(record.get('subscription_status'))


def wanted(record: dict[str, Any]) -> accounts.Member:
    """What our table should say. A leftover Premium flag from billing isn't copied: the subscription decides."""
    friends = _is_friend(record)
    return accounts.Member(
        is_admin=record.get('role') == 'admin', friends_family=friends,
        given_premium=bool(record.get('is_premium')) and not friends
            and record.get('premium_source') == paid_plans.ADMIN,
        banned=bool(record.get('is_banned')))


def banned_at(record: dict[str, Any]) -> datetime | None:
    """When the ban was set, or None to use the time of the copy. Clerk's record has it in UTC."""
    try:
        when = datetime.fromisoformat(record['banned_at'])
    except (KeyError, TypeError, ValueError):
        return None
    return when if when.tzinfo else when.replace(tzinfo=timezone.utc)


def in_table(cursor: Any) -> dict[str, accounts.Member]:
    cursor.execute(f'SELECT {accounts.COLUMNS} FROM members')
    return {row[0]: accounts.Member(*row[1:]) for row in cursor.fetchall()}


def differences(records: dict[str, dict[str, Any]], rows: dict[str, accounts.Member]) -> int:
    """People whose row isn't what their record says. No row and an empty one mean the same."""
    nothing = accounts.Member()
    return sum(wanted(records.get(name, {})) != rows.get(name, nothing) for name in records.keys() | rows.keys())


def report(records: dict[str, dict[str, Any]], rows: dict[str, accounts.Member], say: Any) -> None:
    people = [wanted(record) for record in records.values()]
    totals = Counter(field for person in people for field in accounts.FIELDS if getattr(person, field))
    owners = accounts.owners()
    say(f'Accounts read from Clerk:      {len(records)}')
    say(f'Admins:                        {totals["is_admin"]}')
    say(f'Friends & Family:              {totals["friends_family"]}')
    say(f'Given Premium:                 {totals["given_premium"]}')
    say(f'  of these, also a plan on record: {sum(map(given_with_plan, records.values()))}')
    say(f'Free plan marked as Premium, not copied: {sum(map(paid_plans.free_plan_marked, records.values()))}')
    say(f'Premium, giver unclear:        {sum(map(giver_is_unclear, records.values()))}')
    stopped = sum(person.banned for name, person in zip(records, people) if name not in owners)  # A ban never stops an owner
    say(f'Banned (will be stopped):      {stopped}')
    say(f'Unclear:                       {sum(map(is_unclear, records.values()))}')
    say(f'Owner IDs set:                 {len(owners)}, real accounts: {len(owners & records.keys())}')
    say(f'Rows in our table now:         {len(rows)}, people that differ: {differences(records, rows)}')


def copy(cursor: Any, records: dict[str, dict[str, Any]], rows: dict[str, accounts.Member]) -> int:
    changed = 0
    for name in sorted(records.keys() | rows.keys()):
        goal, now = wanted(records.get(name, {})), rows.get(name, accounts.Member())
        if goal == now:
            continue
        changed += 1
        cursor.execute('INSERT INTO members (member_id) VALUES (%s) ON CONFLICT DO NOTHING', (name,))
        for field in accounts.FIELDS:
            if getattr(goal, field) != getattr(now, field):
                accounts.write(cursor, COPY, name, field, getattr(goal, field), banned_at(records.get(name, {})))
    return changed


def check_ready(cursor: Any, records: dict[str, dict[str, Any]], confirmed: int) -> None:
    owners = accounts.owners()
    if accounts.ours():
        raise Stop('ACCOUNTS_SOURCE is already "ours". A copy would undo what admins have changed since.')
    if accounts.edits_on():
        raise Stop('ADMIN_EDITS is on. Turn it off first, so that nothing changes during the copy.')
    if not owners or owners - records.keys():
        raise Stop('OWNER_ADMIN_IDS has to name at least one owner, and each has to be a real account.')
    if any(map(is_unclear, records.values())):
        raise Stop('Some records are unclear. Someone has to look at them first.')
    if any(map(giver_is_unclear, records.values())):
        raise Stop("Some records don't say who gave Premium. Someone has to look at them first.")
    both = sum(map(given_with_plan, records.values()))
    if both != confirmed:
        raise Stop(f'{both} people have both Premium from an admin and a plan on record, and {confirmed} were confirmed. '
            'Someone has to look at them first, then add --given-with-plan with the exact number.')
    cursor.execute('SELECT count(*) FROM member_changes WHERE changed_by <> %s', (COPY,))
    if cursor.fetchone()[0]:
        raise Stop('Admins have made changes in our table. A copy would undo them, so someone has to look first.')


def run(options: argparse.Namespace, clerk: Any, connection: Any, say: Any = print) -> int:
    name = connection.info.dbname
    say(f'Database: {name} on {connection.info.host}')
    with closing(connection.cursor()) as cursor:
        if options.list_changes:
            cursor.execute('''SELECT changed_at, member_id, field, new_value FROM member_changes
                WHERE changed_by <> %s ORDER BY id''', (COPY,))
            for when, member, field, value in cursor.fetchall():
                say(f'{when:%Y-%m-%d %H:%M} {member} {field} {"on" if value else "off"}')
            return 0
        if options.write and options.database != name:
            raise Stop(f'To write, add --database {name}')
        records = everyone(clerk)
        if options.list_to_check:
            for member, record in records.items():
                for look, why in ((is_unclear, 'unclear'), (giver_is_unclear, 'Premium, giver unclear'),
                        (given_with_plan, 'Premium from an admin, and a plan on record')):
                    if look(record):
                        say(f'{member} {why}')
            return 0
        report(records, in_table(cursor), say)
        if not options.write:
            say('Dry run: nothing was written.')
            return 0
        # Others can read meanwhile. An account's deletion waits, or is sent again by Clerk.
        cursor.execute("SET LOCAL lock_timeout = '10s'")
        cursor.execute('LOCK TABLE members, member_changes IN EXCLUSIVE MODE')
        check_ready(cursor, records, options.given_with_plan)
        changed = copy(cursor, records, in_table(cursor))
        again = everyone(clerk)
        check_ready(cursor, again, options.given_with_plan)  # The owner could have gone meanwhile, or a record become unclear
        left = differences(again, in_table(cursor))
        if left:
            raise Stop(f'{left} people differ after the copy. All of it was undone.')
        connection.commit()
        say(f'Copied: {changed} people changed. Everyone compared: no differences.')
    return 0


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--write', action='store_true', help='write, instead of a dry run')
    parser.add_argument('--database', help='the database name the dry run printed; needed to write')
    parser.add_argument('--given-with-plan', type=int, default=0, metavar='N',
        help='how many people with both Premium from an admin and a plan on record someone has looked at')
    parser.add_argument('--list-to-check', action='store_true', help='list the people someone has to look at first')
    parser.add_argument('--list-changes', action='store_true', help='list edits made here since the copy')
    options = parser.parse_args(arguments)
    if not os.getenv('DATABASE_URL') or not (options.list_changes or os.getenv('CLERK_SECRET_KEY')):
        parser.error('DATABASE_URL and CLERK_SECRET_KEY have to be set')
    from clerk_backend_api import Clerk
    connection = psycopg.connect(os.environ['DATABASE_URL'], connect_timeout=10)
    try:
        return run(options, None if options.list_changes else Clerk(bearer_auth=os.environ['CLERK_SECRET_KEY']), connection)
    except Stop as reason:
        print(f'Stopped: {reason}')
        return 1
    except Exception as error:
        print(f'Stopped by an error, nothing was kept: {type(error).__name__}')
        return 1
    finally:
        connection.rollback()
        connection.close()


if __name__ == '__main__':
    raise SystemExit(main())
