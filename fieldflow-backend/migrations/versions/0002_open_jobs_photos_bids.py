"""open jobs photos bids

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-26 14:33:00.596863
"""
from alembic import op
import sqlalchemy as sa


revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('bids',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('job_id', sa.Integer(), nullable=False),
    sa.Column('technician_id', sa.Integer(), nullable=False),
    sa.Column('price_bdt', sa.Numeric(precision=10, scale=2, asdecimal=False), nullable=False),
    sa.Column('proposed_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('message', sa.Text(), nullable=True),
    sa.Column('status', sa.Enum('pending', 'accepted', 'rejected', name='bidstatus'), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['job_id'], ['jobs.id'], ),
    sa.ForeignKeyConstraint(['technician_id'], ['users.id'], ),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('job_id', 'technician_id', name='uq_bids_job_technician')
    )
    op.create_index(op.f('ix_bids_job_id'), 'bids', ['job_id'], unique=False)
    op.create_index(op.f('ix_bids_technician_id'), 'bids', ['technician_id'], unique=False)
    op.create_table('job_ignores',
    sa.Column('job_id', sa.Integer(), nullable=False),
    sa.Column('technician_id', sa.Integer(), nullable=False),
    sa.ForeignKeyConstraint(['job_id'], ['jobs.id'], ),
    sa.ForeignKeyConstraint(['technician_id'], ['users.id'], ),
    sa.PrimaryKeyConstraint('job_id', 'technician_id')
    )
    op.create_table('job_photos',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('job_id', sa.Integer(), nullable=False),
    sa.Column('content_type', sa.String(length=30), nullable=False),
    sa.Column('data', sa.LargeBinary(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['job_id'], ['jobs.id'], ),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_job_photos_job_id'), 'job_photos', ['job_id'], unique=False)
    # Existing jobs are kept: they get category 'other' and keep their business.
    with op.batch_alter_table('jobs', schema=None) as batch_op:
        batch_op.add_column(sa.Column('category', sa.String(length=20), server_default='other', nullable=False))
        batch_op.add_column(sa.Column('scheduled_at', sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column('agreed_price_bdt', sa.Numeric(precision=10, scale=2, asdecimal=False), nullable=True))
        batch_op.add_column(sa.Column('customer_note', sa.Text(), nullable=True))
        batch_op.alter_column('business_id', existing_type=sa.INTEGER(), nullable=True)


def downgrade() -> None:
    # Fails, changing nothing, while open jobs without a business exist: version 0001 has no place for them.
    with op.batch_alter_table('jobs', schema=None) as batch_op:
        batch_op.alter_column('business_id', existing_type=sa.INTEGER(), nullable=False)
        batch_op.drop_column('customer_note')
        batch_op.drop_column('agreed_price_bdt')
        batch_op.drop_column('scheduled_at')
        batch_op.drop_column('category')
    op.drop_index(op.f('ix_job_photos_job_id'), table_name='job_photos')
    op.drop_table('job_photos')
    op.drop_table('job_ignores')
    op.drop_index(op.f('ix_bids_technician_id'), table_name='bids')
    op.drop_index(op.f('ix_bids_job_id'), table_name='bids')
    op.drop_table('bids')
    sa.Enum(name='bidstatus').drop(op.get_bind(), checkfirst=True)  # PostgreSQL keeps enum types otherwise
