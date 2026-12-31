"""Add the shared daily count of live speech characters."""
from alembic import op

revision = 'v6w7x8y9z0a1'
down_revision = 'u5v6w7x8y9z0'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # No text is stored. The key's date-first order also serves the site-wide sum.
    op.execute('''CREATE TABLE speech_daily_usage (
        usage_date DATE NOT NULL,
        user_id TEXT NOT NULL,
        characters INTEGER NOT NULL DEFAULT 0 CHECK (characters >= 0),
        PRIMARY KEY (usage_date, user_id)
    )''')


def downgrade() -> None:
    op.drop_table('speech_daily_usage')
