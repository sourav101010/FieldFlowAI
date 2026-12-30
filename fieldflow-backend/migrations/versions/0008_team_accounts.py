"""Team accounts, whose technicians bid without the owner's approval

Revision ID: 0008
Revises: 0007
"""
import sqlalchemy as sa
from alembic import op

revision = '0008'
down_revision = '0007'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('businesses', sa.Column('is_team', sa.Boolean(), server_default=sa.false(), nullable=False))
    op.execute("UPDATE businesses SET is_team = true WHERE plan = 'team' AND NOT is_solo")


def downgrade() -> None:
    op.drop_column('businesses', 'is_team')
