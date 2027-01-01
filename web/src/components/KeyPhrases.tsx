import type { ReactNode } from 'react';
import type { LearningTopic } from '../data/learningPath';
import { PronunciationButton } from './PronunciationButton';

/** The first phrases of a topic, large enough to read aloud, each with its sound, and with its picture where every one has one. */
export function KeyPhrases({ topic, picture }: { topic: LearningTopic; picture?: (chamorro: string, english: string) => ReactNode }) {
  const phrases = topic.intro.keyPhrases.map(phrase => phrase.split('—').map(part => part.trim()));
  const pictures = picture && phrases.map(([chamorro, english]) => picture(chamorro, english));
  const drawn = pictures?.every(Boolean);
  return (
    <ul>
      {phrases.map(([chamorro, english], index) => {
        return (
          <li key={chamorro} className="flex min-h-[4.5rem] items-center justify-between gap-3 bigtext:flex-wrap border-b border-cream-300 py-2 dark:border-brown-700">
            {drawn && pictures![index]}
            <div className={`min-w-0 ${drawn ? 'flex-1 bigtext:order-last bigtext:basis-full' : ''}`}>
              <p lang="ch" className="break-words font-chamorro text-2xl font-semibold leading-tight">{chamorro}</p>
              <p className="text-base text-muted">{english}</p>
            </div>
            <PronunciationButton text={chamorro} label="Hear it" />
          </li>
        );
      })}
    </ul>
  );
}
