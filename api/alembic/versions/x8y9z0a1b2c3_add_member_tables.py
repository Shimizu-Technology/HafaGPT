"""Add what an admin has set for a member, and the history of those changes."""
from alembic import op

revision = 'x8y9z0a1b2c3'
down_revision = 'w7x8y9z0a1b2'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Only for someone with something set: no row means an ordinary member.
    op.execute('''CREATE TABLE members (
        member_id TEXT PRIMARY KEY CHECK (member_id <> ''),
        is_admin BOOLEAN NOT NULL DEFAULT false,
        friends_family BOOLEAN NOT NULL DEFAULT false,
        given_premium BOOLEAN NOT NULL DEFAULT false,
        banned_at TIMESTAMPTZ
    )''')
    # No foreign key: the history stays, without the IDs, after an account is deleted.
    op.execute('''CREATE TABLE member_changes (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        changed_by TEXT NOT NULL CHECK (changed_by <> ''),
        member_id TEXT NOT NULL CHECK (member_id <> ''),
        field TEXT NOT NULL CHECK (field IN ('is_admin', 'friends_family', 'given_premium', 'banned')),
        old_value BOOLEAN NOT NULL,
        new_value BOOLEAN NOT NULL,
        CHECK (old_value <> new_value)
    )''')


def downgrade() -> None:
    op.drop_table('member_changes')
    op.drop_table('members')
