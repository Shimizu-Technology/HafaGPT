import { ArrowRight, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { gameGroups, games, type GameDefinition } from '../../data/gameCatalog';
import { GameSpot } from './GameSpot';

const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role focus-visible:ring-offset-2 focus-visible:ring-offset-surface';

/** A game to pick by its picture, without reading. */
function PictureGame({ game, first }: { game: GameDefinition; first: boolean }) {
  return (
    <li className={first ? 'col-span-2 lg:col-span-3' : ''}>
      <Link to={game.to} className={`pressable flex h-full min-w-0 rounded-3xl bg-coral-100 text-ink ${focus} ${first ? 'items-center gap-4 p-4 bigtext:flex-col bigtext:items-start sm:p-6' : 'flex-col items-center justify-between gap-2 p-3 text-center sm:p-4'}`}>
        <GameSpot to={game.to} className={first ? '!h-24 !w-24 flex-none bigtext:!h-[80px] bigtext:!w-[80px] sm:!h-28 sm:!w-28' : '!h-20 !w-20 bigtext:!h-[80px] bigtext:!w-[80px] sm:!h-24 sm:!w-24'} />
        <span className="min-w-0">
          <span className={`block break-words font-bold leading-tight ${first ? 'text-2xl' : 'text-lg bigtext:text-[min(1.125rem,8vw)]'}`}>{game.title}</span>{' '}
          {first && <span className="mt-1 block text-base leading-snug">{game.description}</span>}
        </span>
        {first && <span className="ml-auto flex h-14 w-14 flex-none items-center justify-center rounded-full bg-action text-on-action upto-[359px]:hidden bigtext:hidden"><Play className="h-7 w-7 fill-current" aria-hidden="true" /></span>}
      </Link>
    </li>
  );
}

function GameRow({ game }: { game: GameDefinition }) {
  return (
    <li>
      <Link to={game.to} className={`pressable flex min-h-20 items-center gap-4 bigtext:gap-[12px] rounded-2xl py-2 ${focus}`}>
        <GameSpot to={game.to} className="!h-14 !w-14 flex-none bigtext:!h-[48px] bigtext:!w-[48px]" />
        <span className="min-w-0 flex-1"><span className="block break-words text-lg bigtext:text-[min(1.125rem,8.2vw)] font-bold leading-tight">{game.title}</span> <span className="mt-0.5 block text-base leading-snug text-muted">{game.description}</span></span>
        <ArrowRight className="h-5 w-5 flex-none text-coral-700 bigtext:hidden" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** One kind of games. The ones to play by ear come as pictures. */
export function GameGroup({ id, label }: Pick<(typeof gameGroups)[number], 'id' | 'label'>) {
  const list = games.filter(game => game.group === id);
  const byPicture = id === 'listen';
  return (
    <section aria-labelledby={`games-${id}`} className="mt-6">
      <h2 id={`games-${id}`} className="text-xl font-bold tracking-tight sm:text-2xl">{label}{byPicture && <span className="block text-base font-normal tracking-normal text-muted">No reading needed</span>}</h2>
      <ul className={byPicture ? 'mt-3 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-7' : 'mt-1 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3'}>
        {list.map((game, at) => (byPicture ? <PictureGame key={game.to} game={game} first={at === 0} /> : <GameRow key={game.to} game={game} />))}
      </ul>
    </section>
  );
}
