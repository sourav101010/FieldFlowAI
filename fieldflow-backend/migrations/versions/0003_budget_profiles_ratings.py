"""budget profiles ratings

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-26 15:02:52.065519
"""
from alembic import op
import sqlalchemy as sa


revision = '0003'
down_revision = '0002'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('technician_photos',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('technician_id', sa.Integer(), nullable=False),
    sa.Column('caption', sa.String(length=120), nullable=True),
    sa.Column('content_type', sa.String(length=30), nullable=False),
    sa.Column('data', sa.LargeBinary(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['technician_id'], ['users.id'], ),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_technician_photos_technician_id'), 'technician_photos', ['technician_id'], unique=False)
    op.create_table('technician_profiles',
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('date_of_birth', sa.Date(), nullable=True),
    sa.Column('gender', sa.String(length=10), nullable=True),
    sa.Column('service_area', sa.String(length=200), nullable=True),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ),
    sa.PrimaryKeyConstraint('user_id')
    )
    op.create_table('ratings',
    sa.Column('job_id', sa.Integer(), nullable=False),
    sa.Column('technician_id', sa.Integer(), nullable=False),
    sa.Column('stars', sa.Integer(), nullable=False),
    sa.Column('comment', sa.Text(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['job_id'], ['jobs.id'], ),
    sa.ForeignKeyConstraint(['technician_id'], ['users.id'], ),
    sa.PrimaryKeyConstraint('job_id')
    )
    op.create_index(op.f('ix_ratings_technician_id'), 'ratings', ['technician_id'], unique=False)
    op.add_column('jobs', sa.Column('budget_bdt', sa.Numeric(precision=10, scale=2, asdecimal=False), nullable=True))


def downgrade() -> None:
    op.drop_column('jobs', 'budget_bdt')
    op.drop_index(op.f('ix_ratings_technician_id'), table_name='ratings')
    op.drop_table('ratings')
    op.drop_table('technician_profiles')
    op.drop_index(op.f('ix_technician_photos_technician_id'), table_name='technician_photos')
    op.drop_table('technician_photos')
