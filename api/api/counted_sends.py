"""One Tutor answer, counted by the server and asked for at most once.

A page may bring its own reservation. When it doesn't (an edit, an older page, a
direct request), the server makes one here, before anything is asked of a model.
"""
from __future__ import annotations

import logging
import threading
from typing import Callable

from fastapi.responses import StreamingResponse
from starlette.concurrency import run_in_threadpool

from . import tutor_reservations
from .time_utils import get_guam_date

logger = logging.getLogger(__name__)
LIMIT_REACHED = 'daily_limit_reached'


def give_back_unused(user_id: str) -> None:
    """A page counts an edit before it sends it. Refused before a model is asked, it costs nothing."""
    try:
        tutor_reservations.release_prepaid(user_id, today=get_guam_date())
    except Exception as error:
        logger.warning('TUTOR_SEND give_back_failed=%s', type(error).__name__)


class AnswerStream(StreamingResponse):
    """A reply whose reader can leave before anything is generated, which also costs nothing."""

    def __init__(self, user_id: str, generating: threading.Event, *args, **options):
        super().__init__(*args, **options)
        self._user_id, self._generating = user_id, generating

    async def __call__(self, scope, receive, send) -> None:
        try:
            await super().__call__(scope, receive, send)
        finally:
            if not self._generating.is_set():
                await run_in_threadpool(give_back_unused, self._user_id)


class CountedSend:
    def __init__(self, reserve: Callable[..., dict], user_id: str, conversation_id: str | None,
                 pending_id: str | None, *, logical_id: str | None = None, token: str | None = None):
        self._reserve, self._user_id, self._conversation_id = reserve, user_id, conversation_id
        self._logical_id = logical_id or tutor_reservations.counted_id(pending_id)
        self._token = token
        self._may_be_unused = token is None  # A count the page made first, which this send may not take
        self._tracked_id = pending_id
        self.started = False
        self._asked = False

    def begin(self) -> dict | None:
        """Count and claim this answer. An event to send instead means: don't ask a model."""
        if self._token is None:
            approval = self._reserve(self._user_id, 'chat', self._logical_id, use_prepaid=True)
            if not approval['success'] and approval['status'] == 'retryable':
                return {'type': 'error', 'code': LIMIT_REACHED, 'retryable': False,
                    'content': f"You've used your {approval['limit']} free messages for today. "
                               "You get more at midnight, Guam time."}
            self._token = approval['dispatch_token'] or ''
        try:
            claim = tutor_reservations.claim_send(
                self._user_id, self._logical_id, self._token, self._conversation_id)
        except Exception:
            # Nothing will be asked for this count. One that was claimed after all stays as it is.
            self._may_be_unused = False  # Any other count belongs to another send
            tutor_reservations.reconcile_send(self._user_id, self._logical_id,
                today=get_guam_date(), expected_token=self._token)
            raise
        if not claim['claimed']:
            return {'type': 'error', 'code': 'send_already_started', 'status': claim['status'],
                'conversation_id': claim['conversation_id'],
                'content': 'Checking your earlier send. Please wait a moment.'}
        self.started = True
        return None

    def model_asked(self) -> None:
        self._asked = True

    def finish(self, status: str) -> None:
        """An answer that ended before a model was asked isn't charged."""
        if not self.started:
            if self._may_be_unused:
                give_back_unused(self._user_id)
            return
        try:
            tutor_reservations.finish_send(self._user_id, self._logical_id, status,
                provider_started=self._asked, expected_token=self._token, tracked_id=self._tracked_id)
        except Exception as error:
            # An unknown terminal write never authorizes a retry.
            logger.warning('TUTOR_SEND finish_failed=%s', type(error).__name__)
