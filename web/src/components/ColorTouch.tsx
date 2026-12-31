import { COLOR_TOUCH_TOPICS, type HeardWord } from '../data/listeningWords';
import { colorSample } from '../lib/gloss';
import { ListenGame } from './games/ListenGame';

const color = ({ english }: HeardWord) => <span className="absolute inset-0 rounded-[1.1rem] border-2 border-black/15 dark:border-white/25" style={{ backgroundColor: colorSample(english) }} />;

export const ColorTouch = () => <ListenGame title="Color Touch" game="color_touch" topics={COLOR_TOUCH_TOPICS} thing="color" picture={color} />;
