"""
Sentry Configuration for HåfaGPT

Provides error tracking, performance monitoring, and alerting.

Setup:
1. Create a project at sentry.io (Python -> FastAPI)
2. Copy the DSN from project settings
3. Set SENTRY_DSN environment variable
"""

import os
import logging
import sentry_sdk
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration
from sentry_sdk.integrations.logging import LoggingIntegration
from sentry_sdk.integrations.httpx import HttpxIntegration
from sentry_sdk.utils import Dsn

logger = logging.getLogger(__name__)


def _traces_sample_rate() -> float:
    """Read SENTRY_TRACES_SAMPLE_RATE; a bad value falls back to 0.1, never a startup crash."""
    raw = os.getenv("SENTRY_TRACES_SAMPLE_RATE", "0.1")
    try:
        return min(1.0, max(0.0, float(raw)))
    except ValueError:
        logger.warning("SENTRY_TRACES_SAMPLE_RATE=%r is not a number - using 0.1", raw)
        return 0.1


def init_sentry():
    """
    Initialize Sentry error tracking.
    
    Environment Variables:
        SENTRY_DSN: Your Sentry project DSN (required for Sentry to work)
        SENTRY_ENVIRONMENT: Environment name (production, staging, development)
        SENTRY_TRACES_SAMPLE_RATE: Percentage of transactions to trace (0.0 to 1.0)
    
    Returns:
        bool: True if Sentry was initialized, False otherwise
    """
    dsn = (os.getenv("SENTRY_DSN") or "").strip()

    if not dsn:
        logger.info("SENTRY_DSN not set - Sentry error tracking disabled")
        return False

    try:
        Dsn(dsn)
    except Exception as error:
        # sentry_sdk would raise BadDsn ("Missing public key", ...) from init().
        # Never log the DSN itself.
        logger.warning(
            "SENTRY_DSN is invalid (%s) - Sentry error tracking disabled. "
            "Expected https://<public_key>@<host>/<project_id> from Sentry > "
            "Project Settings > Client Keys (DSN).",
            type(error).__name__,
        )
        return False

    environment = os.getenv("SENTRY_ENVIRONMENT", "production")
    traces_sample_rate = _traces_sample_rate()
    
    try:
        sentry_sdk.init(
            dsn=dsn,
            environment=environment,
            
            # Performance monitoring
            traces_sample_rate=traces_sample_rate,  # 10% of transactions
            
            # Profile sample rate (for performance profiling)
            # Set to 0 to disable profiling
            # profiles_sample_rate=0.1,  # Uncomment if you want profiling
            
            # Only the ones listed here and the SDK's basics. The rest would switch themselves
            # on, and the AI ones can record what was asked.
            auto_enabling_integrations=False,
            integrations=[
                # FastAPI/Starlette integration for request tracking
                FastApiIntegration(
                    transaction_style="endpoint",  # Use endpoint names as transaction names
                ),
                StarletteIntegration(
                    transaction_style="endpoint",
                ),
                
                # ERROR logs become events. Nothing is kept of the logs before them.
                LoggingIntegration(level=None, event_level=logging.ERROR),
                
                # Track outgoing HTTP requests (OpenAI, OpenRouter, etc.)
                HttpxIntegration(),
            ],
            
            # No personal data: not collected here, and cleaned again before sending.
            send_default_pii=False,
            include_local_variables=False,
            include_source_context=False,
            max_request_body_size="never",
            max_breadcrumbs=0,
            before_breadcrumb=lambda crumb, hint: None,
            before_send_transaction=without_personal_data,
            
            # Attach stack traces to log messages
            attach_stacktrace=True,
            
            # Filter out common non-issues
            before_send=filter_events,
            
            # Release version (helps track when issues were introduced)
            release=os.getenv("RENDER_GIT_COMMIT", "local"),
        )
        
        logger.info(f"✅ Sentry initialized: environment={environment}, traces={traces_sample_rate}")
        return True
        
    except Exception as e:
        logger.warning("Sentry initialization failed (%s) - Sentry error tracking disabled", type(e).__name__)
        return False


# What an event may hold. Anything else is dropped, including what a later SDK version adds.
EVENT_FIELDS = ("event_id", "type", "timestamp", "start_timestamp", "platform", "level", "logger",
    "environment", "release", "sdk", "fingerprint")
TRACE_FIELDS = ("trace_id", "span_id", "parent_span_id", "op", "status", "origin", "start_timestamp", "timestamp")
FRAME_FIELDS = ("filename", "abs_path", "function", "module", "lineno", "colno", "in_app")


def _only(value, fields):
    return {key: value[key] for key in fields if value.get(key) is not None}


def _place(stacktrace):
    return {"frames": [_only(frame, FRAME_FIELDS) for frame in (stacktrace or {}).get("frames") or []]}


def without_personal_data(event, hint):
    """Keep the kind of error, where it happened and the route. Drop who, what they sent and every message text."""
    kept = _only(event, EVENT_FIELDS)
    contexts = event.get("contexts") or {}
    if contexts.get("trace"):
        kept["contexts"] = {"trace": _only(contexts["trace"], TRACE_FIELDS)}

    # The route's own name, never the address that was asked for: that can hold an ID.
    if (event.get("transaction_info") or {}).get("source") in ("component", "route", "task"):
        kept["transaction"] = event.get("transaction")
        kept["transaction_info"] = event["transaction_info"]
    method = (event.get("request") or {}).get("method")
    if method:
        kept["request"] = {"method": method}

    errors = (event.get("exception") or {}).get("values") or []
    if errors:
        kept["exception"] = {"values": [{
            **_only(error, ("type", "module")),
            "mechanism": _only(error.get("mechanism") or {}, ("type", "handled")),
            "stacktrace": _place(error.get("stacktrace")),
        } for error in errors]}
    threads = (event.get("threads") or {}).get("values") or []
    if threads:
        kept["threads"] = {"values": [{"stacktrace": _place(thread.get("stacktrace"))} for thread in threads]}
    if event.get("spans"):
        kept["spans"] = [_only(span, TRACE_FIELDS) for span in event["spans"]]

    record = hint.get("log_record")
    if record is not None:
        # Log texts are often already filled in, so say where it was logged instead.
        kept["message"] = f"{record.name}:{record.funcName}:{record.lineno}"

    # provider_errors.py builds these itself, from a provider's name and an error code.
    alert = (event.get("tags") or {}).get("provider_alert")
    if alert:
        kept["tags"] = {"provider_alert": alert}
        kept["message"] = event.get("message")
        kept.setdefault("contexts", {})["provider_alert"] = contexts.get("provider_alert")
    return kept


def filter_events(event, hint):
    """
    Filter out events we don't want to send to Sentry, and clean the rest.
    
    This reduces noise and saves quota.
    """
    # Get the exception info if available
    if "exc_info" in hint:
        exc_type, exc_value, tb = hint["exc_info"]
        error_message = str(exc_value).lower() if exc_value else ""
        
        # Filter out common non-issues
        ignored_patterns = [
            "connection reset by peer",  # Normal client disconnects
            "broken pipe",  # Normal client disconnects
            "client disconnected",  # SSE client disconnected
            "cancellation",  # User cancelled request
            "cancelled by user",  # User cancelled request
        ]
        
        for pattern in ignored_patterns:
            if pattern in error_message:
                return None  # Don't send this event
    
    return without_personal_data(event, hint)
