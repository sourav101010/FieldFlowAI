"""subscriptions, independent technicians, owner approval of bids

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-26 17:10:00

Existing businesses get a paid plan for 30 days, so nothing they could do before stops working on update day.
"""
from datetime import datetime, timedelta, timezone

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None


def upgrade() -> None:
    plan_type = postgresql.ENUM('free', 'solo', 'team', 'business', name='plan', create_type=False)

    op.add_column('businesses', sa.Column('plan_expires_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('businesses', sa.Column('is_solo', sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column('users', sa.Column('solo_business_id', sa.Integer(), nullable=True))
    op.create_foreign_key('users_solo_business_id_fkey', 'users', 'businesses', ['solo_business_id'], ['id'])

    # "free" and "solo" companies move to Team; every company plan now runs for one month at a time.
    op.execute("UPDATE businesses SET plan = 'team' WHERE plan IN ('free', 'solo')")
    op.execute(sa.text("UPDATE businesses SET plan_expires_at = :until").bindparams(
        sa.bindparam('until', datetime.now(timezone.utc) + timedelta(days=30), sa.DateTime(timezone=True))))

    op.create_table('plan_requests',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('business_id', sa.Integer(), nullable=False),
    sa.Column('plan', plan_type, nullable=False),
    sa.Column('price_bdt', sa.Integer(), nullable=False),
    sa.Column('status', sa.String(length=20), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('decided_at', sa.DateTime(timezone=True), nullable=True),
    sa.ForeignKeyConstraint(['business_id'], ['businesses.id'], ),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_plan_requests_business_id'), 'plan_requests', ['business_id'], unique=False)

    # Bids already made were visible to customers, so they stay official.
    op.alter_column('bids', 'status', type_=sa.String(length=20), postgresql_using='status::text')
    op.execute('DROP TYPE bidstatus')
    op.add_column('bids', sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('bids', sa.Column('business_id', sa.Integer(), nullable=True))
    op.execute('UPDATE bids SET submitted_at = created_at, business_id = users.business_id '
               'FROM users WHERE users.id = bids.technician_id')
    op.alter_column('bids', 'business_id', nullable=False)
    op.create_foreign_key('bids_business_id_fkey', 'bids', 'businesses', ['business_id'], ['id'])
    op.create_index(op.f('ix_bids_business_id'), 'bids', ['business_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_bids_business_id'), table_name='bids')
    op.drop_constraint('bids_business_id_fkey', 'bids', type_='foreignkey')
    op.drop_column('bids', 'business_id')
    op.drop_column('bids', 'submitted_at')
    op.execute("UPDATE bids SET status = 'rejected' WHERE status IN ('awaiting_approval', 'not_approved')")
    op.execute("CREATE TYPE bidstatus AS ENUM ('pending', 'accepted', 'rejected')")
    op.execute('ALTER TABLE bids ALTER COLUMN status TYPE bidstatus USING status::bidstatus')
    op.drop_index(op.f('ix_plan_requests_business_id'), table_name='plan_requests')
    op.drop_table('plan_requests')
    op.drop_constraint('users_solo_business_id_fkey', 'users', type_='foreignkey')
    op.drop_column('users', 'solo_business_id')
    op.drop_column('businesses', 'is_solo')
    op.drop_column('businesses', 'plan_expires_at')
