import type { LearningTopic } from '../data/learningPath';
import { PronunciationButton } from './PronunciationButton';

/** The first phrases of a topic, large enough to read aloud, each with its sound. */
export function KeyPhrases({ topic }: { topic: LearningTopic }) {
  return (
    <ul>
      {topic.intro.keyPhrases.map(phrase => {
        const [chamorro, english] = phrase.split('—').map(part => part.trim());
        return (
          <li key={phrase} className="flex min-h-[4.5rem] items-center justify-between gap-3 bigtext:flex-wrap border-b border-cream-300 py-2 dark:border-brown-700">
            <div className="min-w-0">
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
