"""Profile pictures

Revision ID: 0012
Revises: 0011
"""
import sqlalchemy as sa
from alembic import op

revision = '0012'
down_revision = '0011'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'user_pictures',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('content_type', sa.String(length=30), nullable=False),
        sa.Column('data', sa.LargeBinary(), nullable=False))
    op.create_index('ix_user_pictures_user_id', 'user_pictures', ['user_id'], unique=True)
    op.add_column('users', sa.Column('picture_id', sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column('users', 'picture_id')
    op.drop_table('user_pictures')
