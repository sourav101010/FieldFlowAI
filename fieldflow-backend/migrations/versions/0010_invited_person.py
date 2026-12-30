"""The name and phone number an owner gives when adding a technician

Revision ID: 0010
Revises: 0009
"""
import sqlalchemy as sa
from alembic import op

revision = '0010'
down_revision = '0009'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('invites', sa.Column('full_name', sa.String(length=120), nullable=True))
    op.add_column('invites', sa.Column('phone', sa.String(length=30), nullable=True))


def downgrade() -> None:
    op.drop_column('invites', 'phone')
    op.drop_column('invites', 'full_name')
