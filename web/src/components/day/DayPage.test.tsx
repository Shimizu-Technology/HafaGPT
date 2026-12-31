import { cleanup, render, screen } from '@testing-library/react';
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
import { DayPage } from './DayPage';

const Elsewhere = () => { const { pathname, search } = useLocation(); return <p>at {pathname + search}</p>; };
const open = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/day/:momentId?/:step?" element={<DayPage />} /><Route path="*" element={<Elsewhere />} /></Routes>
  </MemoryRouter>,
);
const tap = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  speak.mockClear();
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
});
afterEach(cleanup);

describe('DayPage', () => {
  it('says a word and gives its meaning from one tap on the picture', async () => {
    open('/day/morning');
    await tap('Egg');
    expect(speak).toHaveBeenCalledExactlyOnceWith("Chåda'");
    expect(screen.getByText('Egg')).toBeInTheDocument();
  });

  it('plays find-it to the end: a miss is named and the word repeats', async () => {
    open('/day/morning/play');
    await tap('Mango');
    expect(screen.getByRole('status')).toHaveTextContent('That one is Mångga. Listen again.');
    expect(speak).toHaveBeenLastCalledWith('Hånom');
    for (const name of ['Water', 'Mango', 'Coffee', 'Egg']) { await tap(name); await tap('Next word'); }
    expect(speak).toHaveBeenLastCalledWith('Buenas dias');
    await tap('We said it');
    expect(screen.getByRole('heading', { name: 'Breakfast, done.' })).toHaveFocus();
    expect(screen.getByRole('link', { name: /Next: the note from school/ })).toHaveAttribute('href', '/day/school');
  });

  it('counts the stars in the order they are tapped, then turns off the light', async () => {
    open('/day/bedtime/play');
    expect(screen.getByText("Puti'on")).toBeInTheDocument();
    for (const name of ['Middle star', 'Far left star', 'Far right star', 'Left star', 'Right star']) await tap(name);
    expect(speak.mock.calls.flat()).toEqual(['Unu', 'Dos', 'Tres', 'Kuåtro', 'Sinko']);
    await tap('Turn off the light');
    expect(speak).toHaveBeenLastCalledWith('Buenas noches');
    expect(screen.getByRole('heading', { name: 'Lights out.' })).toBeInTheDocument();
  });

  it('says who has checked the words in full once a visit, then keeps a way back to it', () => {
    forgetTold();
    open('/day/morning');
    expect(screen.getByText('No fluent speaker has checked these words yet.')).toBeInTheDocument();
    cleanup();
    open('/day/dinner');
    expect(screen.queryByText('No fluent speaker has checked these words yet.')).toBeNull();
    expect(screen.getByRole('link', { name: 'About the words and the voice' })).toHaveAttribute('href', '/#words');
  });

  it.each(['/day', '/day/lunch', '/day/morning/nothing'])('sends %s home', path => {
    open(path);
    expect(screen.getByText('at /')).toBeInTheDocument();
  });
});
