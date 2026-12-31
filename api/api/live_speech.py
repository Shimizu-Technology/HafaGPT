"""Live speech for signed-in members, within a shared daily allowance."""
from __future__ import annotations

import asyncio
import base64
import logging
import os
from typing import Callable

from fastapi import APIRouter, Form, Header, HTTPException
from fastapi.concurrency import run_in_threadpool

from . import audio_synthesis
from .speech_usage import reserve_speech
from .time_utils import get_guam_date

logger = logging.getLogger(__name__)

MAX_SPEECH_CHARACTERS = 4096
UNAVAILABLE = 'Pronunciation audio is unavailable right now. Please try again shortly.'


def create_live_speech_router(*, verify_user: Callable, allow_request: Callable[[str], bool],
                              pronounce: Callable[[str], str], reserve: Callable = reserve_speech) -> APIRouter:
    router = APIRouter(tags=['Speech'])

    @router.post('/api/tts')
    async def text_to_speech(
        text: str = Form(...),
        voice: str = Form(default='shimmer'),  # Retained for older clients; ElevenLabs selects its configured voice.
        phonetic: bool = Form(default=True),
        provider: str = Form(default='elevenlabs'),
        authorization: str | None = Header(None),
    ) -> dict[str, str]:
        """Generate live ElevenLabs audio; recorded audio stays independent and open to everyone."""
        user_id = await verify_user(authorization)
        if provider != 'elevenlabs':
            raise HTTPException(status_code=422, detail='Choose ElevenLabs for generated speech.')
        if not text.strip():
            raise HTTPException(status_code=422, detail='Enter the text to say.')
        # Refused rather than cut short, so the device's voice can read all of it.
        if len(text) > MAX_SPEECH_CHARACTERS:
            raise HTTPException(status_code=413, detail='This text is too long for live speech.')
        if not allow_request(user_id):
            raise HTTPException(status_code=429, detail='Too many speech requests. Please wait a moment.')
        try:
            model = os.getenv('ELEVENLABS_LIVE_MODEL') or os.getenv('ELEVENLABS_MODEL') or 'eleven_multilingual_v2'
            spoken = pronounce(text) if phonetic and model != 'eleven_v4' else text
            if len(spoken) > MAX_SPEECH_CHARACTERS:
                raise HTTPException(status_code=413, detail='This text is too long for live speech.')
            allowance = await run_in_threadpool(reserve, user_id, len(spoken), today=get_guam_date())
            if allowance == 'member_limit':
                raise HTTPException(status_code=429, detail="You've reached today's live speech limit.")
            if allowance != 'allowed':
                raise HTTPException(status_code=503, detail=UNAVAILABLE)
            audio, _ = await asyncio.to_thread(audio_synthesis.generate_speech, spoken,
                provider='elevenlabs', model=model, timeout=(3.0, 8.0))
            return {'audio': base64.b64encode(audio).decode('utf-8'), 'format': 'mp3'}
        except HTTPException:
            raise
        except Exception as error:
            logger.warning('Live speech unavailable (%s); clients use device speech', type(error).__name__)
            raise HTTPException(status_code=503, detail=UNAVAILABLE) from None

    return router
