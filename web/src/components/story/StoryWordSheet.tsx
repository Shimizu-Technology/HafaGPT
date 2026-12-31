import { useEffect, useState } from 'react';
import { useChatViewport } from '../../hooks/useChatViewport';
import { useVocabularyWord } from '../../hooks/useVocabularyQuery';
import { Button } from '../Button';
import { MoreMeaningsNote } from '../MoreMeaningsNote';
import { PronunciationButton } from '../PronunciationButton';
import { ResponsiveSheet } from '../ResponsiveSheet';
import { SourceDoubtNote } from '../SourceDoubtNote';

/** What the dictionary says about a word of a story we have no word list for. */
export function StoryWordSheet({ word, english, onClose, onAsk }: { word: string | null; english: string; onClose: () => void; onAsk: (word: string) => void }) {
  const viewport = useChatViewport();
  // The sheet keeps its word while it slides away.
  const [shown, setShown] = useState('');
  useEffect(() => { if (word) setShown(word); }, [word]);
  const open = word ?? shown;
  return (
    <ResponsiveSheet open={!!word} onClose={onClose} title={open} titleId="story-word-heading" closeLabel="Close word details" viewport={viewport}>
      {open && <Entry key={open} word={open} english={english} onAsk={onAsk} />}
    </ResponsiveSheet>
  );
}

function Entry({ word, english, onAsk }: { word: string; english: string; onAsk: (word: string) => void }) {
  const { data: entry, isLoading } = useVocabularyWord(word);
  const meanings = entry?.found ? [entry.definition, ...(entry.otherMeanings ?? []).map(meaning => meaning.definition)].filter(Boolean).join('; ') : '';
  return (
    <div className="space-y-3 text-base">
      {entry?.rootWord && entry.rootWord !== word && <p>From <span lang="ch" className="font-chamorro font-semibold">{entry.rootWord}</span></p>}
      {entry?.pronunciation && <p className="text-muted">/{entry.pronunciation}/</p>}
      {isLoading ? <p role="status" className="min-h-16">Looking it up…</p> : entry?.found ? (
        <>
          <div>
            <p className="text-lg">{meanings || 'We don’t have a meaning for this word yet.'}</p>
            {entry.partOfSpeech && <p className="text-muted">{entry.partOfSpeech}</p>}
            {entry.sourceDoubt && <SourceDoubtNote doubt={entry.sourceDoubt} className="mt-1" />}
            {entry.moreMeaningsUrl && <MoreMeaningsNote url={entry.moreMeaningsUrl} hasMeaning={!!entry.definition} className="mt-1" />}
          </div>
          {entry.examples?.[0] && <p><span className="block text-muted">Example</span>{entry.examples[0]}</p>}
        </>
      ) : (
        <>
          <p>This word isn't in our dictionary yet.</p>
          <p><span className="block text-muted">This page in English</span>{english}</p>
          {!!entry?.suggestions?.length && <p><span className="block text-muted">Words that look like it</span><span lang="ch" className="font-chamorro">{entry.suggestions.join(', ')}</span></p>}
          <Button variant="secondary" size="large" className="w-full" onClick={() => onAsk(word)}>Ask the tutor about "{word}"</Button>
        </>
      )}
      {entry?.morphologyNote && <p className="text-muted">{entry.morphologyNote}</p>}
      <PronunciationButton text={word} label="Listen" showLabel className="!rounded-full bg-coral-100 !px-4 !text-coral-800 hover:!bg-coral-200" />
    </div>
  );
}
