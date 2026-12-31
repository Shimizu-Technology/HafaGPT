import { SIMON_SAYS_TOPICS } from '../data/listeningWords';
import { ListenGame } from './games/ListenGame';

export const SimonSays = () => <ListenGame title="Simon Says" game="simon_says" topics={SIMON_SAYS_TOPICS} thing="body part" />;
