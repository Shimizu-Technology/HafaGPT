import { NUMBER_TAP_TOPICS, type HeardWord } from '../data/listeningWords';
import { numberOptions } from '../lib/gameRound';
import { ListenGame } from './games/ListenGame';
import { WordArt } from './games/WordArt';

const NUMBERS = NUMBER_TAP_TOPICS[0].words;
const THINGS = ['Fish', 'Flower', 'Star', 'Egg', 'Bird', 'Mango'];

/** How many stand in a row: never more than two rows to count. */
const across = (count: number) => (count < 4 ? count : Math.ceil(count / 2));

/** The number, with that many of one thing to count. Every round has another thing. */
const amount = (number: HeardWord, round: number) => {
  const count = NUMBERS.indexOf(number) + 1;
  const thing = { chamorro: '', english: THINGS[round % THINGS.length] };
  return (
    <span className="game-amount absolute inset-0 flex flex-col items-center justify-center gap-0.5 px-1 lg:gap-3">
      <span className="text-[length:var(--number)] font-extrabold leading-none">{count}</span>
      <span className="grid w-full justify-center" style={{ gridTemplateColumns: `repeat(${across(count)}, minmax(0, var(--thing)))` }}>
        {Array.from({ length: count }, (_, at) => <WordArt key={at} word={thing} className="!h-auto !w-full p-px" />)}
      </span>
    </span>
  );
};

export const NumberTap = () => (
  <ListenGame title="Number Tap" game="number_tap" topics={NUMBER_TAP_TOPICS} thing="number" picture={amount}
    choices={word => numberOptions(NUMBERS.indexOf(word) + 1).map(value => NUMBERS[value - 1])} />
);
