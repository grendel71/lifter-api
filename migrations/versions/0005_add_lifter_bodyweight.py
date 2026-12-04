"""add bodyweight column to lifters

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-03
"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # server_default backfills existing lifters with 0 (= not set) and is kept
    # so inserts that omit the column also get 0.
    op.add_column(
        "lifters",
        sa.Column("bodyweight", sa.Integer(), nullable=False, server_default="0"),
    )


def downgrade() -> None:
    op.drop_column("lifters", "bodyweight")
