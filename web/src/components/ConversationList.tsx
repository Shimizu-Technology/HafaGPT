import { Link } from 'react-router-dom';
import { CONVERSATION_CONTENT_TRUST } from '../data/contentTrust';
import { conversationScenarios, type ConversationScenario } from '../data/conversationScenarios';
import { ContentTrustNote } from './ContentTrustNote';
import { backToPlace } from '../lib/cameFrom';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { SceneSpot } from './practice/SceneSpot';

const LEVELS: { id: ConversationScenario['difficulty']; name: string }[] = [
  { id: 'beginner', name: 'Beginner' }, { id: 'intermediate', name: 'Intermediate' }, { id: 'advanced', name: 'Advanced' },
];

function SceneRow({ scene }: { scene: ConversationScenario }) {
  return (
    <li className="border-b last:border-b-0 border-cream-300 dark:border-brown-700 sm:border-b-0">
      <Link to={`/practice/${scene.id}`} className="group flex items-center gap-4 rounded-2xl py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role bigtext:flex-col bigtext:items-start">
        <span className="h-16 w-16 flex-none sm:h-20 sm:w-20 lg:h-24 lg:w-24"><SceneSpot id={scene.id} /></span>
        <span className="block min-w-0 break-words">
          <span className="block text-lg font-bold leading-tight underline-offset-4 [@media(hover:hover)]:group-hover:underline sm:text-xl">{scene.title}</span>
          {scene.titleChamorro && <span lang="ch" className="mt-0.5 block font-chamorro text-lg font-medium leading-snug text-coral-700">{scene.titleChamorro}</span>}
          <span className="block text-base text-muted">With {scene.characterName}, about {scene.estimatedTurns} turns</span>
        </span>
      </Link>
    </li>
  );
}

/** The scenes someone can practice a conversation in, by level. They come with the site, so a visitor sees them too. */
export function Scenes() {
  return (
    <div className="space-y-6 lg:space-y-8">
      {LEVELS.map(({ id, name }) => (
        <section key={id} aria-labelledby={`scenes-${id}`}>
          <h2 id={`scenes-${id}`} className="text-xl font-bold">{name}</h2>
          <ul className="sm:grid sm:grid-cols-2 sm:gap-x-8 bigtext:!block lg:grid-cols-3">
            {conversationScenarios.filter(scene => scene.difficulty === id).map(scene => <SceneRow key={scene.id} scene={scene} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function ConversationList() {
  return (
    <LearnerPageShell>
      <LearnerPageHeader title="Conversation practice" subtitle="Pick a scene and type what you would say. AI plays the other person." {...backToPlace()} maxWidthClassName={WIDE} />
      <main className={`mx-auto px-4 pb-8 pt-4 sm:pt-6 ${WIDE}`}>
        <Scenes />
        <ContentTrustNote trust={CONVERSATION_CONTENT_TRUST} className="mt-6" />
      </main>
    </LearnerPageShell>
  );
}
