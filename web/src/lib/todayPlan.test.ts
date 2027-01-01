import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES } from '../hooks/useUserPreferences';
import manifest from '../../public/audio_manifest.json';
import { SOUND_MATCH_TOPICS } from '../data/listeningWords';
import { SAMPLE_WORD } from '../hooks/useCanListen';
import type { AllProgressData } from '../hooks/useHomepageData';
import { nextLesson } from './nextLesson';
import { PICTURE_TOPICS } from './lessonPractice';
import { buildTodayPlan, type TodayPlanInput } from './todayPlan';

const input: TodayPlanInput = {
  preferences: DEFAULT_PREFERENCES, srSummary: { total_cards: 4, due_today: 2, mastered: 0, learning: 4, has_cards: true },
  weakAreas: null, xp: null,
  recommended: { recommendation_type: 'continue', progress: null, completed_topics: 0, total_topics: 21, message: '',
    topic: { id: 'greetings', title: 'Greetings & Basics', description: 'Useful greetings.', icon: '', level: 'beginner', estimated_minutes: 5, flashcard_category: 'greetings', quiz_category: 'greetings' } },
};
describe('Today session planner', () => {
  it('builds Review → Learn → Use with topic context', () => {
    const plan = buildTodayPlan(input);
    expect(plan.activities.map(activity => activity.kind)).toEqual(['review', 'lesson', 'play']);
    expect(plan.activities[1].to).toContain('source=today');
    expect(plan.activities[2].to).toContain('/games/memory?topic=greetings');
    expect(plan.totalMinutes).toBe(10);
    expect(buildTodayPlan(input)).toEqual(plan);
  });
  it('marks a lesson that has been opened before, and no other', () => {
    expect(buildTodayPlan(input).activities.map(activity => activity.begun)).toEqual([undefined, true, undefined]);
    const fresh = buildTodayPlan({ ...input, recommended: { ...input.recommended!, recommendation_type: 'next' } });
    expect(fresh.activities.some(activity => activity.begun)).toBe(false);
  });
  it('treats time as an estimate rather than claiming daily completion', () => {
    const plan = buildTodayPlan({ ...input, xp: { total_xp: 40, level: 1, xp_for_current_level: 0, xp_for_next_level: 100, xp_progress: 40, daily_goal_minutes: 10, today_minutes: 10, daily_goal_complete: true } });
    expect(plan.goalComplete).toBe(false);
    expect(plan.activities).toHaveLength(3);
  });
  it('keeps the lesson, with audio guidance, for audio-first learners', () => {
    const plan = buildTodayPlan({ ...input, srSummary: null, preferences: { ...DEFAULT_PREFERENCES, reading_support: 'audio_pictures' } });
    expect(plan.activities[1].kind).toBe('lesson');
    expect(plan.activities[1].description).toContain('Listen');
  });
  describe('for a child, or audio and pictures first', () => {
    const child = { ...DEFAULT_PREFERENCES, learner_mode: 'with_child' as const };
    const topic = (id: string) => ({ ...input.recommended!, topic: { ...input.recommended!.topic!, id, flashcard_category: id, quiz_category: id } });
    it.each([child, { ...DEFAULT_PREFERENCES, reading_support: 'audio_pictures' as const }])('starts with a listening game, and leaves out typing and matching words', preferences => {
      const plan = buildTodayPlan({ ...input, preferences });
      expect(plan.activities.map(activity => activity.id)).toEqual(['listen-animals', 'due-review', 'lesson-greetings']);
      expect(plan.activities[0].to).toContain('/games/sound-match?play=animals');
    });
    it('plays the topic of the day when Sound Match has it', () => {
      for (const id of PICTURE_TOPICS) {
        expect(SOUND_MATCH_TOPICS.map(one => one.id)).toContain(id);
        expect(buildTodayPlan({ ...input, preferences: child, recommended: topic(id) }).activities[0]).toMatchObject({ id: `listen-${id}`, to: expect.stringContaining(`play=${id}`) });
      }
    });
    it('starts with the lesson when no game can be played or heard', () => {
      const plan = buildTodayPlan({ ...input, preferences: child, canListen: false });
      expect(plan.activities.map(activity => activity.kind)).toEqual(['lesson', 'review']);
      expect(plan.shape).toBe('quiet');
    });
    it('plays only words that have a recording', () => {
      const recorded = new Set(Object.keys(manifest.words).flatMap(word => [word, word.toLowerCase()]));
      const played = [SAMPLE_WORD, ...SOUND_MATCH_TOPICS.flatMap(one => one.words.map(({ chamorro }) => chamorro))];
      expect(played.filter(word => !recorded.has(word) && !recorded.has(word.toLowerCase()))).toEqual([]);
    });
  });
  it('names the same lesson as Lessons and Progress', () => {
    const at = (id: string, seen: string | null, done: string | null = null) => ({ topic: { ...input.recommended!.topic!, id, title: id, flashcard_category: id, quiz_category: id }, progress: { started_at: seen, completed_at: done, last_activity_at: seen } });
    const allProgress = { topics: [at('greetings', null), at('family', '2026-08-02T00:00:00Z'), at('numbers', '2026-08-01T00:00:00Z')] } as unknown as AllProgressData;
    expect(nextLesson(allProgress)).toMatchObject({ topic: { id: 'family' }, started: true });
    expect(buildTodayPlan({ ...input, allProgress }).activities[1]).toMatchObject({ id: 'lesson-family', title: 'Continue family' });
  });
  it('offers a completable revisit after finishing the path', () => {
    const plan = buildTodayPlan({ ...input, recommended: { ...input.recommended!, recommendation_type: 'complete', topic: null }, srSummary: null });
    expect(plan.activities.map(activity => activity.kind)).toEqual(['lesson', 'play']);
    expect(plan.activities[0].to).toContain('/learn/greetings');
    expect(plan.activities[0].title).toContain('Revisit');
  });
  it('keeps practice available when the time goal is disabled', () => {
    const plan = buildTodayPlan({ ...input, xp: { total_xp: 0, level: 1, xp_for_current_level: 0, xp_for_next_level: 100, xp_progress: 0, daily_goal_minutes: 0, today_minutes: 0, daily_goal_complete: false } });
    expect(plan.activities.length).toBeGreaterThan(0);
    expect(plan.goalDisabled).toBe(false);
  });
});
