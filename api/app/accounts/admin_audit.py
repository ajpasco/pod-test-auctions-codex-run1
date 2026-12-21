from collections.abc import Sequence

from sqlalchemy import RowMapping, String, and_, cast, func, literal, select, tuple_
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncSession

from app.db.domain import admin_actions, invites, listings, ratings, users


async def append_admin_action(
    db: AsyncConnection,
    *,
    admin_id: int,
    action: str,
    target_kind: str,
    target_id: int,
    reason: str,
    outcome: str,
) -> None:
    await db.execute(
        admin_actions.insert().values(
            admin_id=admin_id,
            action=action,
            target_kind=target_kind,
            target_id=target_id,
            reason=reason,
            outcome=outcome,
        )
    )


async def read_admin_actions(
    db: AsyncSession, *, cursor: int | None, newer: bool
) -> tuple[Sequence[RowMapping], bool]:
    page_size = 50
    actor = users.alias("audit_actor")
    account = users.alias("audit_target")
    # Resolve current labels at read time so the audit does not have to retain names or emails.
    scope = (
        admin_actions.outerjoin(actor, actor.c.id == admin_actions.c.admin_id)
        .outerjoin(
            account,
            and_(
                admin_actions.c.target_kind == "account", account.c.id == admin_actions.c.target_id
            ),
        )
        .outerjoin(
            invites,
            and_(admin_actions.c.target_kind == "invite", invites.c.id == admin_actions.c.target_id),
        )
        .outerjoin(
            listings,
            and_(
                admin_actions.c.target_kind == "listing", listings.c.id == admin_actions.c.target_id
            ),
        )
        .outerjoin(
            ratings,
            and_(admin_actions.c.target_kind == "rating", ratings.c.id == admin_actions.c.target_id),
        )
    )
    columns = (admin_actions.c.created_at, admin_actions.c.id)
    statement = select(
        admin_actions,
        actor.c.display_name.label("actor_name"),
        func.coalesce(
            account.c.display_name,
            invites.c.email,
            listings.c.title,
            literal("Order ") + cast(ratings.c.order_id, String),
        ).label("target_label"),
    )
    if cursor is not None:
        anchor = admin_actions.alias("audit_cursor")
        scope = scope.join(anchor, anchor.c.id == cursor)
        key = tuple_(*columns)
        boundary = tuple_(anchor.c.created_at, anchor.c.id)
        statement = statement.where(key > boundary if newer else key < boundary)

    # For Previous, take the nearest newer rows before restoring newest-first display order.
    ordering = [column.asc() if newer else column.desc() for column in columns]
    rows = (
        (await db.execute(statement.select_from(scope).order_by(*ordering).limit(page_size + 1)))
        .mappings()
        .all()
    )
    page = rows[:page_size]
    return page[::-1] if newer else page, len(rows) > page_size
