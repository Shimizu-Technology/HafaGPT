import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LengguahitaStoryViewer } from './LengguahitaStoryViewer';

const mocks = vi.hoisted(() => ({ speak: vi.fn(), refetch: vi.fn(), story: undefined as unknown, error: null as Error | null, entry: undefined as unknown, asked: '' }));
vi.mock('../hooks/useStoryQuery', () => ({ useStory: () => ({ data: mocks.story, error: mocks.error, isLoading: false, isFetching: false, refetch: mocks.refetch }) }));
vi.mock('../hooks/useVocabularyQuery', () => ({ useVocabularyWord: (word: string) => { mocks.asked = word; return { data: mocks.entry, isLoading: false }; } }));
vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: mocks.speak, stop: vi.fn(), isSpeaking: false, isPreloading: false, playbackSource: null, speechError: null }) }));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));

const Address = () => { const { pathname, search } = useLocation(); return <p data-testid="address">{pathname + search}</p>; };
const open = (search = '') => render(
  <MemoryRouter initialEntries={[`/stories/lengguahita/one${search}`]}>
    <Routes><Route path="/stories/lengguahita/:storyId" element={<LengguahitaStoryViewer />} /><Route path="*" element={null} /></Routes><Address />
  </MemoryRouter>,
);

describe('a story from Lengguahi-ta', () => {
  beforeEach(() => {
    mocks.speak.mockReset(); mocks.refetch.mockClear(); mocks.error = null; mocks.entry = { found: true, definition: 'what', otherMeanings: [{ definition: 'which' }], sourceDoubt: 'The editors were not sure.' };
    mocks.story = {
      id: 'one', title: 'A story', titleEnglish: 'In English', author: 'Test author', attribution: 'Test attribution', sourceUrl: 'https://example.com/story', sourceName: 'Test source',
      paragraphs: [{ id: 'a', chamorro: 'Håfa adai.', english: 'Hello.', words: [] }, { id: 'b', chamorro: 'Si Yu’us ma’åse’.', english: 'Thank you.', words: [] }],
    };
  });

  it('keeps who wrote it and the link to the original on every page', () => {
    open();
    for (const last of [false, true]) {
      expect(screen.getByText('By Test author')).toBeInTheDocument();
      expect(screen.getByText('Test attribution')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'View original on Test source' })).toHaveAttribute('href', 'https://example.com/story');
      if (!last) fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    }
    expect(screen.getByTestId('address')).toHaveTextContent('/stories/lengguahita/one?page=2');
    fireEvent.click(screen.getByRole('button', { name: 'More stories' }));
    expect(screen.getByTestId('address')).toHaveTextContent('/stories?source=lengguahita');
  });

  it('marks a title as Chamorro only when it is', () => {
    const { unmount } = open();
    expect(screen.getByRole('heading', { level: 1, name: 'A story' })).not.toHaveAttribute('lang');
    unmount();
    mocks.story = { ...mocks.story as object, title: 'Un estoria', titleChamorro: 'Un estoria' };
    open();
    expect(screen.getByRole('heading', { level: 1, name: 'Un estoria' })).toHaveAttribute('lang', 'ch');
  });

  it('stops the sound of a page when the next one has the same text', () => {
    mocks.speak.mockReturnValue(new Promise(() => {}));
    const { paragraphs } = mocks.story as { paragraphs: object[] };
    mocks.story = { ...mocks.story as object, paragraphs: [paragraphs[0], { ...paragraphs[0], id: 'c' }] };
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Hear it: Håfa adai.' }));
    expect(screen.getByRole('button', { name: 'Stop pronunciation for Håfa adai.' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByRole('button', { name: 'Hear it: Håfa adai.' })).toBeInTheDocument();
    expect(mocks.speak).toHaveBeenCalledOnce();
  });

  it('opens the page in the address', () => {
    open('?page=2');
    expect(screen.getByRole('heading', { name: 'Page 2 of 2' })).toBeInTheDocument();
  });

  it('looks up a word without its full stop, with every meaning and doubt, and says nothing by itself', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'adai.' }));
    expect(mocks.asked).toBe('adai');
    const dialog = screen.getByRole('dialog', { name: 'adai' });
    expect(dialog).toHaveTextContent('what; which');
    expect(dialog).toHaveTextContent('The editors were not sure.');
    expect(mocks.speak).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Listen: adai' }));
    expect(mocks.speak).toHaveBeenCalledWith('adai');
  });

  it('sends a word we don’t have to the tutor, with its sentence', () => {
    mocks.entry = { found: false, suggestions: ['adahi'] };
    open();
    fireEvent.click(screen.getByRole('button', { name: 'adai.' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('adahi');
    fireEvent.click(screen.getByRole('button', { name: 'Ask the tutor about "adai"' }));
    expect(decodeURIComponent(screen.getByTestId('address').textContent!)).toBe('/chat?message=What does "adai" mean in Chamorro? Here\'s the context it\'s used in: "Håfa adai."');
  });

  it('says why a story can’t be opened, and where it is', () => {
    mocks.story = undefined;
    mocks.error = new Error('Disabled pending written reuse permission and attribution review.');
    open();
    expect(screen.getByRole('heading', { level: 1, name: "We can't open this story" })).toBeInTheDocument();
    expect(screen.getByText(/only link to Lengguahi-ta for now/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Visit Lengguahi-ta' })).toHaveAttribute('href', 'https://lengguahita.com/resources/');
    expect(screen.getByRole('link', { name: 'Back to stories' })).toHaveAttribute('href', '/stories?source=lengguahita');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(mocks.refetch).toHaveBeenCalledOnce();
  });
});
