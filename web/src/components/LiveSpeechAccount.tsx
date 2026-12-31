import { useEffect, useRef } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { setLiveSpeechAccount } from '../lib/liveSpeech';

/** Lets the sound buttons ask for live speech while a member is signed in, and never otherwise. */
export function LiveSpeechAccount() {
  const { isSignedIn, userId, getToken } = useAuth();
  const latestGetToken = useRef(getToken);
  latestGetToken.current = getToken;
  useEffect(() => {
    if (!isSignedIn || !userId) return undefined;
    setLiveSpeechAccount(() => latestGetToken.current());
    return () => setLiveSpeechAccount(null);
  }, [isSignedIn, userId]);
  return null;
}
