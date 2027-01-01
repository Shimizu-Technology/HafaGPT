import { CONVERSATION_CONTENT_TRUST } from '../../data/contentTrust';
import type { ConversationScenario, UsefulPhrase } from '../../data/conversationScenarios';
import type { PracticeDraft } from '../../lib/conversationPractice';
import { Button } from '../Button';
import { ContentTrustNote } from '../ContentTrustNote';
import { PronunciationButton } from '../PronunciationButton';
import { TTSDisclaimer } from '../TTSDisclaimer';
import { WIDE } from '../LearnerPage';
import { SceneSpot } from './SceneSpot';

function Phrase({ phrase: { chamorro, english, pronunciation } }: { phrase: UsefulPhrase }) {
  return (
    <li className="flex items-center justify-between gap-3 border-b border-cream-300 py-2.5 dark:border-brown-700 bigtext:flex-wrap">
      <div className="min-w-0 break-words">
        <p lang="ch" className="font-chamorro text-xl font-semibold leading-snug">{chamorro}</p>
        <p className="text-base">{english}</p>
        {pronunciation && <p className="text-base text-muted">{pronunciation}</p>}
      </div>
      <PronunciationButton text={chamorro} label="Hear it" />
    </li>
  );
}

/** Before a conversation: where it is, what to try, and the words that help. Start stays on the screen. */
export function SceneIntro({ scene, saved, onStart, onResume }: { scene: ConversationScenario; saved: PracticeDraft | null; onStart: () => void; onResume: () => void }) {
  return (
    <main className={`mx-auto flex w-full flex-1 flex-col px-4 pt-5 lg:grid lg:flex-none lg:grid-cols-2 lg:gap-x-14 lg:pb-12 lg:pt-10 ${WIDE}`}>
      <div>
        <div className="flex items-start gap-4 bigtext:block">
          <span className="block h-20 w-20 flex-none bigtext:mb-3 sm:h-28 sm:w-28"><SceneSpot id={scene.id} /></span>
          <p className="min-w-0 break-words text-lg leading-snug lg:text-xl">{scene.setting}</p>
        </div>
        <h2 className="mt-5 text-xl font-bold">Your goals</h2>
        <ol className="mt-1 list-decimal space-y-1 pl-6 text-lg marker:font-semibold marker:text-muted">
          {scene.objectives.map(goal => <li key={goal} className="pl-1">{goal}</li>)}
        </ol>
      </div>
      <div className="mt-7 lg:row-span-2 lg:mt-0">
        <h2 className="text-xl font-bold">Phrases that help</h2>
        <ul className="mt-1">{scene.usefulPhrases.map(phrase => <Phrase key={phrase.chamorro} phrase={phrase} />)}</ul>
        <TTSDisclaimer variant="inline" className="mt-4" />
        <ContentTrustNote trust={CONVERSATION_CONTENT_TRUST} className="mt-2" />
      </div>
      <div className="sticky bottom-0 z-20 order-last -mx-4 mt-auto pt-6 low:!static lg:static lg:order-none lg:mx-0 lg:mt-0">
        <div className="border-t border-cream-300 bg-surface px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 dark:border-brown-700 lg:border-0 lg:p-0">
          {saved && <p className="mb-2 text-base">{saved.isComplete ? 'Your last conversation here is saved on this device.' : 'You have a conversation here, saved on this device.'}</p>}
          <div className="flex gap-3 bigtext:flex-col bigtext:gap-2 short:flex-row">
            {saved && !saved.isComplete && <Button size="large" onClick={onResume} className="min-h-[3.25rem] flex-1 text-[1.0625rem]">Continue</Button>}
            {saved?.isComplete && <Button size="large" variant="secondary" onClick={onResume} className="min-h-[3.25rem] flex-1 text-[1.0625rem]">See it again</Button>}
            <Button size="large" variant={saved && !saved.isComplete ? 'secondary' : 'primary'} onClick={onStart} className="min-h-[3.25rem] flex-1 text-[1.0625rem]">{saved ? 'Start new' : 'Start conversation'}</Button>
          </div>
        </div>
      </div>
    </main>
  );
}
