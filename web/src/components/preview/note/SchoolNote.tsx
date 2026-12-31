import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import type { DayMoment } from '../../../data/dayPreview';
import { ROOT } from '../DayChrome';
import type { NoteWordId } from './noteContent';
import { NoteHome } from './NoteHome';
import { NotePack } from './NotePack';
import { NoteReady } from './NoteReady';
import './note.css';

const add = (list: readonly NoteWordId[], id: NoteWordId) => list.includes(id) ? list : [...list, id];

/**
 * The school part of the day: the note that came home, the bag to pack, and the words to keep.
 * What has been opened and packed lives in this component only, so leaving forgets it.
 */
export function SchoolNote({ moment, step, onLeave }: { moment: DayMoment; step?: string; onLeave: () => void }) {
  const [opened, setOpened] = useState<readonly NoteWordId[]>([]);
  const [packed, setPacked] = useState<readonly NoteWordId[]>([]);
  const home = `${ROOT}/${moment.id}`;

  if (!step) return <NoteHome opened={opened} onOpen={id => setOpened(list => add(list, id))} packLink={`${home}/play`} />;
  if (step === 'play') return <NotePack packed={packed} onPack={id => setPacked(list => add(list, id))} noteLink={home} readyLink={`${home}/ready`} />;
  if (step === 'ready') return <NoteReady noteLink={home} onReadAgain={() => { setOpened([]); setPacked([]); }} onLeave={onLeave} />;
  return <Navigate to={home} replace />;
}
