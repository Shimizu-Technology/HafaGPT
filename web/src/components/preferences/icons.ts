import { AudioLines, BookOpen, Clock3, HandHeart, Headphones, HeartHandshake, Landmark, Leaf, MapPin, MessageCircle, Sparkles, Sprout, TreePine, UserRound, UsersRound, type LucideIcon } from 'lucide-react';
import type { LearnerMode, LearningGoal, ReadingSupport, SkillLevel } from '../../data/learningPreferences';

export const MODE_ICONS: Record<LearnerMode, LucideIcon> = { self: UserRound, with_child: UsersRound, helping_family: HandHeart };
export const READING_ICONS: Record<ReadingSupport, LucideIcon> = { audio_pictures: Headphones, short_text_audio: AudioLines, independent: BookOpen };
export const CONFIDENCE_ICONS: Record<SkillLevel, LucideIcon> = { beginner: Sprout, intermediate: Leaf, advanced: TreePine };
export const GOAL_ICONS: Record<LearningGoal, LucideIcon> = { conversation: MessageCircle, culture: Landmark, family: HeartHandshake, travel: MapPin, all: Sparkles };
export const SESSION_ICON = Clock3;
