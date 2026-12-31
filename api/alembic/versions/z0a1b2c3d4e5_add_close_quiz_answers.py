"""Remember which quiz answers were close, so a saved quiz can still show them."""
from alembic import op

revision = 'z0a1b2c3d4e5'
down_revision = 'y9z0a1b2c3d4'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Older answers keep NULL: nobody noted whether they were close. No table rewrite, and no long wait for the lock.
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.execute('ALTER TABLE quiz_answers ADD COLUMN is_close BOOLEAN')


def downgrade() -> None:
    op.drop_column('quiz_answers', 'is_close')
