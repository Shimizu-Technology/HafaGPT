import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAllStories } from '../data/storyData';
import { StoryViewer } from './StoryViewer';

const speak = vi.hoisted(() => vi.fn());
vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak, stop: vi.fn(), isSpeaking: false, isPreloading: false, playbackSource: null, speechError: null }) }));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));

const Address = () => { const { pathname, search } = useLocation(); return <p data-testid="address">{pathname + search}</p>; };
const open = (address: string) => render(<MemoryRouter initialEntries={[address]}><Routes><Route path="/stories/:storyId" element={<><StoryViewer /><Address /></>} /></Routes></MemoryRouter>);
const text = () => document.querySelector('article p[lang="ch"]')!.textContent;

describe('reading a story', () => {
  beforeEach(() => speak.mockClear());

  it.each(getAllStories().map(story => [story.id, story] as const))('%s: shows every page word for word, with its drawing and without its English', (id, story) => {
    open(`/stories/${id}`);
    story.paragraphs.forEach((paragraph, index) => {
      expect(screen.getByRole('heading', { name: `Page ${index + 1} of ${story.paragraphs.length}` })).toBeInTheDocument();
      expect(text()).toBe(paragraph.chamorro);
      expect(screen.getByText(paragraph.english)).not.toBeVisible();
      expect(screen.queryAllByRole('img')).toHaveLength(id === 'i-taotaomona' ? 0 : 1);
      const doubt = screen.queryByText(/A fluent speaker still needs to check it/);
      expect(doubt?.textContent).toBe(paragraph.needsCheck && `Not sure about this wording: ${paragraph.needsCheck.join(', ')}. A fluent speaker still needs to check it.`);
      const note = screen.queryByRole('region', { name: 'Cultural note' });
      expect(note?.querySelector('p')?.textContent).toBe(story.culturalNote);
      if (index < story.paragraphs.length - 1) fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Answer 3 questions' }));
    const unquoted = (words: string | null) => words!.replace(/"/g, '');
    expect(unquoted(screen.getByRole('heading', { level: 2 }).textContent)).toBe(unquoted(story.questions[0].question));
    expect(speak).not.toHaveBeenCalled();
  });

  it.each(getAllStories().map(story => [story.id, story] as const))('%s: gives every word its own meaning and pronunciation', (id, story) => {
    open(`/stories/${id}`);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(story.title);
    expect(screen.getByText(story.titleEnglish)).toBeInTheDocument();
    for (const [index, { words }] of story.paragraphs.entries()) {
      const buttons = screen.getAllByRole('button', { name: /^Meaning of / });
      const same = (button: HTMLElement, chamorro: string) => button.textContent!.toLowerCase() === chamorro.toLowerCase();
      expect(buttons.filter(button => !words.some(word => same(button, word.chamorro)))).toEqual([]);
      for (const { chamorro, english, pronunciation } of words) {
        const mine = buttons.filter(button => same(button, chamorro));
        expect(mine, chamorro).not.toEqual([]);
        for (const button of mine) {
          fireEvent.click(button);
          expect(screen.getByRole('status').textContent).toBe(`${chamorro}: ${english}`);
          const shown = document.querySelector('.lesson-dock .story-word-popover p')!;
          expect(shown.textContent).toBe(`${chamorro}${english}${pronunciation ? `/${pronunciation}/` : ''}`);
          fireEvent.click(button);
        }
      }
      if (index < story.paragraphs.length - 1) fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    }
    expect(speak).not.toHaveBeenCalled();
  });

  it('keeps the page in the address, so a reload opens it again', () => {
    const { unmount } = open('/stories/i-fiesta?topic=culture');
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByRole('heading', { name: 'Page 2 of 4' })).toHaveFocus();
    const address = screen.getByTestId('address').textContent!;
    expect(address).toBe('/stories/i-fiesta?topic=culture&page=2');
    unmount();
    open(address);
    expect(screen.getByRole('heading', { name: 'Page 2 of 4' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(screen.getByTestId('address')).toHaveTextContent('/stories/i-fiesta?topic=culture');
  });

  it.each([['0', 1], ['-3', 1], ['abc', 1], ['2.5', 1], ['99', 4]])('opens a page that exists for ?page=%s', (asked, shown) => {
    open(`/stories/i-fiesta?page=${asked}`);
    expect(screen.getByRole('heading', { name: `Page ${shown} of 4` })).toBeInTheDocument();
  });

  it('says what a word means, and plays it only when its sound button is tapped', () => {
    open('/stories/hafa-adai-maria');
    const word = screen.getByRole('button', { name: 'Meaning of maolek' });
    fireEvent.click(word);
    expect(screen.getByRole('status')).toHaveTextContent('maolek: good, well');
    expect(speak).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: 'Listen: maolek' })[0]);
    expect(speak).toHaveBeenCalledWith('maolek');
    fireEvent.click(word);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('says that nobody has checked the voice or the story', () => {
    open('/stories/hafa-adai-maria');
    fireEvent.click(screen.getByRole('button', { name: 'The voice is made by AI. No fluent speaker has checked it or this story yet.' }));
    expect(screen.getByText('Checked by a fluent speaker').nextSibling).toHaveTextContent('Not yet');
  });
});
