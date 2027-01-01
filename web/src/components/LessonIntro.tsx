import { ArrowRight, ChevronDown } from 'lucide-react';
import type { LearningTopic } from '../data/learningPath';
import { Button } from './Button';
import { cardArt } from './CardArt';
import { KeyPhrases } from './KeyPhrases';
import { LessonDock } from './LessonDock';
import { PronunciationButton } from './PronunciationButton';
import { TTSDisclaimer } from './TTSDisclaimer';

interface LessonIntroProps {
  topic: LearningTopic;
  onComplete: () => void;
  /** The phrases to hear, with the reading folded away. */
  short?: boolean;
}

export function LessonIntro({ topic, onComplete, short = false }: LessonIntroProps) {
  const about = <p className="text-lg">{topic.description}. About {topic.estimatedMinutes} minutes.</p>;
  const reading = (
      <div className={`${short ? 'mt-3' : 'mt-8'} space-y-6`}>
        {short && about}
        <section>
          <h3 className="text-xl font-bold tracking-tight">Good to know</h3>
          <p className="mt-1 leading-relaxed">{topic.intro.culturalContext}</p>
        </section>
        {topic.intro.tip && (
          <section>
            <h3 className="text-xl font-bold tracking-tight">A tip</h3>
            <p className="mt-1 leading-relaxed">{topic.intro.tip}</p>
          </section>
        )}
        <div className="flex items-center gap-2 text-base text-muted">
          <PronunciationButton text={`${topic.title}. ${topic.description}. ${topic.intro.culturalContext}. ${topic.intro.keyPhrases.join('. ')}`} label="Hear it" />
          <p>Hear this page, or ask a grown-up to read it with you.</p>
        </div>
      </div>
  );
  return (
    <>
      {!short && about}
      <div className={short ? '' : 'mt-4'}><KeyPhrases topic={topic} picture={short ? (front, back) => cardArt({ front, back, colors: topic.flashcardCategory === 'colors' }, '!h-14 !w-14 flex-none') : undefined} /></div>
      <TTSDisclaimer variant="inline" className="mt-3" />
      {short ? (
        <details className="group mt-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-base font-semibold text-coral-700 [&::-webkit-details-marker]:hidden">
            <ChevronDown className="h-5 w-5 flex-none transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" /> More about this lesson
          </summary>
          {reading}
        </details>
      ) : reading}

      <LessonDock>
        <Button size="large" onClick={onComplete} className="min-h-[3.25rem] w-full text-[1.0625rem]">
          Start the cards <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </Button>
      </LessonDock>
    </>
  );
}
