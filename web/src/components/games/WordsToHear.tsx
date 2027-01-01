import type { ReactNode } from 'react';
import type { HeardWord } from '../../data/listeningWords';
import { PronunciationButton } from '../PronunciationButton';
import { hasArt, WordArt } from './WordArt';

/** Words with their picture, meaning and sound. */
export function WordsToHear({ title, words, children }: { title: string; words: HeardWord[]; children?: ReactNode }) {
  // A picture on some rows only would leave the words out of line.
  const pictures = words.every(hasArt);
  return (
    <section aria-labelledby="game-words" className="min-w-0">
      <h2 id="game-words" className="text-xl font-bold">{title}</h2>
      <ul className="mt-2 divide-y divide-cream-300 dark:divide-brown-700">
        {words.map(word => (
          <li key={word.chamorro} className="flex items-center gap-4 py-3 bigtext:flex-wrap bigtext:justify-between">
            {pictures && <WordArt word={word} className="!h-14 !w-14 flex-none" />}
            <span className="min-w-0 flex-1 bigtext:order-last bigtext:basis-full"><span lang="ch" className="block break-words font-chamorro text-xl font-semibold leading-tight">{word.chamorro}</span> <span className="block text-base text-muted">{word.english}</span></span>
            <PronunciationButton text={word.chamorro} label="Hear it" />
          </li>
        ))}
      </ul>
      {children}
    </section>
  );
}
