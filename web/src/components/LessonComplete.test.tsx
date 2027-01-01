import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ADVANCED_PATH, BEGINNER_PATH } from '../data/learningPath';
import { LessonComplete } from './LessonComplete';

describe('LessonComplete level copy', () => {
  it('names the topic destination on a topic-launched completion', () => {
    render(<MemoryRouter initialEntries={['/learn/greetings?topic=greetings&category=greetings&source=topic&return_to=%2Flearning%2Fgreetings']}><LessonComplete topic={BEGINNER_PATH[0]} topicIndex={1} totalTopics={7} quizScore={90} onNextTopic={vi.fn()} /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Back to Greetings & Basics' })).toHaveAttribute('href', '/learning/greetings');
    expect(screen.queryByRole('link', { name: 'Back to lessons' })).not.toBeInTheDocument();
  });
  it.each(['topic', 'today'])('ignores a valid but mismatched %s context for every completion action', source => {
    const topic = BEGINNER_PATH[1];
    const returnTo = source === 'today' ? '%2F' : '%2Flearning%2Fgreetings';
    render(<MemoryRouter initialEntries={[`/learn/${topic.id}?topic=greetings&category=greetings&source=${source}&return_to=${returnTo}`]}>
      <LessonComplete topic={topic} topicIndex={2} totalTopics={7} quizScore={90} onNextTopic={vi.fn()} />
    </MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Back to lessons' })).toHaveAttribute('href', '/learning');
    expect(screen.queryByRole('link', { name: 'Continue my day' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Back to Greetings & Basics' })).not.toBeInTheDocument();
    const practice = screen.getByRole('link', { name: `Practice ${topic.title}` });
    expect(practice).toHaveAttribute('href', expect.stringContaining('source=lesson&return_to=%2Flearning'));
    expect(practice.getAttribute('href')).not.toContain('today_step');
    expect(screen.getByRole('button', { name: /^Continue to / })).toBeInTheDocument();
  });
  it('does not infer all topics complete from the last topic ordinal', () => {
    const topic = ADVANCED_PATH[ADVANCED_PATH.length - 1];
    render(<MemoryRouter><LessonComplete topic={topic} topicIndex={7} totalTopics={7} completedTopics={1} quizScore={80} completionSaved onNextTopic={vi.fn()} /></MemoryRouter>);
    expect(screen.getByRole('status')).toHaveTextContent(/^Saved\. 1 of 7 advanced topics done\.$/);
  });
  it('labels advanced progress and completion as advanced', () => {
    const topic = ADVANCED_PATH[ADVANCED_PATH.length - 1];

    render(
      <MemoryRouter>
        <LessonComplete
          topic={topic}
          topicIndex={ADVANCED_PATH.length}
          totalTopics={ADVANCED_PATH.length}
          quizScore={80}
          completedTopics={ADVANCED_PATH.length}
          completionSaved
          onNextTopic={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('status')).toHaveTextContent(`Saved. You finished all ${ADVANCED_PATH.length} advanced topics!`);
    expect(screen.queryByText(/beginner/i)).not.toBeInTheDocument();
  });

  it('has one main button after a quiz that was not passed, and says what is missing', () => {
    render(<MemoryRouter initialEntries={['/learn/greetings?topic=greetings&category=greetings&source=today&return_to=%2F']}>
      <LessonComplete topic={BEGINNER_PATH[0]} topicIndex={1} totalTopics={7} completedTopics={0} quizScore={40} completionSaved onNextTopic={vi.fn()} />
    </MemoryRouter>);
    expect(screen.getByRole('status')).toHaveTextContent(/^Saved\. Score 70% to finish this lesson\.$/);
    expect(document.querySelectorAll('.action-primary')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveClass('action-primary');
    expect(screen.getByRole('link', { name: 'Continue my day' })).toBeInTheDocument();
  });

  it('offers the configured game with stable lesson context', () => {
    const topic = BEGINNER_PATH[0];

    render(
      <MemoryRouter>
        <LessonComplete
          topic={topic}
          topicIndex={1}
          totalTopics={BEGINNER_PATH.length}
          quizScore={90}
          onNextTopic={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Practice what you learned')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: `Practice ${topic.title}` })).toHaveAttribute(
      'href',
      '/games/memory?topic=greetings&category=greetings&source=lesson&return_to=%2Flearning',
    );
  });

  it('keeps a Today launch connected through lesson practice', () => {
    const topic = BEGINNER_PATH[0];

    render(
      <MemoryRouter initialEntries={[
        '/learn/greetings?topic=greetings&category=greetings&source=today&return_to=%2F',
      ]}>
        <LessonComplete
          topic={topic}
          topicIndex={1}
          totalTopics={BEGINNER_PATH.length}
          quizScore={90}
          onNextTopic={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: `Practice ${topic.title}` })).toHaveAttribute(
      'href',
      expect.stringContaining('/games/memory?topic=greetings&category=greetings&source=today&return_to=%2F&today_step=use&today_day='),
    );
  });

  it.each([['greetings', 'Play a game', 'Play Picture Pairs', '/games/picture-pairs?play=animals&'], ['animals', 'Practice what you learned', 'Practice Animals', '/games/picture-pairs?play=animals&'], ['numbers', 'Practice what you learned', 'Practice Numbers (1-10)', '/games/sound-match?play=numbers&']])('offers a child a game without reading after %s, and one way back to My day', (id, heading, link, to) => {
    const topic = BEGINNER_PATH.find(one => one.id === id)!;
    render(<MemoryRouter initialEntries={[`/learn/${id}?topic=${id}&category=${topic.flashcardCategory}&source=today&return_to=%2F`]}>
      <LessonComplete topic={topic} topicIndex={1} totalTopics={7} quizScore={90} pictures onNextTopic={vi.fn()} />
    </MemoryRouter>);
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: link })).toHaveAttribute('href', expect.stringContaining(to));
    expect(screen.getAllByRole('link').filter(one => one.getAttribute('href') === '/').map(one => one.textContent)).toEqual(['Continue my day']);
  });

  it('lists the answers to look at again before the ones they knew', () => {
    render(<MemoryRouter><LessonComplete topic={BEGINNER_PATH[0]} topicIndex={1} totalTopics={7} quizScore={50} onNextTopic={vi.fn()} answers={[
      { question: 'What does "Maolek" mean?', said: 'Good', answer: 'Good', verdict: 'correct' },
      { question: 'What does "Adios" mean?', said: 'Hello', answer: 'Goodbye', verdict: 'incorrect' },
    ]} /></MemoryRouter>);
    expect(screen.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent)).toEqual(['Look at these again', 'You knew these']);
    expect(screen.getByText('You said: Hello')).toBeInTheDocument();
  });
});
