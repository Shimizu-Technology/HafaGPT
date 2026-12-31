"""The two member tables: what they refuse, and that they come and go without touching anything else."""
import os
import re
from pathlib import Path

import pytest

API = Path(__file__).resolve().parents[1]


def test_the_migration_follows_the_live_one_and_there_is_one_head():
    versions = [path.read_text() for path in (API / 'alembic' / 'versions').glob('*.py')]
    assert any("revision = 'x8y9z0a1b2c3'\ndown_revision = 'w7x8y9z0a1b2'" in text for text in versions)
    own = {re.search(r'''^revision\b[^=]*= ['"](\w+)''', text, re.M).group(1) for text in versions}
    followed = {name for text in versions
        for name in re.findall(r'''['"](\w+)['"]''', re.search(r'^down_revision\b[^=]*= (.*)$', text, re.M).group(1))}
    assert len(own - followed) == 1


@pytest.fixture
def database():
    """ACCOUNT_DELETION_TEST_DATABASE_URL names a disposable local database after `alembic upgrade head`."""
    dsn = os.getenv('ACCOUNT_DELETION_TEST_DATABASE_URL')
    if not dsn:
        pytest.skip('Set ACCOUNT_DELETION_TEST_DATABASE_URL to a disposable migrated local database')
    import psycopg
    connection = psycopg.connect(dsn)
    assert connection.info.host in ('localhost', '127.0.0.1', '/tmp'), 'Local database only'
    assert 'privacy' in connection.info.dbname, 'Disposable database only'
    try:
        yield connection
    finally:
        connection.rollback()
        connection.close()


def change(connection, **given):
    row = {'changed_by': 'user_admin', 'member_id': 'user_1', 'field': 'banned', 'old_value': False, 'new_value': True} | given
    connection.execute(f"INSERT INTO member_changes ({', '.join(row)}) VALUES ({', '.join(['%s'] * len(row))})", list(row.values()))


def test_a_new_row_gives_nothing(database):
    database.execute("INSERT INTO members (member_id) VALUES ('user_1')")
    assert database.execute('SELECT * FROM members').fetchone() == ('user_1', False, False, False, None)


def test_every_change_is_kept_in_order_with_its_time(database):
    for field in ('is_admin', 'friends_family', 'given_premium', 'banned'):
        change(database, field=field)
    found = database.execute('SELECT field, changed_at IS NOT NULL FROM member_changes ORDER BY id').fetchall()
    assert found == [('is_admin', True), ('friends_family', True), ('given_premium', True), ('banned', True)]


@pytest.mark.parametrize('wrong', [
    {'field': 'email'}, {'new_value': False}, {'old_value': None}, {'changed_by': ''}, {'member_id': ''}, {'member_id': None},
])
def test_a_change_that_says_nothing_or_nobody_is_refused(database, wrong):
    from psycopg import errors
    with pytest.raises((errors.CheckViolation, errors.NotNullViolation)):
        change(database, **wrong)


def test_one_row_for_each_member(database):
    from psycopg import errors
    database.execute("INSERT INTO members (member_id) VALUES ('user_1')")
    with pytest.raises(errors.UniqueViolation):
        database.execute("INSERT INTO members (member_id) VALUES ('user_1')")
