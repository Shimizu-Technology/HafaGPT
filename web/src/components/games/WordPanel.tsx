import { forwardRef } from 'react';
import { Loader2, Volume2, VolumeX } from 'lucide-react';

interface WordPanelProps {
  word: string;
  /** Under the word: how the sound is doing, or what the word means. */
  line: string;
  sound: { loading: boolean; silent: boolean; speaking: boolean };
  onHear: () => void;
  /** Always the same height, for phrases of any length, so nothing under it moves. */
  steady?: boolean;
}

export const STEADY = 'h-[8.5rem] short:h-auto lg:h-auto';

/** The word of the moment. The whole panel is the button that says it again. */
export const WordPanel = forwardRef<HTMLButtonElement, WordPanelProps>(function WordPanel({ word, line, sound: { loading, silent, speaking }, onHear, steady }, ref) {
  const Sound = loading ? Loader2 : silent ? VolumeX : Volume2;
  return (
    <button ref={ref} type="button" onClick={onHear} aria-label={`Hear ${word} again`}
      className={`listen-word selectable flex min-w-0 items-center gap-4 rounded-3xl p-4 text-left ${steady ? STEADY : ''} ${silent ? 'bg-amber-50 dark:bg-amber-950' : 'bg-teal-100 dark:bg-teal-900/50'}`}>
      <span className={`flex h-16 w-16 flex-none items-center justify-center rounded-full text-white bigtext:h-[56px] bigtext:w-[56px] short:h-[56px] short:w-[56px] lg:h-20 lg:w-20 ${silent ? 'bg-amber-700' : 'bg-teal-700'}`}>
        <Sound className={`h-8 w-8 bigtext:h-[28px] bigtext:w-[28px] short:h-[28px] short:w-[28px] lg:h-10 lg:w-10 ${loading ? 'animate-spin motion-reduce:animate-none' : speaking ? 'animate-pulse motion-reduce:animate-none' : ''}`} aria-hidden="true" />
      </span>
      <span className="min-w-0 max-w-full">
        <span lang="ch" className={`block break-words font-chamorro ${word.length > 14 ? `${steady ? 'text-xl' : 'text-2xl'} short:!text-[min(1.5rem,3vw)] lg:text-5xl` : 'text-3xl short:!text-[min(1.875rem,5vw)] lg:text-7xl'} font-semibold leading-tight bigtext:text-[min(1.875rem,9vw)]`}>{word}</span>
        <span className="mt-1 block min-h-12 text-base leading-6 lg:mt-3 lg:text-xl">{line}</span>
      </span>
    </button>
  );
});
