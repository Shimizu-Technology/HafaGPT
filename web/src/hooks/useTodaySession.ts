import { useEffect, useState, useCallback, useRef } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { useLocation } from 'react-router-dom';
import type { TodayPlan } from '../lib/todayPlan';
import {
  completeTodayStep, guamDay, loadTodaySession, readTodayStep, saveTodaySession,
  TODAY_SESSION_CHANGED, withTodayStep, type TodaySession, type TodayStep,
} from '../lib/todaySession';

/** Browser-local continuity, isolated by learner and Guam day. Server results remain authoritative. */
export function useTodaySessionProgress(plan?: TodayPlan | null) {
  const { userId } = useAuth();
  const location = useLocation();
  const day = guamDay();
  const scope = `${userId ?? 'guest'}:${day}`;
  const [state, setState] = useState<{ scope: string; session: TodaySession | null }>(() => ({
    scope, session: userId ? loadTodaySession(userId, day) : null,
  }));
  const [storageAvailable, setStorageAvailable] = useState(true);
  const session = state.scope === scope ? state.session : null;
  const currentState = useRef(state);
  useEffect(() => { currentState.current = state; }, [state]);

  useEffect(() => {
    if (!userId) {
      setState({ scope, session: null });
      return;
    }
    const existing = loadTodaySession(userId, day);
    const memorySession = currentState.current.scope === scope ? currentState.current.session : null;
    const kept = memorySession ?? existing;
    // A setting changed, or today's games ran out, before anything was done: plan the day again. After one step it stays as it is.
    const replan = Boolean(kept && plan?.activities.length && !kept.completed.length && !existing?.completed.length && (kept.plan.shape ?? 'standard') !== (plan.shape ?? 'standard'));
    const next = (!replan && kept) || (plan && plan.activities.length ? {
      version: 1 as const, day, plan, completed: [],
    } : null);
    setState({ scope, session: next });
    if ((!existing || replan) && next) setStorageAvailable(saveTodaySession(userId, next));
  }, [userId, day, scope, plan]);

  useEffect(() => {
    if (!userId) return;
    const refresh = () => {
      const saved = loadTodaySession(userId, day);
      if (saved) setState({ scope, session: saved });
    };
    window.addEventListener('storage', refresh);
    window.addEventListener(TODAY_SESSION_CHANGED, refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener(TODAY_SESSION_CHANGED, refresh);
    };
  }, [userId, day, scope]);

  const completeStep = useCallback((requestedStep?: TodayStep, launch?: { pathname: string; search: string }) => {
    // A pending save can outlive the render's day. Never revive yesterday's
    // captured session over a newer plan created in another tab.
    const currentDay = guamDay();
    if (currentDay !== day) return;
    const activityLocation = launch ?? location;
    const step = readTodayStep(activityLocation.search);
    if (!userId || !step || (requestedStep && requestedStep !== step)) return;
    if (new URLSearchParams(activityLocation.search).get('today_day') !== currentDay) return;
    const stored = loadTodaySession(userId, day);
    const current = stored && session ? {
      ...stored, completed: [...new Set([...stored.completed, ...session.completed])]
        .filter(id => stored.plan.activities.some(activity => activity.id === id)),
    } : stored ?? session;
    if (!current || current.day !== day) return;
    const next = completeTodayStep(current, step, activityLocation.pathname, activityLocation.search);
    if (next === current) return;
    setState({ scope, session: next });
    setStorageAvailable(saveTodaySession(userId, next));
  }, [userId, day, session, scope, location]);

  return { session, completeStep, contextualHref: withTodayStep, storageAvailable };
}
