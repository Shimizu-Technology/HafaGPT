import type { GameResult } from '../../hooks/useGamesQuery';
import { gamePetals } from '../../lib/gamePetals';
import { savedGame } from '../../lib/gameRecords';
import { appRoutes } from '../../lib/routes';
import { Bloom } from '../day/DayScenes';
import '../day/day.css';
import { GameSpot } from '../games/GameSpot';
import { PictureRow } from '../study/QuizRow';

/** One finished game: its drawing, its name, what it was about and how it went. */
export function GameRow({ game, when, returnTo }: { game: GameResult; when: string; returnTo: string }) {
  const { to, title } = savedGame(game.game_type);
  const petals = gamePetals(game);
  return (
    <PictureRow to={appRoutes.gameResult(game.id, { returnTo })} art={<GameSpot to={to} className="!h-14 !w-14 flex-none upto-[359px]:!h-10 upto-[359px]:!w-10 bigtext:!h-[48px] bigtext:!w-[48px]" />} title={title}
      end={(
        <span className="block text-right text-base upto-[359px]:max-w-[5.6rem] bigtext:!max-w-none bigtext:text-left">
          {petals != null && <span className="flex items-center justify-end gap-1 bigtext:justify-start whitespace-nowrap text-lg font-bold">{petals} of 5 <span aria-hidden="true"><Bloom petals={petals} className="h-7 w-7" /></span><span className="sr-only">petals</span></span>}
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
