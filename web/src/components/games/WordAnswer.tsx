import { useEffect, useRef } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '../Button';
import { PronunciationButton } from '../PronunciationButton';

/** After a word: how it went, the word to hear, and the way on. */
export function WordAnswer({ line, word, onNext, children }: { line: string; word: string; onNext: () => void; children: string }) {
  const next = useRef<HTMLButtonElement>(null);
  useEffect(() => { next.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className="flex flex-col items-center justify-center gap-3 text-center">
      <p className="text-lg">{line}</p>
      <p className="flex max-w-full items-center justify-center gap-2">
        <span lang="ch" className="min-w-0 break-words font-chamorro text-3xl font-semibold lg:text-5xl">{word}</span>
        <PronunciationButton text={word} label="Hear it" />
      </p>
      {/* A key still held from the last letter must not skip the answer. */}
      <Button ref={next} size="large" onKeyDown={event => { if (event.repeat) event.preventDefault(); }} onClick={onNext} className="min-h-14 w-full text-lg">{children} <ArrowRight className="h-6 w-6" aria-hidden="true" /></Button>
    </div>
  );
}
