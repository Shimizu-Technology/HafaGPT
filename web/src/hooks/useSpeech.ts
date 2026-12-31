import { useState, useCallback, useEffect, useRef } from 'react';
import { canUseLiveSpeech, liveSpeechToken } from '../lib/liveSpeech';
import { speechPlaybackCoordinator } from '../lib/speechPlaybackCoordinator';

// Global audio cache - persists across component instances
const audioCache = new Map<string, string>(); // text -> audioUrl
const preloadingPromises = new Map<string, Promise<boolean>>(); // text -> preload promise
const AUDIO_LOAD_TIMEOUT_MS = 8000;
const TTS_REQUEST_TIMEOUT_MS = 15000;
const playbackStillCurrent = () => true;

/** A tenth of a second of silence, to start a player with. Safari doesn't play a much shorter one. */
const silence = () => {
  const bytes = new Uint8Array(844); // An 8 kHz mono WAV with 800 quiet samples
  bytes.set([82, 73, 70, 70, 68, 3, 0, 0, 87, 65, 86, 69, 102, 109, 116, 32, 16, 0, 0, 0, 1, 0, 1, 0, 64, 31, 0, 0, 64, 31, 0, 0, 1, 0, 8, 0, 100, 97, 116, 97, 32, 3, 0, 0]);
  bytes.fill(128, 44);
  return URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
};

/** The opened player is used again and again, so nothing that waited for its last sound may still hear from it. */
const forgetLastSound = (player: HTMLAudioElement) => {
  player.onloadeddata = player.oncanplaythrough = player.onended = player.onerror = null;
  player.onstalled = player.onabort = player.onemptied = null;
};

/** For a visitor, the device voice reads English with an English voice, and Chamorro with the nearest it has. */
const looksEnglish = (text: string) => /\b(?:what|does|the|is|means?|how|you|say|type|goodbye|hello|thanks?|good|are|your|where|from|word|yes|please|used|to)\b/i.test(text);

export type SpeechPlaybackSource = 'recording' | 'generated' | 'device';

// Pre-generated audio manifest (loaded from S3)
// Maps Chamorro text to filename
const STATIC_AUDIO_BASE_URL = 'https://hafagpt.s3.ap-southeast-2.amazonaws.com/audio/';
let staticAudioManifest: Record<string, { file: string; url?: string; human: boolean }> | null = null;
let manifestLoadedAt = 0;
let manifestLoading: Promise<void> | null = null;

/** Refresh approved publication pointers; bundled baseline preserves offline audio. */
async function loadStaticAudioManifest(): Promise<void> {
  if (Date.now() - manifestLoadedAt < 60000) return;
  if (manifestLoading) return manifestLoading;
  manifestLoading = (async () => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/audio/manifest`, { signal: controller.signal, cache: 'no-cache' });
      if (!response.ok) throw new Error('Audio library unavailable');
      applyManifest(await response.json());
    } catch {
      // Keep a previous authoritative manifest on transient failures. At first
      // load use the synchronized baseline, without claiming native review.
      if (!staticAudioManifest) {
        try {
          const fallbackController = new AbortController();
          const fallbackTimeout = window.setTimeout(() => fallbackController.abort(), 3000);
          try {
            const fallback = await fetch('/audio_manifest.json', { signal: fallbackController.signal });
            if (fallback.ok) applyManifest(await fallback.json());
          } finally { clearTimeout(fallbackTimeout); }
        } catch { /* Device/generated fallback remains available. */ }
      }
      // Retry on the next interaction after a short cooldown.
      manifestLoadedAt = Date.now() - 50000;
    } finally { clearTimeout(timeout); manifestLoading = null; }
  })();
  return manifestLoading;
}

function applyManifest(manifest: { words?: Record<string, { file: string; url?: string; audio_origin?: string }> }) {
  const next: NonNullable<typeof staticAudioManifest> = {};
  for (const [text, entry] of Object.entries(manifest.words || {})) {
    if (!entry.file) continue;
    // Only who made the sound. An approval in the library is not a fluent speaker's check, so it is never shown as one.
    const human = entry.audio_origin === 'human_recording';
    next[text] = { file: entry.file, url: entry.url, human };
    next[text.toLowerCase()] = { file: entry.file, url: entry.url, human };
  }
  staticAudioManifest = next;
  manifestLoadedAt = Date.now();
  manifestLoadTime = Date.now();
}

/**
 * Get the static audio URL for a word if available
 * Includes cache-busting parameter based on manifest load time
 */
let manifestLoadTime = Date.now();

/** Exact text first, then lowercase, then the same words recorded with an exclamation mark. */
function findRecording(text: string) {
  return staticAudioManifest?.[text] || staticAudioManifest?.[text.toLowerCase()] || staticAudioManifest?.[`${text.toLowerCase()}!`];
}

function getStaticAudioUrl(text: string): string | null {
  if (!staticAudioManifest) return null;
  
  const entry = findRecording(text);
  const filename = entry?.file;
  if (filename) {
    // Add cache-buster to ensure we get the latest audio after regeneration
    const url = new URL(entry.url || `${STATIC_AUDIO_BASE_URL}${filename}`);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!entry.url) url.searchParams.set('v', String(manifestLoadTime));
    return url.toString();
  }
  return null;
}

/**
 * Hook for text-to-speech functionality with automatic fallback
 * 
 * Strategy:
 * 1. Check cache for preloaded audio (instant!)
 * 2. Try live ElevenLabs audio if not cached and a member is signed in
 * 3. Otherwise (signed out, no internet, API error, daily limit), fallback to Browser TTS
 * 
 * Uses Spanish (es-ES) for browser TTS as closest approximation for Chamorro
 */
export function useSpeech() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [isPreloading, setIsPreloading] = useState(false);
  const [playbackSource, setPlaybackSource] = useState<SpeechPlaybackSource | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const transientAudioUrlRef = useRef<string | null>(null);
  const playbackOwnerRef = useRef(Symbol('speech-playback'));
  const openedRef = useRef<HTMLAudioElement | null>(null);

  /**
   * Call this in a tap when a word will play a little later, without another tap. An iPhone lets a player
   * go on by itself only if that same player was started by a tap, so all later sounds use this one.
   */
  const openPlayer = useCallback(() => {
    if (openedRef.current) return;
    const url = silence();
    const player = new Audio(url);
    openedRef.current = player;
    void player.play().catch(() => undefined).finally(() => URL.revokeObjectURL(url));
  }, []);

  const playerFor = useCallback((url: string) => {
    const player = openedRef.current;
    if (!player) return new Audio(url);
    forgetLastSound(player);
    player.src = url;
    return player;
  }, []);

  const stopCurrentAudio = useCallback(() => {
    if (!audioRef.current) return;

    forgetLastSound(audioRef.current);
    audioRef.current.pause();
    audioRef.current.removeAttribute('src');
    audioRef.current.load();
    audioRef.current = null;

    if (transientAudioUrlRef.current) {
      URL.revokeObjectURL(transientAudioUrlRef.current);
      transientAudioUrlRef.current = null;
    }
  }, []);

  const stopForHandoff = useCallback(() => {
    if (!speechPlaybackCoordinator.ownsPlayback(playbackOwnerRef.current)) return;
    stopCurrentAudio();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setPlaybackSource(null);
    speechPlaybackCoordinator.invalidate(playbackOwnerRef.current);
  }, [stopCurrentAudio]);

  const claimPlayback = useCallback(() => {
    return speechPlaybackCoordinator.claim(playbackOwnerRef.current, stopForHandoff);
  }, [stopForHandoff]);

  const fetchWithTimeout = useCallback(async (url: string, init: RequestInit = {}) => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), TTS_REQUEST_TIMEOUT_MS);

    try {
      return await fetch(url, {
        ...init,
        signal: controller.signal,
      });
    } finally {
      window.clearTimeout(timeoutId);
    }
  }, []);

  const waitForAudioReady = useCallback((audio: HTMLAudioElement, label: string) => {
    return new Promise<void>((resolve, reject) => {
      let settled = false;

      const onReady = () => finish();
      const cleanup = () => {
        window.clearTimeout(timeoutId);
        if (audio.onloadeddata !== onReady) return; // The opened player is loading a later sound by now
        audio.oncanplaythrough = null;
        audio.onloadeddata = null;
        audio.onerror = null;
        audio.onstalled = null;
        audio.onabort = null;
        audio.onemptied = null;
      };

      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        cleanup();

        if (error) {
          reject(error);
          return;
        }

        resolve();
      };

      const timeoutId = window.setTimeout(() => {
        finish(new Error(`${label} timed out while loading`));
      }, AUDIO_LOAD_TIMEOUT_MS);

      audio.oncanplaythrough = onReady;
      audio.onloadeddata = onReady;
      audio.onerror = () => {
        // The opened player can also report its last sound late, when that one was cut off. Then it has no error of its own.
        if (audio === openedRef.current && !audio.error) return;
        finish(new Error(`${label} failed to load`));
      };
      // `stalled` can be transient on mobile/slow networks, so let the timeout handle real hangs.
      audio.onstalled = () => console.debug(`${label} stalled while loading`);
      // The opened player reports the end of its last sound here, and that isn't this one.
      if (audio !== openedRef.current) audio.onabort = () => finish(new Error(`${label} was aborted before playback`));
      audio.onemptied = () => console.debug(`${label} emptied while loading`);

      audio.load();
    });
  }, []);

  // Check if Speech Synthesis is supported (for fallback)
  // Also load static audio manifest on first use
  useEffect(() => {
    if (!('speechSynthesis' in window)) {
      setIsSupported(false);
      console.warn('Speech Synthesis not supported in this browser');
    }
    // Load static audio manifest in background
    loadStaticAudioManifest();
  }, []);

  useEffect(() => {
    return () => {
      stopForHandoff();
    };
  }, [stopForHandoff]);

  /**
   * Convert base64 audio to playable Blob
   */
  const base64ToBlob = (base64: string, mimeType: string): Blob => {
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    return new Blob([byteArray], { type: mimeType });
  };

  /**
   * Speak using live ElevenLabs TTS (requires internet)
   * 
   * @param voice - Legacy form field; the server uses its configured ElevenLabs voice.
   */
  const speakGenerated = useCallback(async (
    text: string,
    voice: string = 'shimmer',
    isCurrent: () => boolean = playbackStillCurrent,
  ): Promise<boolean> => {
    let audioUrl: string | null = null;
    const token = audioCache.has(text) ? null : await liveSpeechToken();
    if (!isCurrent()) return false;
    if (!token && !audioCache.has(text)) return false;

    try {
      // Stop any currently playing audio first
      if (audioRef.current) {
        console.log('🛑 Stopping previous audio');
        stopCurrentAudio();
      }
      
      setIsSpeaking(true);
      setPlaybackSource('generated');
      
      // Check cache FIRST before making API call
      const cachedUrl = audioCache.get(text);
      if (cachedUrl) {
        console.log(`⚡ Playing from cache: "${text}"`);
        const audio = playerFor(cachedUrl);
        audioRef.current = audio;
        
        audio.onended = () => {
          if (!isCurrent()) return;
          console.log('✅ Cache playback finished');
          setIsSpeaking(false);
          audioRef.current = null;
        };
        
        if (!isCurrent()) return false;
        await audio.play();
        return true;
      }
      
      console.log(`🔊 TTS request for: "${text}" (${text.length} chars)`);
      
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
      
      const response = await fetchWithTimeout(`${API_URL}/api/tts`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ text, voice })
      });

      if (!isCurrent()) return false;
      
      if (!response.ok) {
        throw new Error(`TTS API failed: ${response.status}`);
      }
      
      const data = await response.json();
      if (!isCurrent()) return false;
      
      const audioBlob = base64ToBlob(data.audio, 'audio/mpeg');
      audioUrl = URL.createObjectURL(audioBlob);
      transientAudioUrlRef.current = audioUrl;
      
      console.log(`📦 Audio received: ${audioBlob.size} bytes`);
      
      const audio = playerFor(audioUrl);
      audio.preload = 'auto';
      audioRef.current = audio;
      
      await waitForAudioReady(audio, 'Generated audio');
      if (!isCurrent()) {
        if (audio !== openedRef.current) audio.pause(); // The opened player may be on the next word by now
        return false;
      }
      console.log(`⏱️ Audio ready: ${audio.duration.toFixed(2)}s`);
      
      // Validate audio duration before caching
      // Minimum expected: 0.3s base + 0.04s per character
      const minExpectedDuration = Math.max(0.3, text.length * 0.04);
      
      if (audio.duration >= minExpectedDuration) {
        // Audio seems complete - cache it for consistent playback
        audioCache.set(text, audioUrl);
        console.log(`💾 Cached audio for: "${text}" (${audio.duration.toFixed(2)}s >= ${minExpectedDuration.toFixed(2)}s min)`);
        transientAudioUrlRef.current = null;
        audioUrl = null;
      } else {
        // Audio seems truncated - don't cache, let user try again
        console.warn(`⚠️ Audio too short (${audio.duration.toFixed(2)}s < ${minExpectedDuration.toFixed(2)}s), not caching`);
      }
      
      audio.onended = () => {
        if (!isCurrent()) return;
        console.log('✅ Generated TTS playback finished');
        setIsSpeaking(false);
        audioRef.current = null;
        if (audioUrl) {
          URL.revokeObjectURL(audioUrl);
          if (transientAudioUrlRef.current === audioUrl) {
            transientAudioUrlRef.current = null;
          }
          audioUrl = null;
        }
      };
      
      audio.currentTime = 0;
      if (!isCurrent()) return false;
      await audio.play();
      console.log('✅ Generated TTS playing');
      
      return true;
      
    } catch (error) {
      if (!isCurrent()) return false;
      console.warn('⚠️ Generated TTS failed:', error);
      setIsSpeaking(false);
      stopCurrentAudio();

      return false;
    }
  }, [fetchWithTimeout, playerFor, stopCurrentAudio, waitForAudioReady]);

  /**
   * Speak using Browser TTS (free, works offline)
   */
  const speakBrowser = useCallback((text: string, isCurrent: () => boolean = playbackStillCurrent) => {
    if (!isCurrent()) return;
    if (!isSupported) {
      console.warn('Browser TTS not supported');
      setSpeechError('Pronunciation audio is unavailable on this device.');
      return;
    }

    console.log('🔊 Using Browser TTS fallback...');
    setPlaybackSource('device');

    // Cancel any ongoing speech
    window.speechSynthesis.cancel();

    // Clean the text (remove markdown, special chars)
    const cleanText = text
      .replace(/[*_~`#]/g, '') // Remove markdown
      .replace(/\n/g, ' ')      // Replace newlines with spaces
      .trim();

    if (!cleanText) return;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    
    // Configure voice settings
    utterance.lang = !canUseLiveSpeech() && looksEnglish(cleanText) ? 'en-US' : 'es-ES';  // Spanish approximation for Chamorro
    utterance.rate = 0.85;     // Slightly slower for clarity
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    // Track speaking state
    utterance.onstart = () => {
      if (!isCurrent()) return;
      setIsSpeaking(true);
      console.log('✅ Browser TTS speaking');
    };
    
    utterance.onend = () => {
      if (!isCurrent()) return;
      setIsSpeaking(false);
      console.log('✅ Browser TTS finished');
    };
    
    utterance.onerror = () => {
      if (!isCurrent()) return;
      setIsSpeaking(false);
      setSpeechError('Pronunciation audio could not play.');
      console.error('❌ Browser TTS failed');
    };

    // Speak!
    window.speechSynthesis.speak(utterance);
  }, [isSupported]);

  /**
   * Preload audio for text (fetches in background, stores in cache)
   * Call this when you know you'll need the audio soon
   * Returns a promise that resolves when preload is complete
   */
  const preload = useCallback((text: string, voice: string = 'shimmer'): Promise<boolean> => {
    // Has static audio, or may only use static audio - no need to preload
    if (getStaticAudioUrl(text)) {
      return Promise.resolve(true);
    }
    
    // Already cached
    if (audioCache.has(text)) {
      return Promise.resolve(true);
    }
    
    // Already being preloaded - return existing promise so callers can wait
    const existingPromise = preloadingPromises.get(text);
    if (existingPromise) {
      return existingPromise;
    }
    
    if (!canUseLiveSpeech()) return Promise.resolve(false);

    const preloadPromise = (async () => {
      try {
        // A generated clip costs money, so first find out whether the word is recorded.
        if (!staticAudioManifest) await loadStaticAudioManifest();
        if (getStaticAudioUrl(text)) return true;
        if (!staticAudioManifest) return false;
        setIsPreloading(true);
        const token = await liveSpeechToken();
        if (!token) return false;
        console.log(`📦 Preloading TTS for: "${text}"...`);
        
        const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
        
        const response = await fetchWithTimeout(`${API_URL}/api/tts`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({ text, voice })
        });
        
        if (!response.ok) {
          throw new Error(`TTS API failed: ${response.status}`);
        }
        
        const data = await response.json();
        
        // Convert base64 to audio blob URL and cache it
        const audioBlob = base64ToBlob(data.audio, 'audio/mpeg');
        const audioUrl = URL.createObjectURL(audioBlob);
        
        audioCache.set(text, audioUrl);
        console.log(`✅ Preloaded: "${text}"`);
        
        return true;
      } catch (error) {
        console.warn(`⚠️ Preload failed for: "${text}"`, error);
        return false;
      } finally {
        preloadingPromises.delete(text);
        setIsPreloading(preloadingPromises.size > 0);
      }
    })();
    
    preloadingPromises.set(text, preloadPromise);
    return preloadPromise;
  }, [fetchWithTimeout]);

  /**
   * Play from cache if available (instant!)
   */
  const playFromCache = useCallback(async (
    text: string,
    isCurrent: () => boolean = playbackStillCurrent,
  ): Promise<boolean> => {
    const cachedUrl = audioCache.get(text);
    if (!cachedUrl) return false;
    
    try {
      console.log(`⚡ Playing from cache: "${text}"`);
      setIsSpeaking(true);
      setPlaybackSource('generated');
      
      const audio = playerFor(cachedUrl);
      audioRef.current = audio;
      
      audio.onended = () => {
        if (!isCurrent()) return;
        setIsSpeaking(false);
        audioRef.current = null;
      };
      
      audio.onerror = () => {
        if (!isCurrent()) return;
        if (audio === openedRef.current && !audio.error) return; // The last sound's late error, as in waitForAudioReady
        setIsSpeaking(false);
        stopCurrentAudio();
        // Remove invalid cache entry
        audioCache.delete(text);
      };
      
      if (!isCurrent()) return false;
      await audio.play();
      return true;
    } catch (error) {
      if (!isCurrent()) return false;
      console.warn('Cache playback failed:', error);
      setIsSpeaking(false);
      stopCurrentAudio();
      return false;
    }
  }, [playerFor, stopCurrentAudio]);

  /**
   * Play from pre-generated static audio (S3)
   * Returns true if static audio was found and played
   */
  const playFromStatic = useCallback(async (
    text: string,
    isCurrent: () => boolean = playbackStillCurrent,
  ): Promise<boolean> => {
    if (staticAudioManifest) void loadStaticAudioManifest();
    else await loadStaticAudioManifest();
    if (!isCurrent()) return false;
    const staticUrl = getStaticAudioUrl(text);
    if (!staticUrl) return false;
    
    try {
      console.log(`🎯 Playing pre-generated audio: "${text}"`);
      setIsSpeaking(true);
      const entry = findRecording(text);
      setPlaybackSource(entry?.human ? 'recording' : 'generated');
      
      // Stop any currently playing audio
      if (audioRef.current) {
        stopCurrentAudio();
      }
      
      const audio = playerFor(staticUrl);
      audio.crossOrigin = 'anonymous';
      audio.preload = 'auto';
      audioRef.current = audio;
      
      await waitForAudioReady(audio, 'Static audio');
      if (!isCurrent()) {
        if (audio !== openedRef.current) audio.pause(); // The opened player may be on the next word by now
        return false;
      }
      
      audio.onended = () => {
        if (!isCurrent()) return;
        console.log('✅ Static audio finished');
        setIsSpeaking(false);
        audioRef.current = null;
      };
      
      if (!isCurrent()) return false;
      await audio.play();
      console.log('✅ Static audio playing');
      return true;
      
    } catch (error) {
      if (!isCurrent()) return false;
      console.warn(`⚠️ Static audio failed for "${text}":`, error);
      setIsSpeaking(false);
      stopCurrentAudio();
      // The browser wants a tap for this one. No other voice would be let through either, and asking for one costs money.
      if (openedRef.current && error instanceof DOMException && error.name === 'NotAllowedError') {
        setSpeechError('Tap to hear it.');
        return true;
      }
      return false;
    }
  }, [playerFor, stopCurrentAudio, waitForAudioReady]);

  /**
   * Main speak function - checks static audio, cache, then generated speech
   * Priority: Pre-generated S3 → Cache → Live speech API → Browser fallback
   */
  const speak = useCallback(async (text: string) => {
    const isCurrent = claimPlayback();
    setSpeechError(null);
    // 1. Try pre-generated static audio first (most consistent!)
    const staticSuccess = await playFromStatic(text, isCurrent);
    if (!isCurrent()) return;
    if (staticSuccess) return;
    
    // 2. If preload is in progress, wait for it instead of making duplicate request
    const pendingPreload = preloadingPromises.get(text);
    if (pendingPreload) {
      console.log(`⏳ Waiting for preload: "${text}"...`);
      await pendingPreload;
      if (!isCurrent()) return;
    }
    
    // 3. Try cache (should be populated now if preload succeeded)
    const cachedSuccess = await playFromCache(text, isCurrent);
    if (!isCurrent()) return;
    if (cachedSuccess) return;
    
    // 4. Try generated audio (preload failed or wasn't started)
    const success = await speakGenerated(text, 'shimmer', isCurrent);
    if (!isCurrent()) return;
    
    // 5. If failed, fallback to browser TTS
    if (!success) {
      console.log('⚠️ Generated TTS unavailable, using browser TTS fallback');
      speakBrowser(text, isCurrent);
    }
  }, [claimPlayback, playFromStatic, playFromCache, speakGenerated, speakBrowser]);

  /**
   * For a word that plays by itself, without anyone asking to hear it: its recording, or nothing. Every other
   * voice can cost money, so that one waits for a tap on the word, which calls `speak`.
   */
  const speakRecorded = useCallback(async (text: string) => {
    setSpeechError(null);
    if (!getStaticAudioUrl(text)) {
      stopForHandoff(); // The last word, as a new one would
      void loadStaticAudioManifest(); // For the next word, when the list isn't there yet
      return;
    }
    const isCurrent = claimPlayback();
    const played = await playFromStatic(text, isCurrent);
    if (isCurrent() && !played) setSpeechError('Pronunciation audio could not play.');
  }, [claimPlayback, playFromStatic, stopForHandoff]);

  /**
   * Stop any ongoing speech
   */
  const stop = useCallback(() => {
    stopForHandoff();
    setSpeechError(null); // The trouble was with the last word
    console.log('🛑 Speech stopped');
  }, [stopForHandoff]);

  /**
   * Clear cached audio for a specific word (or all if no text provided)
   * Useful when cached audio sounds wrong
   */
  const clearCache = useCallback((text?: string) => {
    if (text) {
      const url = audioCache.get(text);
      if (url) {
        URL.revokeObjectURL(url);
        audioCache.delete(text);
        console.log(`🗑️ Cache cleared for: "${text}"`);
      }
    } else {
      // Clear all cache
      audioCache.forEach((url) => URL.revokeObjectURL(url));
      audioCache.clear();
      console.log('🗑️ All TTS cache cleared');
    }
  }, []);

  /**
   * Speak with force refresh - clears cache and fetches fresh audio
   * Use when the cached pronunciation sounds wrong
   */
  const speakFresh = useCallback(async (text: string) => {
    const isCurrent = claimPlayback();
    setSpeechError(null);
    clearCache(text);
    const success = await speakGenerated(text, 'shimmer', isCurrent);
    if (!isCurrent()) return;
    if (!success) {
      console.log('⚠️ Fresh TTS failed, using browser fallback');
      speakBrowser(text, isCurrent);
    }
  }, [claimPlayback, clearCache, speakGenerated, speakBrowser]);

  /**
   * Extract Chamorro text from mixed content
   * For now, just return the full content
   */
  const extractChamorroText = useCallback((content: string): string => {
    // Just return full content - TTS will handle both English and Chamorro
    return content;
  }, []);

  return {
    speak,
    speakRecorded,
    speakFresh,  // Force refresh - clears cache and fetches new
    preload,
    openPlayer,
    stop,
    clearCache,  // Manual cache control
    extractChamorroText,
    isSpeaking,
    isPreloading,
    isSupported,
    playbackSource,
    speechError,
  };
}
