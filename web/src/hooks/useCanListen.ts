import { useEffect, useState } from 'react';
import { recordingLoads } from './useSpeech';
import { useSubscription } from './useSubscription';

/** A word Sound Match has a recording for. */
export const SAMPLE_WORD = 'Katu';

/** What a planned game needs: one of today's games left, and a sound that loads. Until something says no, both are taken to be there. */
export function useCanListen(needed: boolean) {
  const { canUse, isLoading } = useSubscription();
  const [sound, setSound] = useState(true);
  useEffect(() => {
    if (!needed) return;
    let current = true;
    void recordingLoads(SAMPLE_WORD).then(loads => { if (current) setSound(loads); });
    return () => { current = false; };
  }, [needed]);
  return { gamesLeft: canUse('game'), sound, isLoading };
}
