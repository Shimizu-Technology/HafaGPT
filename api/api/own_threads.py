"""Threads of their own for two kinds of waiting, so that neither can use up the shared ones.

Public pages and the free tutor run in the shared threads. A slow member check, or Clerk
not answering, then keeps only signed-in requests waiting.
"""
from functools import partial
from typing import Any, Callable

import anyio
import anyio.to_thread

# Per server process.
_member_checks = anyio.CapacityLimiter(20)
_clerk_calls = anyio.CapacityLimiter(20)


async def check_member(check: Callable[..., Any], *arguments: Any) -> Any:
    """For the check that every signed-in request passes."""
    return await anyio.to_thread.run_sync(partial(check, *arguments), limiter=_member_checks)


async def ask_clerk(ask: Callable[..., Any], *arguments: Any) -> Any:
    """For questions to Clerk about one person: their plan, or their record."""
    return await anyio.to_thread.run_sync(partial(ask, *arguments), limiter=_clerk_calls)
