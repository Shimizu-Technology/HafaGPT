import { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CONVERSATION_CONTENT_TRUST } from '../../data/contentTrust';
import type { ConversationScenario } from '../../data/conversationScenarios';
import type { PracticeDraft } from '../../lib/conversationPractice';
import { Button } from '../Button';
import { ContentTrustNote } from '../ContentTrustNote';
import { WIDE } from '../LearnerPage';
import { SceneSpot } from './SceneSpot';

/** After a conversation. The marks are what the AI noticed, so the page says so and doesn't call it a score. */
export function SceneRecap({ scene, talk, onGoal, onReview, onAgain }: { scene: ConversationScenario; talk: PracticeDraft; onGoal: (goal: string) => void; onReview: () => void; onAgain: () => void }) {
  const tried = talk.focusObjective && scene.objectives.includes(talk.focusObjective) ? [talk.focusObjective] : scene.objectives;
  const seen = (goal: string) => talk.objectiveEvidence.find(item => item.objective === goal);
  const met = scene.objectives.filter(seen), open = scene.objectives.filter(goal => !seen(goal));
  const count = tried.filter(seen).length;
  const result = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.getElementById('root')?.scrollTo?.(0, 0);
    result.current?.focus({ preventScroll: true });
  }, []);
  return (
    <main className={`mx-auto w-full px-4 pb-10 pt-6 lg:grid lg:grid-cols-2 lg:gap-x-14 lg:pt-10 ${WIDE}`}>
      <div>
        <div className="flex items-center gap-4 bigtext:block">
          <span className="block h-20 w-20 flex-none sm:h-28 sm:w-28"><SceneSpot id={scene.id} /></span>
          <div className="min-w-0">
            <h2 ref={result} tabIndex={-1} className="text-balance text-3xl font-extrabold leading-tight tracking-tight">{count} of {tried.length} {tried.length === 1 ? 'goal' : 'goals'} noticed</h2>
            <p className="mt-1 text-lg">You talked with {scene.characterName}.</p>
          </div>
        </div>
        <p className="mt-4 text-base text-muted">AI looks for the goals in what you wrote. It can miss one, or be wrong.</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <Link replace to="/practice" className="action-button action-primary min-h-[3.25rem] text-[1.0625rem]">More scenes</Link>
          <Button size="large" variant="secondary" onClick={onAgain} className="min-h-[3.25rem] text-[1.0625rem]">Try again</Button>
        </div>
        <button type="button" onClick={onReview} className="mt-2 min-h-12 text-left text-base font-semibold text-coral-700 underline underline-offset-4">Review conversation and suggestions</button>
      </div>
      <div className="mt-6 space-y-7 lg:mt-0">
        {open.length > 0 && (
          <section aria-labelledby="goals-open">
            <h2 id="goals-open" className="text-xl font-bold">Goals to try</h2>
            <ul>
              {open.map(goal => (
                <li key={goal} className="flex items-center justify-between gap-3 border-b border-cream-300 py-2 dark:border-brown-700 bigtext:flex-wrap">
                  <span className="min-w-0 break-words text-lg">{goal}</span>
                  <button type="button" onClick={() => onGoal(goal)} aria-label={`Practice this goal: ${goal}`} className="min-h-11 flex-none rounded-xl px-3 text-base font-semibold text-coral-700">Practice</button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {met.length > 0 && (
          <section aria-labelledby="goals-met">
            <h2 id="goals-met" className="text-xl font-bold">What AI noticed</h2>
            <ul>
              {met.map(goal => {
                const evidence = seen(goal)!;
                return (
                  <li key={goal} className="flex gap-3 border-b border-cream-300 py-3 dark:border-brown-700">
                    <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-emerald-700 text-white"><Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" /></span>
                    <div className="min-w-0 break-words">
                      <p className="text-lg">{goal}</p>
                      <p className="text-base text-muted">You wrote “<span className="font-chamorro">{evidence.quote}</span>”{evidence.assisted ? ', with a phrase from the list' : ''}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <ContentTrustNote trust={CONVERSATION_CONTENT_TRUST} compact />
      </div>
    </main>
  );
}
