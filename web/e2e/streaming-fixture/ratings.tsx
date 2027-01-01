import { createRoot } from 'react-dom/client';
import { LessonDock } from '../../src/components/LessonDock';
import { RatingPanel } from '../../src/components/study/RatingPanel';
import { watchLargeText } from '../../src/lib/largeText';
import '../../src/index.css';

// The ratings under a study card. Decks need an account, so the panel stands here by itself.
const asked = new URLSearchParams(location.search);
watchLargeText();
createRoot(document.getElementById('root')!).render(
  <main className="flex min-h-[100svh] flex-col px-4">
    <LessonDock beside tall>
      <RatingPanel turned={asked.has('turned')} days={asked.has('days') ? { 2: 1, 3: 6, 4: 45, 5: 400 } : undefined} onRate={() => undefined} moves={{ onNext: () => undefined, last: false }} />
    </LessonDock>
  </main>,
);
