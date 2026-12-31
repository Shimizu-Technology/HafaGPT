"""Focused routes for stable, learner-facing vocabulary records."""

import logging
from collections.abc import Callable

from fastapi import APIRouter, HTTPException

from .dictionary_service import DictionaryService, DictionaryUnavailable, get_dictionary_service


logger = logging.getLogger(__name__)


def _unavailable() -> HTTPException:
    return HTTPException(status_code=503, detail="The dictionary isn't available right now. Please try again.")


def vocabulary_service() -> DictionaryService:
    """The dictionary for a route, or a 503 while its files can't be read."""

    try:
        return get_dictionary_service()
    except DictionaryUnavailable:
        raise _unavailable() from None


def create_vocabulary_records_router(
    *,
    service_factory: Callable[[], DictionaryService] = get_dictionary_service,
) -> APIRouter:
    """Create exact dictionary-record routes with an injectable data service."""

    router = APIRouter(prefix="/api/vocabulary", tags=["Vocabulary"])

    @router.get("/words/{word_id}")
    def get_vocabulary_word_by_id(word_id: str):
        """Get one exact dictionary record by its stable, versioned identity."""

        try:
            result = service_factory().get_word_by_id(word_id)
            if not result:
                raise HTTPException(status_code=404, detail="Dictionary word not found")
            return result
        except HTTPException:
            raise
        except DictionaryUnavailable:
            raise _unavailable() from None
        except Exception as error:
            logger.error("Stable word lookup failed: %s", error)
            raise HTTPException(
                status_code=500,
                detail="Dictionary lookup failed",
            ) from None

    return router
