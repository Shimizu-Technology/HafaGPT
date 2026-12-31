import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { getAllStories } from '../data/storyData';
import { StoryList } from './StoryList';
import { hasDrawing, StoryPicture } from './story/StoryScenes';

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
      expect(link).toHaveTextContent(story.description);
      expect(link).toHaveTextContent(`${story.paragraphs.length} pages, about ${story.readingTime} minutes`);
      expect(link.querySelectorAll('.story-art')).toHaveLength(story.id === 'i-taotaomona' ? 0 : 1);
      expect(link.querySelector('svg')).not.toBeNull();
    });
  });

  it('keeps the rows in line when a story has no drawing', () => {
    render(<StoryPicture id="no-drawing-yet" className="w-28" />);
    expect(hasDrawing('no-drawing-yet')).toBe(false);
    expect(document.querySelector('.w-28 svg')).not.toBeNull();
    expect(document.querySelector('.story-art')).toBeNull();
  });
});
