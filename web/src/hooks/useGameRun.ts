import { useRef, useState } from 'react';
import { useUser } from '@clerk/clerk-react';
import { useGameRoundGuard } from './useGameRoundGuard';
import { useSaveGameResult, type GameResultCreate } from './useGamesQuery';
import { useGameSubscription } from './useGameSubscription';

/** What every game does around its play: take one of the day's games to start, save one result, and ask before that is lost. */
export function useGameRun({ playing, complete }: { playing: boolean; complete: boolean }) {
  const { isSignedIn } = useUser();
  const save = useSaveGameResult();
  const { canUse, tryUse, getCount, getLimit, usage, startStatus, getRoundAttemptId } = useGameSubscription();
  const [refused, setRefused] = useState(false);
  const starting = useRef(false);
  const saved = useRef(false); // One result for each game, also when Finish is tapped twice

  const unresolved = save.isPending || save.isError;
  const guard = useGameRoundGuard(playing || startStatus.pending,
    unresolved || (Boolean(isSignedIn) && complete && !save.isSuccess),
    save.isError && save.variables ? () => save.mutate(save.variables!) : undefined);

  /** True once the server has counted this game. */
  const begin = async () => {
    if (starting.current || unresolved) return false;
    starting.current = true;
    setRefused(false);
    try {
      if (!canUse('game') || !(await tryUse('game'))) { setRefused(true); return false; }
      save.reset();
      saved.current = false;
      return true;
    } finally { starting.current = false; }
  };

  /** A round that goes on after a break brings the number it was started with. */
  const finish = (result: Omit<GameResultCreate, 'client_attempt_id'> & { client_attempt_id?: string }) => {
    if (!isSignedIn || saved.current) return;
    saved.current = true;
    save.mutate({ client_attempt_id: getRoundAttemptId(), ...result });
  };

  const limit = usage ? getLimit('game') ?? -1 : -1; // Nothing until the server has said how many are used
  const left = Math.max(0, limit - getCount('game'));
  // A start whose answer was lost may have used the last one, and it can still be tried again.
  const noneLeft = limit >= 0 && !left && !startStatus.error;
  return {
    begin, finish, attemptId: getRoundAttemptId, guard, startStatus, unresolved,
    save: isSignedIn ? save : null,
    allowance: limit < 0 ? '' : left ? `You have ${left} free ${left === 1 ? 'game' : 'games'} left today.` : `You have used today’s ${limit} free games. You get ${limit} more at midnight, Guam time.`,
    /** Nothing can be started before tomorrow. */
    noneLeft,
    limitReached: refused && !startStatus.error && !startStatus.pending,
    closeLimit: () => setRefused(false),
  };
}

export type GameRun = ReturnType<typeof useGameRun>;
