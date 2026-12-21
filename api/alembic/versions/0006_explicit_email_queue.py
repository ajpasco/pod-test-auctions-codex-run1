"""Reserve email jobs for workers that subscribe to the email queue."""

from pathlib import Path

from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None

FETCH_JOB = "FUNCTION procrastinate_fetch_job_v2("
WILDCARD_FILTER = "target_queue_names IS NULL OR jobs.queue_name = ANY( target_queue_names )"
EMAIL_FILTER = (
    "(target_queue_names IS NULL AND jobs.queue_name <> 'email') "
    "OR jobs.queue_name = ANY( target_queue_names )"
)


def install_fetch_job(queue_filter: str) -> None:
    # Preserve the pinned Procrastinate function's ordering, locking and job updates.
    schema = Path(__file__).with_name("procrastinate-3.5.3.sql").read_text()
    _, header, rest = schema.partition(f"CREATE {FETCH_JOB}")
    body, next_function, _ = rest.partition("\nCREATE FUNCTION ")
    if not header or not next_function or body.count(WILDCARD_FILTER) != 1:
        raise RuntimeError("Unexpected Procrastinate 3.5.3 job fetch definition")
    op.execute("SET LOCAL search_path TO lotline_queue")
    op.execute(f"CREATE OR REPLACE {FETCH_JOB}{body.replace(WILDCARD_FILTER, queue_filter)}")
    op.execute("SET LOCAL search_path TO public")


def upgrade() -> None:
    install_fetch_job(EMAIL_FILTER)


def downgrade() -> None:
    install_fetch_job(WILDCARD_FILTER)
