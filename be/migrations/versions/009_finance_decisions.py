"""Preserve the actor, time and reason for expense decisions."""

import sqlalchemy as sa
from alembic import op

revision = "009_finance_decisions"
down_revision = "008_merge_hr_role"
branch_labels = None
depends_on = None


def upgrade():
    # Migration 005 also creates fresh tables from model metadata; support both
    # a clean install and an existing revision-008 database without altering rows.
    inspector = sa.inspect(op.get_bind())
    columns = {c["name"] for c in inspector.get_columns("expenses")}
    for column in [
        sa.Column("decidedBy", sa.Integer()),
        sa.Column("decidedAt", sa.DateTime()),
        sa.Column("decisionNote", sa.String(2000)),
    ]:
        if column.name not in columns:
            op.add_column("expenses", column)
    if not any(
        f["constrained_columns"] == ["decidedBy"]
        for f in inspector.get_foreign_keys("expenses")
    ):
        op.create_foreign_key(
            "fk_expense_decided_by",
            "expenses",
            "users",
            ["decidedBy"],
            ["id"],
            ondelete="RESTRICT",
        )
    if "ix_expense_status_created" not in {
        i["name"] for i in inspector.get_indexes("expenses")
    }:
        op.create_index(
            "ix_expense_status_created", "expenses", ["status", "createdAt"]
        )


def downgrade():
    op.drop_index("ix_expense_status_created", "expenses")
    op.drop_column("expenses", "decisionNote")
    op.drop_column("expenses", "decidedAt")
    for constraint in sa.inspect(op.get_bind()).get_foreign_keys("expenses"):
        if constraint["constrained_columns"] == ["decidedBy"]:
            op.drop_constraint(constraint["name"], "expenses", type_="foreignkey")
    op.drop_column("expenses", "decidedBy")
