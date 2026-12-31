"""Count each member's requests for new flashcards by day."""
from alembic import op

revision = 'w7x8y9z0a1b2'
down_revision = 'v6w7x8y9z0a1'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # A constant default rewrites no rows. Give up rather than hold up the site.
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.execute('ALTER TABLE user_daily_usage ADD COLUMN flashcard_count INTEGER NOT NULL DEFAULT 0')


def downgrade() -> None:
    op.drop_column('user_daily_usage', 'flashcard_count')
