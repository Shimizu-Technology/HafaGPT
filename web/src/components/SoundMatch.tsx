import { SOUND_MATCH_TOPICS } from '../data/listeningWords';
import { ListenGame } from './games/ListenGame';

export const SoundMatch = () => <ListenGame title="Sound Match" game="sound_match" topics={SOUND_MATCH_TOPICS} />;
