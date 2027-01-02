import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VocabularyCategory } from './VocabularyCategory';
import { VocabularyList } from './VocabularyList';
import { VocabularyWordPage } from './VocabularyWordPage';

vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ isLoaded: true, user: null }) }));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('./PublicWordOfTheDay', () => ({ PublicWordOfTheDay: () => null }));
vi.mock('./PronunciationButton', () => ({ PronunciationButton: () => null }));

type Server = 'ok' | 'offline' | 503 | 404;
let server: Server;
const word = { word_id: 'w1', chamorro: 'Fixture word', definition: 'Fixture meaning', part_of_speech: '', examples: [] };
const category = { id: 'animals', title: 'Animals', icon: '', description: '' };

beforeEach(() => {
  server = 'ok';
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (server === 'offline') throw new TypeError('Failed to fetch');
    if (server !== 'ok') return Response.json({ detail: 'x' }, { status: server });
    if (url.includes('/words/')) return Response.json(word);
    if (url.includes('/search?')) return Response.json({ results: [word], query: 'fixture', total: 1 });
    if (url.includes('/categories/')) return Response.json({ category, words: [word], total: 1, category_total: 1 });
    return Response.json({ categories: [], total_words: 1 });
  }));
});
afterEach(() => { onlineManager.setOnline(true); vi.unstubAllGlobals(); });

function setServer(next: Server) { server = next; onlineManager.setOnline(next !== 'offline'); }

function open(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 1, retry: 1 } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/vocabulary" element={<VocabularyList />} />
    <Route path="/vocabulary/:categoryId" element={<VocabularyCategory />} />
    <Route path="/words/:wordId" element={<VocabularyWordPage />} />
  </Routes></MemoryRouter></QueryClientProvider>);
  return client;
}

const places = [
  ['a word page', '/words/w1', 'Fixture meaning'],
  ['a topic', '/vocabulary/animals', 'Fixture meaning'],
  ['a search', '/vocabulary?q=fixture', 'Fixture meaning'],
] as const;

describe.each(places)('%s', (_name, path, loaded) => {
  it.each(['offline', 503] as const)('when %s says it could not load, never "not found", and Try again works', async failure => {
    setServer(failure);
    open(path);
    expect(await screen.findByRole('alert')).toHaveTextContent(/unavailable/i);
    expect(document.body).not.toHaveTextContent(/not found|no words found|link may be old|link may be incomplete/i);
    setServer('ok');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(loaded)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it.each(['offline', 503] as const)('when a refresh is %s, keeps what was loaded and says it may be old', async failure => {
    const client = open(path);
    await screen.findByText(loaded);
    setServer(failure);
    await act(async () => { await client.invalidateQueries(); });
    expect((await screen.findAllByRole('alert')).some(alert => /may be out of date/.test(alert.textContent!))).toBe(true);
    expect(screen.getByText(loaded)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Try again' })[0]).toBeEnabled();
  });
});

it.each([['/words/w1', 'Word not found'], ['/vocabulary/animals', 'Category not found']])('%s says "not found" when the server does', async (path, title) => {
  setServer(404);
  open(path);
  expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
});
