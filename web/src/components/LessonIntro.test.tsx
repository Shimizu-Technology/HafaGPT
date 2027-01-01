import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BEGINNER_PATH } from '../data/learningPath';
import { LessonIntro } from './LessonIntro';
vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn(), stop: vi.fn(), isSpeaking: false }) }));

describe('the start of a lesson', () => {
  it('folds the reading away for a child, and keeps the phrases and their sound in view', () => {
    const topic = BEGINNER_PATH[0];
    const page = render(<LessonIntro topic={topic} onComplete={vi.fn()} short />);
    const more = screen.getByText('More about this lesson').closest('details')!;
    expect(more).not.toHaveAttribute('open');
    for (const text of ['Good to know', topic.intro.culturalContext]) expect(more).toContainElement(screen.getByText(text));
    expect(more).not.toContainElement(screen.getByText('Håfa Adai'));
    page.rerender(<LessonIntro topic={topic} onComplete={vi.fn()} />);
    expect(screen.queryByText('More about this lesson')).toBeNull();
    expect(screen.getByText('Good to know')).toBeVisible();
  });
});
