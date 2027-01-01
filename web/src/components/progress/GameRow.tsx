import { Star } from 'lucide-react';
import type { GameResult } from '../../hooks/useGamesQuery';
import { savedGame } from '../../lib/gameRecords';
import { appRoutes } from '../../lib/routes';
import { GameSpot } from '../games/GameSpot';
import { PictureRow } from '../study/QuizRow';

/** One finished game: its drawing, its name, what it was about and how it went. */
export function GameRow({ game, when, returnTo }: { game: GameResult; when: string; returnTo: string }) {
  const { to, title } = savedGame(game.game_type);
  return (
    <PictureRow to={appRoutes.gameResult(game.id, { returnTo })} art={<GameSpot to={to} className="!h-14 !w-14 flex-none upto-[359px]:!h-10 upto-[359px]:!w-10 bigtext:!h-[48px] bigtext:!w-[48px]" />} title={title}
      end={(
        <span className="block text-right text-base upto-[359px]:max-w-[5.6rem] bigtext:!max-w-none bigtext:text-left">
          {game.stars != null && <span className="flex items-center justify-end gap-1 bigtext:justify-start whitespace-nowrap text-lg font-bold">{game.stars} of 3 <Star className="h-5 w-5 flex-none fill-amber-400 text-amber-700" aria-hidden="true" /><span className="sr-only">stars</span></span>}
          <span className="block text-muted">{game.score.toLocaleString()} points</span>
        </span>
      )}>
      <span className="flex flex-wrap gap-x-3">
        {game.category_title && game.category_title !== title && <span>{game.category_title}</span>}{' '}
        <time dateTime={game.created_at}>{when}</time>
      </span>
    </PictureRow>
  );
}
