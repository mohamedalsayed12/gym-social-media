"""Case-insensitive uniqueness for usernames.

Revision ID: b7e2c9a41d08
Revises: f3a8d2c61b45
Create Date: 2026-11-27 18:50:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b7e2c9a41d08"
down_revision: str | Sequence[str] | None = "f3a8d2c61b45"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Keep the oldest account when two usernames differ only by case, and rename the rest
    # so the unique index can be created on a database that already has both.
    op.execute(
        """
        UPDATE users AS newer
        SET username = left(newer.username, 20) || '_' || newer.id::text
        WHERE newer.id <> (
            SELECT min(older.id)
            FROM users AS older
            WHERE lower(older.username) = lower(newer.username)
        )
        """
    )
    op.create_index(
        "uq_users_username_lower",
        "users",
        [sa.text("lower(username)")],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("uq_users_username_lower", table_name="users")
