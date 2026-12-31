"""One Tutor answer, counted by the server and asked for at most once.

A page may bring its own reservation. When it doesn't (an edit, an older page, a
direct request), the server makes one here, before anything is asked of a model.
"""
from __future__ import annotations

import logging
from typing import Callable

from . import tutor_reservations

logger = logging.getLogger(__name__)
LIMIT_REACHED = 'daily_limit_reached'


class CountedSend:
    def __init__(self, reserve: Callable[..., dict], user_id: str, conversation_id: str | None,
                 pending_id: str | None, *, logical_id: str | None = None, token: str | None = None):
        self._reserve, self._user_id, self._conversation_id = reserve, user_id, conversation_id
        self._logical_id = logical_id or tutor_reservations.counted_id(pending_id)
        self._token = token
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
        claim = tutor_reservations.claim_send(
            self._user_id, self._logical_id, self._token, self._conversation_id)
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
            return
        try:
            tutor_reservations.finish_send(self._user_id, self._logical_id, status,
                provider_started=self._asked, expected_token=self._token)
        except Exception as error:
            # An unknown terminal write never authorizes a retry.
            logger.warning('TUTOR_SEND finish_failed=%s', type(error).__name__)
