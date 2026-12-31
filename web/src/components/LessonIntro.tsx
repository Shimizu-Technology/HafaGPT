import { ArrowRight } from 'lucide-react';
import type { LearningTopic } from '../data/learningPath';
import { Button } from './Button';
import { KeyPhrases } from './KeyPhrases';
import { LessonDock } from './LessonDock';
import { PronunciationButton } from './PronunciationButton';
import { TTSDisclaimer } from './TTSDisclaimer';

interface LessonIntroProps {
  topic: LearningTopic;
  onComplete: () => void;
}

export function LessonIntro({ topic, onComplete }: LessonIntroProps) {
  return (
    <>
      <p className="text-lg">{topic.description}. About {topic.estimatedMinutes} minutes.</p>
      <div className="mt-4"><KeyPhrases topic={topic} /></div>
      <TTSDisclaimer variant="inline" className="mt-3" />

      <div className="mt-8 space-y-6">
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

      <LessonDock>
        <Button size="large" onClick={onComplete} className="min-h-[3.25rem] w-full text-[1.0625rem]">
          Start the cards <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </Button>
      </LessonDock>
    </>
  );
}
