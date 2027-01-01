"""What we say, and what we write down, when something fails on our side.

The person gets a plain sentence and a short number. The log gets the same number, what
failed, the kind of error and where in our code it happened. Neither gets the error's own
words: those can repeat a database query, a member's ID, or a path on the server.

Messages we wrote for people (a limit reached, nothing found, sign in again, wrong input)
don't come through here. They are raised as they are.
"""
import logging
import secrets
from pathlib import Path

import sentry_sdk
from fastapi import HTTPException
from fastapi.responses import JSONResponse
from sentry_sdk.integrations.logging import ignore_logger

from .models import ErrorResponse

logger = logging.getLogger(__name__)
ignore_logger(__name__)  # Its lines would repeat the report that report() sends.

OUR_SIDE = "Something went wrong on our side. Please try again."
NO_ANSWER = "HåfaGPT had a problem answering. Please try again."
NOT_UPDATED = "Could not update this message. Your saved conversation is unchanged. Please try again."
CODE = Path(__file__).resolve().parents[1]


def error_label(error: BaseException) -> str:
    """The kind of error and the last of our functions it passed through, for a log line."""
    place, step = "", error.__traceback__
    while step is not None:
        file = Path(step.tb_frame.f_code.co_filename)
        if file.is_relative_to(CODE) and "site-packages" not in file.parts:
            place = f" in {file.stem}.{step.tb_frame.f_code.co_name}:{step.tb_lineno}"
        step = step.tb_next
    return type(error).__name__ + place


def report(error: BaseException, what: str) -> str:
    """Log a failure, and return the number that finds it again. `what` names no one."""
    number = f"{secrets.randbelow(10_000):04}-{secrets.randbelow(10_000):04}"
    logger.error("%s: %s, number %s", what, error_label(error), number)
    sentry_sdk.capture_exception(error)  # sentry_config takes the error's words out
    return number


def with_number(message: str, number: str) -> str:
    return f"{message} If it happens again, tell us this number: {number}."


def server_error(error: BaseException, what: str, message: str = OUR_SIDE, status: int = 500) -> HTTPException:
    """The answer to raise, `from None`, when a route fails in a way nobody planned for."""
    return HTTPException(status, with_number(message, report(error, what)))


class PlainServerErrors:
    """Answers anything a route let through, inside CORS, so the site can read the answer.

    Without it the web server prints the whole error, words and all.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        started = finished = False

        async def watched(message):
            nonlocal started, finished
            started = True
            finished = message["type"] == "http.response.body" and not message.get("more_body")
            await send(message)

        try:
            await self.app(scope, receive, watched)
        except Exception as error:
            address = getattr(scope.get("route"), "path", "an unknown address")  # /share/{share_id}, never the ID
            failure = server_error(error, f"{scope['method']} {address}")
            if not started:
                await plain_answer(failure)(scope, receive, send)
            elif not finished:
                raise ReplyCutOff(failure.detail) from None


class ReplyCutOff(Exception):
    """The reply had begun, so the connection has to close for the site to see that it's incomplete."""


def plain_answer(failure: HTTPException) -> JSONResponse:
    """Under both names, because the site reads the reason from `detail` and the admin pages from `error`."""
    return JSONResponse(ErrorResponse(error=failure.detail, detail=failure.detail).model_dump(), failure.status_code)
