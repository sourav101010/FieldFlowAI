"""The place in Bangladesh where a job is

Revision ID: 0009
Revises: 0008
"""
import sqlalchemy as sa
from alembic import op

revision = '0009'
down_revision = '0008'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('jobs', sa.Column('location_id', sa.String(length=60), nullable=True))
    op.create_index(op.f('ix_jobs_location_id'), 'jobs', ['location_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_jobs_location_id'), table_name='jobs')
    op.drop_column('jobs', 'location_id')
