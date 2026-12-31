import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAllStories, getStoryById } from '../data/storyData';
import { StoryViewer } from './StoryViewer';

const speak = vi.hoisted(() => vi.fn());
vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak, stop: vi.fn(), isSpeaking: false, isPreloading: false, playbackSource: null, speechError: null }) }));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));

const story = getStoryById('hafa-adai-maria')!;
const ask = (id = story.id, pages = story.paragraphs.length) => {
  render(<MemoryRouter initialEntries={[`/stories/${id}?page=${pages}`]}><Routes><Route path="/stories/:storyId" element={<StoryViewer />} /><Route path="/stories" element={<p>The list</p>} /></Routes></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Answer 3 questions' }));
};
const choose = (option: string) => {
  fireEvent.click(within(screen.getByRole('group')).getByRole('button', { name: option }));
  fireEvent.click(screen.getByRole('button', { name: 'Check answer' }));
};
const unquoted = (words: string | null) => words!.replace(/"/g, '');
const next = () => fireEvent.click(screen.getByRole('button', { name: /^(Next question|See results)$/ }));

describe('the questions after a story', () => {
  beforeEach(() => { speak.mockClear(); Element.prototype.scrollTo = vi.fn(); Element.prototype.scrollBy = vi.fn() as never; });

  it.each(getAllStories().map(one => [one.id, one] as const))('%s: takes the right answers, and asks them word for word', (id, one) => {
    ask(id, one.paragraphs.length);
    for (const { question, options, correctAnswer } of one.questions) {
      expect(unquoted(screen.getByRole('heading', { level: 2 }).textContent)).toBe(unquoted(question));
      for (const option of options) expect(within(screen.getByRole('group')).getByRole('button', { name: option })).toBeInTheDocument();
      choose(options[correctAnswer]);
      expect(screen.getByText('Right')).toBeInTheDocument();
      next();
    }
    expect(screen.getByRole('heading', { name: '3 out of 3 correct' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: /missed/ })).toBeNull();
    for (const { explanation } of one.questions) expect(screen.getByText(explanation)).toBeInTheDocument();
    expect(speak).not.toHaveBeenCalled();
  });

  it('says what was wrong, and asks only the missed one again', () => {
    ask();
    const [first, second, third] = story.questions;
    choose(first.options[first.correctAnswer]); next();
    const wrong = second.options.find((_, index) => index !== second.correctAnswer)!;
    choose(wrong);
    expect(screen.getByText('Not quite.')).toBeInTheDocument();
    expect(screen.getByText(second.explanation)).toBeInTheDocument();
    next(); choose(third.options[third.correctAnswer]); next();
    expect(screen.getByRole('heading', { name: '2 out of 3 correct' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Look at these again' }).parentElement).toHaveTextContent(`You said: ${wrong}`);
    fireEvent.click(screen.getByRole('button', { name: 'Try the missed one again' }));
    expect(screen.getByText('Question 1 of 1', { normalizer: text => text.replace(/\u00a0/g, ' ') })).toBeInTheDocument();
    choose(second.options[second.correctAnswer]); next();
    expect(screen.getByRole('heading', { name: '1 out of 1 correct' })).toBeInTheDocument();
  });

  it('goes back to the page of the story, and reads again from the start', () => {
    ask();
    fireEvent.click(screen.getByRole('button', { name: 'Back to the story' }));
    expect(screen.getByRole('heading', { name: 'Page 3 of 3' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Answer 3 questions' }));
    for (const { options } of story.questions) { choose(options[0]); next(); }
    fireEvent.click(screen.getByRole('button', { name: 'Read it again' }));
    expect(screen.getByRole('heading', { name: 'Page 1 of 3' })).toBeInTheDocument();
  });
});
