import { ALL_TOPICS, type LearningTopic } from '../data/learningPath';

interface Seen { started_at: string | null; completed_at: string | null; last_activity_at: string | null }
interface Progress { topics: { topic: { id: string }; progress: Seen }[] }

/** The lesson they were last in, or the first one not done yet. My day, Lessons and Progress all ask here, so they name the same one. */
export function nextLesson(progress: Progress): { topic: LearningTopic; started: boolean } | undefined {
  const byTopic = new Map(progress.topics.map(item => [item.topic.id, item.progress]));
  const open = ALL_TOPICS.filter(topic => !byTopic.get(topic.id)?.completed_at);
  const lastSeen = (topic: LearningTopic) => byTopic.get(topic.id)?.started_at ? byTopic.get(topic.id)?.last_activity_at ?? '0' : '';
  const topic = open.reduce<LearningTopic | undefined>((best, one) => !best || lastSeen(one) > lastSeen(best) ? one : best, undefined);
  return topic && { topic, started: Boolean(byTopic.get(topic.id)?.started_at) };
}
