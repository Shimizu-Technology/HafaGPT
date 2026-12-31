import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const speak = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
vi.mock('@clerk/clerk-react', () => ({
  useUser: () => ({ user: null, isLoaded: true, isSignedIn: false }),
  SignInButton: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('../../hooks/useSpeech', () => ({
  useSpeech: () => ({ speak, stop: vi.fn(), isSpeaking: false, isPreloading: false, playbackSource: null, speechError: null }),
}));

import { forgetTold } from './DayChrome';
import { DayPreview } from './DayPreview';

const Elsewhere = () => { const { pathname, search } = useLocation(); return <p>at {pathname + search}</p>; };
const open = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/preview/day/:momentId?/:step?" element={<DayPreview />} /><Route path="*" element={<Elsewhere />} /></Routes>
  </MemoryRouter>,
);
const tap = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  speak.mockClear();
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
});
afterEach(cleanup);

describe('DayPreview', () => {
  it('shows all four moments, says nobody fluent has checked the words, and marks what needs an account', () => {
    open('/preview/day');
    for (const phrase of ['Buenas dias', 'Nihi ta hånåo', "Månnge'", 'Buenas noches']) expect(screen.getByRole('heading', { name: phrase })).toBeInTheDocument();
    expect(screen.getByText('No fluent speaker has checked these words yet.')).toBeInTheDocument();
    for (const name of [/Follow guided lessons/, /Ask or translate/]) expect(within(screen.getByRole('link', { name })).getByText('Free account needed')).toBeInTheDocument();
  });

  it('says a word and gives its meaning from one tap on the picture', async () => {
    open('/preview/day/morning');
    await tap('Egg');
    expect(speak).toHaveBeenCalledExactlyOnceWith("Chåda'");
    expect(screen.getByText('Egg')).toBeInTheDocument();
  });

  it('plays find-it to the end: a miss is named and the word repeats', async () => {
    open('/preview/day/morning/play');
    await tap('Mango');
    expect(screen.getByRole('status')).toHaveTextContent('That one is Mångga. Listen again.');
    expect(speak).toHaveBeenLastCalledWith('Hånom');
    for (const name of ['Water', 'Mango', 'Coffee', 'Egg']) { await tap(name); await tap('Next word'); }
    expect(speak).toHaveBeenLastCalledWith('Buenas dias');
    await tap('We said it');
    expect(screen.getByRole('heading', { name: 'Breakfast, done.' })).toHaveFocus();
    expect(screen.getByRole('link', { name: /Next: the note from school/ })).toHaveAttribute('href', '/preview/day/school');
  });

  it('counts the stars in the order they are tapped, then turns off the light', async () => {
    open('/preview/day/bedtime/play');
    for (const name of ['Middle star', 'Far left star', 'Far right star', 'Left star', 'Right star']) await tap(name);
    expect(speak.mock.calls.flat()).toEqual(['Unu', 'Dos', 'Tres', 'Kuåtro', 'Sinko']);
    await tap('Turn off the light');
    expect(speak).toHaveBeenLastCalledWith('Buenas noches');
    expect(screen.getByRole('heading', { name: 'Lights out.' })).toBeInTheDocument();
  });

  it('searches the dictionary from the top of the page', async () => {
    open('/preview/day');
    await userEvent.type(screen.getByRole('searchbox', { name: /Look up a word/ }), 'water{Enter}');
    expect(screen.getByText('at /vocabulary?q=water')).toBeInTheDocument();
  });

  it('says who has checked the words in full once a visit, then keeps a way back to it', () => {
    forgetTold();
    open('/preview/day/morning');
    expect(screen.getByText('No fluent speaker has checked these words yet.')).toBeInTheDocument();
    cleanup();
    open('/preview/day/dinner');
    expect(screen.queryByText('No fluent speaker has checked these words yet.')).toBeNull();
    expect(screen.getByRole('link', { name: 'About the words and the voice' })).toHaveAttribute('href', '/preview/day#words');
  });

  it('sends an unknown moment back to the day', () => {
    open('/preview/day/lunch');
    expect(screen.getByRole('heading', { name: 'Buenas dias' })).toBeInTheDocument();
  });
});
