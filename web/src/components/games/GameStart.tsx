import { useState, type ReactNode } from 'react';
import { Play } from 'lucide-react';
import { GAME_CONTENT_TRUST } from '../../data/contentTrust';
import type { GameRun } from '../../hooks/useGameRun';
import { Spot, topicSpot, type SpotName } from '../SpotArt';
import { mainAction, secondAction } from '../study/DeckFinished';
import { VoiceNote } from '../study/VoiceNote';

/** One of several: a topic, or a size. */
export function Choice({ chosen, disabled, onChoose, className = 'min-h-24', children }: { chosen: boolean; disabled?: boolean; onChoose: () => void; className?: string; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={chosen} disabled={disabled} onClick={onChoose}
      className={`flex w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2 py-2 text-base font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${className} ${chosen ? 'border-coral-600 bg-coral-100' : 'border-cream-300 bg-surface dark:border-brown-700'}`}>
      {children}
    </button>
  );
}

/** The page before a game: its pictures, one line and Play. What can be chosen sits behind "Change". */
export function GameStart<T extends { id: string; name: string; spot?: SpotName }>({ line, pictures, art, topics, topic, onTopic, note, more, waiting, silent, run, onPlay }: {
  line: string;
  /** Four of the pictures in the game, or one drawing for all of it. */
  pictures?: ReactNode[];
  art?: ReactNode;
  topics: T[];
  topic: T;
  onTopic: (topic: T) => void;
  /** Said after the topic, like "4 pairs". */
  note?: string;
  /** More to choose, above the topics. */
  more?: ReactNode;
  /** Why Play can't be used yet. */
  waiting?: string;
  /** A game without sound says nothing about the voice. */
  silent?: boolean;
  run: GameRun;
  onPlay: () => void;
}) {
  const [choosing, setChoosing] = useState(false);
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-4 py-4 short:max-w-3xl short:gap-2 short:py-2 lg:pt-10">
      {!choosing && art && <div aria-hidden="true" className="game-art short:hidden">{art}</div>}
      {!choosing && pictures && (
        <ul aria-hidden="true" className="game-pictures grid short:hidden">
          {pictures.map((picture, at) => <li key={at} className="relative overflow-hidden rounded-3xl bg-coral-100">{picture}</li>)}
        </ul>
      )}
      <h2 className="text-balance text-center text-2xl font-extrabold tracking-tight sm:text-3xl">{line}</h2>
      <button type="button" onClick={onPlay} disabled={run.startStatus.pending || Boolean(waiting)} className={`${mainAction} !min-h-16 !text-xl`}>
        <Play className="h-7 w-7 fill-current" aria-hidden="true" /> Play
      </button>
      <p role="status" className="min-h-6 text-center text-base text-muted">{waiting || run.allowance}</p>
      {(topics.length > 1 || more) && (
        <div>
          <button type="button" aria-expanded={choosing} onClick={() => setChoosing(shown => !shown)} className={`${secondAction} justify-between !px-3`}>
            <span className="flex min-w-0 items-center gap-3"><Spot name={topic.spot ?? topicSpot(topic.id)} className="!h-9 !w-9" /> {topic.name}{note && `, ${note}`}</span>
            <span className="text-coral-700">{choosing ? 'Close' : 'Change'}</span>
          </button>
          {choosing && more}
          {choosing && topics.length > 0 && (
            <ul className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-2" aria-label="Topics">
              {topics.map(one => (
                <li key={one.id}>
                  <Choice chosen={one.id === topic.id} onChoose={() => { onTopic(one); if (!more) setChoosing(false); }}>
                    <Spot name={one.spot ?? topicSpot(one.id)} className="!h-11 !w-11" /> {one.name}
                  </Choice>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {!silent && <VoiceNote><p>{GAME_CONTENT_TRUST.summary}</p></VoiceNote>}
    </main>
  );
}
