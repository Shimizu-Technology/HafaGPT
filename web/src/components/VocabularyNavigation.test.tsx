import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VocabularyCategory } from './VocabularyCategory';
import { VocabularyList } from './VocabularyList';
import { VocabularyWordPage } from './VocabularyWordPage';
import { recentWords } from '../lib/recentWords';


const mocks = vi.hoisted(() => ({
  categoryWords: null as unknown,
  searchResults: null as unknown,
  byQuery: {} as Record<string, unknown>,
  searchUpdating: false,
  wordById: null as unknown,
  recorded: [] as string[],
  user: null as { id: string } | null,
  loaded: true,
}));

vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ isLoaded: mocks.loaded, user: mocks.loaded ? mocks.user : undefined }) }));

vi.mock('../hooks/useSpeech', () => ({ useRecordings: () => (text: string) => mocks.recorded.includes(text) }));

vi.mock('../hooks/useVocabularyQuery', () => ({
  useVocabularyCategories: () => ({
    data: {
      categories: [{
        id: 'greetings',
        title: 'Greetings & Basics',
        icon: '👋',
        description: 'Greetings',
        word_count: 1,
      }],
      total_words: 10350,
    },
    isLoading: false,
  }),
  useVocabularySearch: (query: string) => ({ data: query in mocks.byQuery ? mocks.byQuery[query] : mocks.searchResults, isLoading: false, isPlaceholderData: mocks.searchUpdating }),
  useCategoryWordPages: () => ({ data: { pages: [mocks.categoryWords] }, isLoading: false, error: null }),
  useVocabularyWordById: () => mocks.wordById,
}));

vi.mock('./PronunciationButton', () => ({
  PronunciationButton: ({ text, recordedOnly }: { text: string; recordedOnly?: boolean }) => (
    <button type="button" data-recorded-only={recordedOnly}>Listen: {text}</button>
  ),
}));

vi.mock('../hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}));

const word = {
  word_id: 'revised-word-v1-stable',
  source_id: 'revised-dictionary-v1:42',
  chamorro: 'hånum',
  definition: 'water; liquid',
  part_of_speech: 'n.',
  examples: [{ chamorro: 'Gimen hånum.', english: 'Drink water.' }],
  trust: {
    level: 'source_backed' as const,
    label: 'From a published dictionary',
    summary: 'Named dictionary record.',
    sources: [{ name: 'Named dictionary' }],
    independentlyReviewed: false,
  },
};

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}${location.hash}`}</output>;
}

describe('stable vocabulary records', () => {
  beforeEach(() => {
    mocks.searchUpdating = false;
    mocks.searchResults = { results: [word], query: 'water', total: 1 };
    mocks.categoryWords = {
      words: [word],
      total: 1,
      category: {
        id: 'greetings',
        title: 'Greetings & Basics',
        icon: '👋',
        description: 'Greetings',
      },
    };
    mocks.wordById = { data: word, isLoading: false, error: null };
  });

  it('links a search result to the exact record and preserves its search context', () => {
    render(
      <MemoryRouter initialEntries={['/vocabulary?q=water']}>
        <VocabularyList />
      </MemoryRouter>,
    );

    expect(screen.getByRole('textbox', { name: 'Search all Chamorro words' }))
      .toHaveValue('water');
    expect(screen.getByRole('link', { name: /hånum/ }))
      .toHaveAttribute(
        'href',
        '/words/revised-word-v1-stable?return_to=%2Fvocabulary%3Fq%3Dwater',
      );
  });

  it('has a sound button in the results only for a word with a recording, which plays nothing else', () => {
    mocks.searchResults = { results: [word, { ...word, word_id: 'other', chamorro: 'hanom' }], query: 'water', total: 2 };
    const show = () => render(<MemoryRouter initialEntries={['/vocabulary?q=water']}><VocabularyList /></MemoryRouter>);
    const { unmount } = show();
    expect(screen.queryByRole('button', { name: /^Listen/ })).toBeNull();
    unmount();
    mocks.recorded = ['hånum'];
    show();
    expect(screen.getAllByRole('button', { name: /^Listen/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Listen: hånum' })).toHaveAttribute('data-recorded-only', 'true');
    expect(screen.getByText(/The voice is made by AI/)).toBeInTheDocument();
    mocks.recorded = [];
  });

  it('keeps the words that someone opened under the search field, for them alone and until they are cleared', () => {
    localStorage.clear(); sessionStorage.clear(); mocks.user = { id: 'a' };
    const list = () => render(<MemoryRouter initialEntries={['/vocabulary']}><VocabularyList /></MemoryRouter>);
    const { unmount } = list();
    expect(screen.queryByText('Words you looked up')).toBeNull();
    unmount();
    render(<MemoryRouter initialEntries={['/words/revised-word-v1-stable']}><Routes><Route path="/words/:wordId" element={<VocabularyWordPage />} /></Routes></MemoryRouter>).unmount();
    for (const other of [{ id: 'b' }, null]) {
      mocks.user = other;
      const theirs = list(); expect(screen.queryByText('Words you looked up')).toBeNull(); theirs.unmount();
    }
    mocks.user = { id: 'a' }; mocks.loaded = false;
    const page = list(); expect(screen.queryByText('Words you looked up')).toBeNull(); // Nobody's, until it's known who this is
    mocks.loaded = true; page.rerender(<MemoryRouter initialEntries={['/vocabulary']}><VocabularyList /></MemoryRouter>);
    const recent = screen.getByRole('region', { name: 'Words you looked up' });
    expect(within(recent).getByRole('link', { name: 'hånum' })).toHaveAttribute('href', '/words/revised-word-v1-stable?return_to=%2Fvocabulary');
    fireEvent.click(within(recent).getByRole('button', { name: 'Clear' }));
    expect(screen.queryByText('Words you looked up')).toBeNull();
    mocks.user = null;
  });

  it.each([['they sign out', null], ['somebody else signs in', { id: 'b' }]])('keeps an opened word for the person who opened it, also when %s on its page', (_what, next) => {
    localStorage.clear(); sessionStorage.clear(); mocks.user = { id: 'a' };
    const page = () => <MemoryRouter initialEntries={['/words/revised-word-v1-stable']}><Routes><Route path="/words/:wordId" element={<VocabularyWordPage />} /></Routes></MemoryRouter>;
    const { rerender } = render(page());
    mocks.user = next; rerender(page());
    expect(recentWords('a').map(word => word.chamorro)).toEqual(['hånum']);
    expect(recentWords(next?.id)).toEqual([]);
    mocks.user = null;
  });

  it('keeps a word once that was opened before it was known who is there', () => {
    localStorage.clear(); sessionStorage.clear(); mocks.user = { id: 'a' }; mocks.loaded = false;
    const kept = vi.spyOn(Storage.prototype, 'setItem');
    const writes = () => kept.mock.calls.filter(([key]) => key.startsWith('hafagpt_recent_words')).map(([key]) => key);
    const page = () => <MemoryRouter initialEntries={['/words/revised-word-v1-stable']}><Routes><Route path="/words/:wordId" element={<VocabularyWordPage />} /></Routes></MemoryRouter>;
    const { rerender } = render(page());
    expect(writes()).toEqual([]);
    mocks.loaded = true; rerender(page()); rerender(page());
    expect(writes()).toEqual(['hafagpt_recent_words_v1_a']);
    expect(recentWords('a').map(word => word.chamorro)).toEqual(['hånum']);
    kept.mockRestore(); mocks.user = null;
  });

  it('does not announce a new query as empty while its results are still pending', () => {
    mocks.searchResults = { results: [], query: 'zz', total: 0 };
    const view = () => <MemoryRouter initialEntries={['/vocabulary?q=zz']}><VocabularyList /></MemoryRouter>;
    const { rerender } = render(view());
    expect(screen.getByText('No words found matching "zz"')).toBeInTheDocument();
    mocks.searchUpdating = true;
    fireEvent.change(screen.getByRole('textbox', { name: 'Search all Chamorro words' }), { target: { value: 'water' } });
    expect(screen.getByRole('heading', { name: 'Searching...' })).toBeInTheDocument();
    expect(screen.queryByText(/No words found matching/)).not.toBeInTheDocument();
    mocks.searchUpdating = false;
    mocks.searchResults = { results: [word], query: 'water', total: 1 };
    rerender(view());
    expect(screen.getByRole('link', { name: /hånum/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '1 result found' })).toBeInTheDocument();
  });

  it('offers the main word of a sentence it does not have, once the dictionary has that word', () => {
    const asked = 'where is the bathroom';
    const show = () => render(<MemoryRouter initialEntries={[`/vocabulary?q=${encodeURIComponent(asked)}`]}><VocabularyList /></MemoryRouter>);
    mocks.byQuery = { [asked]: { results: [], query: asked, total: 0 }, bathroom: { results: [word], query: 'bathroom', total: 1 } };
    const { unmount } = show();
    expect(screen.getByText("We don't have that phrase yet.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'bathroom' })).toHaveAttribute('href', '/vocabulary?q=bathroom');
    unmount();
    mocks.byQuery.bathroom = { results: [], query: 'bathroom', total: 0 };
    show();
    expect(screen.queryByRole('link', { name: 'bathroom' })).toBeNull();
    expect(screen.getByText('Try the most important word on its own.')).toBeInTheDocument();
    mocks.byQuery = {};
  });

  it('links category words to the same record with a category return path', () => {
    render(
      <MemoryRouter initialEntries={['/vocabulary/greetings?q=water#words']}>
        <Routes>
          <Route path="/vocabulary/:categoryId" element={<VocabularyCategory />} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>,
    );

    expect(screen.getByRole('textbox', { name: 'Search in Greetings & Basics' }))
      .toHaveValue('water');
    expect(screen.getByRole('link', { name: /hånum/ }))
      .toHaveAttribute(
        'href',
        '/words/revised-word-v1-stable?return_to=%2Fvocabulary%2Fgreetings%3Fq%3Dwater%23words',
      );
    fireEvent.click(screen.getByRole('button', { name: 'Clear category search' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/vocabulary/greetings#words');
  });

  it('renders exact entry details and returns to the preserved internal context', () => {
    render(
      <MemoryRouter initialEntries={[
        '/words/revised-word-v1-stable?return_to=%2Fvocabulary%3Fq%3Dwater',
      ]}>
        <Routes>
          <Route path="/words/:wordId" element={<VocabularyWordPage />} />
          <Route path="/vocabulary" element={<p>Restored dictionary search</p>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'hånum', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('water; liquid')).toBeInTheDocument();
    expect(screen.getByText('Gimen hånum.')).toBeInTheDocument();
    expect(screen.getByLabelText('Content source status')).toHaveTextContent('From a published dictionary');

    fireEvent.click(screen.getByRole('link', { name: 'Back to results' }));
    expect(screen.getByText('Restored dictionary search')).toBeInTheDocument();
  });

  it('says a word has more meanings than we show, and links to them', () => {
    const page = (data: object) => {
      mocks.wordById = { data: { ...word, ...data }, isLoading: false, error: null };
      return render(
        <MemoryRouter initialEntries={['/words/revised-word-v1-stable']}>
          <Routes><Route path="/words/:wordId" element={<VocabularyWordPage />} /></Routes>
        </MemoryRouter>,
      );
    };
    const url = 'https://natibunmarianas.org/h/';
    const partial = page({
      other_meanings: [{ definition: 'juice' }, { definition: 'sap', source: 'Chamoru.info dictionary' }],
      more_meanings_url: url,
    });
    expect(screen.getByRole('heading', { name: 'It can also mean' })).toBeInTheDocument();
    expect(within(screen.getByRole('heading', { name: 'It can also mean' }).parentElement!).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['juice', 'sap(Chamoru.info dictionary)']);
    expect(screen.getByText(/This word has other meanings/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /See them in the Revised Dictionary/ })).toHaveAttribute('href', url);
    partial.unmount();

    const missing = page({ definition: '', more_meanings_url: url });
    expect(screen.getByText('We don’t have a meaning for this word yet.')).toBeInTheDocument();
    expect(screen.queryByText(/other meanings/)).not.toBeInTheDocument();
    missing.unmount();

    const doubted = page({ source_doubt: 'The dictionary’s editors were not sure.' });
    expect(screen.getByText('The dictionary’s editors were not sure.')).toBeInTheDocument();
    doubted.unmount();

    page({});
    expect(screen.queryByText(/other meanings|It can also mean/)).not.toBeInTheDocument();
  });

  it('rejects an external return target and falls back to the dictionary', () => {
    render(
      <MemoryRouter initialEntries={[
        '/words/revised-word-v1-stable?return_to=https%3A%2F%2Fevil.example',
      ]}>
        <Routes>
          <Route path="/words/:wordId" element={<VocabularyWordPage />} />
          <Route path="/vocabulary" element={<p>Safe dictionary destination</p>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('link', { name: 'Back to dictionary' }));
    expect(screen.getByText('Safe dictionary destination')).toBeInTheDocument();
  });

  it('keeps search usable during a staggered API rollout without stable IDs', () => {
    mocks.searchResults = {
      results: [{ ...word, word_id: undefined }],
      query: 'water',
      total: 1,
    };

    render(
      <MemoryRouter initialEntries={['/vocabulary?q=water']}>
        <VocabularyList />
      </MemoryRouter>,
    );

    expect(screen.getByText('hånum')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /hånum/ })).not.toBeInTheDocument();
  });

  it('offers the next word of the topic you came from, and nothing when you came from elsewhere', () => {
    mocks.wordById = { data: word, isLoading: false };
    mocks.categoryWords = { words: [word, { ...word, word_id: 'next', chamorro: 'harina', definition: 'flour' }], total: 2 };
    const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/words/:wordId" element={<VocabularyWordPage />} /></Routes></MemoryRouter>);
    const { unmount } = at('/words/revised-word-v1-stable?return_to=%2Fvocabulary%2Ffood');
    expect(screen.getByRole('link', { name: /^Next word\s*harina\s*flour/ })).toHaveAttribute('href', '/words/next?return_to=%2Fvocabulary%2Ffood');
    unmount();
    mocks.categoryWords = { words: [], total: 0 };
    at('/words/revised-word-v1-stable');
    expect(screen.queryByText('Next word')).not.toBeInTheDocument();
  });
});
