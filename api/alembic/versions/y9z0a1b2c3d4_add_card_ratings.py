"""Remember each flashcard rating by the ID its page gave it, so sending it again doesn't count twice."""
from alembic import op

revision = 'y9z0a1b2c3d4'
down_revision = 'x8y9z0a1b2c3'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # A new table only: nothing that exists is changed, read or locked. `answer` is what the first request was told.
    op.execute('''CREATE TABLE card_ratings (
        user_id TEXT NOT NULL CHECK (user_id <> ''),
        rating_id UUID NOT NULL,
        card_id TEXT NOT NULL,
        answer JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, rating_id)
    )''')


def downgrade() -> None:
    op.drop_table('card_ratings')
