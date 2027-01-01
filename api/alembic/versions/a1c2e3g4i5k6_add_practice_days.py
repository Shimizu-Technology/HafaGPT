"""Remember the days on which a member rated a card or saved a lesson step.

To go back without losing days, leave the table and this file in place, and the table's name in
`account_deletion.OWNED`. The code from before never looks at the table. Downgrading deletes the days.
"""
from alembic import op

revision = 'a1c2e3g4i5k6'
down_revision = 'z0a1b2c3d4e5'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # A new table only: nothing that exists is changed, read or locked. One row for a day, whatever was done.
    op.execute('''CREATE TABLE practice_days (
        user_id TEXT NOT NULL CHECK (user_id <> ''),
        day DATE NOT NULL,
        PRIMARY KEY (user_id, day)
    )''')


def downgrade() -> None:
    op.drop_table('practice_days')
