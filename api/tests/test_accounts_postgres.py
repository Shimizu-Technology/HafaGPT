"""Edits of members and the copy from Clerk, on a disposable local database with real connections."""
import os
import threading
import time
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from fastapi import HTTPException

from api import accounts
from api.account_deletion import delete_account_data
from api.accounts import Member
from scripts import copy_members
from test_every_route_checks_members import main  # noqa: F401

A, B, ME, OWNER = 'user_a', 'user_b', 'user_me', 'user_owner'
YES = lambda: True  # noqa: E731


@pytest.fixture
def connect(monkeypatch):
    dsn = os.getenv('ACCOUNT_DELETION_TEST_DATABASE_URL')
    if not dsn:
        pytest.skip('Set ACCOUNT_DELETION_TEST_DATABASE_URL to a disposable migrated local database')
    import psycopg
    for name in ('ACCOUNTS_SOURCE', 'ADMIN_EDITS', 'OWNER_ADMIN_IDS'):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv('DATABASE_URL', dsn)
    with psycopg.connect(dsn, autocommit=True) as watching:
        assert watching.info.host in ('localhost', '127.0.0.1', '/tmp'), 'Local database only'
        assert 'privacy' in watching.info.dbname, 'Disposable database only'
        tables = ('members', 'member_changes')
        assert [watching.execute(f'SELECT count(*) FROM {table}').fetchone()[0] for table in tables] == [0, 0]

        def open_one():
            return psycopg.connect(dsn)
        open_one.watching = watching
        try:
            yield open_one
        finally:
            for table in tables:
                watching.execute(f'DELETE FROM {table}')


def put(connect, **members):
    for name, fields in members.items():
        connect.watching.execute('INSERT INTO members (member_id, is_admin, banned_at) VALUES (%s, %s, CASE WHEN %s THEN now() END)',
            (f'user_{name}', 'is_admin' in fields, 'banned' in fields))


def now(connect):
    return accounts.read_many([A, B, ME, OWNER])


def history(connect):
    return connect.watching.execute('SELECT changed_by, member_id, field, old_value, new_value FROM member_changes ORDER BY id').fetchall()


def refused(call):
    with pytest.raises(HTTPException) as refusal:
        call()
    return refusal.value.status_code


def test_an_edit_saves_only_what_changes_with_its_history(connect):
    put(connect, a=['is_admin'])
    assert accounts.edit(A, ME, {'friends_family': True, 'given_premium': False, 'is_admin': True}, YES, connect) == ['is_admin', 'friends_family']
    assert now(connect)[ME] == Member(is_admin=True, friends_family=True)
    assert history(connect) == [(A, ME, 'is_admin', False, True), (A, ME, 'friends_family', False, True)]
    assert accounts.edit(A, ME, {'is_admin': True}, YES, connect) == [] and len(history(connect)) == 2
    assert accounts.edit(A, ME, {'banned': True}, YES, connect) == ['banned'] and now(connect)[ME].banned
    assert accounts.edit(A, ME, {'banned': False}, YES, connect) == ['banned'] and not now(connect)[ME].banned


def test_an_edit_that_changes_nothing_or_fails_leaves_no_row(connect, monkeypatch):
    put(connect, a=['is_admin'])
    assert accounts.edit(A, ME, {'banned': False}, YES, connect) == []
    assert refused(lambda: accounts.edit(A, ME, {'banned': True}, lambda: False, connect)) == 404
    real, calls = accounts.write, []

    def second_fails(*args):
        calls.append(args)
        if len(calls) == 2:
            raise OSError('lost')
        real(*args)
    monkeypatch.setattr(accounts, 'write', second_fails)
    with pytest.raises(OSError):
        accounts.edit(A, ME, {'friends_family': True, 'given_premium': True}, YES, connect)
    assert ME not in now(connect) and history(connect) == []


@pytest.mark.parametrize('fields', [[], ['banned'], ['is_admin', 'banned']])
def test_only_an_admin_who_is_not_banned_can_edit(connect, fields):
    put(connect, a=fields)
    assert refused(lambda: accounts.edit(A, ME, {'given_premium': True}, YES, connect)) == 403
    assert refused(lambda: accounts.edit(B, ME, {'given_premium': True}, YES, connect)) == 403
    assert history(connect) == []


def test_the_owner_and_the_last_admin_stay(connect, monkeypatch):
    put(connect, a=['is_admin'], b=['is_admin', 'banned'])
    for change in ({'is_admin': False}, {'banned': True}):
        assert refused(lambda: accounts.edit(A, A, change, YES, connect)) == 409  # B is banned, so A is the last
    monkeypatch.setenv('OWNER_ADMIN_IDS', OWNER)
    for change in ({'is_admin': False}, {'banned': True}):
        put(connect, owner=['is_admin']) if OWNER not in now(connect) else None
        assert refused(lambda: accounts.edit(A, OWNER, change, YES, connect)) == 409
    assert accounts.edit(OWNER, A, {'is_admin': False}, YES, connect) == ['is_admin']  # The owner can still get in


def together(*calls):
    """Run each in its own thread and connection; what each returned, or the status it was refused with."""
    results = [None] * len(calls)

    def run(index):
        try:
            results[index] = calls[index]()
        except HTTPException as refusal:
            results[index] = refusal.status_code
    threads = [threading.Thread(target=run, args=(index,)) for index in range(len(calls))]
    [thread.start() for thread in threads]
    [thread.join(20) for thread in threads]
    assert not any(thread.is_alive() for thread in threads)
    return results


@pytest.mark.parametrize('change', [{'is_admin': False}, {'banned': True}])
def test_two_admins_cannot_remove_each_other_at_once(connect, change):
    field, = change
    for _ in range(8):
        connect.watching.execute('DELETE FROM members')
        put(connect, a=['is_admin'], b=['is_admin'])
        both = threading.Barrier(2)
        meet = lambda: both.wait(10) is not None  # noqa: E731
        results = together(lambda: accounts.edit(A, B, change, meet, connect), lambda: accounts.edit(B, A, change, meet, connect))
        assert sorted(results, key=str) == [403, [field]]
        assert sum(row.is_admin and not row.banned for row in now(connect).values()) == 1


def test_an_admin_removed_a_moment_ago_changes_nothing(connect):
    put(connect, a=['is_admin'], b=['is_admin'])

    def meanwhile():
        accounts.edit(B, A, {'is_admin': False}, YES, connect)
        return True
    assert refused(lambda: accounts.edit(A, ME, {'is_admin': True}, meanwhile, connect)) == 403
    assert ME not in now(connect)


def until_someone_waits(connect):
    for _ in range(200):
        if connect.watching.execute("SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND NOT granted").fetchone()[0]:
            return
        time.sleep(0.02)
    raise AssertionError('Nobody waited')


def test_a_deletion_during_an_edit_waits_and_leaves_nothing(connect):
    put(connect, a=['is_admin'])
    checked = threading.Event()

    def exists():
        checked.set()
        until_someone_waits(connect)
        return True

    def delete():
        assert checked.wait(10)
        return delete_account_data(ME, connect)['members']
    assert together(lambda: accounts.edit(A, ME, {'given_premium': True}, exists, connect), delete) == [['given_premium'], 1]
    assert ME not in now(connect)
    assert history(connect) == [(A, 'deleted-account', 'given_premium', False, True)]


def test_an_edit_during_a_deletion_waits_and_finds_nobody(connect):
    put(connect, a=['is_admin'], me=[])
    gone, results = [], []
    with connect() as deleting:
        accounts.lock_member(deleting, ME)
        deleting.execute('DELETE FROM members WHERE member_id = %s', (ME,))
        edit = threading.Thread(target=lambda: results.extend(
            together(lambda: accounts.edit(A, ME, {'given_premium': True}, lambda: not gone, connect))))
        edit.start()
        until_someone_waits(connect)
        gone.append(True)
    edit.join(20)
    assert results == [404] and ME not in now(connect)


def test_a_check_is_one_read_that_leaves_nothing_open(connect, monkeypatch):
    real, opened = accounts.get_db_connection_with_retry, []

    def count(**options):
        opened.append(real(**options))
        return opened[-1]
    monkeypatch.setattr(accounts, 'get_db_connection_with_retry', count)
    put(connect, a=['banned'])
    assert accounts.read(A).banned and accounts.read(ME) == Member()
    assert [(conn.closed, conn.autocommit) for conn in opened] == [(True, True)] * 2
    with real(options='-c statement_timeout=5000') as plain, accounts._connect() as ours:
        assert ours.execute('SHOW statement_timeout').fetchone() == plain.execute('SHOW statement_timeout').fetchone() == ('5s',)
    monkeypatch.setattr(accounts, 'get_db_connection_with_retry', Mock(side_effect=OSError('gone')))
    assert refused(lambda: accounts.allowed(A)) == 503


# The copy

def person(name, **record):
    return SimpleNamespace(id=f'user_{name}', public_metadata=record)


PEOPLE = [
    person('plain'), SimpleNamespace(id='user_none', public_metadata=None),
    person('owner', role='admin', is_premium=True, premium_source='admin'),
    person('admin', role='admin'), person('student', role='user'),
    person('friend', is_premium=True, is_whitelisted=True, whitelisted=True, subscription_status='active'),
    person('oldfriend', is_premium=True, whitelisted=True), person('newfriend', is_whitelisted=True),
    person('notfriend', is_whitelisted=False, whitelisted=False),
    person('given', is_premium=True, premium_source='admin', updated_by='user_x'),
    person('gifted', is_premium=True, premium_source='admin', subscription_status='active'),
    person('unbanned', updated_by='user_x', is_banned=False),
    person('billed', is_premium=True, subscription_status='active', premium_source='billing', updated_by='user_x'),
    person('banned', is_banned=True, banned_at='2026-10-01T02:03:04'),
]
COPIED = {
    'user_owner': Member(is_admin=True, given_premium=True), 'user_admin': Member(is_admin=True),
    'user_friend': Member(friends_family=True), 'user_oldfriend': Member(friends_family=True),
    'user_newfriend': Member(friends_family=True), 'user_given': Member(given_premium=True),
    'user_gifted': Member(given_premium=True), 'user_banned': Member(banned=True),
}


@pytest.fixture
def move(connect, monkeypatch):
    """`move('--write', '--database', name)` against these people. Ready: edits off and a real owner set."""
    monkeypatch.setenv('ADMIN_EDITS', 'off')
    monkeypatch.setenv('OWNER_ADMIN_IDS', OWNER)
    monkeypatch.setenv('CLERK_SECRET_KEY', 'not-a-key')
    monkeypatch.setenv('DATABASE_URL', os.environ['ACCOUNT_DELETION_TEST_DATABASE_URL'])
    monkeypatch.setattr(copy_members, 'PAGE', 5)
    held = SimpleNamespace(people=list(PEOPLE), lists=0, clerk=Mock(), before_page=lambda: None)

    def page(*, request, **_):
        held.lists += 1
        held.before_page()
        return held.people[request['offset']:request['offset'] + request['limit']]
    held.clerk.users.list.side_effect = page
    held.clerk.users.count.side_effect = lambda **_: SimpleNamespace(total_count=len(held.people))
    monkeypatch.setattr('clerk_backend_api.Clerk', lambda **_: held.clerk)
    name = connect.watching.info.dbname

    def run(*arguments):
        return copy_members.main(list(arguments))
    # One of these people has both Premium from an admin and a plan on record.
    run.held, run.write = held, lambda confirmed='1': run('--write', '--database', name, '--given-with-plan', confirmed)
    return run


def saved(connect):
    return copy_members.in_table(connect.watching.cursor())


def test_the_default_is_a_dry_run_that_prints_counts_only(move, connect, capsys):
    assert move() == 0
    said = capsys.readouterr().out
    assert saved(connect) == {} and 'Dry run: nothing was written.' in said
    counts = {line.split(':')[0].strip(): line.split(':', 1)[1].strip() for line in said.splitlines() if ': ' in line}
    assert counts['Accounts read from Clerk'] == str(len(PEOPLE))
    assert (counts['Admins'], counts['Friends & Family'], counts['Given Premium'], counts['Banned (will be stopped)'],
        counts['Unclear']) == ('2', '3', '3', '1', '0')
    assert (counts['of these, also a plan on record'], counts['Premium, giver unclear']) == ('1', '0')
    assert counts['Owner IDs set'] == '1, real accounts: 1'
    assert connect.watching.info.dbname in counts['Database']
    assert not any(person.id in said for person in PEOPLE)


def test_a_copy_saves_everyone_and_compares_them(move, connect, capsys):
    assert move.write() == 0
    said = capsys.readouterr().out
    assert saved(connect) == COPIED and f'Copied: {len(COPIED)} people changed. Everyone compared: no differences.' in said
    assert not any(person.id in said for person in PEOPLE)
    lines = history(connect)
    assert len(lines) == 9 and {line[0] for line in lines} == {'copy-script'}
    assert str(connect.watching.execute("SELECT banned_at AT TIME ZONE 'UTC' FROM members WHERE member_id = 'user_banned'").fetchone()[0]) == '2026-10-01 02:03:04'
    assert move.write() == 0 and history(connect) == lines  # Again: nothing left to do
    move.held.people = [entry for entry in PEOPLE if entry.id != 'user_given'] + [person('late', role='admin')]
    assert move.write() == 0  # Still before the switch: brought up to date
    left = saved(connect)
    assert left['user_late'].is_admin and left.get('user_given', Member()) == Member()


@pytest.mark.parametrize('arguments,reason', [
    (['--write'], 'To write, add --database'), (['--write', '--database', 'hafagpt'], 'To write, add --database'),
])
def test_writing_needs_the_flag_and_the_printed_name(move, connect, capsys, arguments, reason):
    assert move(*arguments) == 1
    assert reason in capsys.readouterr().out and saved(connect) == {} and move.held.lists == 0
    assert move('--database', connect.watching.info.dbname) == 0 and saved(connect) == {}  # The name alone writes nothing


@pytest.mark.parametrize('setting,value,reason', [
    ('ACCOUNTS_SOURCE', 'ours', 'already "ours"'), ('ADMIN_EDITS', '', 'ADMIN_EDITS is on'),
    ('OWNER_ADMIN_IDS', '', 'at least one owner'), ('OWNER_ADMIN_IDS', 'user_owner,user_nobody', 'at least one owner'),
])
def test_a_copy_that_is_not_ready_writes_nothing(move, connect, monkeypatch, capsys, setting, value, reason):
    monkeypatch.setenv(setting, value)
    assert move.write() == 1
    assert reason in capsys.readouterr().out and saved(connect) == {}


def test_an_unclear_record_or_an_admins_own_edit_stops_the_copy(move, connect, capsys):
    move.held.people.append(person('odd', role='superadmin'))
    assert move.write() == 1 and 'unclear' in capsys.readouterr().out and saved(connect) == {}
    move.held.people.pop()
    put(connect, admin=['is_admin'])
    accounts.edit('user_admin', 'user_plain', {'given_premium': True}, YES, connect)
    before = saved(connect)
    assert move.write() == 1 and 'Admins have made changes' in capsys.readouterr().out and saved(connect) == before


@pytest.mark.parametrize('record', [
    dict(updated_by='user_x', subscription_status='active'),  # Paying, and unbanned by an admin once
    dict(updated_by='user_x'), dict(subscription_status='active', plan_name='Premium'), dict(), dict(premium_source='someone'),
    dict(premium_source='billing'),  # Set by hand in Clerk after a plan ended
])
def test_premium_with_no_clear_giver_is_counted_apart_and_stops_the_copy(move, connect, capsys, record):
    move.held.people.append(person('unclear', is_premium=True, **record))
    assert move() == 0
    said = capsys.readouterr().out
    assert 'Premium, giver unclear:        1' in said and 'Given Premium:                 3' in said
    assert 'Unclear:                       0' in said
    assert move.write() == 1 and "don't say who gave Premium" in capsys.readouterr().out and saved(connect) == {}


def test_a_free_plan_marked_as_premium_has_its_own_line_and_does_not_stop_the_copy(move, connect, capsys):
    marks = dict(is_premium=True, subscription_status='active', plan_name='Free')
    move.held.people.append(person('free', **marks))
    assert move() == 0
    said = capsys.readouterr().out
    assert 'Free plan marked as Premium, not copied: 1' in said and 'Premium, giver unclear:        0' in said
    assert 'Given Premium:                 3' in said
    assert move('--list-to-check') == 0 and 'user_free' not in capsys.readouterr().out
    assert move.write() == 0 and saved(connect) == COPIED
    capsys.readouterr()
    before = history(connect)
    move.held.people.append(person('touched', **marks, updated_by='user_x'))  # An admin's edit: someone has to look
    assert move() == 0 and 'Premium, giver unclear:        1' in capsys.readouterr().out
    assert move.write() == 1 and "don't say who gave Premium" in capsys.readouterr().out and history(connect) == before


def test_given_premium_with_a_plan_on_record_needs_the_exact_number_confirmed(move, connect, capsys):
    name = connect.watching.info.dbname
    assert move('--write', '--database', name) == 1
    assert '1 people have both' in capsys.readouterr().out and saved(connect) == {}
    move.held.people.append(person('second', is_premium=True, premium_source='admin', subscription_status='canceled'))
    for confirmed in ('0', '1', '3'):
        assert move.write(confirmed) == 1 and '2 people have both' in capsys.readouterr().out and saved(connect) == {}
    assert move.write('2') == 0 and saved(connect)['user_second'].given_premium


def test_the_people_someone_has_to_look_at_can_be_listed(move, connect, capsys):
    move.held.people += [person('odd', role='superadmin'), person('hand', is_premium=True, premium_source='billing')]
    assert move('--list-to-check') == 0
    assert capsys.readouterr().out.splitlines()[1:] == [
        'user_gifted Premium from an admin, and a plan on record', 'user_odd unclear', 'user_hand Premium, giver unclear']
    assert saved(connect) == {}


def test_an_owner_is_not_counted_among_those_a_ban_stops(move, connect, capsys):
    move.held.people = [entry for entry in PEOPLE if entry.id != OWNER] + [person('owner', role='admin', is_banned=True)]
    assert move() == 0 and 'Banned (will be stopped):      1' in capsys.readouterr().out


@pytest.mark.parametrize('meanwhile,reason', [
    (lambda people: people.append(person('second', is_premium=True, premium_source='admin', subscription_status='active')), 'have both'),
    (lambda people: people.remove(next(entry for entry in people if entry.id == OWNER)), 'at least one owner'),
    (lambda people: people.append(person('odd', role='superadmin')), 'records are unclear'),
    (lambda people: people.append(person('odd', is_premium=True, updated_by='user_x')), "don't say who gave Premium"),
])
def test_what_stops_a_copy_also_stops_it_after_the_second_reading(move, connect, capsys, meanwhile, reason):
    move.held.people = [entry for entry in PEOPLE if entry.id != OWNER] + [person('owner')]  # Nothing set, so nothing to compare
    pages = len(PEOPLE) // 5 + 1

    def change():
        if move.held.lists == pages + 1:
            meanwhile(move.held.people)
    move.held.before_page = change
    assert move.write() == 1
    assert reason in capsys.readouterr().out and saved(connect) == {} and history(connect) == []


def test_a_difference_after_the_copy_undoes_all_of_it(move, connect, capsys):
    def change():
        if move.held.lists == 4:  # The second reading, after the rows are written
            move.held.people[0] = person('plain', is_banned=True)
    move.held.before_page = change
    assert move.write() == 1
    assert '1 people differ after the copy. All of it was undone.' in capsys.readouterr().out
    assert saved(connect) == {} and history(connect) == []


def test_a_count_that_differs_or_a_clerk_error_stops_the_copy(move, connect, capsys):
    move.held.clerk.users.count.side_effect = lambda **_: SimpleNamespace(total_count=99)
    assert move.write() == 1 and "Clerk's own count is different" in capsys.readouterr().out
    move.held.clerk.users.list.side_effect = OSError('sk_secret user_plain')
    assert move.write() == 1
    said = capsys.readouterr().out
    assert 'nothing was kept: OSError' in said and 'secret' not in said and saved(connect) == {}


def test_after_the_switch_the_edits_since_can_be_listed(move, connect, monkeypatch, capsys):
    assert move.write() == 0
    monkeypatch.setenv('ACCOUNTS_SOURCE', 'ours')
    accounts.edit('user_admin', 'user_plain', {'given_premium': True}, YES, connect)
    accounts.edit(OWNER, 'user_banned', {'banned': False}, YES, connect)
    capsys.readouterr()
    assert move('--list-changes') == 0
    lines = capsys.readouterr().out.splitlines()[1:]
    assert [line.split(maxsplit=2)[2] for line in lines] == ['user_plain given_premium on', 'user_banned banned off']
    assert move.write() == 1  # And no copy can undo them


# The admin page's lists

@pytest.mark.parametrize('source', ['clerk', 'ours'])
def test_the_admin_pages_show_what_decides_now(connect, main, monkeypatch, source):  # noqa: F811
    from fastapi.testclient import TestClient
    from api import paid_plans
    monkeypatch.setenv('DATABASE_URL', os.environ['ACCOUNT_DELETION_TEST_DATABASE_URL'])
    monkeypatch.setenv('ACCOUNTS_SOURCE', source)
    monkeypatch.setenv('OWNER_ADMIN_IDS', OWNER)
    monkeypatch.setattr(paid_plans, '_plans', {})
    monkeypatch.setattr(main, '_decode_clerk_token', lambda token: {'sub': token})
    monkeypatch.setattr(main, 'check_rate_limit', lambda _: True)
    put(connect, a=['is_admin'])
    accounts.edit(A, ME, {'friends_family': True, 'banned': True}, YES, connect)
    records = {A: {'role': 'admin'}, B: {'is_premium': True, 'updated_by': 'x'}, ME: {'is_premium': True, 'subscription_status': 'active'},
        OWNER: {}} | {f'user_{number}': {} for number in range(600)}
    records['user_0'] = {'is_premium': True, 'subscription_status': 'active', 'plan_name': 'Free'}  # Not Premium
    people = [SimpleNamespace(id=name, public_metadata=record, unsafe_metadata={}, email_addresses=[], first_name='Demo',
        last_name=name, image_url=None, created_at=1, last_sign_in_at=None) for name, record in records.items()]
    clerk = Mock()
    clerk.users.get.side_effect = lambda user_id, **_: next(person for person in people if person.id == user_id)
    clerk.users.list.side_effect = lambda request=None, **_: people[(request or {}).get('offset', 0):][:(request or {}).get('limit', 10)]
    clerk.users.count.side_effect = lambda **_: SimpleNamespace(total_count=len(people))
    clerk.users.get_billing_subscription.return_value = SimpleNamespace(subscription_items=[SimpleNamespace(
        status='active', period_end=None, plan=SimpleNamespace(is_default=False, name='Premium'))])
    monkeypatch.setattr(main, 'clerk', clerk)
    client = TestClient(main.app)

    def get(path):
        reply = client.get(path, headers={'Authorization': f'Bearer {A}'})
        assert reply.status_code == 200, reply.json()
        return reply.json()
    first = get('/api/admin/users?page=1&per_page=4')
    assert get('/api/admin/users?page=2&per_page=4')['users'][0]['is_premium'] is False
    assert first['total'] == 604 and get('/api/admin/users?page=61&per_page=10')['users'][0]['user_id'] == 'user_596'  # Past 500
    shown = {person['user_id']: {key: person[key] for key in ('role', 'is_premium', 'is_whitelisted', 'given_premium', 'is_banned', 'is_owner')}
        for person in first['users']}
    nothing = dict(role=None, is_premium=False, is_whitelisted=False, given_premium=False, is_banned=False, is_owner=False)
    assert shown == {
        A: nothing | {'role': 'admin'}, B: nothing | {'is_premium': True, 'given_premium': True},
        ME: nothing | {'is_premium': True, 'is_banned': True}, OWNER: nothing | {'is_owner': True},
    } if source == 'clerk' else shown == {
        A: nothing | {'role': 'admin'}, B: nothing,
        ME: nothing | {'is_premium': True, 'is_whitelisted': True, 'is_banned': True}, OWNER: nothing | {'is_owner': True, 'role': 'admin'},
    }
    clerk.users.get_billing_subscription.assert_not_called()
    one = get(f'/api/admin/users/{B}')
    assert (one['is_premium'], one['plan_name']) == ((True, None) if source == 'clerk' else (True, 'Premium'))
    assert [line['field'] for line in get('/api/admin/member-changes')] == ['banned', 'friends_family']
    stats = get('/api/admin/stats')
    assert (stats['total_users'], stats['premium_users']) == (604, 2 if source == 'clerk' else 1)
    people[-1].created_at = time.time() * 1000  # The newest account is past the first 500
    people[-1].public_metadata = records['user_0']
    today = get('/api/admin/analytics/growth?period=7d')['data'][-1]
    assert (today['new_users'], today['premium_users']) == (1, 0)
