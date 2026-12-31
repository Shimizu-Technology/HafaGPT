import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { getAllStories } from '../data/storyData';
import { StoryList } from './StoryList';

vi.mock('../hooks/useStoryQuery', () => ({
  useAvailableStories: () => ({ data: undefined, isLoading: false }),
}));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));

describe('story list rows', () => {
  it('shows every story with its drawing, both titles and how long it is', () => {
    render(<MemoryRouter><StoryList /></MemoryRouter>);
    const rows = screen.getAllByRole('listitem');
    const stories = getAllStories();
    expect(rows).toHaveLength(stories.length);
    stories.forEach((story, index) => {
      const link = within(rows[index]).getByRole('link');
      expect(link).toHaveAttribute('href', `/stories/${story.id}`);
      expect(link).toHaveTextContent(story.title);
      expect(link).toHaveTextContent(story.titleEnglish);
      expect(link).toHaveTextContent(`${story.paragraphs.length} pages, about ${story.readingTime} minutes`);
      expect(link.querySelector('svg[aria-hidden]')).not.toBeNull();
    });
  });
});
