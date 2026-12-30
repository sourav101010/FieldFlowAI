"""A bid no longer names a time; the technician sets it once the customer has accepted

Revision ID: 0011
Revises: 0010
"""
import sqlalchemy as sa
from alembic import op

revision = '0011'
down_revision = '0010'
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table('bids') as batch_op:  # times in older bids stay stored, but nothing reads them
        batch_op.alter_column('proposed_at', existing_type=sa.DateTime(timezone=True), nullable=True)


def downgrade() -> None:
    op.execute("UPDATE bids SET proposed_at = created_at WHERE proposed_at IS NULL")
    with op.batch_alter_table('bids') as batch_op:
        batch_op.alter_column('proposed_at', existing_type=sa.DateTime(timezone=True), nullable=False)
