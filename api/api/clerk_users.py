"""Everyone who has an account. Clerk lists at most 500 at a time."""
from typing import Any

PAGE = 500


def everyone(clerk: Any) -> list[Any]:
    """Oldest first, so that an account made meanwhile can't shift a page."""
    found: dict[str, Any] = {}
    read = 0
    while True:
        page = clerk.users.list(request={'limit': PAGE, 'offset': read, 'order_by': '+created_at'},
            timeout_ms=15000, retries=None)
        found.update({user.id: user for user in page})
        read += len(page)
        if len(page) < PAGE:
            return list(found.values())
